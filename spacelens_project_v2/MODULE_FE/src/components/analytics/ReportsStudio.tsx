import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchCameras } from '@/store/thunks/camera.thunk';
import { fetchZonesByCamera } from '@/services/zoneService';
import { fetchPersons } from '@/services/personService';
import { Zone } from '@/types/zone.types';
import { PersonProfile } from '@/types/person.types';
import { computeDashboardMetrics } from '@/utils/dashboardMetrics';
import { downloadCsvFile, DEMO_CSV_EXPORTS } from '@/utils/csv';
import { INITIAL_SAVED_REPORTS, SavedReportItem } from '@/data/previewData';

interface ReportsStudioProps {
  onNotify?: (message: string) => void;
  eyebrowText?: string;
}

const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const HOURS = ['06h', '08h', '10h', '12h', '14h', '16h', '18h', '20h'];
const MATRIX_VALS = [
  [42, 64, 48, 38, 52, 74, 94, 78],
  [38, 60, 45, 36, 49, 70, 88, 72],
  [44, 66, 50, 42, 55, 76, 91, 80],
  [40, 62, 47, 40, 54, 78, 92, 76],
  [36, 58, 44, 39, 50, 68, 84, 66],
  [52, 78, 72, 54, 62, 74, 82, 60],
  [48, 74, 68, 50, 58, 66, 72, 52],
];

export default function ReportsStudio({
  onNotify,
}: ReportsStudioProps): React.JSX.Element {
  const dispatch = useAppDispatch();
  const { items: cameras = [] } = useAppSelector((state) => state.camera);

  const [zones, setZones] = useState<Zone[]>([]);
  const [persons, setPersons] = useState<PersonProfile[]>([]);
  const [reportRange, setReportRange] = useState<string>('Tháng 11/2026');
  const [reportType, setReportType] = useState<'occupancy' | 'ai'>('occupancy');
  const [selectedCell, setSelectedCell] = useState<{
    day: string;
    hour: string;
    val: number;
  }>({ day: 'T2', hour: '18h', val: 94 });
  const [savedReports, setSavedReports] =
    useState<SavedReportItem[]>(INITIAL_SAVED_REPORTS);
  const [scheduleOpen, setScheduleOpen] = useState<boolean>(false);
  const [scheduleFreq, setScheduleFreq] = useState<string>(
    'Mỗi sáng Thứ Hai lúc 07:30',
  );
  const [scheduleEmail, setScheduleEmail] = useState<string>(
    'banquanly@spacelens.example, vanhanh.cn04@spacelens.example',
  );

  const loadReportData = useCallback(async () => {
    const [, zoneRes, personRes] = await Promise.allSettled([
      dispatch(fetchCameras({ page: 1, limit: 100 })).unwrap(),
      fetchZonesByCamera(),
      fetchPersons(),
    ]);
    if (zoneRes.status === 'fulfilled') {
      setZones(Array.isArray(zoneRes.value) ? zoneRes.value : []);
    }
    if (personRes.status === 'fulfilled') {
      setPersons(Array.isArray(personRes.value) ? personRes.value : []);
    }
  }, [dispatch]);

  useEffect(() => {
    loadReportData();
  }, [loadReportData]);

  const metrics = useMemo(
    () => computeDashboardMetrics(cameras, zones, persons),
    [cameras, zones, persons],
  );

  const handleDownloadCsv = (filename = 'bao-cao-van-hanh-spacelens.csv') => {
    if (metrics.zoneRows.length > 0 || cameras.length > 0) {
      const sectionZones =
        metrics.zoneRows.length > 0
          ? [
              'Khu vực,Nhóm hoạt động,Camera,Hiện diện,Sức chứa,Tỷ lệ (%)',
              ...metrics.zoneRows.map(
                (z) =>
                  `"${z.name.replace(/"/g, '""')}","${z.activityGroup.replace(
                    /"/g,
                    '""',
                  )}",${z.cameraId},${z.present},${z.capacity},${z.usagePercent}`,
              ),
            ].join('\n')
          : 'Không có vùng quan sát';

      const sectionCameras =
        cameras.length > 0
          ? [
              '\nMã Camera,Tên,Vị trí,Trạng thái,FPS',
              ...cameras.map(
                (c) =>
                  `${c.camera_code},"${c.name.replace(/"/g, '""')}","${(
                    c.location_id || ''
                  ).replace(/"/g, '""')}",${c.status},${c.fps || 30}`,
              ),
            ].join('\n')
          : '';

      downloadCsvFile(filename, `${sectionZones}${sectionCameras}`);
      onNotify?.(`Đã tải CSV dữ liệu thực tế (${filename}).`);
      return;
    }

    downloadCsvFile(filename, DEMO_CSV_EXPORTS.dashboard);
    onNotify?.(`Đã tải xuống tệp báo cáo ${filename}.`);
  };

  const handleGenerateInstantReport = () => {
    const nextReport: SavedReportItem = {
      id: `RP-0${savedReports.length + 1}`,
      name: `Báo cáo nhanh ${reportRange} (${
        reportType === 'occupancy' ? 'Công suất sàn' : 'Hiệu suất AI'
      })`,
      type:
        reportType === 'occupancy'
          ? 'Công suất không gian'
          : 'Hạ tầng Camera & AI',
      format: 'CSV · PDF',
      created: 'Vừa xong',
      size: '1.2 MB',
    };
    setSavedReports((prev) => [nextReport, ...prev]);
    handleDownloadCsv('bao-cao-ket-xuat-moi.csv');
  };

  return (
    <div className="su-page-stack">
      <section className="su-filter-bar">
        <div className="su-filter-left">
          <select
            className="su-select"
            aria-label="Kỳ báo cáo"
            value={reportRange}
            onChange={(e) => setReportRange(e.target.value)}
          >
            <option value="Tuần này (20-26/11)">Tuần này (20-26/11)</option>
            <option value="Tháng 11/2026">Tháng 11/2026</option>
            <option value="Quý 4/2026">Quý 4/2026</option>
          </select>

          <div className="su-tabs">
            <button
              type="button"
              className={`su-tab ${reportType === 'occupancy' ? 'active' : ''}`}
              onClick={() => setReportType('occupancy')}
            >
              Công suất sàn
            </button>
            <button
              type="button"
              className={`su-tab ${reportType === 'ai' ? 'active' : ''}`}
              onClick={() => setReportType('ai')}
            >
              Hiệu suất AI
            </button>
          </div>
        </div>

        <div className="su-filter-right">
          <button
            type="button"
            className="su-btn sm"
            onClick={() => setScheduleOpen(true)}
          >
            Lập lịch gửi tự động
          </button>
          <button
            type="button"
            className="su-btn primary sm"
            onClick={handleGenerateInstantReport}
          >
            + Kết xuất báo cáo mới
          </button>
        </div>
      </section>

      <section className="su-card">
        <div className="su-card-head">
          <h2 className="su-card-title">
            Ma trận nhiệt giờ cao điểm trong tuần ({reportRange})
          </h2>
          <span className="su-pill teal num">
            Đang chọn: {selectedCell.day} lúc {selectedCell.hour} ·{' '}
            {selectedCell.val}% công suất
          </span>
        </div>

        <div className="su-table-wrap">
          <div className="su-heat-matrix">
            <div />
            {HOURS.map((h) => (
              <div
                key={h}
                style={{
                  textAlign: 'center',
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--sl-ink-muted)',
                }}
              >
                {h}
              </div>
            ))}

            {DAYS.map((d, di) => (
              <React.Fragment key={d}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--sl-ink-body)',
                  }}
                >
                  {d}
                </div>
                {MATRIX_VALS[di].map((v, hi) => {
                  const bg =
                    v >= 85
                      ? '#0D7480'
                      : v >= 70
                      ? '#2D5A66'
                      : v >= 55
                      ? '#CFE0E3'
                      : '#EEF3F5';
                  const ink = v >= 70 ? '#FFFFFF' : '#1B2B33';
                  const isSel =
                    selectedCell.day === d && selectedCell.hour === HOURS[hi];
                  return (
                    <div
                      key={`${d}-${HOURS[hi]}`}
                      className="su-heat-cell num"
                      style={{
                        background: bg,
                        color: ink,
                        outline: isSel ? '2px solid #1F3038' : 'none',
                        outlineOffset: 1,
                      }}
                      onClick={() =>
                        setSelectedCell({ day: d, hour: HOURS[hi], val: v })
                      }
                    >
                      {v}%
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      <section className="su-card" style={{ padding: '18px 22px' }}>
        <div className="su-card-head">
          <h2 className="su-card-title">Kho báo cáo đã kết xuất</h2>
          <span className="su-pill sky num">
            {metrics.zoneRows.length} vùng · {cameras.length} camera từ API
          </span>
        </div>

        <div className="su-table-wrap">
          <table className="su-table">
            <thead>
              <tr>
                <th>Tên báo cáo</th>
                <th>Phân loại</th>
                <th>Định dạng</th>
                <th>Thời điểm tạo</th>
                <th>Dung lượng</th>
                <th style={{ textAlign: 'right' }}>Tải về</th>
              </tr>
            </thead>
            <tbody>
              {savedReports.map((rp) => (
                <tr key={rp.id}>
                  <td>
                    <strong>{rp.name}</strong>
                  </td>
                  <td>
                    <span className="su-pill sky">{rp.type}</span>
                  </td>
                  <td className="mono" style={{ fontSize: 13 }}>
                    {rp.format}
                  </td>
                  <td style={{ color: 'var(--sl-ink-muted)' }}>{rp.created}</td>
                  <td className="num">{rp.size}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className="su-btn xs"
                      onClick={() => handleDownloadCsv(`${rp.id.toLowerCase()}-spacelens.csv`)}
                    >
                      → Tải CSV
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {scheduleOpen && (
        <div
          className="su-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setScheduleOpen(false);
          }}
        >
          <div
            className="su-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sched-modal-title"
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <h2 id="sched-modal-title" style={{ margin: 0, fontSize: 18.5 }}>
                Lập lịch gửi báo cáo tự động
              </h2>
              <button
                type="button"
                className="su-more-btn"
                onClick={() => setScheduleOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="su-field">
              <label>Tần suất gửi báo cáo</label>
              <select
                className="su-select"
                value={scheduleFreq}
                onChange={(e) => setScheduleFreq(e.target.value)}
              >
                <option>Mỗi sáng Thứ Hai lúc 07:30</option>
                <option>Cuối mỗi ngày lúc 22:15</option>
                <option>Ngày đầu tiên mỗi tháng</option>
              </select>
            </div>

            <div className="su-field">
              <label>Danh sách Email nhận báo cáo (CSV + PDF)</label>
              <input
                className="su-input"
                value={scheduleEmail}
                onChange={(e) => setScheduleEmail(e.target.value)}
              />
            </div>

            <div className="su-modal-foot">
              <button
                type="button"
                className="su-btn"
                onClick={() => setScheduleOpen(false)}
              >
                Đóng
              </button>
              <button
                type="button"
                className="su-btn primary"
                onClick={() => {
                  setScheduleOpen(false);
                  onNotify?.(
                    `Đã lưu cấu hình lịch gửi định kỳ (${scheduleFreq}) trên trình duyệt.`,
                  );
                }}
              >
                Lưu lịch gửi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
