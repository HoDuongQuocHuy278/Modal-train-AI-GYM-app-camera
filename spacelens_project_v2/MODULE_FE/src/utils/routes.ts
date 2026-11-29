import { TabType } from '@/types/ui.types';

export type CanonicalTab =
  | 'dashboard'
  | 'cameras'
  | 'zones'
  | 'heatmap'
  | 'journey'
  | 'dwell'
  | 'reports'
  | 'members'
  | 'users'
  | 'logs'
  | 'settings';

export function normalizeTabId(tab: TabType): CanonicalTab {
  if (tab === 'devices') return 'cameras';
  if (tab === 'analytics') return 'heatmap';
  if (tab === 'audits') return 'logs';
  return tab;
}

export const ROUTE_BY_TAB: Record<CanonicalTab, string> = {
  dashboard: '/dashboard',
  cameras: '/cameras',
  zones: '/zones',
  heatmap: '/heatmap',
  journey: '/journey',
  dwell: '/dwell',
  reports: '/reports',
  members: '/members',
  users: '/users',
  logs: '/logs',
  settings: '/settings',
};

export const TITLE_BY_TAB: Record<CanonicalTab, string> = {
  dashboard: 'SpaceLens · Tổng quan',
  cameras: 'SpaceLens · Camera & thiết bị',
  zones: 'SpaceLens · Thiết lập vùng',
  heatmap: 'SpaceLens · Bản đồ mật độ',
  journey: 'SpaceLens · Hành trình',
  dwell: 'SpaceLens · Thời gian lưu lại',
  reports: 'SpaceLens · Báo cáo',
  members: 'SpaceLens · Hội viên',
  users: 'SpaceLens · Phân quyền',
  logs: 'SpaceLens · Nhật ký kết nối',
  settings: 'SpaceLens · Cài đặt',
};

const PATH_TO_TAB: Record<string, CanonicalTab> = {
  '/': 'dashboard',
  '/dashboard': 'dashboard',
  '/cameras': 'cameras',
  '/devices': 'cameras',
  '/zones': 'zones',
  '/heatmap': 'heatmap',
  '/analytics': 'heatmap',
  '/journey': 'journey',
  '/dwell': 'dwell',
  '/reports': 'reports',
  '/members': 'members',
  '/users': 'users',
  '/logs': 'logs',
  '/audits': 'logs',
  '/settings': 'settings',
};

export function toCanonicalTab(tab: TabType): CanonicalTab {
  return normalizeTabId(tab);
}

export function tabToPath(tab: TabType, cameraId?: string): string {
  const canonical = toCanonicalTab(tab);
  if (canonical === 'zones' && cameraId && cameraId.trim()) {
    return `/zones/${encodeURIComponent(cameraId.trim())}`;
  }
  return ROUTE_BY_TAB[canonical] || '/dashboard';
}

export function pathnameToTab(pathname: string): CanonicalTab | null {
  const cleaned = (pathname || '/').replace(/\/+$/, '') || '/';
  const lower = cleaned.toLowerCase();

  if (lower in PATH_TO_TAB) {
    return PATH_TO_TAB[lower];
  }

  // Support /zones/:cameraId deep-links while keeping deeper invalid paths as 404
  if (/^\/zones\/[^/]+$/.test(cleaned)) {
    return 'zones';
  }

  return null;
}

export function getPageTitle(pathname: string): string {
  const tab = pathnameToTab(pathname);
  if (!tab) {
    return 'SpaceLens · Không tìm thấy trang';
  }
  return TITLE_BY_TAB[tab];
}
