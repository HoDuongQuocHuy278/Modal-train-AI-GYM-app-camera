import { describe, it, expect } from 'vitest';
import { SPACELENS_NAV_ITEMS, normalizeTab } from '../../components/layout/Navigation';
import { CORE_GYM_ZONES } from '../../components/dashboard/DashboardStudio';
import { DEMO_REFERENCE_CAMERAS } from '../../components/camera/CameraManagementStudio';
import { DEMO_CSV_EXPORTS } from '../../utils/csv';
import { DEFAULT_FACILITY_SETTINGS } from '../../types/ui.types';
import { isPointInPolygon, isTrackInZone, getPolygonCenter } from '../../utils/geometry';

describe('SpaceLens-Demo UI Migration & Integration Unit Tests', () => {
  it('Should define all 11 screens from SpaceLens-Demo grouped into 3 sidebar sections', () => {
    expect(SPACELENS_NAV_ITEMS.length).toBe(11);
    const ids = SPACELENS_NAV_ITEMS.map((i) => i.id);
    expect(ids).toEqual([
      'dashboard',
      'cameras',
      'zones',
      'heatmap',
      'journey',
      'dwell',
      'reports',
      'members',
      'users',
      'logs',
      'settings',
    ]);

    const vanHanh = SPACELENS_NAV_ITEMS.filter((i) => i.section === 'VẬN HÀNH');
    const phanTich = SPACELENS_NAV_ITEMS.filter((i) => i.section === 'PHÂN TÍCH');
    const quanTri = SPACELENS_NAV_ITEMS.filter((i) => i.section === 'QUẢN TRỊ');
    expect(vanHanh.length).toBe(3);
    expect(phanTich.length).toBe(4);
    expect(quanTri.length).toBe(4);
  });

  it('Should normalize legacy tab IDs to SpaceLens-Demo screen IDs', () => {
    expect(normalizeTab('devices')).toBe('cameras');
    expect(normalizeTab('analytics')).toBe('heatmap');
    expect(normalizeTab('audits')).toBe('logs');
    expect(normalizeTab('dashboard')).toBe('dashboard');
    expect(normalizeTab('zones')).toBe('zones');
  });

  it('Should maintain data consistency for the 4 core gym zones (142/210 occupancy)', () => {
    expect(CORE_GYM_ZONES.length).toBe(4);
    const totalPresent = CORE_GYM_ZONES.reduce((sum, z) => sum + z.present, 0);
    const totalCapacity = CORE_GYM_ZONES.reduce((sum, z) => sum + z.capacity, 0);
    expect(totalPresent).toBe(142); // 38 + 54 + 30 + 20 = 142
    expect(totalCapacity).toBe(210); // 45 + 80 + 45 + 40 = 210
  });

  it('Should provide 6 reference camera cards matching SpaceLens-Demo cameras.html', () => {
    expect(DEMO_REFERENCE_CAMERAS.length).toBe(6);
    expect(DEMO_REFERENCE_CAMERAS[0].camera_code).toBe('CAM-01');
    expect(DEMO_REFERENCE_CAMERAS[0].name).toBe('Tạ tự do A');
    expect(DEMO_REFERENCE_CAMERAS[5].camera_code).toBe('CAM-06');
    expect(DEMO_REFERENCE_CAMERAS[5].location_id).toBe('Tầng B1');
  });

  it('Should provide valid CSV export templates for all analytics and log screens', () => {
    expect(DEMO_CSV_EXPORTS.dashboard).toContain('Tạ tự do,38,45');
    expect(DEMO_CSV_EXPORTS.journey).toContain('Tim mạch,524');
    expect(DEMO_CSV_EXPORTS.dwell).toContain('Tạ tự do,48');
    expect(DEMO_CSV_EXPORTS.logs).toContain('16:45,CAM-01');
  });

  it('Should initialize facility settings with Cơ sở Trung tâm / CN-04', () => {
    expect(DEFAULT_FACILITY_SETTINGS.facilityName).toBe('Cơ sở Trung tâm');
    expect(DEFAULT_FACILITY_SETTINGS.branchCode).toBe('CN-04');
    expect(DEFAULT_FACILITY_SETTINGS.anonymizeAnalytics).toBe(true);
  });

  it('Should accurately compute point-in-polygon and bounding box zone occupancy', () => {
    const rect: [number, number][] = [
      [0.1, 0.1],
      [0.5, 0.1],
      [0.5, 0.5],
      [0.1, 0.5],
    ];
    expect(isPointInPolygon([0.3, 0.3], rect)).toBe(true);
    expect(isPointInPolygon([0.8, 0.8], rect)).toBe(false);
    const center = getPolygonCenter(rect);
    expect(center[0]).toBeCloseTo(0.3, 5);
    expect(center[1]).toBeCloseTo(0.3, 5);
    expect(isTrackInZone([200, 100, 300, 300], 1000, 1000, rect)).toBe(true);
  });
});
