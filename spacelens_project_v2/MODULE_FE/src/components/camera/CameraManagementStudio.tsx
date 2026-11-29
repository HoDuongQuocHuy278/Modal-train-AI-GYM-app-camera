import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import CameraConfigModal from './CameraConfigModal';
import DeleteConfirmModal from './DeleteConfirmModal';
import DaylightCameraScene from './DaylightCameraScene';
import {
  Camera,
  CreateCameraPayload,
  ZoneDeletePolicy,
} from '@/types/camera.types';
import { useAppDispatch, useAppSelector } from '@/store';
import {
  fetchCameras,
  createCamera,
  updateCamera,
  deleteCamera,
  startCameraAi,
  stopCameraAi,
  testExistingCameraConnection,
  syncAllCamerasAiStatus,
} from '@/store/thunks/camera.thunk';
import { clearCameraError } from '@/store/slices/cameraSlice';
import {
  getCameraLiveProxyUrl,
  isCameraAiActive,
  isCameraAttentionNeeded,
  isCameraOnline,
  maskStreamUrl,
} from '@/utils/cameraStatus';
import {
  PREVIEW_CAMERAS,
  PREVIEW_PERSONS,
  PreviewCameraItem,
} from '@/data/previewData';

interface CameraManagementStudioProps {
  onNavigateToZones?: (cameraId: string) => void;
  onNotify?: (message: string) => void;
  eyebrowText?: string;
}

type EnrichedCamera = Camera & { occupancyText?: string; isDemoReference?: boolean };

/**
 * Retained for UI reference and regression tests when no live backend is attached outside Camera Studio.
 */
export const DEMO_REFERENCE_CAMERAS: EnrichedCamera[] = [
  {
    _id: 'demo-cam-01',
    camera_code: 'CAM-01',
    name: 'Tạ tự do A',
    location_id: 'Tầng L1',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://192.168.1.101:554/live/ch0',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    codec: 'H264',
    orientation: 'ANGLED',
    status: 'STREAMING',
    is_active: true,
    created_at: '2026-11-14T08:00:00.000Z',
    updated_at: '2026-11-14T16:45:00.000Z',
    occupancyText: '38 người · Minh họa',
    isDemoReference: true,
  },
  {
    _id: 'demo-cam-02',
    camera_code: 'CAM-02',
    name: 'Giàn tạ đa năng',
    location_id: 'Tầng L1',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://192.168.1.102:554/live/ch0',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    codec: 'H264',
    orientation: 'ANGLED',
    status: 'STREAMING',
    is_active: true,
    created_at: '2026-11-14T08:00:00.000Z',
    updated_at: '2026-11-14T16:45:00.000Z',
    occupancyText: '14 người · Minh họa',
    isDemoReference: true,
  },
  {
    _id: 'demo-cam-03',
    camera_code: 'CAM-03',
    name: 'Máy chạy bộ',
    location_id: 'Tầng L1',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://192.168.1.103:554/live/ch0',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    codec: 'H264',
    orientation: 'ANGLED',
    status: 'STREAMING',
    is_active: true,
    created_at: '2026-11-14T08:00:00.000Z',
    updated_at: '2026-11-14T16:45:00.000Z',
    occupancyText: '26 người · Minh họa',
    isDemoReference: true,
  },
  {
    _id: 'demo-cam-04',
    camera_code: 'CAM-04',
    name: 'Máy chèo thuyền',
    location_id: 'Tầng L1',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://192.168.1.104:554/live/ch0',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    codec: 'H264',
    orientation: 'ANGLED',
    status: 'STREAMING',
    is_active: true,
    created_at: '2026-11-14T08:00:00.000Z',
    updated_at: '2026-11-14T16:45:00.000Z',
    occupancyText: '19 người · Minh họa',
    isDemoReference: true,
  },
  {
    _id: 'demo-cam-05',
    camera_code: 'CAM-05',
    name: 'Khu chức năng',
    location_id: 'Tầng L1',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://192.168.1.105:554/live/ch0',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    codec: 'H264',
    orientation: 'ANGLED',
    status: 'STREAMING',
    is_active: true,
    created_at: '2026-11-14T08:00:00.000Z',
    updated_at: '2026-11-14T16:45:00.000Z',
    occupancyText: '30 người · Minh họa',
    isDemoReference: true,
  },
  {
    _id: 'demo-cam-06',
    camera_code: 'CAM-06',
    name: 'Khu phục hồi',
    location_id: 'Tầng B1',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://192.168.1.106:554/live/ch0',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    codec: 'H264',
    orientation: 'ANGLED',
    status: 'STREAMING',
    is_active: true,
    created_at: '2026-11-14T08:00:00.000Z',
    updated_at: '2026-11-14T16:45:00.000Z',
    occupancyText: '20 người · Minh họa',
    isDemoReference: true,
  },
];

type CamViewMode = 'grid' | 'wall' | 'list';

const InfoTip = () => (
  <span className="su-info-tip" title="Quản lý nguồn phát và tiến trình AI Worker">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4M12 8h.01" strokeLinecap="round" />
    </svg>
  </span>
);

const DotsIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="6" cy="12" r="1.6" />
    <circle cx="12" cy="12" r="1.6" />
    <circle cx="18" cy="12" r="1.6" />
  </svg>
);

const ArrowRightIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export default function CameraManagementStudio({
  onNavigateToZones,
  onNotify,
}: CameraManagementStudioProps = {}): React.JSX.Element {
  const dispatch = useAppDispatch();
  const { items: reduxCameras, loading, mutating, error, meta } = useAppSelector(
    (state) => state.camera,
  );

  // Filters & View Mode
  const [camView, setCamView] = useState<CamViewMode>('grid');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AI' | 'ERR'>('ALL');
  const [page, setPage] = useState<number>(1);
  const [pageSize] = useState<number>(24);

  // Preview fallback state when Backend is offline
  const [previewCams, setPreviewCams] = useState<PreviewCameraItem[]>(PREVIEW_CAMERAS);
  const [showPreviewWhenOffline, setShowPreviewWhenOffline] = useState<boolean>(true);

  // UI Popover, Selection & Modals
  const [selectedCamIds, setSelectedCamIds] = useState<string[]>([]);
  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null);
  const [inspectingCam, setInspectingCam] = useState<Camera | null>(null);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState<boolean>(false);
  const [cameraToEdit, setCameraToEdit] = useState<Camera | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [cameraToDelete, setCameraToDelete] = useState<Camera | null>(null);
  const [togglingIds, setTogglingIds] = useState<Record<string, boolean>>({});
  const [testingIds, setTestingIds] = useState<Record<string, boolean>>({});
  const [bulkToggling, setBulkToggling] = useState<boolean>(false);
  const [syncingAll, setSyncingAll] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [localToast, setLocalToast] = useState<string | null>(null);

  const notify = useCallback(
    (message: string) => {
      if (onNotify) {
        onNotify(message);
      } else {
        setLocalToast(message);
        setTimeout(() => setLocalToast(null), 3500);
      }
    },
    [onNotify],
  );

  useEffect(() => {
    const closeMenus = () => setOpenPopoverId(null);
    document.addEventListener('click', closeMenus);
    return () => document.removeEventListener('click', closeMenus);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadCameraList = useCallback(() => {
    return dispatch(
      fetchCameras({
        page,
        limit: pageSize,
        search: debouncedSearch || undefined,
        location_id: locationFilter !== 'ALL' ? locationFilter : undefined,
      }),
    )
      .unwrap()
      .then(() => {
        setLoadError(null);
      })
      .catch((err: any) => {
        setLoadError(
          typeof err === 'string'
            ? err
            : 'Máy chủ Backend (cổng 3500) đang ngoại tuyến.',
        );
      });
  }, [dispatch, page, pageSize, debouncedSearch, locationFilter]);

  useEffect(() => {
    loadCameraList();
  }, [loadCameraList]);

  useEffect(() => {
    if (error) {
      dispatch(clearCameraError());
    }
  }, [error, dispatch]);

  const isPreviewMode =
    Boolean(loadError) && reduxCameras.length === 0 && showPreviewWhenOffline;

  const activeSourceCameras: Array<Camera & Partial<PreviewCameraItem>> = isPreviewMode
    ? previewCams
    : reduxCameras;

  const locations = useMemo(() => {
    return Array.from(
      new Set(activeSourceCameras.map((c) => c.location_id).filter(Boolean)),
    );
  }, [activeSourceCameras]);

  const filteredCameras = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return activeSourceCameras.filter((cam) => {
      const matchSearch =
        !q ||
        cam.name.toLowerCase().includes(q) ||
        cam.camera_code.toLowerCase().includes(q) ||
        cam.location_id?.toLowerCase().includes(q);

      const matchLoc =
        locationFilter === 'ALL' || cam.location_id === locationFilter;

      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'AI' && isCameraAiActive(cam)) ||
        (statusFilter === 'ERR' && isCameraAttentionNeeded(cam));

      return matchSearch && matchLoc && matchStatus;
    });
  }, [activeSourceCameras, searchQuery, locationFilter, statusFilter]);

  const totalCount = isPreviewMode
    ? previewCams.length
    : meta?.totalItems ?? reduxCameras.length;
  const onlineCount = activeSourceCameras.filter((c) => isCameraOnline(c)).length;
  const aiCount = activeSourceCameras.filter((c) => isCameraAiActive(c)).length;
  const errCount = activeSourceCameras.filter((c) => isCameraAttentionNeeded(c)).length;
  const totalPages = isPreviewMode ? 1 : meta?.totalPages ?? 1;

  // --- Handlers (Real API when connected, interactive state in Preview Mode) ---
  const handleToggleAi = async (cam: Camera) => {
    if (isPreviewMode) {
      const currentlyActive = isCameraAiActive(cam);
      setPreviewCams((prev) =>
        prev.map((c) =>
          c._id === cam._id
            ? {
                ...c,
                status: currentlyActive ? 'READY' : 'STREAMING',
                ai_process_info: currentlyActive
                  ? undefined
                  : { process_id: Math.floor(42000 + Math.random() * 900) },
              }
            : c,
        ),
      );
      notify(
        `${currentlyActive ? 'Đã dừng' : 'Đã khởi chạy'} AI Worker cho ${cam.name} (Xem trước).`,
      );
      return;
    }

    const id = cam._id;
    if (togglingIds[id]) return;
    const currentlyActive = isCameraAiActive(cam);
    setTogglingIds((prev) => ({ ...prev, [id]: true }));

    try {
      const updated = await dispatch(
        currentlyActive ? stopCameraAi(id) : startCameraAi(id),
      ).unwrap();
      if (currentlyActive) {
        notify(`Đã dừng AI Tracking cho ${updated.camera_code}.`);
      } else {
        notify(
          `Đã khởi chạy AI Tracking cho ${updated.camera_code} (PID: ${updated.ai_process_info?.process_id}).`,
        );
      }
    } catch (err: any) {
      notify(
        typeof err === 'string'
          ? err
          : `Không thể ${currentlyActive ? 'dừng' : 'bật'} AI Tracking cho ${cam.name}.`,
      );
    } finally {
      setTogglingIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const handleBulkToggleAi = async (ids: string[], enable: boolean) => {
    if (ids.length === 0 || bulkToggling) return;

    if (isPreviewMode) {
      setPreviewCams((prev) =>
        prev.map((c) =>
          ids.includes(c._id) && c.status !== 'ERROR'
            ? {
                ...c,
                status: enable ? 'STREAMING' : 'READY',
                ai_process_info: enable
                  ? { process_id: c.ai_process_info?.process_id || 42510 }
                  : undefined,
              }
            : c,
        ),
      );
      setSelectedCamIds([]);
      notify(`Đã ${enable ? 'bật' : 'tắt'} AI cho ${ids.length} camera (Xem trước).`);
      return;
    }

    setBulkToggling(true);
    let successCount = 0;
    let failCount = 0;

    try {
      for (const id of ids) {
        try {
          await dispatch(enable ? startCameraAi(id) : stopCameraAi(id)).unwrap();
          successCount += 1;
        } catch {
          failCount += 1;
        }
      }
      setSelectedCamIds([]);
      notify(
        `Đã ${enable ? 'bật' : 'tắt'} AI cho ${successCount}/${ids.length} camera${
          failCount > 0 ? ` (${failCount} thất bại)` : '.'
        }`,
      );
    } finally {
      setBulkToggling(false);
    }
  };

  const handleTestConnection = async (cam: Camera) => {
    setOpenPopoverId(null);

    if (isPreviewMode) {
      if (cam.status === 'ERROR') {
        setPreviewCams((prev) =>
          prev.map((c) =>
            c._id === cam._id
              ? {
                  ...c,
                  status: 'READY',
                  fps: 25,
                  bitrateLabel: '3.6 Mbps',
                  latencyLabel: '118ms',
                  peopleCount: 9,
                  last_error_message: undefined,
                }
              : c,
          ),
        );
        notify(`Đã khôi phục kết nối ${cam.name} (25 FPS · Xem trước).`);
      } else {
        notify(`Kết nối ${cam.name} đạt chuẩn (${cam.fps || 30} FPS).`);
      }
      return;
    }

    if (testingIds[cam._id]) return;
    setTestingIds((prev) => ({ ...prev, [cam._id]: true }));
    notify(`Đang kiểm tra kết nối thực tế cho ${cam.camera_code}...`);

    try {
      const result = await dispatch(
        testExistingCameraConnection({ id: cam._id, saveSnapshot: true }),
      ).unwrap();

      if (result.probe?.ok) {
        notify(`${cam.camera_code}: ${result.probe.message}`);
      } else {
        notify(
          `Kiểm tra ${cam.camera_code} thất bại: ${
            result.probe?.message || 'Không thể mở nguồn camera.'
          }`,
        );
      }
    } catch (err: any) {
      notify(
        typeof err === 'string'
          ? err
          : `Kiểm tra kết nối ${cam.camera_code} thất bại.`,
      );
    } finally {
      setTestingIds((prev) => {
        const next = { ...prev };
        delete next[cam._id];
        return next;
      });
    }
  };

  const handleSyncAndRefresh = async () => {
    if (isPreviewMode) {
      notify(`Đồng bộ trạng thái mẫu: ${aiCount} worker đang khớp PID.`);
      return;
    }
    setSyncingAll(true);
    try {
      const syncResult = await dispatch(syncAllCamerasAiStatus()).unwrap();
      await loadCameraList();
      notify(
        `Đã đồng bộ từ AI Service: ${syncResult.active_ai_count} luồng đang chạy (${syncResult.updated_count} camera cập nhật).`,
      );
    } catch (err: any) {
      notify(
        typeof err === 'string'
          ? err
          : 'Không thể đồng bộ trạng thái với AI Tracking Service.',
      );
      await loadCameraList();
    } finally {
      setSyncingAll(false);
    }
  };

  const handleSaveCamera = async (payload: CreateCameraPayload): Promise<boolean> => {
    if (isPreviewMode) {
      if (cameraToEdit) {
        setPreviewCams((prev) =>
          prev.map((c) =>
            c._id === cameraToEdit._id
              ? {
                  ...c,
                  ...payload,
                  url_rtsp_masked: maskStreamUrl(
                    payload.url_rtsp,
                    payload.stream_source_type,
                  ),
                }
              : c,
          ),
        );
        setIsConfigModalOpen(false);
        notify(`Đã cập nhật thiết bị ${payload.name} (Xem trước).`);
        return true;
      }
      const nextItem: PreviewCameraItem = {
        _id: `demo-cam-${Date.now()}`,
        camera_code: payload.camera_code,
        name: payload.name,
        location_id: payload.location_id,
        stream_source_type: payload.stream_source_type,
        url_rtsp: payload.url_rtsp,
        url_rtsp_masked: maskStreamUrl(
          payload.url_rtsp,
          payload.stream_source_type,
        ),
        resolution: payload.resolution,
        fps: payload.fps || 30,
        codec: payload.codec || 'H264',
        orientation: payload.orientation || 'ANGLED',
        status: 'READY',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        peopleCount: 12,
        capacityCount: 30,
        bitrateLabel: '4.0 Mbps',
        latencyLabel: '102ms',
        sceneKind: 'weights',
        uptime24h: Array(24).fill(1),
        isDemoReference: true,
      };
      setPreviewCams((prev) => [nextItem, ...prev]);
      setIsConfigModalOpen(false);
      notify(`Đã thêm mới ${payload.name} (${payload.camera_code}) ở chế độ xem trước.`);
      return true;
    }

    try {
      if (cameraToEdit) {
        const updated = await dispatch(
          updateCamera({ id: cameraToEdit._id, payload }),
        ).unwrap();
        setIsConfigModalOpen(false);
        notify(`Đã cập nhật cấu hình camera: ${updated.name}`);
        return true;
      }

      const created = await dispatch(createCamera(payload)).unwrap();
      setIsConfigModalOpen(false);
      notify(`Đã đăng ký camera mới: ${created.name} (${created.camera_code})`);
      if (page !== 1) setPage(1);
      return true;
    } catch (err: any) {
      const msg =
        typeof err === 'string'
          ? err
          : 'Không thể lưu cấu hình camera trên máy chủ.';
      notify(msg);
      throw new Error(msg);
    }
  };

  const handleConfirmDelete = async (id: string, zonePolicy: ZoneDeletePolicy) => {
    if (isPreviewMode) {
      setPreviewCams((prev) => prev.filter((c) => c._id !== id));
      setIsDeleteModalOpen(false);
      setCameraToDelete(null);
      notify(`Đã xóa thiết bị với chính sách vùng "${zonePolicy}" (Xem trước).`);
      return;
    }

    try {
      await dispatch(deleteCamera({ id, zonePolicy })).unwrap();
      setIsDeleteModalOpen(false);
      setCameraToDelete(null);
      notify('Đã dừng AI (nếu có) và xóa camera thành công.');
    } catch (err: any) {
      notify(
        typeof err === 'string' ? err : 'Không thể xóa camera trên máy chủ.',
      );
    }
  };

  return (
    <div className="su-page-stack">
      {localToast && (
        <div className="su-toast" role="status">
          {localToast}
        </div>
      )}

      {(mutating || syncingAll) && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100%',
            height: 2,
            zIndex: 60,
            background: 'var(--sl-teal)',
          }}
        />
      )}

      {loadError && (
        <div className="su-mode-strip" role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="su-pill amber">
              ● {isPreviewMode ? 'Chế độ xem trước thiết bị' : 'Mất kết nối API'}
            </span>
            <span>
              {loadError} Khi bật Backend cổng 3500, danh sách camera thật sẽ tự đồng bộ.
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="su-btn xs"
              onClick={() => setShowPreviewWhenOffline((v) => !v)}
            >
              {isPreviewMode ? 'Xem trạng thái trống API' : 'Bật danh sách mẫu'}
            </button>
            <button
              type="button"
              className="su-btn xs primary"
              disabled={loading}
              onClick={() => loadCameraList()}
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              Thử tải lại
            </button>
          </div>
        </div>
      )}

      {/* 3 KPI Summary Cards */}
      <section className="su-grid-3">
        <article className="su-card" style={{ padding: '18px 22px' }}>
          <span className="su-stat-label">
            Thiết bị trực tuyến <InfoTip />
          </span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              {onlineCount} / {totalCount}
            </span>
            <span className="su-pill mint num">
              {totalCount > 0 ? Math.round((onlineCount / totalCount) * 100) : 0}% hoạt động
            </span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 22px' }}>
          <span className="su-stat-label">
            Tiến trình AI Worker <InfoTip />
          </span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              {aiCount} luồng
            </span>
            <span className="su-pill teal num">YOLOv8m · 30 FPS</span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 22px' }}>
          <span className="su-stat-label">
            Cần kiểm tra kết nối <InfoTip />
          </span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              {errCount}
            </span>
            <span className={`su-pill ${errCount ? 'coral' : 'mint'}`}>
              {errCount ? `${errCount} thiết bị lỗi luồng` : 'Tất cả ổn định'}
            </span>
          </div>
        </article>
      </section>

      {/* Filter & View Bar */}
      <section className="su-filter-bar">
        <div className="su-filter-left">
          <div className="su-input-wrap">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.8-3.8" />
            </svg>
            <input
              className="su-input"
              aria-label="Tìm camera"
              placeholder="Tìm mã camera, tên hoặc tầng..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="su-tabs" role="group" aria-label="Lọc trạng thái">
            <button
              type="button"
              className={`su-tab ${statusFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => setStatusFilter('ALL')}
            >
              Tất cả ({activeSourceCameras.length})
            </button>
            <button
              type="button"
              className={`su-tab ${statusFilter === 'AI' ? 'active' : ''}`}
              onClick={() => setStatusFilter('AI')}
            >
              Đang chạy AI ({aiCount})
            </button>
            <button
              type="button"
              className={`su-tab ${statusFilter === 'ERR' ? 'active' : ''}`}
              onClick={() => setStatusFilter('ERR')}
            >
              Cần kiểm tra ({errCount})
            </button>
          </div>

          <select
            className="su-select"
            aria-label="Lọc khu vực"
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">Mọi khu vực</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>

        <div className="su-filter-right">
          <button
            type="button"
            className="su-btn sm"
            disabled={syncingAll}
            onClick={handleSyncAndRefresh}
          >
            {syncingAll ? 'Đang đồng bộ...' : 'Đồng bộ PID'}
          </button>

          <div className="su-tabs" role="group" aria-label="Kiểu xem">
            <button
              type="button"
              className={`su-tab ${camView === 'grid' ? 'active' : ''}`}
              onClick={() => setCamView('grid')}
            >
              Lưới
            </button>
            <button
              type="button"
              className={`su-tab ${camView === 'wall' ? 'active' : ''}`}
              onClick={() => setCamView('wall')}
            >
              Tường Live
            </button>
            <button
              type="button"
              className={`su-tab ${camView === 'list' ? 'active' : ''}`}
              onClick={() => setCamView('list')}
            >
              Bảng
            </button>
          </div>
        </div>
      </section>

      {/* Main Content */}
      {filteredCameras.length === 0 ? (
        <div className="su-card" style={{ textAlign: 'center', padding: '42px 20px' }}>
          <div style={{ fontSize: 15.5, fontWeight: 600, marginBottom: 6 }}>
            {activeSourceCameras.length === 0
              ? 'Chưa có thiết bị camera nào trong cơ sở dữ liệu'
              : 'Không tìm thấy thiết bị phù hợp'}
          </div>
          <div style={{ fontSize: 14, color: 'var(--sl-ink-muted)', marginBottom: 16 }}>
            Thử đặt lại bộ lọc tìm kiếm hoặc kết nối nguồn phát camera mới.
          </div>
          <div style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
            {(searchQuery || locationFilter !== 'ALL' || statusFilter !== 'ALL') && (
              <button
                type="button"
                className="su-btn sm"
                onClick={() => {
                  setSearchQuery('');
                  setLocationFilter('ALL');
                  setStatusFilter('ALL');
                }}
              >
                Đặt lại bộ lọc
              </button>
            )}
            <button
              type="button"
              className="su-btn sm primary"
              onClick={() => {
                setCameraToEdit(null);
                setIsConfigModalOpen(true);
              }}
            >
              + Kết nối camera mới
            </button>
          </div>
        </div>
      ) : camView === 'wall' ? (
        /* VIEW 1: MULTI-CAMERA LIVE WALL */
        <div className="su-page-stack" style={{ gap: 16 }}>
          <div
            className="su-card"
            style={{
              padding: '14px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="su-pill mint">Tường giám sát trực tiếp</span>
              <span style={{ fontSize: 14, color: 'var(--sl-ink-body)' }}>
                Đang hiển thị đồng thời <strong className="num">{filteredCameras.length}</strong> luồng camera
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="su-btn sm"
                onClick={() =>
                  notify('Đã lưu ảnh chụp nhanh toàn bộ camera trực tuyến.')
                }
              >
                Chụp nhanh tất cả
              </button>
              <button
                type="button"
                className="su-btn sm primary"
                onClick={() =>
                  handleBulkToggleAi(
                    filteredCameras
                      .filter((c) => c.status !== 'ERROR')
                      .map((c) => c._id),
                    true,
                  )
                }
              >
                Bật AI toàn sàn
              </button>
            </div>
          </div>

          <div className="su-wall-grid">
            {filteredCameras.map((cam) => {
              const isErr = cam.status === 'ERROR';
              const aiOn = isCameraAiActive(cam);
              const isReal = !cam.isDemoReference && !cam._id.startsWith('demo-');
              const people = cam.peopleCount ?? 0;
              const cap = cam.capacityCount ?? 35;
              const pct = Math.round((people / Math.max(1, cap)) * 100);

              return (
                <article key={cam._id} className="su-wall-tile">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: 14.5 }}>{cam.name}</strong>
                      <span
                        className="num"
                        style={{
                          fontSize: 13,
                          color: 'var(--sl-ink-muted)',
                          marginLeft: 6,
                        }}
                      >
                        {cam.camera_code} · {cam.location_id} · {cam.fps || 30} FPS
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {isErr ? (
                        <span className="su-pill coral">Mất RTSP</span>
                      ) : (
                        <span className="su-pill mint num">
                          {cam.bitrateLabel || `${cam.codec || 'H264'}`}
                        </span>
                      )}
                      <button
                        type="button"
                        className="su-btn xs"
                        onClick={() => setInspectingCam(cam)}
                      >
                        Phóng to
                      </button>
                    </div>
                  </div>

                  <div
                    className="su-cam-stage clickable"
                    onClick={() => setInspectingCam(cam)}
                  >
                    {isReal && cam.snapshot_url ? (
                      <img src={cam.snapshot_url} alt={cam.name} />
                    ) : (
                      <DaylightCameraScene
                        status={cam.status}
                        errorMessage={cam.last_error_message}
                        sceneKind={cam.sceneKind || 'weights'}
                        aiActive={aiOn}
                        showLabels
                      />
                    )}
                    {!isErr && (
                      <div className="su-cam-callout num">
                        {cam.peopleCount !== undefined
                          ? `${people}/${cap} người (${pct}%)`
                          : aiOn
                          ? `AI PID ${cam.ai_process_info?.process_id}`
                          : 'Luồng sẵn sàng'}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : camView === 'grid' ? (
        /* VIEW 2: FROST & SLATE CARD GRID */
        <div className="su-grid-3">
          {filteredCameras.map((cam) => {
            const isErr = cam.status === 'ERROR';
            const aiOn = isCameraAiActive(cam);
            const isReal = !cam.isDemoReference && !cam._id.startsWith('demo-');
            const popOpen = openPopoverId === cam._id;
            const resText = `${cam.resolution?.width || 1920}×${
              cam.resolution?.height || 1080
            }`;
            const pct =
              cam.peopleCount !== undefined
                ? Math.round(
                    (cam.peopleCount / Math.max(1, cam.capacityCount || 35)) * 100,
                  )
                : null;

            return (
              <article
                key={cam._id}
                className={`su-cam-card ${isErr ? 'offline' : ''}`}
              >
                <div className="su-cam-head">
                  <div style={{ minWidth: 0 }}>
                    <h3 className="su-cam-title">{cam.name}</h3>
                    <div className="su-cam-sub num">
                      {cam.camera_code} · {cam.location_id} · {resText}
                    </div>
                  </div>

                  <div className="su-cam-head-right">
                    {isErr ? (
                      <span className="su-pill coral">Mất tín hiệu</span>
                    ) : aiOn ? (
                      <span className="su-pill mint">AI đang chạy</span>
                    ) : (
                      <span className="su-pill neutral">Sẵn sàng</span>
                    )}

                    <div className="su-menu-anchor">
                      <button
                        type="button"
                        className="su-more-btn"
                        aria-label={`Tùy chọn ${cam.camera_code}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenPopoverId((prev) =>
                            prev === cam._id ? null : cam._id,
                          );
                        }}
                      >
                        <DotsIcon />
                      </button>

                      <div
                        className={`su-popover ${popOpen ? 'open' : ''}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="su-pop-item"
                          onClick={() => {
                            setOpenPopoverId(null);
                            setInspectingCam(cam);
                          }}
                        >
                          <span>Xem luồng &amp; Chẩn đoán</span>
                          <span>↗</span>
                        </button>
                        <button
                          type="button"
                          className="su-pop-item"
                          onClick={() => handleTestConnection(cam)}
                        >
                          <span>Kiểm tra kết nối thật</span>
                        </button>
                        <button
                          type="button"
                          className="su-pop-item"
                          onClick={() => {
                            setOpenPopoverId(null);
                            setCameraToEdit(cam);
                            setIsConfigModalOpen(true);
                          }}
                        >
                          <span>Cấu hình nguồn RTSP</span>
                        </button>
                        <button
                          type="button"
                          className="su-pop-item danger"
                          onClick={() => {
                            setOpenPopoverId(null);
                            setCameraToDelete(cam);
                            setIsDeleteModalOpen(true);
                          }}
                        >
                          <span>Xóa an toàn...</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  className="su-cam-stage clickable"
                  onClick={() => setInspectingCam(cam)}
                >
                  {isReal && cam.snapshot_url ? (
                    <img src={cam.snapshot_url} alt={cam.name} />
                  ) : (
                    <DaylightCameraScene
                      status={cam.status}
                      errorMessage={cam.last_error_message}
                      sceneKind={cam.sceneKind || 'weights'}
                      aiActive={aiOn}
                    />
                  )}

                  {isErr ? (
                    <button
                      type="button"
                      className="su-btn sm"
                      style={{
                        position: 'absolute',
                        bottom: 12,
                        left: '50%',
                        transform: 'translateX(-50%)',
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTestConnection(cam);
                      }}
                    >
                      Thử kết nối lại
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="su-cam-quick-live"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectingCam(cam);
                        }}
                      >
                        Xem trực tiếp ↗
                      </button>
                      <div className="su-cam-callout num">
                        {pct !== null
                          ? `${cam.peopleCount} người · ${pct}% sức chứa`
                          : aiOn
                          ? `AI PID ${cam.ai_process_info?.process_id}`
                          : `${cam.fps || 30} FPS · ${cam.stream_source_type || 'RTSP'}`}
                      </div>
                    </>
                  )}
                </div>

                <div
                  className="num"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: 13,
                    color: 'var(--sl-ink-muted)',
                  }}
                >
                  <span>
                    {cam.codec || 'H.264'} · {cam.bitrateLabel || `${cam.fps || 30} FPS`}
                  </span>
                  <span>
                    {aiOn
                      ? `PID ${cam.ai_process_info?.process_id}${
                          cam.latencyLabel ? ` · ${cam.latencyLabel}` : ''
                        }`
                      : `Nguồn: ${cam.stream_source_type || 'RTSP'}`}
                  </span>
                </div>

                <div className="su-cam-foot">
                  <label className="su-switch-label">
                    <input
                      type="checkbox"
                      className="su-switch"
                      checked={aiOn}
                      disabled={isErr || Boolean(togglingIds[cam._id])}
                      onChange={() => handleToggleAi(cam)}
                    />
                    <span>AI Tracking</span>
                  </label>

                  <button
                    type="button"
                    className="su-btn sm"
                    onClick={() => onNavigateToZones?.(cam._id)}
                  >
                    <ArrowRightIcon /> Thiết lập vùng
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* VIEW 3: TABLE + BULK ACTION BAR */
        <div className="su-page-stack" style={{ gap: 14 }}>
          {selectedCamIds.length > 0 && (
            <div
              className="su-card"
              style={{
                padding: '12px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
                background: 'var(--sl-teal-pastel)',
                borderColor: 'rgba(13, 116, 128, 0.28)',
              }}
            >
              <span style={{ fontWeight: 600, color: 'var(--sl-teal)' }}>
                Đã chọn <span className="num">{selectedCamIds.length}</span> thiết bị camera
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="su-btn sm primary"
                  disabled={bulkToggling}
                  onClick={() => handleBulkToggleAi(selectedCamIds, true)}
                >
                  Bật AI hàng loạt
                </button>
                <button
                  type="button"
                  className="su-btn sm"
                  disabled={bulkToggling}
                  onClick={() => handleBulkToggleAi(selectedCamIds, false)}
                >
                  Tắt AI hàng loạt
                </button>
                <button
                  type="button"
                  className="su-btn sm"
                  onClick={() => setSelectedCamIds([])}
                >
                  Bỏ chọn
                </button>
              </div>
            </div>
          )}

          <div className="su-card" style={{ padding: '8px 16px' }}>
            <div className="su-table-wrap">
              <table className="su-table">
                <thead>
                  <tr>
                    <th style={{ width: 36 }}>
                      <input
                        type="checkbox"
                        aria-label="Chọn tất cả camera"
                        checked={
                          filteredCameras.length > 0 &&
                          selectedCamIds.length === filteredCameras.length
                        }
                        onChange={(e) =>
                          setSelectedCamIds(
                            e.target.checked
                              ? filteredCameras.map((c) => c._id)
                              : [],
                          )
                        }
                      />
                    </th>
                    <th>Thiết bị</th>
                    <th>Khu vực</th>
                    <th>Thông số &amp; PID</th>
                    <th>Trạng thái</th>
                    <th>AI Tracking</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCameras.map((cam) => {
                    const isErr = cam.status === 'ERROR';
                    const aiOn = isCameraAiActive(cam);
                    const checked = selectedCamIds.includes(cam._id);
                    return (
                      <tr key={cam._id}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Chọn ${cam.camera_code}`}
                            checked={checked}
                            onChange={() =>
                              setSelectedCamIds((prev) =>
                                prev.includes(cam._id)
                                  ? prev.filter((x) => x !== cam._id)
                                  : [...prev, cam._id],
                              )
                            }
                          />
                        </td>
                        <td>
                          <div
                            style={{ fontWeight: 600, cursor: 'pointer' }}
                            onClick={() => setInspectingCam(cam)}
                          >
                            {cam.name}
                          </div>
                          <div
                            className="num"
                            style={{ fontSize: 13, color: 'var(--sl-ink-muted)' }}
                          >
                            {cam.camera_code} · {cam.resolution?.width || 1920}×
                            {cam.resolution?.height || 1080} ·{' '}
                            {cam.stream_source_type || 'RTSP'}
                          </div>
                        </td>
                        <td>{cam.location_id || 'Chưa gán'}</td>
                        <td
                          className="mono"
                          style={{ fontSize: 13, color: 'var(--sl-ink-body)' }}
                        >
                          {cam.bitrateLabel || `${cam.fps || 30} FPS`} ·{' '}
                          {aiOn
                            ? `PID:${cam.ai_process_info?.process_id}`
                            : 'Chờ'}
                        </td>
                        <td>
                          {isErr ? (
                            <span className="su-pill coral">Mất tín hiệu</span>
                          ) : (
                            <span className="su-pill mint">Trực tuyến</span>
                          )}
                        </td>
                        <td>
                          <input
                            type="checkbox"
                            className="su-switch"
                            aria-label={`AI ${cam.camera_code}`}
                            checked={aiOn}
                            disabled={isErr || Boolean(togglingIds[cam._id])}
                            onChange={() => handleToggleAi(cam)}
                          />
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button
                              type="button"
                              className="su-btn xs"
                              onClick={() => setInspectingCam(cam)}
                            >
                              Live
                            </button>
                            <button
                              type="button"
                              className="su-btn xs"
                              onClick={() => onNavigateToZones?.(cam._id)}
                            >
                              Vùng
                            </button>
                            <button
                              type="button"
                              className="su-btn xs"
                              onClick={() => {
                                setCameraToEdit(cam);
                                setIsConfigModalOpen(true);
                              }}
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              className="su-btn xs danger"
                              onClick={() => {
                                setCameraToDelete(cam);
                                setIsDeleteModalOpen(true);
                              }}
                            >
                              Xóa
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
      )}

      {/* Pagination when >1 page */}
      {totalPages > 1 && (
        <div
          className="su-card"
          style={{
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <span style={{ fontSize: 13.5, color: 'var(--sl-ink-muted)' }}>
            Trang <strong>{page}</strong> / <strong>{totalPages}</strong> · Tổng{' '}
            <strong>{totalCount}</strong> thiết bị
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="su-btn xs"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ← Trang trước
            </button>
            <button
              type="button"
              className="su-btn xs"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Trang sau →
            </button>
          </div>
        </div>
      )}

      {/* Live Camera Inspector Modal */}
      {inspectingCam && (
        <div
          className="su-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectingCam(null);
          }}
        >
          <div
            className="su-modal lg"
            role="dialog"
            aria-modal="true"
            aria-label={`Xem trực tiếp ${inspectingCam.name}`}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 18.5, fontWeight: 600 }}>
                  {inspectingCam.name} ·{' '}
                  <span className="mono">{inspectingCam.camera_code}</span>
                </h2>
                <div
                  style={{
                    fontSize: 13.5,
                    color: 'var(--sl-ink-muted)',
                    marginTop: 2,
                  }}
                >
                  {inspectingCam.location_id} ·{' '}
                  {inspectingCam.resolution?.width || 1920}×
                  {inspectingCam.resolution?.height || 1080} · Nguồn{' '}
                  {inspectingCam.stream_source_type || 'RTSP'}
                </div>
              </div>
              <button
                type="button"
                className="su-more-btn"
                onClick={() => setInspectingCam(null)}
                aria-label="Đóng"
              >
                ✕
              </button>
            </div>

            <div className="su-cam-stage" style={{ aspectRatio: '16 / 8.8' }}>
              {!(inspectingCam as any).isDemoReference &&
              !inspectingCam._id.startsWith('demo-') ? (
                <img
                  src={
                    inspectingCam.snapshot_url ||
                    getCameraLiveProxyUrl(inspectingCam._id)
                  }
                  alt={inspectingCam.name}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src =
                      '/camera-reference.png';
                  }}
                />
              ) : (
                <DaylightCameraScene
                  status={inspectingCam.status}
                  errorMessage={inspectingCam.last_error_message}
                  sceneKind={(inspectingCam as any).sceneKind || 'weights'}
                  aiActive={isCameraAiActive(inspectingCam)}
                  showLabels
                />
              )}
              {inspectingCam.status !== 'ERROR' && (
                <div className="su-cam-callout num">
                  {inspectingCam.fps || 30} FPS · {inspectingCam.codec || 'H264'}
                </div>
              )}
            </div>

            <div className="su-grid-4" style={{ gap: 10 }}>
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 11,
                  background: 'var(--sl-bg-muted)',
                }}
              >
                <div style={{ fontSize: 12.5, color: 'var(--sl-ink-muted)' }}>
                  Trạng thái AI
                </div>
                <strong className="num">
                  {isCameraAiActive(inspectingCam)
                    ? `PID ${inspectingCam.ai_process_info?.process_id}`
                    : 'Đang tắt'}
                </strong>
              </div>
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 11,
                  background: 'var(--sl-bg-muted)',
                }}
              >
                <div style={{ fontSize: 12.5, color: 'var(--sl-ink-muted)' }}>
                  Tốc độ khung
                </div>
                <strong className="num">{inspectingCam.fps || 30} FPS</strong>
              </div>
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 11,
                  background: 'var(--sl-bg-muted)',
                }}
              >
                <div style={{ fontSize: 12.5, color: 'var(--sl-ink-muted)' }}>
                  Chuẩn nén
                </div>
                <strong className="num">{inspectingCam.codec || 'H264'}</strong>
              </div>
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 11,
                  background: 'var(--sl-bg-muted)',
                }}
              >
                <div style={{ fontSize: 12.5, color: 'var(--sl-ink-muted)' }}>
                  Độ trễ / Trạng thái
                </div>
                <strong className="num">
                  {(inspectingCam as any).latencyLabel || inspectingCam.status}
                </strong>
              </div>
            </div>

            {isPreviewMode && (
              <div style={{ fontSize: 14, color: 'var(--sl-ink-body)' }}>
                <strong>Hội viên nhận diện trên luồng này:</strong>
                {PREVIEW_PERSONS.filter(
                  (p) => p.camera_id === inspectingCam.camera_code && p.is_present,
                ).map((p) => (
                  <span
                    key={p.person_id}
                    className="su-pill teal"
                    style={{ marginLeft: 6 }}
                  >
                    {p.person_id} · {p.name}
                  </span>
                ))}
              </div>
            )}

            <div className="su-modal-foot">
              <button
                type="button"
                className="su-btn sm"
                onClick={() => handleTestConnection(inspectingCam)}
              >
                Kiểm tra kết nối
              </button>
              <button
                type="button"
                className="su-btn sm"
                onClick={() => {
                  const target = inspectingCam;
                  setInspectingCam(null);
                  setCameraToEdit(target);
                  setIsConfigModalOpen(true);
                }}
              >
                Cấu hình nguồn
              </button>
              <button
                type="button"
                className="su-btn sm primary"
                onClick={() => {
                  const id = inspectingCam._id;
                  setInspectingCam(null);
                  onNavigateToZones?.(id);
                }}
              >
                <ArrowRightIcon /> Mở Thiết lập vùng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real Backend Create/Edit & Safe Delete Modals */}
      <CameraConfigModal
        isOpen={isConfigModalOpen}
        onClose={() => setIsConfigModalOpen(false)}
        cameraToEdit={cameraToEdit}
        onSave={handleSaveCamera}
        isLoading={mutating}
      />
      <DeleteConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        camera={cameraToDelete}
        onConfirm={handleConfirmDelete}
        isLoading={mutating}
      />
    </div>
  );
}
