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
  bbox: [number, number, number, number]; // [x1, y1, x2, y2]
  confidence?: number;
}

export interface LiveTrackingData {
  camera_id: string;
  timestamp: number;
  frame_width: number;
  frame_height: number;
  tracks: LivePersonTrack[];
  count: number;
  status?: string;
}

export interface ZoneEventLog {
  id: string;
  timestamp: string;
  zone_id: string;
  zone_name: string;
  camera_code: string;
  event_type: 'ENTRY' | 'EXIT' | 'DWELL_ALERT';
  message: string;
  person_id: string;
}
