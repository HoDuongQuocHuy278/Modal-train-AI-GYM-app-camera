import { describe, it, expect } from 'vitest';
import {
  getPageTitle,
  pathnameToTab,
  ROUTE_BY_TAB,
  tabToPath,
} from '../../utils/routes';

describe('URL Routing & Navigation Helpers (Group 3)', () => {
  it('Maps all 11 canonical tabs to dedicated URLs and resolves back identically', () => {
    const entries = Object.entries(ROUTE_BY_TAB);
    expect(entries.length).toBe(11);

    for (const [tab, route] of entries) {
      expect(tabToPath(tab as any)).toBe(route);
      expect(pathnameToTab(route)).toBe(tab);
      expect(pathnameToTab(`${route}/`)).toBe(tab);
    }
  });

  it('Normalizes root path and legacy tab routes without breaking deep links', () => {
    expect(pathnameToTab('/')).toBe('dashboard');
    expect(pathnameToTab('/devices')).toBe('cameras');
    expect(pathnameToTab('/analytics')).toBe('heatmap');
    expect(pathnameToTab('/audits')).toBe('logs');

    expect(tabToPath('devices')).toBe('/cameras');
    expect(tabToPath('analytics')).toBe('/heatmap');
    expect(tabToPath('audits')).toBe('/logs');
  });

  it('Builds and matches /zones/:cameraId deep-links accurately', () => {
    expect(tabToPath('zones', 'CAM-01')).toBe('/zones/CAM-01');
    expect(tabToPath('zones', 'cam 01')).toBe('/zones/cam%2001');
    expect(pathnameToTab('/zones/CAM-01')).toBe('zones');
    expect(pathnameToTab('/zones/cam-abc-123')).toBe('zones');
  });

  it('Returns null for unknown routes so 404 fallback can render cleanly', () => {
    expect(pathnameToTab('/unknown-page')).toBeNull();
    expect(pathnameToTab('/zones/cam-01/extra')).toBeNull();
    expect(getPageTitle('/unknown-page')).toBe('SpaceLens · Không tìm thấy trang');
    expect(getPageTitle('/cameras')).toBe('SpaceLens · Camera & thiết bị');
  });
});
