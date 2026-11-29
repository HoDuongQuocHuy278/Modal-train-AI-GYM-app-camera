import json
import sys
import threading
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import httpx

ANALYTICS_ROOT = str(Path(__file__).resolve().parents[1])
if ANALYTICS_ROOT not in sys.path:
    sys.path.insert(0, ANALYTICS_ROOT)

from app.api.zone_client import extract_zones_payload, fetch_zones, resolve_zones_endpoint  # noqa: E402
from app.communication.event_dispatcher import EventDispatcher  # noqa: E402
from app.config import settings  # noqa: E402
from app.core.analyzer_registry import CameraAnalyzerRegistry  # noqa: E402
from app.core.zone_analysis import ZoneAnalysis  # noqa: E402
from app.processor import process_event  # noqa: E402
from app.schemas.tracking_event import TrackingEventSchema  # noqa: E402
from app.utils.zone_provider import ZoneProvider  # noqa: E402


def test_zone_client_unwraps_nestjs_response_and_handles_malformed_items():
    assert resolve_zones_endpoint().endswith("/zones")

    wrapped_payload = {
        "success": True,
        "statusCode": 200,
        "message": "",
        "data": [
            {
                "_id": "z1",
                "name": "Free Weights",
                "points": [[0.1, 0.1], [0.5, 0.1], [0.5, 0.5], [0.1, 0.5]],
                "zone_capacity": 40,
            },
            "corrupted-item",
            {"_id": "z-bad", "points": [[0.1, 0.1]]},  # < 3 points -> skipped safely
        ],
        "meta": {},
    }

    zones = extract_zones_payload(wrapped_payload)
    assert len(zones) == 1
    assert zones[0]["zone_id"] == "z1"
    assert zones[0]["is_active"] is True
    assert zones[0]["zone_capacity"] == 40


def test_zone_provider_survives_backend_disconnect_and_recovers():
    provider = ZoneProvider()

    # Transient backend failure returns empty safely and marks error fallback for fast retry
    with patch("app.utils.zone_provider.fetch_zones", side_effect=httpx.ConnectError("BE down")):
        assert provider.get_zones("CAM-01") == []

    # When BE comes back within error retry TTL, stale error entry expires after ZONE_CACHE_ERROR_RETRY_SEC
    provider._cache["CAM-01"]["fetched_at"] -= settings.ZONE_CACHE_ERROR_RETRY_SEC + 1.0
    sample_zone = [
        {"zone_id": "z1", "points": [[0.1, 0.1], [0.6, 0.1], [0.6, 0.6], [0.1, 0.6]], "is_active": True}
    ]
    with patch("app.utils.zone_provider.fetch_zones", return_value=sample_zone):
        loaded = provider.get_zones("CAM-01")
        assert len(loaded) == 1
        assert loaded[0]["zone_id"] == "z1"

    # Subsequent BE outage retains last known valid zones instead of wiping them
    provider._cache["CAM-01"]["fetched_at"] -= settings.ZONE_CACHE_TTL_SEC + 1.0
    with patch("app.utils.zone_provider.fetch_zones", side_effect=httpx.ConnectError("BE down again")):
        stale_kept = provider.get_zones("CAM-01")
        assert len(stale_kept) == 1
        assert stale_kept[0]["zone_id"] == "z1"


def test_zone_analysis_inside_outside_boundary_and_transitions():
    za = ZoneAnalysis()
    zones = [
        {
            "zone_id": "zone-A",
            "is_active": True,
            "points": [[0.2, 0.2], [0.5, 0.2], [0.5, 0.5], [0.2, 0.5]],
        },
        {
            "zone_id": "zone-B",
            "is_active": True,
            "points": [[0.6, 0.2], [0.9, 0.2], [0.9, 0.5], [0.6, 0.5]],
        },
        {
            "zone_id": "zone-Disabled",
            "is_active": False,
            "points": [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]],
        },
    ]

    # Boundary edge point on 1000x1000: (200.0, 350.0) lies directly on edge x=0.2 of zone-A
    hits, evts = za.analyze((200.0, 350.0), zones, track_id="P1", frame_w=1000, frame_h=1000)
    assert hits == ["zone-A"]
    assert evts == [{"track_id": "P1", "zone_id": "zone-A", "event": "ENTRY"}]

    # Move into zone-B -> TRANSITION
    hits2, evts2 = za.analyze((750.0, 350.0), zones, track_id="P1", frame_w=1000, frame_h=1000)
    assert hits2 == ["zone-B"]
    assert evts2 == [{"track_id": "P1", "from_zone_id": "zone-A", "to_zone_id": "zone-B", "event": "TRANSITION"}]

    # Outside all active zones (zone-Disabled skipped) -> EXIT
    hits3, evts3 = za.analyze((50.0, 50.0), zones, track_id="P1", frame_w=1000, frame_h=1000)
    assert hits3 == []
    assert evts3 == [{"track_id": "P1", "zone_id": "zone-B", "event": "EXIT"}]


def test_full_analytics_pipeline_dwell_entry_exit_and_dedup():
    provider = MagicMock(spec=ZoneProvider)
    provider.get_zones.return_value = [
        {
            "zone_id": "zone-1",
            "is_active": True,
            "points": [[0.1, 0.1], [0.6, 0.1], [0.6, 0.6], [0.1, 0.6]],
        }
    ]
    registry = CameraAnalyzerRegistry(
        provider,
        default_w=1920,
        default_h=1080,
        dwell_iou_threshold=0.7,
        dwell_time_threshold_sec=2.0,
        ping_threshold=5.0,
    )

    published_streams = []

    class _MemProducer:
        def publish(self, stream_name, message):
            published_streams.append((stream_name, message))

        def record_recent_event(self, _cam, _msg):
            return None

    dispatcher = EventDispatcher(
        _MemProducer(),
        zone_stream="zone_events",
        dwell_stream="dwell_events",
        dwell_ping_stream="dwell_ping",
        heatmap_stream="heatmap_events",
        heatmap_interval_sec=0.0,
    )

    base_ts = 1000.0
    bbox = [400.0, 200.0, 600.0, 500.0]  # Center (500, 350) inside zone-1 of 1920x1080

    # Frame 1 (t=1000): person enters zone-1
    ev1 = TrackingEventSchema(
        camera_id="CAM-01",
        timestamp=base_ts,
        frame_width=1920,
        frame_height=1080,
        coordinate_space="original",
        tracks=[{"id": "PERSON-001", "bbox": bbox}],
    )
    out1 = process_event(ev1, registry, dispatcher)
    assert any(e.event_type == "zone_entry" and e.zone_id == "zone-1" for e in out1)

    # Exact duplicate frame at same timestamp -> skipped cleanly
    out_dup = process_event(ev1, registry, dispatcher)
    assert out_dup == []

    # Frame 2 (t=1006): same bbox after 6s (> ping_threshold=5s) -> triggers dwell_ping with zone_id="zone-1"
    ev2 = TrackingEventSchema(
        camera_id="CAM-01",
        timestamp=base_ts + 6.0,
        frame_width=1920,
        frame_height=1080,
        tracks=[{"id": "PERSON-001", "bbox": bbox}],
    )
    out2 = process_event(ev2, registry, dispatcher)
    pings = [e for e in out2 if e.event_type == "dwell_ping"]
    assert len(pings) == 1
    assert pings[0].zone_id == "zone-1"
    assert pings[0].dwell_time >= 6.0

    # Frame 3 (t=1013): empty tracks after > TRACK_EXIT_TIMEOUT_SEC -> expires track, emits zone_exit + dwell_stop
    ev3 = TrackingEventSchema(
        camera_id="CAM-01",
        timestamp=base_ts + 6.0 + settings.TRACK_EXIT_TIMEOUT_SEC + 1.0,
        frame_width=1920,
        frame_height=1080,
        tracks=[],
    )
    out3 = process_event(ev3, registry, dispatcher)
    assert any(e.event_type == "zone_exit" and e.zone_id == "zone-1" for e in out3)
    assert any(e.event_type == "dwell_stop" and e.zone_id == "zone-1" for e in out3)


def test_run_analytics_recovers_when_redis_temporarily_unavailable():
    from app import run as runner  # noqa: E402

    stop_evt = threading.Event()
    calls = {"read": 0, "acks": []}

    sample_event = json.dumps(
        {
            "camera_id": "CAM-01",
            "timestamp": 2000.0,
            "frame_width": 1920,
            "frame_height": 1080,
            "tracks": [{"id": "P-1", "bbox": [100.0, 100.0, 200.0, 300.0]}],
        }
    ).encode("utf-8")

    class _RecoveringConsumer:
        def __init__(self, **_kw):
            pass

        def ensure_group(self):
            return True

        def read(self):
            calls["read"] += 1
            if calls["read"] == 1:
                raise ConnectionError("Redis temporarily disconnected")
            yield b"1-0", sample_event
            stop_evt.set()

        def ack(self, msg_id):
            calls["acks"].append(msg_id)

    processed = []

    with (
        patch.object(runner, "RedisConsumer", _RecoveringConsumer),
        patch.object(runner, "RedisProducer", MagicMock),
        patch.object(runner, "ZoneProvider", MagicMock),
        patch.object(runner, "process_event", side_effect=lambda e, *_a: processed.append(e)),
        patch.object(runner.settings, "REDIS_RECONNECT_INITIAL_SEC", 0.05),
        patch.object(runner.settings, "REDIS_RECONNECT_MAX_SEC", 0.1),
    ):
        runner.run_analytics(stop_event=stop_evt)

    assert calls["read"] == 2
    assert len(processed) == 1
    assert calls["acks"] == [b"1-0"]
