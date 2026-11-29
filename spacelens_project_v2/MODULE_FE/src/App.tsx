import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import NotFoundPage from './components/layout/NotFoundPage';
import DashboardStudio from './components/dashboard/DashboardStudio';
import CameraManagementStudio from './components/camera/CameraManagementStudio';
import ZoneMonitoringStudio from './components/zone/ZoneMonitoringStudio';
import SpatialAnalyticsStudio from './components/analytics/SpatialAnalyticsStudio';
import JourneyStudio from './components/analytics/JourneyStudio';
import DwellStudio from './components/analytics/DwellStudio';
import ReportsStudio from './components/analytics/ReportsStudio';
import MembersStudio from './components/admin/MembersStudio';
import UsersPermissionsStudio from './components/admin/UsersPermissionsStudio';
import ConnectionLogsStudio from './components/admin/ConnectionLogsStudio';
import SettingsStudio from './components/admin/SettingsStudio';
import {
  TabType,
  FacilitySettings,
  DEFAULT_FACILITY_SETTINGS,
} from './types/ui.types';
import { getPageTitle, pathnameToTab, tabToPath } from './utils/routes';

const SETTINGS_STORAGE_KEY = 'spacelens_facility_settings_v2';

function loadInitialSettings(): FacilitySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_FACILITY_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // Fallback to defaults
  }
  return DEFAULT_FACILITY_SETTINGS;
}

function ZoneRouteWrapper({
  onBackToDevices,
  onNotify,
  eyebrowText,
}: {
  onBackToDevices: () => void;
  onNotify: (message: string) => void;
  eyebrowText: string;
}): React.JSX.Element {
  const { cameraId } = useParams<{ cameraId?: string }>();
  const [searchParams] = useSearchParams();
  const resolvedCameraId = cameraId || searchParams.get('camera') || '';

  return (
    <ZoneMonitoringStudio
      initialCameraId={resolvedCameraId}
      onBackToDevices={onBackToDevices}
      onNotify={onNotify}
      eyebrowText={eyebrowText}
    />
  );
}

function HeatmapRouteWrapper({
  onNavigateToZones,
  onNotify,
  eyebrowText,
}: {
  onNavigateToZones: (cameraId: string) => void;
  onNotify: (message: string) => void;
  eyebrowText: string;
}): React.JSX.Element {
  const [searchParams] = useSearchParams();
  const initialCameraId = searchParams.get('camera') || '';

  return (
    <SpatialAnalyticsStudio
      initialCameraId={initialCameraId}
      onNavigateToZones={onNavigateToZones}
      onNotify={onNotify}
      eyebrowText={eyebrowText}
    />
  );
}

export default function App(): React.JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();

  const [facilitySettings, setFacilitySettings] =
    useState<FacilitySettings>(loadInitialSettings);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.title = getPageTitle(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const notify = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  }, []);

  const handleSaveSettings = useCallback((next: FacilitySettings) => {
    setFacilitySettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleToggleDarkMode = useCallback(() => {
    handleSaveSettings({
      ...facilitySettings,
      darkMode: !facilitySettings.darkMode,
    });
  }, [facilitySettings, handleSaveSettings]);

  const handleNavigate = useCallback(
    (tab: TabType) => {
      const targetPath = tabToPath(tab);
      if (location.pathname !== targetPath) {
        navigate(targetPath);
      }
    },
    [location.pathname, navigate],
  );

  const handleNavigateToZones = useCallback(
    (cameraId: string) => {
      navigate(tabToPath('zones', cameraId));
    },
    [navigate],
  );

  const currentTab = pathnameToTab(location.pathname);
  const eyebrowText = `${facilitySettings.facilityName.toUpperCase()} / CHI NHÁNH ${facilitySettings.branchCode.replace(
    'CN-',
    '',
  )}`;

  return (
    <AppLayout
      activeTab={currentTab}
      onTabChange={handleNavigate}
      facilitySettings={facilitySettings}
      onSaveSettings={handleSaveSettings}
      onToggleDarkMode={handleToggleDarkMode}
      onNotify={notify}
      toastMessage={toastMessage}
    >
      <Routes>
        <Route
          path="/"
          element={
            <DashboardStudio
              onNavigate={handleNavigate}
              onNotify={notify}
              eyebrowText={eyebrowText}
            />
          }
        />
        <Route
          path="/dashboard"
          element={
            <DashboardStudio
              onNavigate={handleNavigate}
              onNotify={notify}
              eyebrowText={eyebrowText}
            />
          }
        />

        <Route
          path="/cameras"
          element={
            <CameraManagementStudio
              onNavigateToZones={handleNavigateToZones}
              onNotify={notify}
              eyebrowText={eyebrowText}
            />
          }
        />
        <Route path="/devices" element={<Navigate to="/cameras" replace />} />

        <Route
          path="/zones"
          element={
            <ZoneRouteWrapper
              onBackToDevices={() => handleNavigate('cameras')}
              onNotify={notify}
              eyebrowText={eyebrowText}
            />
          }
        />
        <Route
          path="/zones/:cameraId"
          element={
            <ZoneRouteWrapper
              onBackToDevices={() => handleNavigate('cameras')}
              onNotify={notify}
              eyebrowText={eyebrowText}
            />
          }
        />

        <Route
          path="/heatmap"
          element={
            <HeatmapRouteWrapper
              onNavigateToZones={handleNavigateToZones}
              onNotify={notify}
              eyebrowText={eyebrowText}
            />
          }
        />
        <Route path="/analytics" element={<Navigate to="/heatmap" replace />} />

        <Route
          path="/journey"
          element={<JourneyStudio onNotify={notify} eyebrowText={eyebrowText} />}
        />
        <Route
          path="/dwell"
          element={<DwellStudio onNotify={notify} eyebrowText={eyebrowText} />}
        />
        <Route
          path="/reports"
          element={<ReportsStudio onNotify={notify} eyebrowText={eyebrowText} />}
        />
        <Route
          path="/members"
          element={<MembersStudio onNotify={notify} eyebrowText={eyebrowText} />}
        />
        <Route
          path="/users"
          element={<UsersPermissionsStudio onNotify={notify} eyebrowText={eyebrowText} />}
        />
        <Route
          path="/logs"
          element={<ConnectionLogsStudio onNotify={notify} eyebrowText={eyebrowText} />}
        />
        <Route path="/audits" element={<Navigate to="/logs" replace />} />

        <Route
          path="/settings"
          element={
            <SettingsStudio
              settings={facilitySettings}
              onSaveSettings={handleSaveSettings}
              onNotify={notify}
              eyebrowText={eyebrowText}
            />
          }
        />

        <Route path="*" element={<NotFoundPage eyebrowText={eyebrowText} />} />
      </Routes>
    </AppLayout>
  );
}
