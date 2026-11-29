import os
import socket
import sys
import threading
import time
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

SERVICE_ROOT = str(Path(__file__).resolve().parents[1])
if SERVICE_ROOT not in sys.path:
    sys.path.insert(0, SERVICE_ROOT)

from app.main import app  # noqa: E402
from app.api.v1 import tracking_router  # noqa: E402
from app.processing.stream_hub import SharedStreamHub  # noqa: E402
from app.processing.stream_reader import StreamReader  # noqa: E402
from app.utils.path_utils import mask_source_uri, normalize_source_uri  # noqa: E402
from tests.worker_stub import real_subprocess_worker  # noqa: E402


@pytest.fixture
def sample_video_file(tmp_path: Path) -> str:
    video_path = tmp_path / "sample_gym.avi"
    fourcc = cv2.VideoWriter_fourcc(*"MJPG")
    writer = cv2.VideoWriter(str(video_path), fourcc, 20.0, (320, 240))
    assert writer.isOpened(), "Failed to create temporary test video with OpenCV"
    try:
        for idx in range(30):
            frame = np.zeros((240, 320, 3), dtype=np.uint8)
            frame[:, :] = (30, 80, (idx * 7) % 255)
            cv2.putText(
                frame,
                f"Frame {idx}",
                (20, 120),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.8,
                (255, 255, 255),
                2,
            )
            writer.write(frame)
    finally:
        writer.release()
    assert video_path.exists() and video_path.stat().st_size > 0
    return str(video_path)


@pytest.fixture(autouse=True)
def cleanup_registry():
    yield
    tracking_router.shutdown_all_streams()


def test_masking_and_path_normalization_consistency(sample_video_file: str):
    # Complex RTSP credentials containing ':' and query tokens
    raw_rtsp = "rtsp://admin:P@ss:123@192.168.1.50:554/cam/real?token=abc123&subtype=1"
    masked = mask_source_uri(raw_rtsp)
    assert "P@ss:123" not in masked
    assert "abc123" not in masked
    assert masked.startswith("rtsp://admin:***@192.168.1.50:554/")

    # Windows backslash vs forward slash canonical key equivalence
    win_style = sample_video_file.replace("/", "\\")
    posix_style = sample_video_file.replace("\\", "/")
    k1, t1, _ = normalize_source_uri(win_style, "VIDEO_FILE")
    k2, t2, _ = normalize_source_uri(posix_style, "VIDEO_FILE")
    assert t1 == t2 == "VIDEO_FILE"
    assert k1 == k2

    # Webcam numeric normalization
    wk, wt, wtarget = normalize_source_uri("0", "WEBCAM")
    assert wt == "WEBCAM"
    assert wk == "webcam:0"
    assert wtarget == 0 and isinstance(wtarget, int)


def test_connection_probe_valid_rtsp_mocked_capture_and_no_secret_leak():
    """Verify valid RTSP probe path reads frame metadata + snapshot and masks password."""
    client = TestClient(app)
    fake_frame = np.full((720, 1280, 3), 90, dtype=np.uint8)
    opened = []

    class _FakeRtspCap:
        def isOpened(self):
            return True

        def set(self, *_args):
            return True

        def get(self, prop):
            if prop == cv2.CAP_PROP_FPS:
                return 25.0
            return 0.0

        def read(self):
            return True, fake_frame

        def release(self):
            return None

    def _fake_open(target, source_type, **_kwargs):
        opened.append((target, source_type))
        return _FakeRtspCap()

    with patch("app.utils.capture_utils.open_video_capture", side_effect=_fake_open):
        resp = client.post(
            "/api/v1/tracking/test-connection",
            json={
                "url_rtsp": "rtsp://admin:MyRtspPass!99@192.168.1.50:554/live",
                "stream_source_type": "RTSP",
                "include_snapshot": True,
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["ok"] is True
        assert body["source_type"] == "RTSP"
        assert body["width"] == 1280
        assert body["height"] == 720
        assert body["fps"] == 25.0
        assert body["snapshot_base64"].startswith("data:image/jpeg;base64,")
        assert "MyRtspPass!99" not in resp.text
        assert opened == [("rtsp://admin:MyRtspPass!99@192.168.1.50:554/live", "RTSP")]


def test_connection_probe_invalid_rtsp_and_no_secret_leak():
    client = TestClient(app)
    resp = client.post(
        "/api/v1/tracking/test-connection",
        json={
            "url_rtsp": "http://admin:SuperSecret99@192.168.1.10/stream",
            "stream_source_type": "RTSP",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["ok"] is False
    assert body["error_code"] == "INVALID_URL"
    assert "SuperSecret99" not in resp.text


def test_connection_probe_offline_rtsp_timeout_does_not_hang():
    """Hold TCP socket open without sending RTSP response to verify real bounded timeout."""
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.bind(("127.0.0.1", 0))
    srv.listen(2)
    port = srv.getsockname()[1]
    held_conns = []
    stop_srv = threading.Event()

    def _accept_blackhole():
        srv.settimeout(0.2)
        while not stop_srv.is_set():
            try:
                conn, _ = srv.accept()
                held_conns.append(conn)
            except socket.timeout:
                continue
            except OSError:
                break

    t = threading.Thread(target=_accept_blackhole, daemon=True)
    t.start()

    try:
        client = TestClient(app)
        t0 = time.monotonic()
        resp = client.post(
            "/api/v1/tracking/test-connection",
            json={
                "url_rtsp": f"rtsp://admin:TopSecretPwd@127.0.0.1:{port}/live/ch0",
                "stream_source_type": "RTSP",
                "timeout_sec": 1.5,
            },
        )
        elapsed = time.monotonic() - t0
        assert elapsed < 4.5, f"Probe hung for {elapsed:.2f}s"
        assert resp.status_code == 200
        body = resp.json()
        assert body["ok"] is False
        assert body["error_code"] in ("TIMEOUT", "OPEN_FAILED", "NO_FRAME")
        assert "TopSecretPwd" not in resp.text
    finally:
        stop_srv.set()
        for c in held_conns:
            try:
                c.close()
            except Exception:
                pass
        srv.close()


def test_connection_probe_video_file_valid_and_missing(sample_video_file: str):
    client = TestClient(app)

    # Valid video file
    ok_resp = client.post(
        "/api/v1/tracking/test-connection",
        json={
            "url_rtsp": sample_video_file,
            "stream_source_type": "VIDEO_FILE",
            "include_snapshot": True,
        },
    )
    assert ok_resp.status_code == 200
    ok_body = ok_resp.json()
    assert ok_body["ok"] is True
    assert ok_body["width"] == 320
    assert ok_body["height"] == 240
    assert ok_body["snapshot_base64"].startswith("data:image/jpeg;base64,")

    # Missing video file
    miss_resp = client.post(
        "/api/v1/tracking/test-connection",
        json={
            "url_rtsp": "storage/videos/non_existent_video_file_12345.mp4",
            "stream_source_type": "VIDEO_FILE",
        },
    )
    assert miss_resp.status_code == 200
    miss_body = miss_resp.json()
    assert miss_body["ok"] is False
    assert miss_body["error_code"] == "FILE_NOT_FOUND"


def test_connection_probe_webcam_unavailable_and_mocked_available():
    client = TestClient(app)

    # Invalid webcam string
    bad_resp = client.post(
        "/api/v1/tracking/test-connection",
        json={"url_rtsp": "not-a-device", "stream_source_type": "WEBCAM"},
    )
    assert bad_resp.status_code == 200
    assert bad_resp.json()["ok"] is False
    assert bad_resp.json()["error_code"] == "WEBCAM_UNAVAILABLE"

    # Unavailable high index webcam 99
    unavail_resp = client.post(
        "/api/v1/tracking/test-connection",
        json={"url_rtsp": "99", "stream_source_type": "WEBCAM", "timeout_sec": 2.0},
    )
    assert unavail_resp.status_code == 200
    assert unavail_resp.json()["ok"] is False

    # Simulated available webcam device 0 (verifying integer 0 target passed to VideoCapture)
    fake_frame = np.full((480, 640, 3), 120, dtype=np.uint8)
    opened_targets = []

    class _FakeWebcamCap:
        def isOpened(self):
            return True

        def set(self, *_args):
            return True

        def get(self, prop):
            if prop == cv2.CAP_PROP_FPS:
                return 30.0
            return 0.0

        def read(self):
            return True, fake_frame

        def release(self):
            return None

    def _fake_open(target, source_type, **_kwargs):
        opened_targets.append((target, source_type))
        return _FakeWebcamCap()

    with patch("app.utils.capture_utils.open_video_capture", side_effect=_fake_open):
        avail_resp = client.post(
            "/api/v1/tracking/test-connection",
            json={"url_rtsp": "0", "stream_source_type": "WEBCAM"},
        )
        assert avail_resp.status_code == 200
        avail_body = avail_resp.json()
        assert avail_body["ok"] is True
        assert avail_body["width"] == 640
        assert avail_body["height"] == 480
        assert opened_targets == [(0, "WEBCAM")]


def test_snapshot_and_live_mjpeg_stream_cleanup_and_concurrency(sample_video_file: str):
    client = TestClient(app)

    # POST snapshot returns real JPEG bytes
    snap_resp = client.post(
        "/api/v1/tracking/snapshot",
        json={"url_rtsp": sample_video_file, "stream_source_type": "VIDEO_FILE"},
    )
    assert snap_resp.status_code == 200
    assert snap_resp.headers["content-type"].startswith("image/jpeg")
    assert snap_resp.content[:2] == b"\xff\xd8"  # JPEG SOI header

    # Missing file fails loudly instead of hanging or returning 200
    err_snap = client.post(
        "/api/v1/tracking/snapshot",
        json={"url_rtsp": "missing_file.mp4", "stream_source_type": "VIDEO_FILE"},
    )
    assert err_snap.status_code == 400

    # SharedStreamHub shares 1 capture across concurrent subscribers and stops cleanly on EOF
    hub = SharedStreamHub(max_streams=2)
    canonical_key, source_type, open_target = normalize_source_uri(
        sample_video_file, "VIDEO_FILE"
    )
    s1 = hub.acquire(canonical_key, open_target, source_type, canonical_key)
    s2 = hub.acquire(canonical_key, open_target, source_type, canonical_key)
    assert s1 is s2
    assert hub.active_count() == 1

    seq, jpg, _, _ = s1.wait_next_frame(0, timeout=3.0)
    assert seq >= 1 and jpg is not None and jpg[:2] == b"\xff\xd8"

    # Enforces concurrent stream limit cleanly
    with pytest.raises(RuntimeError):
        hub.acquire("other_1", open_target, source_type, "other_1")
        hub.acquire("other_2", open_target, source_type, "other_2")

    s1.remove_subscriber()
    s2.remove_subscriber()
    hub.stop_all()
    assert hub.active_count() == 0


def test_process_status_stopped_key_consistency_and_real_worker(
    sample_video_file: str, tmp_path: Path
):
    # Create second sample video for concurrent multi-camera test
    video_2 = tmp_path / "sample_gym_2.avi"
    video_2.write_bytes(Path(sample_video_file).read_bytes())

    client = TestClient(app)

    # Missing file rejected before spawning any process
    bad_start = client.post(
        "/api/v1/tracking/process",
        json={
            "url_rtsp": "does_not_exist.mp4",
            "stream_source_type": "VIDEO_FILE",
            "camera_id": "CAM-MISSING",
        },
    )
    assert bad_start.status_code == 400
    assert client.get("/api/v1/tracking/status").json()["active_streams"] == 0

    with patch.object(tracking_router, "run_stream_process", real_subprocess_worker):
        win_path_1 = sample_video_file.replace("/", "\\")
        posix_path_1 = sample_video_file.replace("\\", "/")

        # Start 2 cameras concurrently
        r1 = client.post(
            "/api/v1/tracking/process",
            json={
                "url_rtsp": win_path_1,
                "stream_source_type": "VIDEO_FILE",
                "camera_id": "CAM-01",
                "location_id": "L1",
            },
        )
        assert r1.status_code == 200
        b1 = r1.json()
        assert isinstance(b1["process_id"], int) and b1["process_id"] > 0

        r2 = client.post(
            "/api/v1/tracking/process",
            json={
                "url_rtsp": str(video_2),
                "stream_source_type": "VIDEO_FILE",
                "camera_id": "CAM-02",
                "location_id": "L2",
            },
        )
        assert r2.status_code == 200
        assert client.get("/api/v1/tracking/status").json()["active_streams"] == 2

        # Status lookup with DIFFERENT slash style must find same process!
        st = client.post(
            "/api/v1/tracking/status",
            json={"url_rtsp": posix_path_1, "stream_source_type": "VIDEO_FILE"},
        ).json()
        assert st["is_running"] is True
        assert st["process_id"] == b1["process_id"]

        # Stop CAM-01 using POSIX path while it was started using Windows backslashes
        stop1 = client.post(
            "/api/v1/tracking/stopped",
            json={"url_rtsp": posix_path_1, "stream_source_type": "VIDEO_FILE"},
        )
        assert stop1.status_code == 200
        assert stop1.json()["was_running"] is True
        assert stop1.json()["active_streams_count"] == 1

        # Stop CAM-02 by camera_id alone (no URL needed)
        stop2 = client.post(
            "/api/v1/tracking/stopped",
            json={"camera_id": "CAM-02", "stop_live": True},
        )
        assert stop2.status_code == 200
        assert stop2.json()["was_running"] is True
        assert stop2.json()["active_streams_count"] == 0
        assert client.get("/api/v1/tracking/status").json()["active_streams"] == 0


def test_stream_reader_reads_video_file_and_stops_cleanly(sample_video_file: str):
    reader = StreamReader(target_size=(320, 240), queue_size=2)
    stop_event = threading.Event()
    reader.start_read(sample_video_file, stream_source_type="VIDEO_FILE", stop_event=stop_event)

    frame, meta = reader.get_frame(timeout=3.0)
    assert frame is not None
    assert meta is not None
    assert meta["original_w"] == 320
    assert meta["original_h"] == 240

    reader.stop()
    assert reader.running is False
    assert reader.cap is None
