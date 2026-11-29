import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchCameras } from '@/store/thunks/camera.thunk';
import { downloadCsvFile, DEMO_CSV_EXPORTS } from '@/utils/csv';
import {
  getCameraStatusMeta,
  isCameraAiActive,
  isCameraAttentionNeeded,
  isCameraOnline,
} from '@/utils/cameraStatus';
import {
  INITIAL_PREVIEW_LOGS,
  PREVIEW_CAMERAS,
  PreviewLogEntry,
} from '@/data/previewData';

interface ConnectionLogsStudioProps {
  onNotify?: (message: string) => void;
  eyebrowText?: string;
}

export interface ConnectionLogItem {
  id: string;
  time: string;
  source: string;
  title: string;
  detail: string;
  levelLabel: string;
  levelTone: 'good' | 'warn' | 'bad';
}

export default function ConnectionLogsStudio({
  onNotify,
}: ConnectionLogsStudioProps): React.JSX.Element {
  const dispatch = useAppDispatch();
  const { items: cameras = [] } = useAppSelector((state) => state.camera);

  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<
    'ALL' | 'ERROR' | 'WARN' | 'INFO'
  >('ALL');
  const [camFilter, setCamFilter] = useState<string>('ALL');
  const [expandedLogId, setExpandedLogId] = useState<string | null>('LOG-01');
  const [previewLogs, setPreviewLogs] =
    useState<PreviewLogEntry[]>(INITIAL_PREVIEW_LOGS);

  const loadCameraLogs = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      await dispatch(fetchCameras({ page: 1, limit: 100 })).unwrap();
    } catch {
      setLoadError('Backend cổng 3500 đang ngoại tuyến.');
    } finally {
      setLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    loadCameraLogs();
  }, [loadCameraLogs]);

  const isPreview = Boolean(loadError) && cameras.length === 0;
  const activeCams = isPreview ? PREVIEW_CAMERAS : cameras;

  const onlineCameras = activeCams.filter((c) => isCameraOnline(c)).length;
  const openIssues = activeCams.filter((c) => isCameraAttentionNeeded(c)).length;
  const aiActiveCount = activeCams.filter((c) => isCameraAiActive(c)).length;

  const normalizedLogs: PreviewLogEntry[] = useMemo(() => {
    if (isPreview) return previewLogs;
    return cameras.map((cam) => {
      const statusMeta = getCameraStatusMeta(cam.status);
      const level: 'ERROR' | 'WARN' | 'INFO' =
        cam.status === 'ERROR'
          ? 'ERROR'
          : cam.status === 'RECONNECTING' || cam.status === 'STARTING'
          ? 'WARN'
          : 'INFO';
      return {
        id: `cam-log-${cam._id}`,
        time: cam.updated_at
          ? new Date(cam.updated_at).toLocaleTimeString('vi-VN')
          : '—',
        camId: cam.camera_code || cam._id,
        camName: cam.name,
        level,
        msg: `Trạng thái: ${statusMeta.label}${
          isCameraAiActive(cam)
            ? ` (AI PID ${cam.ai_process_info?.process_id})`
            : ''
        }`,
        detail:
          cam.last_error_message ||
          `Nguồn ${cam.stream_source_type || 'RTSP'} · ${
            cam.codec || 'H264'
          } · ${cam.fps || 30} FPS (${cam.location_id || 'Chưa gán'}).`,
      };
    });
  }, [isPreview, previewLogs, cameras]);

  const filteredLogs = useMemo(() => {
    return normalizedLogs.filter((l) => {
      const mS = severityFilter === 'ALL' || l.level === severityFilter;
      const mC = camFilter === 'ALL' || l.camId === camFilter;
      return mS && mC;
    });
  }, [normalizedLogs, severityFilter, camFilter]);

  const handleRunDiagnostics = () => {
    if (isPreview) {
      const id = `LOG-0${previewLogs.length + 1}`;
      setPreviewLogs((prev) => [
        {
          id,
          time: 'Vừa xong',
          camId: 'ALL',
          camName: 'Toàn cụm Camera',
          level: 'INFO',
          msg: `Hoàn tất kiểm tra chủ động ${activeCams.length} nguồn phát`,
          detail: `${onlineCameras}/${activeCams.length} camera trả frame hợp lệ dưới 120ms · Mật khẩu RTSP đã được che tự động trên toàn bộ gói tin.`,
        },
        ...prev,
      ]);
      setExpandedLogId(id);
      onNotify?.(`Đã chạy chẩn đoán toàn bộ ${activeCams.length} nguồn camera.`);
      return;
    }
    loadCameraLogs();
    onNotify?.('Đã làm mới chẩn đoán trạng thái từ máy chủ Backend.');
  };

  const handleDownloadCsv = () => {
    if (!isPreview && normalizedLogs.length > 0) {
      const header = 'Thời gian,Camera,Tên,Mức độ,Thông điệp,Chi tiết\n';
      const body = normalizedLogs
        .map(
          (l) =>
            `"${l.time}","${l.camId}","${l.camName.replace(/"/g, '""')}",${
              l.level
            },"${l.msg.replace(/"/g, '""')}","${l.detail.replace(/"/g, '""')}"`,
        )
        .join('\n');
      downloadCsvFile('nhat-ky-ket-noi-camera.csv', `${header}${body}`);
      onNotify?.('Đã tải CSV nhật ký kết nối camera.');
      return;
    }
    downloadCsvFile('nhat-ky-ket-noi-spacelens.csv', DEMO_CSV_EXPORTS.logs);
    onNotify?.('Đã xuất CSV nhật ký kết nối.');
  };

  return (
    <div className="su-page-stack">
      <section className="su-grid-4">
        <article className="su-card" style={{ padding: '18px 20px' }}>
          <span className="su-stat-label">Uptime toàn cụm 24h</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              {activeCams.length > 0
                ? `${Math.round((onlineCameras / activeCams.length) * 100)}%`
                : '98,4%'}
            </span>
            <span className="su-pill mint num">
              {onlineCameras}/{activeCams.length} cam
            </span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 20px' }}>
          <span className="su-stat-label">Độ trễ đọc frame TB</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              104ms
            </span>
            <span className="su-pill sky">CAP_FFMPEG</span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 20px' }}>
          <span className="su-stat-label">Luồng cần kiểm tra</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              {openIssues}
            </span>
            <span className={`su-pill ${openIssues ? 'coral' : 'mint'}`}>
              {openIssues ? 'Cần xử lý' : 'Ổn định'}
            </span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 20px' }}>
          <span className="su-stat-label">AI Worker hoạt động</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              {aiActiveCount} luồng
            </span>
            <span className="su-pill teal">Đồng bộ PID</span>
          </div>
        </article>
      </section>

      <section className="su-card">
        <div className="su-card-head">
          <h2 className="su-card-title">
            Biểu đồ Uptime 24 giờ theo từng Camera
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="su-btn sm"
              disabled={loading}
              onClick={loadCameraLogs}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Làm mới
            </button>
            <button
              type="button"
              className="su-btn sm"
              onClick={handleDownloadCsv}
            >
              → Xuất CSV
            </button>
            <button
              type="button"
              className="su-btn sm primary"
              onClick={handleRunDiagnostics}
            >
              Chẩn đoán toàn bộ nguồn phát
            </button>
          </div>
        </div>

        <div className="su-list-stack">
          {activeCams.map((cam) => {
            const strip: number[] =
              (cam as any).uptime24h ||
              Array.from({ length: 24 }, (_, idx) =>
                cam.status === 'ERROR' && idx >= 21 ? 0 : 1,
              );
            const okCount = strip.filter((u) => u === 1).length;
            const upPct = Math.round((okCount / 24) * 100);

            return (
              <div
                key={cam._id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: 'var(--sl-bg-muted)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 14,
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <div>
                    <strong>{cam.name}</strong>{' '}
                    <span
                      className="mono"
                      style={{ color: 'var(--sl-ink-muted)', fontSize: 13 }}
                    >
                      ({cam.camera_code} · {cam.stream_source_type || 'RTSP'})
                    </span>
                  </div>
                  <span
                    className={`su-pill ${
                      cam.status === 'ERROR' ? 'coral' : 'mint'
                    } num`}
                  >
                    {upPct}% uptime
                  </span>
                </div>

                <div
                  className="su-uptime-strip"
                  title="24 giờ gần nhất (mỗi vạch = 1 giờ)"
                >
                  {strip.map((v, hr) => {
                    const clr =
                      v === 1 ? '#156245' : v === 2 ? '#D97706' : '#A3271B';
                    return (
                      <span
                        key={hr}
                        className="su-uptime-seg"
                        style={{ background: clr }}
                        title={`${String(hr).padStart(2, '0')}:00 — ${
                          v === 1
                            ? 'Ổn định'
                            : v === 2
                            ? 'Dao động FPS'
                            : 'Mất kết nối'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="su-card">
        <div className="su-card-head">
          <h2 className="su-card-title">
            Nhật ký kết nối &amp; đồng bộ kỹ thuật (Nhấp để bung chi tiết)
          </h2>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <div className="su-tabs">
              {(['ALL', 'ERROR', 'WARN', 'INFO'] as const).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  className={`su-tab ${severityFilter === lv ? 'active' : ''}`}
                  onClick={() => setSeverityFilter(lv)}
                >
                  {lv === 'ALL' ? 'Tất cả' : lv}
                </button>
              ))}
            </div>

            <select
              className="su-select"
              style={{ height: 33, fontSize: 13.5 }}
              aria-label="Lọc camera nhật ký"
              value={camFilter}
              onChange={(e) => setCamFilter(e.target.value)}
            >
              <option value="ALL">Mọi camera</option>
              {activeCams.map((c) => (
                <option key={c._id} value={c.camera_code}>
                  {c.camera_code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="su-list-stack">
          {filteredLogs.map((l) => {
            const pillCls =
              l.level === 'ERROR'
                ? 'coral'
                : l.level === 'WARN'
                ? 'amber'
                : 'mint';
            const expanded = expandedLogId === l.id;

            return (
              <div
                key={l.id}
                className="su-feed-row"
                style={{ flexDirection: 'column', cursor: 'pointer' }}
                onClick={() => setExpandedLogId(expanded ? null : l.id)}
              >
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span className={`su-pill ${pillCls}`}>{l.level}</span>
                    <span
                      className="mono"
                      style={{ fontSize: 13, color: 'var(--sl-ink-muted)' }}
                    >
                      {l.time}
                    </span>
                    <strong>
                      {l.camId} · {l.camName}
                    </strong>
                    <span style={{ color: 'var(--sl-ink-body)' }}>{l.msg}</span>
                  </div>
                  <span
                    style={{
                      fontSize: 13,
                      color: 'var(--sl-teal)',
                      fontWeight: 600,
                    }}
                  >
                    {expanded ? 'Thu gọn ▲' : 'Chi tiết ▼'}
                  </span>
                </div>

                {expanded && (
                  <div
                    className="mono"
                    style={{
                      marginTop: 8,
                      padding: '10px 12px',
                      borderRadius: 9,
                      background: 'var(--sl-bg-card)',
                      border: '1px solid var(--sl-border)',
                      fontSize: 13,
                      color: 'var(--sl-ink-body)',
                      width: '100%',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {l.detail}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
