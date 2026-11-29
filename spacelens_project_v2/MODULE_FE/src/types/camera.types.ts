export type StreamSourceType = 'RTSP' | 'VIDEO_FILE' | 'WEBCAM';
export type CameraCodec = 'H264' | 'H265' | 'MJPEG';
export type CameraOrientation = 'CEILING' | 'WALL' | 'ANGLED';
export type CameraStatus =
  | 'INACTIVE'
  | 'READY'
  | 'STARTING'
  | 'STREAMING'
  | 'RECONNECTING'
  | 'STOPPED'
  | 'ERROR'
  | 'ARCHIVED';

export type ZoneDeletePolicy = 'block' | 'deactivate' | 'delete';

export interface Resolution {
  width: number;
  height: number;
}

export interface AiProcessInfo {
  process_id?: number;
  started_at?: string;
  stopped_at?: string;
}

export interface Camera {
  _id: string;
  camera_code: string;
  name: string;
  description?: string;
  location_id: string;
  floor_id?: string;
  stream_source_type: StreamSourceType;
  url_rtsp: string;
  url_rtsp_masked?: string;
  has_credentials?: boolean;
  resolution: Resolution;
  fps: number;
  codec: CameraCodec;
  orientation: CameraOrientation;
  snapshot_url?: string;
  status: CameraStatus;
  last_error_message?: string;
  ai_process_info?: AiProcessInfo;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateCameraPayload {
  camera_code: string;
  name: string;
  description?: string;
  location_id: string;
  floor_id?: string;
  stream_source_type: StreamSourceType;
  url_rtsp: string;
  resolution: Resolution;
  fps?: number;
  codec?: CameraCodec;
  orientation?: CameraOrientation;
  status?: CameraStatus;
  snapshot_url?: string;
  is_active?: boolean;
}

export interface UpdateCameraPayload extends Partial<CreateCameraPayload> {
  ai_process_info?: AiProcessInfo | null;
  last_error_message?: string | null;
}

export interface CameraQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  location_id?: string;
}

export interface CameraProbePayload {
  url_rtsp: string;
  stream_source_type?: StreamSourceType;
  timeout_sec?: number;
  include_snapshot?: boolean;
}

export interface CameraProbeResult {
  ok: boolean;
  source_type?: StreamSourceType;
  masked_url?: string;
  latency_ms?: number;
  width?: number;
  height?: number;
  fps?: number;
  error_code?: string;
  message: string;
  snapshot_base64?: string;
}

export interface CameraDependencyZone {
  _id: string;
  name: string;
  camera_id: string;
  is_active: boolean;
}

export interface CameraDependencies {
  camera_id: string;
  camera_code: string;
  name: string;
  ai_running: boolean;
  process_id: number | null;
  linked_zones_count: number;
  linked_zones: CameraDependencyZone[];
}

export interface DeleteCameraResult {
  deleted: boolean;
  camera_code: string;
  ai_stopped: boolean;
  zone_policy: ZoneDeletePolicy;
  affected_zones_count: number;
}

export interface SyncAiStatusResult {
  synced: boolean;
  ai_reachable: boolean;
  active_ai_count: number;
  updated_count: number;
}
