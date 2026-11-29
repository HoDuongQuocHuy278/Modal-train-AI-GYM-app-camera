import json
import sys
import threading
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import numpy as np
from fastapi.testclient import TestClient

SERVICE_ROOT = str(Path(__file__).resolve().parents[1])
if SERVICE_ROOT not in sys.path:
    sys.path.insert(0, SERVICE_ROOT)

from app.main import app  # noqa: E402
from app.utils.image_utils import letterbox, unletterbox_bbox  # noqa: E402


def test_letterbox_and_unletterbox_preserves_original_16_9_and_4_3_coordinates():
    # Case 1: 16:9 HD frame (1920x1080) -> 640x640 letterbox adds 140px top/bottom padding
    frame_16_9 = np.zeros((1080, 1920, 3), dtype=np.uint8)
    lb_img, meta = letterbox(frame_16_9, target_size=(640, 640))
    assert lb_img.shape == (640, 640, 3)
    assert meta["original_w"] == 1920
    assert meta["original_h"] == 1080
    assert meta["pad_top"] == 140

    # Original bbox in 1920x1080: [480, 270, 960, 810]
    ox1, oy1, ox2, oy2 = 480.0, 270.0, 960.0, 810.0
    lb_bbox = [
        ox1 * meta["ratio_w"] + meta["pad_left"],
        oy1 * meta["ratio_h"] + meta["pad_top"],
        ox2 * meta["ratio_w"] + meta["pad_left"],
        oy2 * meta["ratio_h"] + meta["pad_top"],
    ]

    recovered = unletterbox_bbox(lb_bbox, meta, coordinate_space="letterbox")
    assert recovered is not None
    assert abs(recovered[0] - ox1) < 1.5
    assert abs(recovered[1] - oy1) < 1.5
    assert abs(recovered[2] - ox2) < 1.5
    assert abs(recovered[3] - oy2) < 1.5

    # Must NEVER transform twice if already in original frame space
    unchanged = unletterbox_bbox(recovered, meta, coordinate_space="original")
    assert unchanged == recovered

    # Case 2: 4:3 frame (800x600) -> vertical padding
    frame_4_3 = np.zeros((600, 800, 3), dtype=np.uint8)
    _, meta43 = letterbox(frame_4_3, target_size=(640, 640))
    lb43 = [
        200.0 * meta43["ratio_w"] + meta43["pad_left"],
        150.0 * meta43["ratio_h"] + meta43["pad_top"],
        600.0 * meta43["ratio_w"] + meta43["pad_left"],
        450.0 * meta43["ratio_h"] + meta43["pad_top"],
    ]
    rec43 = unletterbox_bbox(lb43, meta43, coordinate_space="letterbox")
    assert rec43 is not None
    assert abs(rec43[0] - 200.0) < 1.5
    assert abs(rec43[3] - 450.0) < 1.5


def test_stream_processor_unletterbox_and_redis_resilience():
    """Verify StreamProcessor outputs original-frame coords and survives Redis outages & stream drops."""
    # Stub heavy AI modules before importing StreamProcessor (so PyTorch/YOLO isn't required in test env)
    dummy_track = SimpleNamespace(
        track_id=7,
        final_track_id="PERSON-007",
        score=0.92,
        area=4500.0,
        is_confirmed=lambda: True,
        to_ltrb=lambda: [160.0, 230.0, 320.0, 410.0],  # Letterbox coords inside 640x640
        get_crop=lambda f: f[230:410, 160:320],
    )

    class _FakeTracker:
        def __init__(self, *_a, **_kw):
            pass

        def process_single_frame(self, _frame):
            return [dummy_track]

    class _FakeOSNet:
        compiled_model = None

        def extract_body_attributes(self, _crop):
            return {"upper_color_hex": "#7061c9"}

    frame_hd = np.zeros((1080, 1920, 3), dtype=np.uint8)
    lb_frame, lb_meta = letterbox(frame_hd, (640, 640))

    class _FakeStreamReader:
        def __init__(self, **_kw):
            self.running = True
            self._calls = 0

        def start_read(self, *_a, **_kw):
            return None

        def get_frame(self, timeout=0.1):
            self._calls += 1
            if self._calls <= 2:
                return lb_frame.copy(), lb_meta
            # Simulate camera unexpectedly disconnecting during tracking
            self.running = False
            return None, None

        def stop(self):
            self.running = False

    published_payloads = []

    class _FlakyRedisPublisher:
        def __init__(self):
            self._calls = 0
            self.redis_client = MagicMock()
            self.redis_client.set.side_effect = ConnectionError("Redis temporarily down")

        def publish(self, _channel, message):
            self._calls += 1
            if self._calls == 1:
                raise RuntimeError("Redis temporarily unavailable")
            published_payloads.append(message)
            return b"1-0"

    fake_modules = {
        "app.core.object_tracking": SimpleNamespace(ObjectTracking=_FakeTracker),
        "app.core.osnet_reid": SimpleNamespace(OSNetReID=_FakeOSNet),
    }

    with (
        patch.dict(sys.modules, fake_modules),
        patch("app.core.redis.refresh_ttl", side_effect=ConnectionError("Redis down")),
        patch("app.config.Settings.read_yaml_config", return_value={}),
    ):
        from app.processing import stream_processing  # noqa: E402

        with (
            patch.object(stream_processing, "StreamReader", _FakeStreamReader),
            patch.object(stream_processing, "RedisPublisher", _FlakyRedisPublisher),
        ):
            proc = stream_processing.StreamProcessor()
            stop_evt = threading.Event()
            proc.process_stream("rtsp://example/live", [], "CAM-01", "L1", stop_evt, "RTSP")

    # Frame 1 publish failed (survived), disconnection event was published next cleanly
    assert any(p.get("status") == "disconnected" and p.get("tracks") == [] for p in published_payloads)

    # Now test happy Redis publish for original frame coordinates verification
    published_ok = []

    class _HealthyReader(_FakeStreamReader):
        def get_frame(self, timeout=0.1):
            self._calls += 1
            if self._calls <= 2:
                return lb_frame.copy(), lb_meta
            self.running = False
            return None, None

    class _OkPublisher:
        def __init__(self):
            self.redis_client = MagicMock()

        def publish(self, _channel, msg):
            published_ok.append(msg)
            return b"1-0"

    with (
        patch.dict(sys.modules, fake_modules),
        patch("app.core.redis.refresh_ttl"),
        patch("app.config.Settings.read_yaml_config", return_value={}),
    ):
        from app.processing import stream_processing  # noqa: E402

        with (
            patch.object(stream_processing, "StreamReader", _HealthyReader),
            patch.object(stream_processing, "RedisPublisher", _OkPublisher),
        ):
            proc2 = stream_processing.StreamProcessor()
            proc2.process_stream("rtsp://example/live", [], "CAM-01", "L1", threading.Event(), "RTSP")

    streaming_msgs = [m for m in published_ok if m.get("status") == "streaming"]
    assert len(streaming_msgs) >= 1
    evt = streaming_msgs[0]
    assert evt["frame_width"] == 1920
    assert evt["frame_height"] == 1080
    assert evt["coordinate_space"] == "original"
    bbox = evt["tracks"][0]["bbox"]
    # Letterbox [160, 230, 320, 410] on 1920x1080 -> [480, 270, 960, 810]
    assert abs(bbox[0] - 480.0) < 1.5
    assert abs(bbox[1] - 270.0) < 1.5
    assert abs(bbox[2] - 960.0) < 1.5
    assert abs(bbox[3] - 810.0) < 1.5


def test_analytics_events_endpoint_handles_redis_data_and_outage():
    client = TestClient(app)

    fake_redis = MagicMock()
    fake_redis.lrange.return_value = [
        json.dumps({"event_type": "zone_entry", "camera_id": "CAM-01", "track_id": "PERSON-001", "zone_id": "z1", "timestamp": 1700000000}).encode("utf-8")
    ]
    with patch("app.core.redis.redis_client", fake_redis):
        resp = client.get("/api/v1/tracking/analytics-events?camera_id=CAM-01")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data["events"]) == 1
        assert data["events"][0]["event_type"] == "zone_entry"

    fake_redis.lrange.side_effect = ConnectionError("Redis offline")
    with patch("app.core.redis.redis_client", fake_redis):
        resp_err = client.get("/api/v1/tracking/analytics-events?camera_id=CAM-01")
        assert resp_err.status_code == 200
        assert resp_err.json() == {"camera_id": "CAM-01", "events": []}
