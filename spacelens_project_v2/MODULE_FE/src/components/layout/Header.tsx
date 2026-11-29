import React, { useEffect, useState } from 'react';
import { FacilitySettings, DEFAULT_FACILITY_SETTINGS, TabType } from '@/types/ui.types';
import { normalizeTabId } from '@/utils/routes';
import { PREVIEW_ALERTS, PreviewAlertItem } from '@/data/previewData';

const HEADING_BY_TAB: Record<string, string> = {
  dashboard: 'Tổng quan vận hành',
  cameras: 'Camera & thiết bị',
  zones: 'Thiết lập vùng quan sát',
  heatmap: 'Bản đồ mật độ không gian',
  journey: 'Hành trình di chuyển',
  dwell: 'Thời gian lưu lại',
  reports: 'Báo cáo tổng hợp',
  members: 'Hội viên & Nhận diện AI',
  users: 'Phân quyền vận hành',
  logs: 'Nhật ký kết nối & Sức khỏe luồng',
  settings: 'Cài đặt hệ thống',
};

interface HeaderProps {
  activeTab?: TabType | null;
  onTabChange?: (tab: TabType) => void;
  facilitySettings?: FacilitySettings;
  onSaveSettings?: (next: FacilitySettings) => void;
  onToggleDarkMode?: () => void;
  onOpenMobileDrawer?: () => void;
  onOpenConnectCamera?: () => void;
  onNotify?: (message: string) => void;
  onlineCamerasCount?: number;
  totalCamerasCount?: number;
  backendOffline?: boolean;
  backendStatus?: 'checking' | 'connected' | 'offline';
}

export default function Header({
  activeTab = 'dashboard',
  onTabChange,
  facilitySettings = DEFAULT_FACILITY_SETTINGS,
  onSaveSettings,
  onToggleDarkMode,
  onOpenMobileDrawer,
  onOpenConnectCamera,
  onNotify,
  onlineCamerasCount = 0,
  totalCamerasCount = 0,
  backendOffline = false,
  backendStatus,
}: HeaderProps): React.JSX.Element {
  const [notifOpen, setNotifOpen] = useState(false);
  const [alerts, setAlerts] = useState<PreviewAlertItem[]>(PREVIEW_ALERTS);

  const normalized = activeTab ? normalizeTabId(activeTab) : null;
  const pageHeading = normalized
    ? HEADING_BY_TAB[normalized] || 'SpaceLens'
    : 'Không tìm thấy trang';

  useEffect(() => {
    if (!notifOpen) return;
    const close = () => setNotifOpen(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [notifOpen]);

  const isOffline = backendStatus === 'offline' || backendOffline;
  const unreadCount = alerts.filter((a) => !a.resolved).length;

  const branchValue = `${facilitySettings.branchCode} · ${facilitySettings.facilityName}`;

  const handleBranchChange = (val: string) => {
    const [codePart, namePart] = val.split('·').map((s) => s.trim());
    if (onSaveSettings && codePart && namePart) {
      onSaveSettings({
        ...facilitySettings,
        branchCode: codePart,
        facilityName: namePart,
      });
    }
    onNotify?.(`Đã chuyển ngữ cảnh sang ${val}`);
  };

  return (
    <header className="su-topbar">
      <div className="su-topbar-left">
        <button
          type="button"
          className="su-icon-box su-burger"
          onClick={onOpenMobileDrawer}
          aria-label="Mở menu điều hướng"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>

        <h1 className="su-page-heading">{pageHeading}</h1>
      </div>

      <div className="su-topbar-right">
        <span
          className={`su-pill su-hide-sm ${isOffline ? 'amber' : 'mint'}`}
          title={
            isOffline
              ? 'Backend cổng 3500 đang tắt — hiển thị chế độ xem trước tương tác'
              : 'Đã kết nối Backend API cổng 3500'
          }
        >
          ●{' '}
          {isOffline
            ? 'BE ngoại tuyến · Xem trước'
            : totalCamerasCount > 0
            ? `${onlineCamerasCount}/${totalCamerasCount} cam trực tuyến`
            : 'BE trực tuyến'}
        </span>

        <select
          className="su-select su-hide-sm"
          style={{ height: 35, fontSize: 13.5, fontWeight: 600 }}
          aria-label="Chọn chi nhánh"
          value={branchValue}
          onChange={(e) => handleBranchChange(e.target.value)}
        >
          <option value="CN-04 · Cơ sở Trung tâm">CN-04 · Cơ sở Trung tâm</option>
          <option value="CN-02 · Cơ sở Thảo Điền">CN-02 · Cơ sở Thảo Điền</option>
          {branchValue !== 'CN-04 · Cơ sở Trung tâm' &&
            branchValue !== 'CN-02 · Cơ sở Thảo Điền' && (
              <option value={branchValue}>{branchValue}</option>
            )}
        </select>

        {onToggleDarkMode && (
          <button
            type="button"
            className="su-icon-box su-hide-sm"
            onClick={onToggleDarkMode}
            title={
              facilitySettings.darkMode
                ? 'Chuyển sang giao diện sáng Frost & Slate'
                : 'Chuyển sang giao diện tối'
            }
            aria-label="Chuyển đổi giao diện sáng/tối"
          >
            <span style={{ fontSize: 15 }}>
              {facilitySettings.darkMode ? '☀' : '☾'}
            </span>
          </button>
        )}

        <div className="su-menu-anchor">
          <button
            type="button"
            className="su-icon-box"
            onClick={(e) => {
              e.stopPropagation();
              setNotifOpen((prev) => !prev);
            }}
            aria-label="Thông báo vận hành"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            {unreadCount > 0 && (
              <span className="su-notif-dot num">{unreadCount}</span>
            )}
          </button>

          <div
            className={`su-popover ${notifOpen ? 'open' : ''}`}
            style={{
              minWidth: 300,
              maxWidth: 'calc(100vw - 28px)',
              padding: 12,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
                padding: '0 4px',
              }}
            >
              <strong style={{ fontSize: 14.5 }}>
                Thông báo trực tiếp ({unreadCount})
              </strong>
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="su-btn xs"
                  onClick={() =>
                    setAlerts((prev) => prev.map((a) => ({ ...a, resolved: true })))
                  }
                >
                  Đọc hết
                </button>
              )}
            </div>
            <div className="su-list-stack">
              {alerts.slice(0, 3).map((a) => (
                <div
                  key={a.id}
                  style={{
                    padding: '9px 10px',
                    borderRadius: 10,
                    background: a.resolved
                      ? 'transparent'
                      : 'var(--sl-bg-muted)',
                    cursor: 'pointer',
                  }}
                  onClick={() => {
                    setNotifOpen(false);
                    onTabChange?.(a.target);
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                    {a.title}
                  </div>
                  <div
                    style={{
                      fontSize: 12.5,
                      color: 'var(--sl-ink-muted)',
                      marginTop: 2,
                    }}
                  >
                    {a.time} · Nhấn để mở
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          className="su-btn primary sm"
          onClick={onOpenConnectCamera}
        >
          + Kết nối camera
        </button>
      </div>
    </header>
  );
}
