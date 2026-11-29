import time


def real_subprocess_worker(
    url_rtsp: str,
    list_zone,
    camera_id,
    location_id,
    stop_event,
    stream_source_type=None,
) -> None:
    """Top-level picklable worker for testing real OS Process lifecycle on Windows spawn."""
    while not stop_event.is_set():
        stop_event.wait(0.1)
    time.sleep(0.02)
