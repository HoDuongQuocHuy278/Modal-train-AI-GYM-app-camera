import React, { useState, useEffect, useRef } from 'react';
import {
  Settings,
  Trash2,
  Radio,
  Play,
  Square,
  MapPin,
  Layers,
  Loader2,
} from 'lucide-react';
import { Camera } from '@/types/camera.types';
import {
  getCameraStatusMeta,
  isCameraAiActive,
  maskStreamUrl,
} from '@/utils/cameraStatus';

interface CameraTableProps {
  cameras?: Camera[];
  onToggleAi: (id: string) => void;
  onEdit: (camera: Camera) => void;
  onDelete: (camera: Camera) => void;
  onTestConnection: (camera: Camera) => void;
  onBulkToggleAi?: (ids: string[], enable: boolean) => void;
  onOpenZoneStudio?: (camera: Camera) => void;
  togglingIds?: Record<string, boolean>;
  testingIds?: Record<string, boolean>;
  isBulkToggling?: boolean;
}

export default function CameraTable({
  cameras = [],
  onToggleAi,
  onEdit,
  onDelete,
  onTestConnection,
  onBulkToggleAi,
  onOpenZoneStudio,
  togglingIds = {},
  testingIds = {},
  isBulkToggling = false,
}: CameraTableProps): React.JSX.Element {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => cameras.some((c) => c._id === id)));
  }, [cameras]);

  const isAllSelected =
    cameras.length > 0 && selectedIds.length === cameras.length;
  const isPartiallySelected =
    selectedIds.length > 0 && selectedIds.length < cameras.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = isPartiallySelected;
    }
  }, [isPartiallySelected]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(cameras.map((c) => c._id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {selectedIds.length > 0 && onBulkToggleAi && (
        <div className="panel toolbar" style={{ marginBottom: 0 }}>
          <span className="text-xs font-medium text-[var(--ink)]">
            Đã chọn <strong>{selectedIds.length}</strong> / {cameras.length} camera
          </span>
          <div className="actions" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className="primary"
              disabled={isBulkToggling}
              onClick={() => onBulkToggleAi(selectedIds, true)}
            >
              {isBulkToggling ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <Play size={12} />
              )}
              Bật AI hàng loạt
            </button>
            <button
              type="button"
              disabled={isBulkToggling}
              onClick={() => onBulkToggleAi(selectedIds, false)}
            >
              <Square size={12} /> Tắt AI hàng loạt
            </button>
            <button
              type="button"
              disabled={isBulkToggling}
              onClick={() => setSelectedIds([])}
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      <div className="panel" style={{ padding: 0 }}>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th className="w-10 text-center">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    aria-label="Chọn tất cả camera"
                    checked={isAllSelected}
                    onChange={handleSelectAll}
                    className="cursor-pointer"
                  />
                </th>
                <th>Trạng thái</th>
                <th>Thiết bị &amp; Nguồn</th>
                <th>Vị trí</th>
                <th>Chuẩn / Nguồn</th>
                <th>FPS</th>
                <th>AI Tracking</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {cameras.map((cam) => {
                const isSelected = selectedIds.includes(cam._id);
                const isAiActive = isCameraAiActive(cam);
                const statusMeta = getCameraStatusMeta(cam.status);
                const isToggling = Boolean(togglingIds[cam._id]) || isBulkToggling;
                const isTesting = Boolean(testingIds[cam._id]);
                const maskedRtsp =
                  cam.url_rtsp_masked ||
                  maskStreamUrl(cam.url_rtsp, cam.stream_source_type);

                return (
                  <tr key={cam._id}>
                    <td className="text-center">
                      <input
                        type="checkbox"
                        aria-label={`Chọn camera ${cam.camera_code}`}
                        checked={isSelected}
                        onChange={() => handleSelectOne(cam._id)}
                        className="cursor-pointer"
                      />
                    </td>
                    <td>
                      <span className={`tag ${statusMeta.tagClass}`}>
                        ● {statusMeta.label}
                      </span>
                      {cam.last_error_message && (
                        <div
                          className="text-[11px] text-[var(--red)] max-w-[180px] truncate mt-1"
                          title={cam.last_error_message}
                        >
                          {cam.last_error_message}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="zone-name">
                        {cam.name}{' '}
                        <span className="font-mono text-[11px] text-[var(--muted)]">
                          ({cam.camera_code})
                        </span>
                        <small className="font-mono truncate max-w-[260px]" title={maskedRtsp}>
                          {maskedRtsp}
                        </small>
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-1 text-xs text-[var(--muted)]">
                        <MapPin size={12} />
                        <span>{cam.location_id || 'Chưa gán'}</span>
                      </div>
                    </td>
                    <td>
                      <span className="font-mono text-xs">
                        <strong>{cam.codec || 'H264'}</strong> ·{' '}
                        {cam.stream_source_type || 'RTSP'}
                      </span>
                    </td>
                    <td>
                      <span className="font-mono text-xs font-semibold">
                        {cam.fps || 30} FPS
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="unstyled-btn switch-wrapper"
                        disabled={isToggling}
                        onClick={() => onToggleAi(cam._id)}
                        aria-pressed={isAiActive}
                        aria-label={`${isAiActive ? 'Tắt' : 'Bật'} AI Tracking cho ${cam.camera_code}`}
                      >
                        <span className={`switch-track ${isAiActive ? 'active' : ''}`}>
                          <span className="switch-thumb" />
                        </span>
                        <span className="font-mono text-xs font-semibold">
                          {isToggling ? 'Đang xử lý...' : isAiActive ? 'BẬT' : 'TẮT'}
                        </span>
                      </button>
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {onOpenZoneStudio && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onOpenZoneStudio(cam)}
                            title="Thiết lập vùng quan sát"
                            aria-label={`Thiết lập vùng cho ${cam.camera_code}`}
                          >
                            <Layers size={12} />
                            <span className="hidden xl:inline">Thiết lập vùng</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={isTesting}
                          onClick={() => onTestConnection(cam)}
                          title="Kiểm tra kết nối"
                          aria-label={`Kiểm tra kết nối ${cam.camera_code}`}
                        >
                          <Radio size={12} className={isTesting ? 'animate-spin' : ''} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onEdit(cam)}
                          title="Cấu hình camera"
                          aria-label={`Cấu hình ${cam.camera_code}`}
                        >
                          <Settings size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => onDelete(cam)}
                          title="Xóa camera"
                          aria-label={`Xóa ${cam.camera_code}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
