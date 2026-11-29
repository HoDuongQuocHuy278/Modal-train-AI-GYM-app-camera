export type ZonePoint = [number, number]; // [x, y] normalized [0..1]

export interface Zone {
  _id?: string;
  id?: string;
  zone_id?: string;
  name: string;
  camera_id: string;
  type: 'POLYGON' | 'RECTANGLE';
  points: ZonePoint[];
  color: string;
  is_active: boolean;
  description?: string;
  activity_group?: string;
  zone_capacity?: number;
  zone_threshold?: number;
  dwell_threshold_min?: number;
  created_at?: string;
  updated_at?: string;
}

export type ZoneOccupancyStatus = 'OCCUPIED' | 'VACANT';

export interface ZoneOccupancyState {
  zone: Zone;
  status: ZoneOccupancyStatus;
  occupied_count: number;
  occupant_ids: string[];
  dwell_time_sec: number;
  last_occupied_at?: number;
}

export interface LivePersonTrack {
  id: string;
  person_id?: string;
  bbox: [number, number, number, number]; // [x1, y1, x2, y2] in original camera frame pixels
  confidence?: number;
  dominant_color?: string;
  avatar?: string;
  body_attributes?: Record<string, any>;
}

export interface LiveTrackingData {
  camera_id: string;
  timestamp: number;
  frame_width: number;
  frame_height: number;
  coordinate_space?: string;
  tracks: LivePersonTrack[];
  count: number;
  status?: string;
}

export interface AnalyticsPipelineEvent {
  event_type: 'zone_entry' | 'zone_exit' | 'zone_transition' | 'dwell_stop' | 'dwell_ping';
  camera_id: string;
  timestamp: number;
  track_id: string;
  zone_id?: string | null;
  from_zone_id?: string | null;
  to_zone_id?: string | null;
  dwell_time?: number;
}

export interface ZoneEventLog {
  id: string;
  timestamp: string;
  zone_id: string;
  zone_name: string;
  camera_code: string;
  event_type: 'ENTRY' | 'EXIT' | 'TRANSITION' | 'DWELL_ALERT';
  message: string;
  person_id: string;
}
