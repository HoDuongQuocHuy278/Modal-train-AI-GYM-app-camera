import cv2
import numpy as np


class ZoneAnalysis:
    def __init__(self):
        self.status_person_run: dict[str, str] = {}

    def _to_pixel_points(self, points, frame_w: int, frame_h: int):
        if not points:
            return points
        flat = [float(v) for pair in points for v in pair]
        is_normalized = all(0.0 <= v <= 1.0 for v in flat)
        if is_normalized and frame_w > 0 and frame_h > 0:
            # Keep floating-point coordinates to avoid off-by-1 rounding drift at polygon boundaries
            return [[float(x) * frame_w, float(y) * frame_h] for x, y in points]
        return [[float(x), float(y)] for x, y in points]

    def pointpolygon(self, point, polygon_points) -> bool:
        if not polygon_points or len(polygon_points) < 3:
            return False
        pt = (float(point[0]), float(point[1]))
        contour = np.array(polygon_points, dtype=np.float32).reshape((-1, 1, 2))
        return cv2.pointPolygonTest(contour, pt, False) >= 0

    def analyze(self, point, list_zones, track_id=None, frame_w: int = 0, frame_h: int = 0):
        hit_zones = []
        events = []
        if track_id is None:
            return hit_zones, events

        current_zone_id = "OUTSIDE"
        if list_zones:
            for zone in list_zones:
                is_active = (
                    zone.get("is_active", True)
                    if isinstance(zone, dict)
                    else getattr(zone, "is_active", True)
                )
                if is_active is False:
                    continue

                points = zone.get("points") if isinstance(zone, dict) else getattr(zone, "points", None)
                zone_id = (
                    zone.get("zone_id") or zone.get("_id") or zone.get("name") or "unknown"
                    if isinstance(zone, dict)
                    else getattr(zone, "zone_id", "unknown")
                )

                if points and len(points) >= 3:
                    pixel_points = self._to_pixel_points(points, frame_w, frame_h)
                    if self.pointpolygon(point, pixel_points):
                        current_zone_id = str(zone_id)
                        hit_zones.append(current_zone_id)
                        break

        last_zone_id = self.status_person_run.get(track_id, "OUTSIDE")

        if current_zone_id != last_zone_id:
            if last_zone_id == "OUTSIDE" and current_zone_id != "OUTSIDE":
                events.append({"track_id": track_id, "zone_id": current_zone_id, "event": "ENTRY"})
            elif last_zone_id != "OUTSIDE" and current_zone_id == "OUTSIDE":
                events.append({"track_id": track_id, "zone_id": last_zone_id, "event": "EXIT"})
            elif last_zone_id != "OUTSIDE" and current_zone_id != "OUTSIDE":
                events.append(
                    {
                        "track_id": track_id,
                        "from_zone_id": last_zone_id,
                        "to_zone_id": current_zone_id,
                        "event": "TRANSITION",
                    }
                )
            self.status_person_run[track_id] = current_zone_id

        return hit_zones, events

    def handle_track_exit(self, track_id) -> list[dict]:
        """Emit EXIT when a previously tracked person leaves the camera view completely."""
        last_zone_id = self.status_person_run.pop(track_id, None)
        if last_zone_id and last_zone_id != "OUTSIDE":
            return [{"track_id": track_id, "zone_id": last_zone_id, "event": "EXIT"}]
        return []

    def cleanup_event_person_zone(self, track_id):
        if track_id in self.status_person_run:
            del self.status_person_run[track_id]

    def draw_zones(self, frame, list_zones, frame_w: int = 0, frame_h: int = 0):
        if list_zones is None or frame is None:
            return frame

        for zone in list_zones:
            points = zone.get("points") if isinstance(zone, dict) else getattr(zone, "points", None)
            zone_id = zone.get("zone_id", "unknown") if isinstance(zone, dict) else getattr(zone, "zone_id", "unknown")
            if not points or len(points) < 3:
                continue

            pixel_points = self._to_pixel_points(points, frame_w, frame_h)
            contour = np.array(pixel_points, dtype=np.int32).reshape((-1, 1, 2))
            cv2.polylines(frame, [contour], isClosed=True, color=(255, 255, 0), thickness=2)
            cv2.putText(
                frame,
                str(zone_id),
                (int(contour[0][0][0]), int(contour[0][0][1]) - 10),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (255, 255, 0),
                2,
            )
        return frame
