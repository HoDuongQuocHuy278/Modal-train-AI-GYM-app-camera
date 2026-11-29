from app.config import settings
from app.core.dwelltime_analysis import DwellTimeAnalysis
from app.core.heatmap_analysis import HeatmapAnalysis
from app.core.zone_analysis import ZoneAnalysis
from app.utils.zone_provider import ZoneProvider


class CameraAnalyzerRegistry:
    def __init__(
        self,
        zone_provider: ZoneProvider,
        default_w: int,
        default_h: int,
        dwell_iou_threshold: float = 0.7,
        dwell_time_threshold_sec: float = 2.0,
        ping_threshold: float = 10.0,
    ):
        self._zone_provider = zone_provider
        self._default_w = default_w
        self._default_h = default_h
        self._dwell_iou_threshold = dwell_iou_threshold
        self._dwell_time_threshold_sec = dwell_time_threshold_sec
        self._ping_threshold = ping_threshold
        self._cameras: dict[str, dict] = {}

    def get_or_create(
        self, camera_id: str, frame_w: int | None = None, frame_h: int | None = None
    ) -> dict:
        fw = frame_w if (frame_w and frame_w > 0) else self._default_w
        fh = frame_h if (frame_h and frame_h > 0) else self._default_h

        if camera_id not in self._cameras:
            self._cameras[camera_id] = {
                "zone": ZoneAnalysis(),
                "dwell": DwellTimeAnalysis(
                    iou_threshold=self._dwell_iou_threshold,
                    time_threshold=self._dwell_time_threshold_sec,
                    ping_threshold=self._ping_threshold,
                    ping_cooldown_sec=settings.DWELL_PING_COOLDOWN_SEC,
                ),
                "heatmap": HeatmapAnalysis(fw, fh),
                "frame_w": fw,
                "frame_h": fh,
                "last_timestamp": None,
                "last_track_sig": None,
            }
        else:
            cam_state = self._cameras[camera_id]
            if frame_w and frame_h and (cam_state["frame_w"] != fw or cam_state["frame_h"] != fh):
                cam_state["frame_w"] = fw
                cam_state["frame_h"] = fh
                cam_state["heatmap"] = HeatmapAnalysis(fw, fh)

        return self._cameras[camera_id]

    def all_camera_ids(self) -> list[str]:
        return list(self._cameras.keys())

    def get_zones(self, camera_id: str) -> list[dict]:
        # Always read via ZoneProvider so TTL cache refreshes pick up edited zones
        return self._zone_provider.get_zones(camera_id)
