import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchCameras } from '@/store/thunks/camera.thunk';
import { fetchZonesByCamera } from '@/services/zoneService';
import { fetchPersons } from '@/services/personService';
import { Zone } from '@/types/zone.types';
import { PersonProfile } from '@/types/person.types';
import { TabType } from '@/types/ui.types';
import { downloadCsvFile, DEMO_CSV_EXPORTS } from '@/utils/csv';
import { computeDashboardMetrics } from '@/utils/dashboardMetrics';
import {
  COMBO_SERIES,
  PREVIEW_ALERTS,
  PREVIEW_CAMERAS,
  PREVIEW_ZONE_BARS,
  SHIFT_PROFILES,
  ShiftKey,
  formatDot,
} from '@/data/previewData';

interface DashboardStudioProps {
  onNavigate?: (tab: TabType) => void;
  onNotify?: (message: string) => void;
  eyebrowText?: string;
}

export interface GymZoneSummary {
  id: string;
  name: string;
  sub: string;
  present: number;
  capacity: number;
  usagePercent: number;
  statusLabel: string;
  statusTone: 'warn' | 'good' | 'bad';
  barColor: string;
}

/**
 * Reference design zone layout (142/210 across 4 core zones) preserved for UI design unit tests.
 */
export const CORE_GYM_ZONES: GymZoneSummary[] = [
  {
    id: 'zone-weights',
    name: 'Tạ tự do',
    sub: 'Sức mạnh · L1',
    present: 38,
    capacity: 45,
    usagePercent: 84,
    statusLabel: 'Sắp đông',
    statusTone: 'warn',
    barColor: 'var(--warm)',
  },
  {
    id: 'zone-cardio',
    name: 'Tim mạch',
    sub: 'Tim mạch · L1',
    present: 54,
    capacity: 80,
    usagePercent: 68,
    statusLabel: 'Ổn định',
    statusTone: 'good',
    barColor: 'var(--accent)',
  },
  {
    id: 'zone-functional',
    name: 'Chức năng',
    sub: 'Chức năng · L1',
    present: 30,
    capacity: 45,
    usagePercent: 67,
    statusLabel: 'Ổn định',
    statusTone: 'good',
    barColor: 'var(--accent)',
  },
  {
    id: 'zone-recovery',
    name: 'Phục hồi',
    sub: 'Phục hồi · B1',
    present: 20,
    capacity: 40,
    usagePercent: 50,
    statusLabel: 'Thoáng',
    statusTone: 'good',
    barColor: 'var(--accent)',
  },
];

const InfoTip = () => (
  <span className="su-info-tip" title="Đồng bộ thời gian thực từ cụm AI SpaceLens">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4M12 8h.01" strokeLinecap="round" />
    </svg>
  </span>
);

const DotsIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="6" cy="12" r="1.6" />
    <circle cx="12" cy="12" r="1.6" />
    <circle cx="18" cy="12" r="1.6" />
  </svg>
);

const ArrowRightIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

const UpRightIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.3"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M7 17 17 7M9 7h8v8" />
  </svg>
);

export default function DashboardStudio({
  onNavigate,
  onNotify,
}: DashboardStudioProps): React.JSX.Element {
  const dispatch = useAppDispatch();
  const { items: cameras = [] } = useAppSelector((state) => state.camera);

  const [zones, setZones] = useState<Zone[]>([]);
  const [persons, setPersons] = useState<PersonProfile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [backendError, setBackendError] = useState<string | null>(null);

  // Interactive Frost & Slate Dashboard controls
  const [shift, setShift] = useState<ShiftKey>('all');
  const [comparePrevWeek, setComparePrevWeek] = useState<boolean>(true);
  const [hourlyIdx, setHourlyIdx] = useState<number>(4);
  const [zoneBarIdx, setZoneBarIdx] = useState<number>(3);
  const [comboPeriod, setComboPeriod] = useState<'month' | 'week'>('month');
  const [comboIdx, setComboIdx] = useState<number>(3);
  const [alertFilter, setAlertFilter] = useState<'ALL' | 'capacity' | 'device'>('ALL');
  const [resolvedAlertIds, setResolvedAlertIds] = useState<string[]>(['AL-04']);
  const [showPreviewWhenOffline, setShowPreviewWhenOffline] = useState<boolean>(true);

  const loadOverviewData = useCallback(async () => {
    setLoading(true);
    setBackendError(null);

    const [camRes, zoneRes, personRes] = await Promise.allSettled([
      dispatch(fetchCameras({ page: 1, limit: 100 })).unwrap(),
      fetchZonesByCamera(),
      fetchPersons(),
    ]);

    const errors: string[] = [];
    if (camRes.status === 'rejected') errors.push('camera');
    if (zoneRes.status === 'fulfilled') {
      setZones(Array.isArray(zoneRes.value) ? zoneRes.value : []);
    } else {
      setZones([]);
      errors.push('vùng quan sát');
    }
    if (personRes.status === 'fulfilled') {
      setPersons(Array.isArray(personRes.value) ? personRes.value : []);
    } else {
      setPersons([]);
      errors.push('hồ sơ hiện diện');
    }

    if (errors.length === 3) {
      setBackendError(
        'Máy chủ NestJS Backend (cổng 3500) đang ngoại tuyến.',
      );
    } else if (errors.length > 0) {
      setBackendError(
        `Một số API Backend chưa phản hồi (${errors.join(', ')}).`,
      );
    }

    setLoading(false);
  }, [dispatch]);

  useEffect(() => {
    loadOverviewData();
  }, [loadOverviewData]);

  const metrics = useMemo(
    () => computeDashboardMetrics(cameras, zones, persons),
    [cameras, zones, persons],
  );

  const hasFullBackendOutage =
    Boolean(backendError) && metrics.totalCameras === 0 && zones.length === 0;
  const isPreviewMode = hasFullBackendOutage && showPreviewWhenOffline;

  const profile = SHIFT_PROFILES[shift] || SHIFT_PROFILES.all;

  // Zone Bars (real zoneRows when available, else preview bars)
  const zoneBars = useMemo(() => {
    if (!isPreviewMode && metrics.zoneRows.length > 0) {
      return metrics.zoneRows.slice(0, 7).map((z, i) => ({
        label: `V${i + 1}`,
        zone: z.name,
        val: z.usagePercent,
        avg: Math.max(15, Math.round(z.usagePercent * 0.82)),
      }));
    }
    return PREVIEW_ZONE_BARS;
  }, [isPreviewMode, metrics.zoneRows]);

  const safeZoneIdx = Math.min(zoneBarIdx, Math.max(0, zoneBars.length - 1));

  // KPI values (live Backend when connected, interactive preview when offline)
  const kpiVisitors = isPreviewMode
    ? formatDot(profile.visitors)
    : hasFullBackendOutage
    ? '—'
    : formatDot(metrics.totalTrackedPersons);

  const kpiPresent = isPreviewMode
    ? String(profile.activeNow)
    : hasFullBackendOutage
    ? '—'
    : String(metrics.presentPersonsCount);

  const kpiOccupancyPill = isPreviewMode
    ? '68% sức chứa'
    : hasFullBackendOutage
    ? 'Ngoại tuyến'
    : metrics.occupancyPercent !== null
    ? `${metrics.occupancyPercent}% sức chứa`
    : 'Chưa có vùng';

  const kpiOccupancyTone =
    !isPreviewMode && (hasFullBackendOutage || metrics.occupancyPercent === null)
      ? 'neutral'
      : 'sky';

  const showVisitorDelta =
    isPreviewMode || (!hasFullBackendOutage && metrics.totalTrackedPersons > 0);

  const kpiOnlineCam = isPreviewMode
    ? '5 / 6'
    : hasFullBackendOutage
    ? '—'
    : `${metrics.onlineCameras} / ${metrics.totalCameras}`;

  const kpiErrCamCount = isPreviewMode
    ? 1
    : metrics.attentionCameras;

  const kpiCamStatusTone = isPreviewMode
    ? kpiErrCamCount
      ? 'coral'
      : 'mint'
    : hasFullBackendOutage || metrics.totalCameras === 0
    ? 'neutral'
    : kpiErrCamCount
    ? 'coral'
    : 'mint';

  const kpiCamStatusLabel = isPreviewMode
    ? kpiErrCamCount
      ? `${kpiErrCamCount} mất tín hiệu`
      : '100% ổn định'
    : hasFullBackendOutage
    ? 'Ngoại tuyến'
    : metrics.totalCameras === 0
    ? 'Chưa có camera'
    : kpiErrCamCount
    ? `${kpiErrCamCount} mất tín hiệu`
    : '100% ổn định';

  // Alerts list
  const unifiedAlerts = useMemo(() => {
    if (!isPreviewMode && !hasFullBackendOutage) {
      return metrics.operationalAlerts.map((al) => ({
        id: al.id,
        type: al.category === 'CAMERA' ? ('device' as const) : ('capacity' as const),
        level: al.severity === 'bad' ? ('coral' as const) : ('amber' as const),
        time: 'Trực tiếp từ API',
        title: al.title,
        desc: al.detail,
        camId: al.category === 'CAMERA' ? 'THIẾT BỊ' : 'VÙNG AI',
        target: al.targetTab,
        resolved: resolvedAlertIds.includes(al.id),
      }));
    }
    if (!isPreviewMode && hasFullBackendOutage) {
      return [];
    }
    return PREVIEW_ALERTS.map((a) => ({
      ...a,
      resolved: resolvedAlertIds.includes(a.id) || a.resolved,
    }));
  }, [isPreviewMode, hasFullBackendOutage, metrics.operationalAlerts, resolvedAlertIds]);

  const openAlertsCount = unifiedAlerts.filter((a) => !a.resolved).length;
  const filteredAlerts = unifiedAlerts.filter(
    (a) => alertFilter === 'ALL' || a.type === alertFilter,
  );

  // Live capacity list
  const capacityRows = useMemo(() => {
    if (!isPreviewMode && metrics.zoneRows.length > 0) {
      return metrics.zoneRows.map((z) => ({
        id: z.id,
        name: z.name,
        sub: `${z.activityGroup} · ${z.cameraId}`,
        people: z.present,
        capacity: z.capacity,
        pct: z.usagePercent,
      }));
    }
    if (!isPreviewMode && hasFullBackendOutage) {
      return [];
    }
    return PREVIEW_CAMERAS.filter((c) => c.status !== 'ERROR').map((c) => ({
      id: c._id,
      name: c.name,
      sub: `${c.location_id} · ${c.camera_code}`,
      people: c.peopleCount,
      capacity: c.capacityCount,
      pct: Math.round((c.peopleCount / Math.max(1, c.capacityCount)) * 100),
    }));
  }, [isPreviewMode, hasFullBackendOutage, metrics.zoneRows]);

  const handleExportCsv = () => {
    if (metrics.zoneRows.length > 0) {
      const header = 'Khu vực,Nhóm hoạt động,Camera,Hiện diện,Sức chứa,Mức sử dụng (%)\n';
      const body = metrics.zoneRows
        .map(
          (row) =>
            `"${row.name.replace(/"/g, '""')}","${row.activityGroup.replace(
              /"/g,
              '""',
            )}",${row.cameraId},${row.present},${row.capacity},${row.usagePercent}`,
        )
        .join('\n');
      downloadCsvFile('bao-cao-tong-quan-thuc-te.csv', `${header}${body}`);
      onNotify?.(`Đã xuất CSV cho ${metrics.zoneRows.length} khu vực từ dữ liệu máy chủ.`);
      return;
    }
    downloadCsvFile('tom-tat-ca-van-hanh-spacelens.csv', DEMO_CSV_EXPORTS.dashboard);
    onNotify?.('Đã xuất bản tóm tắt ca vận hành (CSV).');
  };

  // Hourly spline chart geometry
  const hourlyPts = useMemo(() => {
    const xs = [62, 132, 202, 272, 342, 412];
    const yOf = (v: number) => 166 - ((v - 30) / 135) * 124;
    return profile.hourly.map((d, i) => ({
      x: xs[i],
      y: Math.round(yOf(d.val)),
      py: Math.round(yOf(d.prev)),
      ...d,
    }));
  }, [profile.hourly]);

  const buildCurve = (key: 'y' | 'py') => {
    let p = `M ${hourlyPts[0].x} ${hourlyPts[0][key]}`;
    for (let i = 0; i < hourlyPts.length - 1; i++) {
      const cx = (hourlyPts[i].x + hourlyPts[i + 1].x) / 2;
      p += ` C ${cx} ${hourlyPts[i][key]}, ${cx} ${hourlyPts[i + 1][key]}, ${
        hourlyPts[i + 1].x
      } ${hourlyPts[i + 1][key]}`;
    }
    return p;
  };

  const dPath = buildCurve('y');
  const prevPath = buildCurve('py');
  const areaPath = `${dPath} L ${hourlyPts[hourlyPts.length - 1].x} 168 L ${
    hourlyPts[0].x
  } 168 Z`;
  const selHour = hourlyPts[hourlyIdx] || hourlyPts[4];
  const hourTipW = 128;
  const hourTipX = Math.min(Math.max(selHour.x - hourTipW / 2, 42), 440 - hourTipW);
  const hourTipY = Math.max(4, selHour.y - 44);

  // Combo chart geometry
  const comboData = COMBO_SERIES[comboPeriod];
  const comboCount = comboData.length;
  const comboStartX = comboCount === 7 ? 96 : 76;
  const comboStep = comboCount === 7 ? 108 : 88;
  const comboBarW = 34;
  const comboBaseY = 236;
  const comboMaxV = comboPeriod === 'week' ? 1850 : 16500;
  const comboCoords = comboData.map((item, i) => {
    const cx = comboStartX + i * comboStep;
    const bh = Math.round((item.visits / comboMaxV) * 176);
    const ly = Math.round(comboBaseY - (item.aiDetections / comboMaxV) * 170);
    return { cx, bx: cx - comboBarW / 2, by: comboBaseY - bh, bh, ly, ...item };
  });

  let comboSpline = `M ${comboCoords[0].cx - 18} ${comboBaseY - 4}`;
  comboSpline += ` C ${comboCoords[0].cx - 4} ${comboCoords[0].ly - 20}, ${
    comboCoords[0].cx + 12
  } ${comboCoords[0].ly - 16}, ${comboCoords[0].cx + 22} ${comboCoords[0].ly}`;
  for (let i = 0; i < comboCoords.length - 1; i++) {
    const p0 = comboCoords[i];
    const p1 = comboCoords[i + 1];
    const midX = (p0.cx + p1.cx) / 2;
    comboSpline += ` C ${midX} ${p0.ly + 14}, ${midX} ${p1.ly - 14}, ${p1.cx} ${p1.ly}`;
  }
  const safeComboIdx = Math.min(comboIdx, comboCoords.length - 1);
  const activeComboBar = comboCoords[safeComboIdx];
  const peakComboLine = comboCoords[comboCoords.length - 2];
  const comboYTicks =
    comboPeriod === 'week'
      ? ['0', '450', '900', '1.3k', '1.8k']
      : ['0k', '4k', '8k', '12k', '16k'];

  return (
    <div className="su-page-stack">
      {/* Subtle Backend Connection / Preview Strip */}
      {backendError && (
        <div className="su-mode-strip" role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="su-pill amber">
              ● {isPreviewMode ? 'Chế độ xem trước tương tác' : 'Backend ngoại tuyến'}
            </span>
            <span>
              {backendError} Kiểm tra NestJS Backend (cổng 3500) và AI Tracking Service (cổng 8500) để đồng bộ dữ liệu thật.
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="su-btn xs"
              onClick={() => setShowPreviewWhenOffline((v) => !v)}
            >
              {isPreviewMode ? 'Xem trạng thái trống API' : 'Bật dữ liệu xem trước'}
            </button>
            <button
              type="button"
              className="su-btn xs primary"
              disabled={loading}
              onClick={loadOverviewData}
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              Thử kết nối lại
            </button>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <section className="su-filter-bar">
        <div className="su-filter-left">
          <div className="su-tabs" role="group" aria-label="Ca vận hành">
            {(Object.entries(SHIFT_PROFILES) as Array<[ShiftKey, typeof profile]>).map(
              ([k, v]) => (
                <button
                  key={k}
                  type="button"
                  className={`su-tab ${shift === k ? 'active' : ''}`}
                  onClick={() => setShift(k)}
                >
                  {v.label}
                </button>
              ),
            )}
          </div>

          <label className="su-switch-label" style={{ marginLeft: 4 }}>
            <input
              type="checkbox"
              className="su-switch"
              checked={comparePrevWeek}
              onChange={(e) => setComparePrevWeek(e.target.checked)}
            />
            <span>So với tuần trước</span>
          </label>
        </div>

        <div className="su-filter-right">
          <button
            type="button"
            className="su-btn sm"
            onClick={() => onNavigate?.('cameras')}
          >
            Tường Camera Live
          </button>
          <button type="button" className="su-btn sm" onClick={handleExportCsv}>
            <ArrowRightIcon /> Xuất tóm tắt ca
          </button>
        </div>
      </section>

      {/* 4 Big-Number KPI Cards (Top Summary Row) */}
      <section className="su-grid-4" aria-label="Chỉ số vận hành tổng quan">
        <article className="su-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="su-stat-label">
              Lượt khách ({profile.label}) <InfoTip />
            </span>
            <button
              type="button"
              className="su-more-btn"
              onClick={() => onNavigate?.('reports')}
              aria-label="Báo cáo"
            >
              <DotsIcon />
            </button>
          </div>
          <div className="su-stat-row">
            <span className="su-stat-num num">{kpiVisitors}</span>
            {showVisitorDelta ? (
              <span className="su-pill mint num">
                <UpRightIcon /> {profile.visitorsDelta}
              </span>
            ) : (
              <span className="su-pill neutral">
                {hasFullBackendOutage ? 'Ngoại tuyến' : 'Chưa có lượt'}
              </span>
            )}
          </div>
          <button
            type="button"
            className="su-btn sm"
            onClick={() => onNavigate?.('reports')}
          >
            <ArrowRightIcon /> Xem báo cáo
          </button>
        </article>

        <article className="su-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="su-stat-label">
              Đang có mặt tại sàn <InfoTip />
            </span>
            <button
              type="button"
              className="su-more-btn"
              onClick={() => onNavigate?.('members')}
              aria-label="Hội viên"
            >
              <DotsIcon />
            </button>
          </div>
          <div className="su-stat-row">
            <span className="su-stat-num num">{kpiPresent}</span>
            <span className={`su-pill ${kpiOccupancyTone} num`}>{kpiOccupancyPill}</span>
          </div>
          <button
            type="button"
            className="su-btn sm"
            onClick={() => onNavigate?.('heatmap')}
          >
            <ArrowRightIcon /> Bản đồ mật độ
          </button>
        </article>

        <article className="su-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="su-stat-label">
              Camera trực tuyến <InfoTip />
            </span>
            <button
              type="button"
              className="su-more-btn"
              onClick={() => onNavigate?.('cameras')}
              aria-label="Camera"
            >
              <DotsIcon />
            </button>
          </div>
          <div className="su-stat-row">
            <span className="su-stat-num num">{kpiOnlineCam}</span>
            <span className={`su-pill ${kpiCamStatusTone} num`}>
              {kpiCamStatusLabel}
            </span>
          </div>
          <button
            type="button"
            className="su-btn sm"
            onClick={() => onNavigate?.('cameras')}
          >
            <ArrowRightIcon /> Quản lý camera
          </button>
        </article>

        <article className="su-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="su-stat-label">
              Sự kiện cần xử lý <InfoTip />
            </span>
            <button
              type="button"
              className="su-more-btn"
              onClick={() => onNavigate?.('logs')}
              aria-label="Nhật ký"
            >
              <DotsIcon />
            </button>
          </div>
          <div className="su-stat-row">
            <span className="su-stat-num num">{openAlertsCount}</span>
            <span className={`su-pill ${openAlertsCount ? 'amber' : 'mint'}`}>
              {openAlertsCount ? 'Đang chờ ca trực' : 'Đã xử lý hết'}
            </span>
          </div>
          <button
            type="button"
            className="su-btn sm"
            onClick={() => onNavigate?.('logs')}
          >
            <ArrowRightIcon /> Nhật ký kết nối
          </button>
        </article>
      </section>

      {/* Top 2 Charts */}
      <section className="su-grid-2">
        <article className="su-card">
          <div className="su-card-head">
            <div className="su-card-title-group">
              <h2 className="su-card-title">Lượt khách theo khung giờ</h2>
              <InfoTip />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {comparePrevWeek && (
                <span className="su-pill neutral">Nét đứt: Tuần trước</span>
              )}
              <button
                type="button"
                className="su-more-btn"
                onClick={() => onNavigate?.('dwell')}
                aria-label="Chi tiết thời gian lưu lại"
              >
                <DotsIcon />
              </button>
            </div>
          </div>

          <svg
            className="su-chart-svg"
            viewBox="0 0 448 202"
            role="img"
            aria-label="Biểu đồ lượt khách theo giờ"
          >
            <defs>
              <linearGradient id="slAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1F3038" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#1F3038" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[168, 134, 100, 66, 34].map((gy, idx) => (
              <g key={gy}>
                <line x1="46" y1={gy} x2="432" y2={gy} stroke="#EDF2F4" strokeWidth="1" />
                <text x="8" y={gy + 4} fill="#566770" fontSize="12" fontWeight="500">
                  {idx * 40}
                </text>
              </g>
            ))}

            {comparePrevWeek && (
              <path
                d={prevPath}
                fill="none"
                stroke="#C3D1D8"
                strokeWidth="1.8"
                strokeDasharray="4 4"
                pointerEvents="none"
              />
            )}
            <path d={areaPath} fill="url(#slAreaGrad)" pointerEvents="none" />
            <path
              d={dPath}
              fill="none"
              stroke="#1F3038"
              strokeWidth="2.3"
              strokeLinecap="round"
              pointerEvents="none"
            />
            <line
              x1={selHour.x}
              y1={selHour.y}
              x2={selHour.x}
              y2="168"
              stroke="#1F3038"
              strokeWidth="1.4"
              strokeDasharray="3 3"
              opacity="0.55"
              pointerEvents="none"
            />

            {hourlyPts.map((p, i) => (
              <g
                key={p.label}
                className="su-bar-hit"
                onClick={() => setHourlyIdx(i)}
              >
                <circle cx={p.x} cy={p.y} r="14" fill="transparent" />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={i === hourlyIdx ? 5.5 : 3.5}
                  fill="#FFFFFF"
                  stroke="#0D7480"
                  strokeWidth={i === hourlyIdx ? 2.6 : 1.6}
                />
                <text
                  x={p.x}
                  y="191"
                  textAnchor="middle"
                  fill={i === hourlyIdx ? '#1B2B33' : '#7D8E96'}
                  fontSize="12"
                  fontWeight={i === hourlyIdx ? '700' : '500'}
                >
                  {p.label}
                </text>
              </g>
            ))}

            <g transform={`translate(${hourTipX}, ${hourTipY})`} pointerEvents="none">
              <rect width={hourTipW} height="30" rx="8" fill="#1F3038" />
              <polygon
                points={`${selHour.x - hourTipX - 5},30 ${selHour.x - hourTipX + 5},30 ${
                  selHour.x - hourTipX
                },36`}
                fill="#1F3038"
              />
              <text
                x={hourTipW / 2}
                y="19"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="12.5"
                fontWeight="600"
              >
                {selHour.val} người · {selHour.label}
              </text>
            </g>
          </svg>
        </article>

        <article className="su-card">
          <div className="su-card-head">
            <div className="su-card-title-group">
              <h2 className="su-card-title">Mật độ sử dụng theo khu vực</h2>
              <InfoTip />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="su-pill teal">Cột đậm: Đỉnh ngày</span>
              <button
                type="button"
                className="su-more-btn"
                onClick={() => onNavigate?.('heatmap')}
                aria-label="Xem bản đồ mật độ"
              >
                <DotsIcon />
              </button>
            </div>
          </div>

          <svg
            className="su-chart-svg"
            viewBox="0 0 448 202"
            role="img"
            aria-label="Biểu đồ công suất khu vực"
          >
            {[168, 134, 100, 66, 34].map((gy, idx) => (
              <g key={gy}>
                <line x1="46" y1={gy} x2="432" y2={gy} stroke="#EDF2F4" strokeWidth="1" />
                <text x="6" y={gy + 4} fill="#566770" fontSize="12" fontWeight="500">
                  {idx * 25}%
                </text>
              </g>
            ))}

            {zoneBars.map((b, i) => {
              const x = 58 + i * 52;
              const h = Math.round((Math.min(100, b.val) / 100) * 132);
              const avgH = Math.round((Math.min(100, b.avg) / 100) * 132);
              const active = i === safeZoneIdx;
              return (
                <g
                  key={`${b.zone}-${i}`}
                  className="su-bar-hit"
                  onClick={() => setZoneBarIdx(i)}
                >
                  <rect
                    x={x}
                    y={168 - h}
                    width="13"
                    height={h}
                    rx="5"
                    fill={active ? '#0D7480' : '#DCE6EA'}
                  />
                  <rect
                    x={x + 17}
                    y={168 - avgH}
                    width="13"
                    height={avgH}
                    rx="5"
                    fill="#EBF1F3"
                  />
                  <text
                    x={x + 15}
                    y="191"
                    textAnchor="middle"
                    fill={active ? '#1B2B33' : '#7D8E96'}
                    fontSize="12"
                    fontWeight={active ? '700' : '500'}
                  >
                    {b.label}
                  </text>
                </g>
              );
            })}

            {(() => {
              const sel = zoneBars[safeZoneIdx] || zoneBars[0];
              const sx = 58 + safeZoneIdx * 52 + 6.5;
              const sy = 168 - Math.round((Math.min(100, sel.val) / 100) * 132);
              const tw = 152;
              const tx = Math.min(Math.max(sx - tw / 2, 44), 440 - tw);
              return (
                <g
                  transform={`translate(${tx}, ${Math.max(4, sy - 38)})`}
                  pointerEvents="none"
                >
                  <rect width={tw} height="28" rx="8" fill="#1F3038" />
                  <text
                    x={tw / 2}
                    y="18"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="12"
                    fontWeight="600"
                  >
                    {sel.zone}: {sel.val}%
                  </text>
                </g>
              );
            })()}
          </svg>
        </article>
      </section>

      {/* Hero Combo Chart */}
      <section className="su-card">
        <div className="su-card-head">
          <div className="su-card-title-group">
            <h2 className="su-card-title">
              Tổng lưu lượng hội viên &amp; lượt nhận diện AI
            </h2>
            <InfoTip />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="su-pill sky">Cột xanh: Lượt vào sàn</span>
            <span className="su-pill teal">Đường đậm: Lượt AI Re-ID</span>
            <div className="su-tabs">
              <button
                type="button"
                className={`su-tab ${comboPeriod === 'month' ? 'active' : ''}`}
                onClick={() => setComboPeriod('month')}
              >
                9 tháng
              </button>
              <button
                type="button"
                className={`su-tab ${comboPeriod === 'week' ? 'active' : ''}`}
                onClick={() => setComboPeriod('week')}
              >
                7 ngày
              </button>
            </div>
          </div>
        </div>

        <svg
          className="su-chart-svg"
          viewBox="0 0 840 272"
          role="img"
          aria-label="Biểu đồ tổng lưu lượng ra vào và nhận diện AI"
        >
          {[236, 192, 148, 104, 60].map((gy, idx) => (
            <g key={gy}>
              <line x1="50" y1={gy} x2="818" y2={gy} stroke="#EDF2F4" strokeWidth="1" />
              <text x="8" y={gy + 4} fill="#566770" fontSize="12.5" fontWeight="500">
                {comboYTicks[idx]}
              </text>
            </g>
          ))}

          {comboCoords.map((b, i) => {
            const isSel = i === safeComboIdx;
            return (
              <g
                key={b.m}
                className="su-bar-hit"
                onClick={() => setComboIdx(i)}
              >
                <rect
                  x={b.bx}
                  y={b.by}
                  width={comboBarW}
                  height={b.bh}
                  rx="8"
                  fill={isSel ? '#0D7480' : '#E3ECEF'}
                />
                <text
                  x={b.cx}
                  y="260"
                  textAnchor="middle"
                  fill={isSel ? '#1B2B33' : '#7D8E96'}
                  fontSize="12.5"
                  fontWeight={isSel ? '700' : '500'}
                >
                  {b.m}
                </text>
              </g>
            );
          })}

          <path
            d={comboSpline}
            fill="none"
            stroke="#2D5A66"
            strokeWidth="2.3"
            strokeLinecap="round"
            pointerEvents="none"
          />
          <line
            x1={peakComboLine.cx}
            y1={peakComboLine.ly}
            x2={peakComboLine.cx}
            y2={comboBaseY}
            stroke="#1F3038"
            strokeWidth="2.4"
            pointerEvents="none"
          />
          <circle
            cx={peakComboLine.cx}
            cy={peakComboLine.ly}
            r="6"
            fill="#FFFFFF"
            stroke="#1F3038"
            strokeWidth="2.6"
            pointerEvents="none"
          />

          <g
            transform={`translate(${Math.min(
              Math.max(activeComboBar.cx - 62, 48),
              700,
            )}, ${Math.max(8, activeComboBar.by - 44)})`}
            pointerEvents="none"
          >
            <rect width="134" height="34" rx="9" fill="#1F3038" />
            <polygon points="61,34 73,34 67,40" fill="#1F3038" />
            <text
              x="67"
              y="22"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="13"
              fontWeight="600"
            >
              {formatDot(activeComboBar.visits)} lượt
            </text>
          </g>

          <g
            transform={`translate(${Math.min(
              Math.max(peakComboLine.cx - 66, 48),
              700,
            )}, ${Math.max(6, peakComboLine.ly - 46)})`}
            pointerEvents="none"
          >
            <rect width="142" height="34" rx="9" fill="#1F3038" />
            <polygon points="65,34 77,34 71,40" fill="#1F3038" />
            <text
              x="71"
              y="22"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="13"
              fontWeight="600"
            >
              {formatDot(peakComboLine.aiDetections)} lượt AI
            </text>
          </g>
        </svg>
      </section>

      {/* Bottom 2-Column Operational Section */}
      <section className="su-grid-2">
        <article className="su-card">
          <div className="su-card-head">
            <div className="su-card-title-group">
              <h2 className="su-card-title">Cảnh báo &amp; sự kiện vận hành trực tiếp</h2>
              <InfoTip />
            </div>
            <div className="su-tabs">
              <button
                type="button"
                className={`su-tab ${alertFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setAlertFilter('ALL')}
              >
                Tất cả
              </button>
              <button
                type="button"
                className={`su-tab ${alertFilter === 'capacity' ? 'active' : ''}`}
                onClick={() => setAlertFilter('capacity')}
              >
                Quá tải
              </button>
              <button
                type="button"
                className={`su-tab ${alertFilter === 'device' ? 'active' : ''}`}
                onClick={() => setAlertFilter('device')}
              >
                Thiết bị
              </button>
            </div>
          </div>

          {filteredAlerts.length === 0 ? (
            <div
              style={{
                padding: '26px 16px',
                textAlign: 'center',
                color: 'var(--sl-ink-muted)',
                fontSize: 14,
              }}
            >
              {hasFullBackendOutage && !isPreviewMode
                ? 'Đang chờ kết nối Backend (cổng 3500) để đồng bộ cảnh báo thật.'
                : 'Chưa có cảnh báo vượt ngưỡng hoặc lỗi thiết bị trong nhóm lọc này.'}
            </div>
          ) : (
            <div className="su-list-stack">
              {filteredAlerts.map((al) => (
                <div
                  key={al.id}
                  className="su-feed-row"
                  style={{ opacity: al.resolved ? 0.65 : 1 }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                        marginBottom: 3,
                      }}
                    >
                      <span className={`su-pill ${al.resolved ? 'neutral' : al.level}`}>
                        {al.camId}
                      </span>
                      <strong style={{ fontSize: 14.5, color: 'var(--sl-ink-title)' }}>
                        {al.title}
                      </strong>
                    </div>
                    <div style={{ fontSize: 13.5, color: 'var(--sl-ink-body)' }}>
                      {al.desc}
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        color: 'var(--sl-ink-muted)',
                        marginTop: 4,
                      }}
                    >
                      {al.time}
                    </div>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      flexShrink: 0,
                    }}
                  >
                    <button
                      type="button"
                      className="su-btn xs"
                      onClick={() => onNavigate?.(al.target)}
                    >
                      Mở
                    </button>
                    {!al.resolved ? (
                      <button
                        type="button"
                        className="su-btn xs"
                        onClick={() => {
                          setResolvedAlertIds((prev) => [...prev, al.id]);
                          onNotify?.(`Đã xác nhận xử lý cảnh báo ${al.camId}`);
                        }}
                      >
                        Đã xử lý
                      </button>
                    ) : (
                      <span
                        style={{
                          fontSize: 12.5,
                          color: 'var(--sl-mint-ink)',
                          fontWeight: 600,
                          textAlign: 'center',
                        }}
                      >
                        ✓ Xong
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="su-card">
          <div className="su-card-head">
            <div className="su-card-title-group">
              <h2 className="su-card-title">Trạng thái sức chứa trực tiếp theo khu vực</h2>
              <InfoTip />
            </div>
            <button
              type="button"
              className="su-btn xs"
              onClick={() => onNavigate?.('zones')}
            >
              Chỉnh ngưỡng vùng
            </button>
          </div>

          {capacityRows.length === 0 ? (
            <div
              style={{
                padding: '26px 16px',
                textAlign: 'center',
                color: 'var(--sl-ink-muted)',
                fontSize: 14,
              }}
            >
              <div style={{ marginBottom: 12 }}>
                Chưa có vùng quan sát nào đang đồng bộ từ máy chủ Backend.
              </div>
              <button
                type="button"
                className="su-btn sm primary"
                onClick={() => onNavigate?.('zones')}
              >
                + Thiết lập vùng quan sát
              </button>
            </div>
          ) : (
            <div className="su-list-stack">
              {capacityRows.map((row) => {
                const barColor = row.pct >= 80 ? '#0D7480' : '#156245';
                return (
                  <div
                    key={row.id}
                    style={{
                      padding: '11px 13px',
                      borderRadius: 12,
                      background: 'var(--sl-bg-muted)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 7,
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: 14.5 }}>{row.name}</strong>
                        <span
                          style={{
                            fontSize: 13,
                            color: 'var(--sl-ink-muted)',
                            marginLeft: 6,
                          }}
                        >
                          {row.sub}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          className="num"
                          style={{ fontSize: 13.5, fontWeight: 600 }}
                        >
                          {row.people}/{row.capacity} người ({row.pct}%)
                        </span>
                        <button
                          type="button"
                          className="su-btn xs"
                          onClick={() => onNavigate?.('cameras')}
                        >
                          Live
                        </button>
                      </div>
                    </div>
                    <div className="su-soft-track">
                      <div
                        className="su-soft-fill"
                        style={{
                          width: `${Math.min(100, row.pct)}%`,
                          background: barColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
