import time
import numpy as np


def calculate_iou(boxA, boxB):
    xA = max(boxA[0], boxB[0])
    yA = max(boxA[1], boxB[1])
    xB = min(boxA[2], boxB[2])
    yB = min(boxA[3], boxB[3])

    interArea = max(0.0, xB - xA + 1) * max(0.0, yB - yA + 1)
    if interArea == 0.0:
        return 0.0
    boxAArea = (boxA[2] - boxA[0] + 1) * (boxA[3] - boxA[1] + 1)
    boxBArea = (boxB[2] - boxB[0] + 1) * (boxB[3] - boxB[1] + 1)

    iou = interArea / float(boxAArea + boxBArea - interArea)
    return iou


class DwellTimeAnalysis:
    def __init__(
        self,
        iou_threshold: float = 0.7,
        time_threshold: float = 2.0,
        ping_threshold: float = 10.0,
        ping_cooldown_sec: float = 10.0,
    ):
        self.iou_threshold = iou_threshold
        self.time_threshold = time_threshold
        self.ping_threshold = ping_threshold
        self.ping_cooldown_sec = ping_cooldown_sec
        self.dwell_times: dict[str, dict] = {}
        self.finished_events: list[dict] = []

    def finalize_stop_event(self, track_id, timestamp: float | None = None):
        obj_dwell_time = self.dwell_times.get(track_id)
        if not obj_dwell_time or obj_dwell_time["dwell_time"] <= 0:
            return

        event_ts = float(timestamp) if timestamp is not None else time.time()
        event_stop_payload = {
            "track_id": track_id,
            "event_type": "dwell_stop",
            "dwell_time": round(obj_dwell_time["dwell_time"], 2),
            "pos_x": int(obj_dwell_time["last_pos"][0]),
            "pos_y": int(obj_dwell_time["last_pos"][1]),
            "zone_id": obj_dwell_time.get("current_zone"),
            "timestamp": event_ts,
        }

        self.finished_events.append(event_stop_payload)
        obj_dwell_time["dwell_time"] = 0.0
        obj_dwell_time["last_ping_at"] = None

    def update_dwell_time(
        self,
        track_id,
        current_pos,
        timestamp: float | None = None,
        zone_id: str | None = None,
    ):
        ts = float(timestamp) if timestamp is not None else time.time()
        current_pos_arr = np.array(current_pos, dtype=np.float32)

        if track_id not in self.dwell_times:
            self.dwell_times[track_id] = {
                "dwell_time": 0.0,
                "last_pos": current_pos_arr,
                "last_update": ts,
                "current_zone": zone_id,
                "last_ping_at": None,
                "active": True,
            }
            return

        obj_dwell_time = self.dwell_times[track_id]
        time_diff = ts - obj_dwell_time["last_update"]
        if time_diff < 0:
            # Ignore out-of-order stale frame timestamp without corrupting dwell duration
            return

        prev_zone = obj_dwell_time.get("current_zone")
        if prev_zone is not None and zone_id != prev_zone:
            if obj_dwell_time["dwell_time"] >= self.time_threshold:
                self.finalize_stop_event(track_id, timestamp=ts)
            else:
                obj_dwell_time["dwell_time"] = 0.0
                obj_dwell_time["last_ping_at"] = None

        iou_score = calculate_iou(obj_dwell_time["last_pos"], current_pos_arr)

        if iou_score > self.iou_threshold:
            obj_dwell_time["dwell_time"] += time_diff
        else:
            if obj_dwell_time["dwell_time"] >= self.time_threshold:
                self.finalize_stop_event(track_id, timestamp=ts)
            else:
                obj_dwell_time["dwell_time"] = 0.0
                obj_dwell_time["last_ping_at"] = None
            obj_dwell_time["last_pos"] = current_pos_arr

        obj_dwell_time["current_zone"] = zone_id
        obj_dwell_time["last_update"] = ts

    def alert_stopped_objects(
        self,
        track_id,
        zone_id: str | None = None,
        timestamp: float | None = None,
        ping_threshold_override: float | None = None,
    ):
        obj = self.dwell_times.get(track_id)
        threshold = ping_threshold_override if ping_threshold_override is not None else self.ping_threshold
        if not obj or obj["dwell_time"] < threshold:
            return None

        ts = float(timestamp) if timestamp is not None else time.time()
        last_ping_at = obj.get("last_ping_at")
        if last_ping_at is not None and (ts - last_ping_at) < self.ping_cooldown_sec:
            return None

        obj["last_ping_at"] = ts
        effective_zone = zone_id if zone_id is not None else obj.get("current_zone")
        return {
            "event_type": "dwell_ping",
            "track_id": track_id,
            "dwell_time": round(obj["dwell_time"], 2),
            "zone_id": effective_zone,
            "pos_x": int(obj["last_pos"][0]),
            "pos_y": int(obj["last_pos"][1]),
            "timestamp": ts,
        }

    def get_new_events(self):
        events = self.finished_events[:]
        self.finished_events = []
        return events

    def cleanup_old_tracks(
        self,
        max_age: float = 300.0,
        zone_analyzer=None,
        now: float | None = None,
    ) -> list[dict]:
        current_time = float(now) if now is not None else time.time()
        to_delete = [
            track_id
            for track_id, data in self.dwell_times.items()
            if (current_time - data["last_update"]) > max_age
        ]
        exit_events: list[dict] = []
        for track_id in to_delete:
            data = self.dwell_times[track_id]
            if data["dwell_time"] >= self.time_threshold:
                self.finalize_stop_event(track_id, timestamp=current_time)
            del self.dwell_times[track_id]
            if zone_analyzer is not None:
                if hasattr(zone_analyzer, "handle_track_exit"):
                    exit_events.extend(zone_analyzer.handle_track_exit(track_id))
                else:
                    zone_analyzer.cleanup_event_person_zone(track_id)
        return exit_events

    def flush_all_active(self):
        for track_id in list(self.dwell_times.keys()):
            obj = self.dwell_times.get(track_id)
            if obj and obj["dwell_time"] >= self.time_threshold:
                self.finalize_stop_event(track_id)
