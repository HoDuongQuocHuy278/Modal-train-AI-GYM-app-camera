import ENV_CONFIG from '@/configs/env.config';
import { Camera, CameraStatus, StreamSourceType } from '@/types/camera.types';

const SENSITIVE_QUERY_REGEX =
  /([?&](?:password|passwd|pwd|pass|token|secret|auth)=)([^&#]*)/gi;

/**
 * Single source of truth across all screens for whether AI Tracking is actively running.
 */
export function isCameraAiActive(camera?: Partial<Camera> | null): boolean {
  if (!camera) return false;
  const pid = camera.ai_process_info?.process_id;
  return typeof pid === 'number' && pid > 0;
}

export function isCameraOnline(camera?: Partial<Camera> | null): boolean {
  if (!camera) return false;
  return (
    camera.status === 'STREAMING' ||
    camera.status === 'READY' ||
    camera.status === 'STARTING'
  );
}

export function isCameraAttentionNeeded(camera?: Partial<Camera> | null): boolean {
  if (!camera) return false;
  return camera.status === 'ERROR' || camera.status === 'RECONNECTING';
}

export interface CameraStatusMeta {
  label: string;
  tagClass: '' | 'good' | 'warn' | 'bad';
}

const CAMERA_STATUS_META_MAP: Record<CameraStatus, CameraStatusMeta> = {
  STREAMING: { label: 'Đang phát AI', tagClass: 'good' },
  READY: { label: 'Sẵn sàng', tagClass: 'good' },
  STARTING: { label: 'Đang khởi động', tagClass: 'warn' },
  RECONNECTING: { label: 'Đang kết nối lại', tagClass: 'warn' },
  STOPPED: { label: 'Đã dừng', tagClass: '' },
  ERROR: { label: 'Lỗi kết nối', tagClass: 'bad' },
  INACTIVE: { label: 'Ngừng hoạt động', tagClass: '' },
  ARCHIVED: { label: 'Đã lưu trữ', tagClass: '' },
};

export function getCameraStatusMeta(status?: string): CameraStatusMeta {
  if (!status) return { label: 'Không rõ', tagClass: '' };
  const key = status.toUpperCase() as CameraStatus;
  return CAMERA_STATUS_META_MAP[key] || { label: status, tagClass: '' };
}

export function maskStreamUrl(
  rawUrl?: string | null,
  _sourceType?: StreamSourceType,
): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let cleaned = rawUrl.trim().replace(/^["']|["']$/g, '');
  cleaned = cleaned.replace(SENSITIVE_QUERY_REGEX, '$1***');

  const schemeIdx = cleaned.indexOf('://');
  if (schemeIdx === -1) return cleaned;

  const scheme = cleaned.slice(0, schemeIdx + 3);
  const rest = cleaned.slice(schemeIdx + 3);
  let authEnd = rest.length;
  for (const sep of ['/', '?', '#']) {
    const idx = rest.indexOf(sep);
    if (idx !== -1 && idx < authEnd) authEnd = idx;
  }
  const authority = rest.slice(0, authEnd);
  const tail = rest.slice(authEnd);
  const atIdx = authority.lastIndexOf('@');
  if (atIdx === -1) return cleaned;

  const userInfo = authority.slice(0, atIdx);
  const hostPart = authority.slice(atIdx + 1);
  const colonIdx = userInfo.indexOf(':');
  const maskedUserInfo =
    colonIdx !== -1 ? `${userInfo.slice(0, colonIdx)}:***` : '***';

  return `${scheme}${maskedUserInfo}@${hostPart}${tail}`;
}

export function getCameraSnapshotProxyUrl(cameraId: string): string {
  const base = ENV_CONFIG.API_BASE_URL.replace(/\/+$/, '');
  return `${base}/cameras/${encodeURIComponent(cameraId)}/snapshot`;
}

export function getCameraLiveProxyUrl(cameraId: string): string {
  const base = ENV_CONFIG.API_BASE_URL.replace(/\/+$/, '');
  return `${base}/cameras/${encodeURIComponent(cameraId)}/live`;
}
