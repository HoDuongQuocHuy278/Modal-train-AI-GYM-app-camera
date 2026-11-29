import { describe, it, expect } from 'vitest';
import {
  CameraFormValues,
  hasCameraValidationErrors,
  validateCameraForm,
  validateCameraSourceForProbe,
} from '../../utils/cameraValidation';

const VALID_RTSP: CameraFormValues = {
  camera_code: 'CAM-GYM-01',
  name: 'Khu tạ tự do A',
  description: 'Theo dõi khu vực tạ tự do',
  location_id: 'Tầng L1',
  stream_source_type: 'RTSP',
  url_rtsp: 'rtsp://admin:pass@192.168.1.50:554/stream1',
  width: 1920,
  height: 1080,
  fps: 30,
};

describe('CameraConfigModal Input Validation (Group 3)', () => {
  it('Accepts valid RTSP, VIDEO_FILE and WEBCAM payloads', () => {
    expect(hasCameraValidationErrors(validateCameraForm(VALID_RTSP))).toBe(false);

    expect(
      hasCameraValidationErrors(
        validateCameraForm({
          ...VALID_RTSP,
          stream_source_type: 'VIDEO_FILE',
          url_rtsp: 'storage/videos/video_1.mp4',
        }),
      ),
    ).toBe(false);

    expect(
      hasCameraValidationErrors(
        validateCameraForm({
          ...VALID_RTSP,
          stream_source_type: 'WEBCAM',
          url_rtsp: '0',
        }),
      ),
    ).toBe(false);

    expect(validateCameraSourceForProbe('/dev/video0', 'WEBCAM')).toBeNull();
  });

  it('Rejects invalid camera_code, empty/overlong name, and invalid RTSP/WEBCAM sources', () => {
    const errs = validateCameraForm({
      ...VALID_RTSP,
      camera_code: 'bad code !',
      name: 'x'.repeat(55),
      location_id: '  ',
      url_rtsp: 'http://not-rtsp.local/stream',
    });

    expect(errs.camera_code).toBeTruthy();
    expect(errs.name).toBeTruthy();
    expect(errs.location_id).toBeTruthy();
    expect(errs.url_rtsp).toBeTruthy();
    expect(validateCameraSourceForProbe('abc', 'WEBCAM')).toBeTruthy();
  });

  it('Validates resolution bounds and FPS integer range (1–120)', () => {
    const errs = validateCameraForm({
      ...VALID_RTSP,
      width: 100,
      height: 5000,
      fps: 240,
    });

    expect(errs.width).toBeTruthy();
    expect(errs.height).toBeTruthy();
    expect(errs.fps).toBeTruthy();

    const decimalFpsErrs = validateCameraForm({
      ...VALID_RTSP,
      fps: 29.5,
    });
    expect(decimalFpsErrs.fps).toBeTruthy();
  });
});
