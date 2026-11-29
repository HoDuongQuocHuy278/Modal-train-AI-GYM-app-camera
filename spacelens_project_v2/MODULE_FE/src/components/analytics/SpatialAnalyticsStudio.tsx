import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAppSelector, useAppDispatch } from '@/store';
import { fetchCameras } from '@/store/thunks/camera.thunk';
import { fetchZonesByCamera } from '@/services/zoneService';
import { fetchPersons } from '@/services/personService';
import { Zone } from '@/types/zone.types';
import { PersonProfile } from '@/types/person.types';
import { getPolygonCenter } from '@/utils/geometry';
import { downloadCsvFile, DEMO_CSV_EXPORTS } from '@/utils/csv';
import { computeDashboardMetrics } from '@/utils/dashboardMetrics';
import { FLOOR_PLANS, PREVIEW_CAMERAS } from '@/data/previewData';

interface SpatialAnalyticsStudioProps {
  initialCameraId?: string;
  onNavigateToZones?: (cameraId: string) => void;
  onNotify?: (message: string) => void;
  eyebrowText?: string;
}

const HOUR_CURVE: Record<number, number> = {
  6: 0.45,
  7: 0.58,
  8: 0.72,
  9: 0.66,
  10: 0.54,
  11: 0.48,
  12: 0.52,
  13: 0.5,
  14: 0.6,
  15: 0.7,
  16: 0.82,
  17: 0.94,
  18: 1.0,
  19: 0.96,
  20: 0.8,
  21: 0.56,
};

export default function SpatialAnalyticsStudio({
  initialCameraId,
  onNavigateToZones,
  onNotify,
}: SpatialAnalyticsStudioProps): React.JSX.Element {
  const dispatch = useAppDispatch();
  const { items: cameras = [] } = useAppSelector((state) => state.camera);

  const [mode, setMode] = useState<'FLOOR_MAP' | 'CAMERA_AI'>('FLOOR_MAP');
  const [heatFloor, setHeatFloor] = useState<'L1' | 'L2' | 'B1'>('L1');
  const [heatLayer, setHeatLayer] = useState<'density' | 'fov' | 'dwell'>('density');
  const [heatHour, setHeatHour] = useState<number>(18);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('R-L1-A');

  const [selectedCameraId, setSelectedCameraId] = useState<string>(
    initialCameraId || '',
  );
  const [zones, setZones] = useState<Zone[]>([]);
  const [allZones, setAllZones] = useState<Zone[]>([]);
  const [persons, setPersons] = useState<PersonProfile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [backendError, setBackendError] = useState<string | null>(null);

  useEffect(() => {
    if (initialCameraId) {
      setSelectedCameraId(initialCameraId);
      setMode('CAMERA_AI');
    }
  }, [initialCameraId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setBackendError(null);
    const [camRes, zoneRes, personRes] = await Promise.allSettled([
      dispatch(fetchCameras({ page: 1, limit: 100 })).unwrap(),
      fetchZonesByCamera(),
      fetchPersons(),
    ]);

    if (camRes.status === 'rejected') {
      setBackendError('Backend cổng 3500 đang ngoại tuyến.');
    }
    setAllZones(
      zoneRes.status === 'fulfilled' && Array.isArray(zoneRes.value)
        ? zoneRes.value
        : [],
    );
    setPersons(
      personRes.status === 'fulfilled' && Array.isArray(personRes.value)
        ? personRes.value
        : [],
    );
    setLoading(false);
  }, [dispatch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeCamera = useMemo(() => {
    if (!cameras.length) return null;
    return (
      cameras.find(
        (c) => c._id === selectedCameraId || c.camera_code === selectedCameraId,
      ) || cameras[0]
    );
  }, [cameras, selectedCameraId]);

  useEffect(() => {
    if (!activeCamera) {
      setZones([]);
      return;
    }
    const camCode = activeCamera.camera_code || activeCamera._id;
    fetchZonesByCamera(camCode)
      .then((data) => setZones(Array.isArray(data) ? data : []))
      .catch(() => setZones([]));
  }, [activeCamera]);

  const metrics = useMemo(
    () => computeDashboardMetrics(cameras, allZones, persons),
    [cameras, allZones, persons],
  );

  const floor = FLOOR_PLANS[heatFloor] || FLOOR_PLANS.L1;
  const factor = HOUR_CURVE[heatHour] || 0.75;
  const roomsComputed = useMemo(
    () =>
      floor.rooms.map((r) => {
        const count = Math.min(r.cap, Math.max(2, Math.round(r.baseCount * factor)));
        const pct = Math.round((count / r.cap) * 100);
        return { ...r, count, pct };
      }),
    [floor.rooms, factor],
  );

  const selRoom =
    roomsComputed.find((r) => r.id === selectedRoomId) || roomsComputed[0];
  const camPool = cameras.length > 0 ? cameras : PREVIEW_CAMERAS;
  const linkedCam =
    camPool.find((c) => c.camera_code === selRoom.camId) || camPool[0];

  const handleExportCsv = () => {
    if (metrics.zoneRows.length > 0) {
      const header = 'Vùng,Camera,Hiện diện,Sức chứa,Tỷ lệ (%)\n';
      const body = metrics.zoneRows
        .map(
          (row) =>
            `"${row.name.replace(/"/g, '""')}",${row.cameraId},${row.present},${row.capacity},${row.usagePercent}`,
        )
        .join('\n');
      downloadCsvFile('heatmap-mat-do-thuc-te.csv', `${header}${body}`);
      onNotify?.('Đã tải CSV dữ liệu mật độ theo vùng từ máy chủ.');
      return;
    }
    downloadCsvFile('heatmap-mat-do-spacelens.csv', DEMO_CSV_EXPORTS.dashboard);
    onNotify?.('Đã xuất CSV mật độ theo khu vực.');
  };

  return (
    <div className="su-page-stack">
      <section className="su-filter-bar">
        <div className="su-filter-left">
          <div className="su-tabs" role="group" aria-label="Chế độ xem mật độ">
            <button
              type="button"
              className={`su-tab ${mode === 'FLOOR_MAP' ? 'active' : ''}`}
              onClick={() => setMode('FLOOR_MAP')}
            >
              Mặt bằng nhiệt 3 tầng
            </button>
            <button
              type="button"
              className={`su-tab ${mode === 'CAMERA_AI' ? 'active' : ''}`}
              onClick={() => setMode('CAMERA_AI')}
            >
              Góc nhìn Camera AI ({zones.length} vùng)
            </button>
          </div>

          {mode === 'FLOOR_MAP' ? (
            <>
              <div className="su-tabs" role="group" aria-label="Chọn tầng">
                {(['L1', 'L2', 'B1'] as const).map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    className={`su-tab ${heatFloor === fk ? 'active' : ''}`}
                    onClick={() => {
                      setHeatFloor(fk);
                      setSelectedRoomId(FLOOR_PLANS[fk].rooms[0].id);
                    }}
                  >
                    Tầng {fk}
                  </button>
                ))}
              </div>

              <div className="su-tabs" role="group" aria-label="Lớp hiển thị">
                <button
                  type="button"
                  className={`su-tab ${heatLayer === 'density' ? 'active' : ''}`}
                  onClick={() => setHeatLayer('density')}
                >
                  Nhiệt mật độ
                </button>
                <button
                  type="button"
                  className={`su-tab ${heatLayer === 'fov' ? 'active' : ''}`}
                  onClick={() => setHeatLayer('fov')}
                >
                  Góc phủ Camera
                </button>
                <button
                  type="button"
                  className={`su-tab ${heatLayer === 'dwell' ? 'active' : ''}`}
                  onClick={() => setHeatLayer('dwell')}
                >
                  Điểm lưu lại lâu
                </button>
              </div>
            </>
          ) : (
            cameras.length > 0 && (
              <select
                className="su-select"
                aria-label="Chọn camera xem mật độ"
                value={activeCamera?._id || ''}
                onChange={(e) => setSelectedCameraId(e.target.value)}
              >
                {cameras.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.camera_code} · {c.name}
                  </option>
                ))}
              </select>
            )
          )}
        </div>

        <div className="su-filter-right">
          {mode === 'FLOOR_MAP' && (
            <>
              <span
                className="num"
                style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--sl-ink-body)' }}
              >
                Khung giờ:{' '}
                <strong>{String(heatHour).padStart(2, '0')}:00</strong>
              </span>
              <input
                type="range"
                min={6}
                max={21}
                step={1}
                value={heatHour}
                className="su-range"
                style={{ width: 140 }}
                aria-label="Tua khung giờ mật độ"
                onChange={(e) => setHeatHour(Number(e.target.value))}
              />
              <button
                type="button"
                className="su-btn xs"
                onClick={() => setHeatHour(18)}
              >
                Đỉnh 18:00
              </button>
            </>
          )}
          <button
            type="button"
            className="su-btn sm"
            disabled={loading}
            onClick={loadData}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Làm mới
          </button>
          <button type="button" className="su-btn sm" onClick={handleExportCsv}>
            Xuất CSV
          </button>
        </div>
      </section>

      {mode === 'FLOOR_MAP' ? (
        <section className="su-split-main-side">
          <article className="su-card">
            <div className="su-card-head">
              <div className="su-card-title-group">
                <h2 className="su-card-title">{floor.title}</h2>
              </div>
              <span className="su-pill teal num">
                Lúc {String(heatHour).padStart(2, '0')}:00 · Nhấp vào phòng để xem chi tiết
              </span>
            </div>

            <svg
              className="su-chart-svg"
              viewBox="0 0 600 330"
              role="img"
              aria-label="Mặt bằng nhiệt không gian"
            >
              <defs>
                {roomsComputed.map((r, idx) => (
                  <clipPath key={r.id} id={`slClipRoom${idx}`}>
                    <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="14" />
                  </clipPath>
                ))}
                <radialGradient id="slGradHot">
                  <stop offset="0%" stopColor="#0D7480" stopOpacity="0.54" />
                  <stop offset="100%" stopColor="#0D7480" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="slGradMid">
                  <stop offset="0%" stopColor="#0D7480" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="#0D7480" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="slGradCool">
                  <stop offset="0%" stopColor="#156245" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="#156245" stopOpacity="0" />
                </radialGradient>
              </defs>

              {roomsComputed.map((r, idx) => {
                const isSel = r.id === selRoom.id;
                const gradId =
                  r.pct >= 75
                    ? 'slGradHot'
                    : r.pct >= 55
                    ? 'slGradMid'
                    : 'slGradCool';
                const radius = Math.round(68 + (r.pct / 100) * 62);
                const cx = Math.round(r.x + r.w * 0.52);
                const cy = Math.round(r.y + r.h * 0.58);

                return (
                  <g
                    key={r.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedRoomId(r.id)}
                  >
                    <rect
                      x={r.x}
                      y={r.y}
                      width={r.w}
                      height={r.h}
                      rx="14"
                      fill={isSel ? '#FFFFFF' : '#F6F9FA'}
                      stroke={isSel ? '#0D7480' : '#DCE6EA'}
                      strokeWidth={isSel ? 2.4 : 1.3}
                    />
                    <g clipPath={`url(#slClipRoom${idx})`}>
                      {heatLayer === 'fov' ? (
                        <polygon
                          points={`${r.x + 18},${r.y + 20} ${r.x + r.w - 14},${
                            r.y + 34
                          } ${r.x + r.w - 24},${r.y + r.h - 14} ${r.x + 42},${
                            r.y + r.h - 18
                          }`}
                          fill="rgba(13,116,128,0.18)"
                          stroke="#0D7480"
                          strokeWidth="1.5"
                          strokeDasharray="5 4"
                        />
                      ) : (
                        <circle cx={cx} cy={cy} r={radius} fill={`url(#${gradId})`} />
                      )}
                      {heatLayer === 'dwell' && (
                        <circle
                          cx={cx - 24}
                          cy={cy + 8}
                          r="18"
                          fill="rgba(217,119,6,0.24)"
                          stroke="#844F00"
                          strokeDasharray="3 3"
                        />
                      )}
                    </g>
                    <text
                      x={r.x + 16}
                      y={r.y + 28}
                      fill="#1B2B33"
                      fontSize="13"
                      fontWeight="600"
                    >
                      {r.name}
                    </text>
                    <text
                      x={r.x + 16}
                      y={r.y + 46}
                      fill="#566770"
                      fontSize="12.5"
                      fontWeight="500"
                    >
                      {r.camId} · TB {r.dwell} phút
                    </text>
                    <rect
                      x={r.x + r.w - 108}
                      y={r.y + 12}
                      width="94"
                      height="26"
                      rx="8"
                      fill="#1F3038"
                    />
                    <text
                      x={r.x + r.w - 61}
                      y={r.y + 29}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="12"
                      fontWeight="600"
                    >
                      {r.count}/{r.cap} · {r.pct}%
                    </text>
                  </g>
                );
              })}
            </svg>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 14,
                flexWrap: 'wrap',
                gap: 10,
                fontSize: 13,
                color: 'var(--sl-ink-muted)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <span>
                  <i
                    style={{
                      display: 'inline-block',
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: '#156245',
                      marginRight: 5,
                    }}
                  />
                  Thông thoáng (&lt;55%)
                </span>
                <span>
                  <i
                    style={{
                      display: 'inline-block',
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: '#0D7480',
                      opacity: 0.65,
                      marginRight: 5,
                    }}
                  />
                  Ổn định (55–74%)
                </span>
                <span>
                  <i
                    style={{
                      display: 'inline-block',
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: '#0D7480',
                      marginRight: 5,
                    }}
                  />
                  Mật độ cao (&ge;75%)
                </span>
              </div>
              <span>
                Tổng tầng {heatFloor}:{' '}
                <strong className="num" style={{ color: 'var(--sl-ink-strong)' }}>
                  {roomsComputed.reduce((s, r) => s + r.count, 0)} người
                </strong>
              </span>
            </div>
          </article>

          <aside
            className="su-card"
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div className="su-card-head" style={{ marginBottom: 0 }}>
              <h2 className="su-card-title">{selRoom.name}</h2>
              <span className={`su-pill ${selRoom.pct >= 75 ? 'teal' : 'mint'} num`}>
                {selRoom.pct}% sức chứa
              </span>
            </div>

            <div className="su-grid-2" style={{ gap: 10 }}>
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--sl-bg-muted)',
                }}
              >
                <div style={{ fontSize: 13, color: 'var(--sl-ink-muted)' }}>
                  Hiện diện lúc {String(heatHour).padStart(2, '0')}:00
                </div>
                <div
                  className="num"
                  style={{ fontSize: 24, fontWeight: 600, marginTop: 2 }}
                >
                  {selRoom.count}{' '}
                  <small style={{ fontSize: 14, color: 'var(--sl-ink-muted)' }}>
                    / {selRoom.cap}
                  </small>
                </div>
              </div>
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--sl-bg-muted)',
                }}
              >
                <div style={{ fontSize: 13, color: 'var(--sl-ink-muted)' }}>
                  Thời gian lưu lại TB
                </div>
                <div
                  className="num"
                  style={{ fontSize: 24, fontWeight: 600, marginTop: 2 }}
                >
                  {selRoom.dwell}{' '}
                  <small style={{ fontSize: 14, color: 'var(--sl-ink-muted)' }}>
                    phút
                  </small>
                </div>
              </div>
            </div>

            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 13.5,
                  marginBottom: 6,
                }}
              >
                <span style={{ color: 'var(--sl-ink-body)', fontWeight: 600 }}>
                  Camera phụ trách: {linkedCam?.camera_code || selRoom.camId}
                </span>
                <span
                  className={`su-pill ${
                    linkedCam?.status === 'ERROR' ? 'coral' : 'mint'
                  }`}
                >
                  {linkedCam?.status === 'ERROR'
                    ? 'Mất RTSP'
                    : `${linkedCam?.fps || 30} FPS`}
                </span>
              </div>
              <div className="su-soft-track">
                <div
                  className="su-soft-fill"
                  style={{
                    width: `${selRoom.pct}%`,
                    background: '#0D7480',
                  }}
                />
              </div>
            </div>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: 'var(--sl-teal-pastel)',
                color: 'var(--sl-ink-title)',
                fontSize: 13.5,
                lineHeight: 1.55,
              }}
            >
              <strong>Gợi ý vận hành:</strong> {selRoom.tip}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="su-btn sm"
                style={{ flex: 1 }}
                onClick={() => setMode('CAMERA_AI')}
              >
                Góc nhìn Camera
              </button>
              {onNavigateToZones && (
                <button
                  type="button"
                  className="su-btn sm primary"
                  style={{ flex: 1 }}
                  onClick={() => onNavigateToZones(linkedCam?._id || selRoom.camId)}
                >
                  → Chỉnh vùng AI
                </button>
              )}
            </div>
          </aside>
        </section>
      ) : (
        /* REAL CAMERA AI POLYGON OVERLAY VIEW */
        <section className="su-split-main-side">
          <article className="su-card">
            <div className="su-card-head">
              <div>
                <h2 className="su-card-title">
                  {activeCamera
                    ? `${activeCamera.camera_code} · ${activeCamera.name}`
                    : 'Góc nhìn Camera AI thực tế'}
                </h2>
                <div className="su-card-desc">
                  Đa giác vùng quan sát và số người hiện diện lấy trực tiếp từ Backend (`/zones`, `/persons`).
                </div>
              </div>
              {onNavigateToZones && (
                <button
                  type="button"
                  className="su-btn sm primary"
                  onClick={() => onNavigateToZones(activeCamera?._id || '')}
                >
                  Chỉnh vùng AI ↗
                </button>
              )}
            </div>

            {!activeCamera ? (
              <div style={{ padding: '36px 16px', textAlign: 'center', color: 'var(--sl-ink-muted)' }}>
                {backendError
                  ? 'Chưa kết nối được máy chủ Backend (cổng 3500) để tải khung hình camera thật.'
                  : 'Chưa có camera nào được đăng ký trên máy chủ.'}
              </div>
            ) : (
              <div className="su-cam-stage" style={{ aspectRatio: '16 / 9' }}>
                <img
                  src={activeCamera.snapshot_url || '/camera-reference.png'}
                  alt={activeCamera.name}
                />
                <svg
                  viewBox="0 0 1600 900"
                  preserveAspectRatio="xMidYMid meet"
                  style={{ position: 'absolute', inset: 0 }}
                >
                  {zones.map((z, idx) => {
                    const pts = z.points
                      .map(
                        (p) =>
                          `${Math.round(p[0] * 1600)},${Math.round(p[1] * 900)}`,
                      )
                      .join(' ');
                    const c = getPolygonCenter(z.points);
                    return (
                      <g key={z.id || z._id || idx}>
                        <polygon
                          points={pts}
                          fill="rgba(13, 116, 128, 0.22)"
                          stroke={z.color || '#0D7480'}
                          strokeWidth="3"
                        />
                        <rect
                          x={Math.round(c[0] * 1600) - 90}
                          y={Math.round(c[1] * 900) - 20}
                          width="180"
                          height="40"
                          rx="8"
                          fill="#1F3038"
                        />
                        <text
                          x={Math.round(c[0] * 1600)}
                          y={Math.round(c[1] * 900) + 5}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="13"
                          fontWeight="600"
                        >
                          {z.name}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </article>

          <aside className="su-card">
            <div className="su-card-head">
              <h2 className="su-card-title">Thứ tự ưu tiên vùng thực tế</h2>
            </div>
            {metrics.zoneRows.length === 0 ? (
              <div style={{ color: 'var(--sl-ink-muted)', fontSize: 14 }}>
                Chưa có vùng quan sát thực tế nào từ Backend. Bạn có thể xem tab{' '}
                <strong>Mặt bằng nhiệt 3 tầng</strong> hoặc mở Thiết lập vùng để tạo mới.
              </div>
            ) : (
              <div className="su-list-stack">
                {metrics.zoneRows.map((row) => (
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
                        justifyContent: 'space-between',
                        fontSize: 14,
                        marginBottom: 6,
                      }}
                    >
                      <strong>{row.name}</strong>
                      <span className="num">
                        {row.present}/{row.capacity} ({row.usagePercent}%)
                      </span>
                    </div>
                    <div className="su-soft-track">
                      <div
                        className="su-soft-fill"
                        style={{
                          width: `${row.usagePercent}%`,
                          background: '#0D7480',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </section>
      )}
    </div>
  );
}
