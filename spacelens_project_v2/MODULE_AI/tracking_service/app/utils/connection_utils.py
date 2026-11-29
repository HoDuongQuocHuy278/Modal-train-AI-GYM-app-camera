import logging
import threading
from typing import Any, Callable, Dict, Optional

import cv2

from app.utils.path_utils import mask_source_uri


def handle_reconnect(
    is_rtsp: bool,
    input_source: Any,
    fail_count: int,
    backoff: float,
    cap: Optional[cv2.VideoCapture],
    open_capture_fn: Callable[[Any], Optional[cv2.VideoCapture]],
    get_video_fps_fn: Callable[[Optional[cv2.VideoCapture]], float],
    stop_event: Optional[threading.Event] = None,
    reconnect_state: Optional[Dict[str, int]] = None,
    max_reconnect_attempts: int = 5,
    source_type: Optional[str] = None,
) -> tuple:
    """
    Handle source disconnection or EOF safely with interruptible backoff sleep.

    Returns:
        tuple: (success, fail_count, backoff, frame_interval, new_cap)
    """
    fail_count += 1
    effective_type = source_type or ("RTSP" if is_rtsp else "VIDEO_FILE")
    safe_source = mask_source_uri(str(input_source))

    if effective_type == "VIDEO_FILE":
        logging.info(f"[StreamReader] Video EOF reached. Stopping stream: {safe_source}")
        return False, fail_count, backoff, 0.0, None

    if stop_event is not None and stop_event.is_set():
        return False, fail_count, backoff, 0.0, None

    if fail_count < 5:
        logging.warning(f"[StreamReader] Read failed ({fail_count}/5) for {safe_source}. Retrying...")
        if stop_event is not None:
            if stop_event.wait(0.1):
                return False, fail_count, backoff, 0.0, None
        return True, fail_count, backoff, 0.0, cap

    state = reconnect_state if reconnect_state is not None else {"attempts": 0}
    state["attempts"] = state.get("attempts", 0) + 1
    attempt = state["attempts"]

    if attempt > max_reconnect_attempts:
        logging.error(
            f"[StreamReader] Exceeded max reconnect attempts ({max_reconnect_attempts}) for {safe_source}. Stopping."
        )
        if cap is not None:
            try:
                cap.release()
            except Exception:
                pass
        return False, fail_count, backoff, 0.0, None

    logging.warning(
        f"[StreamReader] Stream lost ({safe_source}). Reconnect {attempt}/{max_reconnect_attempts} in {backoff:.1f}s..."
    )
    if cap is not None:
        try:
            cap.release()
        except Exception:
            pass

    if stop_event is not None:
        if stop_event.wait(backoff):
            return False, fail_count, backoff, 0.0, None
    else:
        import time

        time.sleep(backoff)

    new_backoff = min(backoff * 2.0, 60.0)
    new_cap = open_capture_fn(input_source)
    if new_cap is None or not new_cap.isOpened():
        if new_cap is not None:
            try:
                new_cap.release()
            except Exception:
                pass
        logging.warning(
            f"[StreamReader] Reconnect attempt {attempt}/{max_reconnect_attempts} failed for {safe_source}."
        )
        if attempt >= max_reconnect_attempts:
            return False, fail_count, new_backoff, 0.0, None
        return True, fail_count, new_backoff, 0.0, None

    fps = get_video_fps_fn(new_cap)
    new_frame_interval = 1.0 / fps if fps > 0 else 1.0 / 30.0
    state["attempts"] = 0
    logging.info(f"[StreamReader] Reconnected successfully: {safe_source}")
    return True, 0, 2.0, new_frame_interval, new_cap
