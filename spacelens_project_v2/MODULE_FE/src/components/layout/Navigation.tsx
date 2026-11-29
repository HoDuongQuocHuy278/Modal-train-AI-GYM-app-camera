import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TabType, FacilitySettings, DEFAULT_FACILITY_SETTINGS } from '@/types/ui.types';
import { normalizeTabId, tabToPath } from '@/utils/routes';

export interface NavItem {
  id: TabType;
  label: string;
  section: 'VẬN HÀNH' | 'PHÂN TÍCH' | 'QUẢN TRỊ';
  svgPath: React.ReactNode;
}

export const SPACELENS_NAV_ITEMS: NavItem[] = [
  // VẬN HÀNH
  {
    id: 'dashboard',
    label: 'Tổng quan',
    section: 'VẬN HÀNH',
    svgPath: (
      <>
        <path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-8.5Z" />
        <circle cx="12" cy="14" r="2" />
      </>
    ),
  },
  {
    id: 'cameras',
    label: 'Camera & thiết bị',
    section: 'VẬN HÀNH',
    svgPath: (
      <>
        <rect x="3" y="6.5" width="13" height="11" rx="2.5" />
        <path d="m16 10.5 4.5-2.5v8L16 13.5" />
      </>
    ),
  },
  {
    id: 'zones',
    label: 'Thiết lập vùng',
    section: 'VẬN HÀNH',
    svgPath: <path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5" />,
  },
  // PHÂN TÍCH
  {
    id: 'heatmap',
    label: 'Bản đồ mật độ',
    section: 'PHÂN TÍCH',
    svgPath: <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15" />,
  },
  {
    id: 'journey',
    label: 'Hành trình',
    section: 'PHÂN TÍCH',
    svgPath: <path d="M4 6h10a5 5 0 0 1 0 10H7m3-3-3 3 3 3" />,
  },
  {
    id: 'dwell',
    label: 'Thời gian lưu lại',
    section: 'PHÂN TÍCH',
    svgPath: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 6v6l4 2" />
      </>
    ),
  },
  {
    id: 'reports',
    label: 'Báo cáo',
    section: 'PHÂN TÍCH',
    svgPath: <path d="M5 3h10l4 4v14H5zM9 11h6M9 15h6" />,
  },
  // QUẢN TRỊ
  {
    id: 'members',
    label: 'Hội viên',
    section: 'QUẢN TRỊ',
    svgPath: (
      <>
        <path d="M4 9.5V19a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19V9.5" />
        <path d="M3 6.5h18l-1.5 3.5H4.5L3 6.5Z" />
        <path d="M10 14.5h4" />
      </>
    ),
  },
  {
    id: 'users',
    label: 'Phân quyền',
    section: 'QUẢN TRỊ',
    svgPath: (
      <>
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" />
        <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" />
      </>
    ),
  },
  {
    id: 'logs',
    label: 'Nhật ký kết nối',
    section: 'QUẢN TRỊ',
    svgPath: (
      <>
        <path d="M20 11.5a7.5 7.5 0 0 1-11.3 6.5L4 19l1.2-4.2A7.5 7.5 0 1 1 20 11.5Z" />
        <path d="M9.5 11.5h5" />
      </>
    ),
  },
  {
    id: 'settings',
    label: 'Cài đặt',
    section: 'QUẢN TRỊ',
    svgPath: (
      <>
        <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
        <path d="M7.5 9.5h4M7.5 14.5h9" />
      </>
    ),
  },
];

export function normalizeTab(tab: TabType): TabType {
  return normalizeTabId(tab);
}

interface NavigationProps {
  activeTab?: TabType | null;
  onTabChange?: (tab: TabType) => void;
  facilitySettings?: FacilitySettings;
  onlineCamerasCount?: number;
  totalCamerasCount?: number;
  backendOffline?: boolean;
  backendStatus?: 'checking' | 'connected' | 'offline';
  loading?: boolean;
  drawerOpen?: boolean;
  onCloseDrawer?: () => void;
  onOpenCommandPalette?: () => void;
}

export default function Navigation({
  activeTab = 'dashboard',
  facilitySettings = DEFAULT_FACILITY_SETTINGS,
  onlineCamerasCount = 0,
  totalCamerasCount = 0,
  backendOffline = false,
  backendStatus,
  loading = false,
  drawerOpen = false,
  onCloseDrawer,
  onOpenCommandPalette,
}: NavigationProps): React.JSX.Element {
  const normalizedActive = activeTab ? normalizeTabId(activeTab) : null;
  const [sideQuery, setSideQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<{ ops: boolean; analytics: boolean }>({
    ops: true,
    analytics: true,
  });

  useEffect(() => {
    if (normalizedActive === 'cameras' || normalizedActive === 'zones') {
      setOpenGroups((prev) => ({ ...prev, ops: true }));
    }
    if (
      normalizedActive === 'heatmap' ||
      normalizedActive === 'journey' ||
      normalizedActive === 'dwell' ||
      normalizedActive === 'reports'
    ) {
      setOpenGroups((prev) => ({ ...prev, analytics: true }));
    }
  }, [normalizedActive]);

  const isOffline = backendStatus === 'offline' || backendOffline;
  const isChecking = backendStatus === 'checking' && totalCamerasCount === 0;

  const badgeCameraCount = isOffline && totalCamerasCount === 0 ? 6 : totalCamerasCount;
  const statusText = isOffline
    ? '5/6 camera · Xem trước'
    : totalCamerasCount > 0
    ? `${onlineCamerasCount}/${totalCamerasCount} camera trực tuyến`
    : isChecking || loading
    ? 'Đang kiểm tra máy chủ...'
    : '0 camera đã đăng ký';

  const q = sideQuery.trim().toLowerCase();
  const matches = (label: string) => !q || label.toLowerCase().includes(q);

  const opsChildren: Array<{
    id: TabType;
    label: string;
    badge?: string;
    badgeCls?: string;
  }> = [
    {
      id: 'cameras',
      label: 'Camera & thiết bị',
      badge: badgeCameraCount > 0 ? String(badgeCameraCount) : undefined,
      badgeCls: 'su-badge-count num',
    },
    { id: 'zones', label: 'Thiết lập vùng' },
  ];

  const analyticsChildren: Array<{
    id: TabType;
    label: string;
    badge?: string;
    badgeCls?: string;
  }> = [
    { id: 'heatmap', label: 'Bản đồ mật độ' },
    { id: 'journey', label: 'Hành trình', badge: 'MỚI', badgeCls: 'su-badge-new' },
    { id: 'dwell', label: 'Thời gian lưu lại' },
    { id: 'reports', label: 'Báo cáo' },
  ];

  const flatBottom = SPACELENS_NAV_ITEMS.filter((i) => i.section === 'QUẢN TRỊ');
  const visibleOps = opsChildren.filter(
    (c) => matches(c.label) || matches('Giám sát camera'),
  );
  const visibleAna = analyticsChildren.filter(
    (c) => matches(c.label) || matches('Phân tích'),
  );

  const opsActive = opsChildren.some((c) => c.id === normalizedActive);
  const anaActive = analyticsChildren.some((c) => c.id === normalizedActive);
  const opsOpen = q ? true : openGroups.ops;
  const anaOpen = q ? true : openGroups.analytics;

  return (
    <aside
      className={`su-sidebar ${drawerOpen ? 'drawer-open' : ''}`}
      aria-label="Điều hướng chính"
    >
      <div className="su-brand-row">
        <Link
          to="/dashboard"
          className="su-brand"
          title="SpaceLens · Tổng quan vận hành"
          onClick={onCloseDrawer}
        >
          <span className="su-logo-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <rect x="5" y="4" width="5.5" height="16" rx="2.75" fill="#FFFFFF" />
              <rect
                x="13.5"
                y="4"
                width="5.5"
                height="16"
                rx="2.75"
                fill="#FFFFFF"
                fillOpacity="0.82"
              />
            </svg>
          </span>
          <span className="su-brand-name">SpaceLens</span>
        </Link>

        <Link
          to="/settings"
          className="su-icon-box"
          aria-label="Tài khoản và cài đặt"
          title="Cài đặt hệ thống"
          onClick={onCloseDrawer}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          >
            <circle cx="12" cy="8.5" r="3.5" />
            <path d="M5.5 19.5c1.5-3 4-4.5 6.5-4.5s5 1.5 6.5 4.5" />
          </svg>
        </Link>
      </div>

      <div className="su-side-search">
        <span className="su-search-ico" aria-hidden="true">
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
        </span>
        <input
          type="text"
          aria-label="Tìm nhanh màn hình"
          placeholder="Tìm nhanh màn hình..."
          value={sideQuery}
          onChange={(e) => setSideQuery(e.target.value)}
        />
        <button
          type="button"
          className="su-cmd-badge"
          onClick={onOpenCommandPalette}
          title="Tìm nhanh toàn cục (Ctrl+K)"
        >
          ⌘K
        </button>
      </div>

      <div className="su-nav-section-label">Chung</div>

      <nav className="su-nav-list">
        {matches('Tổng quan') && (
          <Link
            to="/dashboard"
            onClick={onCloseDrawer}
            aria-current={normalizedActive === 'dashboard' ? 'page' : undefined}
            data-tab="dashboard"
            className={`su-nav-item ${
              normalizedActive === 'dashboard' ? 'active' : ''
            }`}
          >
            <span className="su-nav-left">
              <span className="su-nav-ico">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {SPACELENS_NAV_ITEMS[0].svgPath}
                </svg>
              </span>
              <span>Tổng quan</span>
            </span>
          </Link>
        )}

        {visibleOps.length > 0 && (
          <div>
            <button
              type="button"
              className={`su-nav-group-btn ${opsActive ? 'active' : ''}`}
              onClick={() =>
                setOpenGroups((prev) => ({ ...prev, ops: !prev.ops }))
              }
              aria-expanded={opsOpen}
            >
              <span className="su-nav-left">
                <span className="su-nav-ico">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="3" y="6.5" width="13" height="11" rx="2.5" />
                    <path d="m16 10.5 4.5-2.5v8L16 13.5" />
                  </svg>
                </span>
                <span>Giám sát camera</span>
              </span>
              <svg
                className={`su-chev ${opsOpen ? 'open' : ''}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {opsOpen && (
              <div className="su-subnav">
                {visibleOps.map((child) => {
                  const selected = normalizedActive === child.id;
                  return (
                    <Link
                      key={child.id}
                      to={tabToPath(child.id)}
                      onClick={onCloseDrawer}
                      aria-current={selected ? 'page' : undefined}
                      data-tab={child.id}
                      className={`su-subnav-item ${selected ? 'active' : ''}`}
                    >
                      <span className="su-sub-left">
                        <span className="su-ring-dot" />
                        <span>{child.label}</span>
                      </span>
                      {child.badge && (
                        <span className={child.badgeCls}>{child.badge}</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {visibleAna.length > 0 && (
          <div>
            <button
              type="button"
              className={`su-nav-group-btn ${anaActive ? 'active' : ''}`}
              onClick={() =>
                setOpenGroups((prev) => ({ ...prev, analytics: !prev.analytics }))
              }
              aria-expanded={anaOpen}
            >
              <span className="su-nav-left">
                <span className="su-nav-ico">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 12A9 9 0 1 1 12 3v9h9Z" />
                    <path d="M15 3.5A9 9 0 0 1 20.5 9H15V3.5Z" />
                  </svg>
                </span>
                <span>Phân tích</span>
              </span>
              <svg
                className={`su-chev ${anaOpen ? 'open' : ''}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {anaOpen && (
              <div className="su-subnav">
                {visibleAna.map((child) => {
                  const selected = normalizedActive === child.id;
                  return (
                    <Link
                      key={child.id}
                      to={tabToPath(child.id)}
                      onClick={onCloseDrawer}
                      aria-current={selected ? 'page' : undefined}
                      data-tab={child.id}
                      className={`su-subnav-item ${selected ? 'active' : ''}`}
                    >
                      <span className="su-sub-left">
                        <span className="su-ring-dot" />
                        <span>{child.label}</span>
                      </span>
                      {child.badge && (
                        <span className={child.badgeCls}>{child.badge}</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {flatBottom
          .filter((item) => matches(item.label))
          .map((item) => {
            const selected = normalizedActive === item.id;
            return (
              <Link
                key={item.id}
                to={tabToPath(item.id)}
                onClick={onCloseDrawer}
                aria-current={selected ? 'page' : undefined}
                data-tab={item.id}
                className={`su-nav-item ${selected ? 'active' : ''}`}
              >
                <span className="su-nav-left">
                  <span className="su-nav-ico">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {item.svgPath}
                    </svg>
                  </span>
                  <span>{item.label}</span>
                </span>
              </Link>
            );
          })}
      </nav>

      <div className="su-side-foot">
        <div>
          <div className="su-side-foot-title">{facilitySettings.facilityName}</div>
          <div className="su-side-foot-sub num">{statusText}</div>
        </div>
        <span
          className={`su-live-dot ${isOffline ? 'warn' : ''}`}
          aria-hidden="true"
        />
      </div>
    </aside>
  );
}
