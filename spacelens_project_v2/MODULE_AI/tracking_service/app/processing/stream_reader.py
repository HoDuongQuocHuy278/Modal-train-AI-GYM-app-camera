from collections import deque
import logging
import threading
import time
from typing import Optional

import cv2
import numpy as np

from app.config import settings
from app.utils.capture_utils import open_video_capture
from app.utils.connection_utils import handle_reconnect
from app.utils.image_utils import letterbox
from app.utils.path_utils import SourceTarget, mask_source_uri, normalize_source_uri


class StreamReader:
    def __init__(self, target_size: tuple = (640, 640), queue_size: int = 4):
        self.target_size = target_size
        self.queue_size = queue_size
        self._deque: deque = deque(maxlen=queue_size)
        self._cond = threading.Condition(threading.Lock())

        self.cap: Optional[cv2.VideoCapture] = None
        self.running = False
        self._read_thread: Optional[threading.Thread] = None
        self._stop_event: Optional[threading.Event] = None
        self._source_type = "VIDEO_FILE"
        self._is_rtsp = False
        self._masked_uri = ""

    def start_read(
        self,
        source_uri: str,
        stream_source_type: Optional[str] = None,
        stop_event: Optional[threading.Event] = None,
    ) -> None:
        if not source_uri:
            raise ValueError("source_uri is required.")

        _, self._source_type, open_target = normalize_source_uri(source_uri, stream_source_type)
        self._is_rtsp = self._source_type == "RTSP"
        self._stop_event = stop_event
        self._masked_uri = mask_source_uri(source_uri) or str(open_target)

        self.running = True
        self._read_thread = threading.Thread(
            target=self._read_loop,
            args=(source_uri, open_target),
            name=f"StreamReader-{self._source_type}",
            daemon=True,
        )
        self._read_thread.start()
        logging.info(f"[StreamReader] Thread started ({self._source_type}): {self._masked_uri[:80]}")

    def get_frame(self, timeout: float = 1.0) -> tuple:
        with self._cond:
            if not self._deque:
                self._cond.wait(timeout=timeout)
            if self._deque:
                return self._deque.popleft()
        return None, None

    def stop(self) -> None:
        self.running = False
        if self._stop_event is not None:
            self._stop_event.set()
        with self._cond:
            self._cond.notify_all()
        if self._read_thread:
            self._read_thread.join(timeout=5)
        self._drain_deque()
        logging.info("[StreamReader] Stopped and deque cleared.")

    def _open_capture(self, source_target: SourceTarget) -> Optional[cv2.VideoCapture]:
        if self._is_rtsp:
            build_info = cv2.getBuildInformation()
            has_gst = (
                "GStreamer:" in build_info
                and "YES" in build_info.split("GStreamer:")[1].split("\n")[0]
            )
            if has_gst:
                gst = (
                    f"rtspsrc location={source_target} latency=100 ! "
                    f"rtph264depay ! h264parse ! decodebin ! "
                    f"videoconvert ! video/x-raw,format=BGR ! "
                    f"appsink drop=true max-buffers=1"
                )
                cap = cv2.VideoCapture(gst, cv2.CAP_GSTREAMER)
                if cap.isOpened():
                    logging.info("[StreamReader] GStreamer pipeline opened.")
                    return cap
                cap.release()
                logging.warning("[StreamReader] GStreamer failed, falling back to FFmpeg.")

        cap = open_video_capture(
            source_target,
            self._source_type,
            open_timeout_ms=settings.OPENCV_OPEN_TIMEOUT_MS,
            read_timeout_ms=settings.OPENCV_READ_TIMEOUT_MS,
        )
        if cap is None:
            logging.error(f"[StreamReader] Cannot open {self._source_type}: {self._masked_uri}")
        return cap

    def _get_video_fps(self, cap=None) -> float:
        c = cap if cap is not None else self.cap
        if c is None:
            return 30.0
        fps = c.get(cv2.CAP_PROP_FPS)
        return fps if fps and fps > 0 else 30.0

    def _push_frame(self, frame: np.ndarray, meta: dict) -> None:
        with self._cond:
            self._deque.append((frame, meta))
            self._cond.notify()

    def _drain_deque(self) -> None:
        with self._cond:
            self._deque.clear()

    def _should_continue(self) -> bool:
        if not self.running:
            return False
        if self._stop_event is not None and self._stop_event.is_set():
            return False
        return True

    def _read_loop(self, source_uri: str, open_target: SourceTarget) -> None:
        try:
            self.cap = self._open_capture(open_target)

            if self.cap is None:
                self.running = False
                return

            fps = self._get_video_fps()
            frame_interval = 1.0 / fps
            logging.info(
                f"[StreamReader] Source FPS={fps:.1f}, "
                f"interval={frame_interval*1000:.1f}ms, "
                f"queue_size={self.queue_size}"
            )

            _fail_count = 0
            _backoff = 2.0
            _reconnect_state = {"attempts": 0}

            while self._should_continue():
                t_start = time.monotonic()
                if self.cap is not None:
                    ret, frame = self.cap.read()
                else:
                    ret, frame = False, None

                if not ret or frame is None:
                    success, _fail_count, _backoff, new_interval, new_cap = handle_reconnect(
                        self._is_rtsp,
                        open_target,
                        _fail_count,
                        _backoff,
                        self.cap,
                        self._open_capture,
                        self._get_video_fps,
                        stop_event=self._stop_event,
                        reconnect_state=_reconnect_state,
                        max_reconnect_attempts=settings.STREAM_MAX_RECONNECT_ATTEMPTS,
                        source_type=self._source_type,
                    )
                    self.cap = new_cap
                    if not success:
                        self.running = False
                        break
                    if new_interval > 0:
                        frame_interval = new_interval
                    continue

                _fail_count = 0
                _backoff = 2.0
                _reconnect_state["attempts"] = 0
                processed, meta = letterbox(frame, self.target_size)
                if processed is not None:
                    self._push_frame(processed, meta)

                self._throttle_file(t_start, frame_interval)
        finally:
            self._release_resources(source_uri)

    def _throttle_file(self, t_start: float, frame_interval: float) -> None:
        if self._source_type == "VIDEO_FILE":
            elapsed = time.monotonic() - t_start
            sleep_time = frame_interval - elapsed
            if sleep_time > 0:
                if self._stop_event is not None:
                    self._stop_event.wait(sleep_time)
                else:
                    time.sleep(sleep_time)

    def _release_resources(self, source_uri: str) -> None:
        if self.cap is not None:
            try:
                self.cap.release()
            except Exception:
                pass
            self.cap = None
            logging.info(f"[StreamReader] Capture released: {self._masked_uri[:80]}")

        with self._cond:
            self._cond.notify_all()
