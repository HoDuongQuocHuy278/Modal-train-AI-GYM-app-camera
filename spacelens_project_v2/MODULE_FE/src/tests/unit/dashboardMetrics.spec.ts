import { describe, it, expect } from 'vitest';
import {
  computeDashboardMetrics,
  computeDwellStats,
} from '../../utils/dashboardMetrics';
import { Camera } from '../../types/camera.types';
import { Zone } from '../../types/zone.types';
import { PersonProfile } from '../../types/person.types';

describe('Real Data Dashboard & Dwell Calculations (Group 3)', () => {
  it('Returns zero counts without falling back to fake 18/18 or 142/210 numbers when empty', () => {
    const summary = computeDashboardMetrics([], [], []);
    expect(summary.totalCameras).toBe(0);
    expect(summary.onlineCameras).toBe(0);
    expect(summary.activeZonesCount).toBe(0);
    expect(summary.presentPersonsCount).toBe(0);
    expect(summary.occupancyPercent).toBeNull();
    expect(summary.avgDwellMinutes).toBeNull();
    expect(summary.zoneRows).toEqual([]);
    expect(summary.operationalAlerts).toEqual([]);
  });

  it('Computes real occupancy, dwell average and alerts from Backend models', () => {
    const cameras: Camera[] = [
      {
        _id: 'c1',
        camera_code: 'CAM-01',
        name: 'Tạ tự do',
        location_id: 'L1',
        stream_source_type: 'RTSP',
        url_rtsp: 'rtsp://10.0.0.1/1',
        resolution: { width: 1920, height: 1080 },
        fps: 30,
        codec: 'H264',
        orientation: 'ANGLED',
        status: 'STREAMING',
        ai_process_info: { process_id: 1234 },
        is_active: true,
        created_at: '',
        updated_at: '',
      },
      {
        _id: 'c2',
        camera_code: 'CAM-02',
        name: 'Tim mạch',
        location_id: 'L1',
        stream_source_type: 'RTSP',
        url_rtsp: 'rtsp://10.0.0.2/1',
        resolution: { width: 1920, height: 1080 },
        fps: 30,
        codec: 'H264',
        orientation: 'ANGLED',
        status: 'ERROR',
        last_error_message: 'Mất kết nối RTSP',
        is_active: true,
        created_at: '',
        updated_at: '',
      },
    ];

    const zones: Zone[] = [
      {
        id: 'z1',
        name: 'Tạ tự do A',
        camera_id: 'CAM-01',
        type: 'POLYGON',
        points: [
          [0.1, 0.1],
          [0.5, 0.1],
          [0.5, 0.5],
        ],
        color: '#8271cf',
        is_active: true,
        zone_capacity: 2,
        zone_threshold: 80,
      },
    ];

    const persons: PersonProfile[] = [
      {
        person_id: 'P-1',
        name: 'P1',
        camera_id: 'CAM-01',
        confidence: 95,
        first_seen_at: '',
        last_seen_at: '',
        current_zone: 'Tạ tự do A',
        is_present: true,
        is_locked: false,
        total_dwell_seconds: 1200, // 20m
        timeline: [],
      },
      {
        person_id: 'P-2',
        name: 'P2',
        camera_id: 'CAM-01',
        confidence: 94,
        first_seen_at: '',
        last_seen_at: '',
        current_zone: 'Tạ tự do A',
        is_present: true,
        is_locked: true,
        total_dwell_seconds: 2400, // 40m
        timeline: [],
      },
    ];

    const summary = computeDashboardMetrics(cameras, zones, persons);
    expect(summary.totalCameras).toBe(2);
    expect(summary.onlineCameras).toBe(1);
    expect(summary.aiActiveCameras).toBe(1);
    expect(summary.attentionCameras).toBe(1);
    expect(summary.occupancyPercent).toBe(100);
    expect(summary.avgDwellMinutes).toBe(30);
    expect(summary.zoneRows[0].statusLabel).toBe('Quá tải');
    expect(summary.operationalAlerts.length).toBe(2);

    const dwell = computeDwellStats(persons);
    expect(dwell.sampleCount).toBe(2);
    expect(dwell.avgMinutes).toBe(30);
    expect(dwell.medianMinutes).toBe(30);
    expect(dwell.zoneAverages[0]).toEqual({
      zoneName: 'Tạ tự do A',
      avgMinutes: 30,
      sampleCount: 2,
    });
  });
});
