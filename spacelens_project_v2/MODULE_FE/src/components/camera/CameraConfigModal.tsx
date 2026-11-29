import React, { useState, useEffect } from 'react';
import {
  Radio,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Video,
  Sliders,
} from 'lucide-react';
import {
  Camera,
  CreateCameraPayload,
  StreamSourceType,
  CameraCodec,
  CameraOrientation,
  CameraStatus,
} from '@/types/camera.types';
import * as cameraService from '@/services/cameraService';
import {
  CameraFormErrors,
  hasCameraValidationErrors,
  validateCameraForm,
  validateCameraSourceForProbe,
} from '@/utils/cameraValidation';
import {
  FormField,
  FormInput,
  FormSelect,
  FormSectionHeader,
} from '@/components/ui/form';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogBody,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Alert,
  AlertIcon,
  AlertContent,
  AlertTitle,
  AlertDescription,
} from '@/components/ui/alert';

interface CameraConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  cameraToEdit: Camera | null;
  onSave: (payload: CreateCameraPayload) => Promise<boolean>;
  isLoading?: boolean;
}

interface FormState {
  camera_code: string;
  name: string;
  description: string;
  location_id: string;
  stream_source_type: StreamSourceType;
  url_rtsp: string;
  width: number;
  height: number;
  fps: number;
  codec: CameraCodec;
  orientation: CameraOrientation;
  status: CameraStatus;
}

const DEFAULT_FORM: FormState = {
  camera_code: '',
  name: '',
  description: '',
  location_id: 'Tầng L1',
  stream_source_type: 'RTSP',
  url_rtsp: '',
  width: 1920,
  height: 1080,
  fps: 30,
  codec: 'H264',
  orientation: 'ANGLED',
  status: 'READY',
};

const SOURCE_HELPERS: Record<
  StreamSourceType,
  { label: string; placeholder: string; helper: string }
> = {
  RTSP: {
    label: 'Đường dẫn luồng RTSP',
    placeholder: 'rtsp://user:password@192.168.1.100:554/stream1',
    helper:
      'Mật khẩu được che khi hiển thị và không bao giờ đưa lên URL trình duyệt.',
  },
  VIDEO_FILE: {
    label: 'Đường dẫn tệp video (MP4 / AVI)',
    placeholder: 'storage/videos/video_1.mp4 hoặc D:\\videos\\sample.mp4',
    helper:
      'Hỗ trợ cả đường dẫn Windows, Linux và thư mục lưu trữ trong Docker (/app/storage).',
  },
  WEBCAM: {
    label: 'Chỉ số hoặc thiết bị Webcam',
    placeholder: '0 (hoặc /dev/video0 trên Linux)',
    helper:
      'Nhập số thứ tự thiết bị (0, 1, ...) trên máy chủ chạy AI Tracking Service.',
  },
};

export default function CameraConfigModal({
  isOpen,
  onClose,
  cameraToEdit,
  onSave,
  isLoading = false,
}: CameraConfigModalProps): React.JSX.Element {
  const [formData, setFormData] = useState<FormState>(DEFAULT_FORM);
  const [fieldErrors, setFieldErrors] = useState<CameraFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [testState, setTestState] = useState<{
    testing: boolean;
    tested: boolean;
    success: boolean;
    message: string;
    latencyMs: number;
    snapshotPreview?: string;
  }>({
    testing: false,
    tested: false,
    success: false,
    message: '',
    latencyMs: 0,
  });

  useEffect(() => {
    if (cameraToEdit) {
      setFormData({
        camera_code: cameraToEdit.camera_code || '',
        name: cameraToEdit.name || '',
        description: cameraToEdit.description || '',
        location_id: cameraToEdit.location_id || 'Tầng L1',
        stream_source_type: cameraToEdit.stream_source_type || 'RTSP',
        url_rtsp: cameraToEdit.url_rtsp_masked || cameraToEdit.url_rtsp || '',
        width: cameraToEdit.resolution?.width || 1920,
        height: cameraToEdit.resolution?.height || 1080,
        fps: cameraToEdit.fps || 30,
        codec: cameraToEdit.codec || 'H264',
        orientation: cameraToEdit.orientation || 'ANGLED',
        status: cameraToEdit.status || 'READY',
      });
    } else {
      setFormData({
        ...DEFAULT_FORM,
        camera_code: `CAM-${Math.floor(Math.random() * 900 + 100)}`,
      });
    }
    setFieldErrors({});
    setSubmitError(null);
    setTestState({
      testing: false,
      tested: false,
      success: false,
      message: '',
      latencyMs: 0,
      snapshotPreview: undefined,
    });
  }, [cameraToEdit, isOpen]);

  const handleChange = <K extends keyof FormState>(
    field: K,
    value: FormState[K],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setSubmitError(null);
    setFieldErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field as keyof CameraFormErrors];
      return next;
    });
    if (field === 'url_rtsp' || field === 'stream_source_type') {
      setTestState({
        testing: false,
        tested: false,
        success: false,
        message: '',
        latencyMs: 0,
        snapshotPreview: undefined,
      });
    }
  };

  const handleTestConnection = async () => {
    const trimmedUrl = formData.url_rtsp.trim();
    const probeValidationError = validateCameraSourceForProbe(
      trimmedUrl,
      formData.stream_source_type,
    );
    if (probeValidationError) {
      setFieldErrors((prev) => ({ ...prev, url_rtsp: probeValidationError }));
      setTestState({
        testing: false,
        tested: true,
        success: false,
        message: probeValidationError,
        latencyMs: 0,
      });
      return;
    }

    setTestState({
      testing: true,
      tested: false,
      success: false,
      message: 'Đang kết nối và đọc khung hình thực tế từ nguồn camera...',
      latencyMs: 0,
    });

    try {
      const isUnchangedMaskedEdit =
        Boolean(cameraToEdit?._id) &&
        !cameraToEdit!._id.startsWith('demo-') &&
        trimmedUrl ===
          (cameraToEdit!.url_rtsp_masked || cameraToEdit!.url_rtsp);

      let probe;
      if (isUnchangedMaskedEdit && cameraToEdit) {
        const res = await cameraService.testExistingCameraConnection(
          cameraToEdit._id,
          {
            saveSnapshot: false,
            timeoutSec: 7,
          },
        );
        probe = res.data?.probe;
      } else {
        const res = await cameraService.testCameraConnection({
          url_rtsp: trimmedUrl,
          stream_source_type: formData.stream_source_type,
          timeout_sec: 7,
          include_snapshot: true,
        });
        probe = res.data;
      }

      if (!probe) {
        setTestState({
          testing: false,
          tested: true,
          success: false,
          message: 'Không nhận được phản hồi hợp lệ từ máy chủ kiểm tra.',
          latencyMs: 0,
        });
        return;
      }

      if (probe.ok) {
        if (probe.width && probe.height) {
          setFormData((prev) => ({
            ...prev,
            width: probe.width || prev.width,
            height: probe.height || prev.height,
            fps: probe.fps
              ? Math.max(1, Math.min(120, Math.round(probe.fps)))
              : prev.fps,
          }));
        }
        setTestState({
          testing: false,
          tested: true,
          success: true,
          message: probe.message || 'Kết nối thành công.',
          latencyMs: probe.latency_ms || 0,
          snapshotPreview: probe.snapshot_base64,
        });
      } else {
        setTestState({
          testing: false,
          tested: true,
          success: false,
          message: probe.message || 'Kiểm tra kết nối thất bại.',
          latencyMs: probe.latency_ms || 0,
        });
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể kết nối Backend/AI Service để kiểm tra nguồn camera.';
      setTestState({
        testing: false,
        tested: true,
        success: false,
        message: msg,
        latencyMs: 0,
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const errors = validateCameraForm(formData);
    setFieldErrors(errors);
    if (hasCameraValidationErrors(errors)) {
      setSubmitError('Vui lòng kiểm tra lại các trường thông tin được đánh dấu đỏ.');
      return;
    }

    const payload: CreateCameraPayload = {
      camera_code: formData.camera_code.toUpperCase().trim(),
      name: formData.name.trim(),
      description: formData.description.trim() || undefined,
      location_id: formData.location_id.trim(),
      stream_source_type: formData.stream_source_type,
      url_rtsp: formData.url_rtsp.trim(),
      resolution: {
        width: Math.round(Number(formData.width)),
        height: Math.round(Number(formData.height)),
      },
      fps: Math.round(Number(formData.fps)),
      codec: formData.codec,
      orientation: formData.orientation,
      status: formData.status,
      ...(testState.snapshotPreview
        ? { snapshot_url: testState.snapshotPreview }
        : {}),
    };

    setSubmitting(true);
    try {
      const ok = await onSave(payload);
      if (!ok) {
        setSubmitError(
          'Lưu cấu hình camera thất bại. Vui lòng kiểm tra thông báo lỗi.',
        );
      }
    } catch (err: any) {
      setSubmitError(
        typeof err === 'string'
          ? err
          : err?.message || 'Lưu cấu hình thất bại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const sourceMeta = SOURCE_HELPERS[formData.stream_source_type];
  const busy = isLoading || submitting;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>
            {cameraToEdit
              ? 'Cấu hình thiết bị camera'
              : 'Kết nối camera mới'}
          </DialogTitle>
          <DialogDescription>
            Quản lý thông số luồng video (RTSP / Video File / Webcam), vị trí
            lắp đặt và kiểm tra kết nối thực tế.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate>
          <DialogBody>
            {submitError && (
              <Alert variant="destructive" className="mb-4">
                <AlertIcon>
                  <AlertCircle size={15} className="text-[var(--red)]" />
                </AlertIcon>
                <AlertContent>
                  <AlertTitle>Không thể lưu thiết bị</AlertTitle>
                  <AlertDescription>{submitError}</AlertDescription>
                </AlertContent>
              </Alert>
            )}

            <div className="form-grid">
              {/* Cột trái: Thiết bị & Nguồn video */}
              <div className="flex flex-col gap-3.5">
                <FormSectionHeader
                  icon={<Video size={14} className="text-[var(--accent)]" />}
                  title="Thông tin thiết bị & Nguồn phát"
                />

                <FormField
                  label="Mã định danh Camera"
                  required
                  helper="Chỉ gồm 2–50 ký tự chữ, số, dấu - hoặc _ (ví dụ: CAM-01)."
                  error={fieldErrors.camera_code}
                >
                  <FormInput
                    type="text"
                    required
                    placeholder="Ví dụ: CAM-01"
                    value={formData.camera_code}
                    onChange={(e) => handleChange('camera_code', e.target.value)}
                    hasError={Boolean(fieldErrors.camera_code)}
                    mono
                    uppercase
                  />
                </FormField>

                <FormField
                  label="Tên hiển thị Camera"
                  required
                  helper="Tối đa 50 ký tự để hiển thị rõ trên thẻ thiết bị."
                  error={fieldErrors.name}
                >
                  <FormInput
                    type="text"
                    required
                    maxLength={50}
                    placeholder="Ví dụ: Khu tạ tự do A"
                    value={formData.name}
                    onChange={(e) => handleChange('name', e.target.value)}
                    hasError={Boolean(fieldErrors.name)}
                  />
                </FormField>

                <FormField
                  label="Khu vực / Tầng lắp đặt"
                  required
                  error={fieldErrors.location_id}
                >
                  <FormInput
                    type="text"
                    required
                    placeholder="Ví dụ: Tầng L1"
                    value={formData.location_id}
                    onChange={(e) => handleChange('location_id', e.target.value)}
                    hasError={Boolean(fieldErrors.location_id)}
                  />
                </FormField>

                <FormField
                  label="Mô tả ngắn (tùy chọn)"
                  error={fieldErrors.description}
                >
                  <FormInput
                    type="text"
                    maxLength={250}
                    placeholder="Ví dụ: Quan sát khu vực giàn tạ tự do góc phải"
                    value={formData.description}
                    onChange={(e) => handleChange('description', e.target.value)}
                    hasError={Boolean(fieldErrors.description)}
                  />
                </FormField>

                <FormField label="Loại nguồn video">
                  <FormSelect
                    value={formData.stream_source_type}
                    onChange={(e) =>
                      handleChange(
                        'stream_source_type',
                        e.target.value as StreamSourceType,
                      )
                    }
                  >
                    <option value="RTSP">Luồng IP RTSP / RTSPS</option>
                    <option value="VIDEO_FILE">Tệp Video (MP4 / AVI)</option>
                    <option value="WEBCAM">Webcam trực tiếp</option>
                  </FormSelect>
                </FormField>

                <FormField
                  label={sourceMeta.label}
                  required
                  helper={sourceMeta.helper}
                  error={fieldErrors.url_rtsp}
                >
                  <FormInput
                    type="text"
                    required
                    placeholder={sourceMeta.placeholder}
                    value={formData.url_rtsp}
                    onChange={(e) => handleChange('url_rtsp', e.target.value)}
                    hasError={Boolean(fieldErrors.url_rtsp)}
                    mono
                  />
                </FormField>
              </div>

              {/* Cột phải: Thông số kỹ thuật & Kiểm tra kết nối */}
              <div className="flex flex-col gap-3.5">
                <FormSectionHeader
                  icon={<Sliders size={14} className="text-[var(--accent)]" />}
                  title="Thông số video & Kiểm tra thật"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <FormField
                    label="Chiều rộng (px)"
                    error={fieldErrors.width}
                  >
                    <FormInput
                      type="number"
                      min={160}
                      max={7680}
                      value={formData.width}
                      onChange={(e) =>
                        handleChange('width', Number(e.target.value))
                      }
                      hasError={Boolean(fieldErrors.width)}
                    />
                  </FormField>
                  <FormField
                    label="Chiều cao (px)"
                    error={fieldErrors.height}
                  >
                    <FormInput
                      type="number"
                      min={120}
                      max={4320}
                      value={formData.height}
                      onChange={(e) =>
                        handleChange('height', Number(e.target.value))
                      }
                      hasError={Boolean(fieldErrors.height)}
                    />
                  </FormField>
                  <FormField
                    label="FPS mục tiêu"
                    error={fieldErrors.fps}
                  >
                    <FormInput
                      type="number"
                      min={1}
                      max={120}
                      value={formData.fps}
                      onChange={(e) =>
                        handleChange('fps', Number(e.target.value))
                      }
                      hasError={Boolean(fieldErrors.fps)}
                    />
                  </FormField>
                </div>

                <FormField label="Chuẩn nén Video">
                  <FormSelect
                    value={formData.codec}
                    onChange={(e) =>
                      handleChange('codec', e.target.value as CameraCodec)
                    }
                  >
                    <option value="H264">
                      H.264 (Phổ biến, tương thích cao)
                    </option>
                    <option value="H265">
                      H.265 / HEVC (Tiết kiệm băng thông)
                    </option>
                    <option value="MJPEG">Motion JPEG</option>
                  </FormSelect>
                </FormField>

                <FormField label="Góc lắp đặt">
                  <FormSelect
                    value={formData.orientation}
                    onChange={(e) =>
                      handleChange(
                        'orientation',
                        e.target.value as CameraOrientation,
                      )
                    }
                  >
                    <option value="ANGLED">
                      Góc nghiêng (Tường cao nhìn xuống)
                    </option>
                    <option value="CEILING">
                      Gắn trần (Từ trên xuống)
                    </option>
                    <option value="WALL">Ngang tầm mắt</option>
                  </FormSelect>
                </FormField>

                {cameraToEdit && (
                  <FormField label="Trạng thái vận hành">
                    <FormSelect
                      value={formData.status}
                      onChange={(e) =>
                        handleChange('status', e.target.value as CameraStatus)
                      }
                    >
                      <option value="READY">Sẵn sàng (READY)</option>
                      <option value="STREAMING">
                        Đang phát AI (STREAMING)
                      </option>
                      <option value="STARTING">
                        Đang khởi động (STARTING)
                      </option>
                      <option value="RECONNECTING">
                        Đang kết nối lại (RECONNECTING)
                      </option>
                      <option value="STOPPED">Đã dừng (STOPPED)</option>
                      <option value="ERROR">Lỗi (ERROR)</option>
                      <option value="INACTIVE">
                        Ngừng hoạt động (INACTIVE)
                      </option>
                      <option value="ARCHIVED">Lưu trữ (ARCHIVED)</option>
                    </FormSelect>
                  </FormField>
                )}

                <div className="notice">
                  <strong>Ngưỡng tin cậy AI:</strong> Độ phân giải và FPS được lưu
                  trực tiếp theo từng camera. Ngưỡng tin cậy phát hiện người
                  hiện được quản lý tập trung tại AI Tracking Service (mặc định{' '}
                  <code>0,28</code>) để giữ tương thích với API Backend.
                </div>

                {/* Real Connection Probe */}
                <div className="border border-[var(--line)] rounded-xl p-3 bg-[var(--bg)]">
                  <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                    <span className="text-xs font-semibold text-[var(--ink)]">
                      Kiểm tra mở luồng &amp; đọc khung hình thật
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleTestConnection}
                      disabled={testState.testing || busy}
                    >
                      {testState.testing ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Radio size={12} />
                      )}
                      <span>
                        {testState.testing
                          ? 'Đang kiểm tra...'
                          : 'Kiểm tra kết nối'}
                      </span>
                    </button>
                  </div>

                  {testState.testing && (
                    <p className="text-[11px] text-[var(--muted)]">
                      {testState.message}
                    </p>
                  )}

                  {testState.tested && (
                    <Alert
                      variant={testState.success ? 'success' : 'destructive'}
                      className="mt-2"
                    >
                      <AlertIcon>
                        {testState.success ? (
                          <CheckCircle2
                            size={14}
                            className="text-[var(--green)]"
                          />
                        ) : (
                          <AlertCircle
                            size={14}
                            className="text-[var(--red)]"
                          />
                        )}
                      </AlertIcon>
                      <AlertContent>
                        <AlertTitle
                          className={
                            testState.success
                              ? 'text-[var(--green)]'
                              : 'text-[var(--red)]'
                          }
                        >
                          {testState.success
                            ? `Kết nối thành công (${testState.latencyMs}ms)`
                            : 'Kiểm tra kết nối thất bại'}
                        </AlertTitle>
                        <AlertDescription>
                          {testState.message}
                        </AlertDescription>
                      </AlertContent>
                    </Alert>
                  )}

                  {testState.snapshotPreview && (
                    <div
                      className="mt-2 rounded-lg overflow-hidden border border-[var(--line)] max-h-32"
                      style={{ background: '#20272b' }}
                    >
                      <img
                        src={testState.snapshotPreview}
                        alt="Ảnh khung hình kiểm tra thực tế"
                        className="w-full h-32 object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </DialogBody>

          <DialogFooter>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={busy}
            >
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Đang lưu...
                </>
              ) : cameraToEdit ? (
                'Lưu thay đổi'
              ) : (
                'Lưu & Kết nối camera'
              )}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
