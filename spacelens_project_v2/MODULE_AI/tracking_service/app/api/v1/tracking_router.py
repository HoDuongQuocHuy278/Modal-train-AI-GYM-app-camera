import asyncio
from datetime import datetime, timezone
import logging
from multiprocessing import Event, Process
import threading
import time
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Request, Response, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.config import settings
from app.processing.stream_hub import stream_hub
from app.utils.capture_utils import _validate_before_open, probe_camera_source
from app.utils.path_utils import mask_source_uri, normalize_source_uri

router_tracking = APIRouter(
    prefix="/api/v1/tracking",
    tags=["tracking"],
)


class ZoneItem(BaseModel):
    zone_id: str
    points: List[List[float]]


class TrackingRequest(BaseModel):
    list_zone: Optional[List[ZoneItem]] = []
    url_rtsp: str
    stream_source_type: Optional[str] = None
    camera_id: Optional[str] = None
    location_id: Optional[str] = None
    skip_probe: bool = False


class TestConnectionRequest(BaseModel):
    url_rtsp: str
    stream_source_type: Optional[str] = None
    timeout_sec: Optional[float] = None
    include_snapshot: bool = False


class StopTrackingRequest(BaseModel):
    url_rtsp: Optional[str] = None
    stream_source_type: Optional[str] = None
    camera_id: Optional[str] = None
    stop_live: bool = False


class SnapshotRequest(BaseModel):
    url_rtsp: str
    stream_source_type: Optional[str] = None
    timeout_sec: Optional[float] = None


class LiveStreamRequest(BaseModel):
    url_rtsp: str
    stream_source_type: Optional[str] = None


class StatusRequest(BaseModel):
    url_rtsp: Optional[str] = None
    stream_source_type: Optional[str] = None
    camera_id: Optional[str] = None


def run_stream_process(
    url_rtsp: str,
    list_zone,
    camera_id,
    location_id,
    stop_event: Event,
    stream_source_type: Optional[str] = None,
) -> None:
    """Top-level multiprocessing entry point (lazy-imports heavy AI modules inside worker)."""
    from app.processing.stream_processing import StreamProcessor

    processor = StreamProcessor()
    processor.process_stream(
        url_rtsp,
        list_zone,
        camera_id,
        location_id,
        stop_event,
        stream_source_type=stream_source_type,
    )


active_processes: Dict[str, Any] = {}
stop_signals: Dict[str, Any] = {}
process_metadata: Dict[str, Dict[str, Any]] = {}
camera_id_index: Dict[str, str] = {}
stream_lock = threading.Lock()


def _prune_dead_processes_locked() -> None:
    dead_keys = [key for key, proc in active_processes.items() if not proc.is_alive()]
    for key in dead_keys:
        active_processes.pop(key, None)
        stop_signals.pop(key, None)
        meta = process_metadata.pop(key, None)
        if meta and meta.get("camera_id") and camera_id_index.get(meta["camera_id"]) == key:
            camera_id_index.pop(meta["camera_id"], None)


def _terminate_process_sync(proc: Any, event: Any, masked_label: str, timeout: float = 4.0) -> None:
    """Signal, join, terminate, and hard-kill if necessary so no orphan worker remains."""
    try:
        if event is not None:
            event.set()
        if proc.is_alive():
            proc.join(timeout=max(0.5, timeout * 0.6))
        if proc.is_alive():
            logging.warning(f"[stop_tracking] Terminating hung process: {masked_label}")
            proc.terminate()
            proc.join(timeout=max(0.5, timeout * 0.25))
        if proc.is_alive() and hasattr(proc, "kill"):
            logging.error(f"[stop_tracking] Force-killing process: {masked_label}")
            proc.kill()
            proc.join(timeout=0.5)
        logging.info(f"[stop_tracking] Process stopped cleanly: {masked_label}")
    except Exception as exc:
        logging.error(f"[stop_tracking] Cleanup error for {masked_label}: {exc}")


def shutdown_all_streams() -> None:
    """Called on service shutdown to terminate all AI processes and live MJPEG readers."""
    stream_hub.stop_all()
    with stream_lock:
        entries = [
            (
                key,
                active_processes.pop(key),
                stop_signals.pop(key, None),
                process_metadata.pop(key, {}),
            )
            for key in list(active_processes.keys())
        ]
        camera_id_index.clear()

    for key, proc, event, meta in entries:
        label = meta.get("masked_url") or mask_source_uri(key)
        _terminate_process_sync(proc, event, label, timeout=3.0)


def _error_code_to_http_status(error_code: Optional[str]) -> int:
    if error_code in ("INVALID_URL", "FILE_NOT_FOUND", "WEBCAM_UNAVAILABLE"):
        return status.HTTP_400_BAD_REQUEST
    if error_code == "TIMEOUT":
        return status.HTTP_504_GATEWAY_TIMEOUT
    return status.HTTP_502_BAD_GATEWAY


def _resolve_registry_key(
    url_rtsp: Optional[str] = None,
    stream_source_type: Optional[str] = None,
    camera_id: Optional[str] = None,
) -> tuple[Optional[str], str]:
    if camera_id and camera_id in camera_id_index:
        mapped = camera_id_index[camera_id]
        meta = process_metadata.get(mapped, {})
        return mapped, meta.get("masked_url") or mask_source_uri(mapped)

    if url_rtsp:
        canonical_key, _, _ = normalize_source_uri(url_rtsp, stream_source_type)
        masked = mask_source_uri(url_rtsp) or canonical_key
        return canonical_key, masked

    return None, ""


@router_tracking.post("/test-connection", status_code=status.HTTP_200_OK)
async def test_connection(payload: TestConnectionRequest):
    """Test real connectivity and frame decoding for RTSP, VIDEO_FILE, or WEBCAM sources."""
    probe = await asyncio.to_thread(
        probe_camera_source,
        payload.url_rtsp,
        payload.stream_source_type,
        payload.timeout_sec,
        payload.include_snapshot,
    )
    # Strip raw bytes before JSON serialization
    response_data = {k: v for k, v in probe.items() if k != "snapshot_bytes"}
    return response_data


@router_tracking.post("/process", status_code=status.HTTP_200_OK)
async def process_tracking(request: TrackingRequest):
    canonical_key, detected_type, _ = normalize_source_uri(
        request.url_rtsp, request.stream_source_type
    )
    masked_url = mask_source_uri(request.url_rtsp) or canonical_key

    with stream_lock:
        _prune_dead_processes_locked()

        if request.camera_id and request.camera_id in camera_id_index:
            old_key = camera_id_index[request.camera_id]
            if old_key != canonical_key and old_key in active_processes:
                old_proc = active_processes.pop(old_key)
                old_event = stop_signals.pop(old_key, None)
                old_meta = process_metadata.pop(old_key, {})
                stream_lock.release()
                try:
                    _terminate_process_sync(
                        old_proc,
                        old_event,
                        old_meta.get("masked_url") or mask_source_uri(old_key),
                        timeout=3.0,
                    )
                finally:
                    stream_lock.acquire()

        if canonical_key in active_processes and active_processes[canonical_key].is_alive():
            existing_proc = active_processes[canonical_key]
            existing_meta = process_metadata.get(canonical_key, {})
            return {
                "status_code": status.HTTP_200_OK,
                "message": f"AI Tracking đang chạy cho {masked_url}",
                "process_id": existing_proc.pid,
                "started_at": existing_meta.get("started_at"),
                "camera_id": existing_meta.get("camera_id") or request.camera_id,
                "masked_url": masked_url,
                "status": "running",
                "already_running": True,
                "active_streams_count": len(active_processes),
            }

        if len(active_processes) >= settings.MAX_ACTIVE_AI_PROCESSES:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"Hệ thống đang xử lý tối đa {settings.MAX_ACTIVE_AI_PROCESSES} luồng AI đồng thời. "
                    "Vui lòng tắt bớt camera trước khi bật thêm."
                ),
            )

    if not request.skip_probe:
        probe = await asyncio.to_thread(
            probe_camera_source,
            request.url_rtsp,
            detected_type,
            settings.PROBE_TIMEOUT_SEC,
            False,
        )
        if not probe.get("ok"):
            raise HTTPException(
                status_code=_error_code_to_http_status(probe.get("error_code")),
                detail=probe.get("message") or f"Không thể mở nguồn camera {masked_url}",
            )

    serialized_zones = [
        z.model_dump() if hasattr(z, "model_dump") else dict(z)
        for z in (request.list_zone or [])
    ]

    stop_event = Event()
    process = Process(
        target=run_stream_process,
        args=(
            canonical_key if detected_type != "WEBCAM" else request.url_rtsp,
            serialized_zones,
            request.camera_id,
            request.location_id,
            stop_event,
            detected_type,
        ),
        daemon=True,
    )

    try:
        process.start()
    except Exception as exc:
        logging.exception(f"[process_tracking] Failed to start worker for {masked_url}")
        detail = (
            "Không thể khởi tạo tiến trình AI Tracking."
            if settings.is_production
            else f"Không thể khởi tạo tiến trình AI Tracking: {exc}"
        )
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=detail)

    await asyncio.sleep(0.15)
    if process.exitcode not in (None, 0):
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Tiến trình AI bị dừng đột ngột (exitcode={process.exitcode}) cho {masked_url}",
        )

    started_at = datetime.now(timezone.utc).isoformat()
    with stream_lock:
        active_processes[canonical_key] = process
        stop_signals[canonical_key] = stop_event
        process_metadata[canonical_key] = {
            "process_id": process.pid,
            "camera_id": request.camera_id,
            "masked_url": masked_url,
            "source_type": detected_type,
            "started_at": started_at,
        }
        if request.camera_id:
            camera_id_index[request.camera_id] = canonical_key
        active_masked = [m.get("masked_url") or mask_source_uri(k) for k, m in process_metadata.items()]

    logging.info(
        f"[process_tracking] Started AI PID={process.pid} camera_id={request.camera_id} source={masked_url}"
    )

    return {
        "status_code": status.HTTP_200_OK,
        "message": f"Đã khởi chạy AI Tracking cho {masked_url}",
        "process_id": process.pid,
        "started_at": started_at,
        "camera_id": request.camera_id,
        "masked_url": masked_url,
        "status": "running",
        "active_streams": active_masked,
        "active_streams_count": len(active_masked),
    }


def _query_status_payload(
    url_rtsp: Optional[str] = None,
    stream_source_type: Optional[str] = None,
    camera_id: Optional[str] = None,
) -> Dict[str, Any]:
    with stream_lock:
        _prune_dead_processes_locked()

        if url_rtsp or camera_id:
            key, masked = _resolve_registry_key(url_rtsp, stream_source_type, camera_id)
            if key and key in active_processes:
                proc = active_processes[key]
                meta = process_metadata.get(key, {})
                running = proc.is_alive()
                return {
                    "url": meta.get("masked_url") or masked,
                    "masked_url": meta.get("masked_url") or masked,
                    "camera_id": meta.get("camera_id") or camera_id,
                    "process_id": proc.pid,
                    "started_at": meta.get("started_at"),
                    "is_running": running,
                    "status": "running" if running else "stopped",
                }
            return {
                "url": masked,
                "masked_url": masked,
                "camera_id": camera_id,
                "process_id": None,
                "is_running": False,
                "status": "not_started",
            }

        streams = []
        for key, proc in active_processes.items():
            meta = process_metadata.get(key, {})
            running = proc.is_alive()
            masked = meta.get("masked_url") or mask_source_uri(key)
            streams.append(
                {
                    "url": masked,
                    "masked_url": masked,
                    "camera_id": meta.get("camera_id"),
                    "process_id": proc.pid,
                    "started_at": meta.get("started_at"),
                    "is_running": running,
                    "status": "running" if running else "stopped",
                }
            )
        return {
            "active_streams": len(streams),
            "streams": streams,
        }


@router_tracking.get("/status")
def get_stream_status(
    url_rtsp: Optional[str] = None,
    stream_source_type: Optional[str] = None,
    camera_id: Optional[str] = None,
):
    """Query status of active AI tracking streams without exposing raw credentials."""
    return _query_status_payload(url_rtsp, stream_source_type, camera_id)


@router_tracking.post("/status")
def post_stream_status(payload: StatusRequest):
    """POST variant of stream status query (avoids credentials in URL query string)."""
    return _query_status_payload(payload.url_rtsp, payload.stream_source_type, payload.camera_id)


def _stop_tracking_sync(
    url_rtsp: Optional[str] = None,
    stream_source_type: Optional[str] = None,
    camera_id: Optional[str] = None,
    stop_live: bool = False,
) -> Dict[str, Any]:
    with stream_lock:
        _prune_dead_processes_locked()
        key, masked = _resolve_registry_key(url_rtsp, stream_source_type, camera_id)

        if stop_live and key:
            stream_hub.stop_by_key(key)

        if not key or key not in active_processes:
            return {
                "status_code": status.HTTP_200_OK,
                "stopped": True,
                "was_running": False,
                "status": "already_stopped",
                "url": masked,
                "masked_url": masked,
                "camera_id": camera_id,
                "active_streams_count": len(active_processes),
            }

        proc = active_processes.pop(key)
        event = stop_signals.pop(key, None)
        meta = process_metadata.pop(key, {})
        resolved_cam_id = meta.get("camera_id") or camera_id
        if resolved_cam_id and camera_id_index.get(resolved_cam_id) == key:
            camera_id_index.pop(resolved_cam_id, None)
        masked_label = meta.get("masked_url") or masked
        remaining_masked = [
            m.get("masked_url") or mask_source_uri(k) for k, m in process_metadata.items()
        ]

    _terminate_process_sync(proc, event, masked_label, timeout=4.0)

    return {
        "status_code": status.HTTP_200_OK,
        "stopped": True,
        "was_running": True,
        "status": "stopped",
        "message": f"Đã dừng tiến trình AI cho {masked_label}",
        "camera_id": resolved_cam_id,
        "masked_url": masked_label,
        "active_streams": remaining_masked,
        "active_streams_count": len(remaining_masked),
    }


@router_tracking.post("/stopped", status_code=status.HTTP_200_OK)
async def stop_tracking_post(payload: StopTrackingRequest):
    """Stop AI tracking process cleanly via JSON body (recommended secure path)."""
    return await asyncio.to_thread(
        _stop_tracking_sync,
        payload.url_rtsp,
        payload.stream_source_type,
        payload.camera_id,
        payload.stop_live,
    )


@router_tracking.get("/stopped", status_code=status.HTTP_200_OK)
async def stop_tracking_get(
    url_rtsp: Optional[str] = None,
    stream_source_type: Optional[str] = None,
    camera_id: Optional[str] = None,
    stop_live: bool = False,
):
    """Backward-compatible GET stop endpoint (normalized key, synchronous process termination)."""
    if not url_rtsp and not camera_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Thiếu camera_id hoặc url_rtsp để dừng tiến trình AI.",
        )
    return await asyncio.to_thread(
        _stop_tracking_sync,
        url_rtsp,
        stream_source_type,
        camera_id,
        stop_live,
    )


async def _serve_snapshot(
    url_rtsp: str,
    stream_source_type: Optional[str] = None,
    timeout_sec: Optional[float] = None,
) -> Response:
    canonical_key, detected_type, _ = normalize_source_uri(url_rtsp, stream_source_type)
    cached_jpeg = stream_hub.get_cached_jpeg(canonical_key, max_age_sec=2.0)
    if cached_jpeg:
        return Response(content=cached_jpeg, media_type="image/jpeg")

    probe = await asyncio.to_thread(
        probe_camera_source,
        url_rtsp,
        detected_type,
        timeout_sec,
        True,
    )
    if not probe.get("ok") or not probe.get("snapshot_bytes"):
        raise HTTPException(
            status_code=_error_code_to_http_status(probe.get("error_code")),
            detail=probe.get("message") or "Không thể chụp khung hình từ camera.",
        )

    return Response(content=probe["snapshot_bytes"], media_type="image/jpeg")


@router_tracking.post("/snapshot")
async def post_snapshot(payload: SnapshotRequest):
    """Capture single JPEG snapshot from RTSP, VIDEO_FILE, or WEBCAM via JSON body."""
    return await _serve_snapshot(payload.url_rtsp, payload.stream_source_type, payload.timeout_sec)


@router_tracking.get("/snapshot")
async def get_snapshot(
    url_rtsp: str,
    stream_source_type: Optional[str] = None,
    timeout_sec: Optional[float] = None,
):
    """Backward-compatible GET snapshot endpoint with timeout & validation."""
    return await _serve_snapshot(url_rtsp, stream_source_type, timeout_sec)


async def _mjpeg_async_generator(
    http_request: Request,
    session,
    first_jpeg: Optional[bytes],
    first_seq: int = 0,
    stall_timeout_sec: float = 8.0,
):
    last_seq = first_seq
    last_frame_at = time.monotonic()
    try:
        if first_jpeg is not None:
            yield (
                b"--frame\r\n"
                b"Content-Type: image/jpeg\r\n\r\n" + first_jpeg + b"\r\n"
            )

        while True:
            if await http_request.is_disconnected():
                break

            seq, jpeg_bytes, finished, _ = await asyncio.to_thread(
                session.wait_next_frame, last_seq, 0.5
            )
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
                logging.warning(
                    f"[StreamHub] Live MJPEG generator timed out: {session.masked_url}"
                )
                break
    finally:
        session.remove_subscriber()


async def _serve_live_stream(
    http_request: Request,
    url_rtsp: str,
    stream_source_type: Optional[str] = None,
) -> StreamingResponse:
    canonical_key, detected_type, open_target = normalize_source_uri(
        url_rtsp, stream_source_type
    )
    masked_url = mask_source_uri(url_rtsp) or canonical_key

    validation_error = _validate_before_open(
        canonical_key, detected_type, open_target, masked_url
    )
    if validation_error:
        raise HTTPException(
            status_code=_error_code_to_http_status(validation_error.get("error_code")),
            detail=validation_error.get("message"),
        )

    try:
        session = stream_hub.acquire(canonical_key, open_target, detected_type, masked_url)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc))

    seq, first_jpeg, finished, err = await asyncio.to_thread(
        session.wait_next_frame, 0, float(settings.PROBE_TIMEOUT_SEC)
    )
    if first_jpeg is None:
        session.remove_subscriber()
        detail = err or (
            f"Quá thời gian chờ khung hình trực tiếp từ {masked_url}."
            if not finished
            else f"Không thể đọc luồng video từ {masked_url}."
        )
        status_code = (
            status.HTTP_504_GATEWAY_TIMEOUT
            if not finished and err is None
            else status.HTTP_502_BAD_GATEWAY
        )
        raise HTTPException(status_code=status_code, detail=detail)

    return StreamingResponse(
        _mjpeg_async_generator(http_request, session, first_jpeg, seq),
        media_type="multipart/x-mixed-replace; boundary=frame",
        headers={
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router_tracking.post("/live")
async def post_live_stream(http_request: Request, payload: LiveStreamRequest):
    """MJPEG live stream via POST JSON body (keeps credentials out of URL)."""
    return await _serve_live_stream(
        http_request, payload.url_rtsp, payload.stream_source_type
    )


@router_tracking.get("/live")
async def get_live_stream(
    http_request: Request,
    url_rtsp: str,
    stream_source_type: Optional[str] = None,
):
    """Backward-compatible GET MJPEG live stream with shared capture & disconnect cleanup."""
    return await _serve_live_stream(http_request, url_rtsp, stream_source_type)


@router_tracking.get("/live-data")
def get_live_tracking_data(camera_id: str):
    """Return real-time bounding boxes & tracking data for camera_id from Redis."""
    try:
        from app.core.redis import redis_client
        import json

        raw = redis_client.get(f"live_tracks:{camera_id}")
        if raw:
            data = json.loads(raw)
            if time.time() - data.get("timestamp", 0) > 4.0:
                data["tracks"] = []
                data["count"] = 0
            return data
    except Exception as e:
        logging.debug(f"[live-data] Redis read error: {e}")

    return {
        "camera_id": camera_id,
        "timestamp": time.time(),
        "frame_width": 1920,
        "frame_height": 1080,
        "coordinate_space": "original",
        "tracks": [],
        "count": 0,
        "status": "idle",
    }


@router_tracking.get("/analytics-events")
def get_analytics_events(camera_id: str, limit: int = 30):
    """Return recent real Zone & Dwell analytics events published by Analytics Service."""
    safe_limit = max(1, min(int(limit), 100))
    try:
        from app.core.redis import redis_client
        import json

        raw_items = redis_client.lrange(f"analytics_events:{camera_id}", 0, safe_limit - 1)
        events = []
        for raw in raw_items or []:
            try:
                text = raw.decode("utf-8") if isinstance(raw, bytes) else raw
                events.append(json.loads(text))
            except Exception:
                continue
        return {"camera_id": camera_id, "events": events}
    except Exception as e:
        logging.debug(f"[analytics-events] Redis read error: {e}")
        return {"camera_id": camera_id, "events": []}
