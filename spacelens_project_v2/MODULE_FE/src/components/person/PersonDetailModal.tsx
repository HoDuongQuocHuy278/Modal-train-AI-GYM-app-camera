import React, { useState, useEffect, useCallback } from 'react';
import {
  User,
  Lock,
  Sparkles,
  Activity,
  Save,
  Shirt,
  Footprints,
  Cpu,
  Scan,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { PersonProfile } from '@/types/person.types';
import { fetchPersonById, updatePerson } from '@/services/personService';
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
import { FormField, FormInput } from '@/components/ui/form';

interface PersonDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  person: PersonProfile | null;
  onPersonUpdated?: (updated: PersonProfile) => void;
  onNotify?: (message: string) => void;
}

type ModalTab =
  | 'BODY_DETAILS'
  | 'OVERVIEW'
  | 'TIMELINE'
  | 'REID_VECTOR'
  | 'SOTA_MODELS';

export default function PersonDetailModal({
  isOpen,
  onClose,
  person,
  onPersonUpdated,
  onNotify,
}: PersonDetailModalProps): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<ModalTab>('BODY_DETAILS');
  const [detailRecord, setDetailRecord] = useState<PersonProfile | null>(person);
  const [name, setName] = useState(person?.name || '');
  const [isLocked, setIsLocked] = useState(Boolean(person?.is_locked));
  const [notes, setNotes] = useState(person?.notes || '');

  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const activePerson = detailRecord || person;

  useEffect(() => {
    setDetailRecord(person);
    setName(person?.name || '');
    setIsLocked(Boolean(person?.is_locked));
    setNotes(person?.notes || '');
    setSaveError(null);
    setDetailError(null);
    setNameError(undefined);
    setSavedSuccess(false);
  }, [person, isOpen]);

  const handleRefreshFromServer = useCallback(async () => {
    if (!activePerson?.person_id) return;
    setLoadingDetail(true);
    setDetailError(null);
    try {
      const fresh = await fetchPersonById(activePerson.person_id);
      if (fresh) {
        setDetailRecord(fresh);
        setName(fresh.name || '');
        setIsLocked(Boolean(fresh.is_locked));
        setNotes(fresh.notes || '');
        if (onPersonUpdated) onPersonUpdated(fresh);
        onNotify?.(`Đã đồng bộ hồ sơ ${fresh.person_id} từ máy chủ.`);
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể tải lại chi tiết hồ sơ từ máy chủ Backend.';
      setDetailError(msg);
      onNotify?.(msg);
    } finally {
      setLoadingDetail(false);
    }
  }, [activePerson?.person_id, onNotify, onPersonUpdated]);

  const handleSave = async () => {
    if (!activePerson) return;

    const trimmedName = name.trim();
    if (trimmedName.length > 80) {
      setNameError('Tên / bí danh không được vượt quá 80 ký tự.');
      setActiveTab('OVERVIEW');
      return;
    }

    setNameError(undefined);
    setSaveError(null);
    setSavedSuccess(false);
    setSaving(true);

    try {
      const updated = await updatePerson(activePerson.person_id, {
        name: trimmedName || activePerson.person_id,
        is_locked: isLocked,
        notes: notes.trim(),
      });
      setDetailRecord(updated);
      setSavedSuccess(true);
      if (onPersonUpdated) onPersonUpdated(updated);
      onNotify?.(`Đã lưu hồ sơ định danh ${updated.person_id} thành công.`);
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể lưu hồ sơ người vào máy chủ Backend.';
      setSaveError(msg);
      onNotify?.(msg);
    } finally {
      setSaving(false);
    }
  };

  const formatDuration = (totalSec?: number) => {
    if (!totalSec) return '00:00';
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const firstSeenStr = activePerson?.first_seen_at
    ? new Date(activePerson.first_seen_at).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  const lastSeenStr = activePerson?.last_seen_at
    ? new Date(activePerson.last_seen_at).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  const attrs = activePerson?.body_attributes;
  const hasApparelData = Boolean(
    attrs ||
      activePerson?.upper_clothing ||
      activePerson?.lower_clothing ||
      activePerson?.dominant_color,
  );
  const upperClothing =
    attrs?.upper_clothing || activePerson?.upper_clothing || 'Chưa trích xuất';
  const upperColorHex =
    attrs?.upper_color_hex || activePerson?.dominant_color || '#7061c9';
  const upperColorName = attrs?.upper_color_name || 'Chưa xác định';
  const lowerClothing =
    attrs?.lower_clothing || activePerson?.lower_clothing || 'Chưa trích xuất';
  const lowerColorHex = attrs?.lower_color_hex || '#626c79';
  const lowerColorName = attrs?.lower_color_name || 'Chưa xác định';

  return (
    <Dialog
      open={isOpen && Boolean(activePerson)}
      onOpenChange={(open) => !open && !saving && onClose()}
    >
      <DialogContent className="max-w-4xl">
        <DialogHeader className="pr-10">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
                style={{
                  background: 'var(--soft)',
                  color: 'var(--accent)',
                  borderColor: 'var(--line)',
                }}
              >
                <Scan size={19} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <DialogTitle>Chi tiết nhận diện &amp; Hồ sơ ReID</DialogTitle>
                  {activePerson && (
                    <span className="tag font-mono">{activePerson.person_id}</span>
                  )}
                  {isLocked && (
                    <span className="tag warn">
                      <Lock size={10} /> Đã khóa ID
                    </span>
                  )}
                  <span
                    className={`tag ${activePerson?.is_present ? 'good' : ''}`}
                  >
                    {activePerson?.is_present ? '● Đang có mặt' : '○ Đã rời đi'}
                  </span>
                </div>
                <DialogDescription>
                  Thuộc tính trang phục, dòng thời gian trong vùng quan sát và chỉnh
                  sửa ghi chú nhận diện.
                </DialogDescription>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={loadingDetail || saving || !activePerson}
              onClick={handleRefreshFromServer}
              title="Đồng bộ chi tiết mới nhất từ máy chủ"
            >
              <RefreshCw
                size={12}
                className={loadingDetail ? 'animate-spin' : ''}
              />
              <span>{loadingDetail ? 'Đang tải...' : 'Đồng bộ'}</span>
            </button>
          </div>
        </DialogHeader>

        {/* Sub-navigation Tabs */}
        <div className="flex items-center gap-1.5 px-6 py-2.5 border-b border-[var(--line)] bg-[var(--bg)] overflow-x-auto">
          <button
            type="button"
            className={`btn btn-sm shrink-0 ${
              activeTab === 'BODY_DETAILS' ? 'btn-primary' : 'btn-secondary'
            }`}
            onClick={() => setActiveTab('BODY_DETAILS')}
          >
            <Shirt size={13} />
            <span>Trang phục &amp; Đặc điểm</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm shrink-0 ${
              activeTab === 'OVERVIEW' ? 'btn-primary' : 'btn-secondary'
            }`}
            onClick={() => setActiveTab('OVERVIEW')}
          >
            <User size={13} />
            <span>Chỉnh sửa hồ sơ</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm shrink-0 ${
              activeTab === 'TIMELINE' ? 'btn-primary' : 'btn-secondary'
            }`}
            onClick={() => setActiveTab('TIMELINE')}
          >
            <Footprints size={13} />
            <span>Hành trình ({activePerson?.timeline?.length || 0})</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm shrink-0 ${
              activeTab === 'REID_VECTOR' ? 'btn-primary' : 'btn-secondary'
            }`}
            onClick={() => setActiveTab('REID_VECTOR')}
          >
            <Cpu size={13} />
            <span>Đặc trưng ReID</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm shrink-0 ${
              activeTab === 'SOTA_MODELS' ? 'btn-primary' : 'btn-secondary'
            }`}
            onClick={() => setActiveTab('SOTA_MODELS')}
          >
            <Sparkles size={13} />
            <span>Mô hình AI</span>
          </button>
        </div>

        <DialogBody className="flex flex-col gap-4">
          {saveError && (
            <Alert variant="destructive">
              <AlertIcon>
                <AlertCircle size={15} className="text-[var(--red)]" />
              </AlertIcon>
              <AlertContent>
                <AlertTitle>Không thể lưu hồ sơ</AlertTitle>
                <AlertDescription>{saveError}</AlertDescription>
              </AlertContent>
            </Alert>
          )}

          {detailError && (
            <Alert variant="warning">
              <AlertIcon>
                <AlertCircle size={15} className="text-[var(--warm)]" />
              </AlertIcon>
              <AlertContent>
                <AlertTitle>Không thể đồng bộ từ máy chủ</AlertTitle>
                <AlertDescription>{detailError}</AlertDescription>
              </AlertContent>
            </Alert>
          )}

          {savedSuccess && !saveError && (
            <Alert variant="success">
              <AlertIcon>
                <CheckCircle2 size={15} className="text-[var(--green)]" />
              </AlertIcon>
              <AlertContent>
                <AlertTitle>Đã cập nhật hồ sơ</AlertTitle>
                <AlertDescription>
                  Thông tin định danh cho {activePerson?.person_id} đã được lưu trên máy chủ.
                </AlertDescription>
              </AlertContent>
            </Alert>
          )}

          {loadingDetail ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--muted)]">
              <Loader2 size={16} className="animate-spin text-[var(--accent)]" />
              <span>Đang tải chi tiết hồ sơ từ máy chủ...</span>
            </div>
          ) : (
            activePerson && (
              <>
                {/* TAB 1: BODY & APPAREL */}
                {activeTab === 'BODY_DETAILS' && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-5 flex flex-col gap-3">
                      <div
                        className="relative w-full aspect-[3/4] rounded-xl overflow-hidden border border-[var(--line)] flex items-center justify-center"
                        style={{ background: 'var(--bg)' }}
                      >
                        {activePerson.avatar_url ? (
                          <img
                            src={activePerson.avatar_url}
                            alt={activePerson.name || activePerson.person_id}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-2 text-[var(--muted)] p-4 text-center">
                            <User
                              size={56}
                              style={{
                                color:
                                  activePerson.dominant_color || 'var(--accent)',
                              }}
                            />
                            <span className="text-xs font-mono">
                              Chưa có ảnh crop từ luồng camera
                            </span>
                          </div>
                        )}

                        <div
                          className="absolute bottom-2 left-2 right-2 px-2.5 py-1.5 rounded-lg border flex items-center justify-between text-xs font-mono"
                          style={{
                            background: 'rgba(255, 255, 255, 0.92)',
                            borderColor: 'var(--line)',
                            color: '#24292e',
                          }}
                        >
                          <span style={{ color: '#626c79' }}>Độ tin cậy:</span>
                          <span
                            className="font-semibold"
                            style={{ color: '#347e6c' }}
                          >
                            {typeof activePerson.confidence === 'number'
                              ? `${activePerson.confidence}%`
                              : 'Chưa có'}
                          </span>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--line)] flex items-center justify-between text-xs">
                        <span className="text-[var(--muted)]">
                          Độ sắc nét ảnh (Sharpness)
                        </span>
                        <span className="font-mono font-semibold text-[var(--ink)]">
                          {typeof attrs?.sharpness === 'number'
                            ? `${attrs.sharpness} / 1.0`
                            : 'Chưa đo'}
                        </span>
                      </div>
                    </div>

                    <div className="md:col-span-7 flex flex-col gap-3.5">
                      <div className="card-panel flex flex-col gap-3">
                        <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                          <span className="font-semibold text-xs text-[var(--ink)] flex items-center gap-1.5">
                            <Shirt size={15} className="text-[var(--accent)]" />
                            Trang phục thân trên &amp; thân dưới
                          </span>
                          <span className="tag">
                            {hasApparelData ? 'PAR Parser' : 'Chưa trích xuất'}
                          </span>
                        </div>

                        {!hasApparelData ? (
                          <div className="p-4 rounded-xl bg-[var(--bg)] border border-[var(--line)] text-xs text-[var(--muted)] leading-relaxed">
                            Chưa có dữ liệu phân tích trang phục và màu sắc từ AI
                            Service cho hồ sơ này.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--line)] flex flex-col gap-1.5">
                              <span className="text-[11px] uppercase text-[var(--muted)] font-medium">
                                Thân trên
                              </span>
                              <div className="text-xs font-semibold text-[var(--ink)]">
                                {upperClothing}
                              </div>
                              <div className="flex items-center gap-1.5 text-xs text-[var(--muted)] font-mono mt-0.5">
                                <span
                                  className="w-3.5 h-3.5 rounded-full border border-[var(--line)] shrink-0"
                                  style={{ backgroundColor: upperColorHex }}
                                />
                                <span>{upperColorName}</span>
                              </div>
                            </div>

                            <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--line)] flex flex-col gap-1.5">
                              <span className="text-[11px] uppercase text-[var(--muted)] font-medium">
                                Thân dưới
                              </span>
                              <div className="text-xs font-semibold text-[var(--ink)]">
                                {lowerClothing}
                              </div>
                              <div className="flex items-center gap-1.5 text-xs text-[var(--muted)] font-mono mt-0.5">
                                <span
                                  className="w-3.5 h-3.5 rounded-full border border-[var(--line)] shrink-0"
                                  style={{ backgroundColor: lowerColorHex }}
                                />
                                <span>{lowerColorName}</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="card-panel flex flex-col gap-3">
                        <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                          <span className="font-semibold text-xs text-[var(--ink)] flex items-center gap-1.5">
                            <Activity size={15} className="text-[var(--warm)]" />
                            Thuộc tính hình thể &amp; Tư thế
                          </span>
                          <span className="tag warn">Thuộc tính PAR</span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                          <div className="p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                            <span className="text-[11px] text-[var(--muted)] block">
                              Tỷ lệ chiều cao
                            </span>
                            <span className="font-mono font-semibold text-[var(--ink)] mt-1 block">
                              {typeof attrs?.aspect_ratio === 'number'
                                ? `${attrs.aspect_ratio} : 1`
                                : '—'}
                            </span>
                          </div>

                          <div className="p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                            <span className="text-[11px] text-[var(--muted)] block">
                              Tư thế
                            </span>
                            <span className="font-semibold text-[var(--ink)] mt-1 block">
                              {attrs?.posture || '—'}
                            </span>
                          </div>

                          <div className="p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                            <span className="text-[11px] text-[var(--muted)] block">
                              Nhóm giới tính
                            </span>
                            <span className="font-semibold text-[var(--ink)] mt-1 block">
                              {attrs?.gender_pred || '—'}
                            </span>
                          </div>

                          <div className="p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                            <span className="text-[11px] text-[var(--muted)] block">
                              Nón / Mũ
                            </span>
                            <span className="font-semibold text-[var(--ink)] mt-1 block">
                              {attrs?.has_hat === undefined
                                ? '—'
                                : attrs.has_hat
                                ? 'Có đội mũ'
                                : 'Không có'}
                            </span>
                          </div>

                          <div className="p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                            <span className="text-[11px] text-[var(--muted)] block">
                              Balo / Túi
                            </span>
                            <span className="font-semibold text-[var(--ink)] mt-1 block">
                              {attrs?.has_backpack === undefined
                                ? '—'
                                : attrs.has_backpack
                                ? 'Có mang balo'
                                : 'Không có'}
                            </span>
                          </div>

                          <div className="p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                            <span className="text-[11px] text-[var(--muted)] block">
                              Nhóm tuổi ước lượng
                            </span>
                            <span className="font-semibold text-[var(--ink)] mt-1 block">
                              {attrs?.age_bracket || '—'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: OVERVIEW & EDITABLE PROFILE */}
                {activeTab === 'OVERVIEW' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="card-panel flex flex-col gap-3">
                      <span className="font-semibold text-xs text-[var(--ink)]">
                        Chỉnh sửa định danh
                      </span>

                      <FormField
                        label="Tên / Bí danh hiển thị"
                        helper="Tên dùng để nhận biết trong danh sách theo dõi (tối đa 80 ký tự)."
                        error={nameError}
                      >
                        <FormInput
                          type="text"
                          maxLength={80}
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            setNameError(undefined);
                            setSaveError(null);
                            setSavedSuccess(false);
                          }}
                          hasError={Boolean(nameError)}
                          placeholder="Ví dụ: Hội viên A, Khách tập ca sáng..."
                        />
                      </FormField>

                      <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--bg)] border border-[var(--line)]">
                        <div>
                          <div className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
                            <Lock size={12} className="text-[var(--warm)]" />
                            Khóa mã định danh ({activePerson.person_id})
                          </div>
                          <div className="text-[11px] text-[var(--muted)] mt-0.5 leading-relaxed">
                            Giữ nguyên mã ID khi người này tạm rời vùng quan sát rồi quay lại.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          className="switch"
                          aria-label={`Khóa mã định danh ${activePerson.person_id}`}
                          checked={isLocked}
                          onChange={(e) => {
                            setIsLocked(e.target.checked);
                            setSavedSuccess(false);
                          }}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Ghi chú hồ sơ</label>
                        <textarea
                          rows={3}
                          value={notes}
                          onChange={(e) => {
                            setNotes(e.target.value);
                            setSavedSuccess(false);
                          }}
                          placeholder="Nhập ghi chú vận hành hoặc đặc điểm cần lưu ý..."
                          className="form-input resize-none"
                        />
                      </div>
                    </div>

                    <div className="card-panel flex flex-col gap-3">
                      <span className="font-semibold text-xs text-[var(--ink)]">
                        Thời gian &amp; Vị trí quan sát
                      </span>

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="p-3 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                          <span className="text-[11px] text-[var(--muted)] block">
                            Lần đầu xuất hiện
                          </span>
                          <div className="font-mono font-semibold text-[var(--ink)] mt-1">
                            {firstSeenStr}
                          </div>
                        </div>
                        <div className="p-3 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                          <span className="text-[11px] text-[var(--muted)] block">
                            Lần cuối quan sát
                          </span>
                          <div className="font-mono font-semibold text-[var(--ink)] mt-1">
                            {lastSeenStr}
                          </div>
                        </div>
                        <div className="p-3 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                          <span className="text-[11px] text-[var(--muted)] block">
                            Khu vực hiện tại
                          </span>
                          <div className="font-semibold text-[var(--accent)] mt-1">
                            {activePerson.current_zone || 'Chưa xác định'}
                          </div>
                        </div>
                        <div className="p-3 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                          <span className="text-[11px] text-[var(--muted)] block">
                            Tổng thời gian lưu lại
                          </span>
                          <div className="font-mono font-semibold text-[var(--ink)] mt-1">
                            {formatDuration(activePerson.total_dwell_seconds)}
                          </div>
                        </div>
                      </div>

                      <div className="notice mt-1">
                        Dữ liệu tên/ghi chú chỉ cập nhật lên hồ sơ người trên Backend{' '}
                        <code>/persons</code>, không liên kết hoặc thay đổi thông số camera.
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: TIMELINE JOURNEY */}
                {activeTab === 'TIMELINE' && (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between border-b border-[var(--line)] pb-2 flex-wrap gap-2">
                      <span className="font-semibold text-xs text-[var(--ink)] flex items-center gap-1.5">
                        <Footprints size={15} className="text-[var(--accent)]" />
                        Nhật ký di chuyển theo vùng
                      </span>
                      <span className="text-xs font-mono text-[var(--muted)]">
                        Tổng thời lượng: {formatDuration(activePerson.total_dwell_seconds)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2 max-h-[320px] overflow-y-auto pr-1">
                      {!activePerson.timeline || activePerson.timeline.length === 0 ? (
                        <div className="empty-state">
                          Chưa có sự kiện di chuyển nào được ghi nhận cho hồ sơ này.
                        </div>
                      ) : (
                        activePerson.timeline.map((ev, idx) => (
                          <div
                            key={`${ev.timestamp}-${idx}`}
                            className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--line)] flex items-start gap-3 text-xs"
                          >
                            <span
                              className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                              style={{
                                background:
                                  ev.event === 'ENTRY'
                                    ? 'var(--green)'
                                    : ev.event === 'TRANSITION'
                                    ? 'var(--warm)'
                                    : 'var(--accent)',
                              }}
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--muted)]">
                                <span>
                                  {new Date(ev.timestamp).toLocaleTimeString('vi-VN')}
                                </span>
                                <span
                                  className={`tag ${
                                    ev.event === 'ENTRY'
                                      ? 'good'
                                      : ev.event === 'TRANSITION'
                                      ? 'warn'
                                      : ''
                                  }`}
                                >
                                  {ev.event}
                                </span>
                              </div>
                              <div className="text-[var(--ink)] font-medium mt-1">
                                {ev.description || `Có mặt tại ${ev.zone_name}`}
                              </div>
                              <div className="text-[11px] text-[var(--muted)] font-mono mt-0.5">
                                Khu vực: {ev.zone_name} · Camera:{' '}
                                {ev.camera_code || activePerson.camera_id}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 4: REID VECTOR SUMMARY */}
                {activeTab === 'REID_VECTOR' && (
                  <div className="card-panel flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Cpu size={17} className="text-[var(--accent)]" />
                        <div>
                          <h4 className="font-semibold text-[var(--ink)] text-xs">
                            Thông tin đối chiếu định danh (ReID Fingerprint)
                          </h4>
                          <p className="text-[11px] text-[var(--muted)]">
                            Trích xuất đặc trưng ngoại hình phục vụ khớp lại giữa các khung hình
                          </p>
                        </div>
                      </div>
                      <span
                        className={`tag ${
                          typeof attrs?.reid_cosine_similarity === 'number'
                            ? 'good'
                            : ''
                        }`}
                      >
                        {typeof attrs?.reid_cosine_similarity === 'number'
                          ? `Cosine Match: ${attrs.reid_cosine_similarity}%`
                          : 'Chưa có điểm Cosine từ AI'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                        <span className="text-[var(--muted)] text-[11px] block">
                          Mô hình ReID
                        </span>
                        <div className="text-[var(--ink)] font-semibold font-mono mt-1">
                          {attrs?.reid_model_name || 'Chưa gắn metadata'}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                        <span className="text-[var(--muted)] text-[11px] block">
                          Độ tương đồng Cosine
                        </span>
                        <div className="text-[var(--green)] font-semibold font-mono mt-1">
                          {typeof attrs?.reid_cosine_similarity === 'number'
                            ? `${attrs.reid_cosine_similarity}%`
                            : 'Chưa có dữ liệu'}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-[var(--bg)] border border-[var(--line)]">
                        <span className="text-[var(--muted)] text-[11px] block">
                          Trạng thái khóa ID
                        </span>
                        <div className="text-[var(--ink)] font-semibold mt-1">
                          {isLocked ? 'Đã khóa cố định' : 'Theo dõi tự động'}
                        </div>
                      </div>
                    </div>

                    <div className="notice">
                      Vector embedding 512 chiều lưu nội bộ trên AI Tracking Service để bảo
                      vệ quyền riêng tư; giao diện chỉ hiển thị siêu dữ liệu đối chiếu khi
                      máy chủ trả về.
                    </div>
                  </div>
                )}

                {/* TAB 5: AI MODELS ARCHITECTURE */}
                {activeTab === 'SOTA_MODELS' && (
                  <div className="card-panel flex flex-col gap-3">
                    <div className="flex items-center justify-between border-b border-[var(--line)] pb-2.5 flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles size={16} className="text-[var(--accent)]" />
                        <div>
                          <h4 className="font-semibold text-[var(--ink)] text-xs">
                            Kiến trúc xử lý AI của SpaceLens
                          </h4>
                          <p className="text-[11px] text-[var(--muted)]">
                            Tài liệu tham chiếu quy trình phát hiện &amp; theo dõi đa đối tượng
                          </p>
                        </div>
                      </div>
                      <span className="tag">Tham chiếu kỹ thuật</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--line)] flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--ink)] text-xs">
                            YOLOv8 + ByteTrack
                          </span>
                          <span className="tag good">Detection &amp; Tracking</span>
                        </div>
                        <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                          Phát hiện người và gán Track ID ổn định qua từng khung hình với
                          tọa độ chuẩn hóa trên ảnh gốc.
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--line)] flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--ink)] text-xs">
                            OSNet ReID
                          </span>
                          <span className="tag">Re-Identification</span>
                        </div>
                        <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                          Trích xuất đặc trưng toàn thân đa quy mô giúp giữ định danh khi
                          người tập di chuyển giữa các vùng.
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--line)] flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--ink)] text-xs">
                            Zone Polygon Analytics
                          </span>
                          <span className="tag">Point-in-Polygon</span>
                        </div>
                        <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                          Kiểm tra tâm đáy bounding box nằm trong vùng đa giác để thống kê
                          vào/ra và thời gian lưu lại.
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--line)] flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--ink)] text-xs">
                            Ẩn danh mặc định
                          </span>
                          <span className="tag good">Privacy First</span>
                        </div>
                        <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                          Chỉ xử lý mã theo dõi vận hành trong khu vực, không lưu trữ dữ
                          liệu sinh trắc khuôn mặt.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )
          )}
        </DialogBody>

        <DialogFooter className="flex-wrap justify-between">
          <div className="text-[11px] font-mono text-[var(--muted)]">
            {activePerson
              ? `MÃ: ${activePerson.person_id} · Camera ${activePerson.camera_id}`
              : ''}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={onClose}
            >
              Đóng
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving || loadingDetail || !activePerson}
              onClick={handleSave}
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Save size={14} />
              )}
              <span>
                {saving
                  ? 'Đang lưu...'
                  : savedSuccess
                  ? 'Đã lưu thành công'
                  : 'Lưu hồ sơ'}
              </span>
            </button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
