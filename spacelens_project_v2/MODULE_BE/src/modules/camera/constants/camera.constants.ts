export const CAMERA_STATUSES = [
  'INACTIVE',
  'READY',
  'STARTING',
  'STREAMING',
  'RECONNECTING',
  'STOPPED',
  'ERROR',
  'ARCHIVED',
] as const;

export type CameraStatusType = (typeof CAMERA_STATUSES)[number];

export const STREAM_SOURCE_TYPES = ['RTSP', 'VIDEO_FILE', 'WEBCAM'] as const;
export type StreamSourceType = (typeof STREAM_SOURCE_TYPES)[number];

export const CAMERA_CODECS = ['H264', 'H265', 'MJPEG'] as const;
export const CAMERA_ORIENTATIONS = ['CEILING', 'WALL', 'ANGLED'] as const;

export const ZONE_DELETE_POLICIES = ['block', 'deactivate', 'delete'] as const;
export type ZoneDeletePolicy = (typeof ZONE_DELETE_POLICIES)[number];
