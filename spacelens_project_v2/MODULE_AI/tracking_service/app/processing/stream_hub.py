import logging
import threading
import time
from typing import Dict, Iterator, Optional

import cv2

from app.config import settings
from app.utils.capture_utils import open_video_capture
from app.utils.path_utils import SourceTarget, mask_source_uri


class _SharedStreamSession:
    """Single VideoCapture reader shared among multiple HTTP MJPEG viewers."""

    def __init__(
        self,
        canonical_key: str,
        open_target: SourceTarget,
        source_type: str,
        masked_url: str,
        on_close,
    ):
        self.canonical_key = canonical_key
        self.open_target = open_target
        self.source_type = source_type
        self.masked_url = masked_url
        self._on_close = on_close

        self._lock = threading.Lock()
        self._cond = threading.Condition(self._lock)
        self._stop_event = threading.Event()

        self.subscribers = 0
        self._seq = 0
        self._latest_jpeg: Optional[bytes] = None
        self._latest_ts: float = 0.0
        self._finished = False
        self._error: Optional[str] = None
        self._last_subscriber_left_at: Optional[float] = None
        self._thread = threading.Thread(
            target=self._reader_loop,
            name=f"StreamHub-{source_type}",
            daemon=True,
        )

    def start(self) -> None:
        self._thread.start()

    def add_subscriber(self) -> None:
        with self._lock:
            self.subscribers += 1
            self._last_subscriber_left_at = None

    def remove_subscriber(self) -> None:
        with self._lock:
            self.subscribers = max(0, self.subscribers - 1)
            if self.subscribers == 0:
                self._last_subscriber_left_at = time.monotonic()

    def get_recent_jpeg(self, max_age_sec: float = 2.0) -> Optional[bytes]:
        with self._lock:
            if (
                self._latest_jpeg is not None
                and not self._finished
                and (time.monotonic() - self._latest_ts) <= max_age_sec
            ):
                return self._latest_jpeg
        return None

    def wait_next_frame(self, last_seq: int, timeout: float = 1.0):
        with self._cond:
            if self._seq == last_seq and not self._finished and not self._stop_event.is_set():
                self._cond.wait(timeout=timeout)
            return self._seq, self._latest_jpeg, self._finished, self._error

    def stop(self) -> None:
        self._stop_event.set()
        with self._cond:
            self._finished = True
            self._cond.notify_all()

    def is_alive(self) -> bool:
        return self._thread.is_alive() and not self._finished

    def _finish(self, error: Optional[str] = None) -> None:
        with self._cond:
            self._error = error
            self._finished = True
            self._cond.notify_all()
        try:
            self._on_close(self.canonical_key, self)
        except Exception:
            pass

    def _reader_loop(self) -> None:
        cap: Optional[cv2.VideoCapture] = None
        max_failures = max(3, int(settings.STREAM_MAX_READ_FAILURES))
        reconnect_attempts = 0
        max_reconnects = 2
        idle_grace_sec = 2.0

        try:
            cap = open_video_capture(
                self.open_target,
                self.source_type,
                open_timeout_ms=settings.OPENCV_OPEN_TIMEOUT_MS,
                read_timeout_ms=settings.OPENCV_READ_TIMEOUT_MS,
            )
            if cap is None or not cap.isOpened():
                logging.warning(f"[StreamHub] Failed to open live source: {self.masked_url}")
                self._finish(f"Không thể mở luồng video {self.masked_url}")
                return

            consecutive_failures = 0
            fps = cap.get(cv2.CAP_PROP_FPS)
            frame_delay = (1.0 / fps) if (self.source_type == "VIDEO_FILE" and fps and fps > 0) else 0.04

            while not self._stop_event.is_set():
                with self._lock:
                    if (
                        self.subscribers == 0
                        and self._last_subscriber_left_at is not None
                        and (time.monotonic() - self._last_subscriber_left_at) >= idle_grace_sec
                    ):
                        logging.info(f"[StreamHub] Closing idle stream: {self.masked_url}")
                        break

                t_start = time.monotonic()
                ret, frame = cap.read()
                if not ret or frame is None:
                    consecutive_failures += 1
                    if self.source_type == "VIDEO_FILE":
                        # Video EOF: stop cleanly instead of looping forever
                        logging.info(f"[StreamHub] Video file EOF reached: {self.masked_url}")
                        break

                    if consecutive_failures < max_failures:
                        if self._stop_event.wait(0.1):
                            break
                        continue

                    if reconnect_attempts < max_reconnects:
                        reconnect_attempts += 1
                        consecutive_failures = 0
                        logging.warning(
                            f"[StreamHub] Reconnecting ({reconnect_attempts}/{max_reconnects}): {self.masked_url}"
                        )
                        try:
                            cap.release()
                        except Exception:
                            pass
                        cap = None
                        if self._stop_event.wait(1.5):
                            break
                        cap = open_video_capture(
                            self.open_target,
                            self.source_type,
                            open_timeout_ms=settings.OPENCV_OPEN_TIMEOUT_MS,
                            read_timeout_ms=settings.OPENCV_READ_TIMEOUT_MS,
                        )
                        if cap is not None and cap.isOpened():
                            continue

                    logging.error(f"[StreamHub] Stream disconnected, stopping MJPEG reader: {self.masked_url}")
                    break

                consecutive_failures = 0
                reconnect_attempts = 0

                h, w = frame.shape[:2]
                if w > 640:
                    scale = 640.0 / float(w)
                    frame = cv2.resize(frame, (640, max(1, int(h * scale))))

                ok_jpg, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
                if ok_jpg and buf is not None:
                    jpeg_bytes = buf.tobytes()
                    with self._cond:
                        self._latest_jpeg = jpeg_bytes
                        self._latest_ts = time.monotonic()
                        self._seq += 1
                        self._cond.notify_all()

                elapsed = time.monotonic() - t_start
                sleep_left = frame_delay - elapsed
                if sleep_left > 0 and self._stop_event.wait(sleep_left):
                    break
        except Exception as exc:
            logging.error(f"[StreamHub] Reader exception for {self.masked_url}: {exc}")
            self._finish(str(exc))
            return
        finally:
            if cap is not None:
                try:
                    cap.release()
                except Exception:
                    pass
                logging.info(f"[StreamHub] Released capture: {self.masked_url}")

        self._finish(None)


class SharedStreamHub:
    """Manages shared MJPEG sessions and enforces concurrent stream limits."""

    def __init__(self, max_streams: Optional[int] = None):
        self._lock = threading.Lock()
        self._sessions: Dict[str, _SharedStreamSession] = {}
        self.max_streams = int(max_streams or settings.MAX_CONCURRENT_LIVE_STREAMS)

    def _remove_session(self, canonical_key: str, session: _SharedStreamSession) -> None:
        with self._lock:
            if self._sessions.get(canonical_key) is session:
                del self._sessions[canonical_key]

    def get_cached_jpeg(self, canonical_key: str, max_age_sec: float = 2.0) -> Optional[bytes]:
        with self._lock:
            session = self._sessions.get(canonical_key)
        if session is not None:
            return session.get_recent_jpeg(max_age_sec=max_age_sec)
        return None

    def acquire(
        self,
        canonical_key: str,
        open_target: SourceTarget,
        source_type: str,
        masked_url: Optional[str] = None,
    ) -> _SharedStreamSession:
        safe_label = masked_url or mask_source_uri(canonical_key)
        with self._lock:
            existing = self._sessions.get(canonical_key)
            if existing is not None and existing.is_alive():
                existing.add_subscriber()
                return existing

            if len(self._sessions) >= self.max_streams:
                raise RuntimeError(
                    f"Vượt quá giới hạn {self.max_streams} luồng xem trực tiếp đồng thời."
                )

            session = _SharedStreamSession(
                canonical_key=canonical_key,
                open_target=open_target,
                source_type=source_type,
                masked_url=safe_label,
                on_close=self._remove_session,
            )
            session.add_subscriber()
            self._sessions[canonical_key] = session
            session.start()
            return session

    def stop_by_key(self, canonical_key: str) -> None:
        with self._lock:
            session = self._sessions.pop(canonical_key, None)
        if session is not None:
            session.stop()

    def stop_all(self) -> None:
        with self._lock:
            sessions = list(self._sessions.values())
            self._sessions.clear()
        for session in sessions:
            session.stop()

    def active_count(self) -> int:
        with self._lock:
            return len(self._sessions)


def iter_session_frames(
    session: _SharedStreamSession,
    stall_timeout_sec: float = 8.0,
) -> Iterator[bytes]:
    """Yield multipart MJPEG frame chunks until stream finishes or stalls."""
    last_seq = 0
    last_frame_at = time.monotonic()
    try:
        while True:
            seq, jpeg_bytes, finished, _ = session.wait_next_frame(last_seq, timeout=1.0)
            if seq != last_seq and jpeg_bytes is not None:
                last_seq = seq
                last_frame_at = time.monotonic()
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n\r\n" + jpeg_bytes + b"\r\n"
                )
                continue

            if finished:
                break

            if (time.monotonic() - last_frame_at) > stall_timeout_sec:
                logging.warning(f"[StreamHub] MJPEG generator timed out waiting for frames: {session.masked_url}")
                break
    finally:
        session.remove_subscriber()


stream_hub = SharedStreamHub()
