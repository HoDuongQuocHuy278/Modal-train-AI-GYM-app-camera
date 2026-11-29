import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, MapPin, Tag, Hash, Loader2 } from 'lucide-react';
import { Camera, CameraDependencies, ZoneDeletePolicy } from '@/types/camera.types';
import * as cameraService from '@/services/cameraService';
import { isCameraAiActive } from '@/utils/cameraStatus';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  camera: Camera | null;
  onConfirm: (id: string, zonePolicy: ZoneDeletePolicy) => void;
  isLoading?: boolean;
}

export default function DeleteConfirmModal({
  isOpen,
  onClose,
  camera,
  onConfirm,
  isLoading = false,
}: DeleteConfirmModalProps): React.JSX.Element {
  const [deps, setDeps] = useState<CameraDependencies | null>(null);
  const [loadingDeps, setLoadingDeps] = useState<boolean>(false);
  const [zonePolicy, setZonePolicy] = useState<ZoneDeletePolicy>('deactivate');

  useEffect(() => {
    if (!isOpen || !camera || camera._id.startsWith('demo-')) {
      setDeps(null);
      return;
    }

    let cancelled = false;
    setLoadingDeps(true);
    setZonePolicy('deactivate');

    cameraService
      .getCameraDependencies(camera._id)
      .then((res) => {
        if (!cancelled) {
          setDeps(res.data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDeps(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDeps(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, camera]);

  const linkedCount = deps?.linked_zones_count ?? 0;
  const aiRunning = deps?.ai_running ?? isCameraAiActive(camera);
  const effectivePid = deps?.process_id ?? camera?.ai_process_info?.process_id;

  return (
    <AlertDialog open={isOpen && !!camera} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent className="max-w-lg w-full mx-4">
        <AlertDialogHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center shrink-0">
              <AlertTriangle size={18} className="text-[var(--red)]" />
            </div>
            <div>
              <AlertDialogTitle className="text-[var(--red)] text-base">
                Xóa thiết bị camera
              </AlertDialogTitle>
              <AlertDialogDescription className="text-[var(--muted)] text-xs mt-0.5">
                Thao tác này sẽ dừng tiến trình AI (nếu có) và áp dụng chính sách an toàn cho các vùng quan sát liên kết.
              </AlertDialogDescription>
            </div>
          </div>
        </AlertDialogHeader>

        {camera && (
          <div className="mt-4 rounded-xl bg-[var(--bg)] border border-[var(--line)] divide-y divide-[var(--line)]">
            <div className="flex items-center justify-between px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                <Hash size={11} />
                <span>Tên khu vực / thiết bị</span>
              </div>
              <span className="text-xs font-semibold text-[var(--ink)]">{camera.name}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                <Tag size={11} />
                <span>Mã thiết bị</span>
              </div>
              <span className="tag">{camera.camera_code}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                <MapPin size={11} />
                <span>Vị trí</span>
              </div>
              <span className="text-xs text-[var(--ink)] max-w-[220px] text-right truncate">
                {camera.location_id}
              </span>
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-col gap-2">
          {loadingDeps ? (
            <div className="flex items-center gap-2 text-xs text-[var(--muted)] px-1 py-2">
              <Loader2 size={13} className="animate-spin" />
              <span>Đang kiểm tra tiến trình AI và vùng quan sát liên kết...</span>
            </div>
          ) : (
            <>
              {aiRunning && (
                <div className="alert" style={{ marginBottom: 0 }}>
                  <p>
                    <strong>Cảnh báo AI đang chạy</strong> (PID: {effectivePid}): Hệ thống sẽ dừng tiến trình AI trước khi xóa camera.
                  </p>
                </div>
              )}

              {linkedCount > 0 ? (
                <div className="rounded-xl border border-[var(--line)] p-3 bg-[var(--bg)] flex flex-col gap-2">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    Phát hiện {linkedCount} vùng quan sát (Zone) đang gắn với camera này:
                  </div>
                  <div className="text-[11px] text-[var(--muted)]">
                    {deps?.linked_zones.map((z) => z.name).join(', ')}
                  </div>
                  <label className="flex items-start gap-2 text-xs cursor-pointer mt-1">
                    <input
                      type="radio"
                      name="zonePolicy"
                      checked={zonePolicy === 'deactivate'}
                      onChange={() => setZonePolicy('deactivate')}
                    />
                    <span>
                      <strong>Vô hiệu hóa vùng liên kết (Khuyến nghị)</strong> — Giữ lại dữ liệu phân tích lịch sử, đặt trạng thái không hoạt động.
                    </span>
                  </label>
                  <label className="flex items-start gap-2 text-xs cursor-pointer text-[var(--red)]">
                    <input
                      type="radio"
                      name="zonePolicy"
                      checked={zonePolicy === 'delete'}
                      onChange={() => setZonePolicy('delete')}
                    />
                    <span>
                      <strong>Xóa vĩnh viễn các vùng liên kết</strong> — Xóa toàn bộ Zone thuộc camera này.
                    </span>
                  </label>
                </div>
              ) : (
                <div className="alert" style={{ marginBottom: 0 }}>
                  <p>Không có vùng quan sát (Zone) nào liên kết với thiết bị này.</p>
                </div>
              )}
            </>
          )}
        </div>

        <AlertDialogFooter className="mt-5">
          <AlertDialogCancel onClick={onClose} disabled={isLoading}>
            Hủy
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={isLoading || loadingDeps || !camera}
            onClick={() => camera && onConfirm(camera._id, zonePolicy)}
          >
            <Trash2 size={14} />
            {isLoading ? 'Đang xóa...' : 'Xác nhận xóa'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
