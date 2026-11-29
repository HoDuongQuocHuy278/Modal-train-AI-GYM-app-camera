import { StreamSourceType } from '@/types/camera.types';

export interface CameraFormValues {
  camera_code: string;
  name: string;
  description?: string;
  location_id: string;
  stream_source_type: StreamSourceType;
  url_rtsp: string;
  width: number;
  height: number;
  fps: number;
}

export type CameraFormField = keyof CameraFormValues;

export type CameraFormErrors = Partial<Record<CameraFormField, string>>;

export function validateCameraSourceForProbe(
  rawUrl: string,
  sourceType: StreamSourceType,
): string | null {
  const url = (rawUrl || '').trim();
  if (!url) {
    return 'Vui lòng nhập đường dẫn hoặc chỉ số nguồn camera.';
  }

  if (sourceType === 'RTSP') {
    if (!/^rtsps?:\/\/\S+$/i.test(url)) {
      return 'Đường dẫn RTSP phải bắt đầu bằng rtsp:// hoặc rtsps:// và không chứa khoảng trắng.';
    }
    const hostPart = url.replace(/^rtsps?:\/\//i, '');
    if (!hostPart || hostPart.startsWith('/')) {
      return 'Đường dẫn RTSP thiếu địa chỉ máy chủ hoặc IP camera.';
    }
  } else if (sourceType === 'WEBCAM') {
    if (!/^(?:\d+|\/dev\/video\d+)$/.test(url)) {
      return 'Webcam phải là chỉ số thiết bị (0, 1, ...) hoặc đường dẫn /dev/video0.';
    }
  } else if (sourceType === 'VIDEO_FILE') {
    if (url.length < 3 || /[\r\n]/.test(url)) {
      return 'Đường dẫn tệp video không hợp lệ.';
    }
  }

  return null;
}

export function validateCameraForm(values: CameraFormValues): CameraFormErrors {
  const errors: CameraFormErrors = {};

  const code = (values.camera_code || '').trim();
  if (!code) {
    errors.camera_code = 'Mã định danh camera không được để trống.';
  } else if (!/^[A-Za-z0-9_-]{2,50}$/.test(code)) {
    errors.camera_code =
      'Mã camera chỉ gồm 2–50 ký tự chữ, số, dấu gạch ngang (-) hoặc gạch dưới (_).';
  }

  const name = (values.name || '').trim();
  if (!name) {
    errors.name = 'Tên hiển thị camera không được để trống.';
  } else if (name.length > 50) {
    errors.name = 'Tên hiển thị camera không được vượt quá 50 ký tự.';
  }

  const desc = (values.description || '').trim();
  if (desc.length > 250) {
    errors.description = 'Mô tả không được vượt quá 250 ký tự.';
  }

  const locationId = (values.location_id || '').trim();
  if (!locationId) {
    errors.location_id = 'Vui lòng nhập khu vực / tầng lắp đặt.';
  } else if (locationId.length > 80) {
    errors.location_id = 'Tên khu vực lắp đặt tối đa 80 ký tự.';
  }

  const sourceErr = validateCameraSourceForProbe(
    values.url_rtsp,
    values.stream_source_type,
  );
  if (sourceErr) {
    errors.url_rtsp = sourceErr;
  }

  const w = Number(values.width);
  if (!Number.isFinite(w) || !Number.isInteger(w) || w < 160 || w > 7680) {
    errors.width = 'Chiều rộng phải là số nguyên từ 160 đến 7680 px.';
  }

  const h = Number(values.height);
  if (!Number.isFinite(h) || !Number.isInteger(h) || h < 120 || h > 4320) {
    errors.height = 'Chiều cao phải là số nguyên từ 120 đến 4320 px.';
  }

  const fps = Number(values.fps);
  if (!Number.isFinite(fps) || !Number.isInteger(fps) || fps < 1 || fps > 120) {
    errors.fps = 'FPS mục tiêu phải là số nguyên từ 1 đến 120.';
  }

  return errors;
}

export function hasCameraValidationErrors(errors: CameraFormErrors): boolean {
  return Object.values(errors).some((msg) => Boolean(msg));
}
