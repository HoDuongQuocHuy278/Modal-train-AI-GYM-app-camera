import React, { useState } from 'react';
import AppLayout from './components/layout/AppLayout';
import CameraManagementStudio from './components/camera/CameraManagementStudio';
import ZoneMonitoringStudio from './components/zone/ZoneMonitoringStudio';
import SpatialAnalyticsStudio from './components/analytics/SpatialAnalyticsStudio';
import { Users, FileText, Settings } from 'lucide-react';
import { TabType } from './types/ui.types';

export default function App(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<TabType>('devices');
  const [focusedCameraId, setFocusedCameraId] = useState<string>('');

  const handleNavigateToZones = (cameraId: string) => {
    setFocusedCameraId(cameraId);
    setActiveTab('zones');
  };

  return (
    <AppLayout activeTab={activeTab} onTabChange={setActiveTab}>
      {/* 1. Camera Devices Management Tab */}
      {activeTab === 'devices' && (
        <CameraManagementStudio onNavigateToZones={handleNavigateToZones} />
      )}

      {/* 2. Zone & AI Rule Calibration Studio Tab */}
      {activeTab === 'zones' && (
        <ZoneMonitoringStudio
          initialCameraId={focusedCameraId}
          onBackToDevices={() => setActiveTab('devices')}
        />
      )}

      {/* 3. Spatial Analytics & Customer Journey Heatmap Tab */}
      {activeTab === 'analytics' && (
        <SpatialAnalyticsStudio
          initialCameraId={focusedCameraId}
          onNavigateToZones={handleNavigateToZones}
        />
      )}

      {/* 3. Users & Permissions Tab */}
      {activeTab === 'users' && (
        <div className="card-panel text-center py-16 px-6">
          <Users size={32} color="var(--color-tertiary)" className="mx-auto mb-4" />
          <h2 className="section-title">USERS & ACCESS PERMISSIONS</h2>
          <p className="section-desc">
            Manage system operator accounts, assign camera viewing permissions, and define role-based access control.
          </p>
        </div>
      )}

      {/* 4. Connection & Audit Logs Tab */}
      {activeTab === 'audits' && (
        <div className="card-panel text-center py-16 px-6">
          <FileText size={32} color="var(--color-tertiary)" className="mx-auto mb-4" />
          <h2 className="section-title">CONNECTION & AUDIT LOGS</h2>
          <p className="section-desc">
            Inspect camera connection logs, reconnection attempts, network stream drops, and user activity history.
          </p>
        </div>
      )}

      {/* 5. System Settings Tab */}
      {activeTab === 'settings' && (
        <div className="card-panel text-center py-16 px-6">
          <Settings size={32} color="var(--color-tertiary)" className="mx-auto mb-4" />
          <h2 className="section-title">SYSTEM SETTINGS</h2>
          <p className="section-desc">
            Configure global application parameters, database persistence retention, and alert notification channels.
          </p>
        </div>
      )}
    </AppLayout>
  );
}
