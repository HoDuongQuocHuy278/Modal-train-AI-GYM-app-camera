import React, { useEffect, useState, useMemo } from 'react';
import Header from './Header';
import Navigation, { SPACELENS_NAV_ITEMS } from './Navigation';
import CameraConfigModal from '@/components/camera/CameraConfigModal';
import { TabType, FacilitySettings, DEFAULT_FACILITY_SETTINGS } from '@/types/ui.types';
import { CreateCameraPayload } from '@/types/camera.types';
import { useAppDispatch, useAppSelector } from '@/store';
import { createCamera } from '@/store/thunks/camera.thunk';
import { isCameraOnline } from '@/utils/cameraStatus';
import { axiosInstance } from '@/services';
import { PREVIEW_CAMERAS, PREVIEW_PERSONS } from '@/data/previewData';

interface AppLayoutProps {
  activeTab: TabType | null;
  onTabChange?: (tab: TabType) => void;
  facilitySettings?: FacilitySettings;
  onSaveSettings?: (next: FacilitySettings) => void;
  onToggleDarkMode?: () => void;
  onNotify?: (message: string) => void;
  toastMessage?: string | null;
  children: React.ReactNode;
}

export default function AppLayout({
  activeTab,
  onTabChange,
  facilitySettings = DEFAULT_FACILITY_SETTINGS,
  onSaveSettings,
  onToggleDarkMode,
  onNotify,
  toastMessage,
  children,
}: AppLayoutProps): React.JSX.Element {
  const dispatch = useAppDispatch();
  const { items: cameras = [], meta, loading, error, mutating } = useAppSelector(
    (state) => state.camera,
  );

  const [backendStatus, setBackendStatus] = useState<
    'checking' | 'connected' | 'offline'
  >('checking');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [connectCameraOpen, setConnectCameraOpen] = useState(false);

  const onlineCamerasCount = cameras.filter((c) => isCameraOnline(c)).length;
  const totalCamerasCount = meta?.totalItems ?? cameras.length;

  useEffect(() => {
    if (error) {
      setBackendStatus('offline');
    } else if (meta !== null || cameras.length > 0) {
      setBackendStatus('connected');
    }
  }, [error, meta, cameras.length]);

  useEffect(() => {
    let cancelled = false;
    axiosInstance
      .get('/healthy', { timeout: 3500 })
      .then(() => {
        if (!cancelled) {
          setBackendStatus('connected');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBackendStatus('offline');
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (facilitySettings.darkMode) {
      document.body.classList.add('dark');
    } else {
      document.body.classList.remove('dark');
    }
  }, [facilitySettings.darkMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdQuery('');
        setCmdOpen(true);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const backendOffline = backendStatus === 'offline';

  const commandItems = useMemo(() => {
    const camSource = cameras.length > 0 ? cameras : PREVIEW_CAMERAS;
    const screenItems = SPACELENS_NAV_ITEMS.map((item) => ({
      id: `scr-${item.id}`,
      kind: 'Màn hình',
      label: item.label,
      onSelect: () => {
        setCmdOpen(false);
        onTabChange?.(item.id);
      },
    }));
    const camItems = camSource.map((c) => ({
      id: `cam-${c._id}`,
      kind: c.camera_code || 'CAM',
      label: `${c.name} (${c.location_id || 'Chưa gán'})`,
      onSelect: () => {
        setCmdOpen(false);
        onTabChange?.('cameras');
      },
    }));
    const personItems = PREVIEW_PERSONS.map((p) => ({
      id: `per-${p.person_id}`,
      kind: p.person_id,
      label: `${p.name} · ${p.current_zone}`,
      onSelect: () => {
        setCmdOpen(false);
        onTabChange?.('members');
      },
    }));

    const q = cmdQuery.trim().toLowerCase();
    return [...screenItems, ...camItems, ...personItems].filter(
      (x) =>
        !q ||
        x.label.toLowerCase().includes(q) ||
        x.kind.toLowerCase().includes(q),
    );
  }, [cameras, cmdQuery, onTabChange]);

  const handleGlobalSaveCamera = async (
    payload: CreateCameraPayload,
  ): Promise<boolean> => {
    try {
      const created = await dispatch(createCamera(payload)).unwrap();
      setConnectCameraOpen(false);
      onNotify?.(`Đã đăng ký camera mới: ${created.name} (${created.camera_code})`);
      return true;
    } catch (err: any) {
      const msg =
        typeof err === 'string'
          ? err
          : 'Không thể lưu cấu hình camera khi máy chủ Backend ngoại tuyến.';
      onNotify?.(msg);
      throw new Error(msg);
    }
  };

  return (
    <div className="su-shell">
      <div
        className={`su-drawer-scrim ${drawerOpen ? 'open' : ''}`}
        onClick={() => setDrawerOpen(false)}
      />

      <Navigation
        activeTab={activeTab}
        onTabChange={onTabChange}
        facilitySettings={facilitySettings}
        onlineCamerasCount={onlineCamerasCount}
        totalCamerasCount={totalCamerasCount}
        backendOffline={backendOffline}
        backendStatus={backendStatus}
        loading={loading}
        drawerOpen={drawerOpen}
        onCloseDrawer={() => setDrawerOpen(false)}
        onOpenCommandPalette={() => {
          setCmdQuery('');
          setCmdOpen(true);
        }}
      />

      <div className="su-main-wrap">
        <Header
          activeTab={activeTab}
          onTabChange={onTabChange}
          facilitySettings={facilitySettings}
          onSaveSettings={onSaveSettings}
          onToggleDarkMode={onToggleDarkMode}
          onOpenMobileDrawer={() => setDrawerOpen(true)}
          onOpenConnectCamera={() => setConnectCameraOpen(true)}
          onNotify={onNotify}
          onlineCamerasCount={onlineCamerasCount}
          totalCamerasCount={totalCamerasCount}
          backendOffline={backendOffline}
          backendStatus={backendStatus}
        />

        <main className="su-content content">
          {children}
        </main>
      </div>

      {/* Global Command Palette (⌘K / Ctrl+K) */}
      {cmdOpen && (
        <div
          className="su-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCmdOpen(false);
          }}
        >
          <div
            className="su-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Tìm kiếm nhanh toàn hệ thống"
          >
            <div className="su-input-wrap" style={{ maxWidth: 'none', width: '100%' }}>
              <svg
                width="16"
                height="16"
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
                autoFocus
                className="su-input"
                placeholder="Nhập tên màn hình, mã camera (CAM-01) hoặc hội viên (#104)..."
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
              />
            </div>

            <div
              className="su-list-stack"
              style={{ maxHeight: 310, overflowY: 'auto' }}
            >
              {commandItems.slice(0, 9).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="su-pop-item"
                  style={{ background: 'var(--sl-bg-muted)', padding: '10px 12px' }}
                  onClick={item.onSelect}
                >
                  <strong>{item.label}</strong>
                  <span className="su-pill teal">{item.kind}</span>
                </button>
              ))}
              {commandItems.length === 0 && (
                <div
                  style={{
                    padding: '18px 12px',
                    textAlign: 'center',
                    color: 'var(--sl-ink-muted)',
                    fontSize: 14,
                  }}
                >
                  Không tìm thấy kết quả phù hợp với &ldquo;{cmdQuery}&rdquo;.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Connect Camera Modal */}
      <CameraConfigModal
        isOpen={connectCameraOpen}
        onClose={() => setConnectCameraOpen(false)}
        cameraToEdit={null}
        onSave={handleGlobalSaveCamera}
        isLoading={mutating}
      />

      {/* Global Toast */}
      {toastMessage && (
        <div className="su-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
