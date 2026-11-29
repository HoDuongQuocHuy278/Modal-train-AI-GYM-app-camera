import logging

from app.communication.event_dispatcher import EventDispatcher
from app.config import settings
from app.core.analyzer_registry import CameraAnalyzerRegistry
from app.schemas.tracking_event import TrackingEventSchema
from app.utils.event_builders import (
    bbox_center,
    build_dwell_events,
    build_heatmap_event,
    build_zone_events,
)

logger = logging.getLogger(__name__)


def process_event(
    event: TrackingEventSchema,
    registry: CameraAnalyzerRegistry,
    dispatcher: EventDispatcher,
) -> list:
    analyzers = registry.get_or_create(
        event.camera_id, frame_w=event.frame_width, frame_h=event.frame_height
    )

    last_ts = analyzers.get("last_timestamp")
    track_sig = tuple((t.id, tuple(round(v, 2) for v in t.bbox)) for t in event.tracks)
    if last_ts is not None:
        if event.timestamp < last_ts:
            logger.debug(
                f"[Processor] Ignoring out-of-order frame for {event.camera_id}: {event.timestamp} < {last_ts}"
            )
            return []
        if event.timestamp == last_ts and track_sig == analyzers.get("last_track_sig"):
            logger.debug(
                f"[Processor] Ignoring duplicate frame for {event.camera_id} at {event.timestamp}"
            )
            return []

    analyzers["last_timestamp"] = event.timestamp
    analyzers["last_track_sig"] = track_sig

    zones = registry.get_zones(event.camera_id)
    out_events = []
    track_zone_map: dict[str, str | None] = {}

    for track in event.tracks:
        center = bbox_center(track.bbox)

        hit_zones, zone_events = analyzers["zone"].analyze(
            center,
            zones,
            track_id=track.id,
            frame_w=analyzers["frame_w"],
            frame_h=analyzers["frame_h"],
        )
        out_events += build_zone_events(event.camera_id, event.timestamp, zone_events)

        current_zone_id = hit_zones[0] if hit_zones else None
        track_zone_map[track.id] = current_zone_id

        analyzers["dwell"].update_dwell_time(
            track.id,
            track.bbox,
            timestamp=event.timestamp,
            zone_id=current_zone_id,
        )
        analyzers["heatmap"].update_grid_cell(center[0], center[1])

    out_events += build_dwell_events(event.camera_id, analyzers["dwell"].get_new_events())

    ping_events = []
    for track in event.tracks:
        zone_id = track_zone_map.get(track.id)
        ping = analyzers["dwell"].alert_stopped_objects(
            track.id,
            zone_id=zone_id,
            timestamp=event.timestamp,
        )
        if ping:
            ping_events.append(ping)
    out_events += build_dwell_events(event.camera_id, ping_events)

    # Expire tracks that exited the camera frame cleanly (emits EXIT + final dwell_stop)
    expired_exit_events = analyzers["dwell"].cleanup_old_tracks(
        max_age=settings.TRACK_EXIT_TIMEOUT_SEC,
        zone_analyzer=analyzers["zone"],
        now=event.timestamp,
    )
    if expired_exit_events:
        out_events += build_zone_events(
            event.camera_id, event.timestamp, expired_exit_events
        )
    out_events += build_dwell_events(event.camera_id, analyzers["dwell"].get_new_events())

    out_events.append(
        build_heatmap_event(
            event.camera_id, event.timestamp, analyzers["heatmap"].get_payload_heatmap()
        )
    )

    for out_evt in out_events:
        dispatcher.dispatch(out_evt)

    return out_events
