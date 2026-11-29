import { Camera } from '@/types/camera.types';
import { PersonProfile } from '@/types/person.types';
import { Zone } from '@/types/zone.types';
import { isCameraAiActive, isCameraAttentionNeeded, isCameraOnline } from './cameraStatus';

export interface DashboardZoneRow {
  id: string;
  name: string;
  activityGroup: string;
  cameraId: string;
  present: number;
  capacity: number;
  threshold: number;
  usagePercent: number;
  statusLabel: string;
  statusTone: 'good' | 'warn' | 'bad';
  barColor: string;
}

export interface DashboardAlertItem {
  id: string;
  category: 'CAMERA' | 'CAPACITY';
  severity: 'warn' | 'bad';
  title: string;
  detail: string;
  targetTab: 'cameras' | 'zones' | 'heatmap';
}

export interface DashboardMetricsSummary {
  totalCameras: number;
  onlineCameras: number;
  aiActiveCameras: number;
  attentionCameras: number;
  cameraOnlineRatio: number;
  activeZonesCount: number;
  totalCapacity: number;
  presentPersonsCount: number;
  totalTrackedPersons: number;
  occupancyPercent: number | null;
  avgDwellMinutes: number | null;
  dwellSampleCount: number;
  zoneRows: DashboardZoneRow[];
  operationalAlerts: DashboardAlertItem[];
}

export interface DwellBucket {
  label: string;
  count: number;
  percent: number;
  color: string;
}

export interface DwellZoneAverage {
  zoneName: string;
  avgMinutes: number;
  sampleCount: number;
}

export interface DwellSummaryStats {
  sampleCount: number;
  avgMinutes: number | null;
  medianMinutes: number | null;
  p90Minutes: number | null;
  buckets: DwellBucket[];
  zoneAverages: DwellZoneAverage[];
}

export function computeDashboardMetrics(
  cameras: Camera[],
  zones: Zone[],
  persons: PersonProfile[],
): DashboardMetricsSummary {
  const totalCameras = cameras.length;
  const onlineCameras = cameras.filter((c) => isCameraOnline(c)).length;
  const aiActiveCameras = cameras.filter((c) => isCameraAiActive(c)).length;
  const attentionCameraList = cameras.filter((c) => isCameraAttentionNeeded(c));
  const attentionCameras = attentionCameraList.length;
  const cameraOnlineRatio =
    totalCameras > 0 ? Math.round((onlineCameras / totalCameras) * 100) : 0;

  const camCodeById: Record<string, string> = {};
  for (const cam of cameras) {
    if (cam._id && cam.camera_code) {
      camCodeById[cam._id] = cam.camera_code;
      camCodeById[cam.camera_code] = cam.camera_code;
    }
  }

  const activeZones = zones.filter((z) => z.is_active !== false);
  const presentPersons = persons.filter((p) => p.is_present);
  const presentPersonsCount = presentPersons.length;

  let totalCapacity = 0;
  const zoneRows: DashboardZoneRow[] = activeZones.map((z, idx) => {
    const cap =
      typeof z.zone_capacity === 'number' && z.zone_capacity > 0
        ? z.zone_capacity
        : 45;
    const threshold =
      typeof z.zone_threshold === 'number' &&
      z.zone_threshold >= 1 &&
      z.zone_threshold <= 100
        ? z.zone_threshold
        : 80;
    totalCapacity += cap;

    const normalizedZoneName = z.name.trim().toLowerCase();
    const zoneCamCode = camCodeById[z.camera_id] || z.camera_id;
    const presentInZone = presentPersons.filter((p) => {
      const sameZone =
        (p.current_zone || '').trim().toLowerCase() === normalizedZoneName;
      if (!sameZone) return false;
      if (!p.camera_id || !zoneCamCode) return true;
      const personCamCode = camCodeById[p.camera_id] || p.camera_id;
      return personCamCode === zoneCamCode;
    }).length;

    const usagePercent = cap > 0 ? Math.min(100, Math.round((presentInZone / cap) * 100)) : 0;
    let statusLabel = 'Thoáng';
    let statusTone: 'good' | 'warn' | 'bad' = 'good';
    let barColor = 'var(--accent)';

    if (usagePercent >= 95) {
      statusLabel = 'Quá tải';
      statusTone = 'bad';
      barColor = 'var(--red)';
    } else if (usagePercent >= threshold) {
      statusLabel = 'Sắp đông';
      statusTone = 'warn';
      barColor = 'var(--warm)';
    } else if (usagePercent >= 50) {
      statusLabel = 'Ổn định';
      statusTone = 'good';
      barColor = 'var(--accent)';
    }

    return {
      id: z.id || z._id || z.zone_id || `zone-${idx}`,
      name: z.name,
      activityGroup: z.activity_group || 'Vùng quan sát',
      cameraId: z.camera_id,
      present: presentInZone,
      capacity: cap,
      threshold,
      usagePercent,
      statusLabel,
      statusTone,
      barColor,
    };
  });

  zoneRows.sort((a, b) => b.usagePercent - a.usagePercent);

  const occupancyPercent =
    totalCapacity > 0
      ? Math.min(100, Math.round((presentPersonsCount / totalCapacity) * 100))
      : null;

  const validDwellMinutes = persons
    .filter((p) => typeof p.total_dwell_seconds === 'number' && p.total_dwell_seconds > 0)
    .map((p) => p.total_dwell_seconds / 60);

  const avgDwellMinutes =
    validDwellMinutes.length > 0
      ? Math.round(
          validDwellMinutes.reduce((sum, v) => sum + v, 0) / validDwellMinutes.length,
        )
      : null;

  const operationalAlerts: DashboardAlertItem[] = [];
  for (const row of zoneRows) {
    if (row.usagePercent >= row.threshold) {
      operationalAlerts.push({
        id: `cap-${row.id}`,
        category: 'CAPACITY',
        severity: row.statusTone === 'bad' ? 'bad' : 'warn',
        title: `Khu vực ${row.name} đạt ${row.usagePercent}% sức chứa`,
        detail: `${row.present}/${row.capacity} người (ngưỡng cảnh báo ${row.threshold}%).`,
        targetTab: 'heatmap',
      });
    }
  }
  for (const cam of attentionCameraList) {
    operationalAlerts.push({
      id: `cam-${cam._id}`,
      category: 'CAMERA',
      severity: cam.status === 'ERROR' ? 'bad' : 'warn',
      title: `Camera ${cam.camera_code} cần kiểm tra (${cam.status})`,
      detail:
        cam.last_error_message ||
        'Luồng video đang gặp gián đoạn hoặc thử kết nối lại.',
      targetTab: 'cameras',
    });
  }

  return {
    totalCameras,
    onlineCameras,
    aiActiveCameras,
    attentionCameras,
    cameraOnlineRatio,
    activeZonesCount: activeZones.length,
    totalCapacity,
    presentPersonsCount,
    totalTrackedPersons: persons.length,
    occupancyPercent,
    avgDwellMinutes,
    dwellSampleCount: validDwellMinutes.length,
    zoneRows,
    operationalAlerts,
  };
}

export function computeDwellStats(persons: PersonProfile[]): DwellSummaryStats {
  const valid = persons.filter(
    (p) => typeof p.total_dwell_seconds === 'number' && p.total_dwell_seconds > 0,
  );
  if (valid.length === 0) {
    return {
      sampleCount: 0,
      avgMinutes: null,
      medianMinutes: null,
      p90Minutes: null,
      buckets: [
        { label: 'Dưới 30 phút', count: 0, percent: 0, color: '#c9c1e5' },
        { label: '30–60 phút', count: 0, percent: 0, color: '#8271cf' },
        { label: '60–90 phút', count: 0, percent: 0, color: '#a89bcf' },
        { label: 'Trên 90 phút', count: 0, percent: 0, color: '#d6d0e6' },
      ],
      zoneAverages: [],
    };
  }

  const minutes = valid
    .map((p) => p.total_dwell_seconds / 60)
    .sort((a, b) => a - b);

  const avgMinutes = Math.round(
    minutes.reduce((sum, m) => sum + m, 0) / minutes.length,
  );
  const mid = Math.floor(minutes.length / 2);
  const medianRaw =
    minutes.length % 2 === 1 ? minutes[mid] : (minutes[mid - 1] + minutes[mid]) / 2;
  const medianMinutes = Math.round(medianRaw);
  const p90Idx = Math.min(minutes.length - 1, Math.floor(0.9 * (minutes.length - 1)));
  const p90Minutes = Math.round(minutes[p90Idx]);

  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  for (const m of minutes) {
    if (m < 30) b1 += 1;
    else if (m <= 60) b2 += 1;
    else if (m <= 90) b3 += 1;
    else b4 += 1;
  }

  const total = minutes.length;
  const buckets: DwellBucket[] = [
    { label: 'Dưới 30 phút', count: b1, percent: Math.round((b1 / total) * 100), color: '#c9c1e5' },
    { label: '30–60 phút', count: b2, percent: Math.round((b2 / total) * 100), color: '#8271cf' },
    { label: '60–90 phút', count: b3, percent: Math.round((b3 / total) * 100), color: '#a89bcf' },
    { label: 'Trên 90 phút', count: b4, percent: Math.round((b4 / total) * 100), color: '#d6d0e6' },
  ];

  const zoneMap: Record<string, { sum: number; count: number }> = {};
  for (const p of valid) {
    const zName = (p.current_zone || '').trim() || 'Chưa phân vùng';
    if (!zoneMap[zName]) zoneMap[zName] = { sum: 0, count: 0 };
    zoneMap[zName].sum += p.total_dwell_seconds / 60;
    zoneMap[zName].count += 1;
  }

  const zoneAverages: DwellZoneAverage[] = Object.entries(zoneMap)
    .map(([zoneName, stats]) => ({
      zoneName,
      avgMinutes: Math.round(stats.sum / stats.count),
      sampleCount: stats.count,
    }))
    .sort((a, b) => b.avgMinutes - a.avgMinutes);

  return {
    sampleCount: valid.length,
    avgMinutes,
    medianMinutes,
    p90Minutes,
    buckets,
    zoneAverages,
  };
}
