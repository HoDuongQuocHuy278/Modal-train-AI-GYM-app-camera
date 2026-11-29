import { describe, it, expect } from 'vitest';
import {
  isCameraAiActive,
  isCameraOnline,
  isCameraAttentionNeeded,
  getCameraStatusMeta,
  maskStreamUrl,
  getCameraSnapshotProxyUrl,
  getCameraLiveProxyUrl,
} from '../../utils/cameraStatus';
import { Camera, CameraStatus } from '../../types/camera.types';

const baseCamera: Camera = {
  _id: '507f1f77bcf86cd799439011',
  camera_code: 'CAM-01',
  name: 'Entrance',
  location_id: 'L1',
  stream_source_type: 'RTSP',
  url_rtsp: 'rtsp://192.168.1.10:554/live',
  resolution: { width: 1920, height: 1080 },
  fps: 30,
  codec: 'H264',
  orientation: 'ANGLED',
  status: 'READY',
  is_active: true,
  created_at: '2026-11-24T00:00:00.000Z',
  updated_at: '2026-11-24T00:00:00.000Z',
};

describe('Shared Camera Status, Masking & Proxy URL Helpers', () => {
  it('Should require valid process_id > 0 to treat AI as active', () => {
    expect(isCameraAiActive(baseCamera)).toBe(false);
    // Regression guard: STREAMING without ai_process_info.process_id must NOT show AI active
    expect(isCameraAiActive({ ...baseCamera, status: 'STREAMING' })).toBe(false);
    expect(
      isCameraAiActive({
        ...baseCamera,
        status: 'STREAMING',
        ai_process_info: { process_id: 0 },
      }),
    ).toBe(false);
    expect(
      isCameraAiActive({
        ...baseCamera,
        status: 'STREAMING',
        ai_process_info: { process_id: 1234 },
      }),
    ).toBe(true);
  });

  it('Should map all 8 camera statuses consistently', () => {
    const allStatuses: CameraStatus[] = [
      'INACTIVE',
      'READY',
      'STARTING',
      'STREAMING',
      'RECONNECTING',
      'STOPPED',
      'ERROR',
      'ARCHIVED',
    ];
    for (const status of allStatuses) {
      const meta = getCameraStatusMeta(status);
      expect(meta.label).toBeTruthy();
      expect(meta.label).not.toBe(status);
    }

    expect(isCameraOnline({ ...baseCamera, status: 'READY' })).toBe(true);
    expect(isCameraOnline({ ...baseCamera, status: 'STREAMING' })).toBe(true);
    expect(isCameraOnline({ ...baseCamera, status: 'STARTING' })).toBe(true);
    expect(isCameraOnline({ ...baseCamera, status: 'ERROR' })).toBe(false);
    expect(isCameraAttentionNeeded({ ...baseCamera, status: 'ERROR' })).toBe(true);
    expect(isCameraAttentionNeeded({ ...baseCamera, status: 'RECONNECTING' })).toBe(true);
  });

  it('Should mask RTSP credentials with colons/@/query params and build safe proxy URLs', () => {
    const masked = maskStreamUrl(
      'rtsp://admin:pa:ss@word@192.168.1.50:554/stream?token=xyz',
    );
    expect(masked).toBe('rtsp://admin:***@192.168.1.50:554/stream?token=***');
    expect(masked).not.toContain('pa:ss@word');
    expect(masked).not.toContain('xyz');

    const snapUrl = getCameraSnapshotProxyUrl('507f1f77bcf86cd799439011');
    const liveUrl = getCameraLiveProxyUrl('507f1f77bcf86cd799439011');
    expect(snapUrl).toContain('/cameras/507f1f77bcf86cd799439011/snapshot');
    expect(liveUrl).toContain('/cameras/507f1f77bcf86cd799439011/live');
    expect(snapUrl).not.toContain('url_rtsp');
    expect(liveUrl).not.toContain('url_rtsp');
  });
});
