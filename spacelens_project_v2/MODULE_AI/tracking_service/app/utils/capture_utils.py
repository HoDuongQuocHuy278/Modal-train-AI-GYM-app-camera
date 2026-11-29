import base64
import logging
import os
import sys
import threading
import time
from typing import Any, Dict, Optional
from urllib.parse import urlsplit

import cv2

from app.config import settings
from app.utils.path_utils import SourceTarget, mask_source_uri, normalize_source_uri


def configure_ffmpeg_timeouts(
    open_timeout_ms: Optional[int] = None,
    read_timeout_ms: Optional[int] = None,
) -> None:
    """Configure FFmpeg RTSP/socket timeout options used by OpenCV's CAP_FFMPEG backend."""
    open_ms = int(open_timeout_ms or settings.OPENCV_OPEN_TIMEOUT_MS)
    read_ms = int(read_timeout_ms or settings.OPENCV_READ_TIMEOUT_MS)
    open_us = max(open_ms, 500) * 1000
    read_us = max(read_ms, 500) * 1000
    # FFmpeg uses microseconds for stimeout/rw_timeout/timeout across different builds
    os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = (
        f"rtsp_transport;tcp|stimeout;{open_us}|rw_timeout;{read_us}|timeout;{open_us}"
    )


def open_video_capture(
    open_target: SourceTarget,
    source_type: str,
    open_timeout_ms: Optional[int] = None,
    read_timeout_ms: Optional[int] = None,
) -> Optional[cv2.VideoCapture]:
    """Open cv2.VideoCapture appropriately for RTSP, VIDEO_FILE, or WEBCAM with timeouts."""
    open_ms = int(open_timeout_ms or settings.OPENCV_OPEN_TIMEOUT_MS)
    read_ms = int(read_timeout_ms or settings.OPENCV_READ_TIMEOUT_MS)

    if source_type == "RTSP":
        configure_ffmpeg_timeouts(open_ms, read_ms)
        cap = None
        if hasattr(cv2, "CAP_PROP_OPEN_TIMEOUT_MSEC") and hasattr(cv2, "CAP_PROP_READ_TIMEOUT_MSEC"):
            try:
                cap = cv2.VideoCapture(
                    str(open_target),
                    cv2.CAP_FFMPEG,
                    [
                        cv2.CAP_PROP_OPEN_TIMEOUT_MSEC,
                        open_ms,
                        cv2.CAP_PROP_READ_TIMEOUT_MSEC,
                        read_ms,
                    ],
                )
            except Exception:
                cap = None

        if cap is None:
            cap = cv2.VideoCapture(str(open_target), cv2.CAP_FFMPEG)

        if cap is not None and cap.isOpened():
            try:
                cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
            except Exception:
                pass
            return cap

        if cap is not None:
            cap.release()
        return None

    if source_type == "WEBCAM":
        cap = None
        if sys.platform.startswith("win") and hasattr(cv2, "CAP_DSHOW") and isinstance(open_target, int):
            try:
                cap = cv2.VideoCapture(open_target, cv2.CAP_DSHOW)
                if not cap.isOpened():
                    cap.release()
                    cap = None
            except Exception:
                cap = None

        if cap is None:
            cap = cv2.VideoCapture(open_target)

        if cap is not None and cap.isOpened():
            try:
                cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
            except Exception:
                pass
            return cap

        if cap is not None:
            cap.release()
        return None

    # VIDEO_FILE
    if not isinstance(open_target, str) or not os.path.isfile(open_target):
        return None

    cap = cv2.VideoCapture(open_target)
    if cap is not None and cap.isOpened():
        return cap
    if cap is not None:
        cap.release()
    return None


def _validate_before_open(
    canonical_key: str,
    source_type: str,
    open_target: SourceTarget,
    masked_url: str,
) -> Optional[Dict[str, Any]]:
    if not canonical_key:
        return {
            "ok": False,
            "source_type": source_type,
            "masked_url": masked_url,
            "error_code": "INVALID_URL",
            "message": "Vui lòng nhập đường dẫn nguồn camera hợp lệ.",
        }

    if source_type == "RTSP":
        parsed = urlsplit(str(open_target))
        if parsed.scheme.lower() not in ("rtsp", "rtsps") or not parsed.hostname:
            return {
                "ok": False,
                "source_type": source_type,
                "masked_url": masked_url,
                "error_code": "INVALID_URL",
                "message": "Đường dẫn RTSP không hợp lệ (ví dụ đúng: rtsp://user:pass@ip:554/stream).",
            }

    elif source_type == "WEBCAM":
        is_valid_int = isinstance(open_target, int) and open_target >= 0
        is_valid_dev = (
            isinstance(open_target, str)
            and open_target.startswith("/dev/video")
            and os.path.exists(open_target)
        )
        if not (is_valid_int or is_valid_dev):
            return {
                "ok": False,
                "source_type": source_type,
                "masked_url": masked_url,
                "error_code": "WEBCAM_UNAVAILABLE",
                "message": "Chỉ số webcam không hợp lệ (nhập số thiết bị như 0, 1 hoặc /dev/video0).",
            }

    elif source_type == "VIDEO_FILE":
        if not isinstance(open_target, str) or not os.path.isfile(open_target):
            return {
                "ok": False,
                "source_type": source_type,
                "masked_url": masked_url,
                "error_code": "FILE_NOT_FOUND",
                "message": f"Không tìm thấy tệp video tại đường dẫn: {masked_url}",
            }

    return None


def _open_error_message(source_type: str, masked_url: str) -> tuple[str, str]:
    if source_type == "WEBCAM":
        return (
            "WEBCAM_UNAVAILABLE",
            f"Không thể mở webcam ({masked_url}). Thiết bị không tồn tại, đang bận hoặc chưa được cấp quyền.",
        )
    if source_type == "VIDEO_FILE":
        return (
            "OPEN_FAILED",
            f"Không thể đọc tệp video ({masked_url}). Định dạng không được hỗ trợ hoặc tệp bị hỏng.",
        )
    return (
        "OPEN_FAILED",
        f"Không thể mở luồng RTSP ({masked_url}). Vui lòng kiểm tra IP, cổng, đường dẫn luồng hoặc tài khoản đăng nhập.",
    )


def probe_camera_source(
    raw_url: str,
    stream_source_type: Optional[str] = None,
    timeout_sec: Optional[float] = None,
    include_snapshot: bool = False,
) -> Dict[str, Any]:
    """
    Open the camera/video/webcam source in a bounded worker thread and verify
    that an actual video frame can be decoded. Never fakes success or leaks credentials.
    """
    effective_timeout = max(1.0, min(float(timeout_sec or settings.PROBE_TIMEOUT_SEC), 20.0))
    open_ms = int(effective_timeout * 1000)

    canonical_key, source_type, open_target = normalize_source_uri(raw_url, stream_source_type)
    masked_url = mask_source_uri(raw_url) or canonical_key

    validation_error = _validate_before_open(canonical_key, source_type, open_target, masked_url)
    if validation_error:
        return validation_error

    result: Dict[str, Any] = {}
    timed_out = threading.Event()
    t0 = time.monotonic()

    def _worker() -> None:
        cap: Optional[cv2.VideoCapture] = None
        try:
            cap = open_video_capture(
                open_target,
                source_type,
                open_timeout_ms=open_ms,
                read_timeout_ms=open_ms,
            )
            if timed_out.is_set():
                return

            if cap is None or not cap.isOpened():
                err_code, err_msg = _open_error_message(source_type, masked_url)
                result.update(
                    {
                        "ok": False,
                        "error_code": err_code,
                        "message": err_msg,
                    }
                )
                return

            frame = None
            ret = False
            for _ in range(3):
                if timed_out.is_set():
                    return
                ret, candidate = cap.read()
                if ret and candidate is not None and candidate.size > 0:
                    frame = candidate
                    break

            if not ret or frame is None:
                result.update(
                    {
                        "ok": False,
                        "error_code": "NO_FRAME",
                        "message": "Đã kết nối tới nguồn phát nhưng không đọc được khung hình hợp lệ.",
                    }
                )
                return

            h, w = frame.shape[:2]
            raw_fps = cap.get(cv2.CAP_PROP_FPS)
            fps = round(float(raw_fps), 1) if raw_fps and 0 < raw_fps <= 240 else 25.0
            latency_ms = max(1, int(round((time.monotonic() - t0) * 1000)))

            payload: Dict[str, Any] = {
                "ok": True,
                "source_type": source_type,
                "canonical_key": mask_source_uri(canonical_key) if source_type == "RTSP" else canonical_key,
                "masked_url": masked_url,
                "latency_ms": latency_ms,
                "width": int(w),
                "height": int(h),
                "fps": fps,
                "message": f"Kết nối thành công ({w}x{h} @ {fps:g} FPS · {latency_ms}ms).",
            }

            if include_snapshot:
                snap_frame = frame
                if w > 960:
                    scale = 960.0 / float(w)
                    snap_frame = cv2.resize(frame, (960, max(1, int(h * scale))))
                ok_jpg, buf = cv2.imencode(".jpg", snap_frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
                if ok_jpg and buf is not None:
                    jpeg_bytes = buf.tobytes()
                    payload["snapshot_bytes"] = jpeg_bytes
                    payload["snapshot_base64"] = (
                        f"data:image/jpeg;base64,{base64.b64encode(jpeg_bytes).decode('ascii')}"
                    )

            result.update(payload)
        except Exception as exc:
            logging.warning(f"[Probe] Error probing {masked_url}: {exc}")
            err_msg = "Lỗi đọc nguồn video." if settings.is_production else f"Lỗi kiểm tra nguồn video: {exc}"
            result.update(
                {
                    "ok": False,
                    "error_code": "PROBE_ERROR",
                    "message": err_msg,
                }
            )
        finally:
            if cap is not None:
                try:
                    cap.release()
                except Exception:
                    pass

    worker = threading.Thread(
        target=_worker,
        name=f"Probe-{source_type}",
        daemon=True,
    )
    worker.start()
    worker.join(timeout=effective_timeout)

    if worker.is_alive():
        timed_out.set()
        latency_ms = int(round((time.monotonic() - t0) * 1000))
        logging.warning(f"[Probe] Timed out after {effective_timeout}s for {masked_url}")
        return {
            "ok": False,
            "source_type": source_type,
            "masked_url": masked_url,
            "latency_ms": latency_ms,
            "error_code": "TIMEOUT",
            "message": (
                f"Quá thời gian chờ kết nối ({effective_timeout:.0f}s). "
                "Camera có thể đang ngoại tuyến, sai địa chỉ IP/cổng hoặc bị tường lửa chặn."
            ),
        }

    if not result:
        return {
            "ok": False,
            "source_type": source_type,
            "masked_url": masked_url,
            "error_code": "PROBE_ERROR",
            "message": "Không nhận được kết quả kiểm tra từ nguồn camera.",
        }

    result.setdefault("source_type", source_type)
    result.setdefault("masked_url", masked_url)
    return result
