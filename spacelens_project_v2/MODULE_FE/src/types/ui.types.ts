export type TabType =
  | 'dashboard'
  | 'cameras'
  | 'devices'
  | 'zones'
  | 'heatmap'
  | 'journey'
  | 'dwell'
  | 'reports'
  | 'analytics'
  | 'members'
  | 'users'
  | 'logs'
  | 'audits'
  | 'settings';

export type ViewMode = 'grid' | 'list';

export interface NotificationToast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface FacilitySettings {
  facilityName: string;
  branchCode: string;
  timezone: string;
  language: string;
  anonymizeAnalytics: boolean;
  capacityAlerts: boolean;
  connectionAlerts: boolean;
  emailDigest: boolean;
  analyticsRetention: string;
  logsRetention: string;
  darkMode: boolean;
}

export const DEFAULT_FACILITY_SETTINGS: FacilitySettings = {
  facilityName: 'Cơ sở Trung tâm',
  branchCode: 'CN-04',
  timezone: 'Việt Nam · UTC+07:00',
  language: 'Tiếng Việt',
  anonymizeAnalytics: true,
  capacityAlerts: true,
  connectionAlerts: true,
  emailDigest: false,
  analyticsRetention: '30 ngày',
  logsRetention: '7 ngày',
  darkMode: false,
};

export interface UiState {
  activeTab: TabType;
  viewMode: ViewMode;
  searchQuery: string;
  locationFilter: string;
  statusFilter: string;
  isConfigModalOpen: boolean;
  cameraToEdit: any | null;
  isDeleteModalOpen: boolean;
  cameraToDelete: any | null;
  notification: NotificationToast | null;
}
