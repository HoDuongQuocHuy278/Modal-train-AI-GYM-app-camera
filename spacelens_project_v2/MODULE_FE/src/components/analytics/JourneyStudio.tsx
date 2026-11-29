import React, { useState } from 'react';
import { downloadCsvFile, DEMO_CSV_EXPORTS } from '@/utils/csv';
import { formatDot } from '@/data/previewData';

interface JourneyStudioProps {
  onNotify?: (message: string) => void;
  eyebrowText?: string;
}

type JourneyNodeKey = 'checkin' | 'weights' | 'cardio' | 'functional' | 'recovery';

const JOURNEY_NODES: Record<
  JourneyNodeKey,
  { title: string; count: number; next: string }
> = {
  checkin: {
    title: 'Cổng Check-in L1',
    count: 1248,
    next: '68% đi thẳng tới Tạ tự do A & Khu Máy chạy',
  },
  weights: {
    title: 'Khu Tạ tự do A',
    count: 524,
    next: '54% chuyển tiếp sang Khu Máy chạy bộ',
  },
  cardio: {
    title: 'Khu Máy chạy & Xe đạp',
    count: 468,
    next: '41% chuyển xuống Khu Giãn cơ B1',
  },
  functional: {
    title: 'Sân tập Functional',
    count: 256,
    next: '36% kết hợp tập Giàn tạ đa năng',
  },
  recovery: {
    title: 'Giãn cơ & Locker B1',
    count: 610,
    next: '92% hoàn tất buổi tập & rời sàn',
  },
};

export default function JourneyStudio({
  onNotify,
}: JourneyStudioProps): React.JSX.Element {
  const [selectedNode, setSelectedNode] = useState<JourneyNodeKey>('weights');
  const sel = JOURNEY_NODES[selectedNode];

  const handleExportCsv = () => {
    downloadCsvFile('hanh-trinh-chuyen-tiep-spacelens.csv', DEMO_CSV_EXPORTS.journey);
    onNotify?.('Đã xuất ma trận chuyển tiếp khu vực (CSV).');
  };

  return (
    <div className="su-page-stack">
      <section className="su-grid-3">
        <article className="su-card" style={{ padding: '18px 22px' }}>
          <span className="su-stat-label">Lộ trình phổ biến nhất</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num" style={{ fontSize: 21 }}>
              Check-in → Tạ đơn → Cardio
            </span>
            <span className="su-pill mint num">34% hội viên</span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 22px' }}>
          <span className="su-stat-label">Số khu vực ghé thăm TB</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              3,4 khu
            </span>
            <span className="su-pill teal num">+0,6 khu</span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 22px' }}>
          <span className="su-stat-label">Tỷ lệ ghé khu Giãn cơ</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              48,8%
            </span>
            <span className="su-pill sky num">610 lượt/ngày</span>
          </div>
        </article>
      </section>

      <section className="su-card">
        <div className="su-card-head">
          <div className="su-card-title-group">
            <h2 className="su-card-title">
              Sơ đồ luồng di chuyển liên vùng (Nhấp vào trạm để soi luồng)
            </h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="su-pill teal">
              {sel.title}: {formatDot(sel.count)} lượt
            </span>
            <button type="button" className="su-btn xs" onClick={handleExportCsv}>
              → Xuất CSV
            </button>
          </div>
        </div>

        <svg
          className="su-chart-svg"
          viewBox="0 0 820 230"
          role="img"
          aria-label="Sơ đồ Sankey hành trình hội viên"
        >
          <path
            d="M 170 115 C 250 115, 260 52, 340 52"
            fill="none"
            stroke="#1F3038"
            strokeWidth="18"
            strokeOpacity="0.22"
          />
          <path
            d="M 170 115 C 250 115, 260 115, 340 115"
            fill="none"
            stroke="#0D7480"
            strokeWidth="15"
            strokeOpacity="0.28"
          />
          <path
            d="M 170 115 C 250 115, 260 180, 340 180"
            fill="none"
            stroke="#156245"
            strokeWidth="10"
            strokeOpacity="0.22"
          />

          <path
            d="M 500 52 C 575 52, 585 115, 650 115"
            fill="none"
            stroke="#1F3038"
            strokeWidth="14"
            strokeOpacity="0.24"
          />
          <path
            d="M 500 115 C 575 115, 585 115, 650 115"
            fill="none"
            stroke="#0D7480"
            strokeWidth="14"
            strokeOpacity="0.26"
          />
          <path
            d="M 500 180 C 575 180, 585 115, 650 115"
            fill="none"
            stroke="#156245"
            strokeWidth="9"
            strokeOpacity="0.20"
          />

          {(
            [
              {
                key: 'checkin' as const,
                x: 24,
                y: 84,
                w: 146,
                h: 62,
                label: 'Cổng Check-in',
                sub: '1.248 lượt vào',
                clr: '#1F3038',
              },
              {
                key: 'weights' as const,
                x: 340,
                y: 22,
                w: 160,
                h: 58,
                label: 'Tạ tự do A',
                sub: '524 lượt (42%)',
                clr: '#0D7480',
              },
              {
                key: 'cardio' as const,
                x: 340,
                y: 88,
                w: 160,
                h: 58,
                label: 'Máy chạy & Xe đạp',
                sub: '468 lượt (38%)',
                clr: '#0B6470',
              },
              {
                key: 'functional' as const,
                x: 340,
                y: 154,
                w: 160,
                h: 58,
                label: 'Sân Functional',
                sub: '256 lượt (20%)',
                clr: '#156245',
              },
              {
                key: 'recovery' as const,
                x: 650,
                y: 84,
                w: 150,
                h: 62,
                label: 'Giãn cơ & Ra về',
                sub: '610 lượt qua B1',
                clr: '#0D7480',
              },
            ] as const
          ).map((n) => {
            const active = selectedNode === n.key;
            return (
              <g
                key={n.key}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedNode(n.key)}
              >
                <rect
                  x={n.x}
                  y={n.y}
                  width={n.w}
                  height={n.h}
                  rx="12"
                  fill="#FFFFFF"
                  stroke={active ? n.clr : '#D5E0E5'}
                  strokeWidth={active ? 2.5 : 1.4}
                />
                <text
                  x={n.x + 14}
                  y={n.y + 26}
                  fill="#1B2B33"
                  fontSize="13.5"
                  fontWeight="600"
                >
                  {n.label}
                </text>
                <text
                  x={n.x + 14}
                  y={n.y + 44}
                  fill="#566770"
                  fontSize="12.5"
                  fontWeight="500"
                >
                  {n.sub}
                </text>
              </g>
            );
          })}
        </svg>

        <div
          style={{
            marginTop: 12,
            padding: '11px 14px',
            borderRadius: 11,
            background: 'var(--sl-bg-muted)',
            fontSize: 14,
            color: 'var(--sl-ink-body)',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <span>
            Trạm đang chọn:{' '}
            <strong style={{ color: 'var(--sl-ink-strong)' }}>{sel.title}</strong> —{' '}
            {sel.next}
          </span>
          <span className="num" style={{ fontWeight: 600, color: 'var(--sl-teal)' }}>
            Ẩn danh 100% · Độ khớp Re-ID: 94,6%
          </span>
        </div>
      </section>

      <section className="su-card" style={{ padding: '18px 22px' }}>
        <div className="su-card-head">
          <h2 className="su-card-title">Ma trận chuyển tiếp khu vực tiêu biểu</h2>
          <span className="su-pill neutral">Mô hình tham chiếu luồng liên vùng</span>
        </div>
        <div className="su-table-wrap">
          <table className="su-table">
            <thead>
              <tr>
                <th>Chặng di chuyển</th>
                <th>Số lượt</th>
                <th>Tỷ trọng</th>
                <th>Thời gian chuyển TB</th>
                <th style={{ textAlign: 'right' }}>Xu hướng</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>Cổng Check-in L1 → Khu Tạ tự do A</strong>
                </td>
                <td className="num">412 lượt</td>
                <td className="num">33,0%</td>
                <td className="num">1 phút 40s</td>
                <td style={{ textAlign: 'right' }}>
                  <span className="su-pill mint">+12,4%</span>
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Khu Tạ tự do A → Khu Máy chạy bộ</strong>
                </td>
                <td className="num">286 lượt</td>
                <td className="num">22,9%</td>
                <td className="num">45 giây</td>
                <td style={{ textAlign: 'right' }}>
                  <span className="su-pill teal">+8,1%</span>
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Khu Máy chạy bộ → Khu Giãn cơ B1</strong>
                </td>
                <td className="num">194 lượt</td>
                <td className="num">15,5%</td>
                <td className="num">2 phút 10s</td>
                <td style={{ textAlign: 'right' }}>
                  <span className="su-pill sky">+5,6%</span>
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Sân Functional → Giàn tạ đa năng</strong>
                </td>
                <td className="num">118 lượt</td>
                <td className="num">9,5%</td>
                <td className="num">1 phút 15s</td>
                <td style={{ textAlign: 'right' }}>
                  <span className="su-pill mint">Ổn định</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
