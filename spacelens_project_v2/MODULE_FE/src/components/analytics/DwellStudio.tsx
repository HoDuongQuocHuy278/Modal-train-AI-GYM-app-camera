import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { fetchPersons } from '@/services/personService';
import { PersonProfile } from '@/types/person.types';
import { computeDwellStats } from '@/utils/dashboardMetrics';
import { downloadCsvFile, DEMO_CSV_EXPORTS } from '@/utils/csv';
import PersonDetailModal from '@/components/person/PersonDetailModal';
import { PREVIEW_PERSONS } from '@/data/previewData';

interface DwellStudioProps {
  onNotify?: (message: string) => void;
  eyebrowText?: string;
}

const PREVIEW_BUCKETS = [
  { label: '<15p', count: 142 },
  { label: '15-30p', count: 298 },
  { label: '30-45p', count: 386 },
  { label: '45-60p', count: 264 },
  { label: '60-90p', count: 118 },
  { label: '>90p', count: 40 },
];

export default function DwellStudio({
  onNotify,
}: DwellStudioProps): React.JSX.Element {
  const [persons, setPersons] = useState<PersonProfile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dwellBarIdx, setDwellBarIdx] = useState<number>(2);
  const [selectedPerson, setSelectedPerson] = useState<PersonProfile | null>(null);

  const loadPersons = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchPersons();
      setPersons(Array.isArray(data) ? data : []);
    } catch {
      setPersons([]);
      setLoadError('Backend cổng 3500 đang ngoại tuyến — hiển thị mẫu thời lượng tham chiếu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPersons();
  }, [loadPersons]);

  const isPreview = Boolean(loadError) && persons.length === 0;
  const activePersons = isPreview ? PREVIEW_PERSONS : persons;
  const dwellStats = useMemo(() => computeDwellStats(activePersons), [activePersons]);

  const histogramBuckets = useMemo(() => {
    if (!isPreview && dwellStats.sampleCount > 0) {
      return dwellStats.buckets.map((b) => ({
        label: b.label.replace(' phút', 'p'),
        count: b.count,
      }));
    }
    return PREVIEW_BUCKETS;
  }, [isPreview, dwellStats]);

  const safeIdx = Math.min(dwellBarIdx, Math.max(0, histogramBuckets.length - 1));
  const selBucket = histogramBuckets[safeIdx] || histogramBuckets[0];
  const maxBar = Math.max(10, ...histogramBuckets.map((b) => b.count));

  const overDwellCount = activePersons.filter(
    (p) => (p.total_dwell_seconds || 0) >= 45 * 60,
  ).length;

  const handleDownloadCsv = () => {
    if (!isPreview && dwellStats.sampleCount > 0) {
      const header = 'Nhóm thời lượng,Số hồ sơ,Tỷ lệ (%)\n';
      const body = dwellStats.buckets
        .map((b) => `"${b.label}",${b.count},${b.percent}`)
        .join('\n');
      downloadCsvFile('thoi-gian-luu-lai-thuc-te.csv', `${header}${body}`);
      onNotify?.('Đã tải CSV phân bố thời gian lưu lại từ dữ liệu thực.');
      return;
    }
    downloadCsvFile('thoi-gian-luu-lai-spacelens.csv', DEMO_CSV_EXPORTS.dwell);
    onNotify?.('Đã xuất CSV thống kê thời gian lưu lại.');
  };

  const zoneThresholds = [
    { z: 'Studio Yoga & Pilates (L2)', cur: 48, lim: 60, clr: '#0D7480' },
    { z: 'Khu Tạ tự do A (CAM-01)', cur: 34, lim: 45, clr: '#0D7480' },
    { z: 'Khu Máy chạy bộ (CAM-03)', cur: 26, lim: 35, clr: '#156245' },
    { z: 'Sân tập Functional (CAM-05)', cur: 22, lim: 35, clr: '#156245' },
  ];

  return (
    <div className="su-page-stack">
      <section className="su-filter-bar">
        <div className="su-filter-left">
          <span className={`su-pill ${isPreview ? 'amber' : 'mint'}`}>
            ● {isPreview ? 'Dữ liệu xem trước khi Backend tắt' : `Nguồn thực: ${activePersons.length} hồ sơ`}
          </span>
        </div>
        <div className="su-filter-right">
          <button
            type="button"
            className="su-btn sm"
            disabled={loading}
            onClick={loadPersons}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Làm mới
          </button>
          <button type="button" className="su-btn sm" onClick={handleDownloadCsv}>
            → Xuất CSV
          </button>
        </div>
      </section>

      <section className="su-grid-3">
        <article className="su-card" style={{ padding: '18px 22px' }}>
          <span className="su-stat-label">Thời gian lưu lại trung bình</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              {dwellStats.avgMinutes !== null ? `${dwellStats.avgMinutes} phút` : '54 phút'}
            </span>
            <span className="su-pill mint num">
              P90: {dwellStats.p90Minutes ?? 62}p
            </span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 22px' }}>
          <span className="su-stat-label">Khu lưu lại lâu nhất</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num" style={{ fontSize: 23 }}>
              {dwellStats.zoneAverages[0]
                ? `${dwellStats.zoneAverages[0].zoneName} · ${dwellStats.zoneAverages[0].avgMinutes}p`
                : 'Studio Yoga · 48p'}
            </span>
            <span className="su-pill teal">Theo vùng</span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 22px' }}>
          <span className="su-stat-label">Cảnh báo lưu lại vượt ngưỡng</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              {overDwellCount} trường hợp
            </span>
            <span className={`su-pill ${overDwellCount ? 'amber' : 'mint'}`}>
              {overDwellCount ? 'Vượt ngưỡng 45p' : 'Trong ngưỡng'}
            </span>
          </div>
        </article>
      </section>

      <section className="su-grid-2">
        <article className="su-card">
          <div className="su-card-head">
            <h2 className="su-card-title">Phân bổ thời lượng mỗi buổi tập</h2>
            <span className="su-pill teal num">
              {selBucket.label}: {selBucket.count} hội viên
            </span>
          </div>

          <svg className="su-chart-svg" viewBox="0 0 440 196" role="img" aria-label="Biểu đồ phân bổ thời lượng">
            {[164, 124, 84, 44].map((gy, idx) => (
              <g key={gy}>
                <line x1="42" y1={gy} x2="424" y2={gy} stroke="#EDF2F4" />
                <text x="6" y={gy + 4} fill="#566770" fontSize="12">
                  {Math.round((idx * maxBar) / 3)}
                </text>
              </g>
            ))}

            {histogramBuckets.map((b, i) => {
              const step = Math.floor(340 / Math.max(1, histogramBuckets.length));
              const x = 58 + i * step;
              const h = Math.round((b.count / maxBar) * 120);
              const act = i === safeIdx;
              return (
                <g
                  key={b.label}
                  className="su-bar-hit"
                  onClick={() => setDwellBarIdx(i)}
                >
                  <rect
                    x={x}
                    y={164 - h}
                    width="30"
                    height={h}
                    rx="7"
                    fill={act ? '#0D7480' : '#DCE6EA'}
                  />
                  <text
                    x={x + 15}
                    y="186"
                    textAnchor="middle"
                    fill={act ? '#1B2B33' : '#7D8E96'}
                    fontSize="12"
                    fontWeight={act ? '700' : '500'}
                  >
                    {b.label}
                  </text>
                </g>
              );
            })}

            {(() => {
              const step = Math.floor(340 / Math.max(1, histogramBuckets.length));
              const sx = 58 + safeIdx * step + 15;
              const sy = 164 - Math.round((selBucket.count / maxBar) * 120);
              return (
                <g
                  transform={`translate(${Math.min(
                    Math.max(sx - 52, 42),
                    330,
                  )}, ${Math.max(4, sy - 36)})`}
                  pointerEvents="none"
                >
                  <rect width="104" height="27" rx="8" fill="#1F3038" />
                  <text
                    x="52"
                    y="17.5"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="12"
                    fontWeight="600"
                  >
                    {selBucket.count} lượt
                  </text>
                </g>
              );
            })()}
          </svg>
        </article>

        <article className="su-card">
          <div className="su-card-head">
            <h2 className="su-card-title">So sánh lưu lại thực tế vs Ngưỡng vùng</h2>
          </div>
          <div className="su-list-stack">
            {zoneThresholds.map((d) => {
              const p = Math.min(100, Math.round((d.cur / d.lim) * 100));
              return (
                <div
                  key={d.z}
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
                    <strong>{d.z}</strong>
                    <span className="num" style={{ color: 'var(--sl-ink-body)' }}>
                      TB <strong>{d.cur}p</strong> / ngưỡng {d.lim}p
                    </span>
                  </div>
                  <div className="su-soft-track">
                    <div
                      className="su-soft-fill"
                      style={{ width: `${p}%`, background: d.clr }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </article>
      </section>

      <section className="su-card" style={{ padding: '18px 22px' }}>
        <div className="su-card-head">
          <h2 className="su-card-title">
            Danh sách hội viên đang lưu lại tại vùng tập
          </h2>
          <Link to="/members" className="su-btn xs">
            Xem toàn bộ hội viên
          </Link>
        </div>

        <div className="su-table-wrap">
          <table className="su-table">
            <thead>
              <tr>
                <th>Mã &amp; Hội viên</th>
                <th>Vùng hiện tại</th>
                <th>Camera</th>
                <th>Thời gian lưu lại</th>
                <th>Trạng thái</th>
                <th style={{ textAlign: 'right' }}>Hồ sơ</th>
              </tr>
            </thead>
            <tbody>
              {activePersons.slice(0, 5).map((p) => {
                const dwellMin = Math.round((p.total_dwell_seconds || 0) / 60);
                return (
                  <tr key={p.person_id}>
                    <td>
                      <strong>{p.name || p.person_id}</strong>{' '}
                      <span
                        className="mono"
                        style={{ fontSize: 13, color: 'var(--sl-ink-muted)' }}
                      >
                        {p.person_id}
                      </span>
                    </td>
                    <td>{p.current_zone || '—'}</td>
                    <td className="mono">{p.camera_id || '—'}</td>
                    <td className="num">
                      <strong>{dwellMin} phút</strong>
                    </td>
                    <td>
                      {dwellMin >= 45 ? (
                        <span className="su-pill amber">Vượt ngưỡng 45p</span>
                      ) : (
                        <span className="su-pill mint">Trong ngưỡng</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="su-btn xs"
                        onClick={() => setSelectedPerson(p)}
                      >
                        Xem lộ trình
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <PersonDetailModal
        isOpen={Boolean(selectedPerson)}
        person={selectedPerson}
        onClose={() => setSelectedPerson(null)}
        onNotify={onNotify}
      />
    </div>
  );
}
