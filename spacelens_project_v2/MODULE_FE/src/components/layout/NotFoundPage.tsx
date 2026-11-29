import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass, LayoutDashboard, Video } from 'lucide-react';

interface NotFoundPageProps {
  eyebrowText?: string;
}

export default function NotFoundPage({
  eyebrowText = 'CƠ SỞ TRUNG TÂM / CHI NHÁNH 04',
}: NotFoundPageProps): React.JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <div>
      <div className="eyebrow">{eyebrowText}</div>
      <div className="titlebar">
        <div>
          <h1>Không tìm thấy trang (404)</h1>
          <p>
            Đường dẫn <code className="font-mono">{location.pathname}</code> không tồn tại hoặc đã được chuyển hướng.
          </p>
        </div>
        <div className="actions">
          <button type="button" onClick={() => navigate(-1)}>
            <ArrowLeft size={14} />
            Quay lại trang trước
          </button>
          <Link to="/dashboard" className="sl-btn primary">
            <LayoutDashboard size={14} />
            Về Tổng quan
          </Link>
        </div>
      </div>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>Đường dẫn khả dụng trong SpaceLens</h2>
            <p>Chọn một màn hình hợp lệ bên thanh điều hướng hoặc các lối tắt dưới đây.</p>
          </div>
          <span className="tag warn">HTTP 404</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link to="/dashboard" className="panel block hover:border-[var(--accent)]">
            <div className="flex items-center gap-2 font-semibold text-sm mb-1.5">
              <LayoutDashboard size={16} className="text-[var(--accent)]" />
              <span>Tổng quan vận hành</span>
            </div>
            <p>Chỉ số sức chứa, trạng thái camera và cảnh báo tức thời.</p>
          </Link>

          <Link to="/cameras" className="panel block hover:border-[var(--accent)]">
            <div className="flex items-center gap-2 font-semibold text-sm mb-1.5">
              <Video size={16} className="text-[var(--accent)]" />
              <span>Camera &amp; thiết bị</span>
            </div>
            <p>Quản lý nguồn RTSP/Video/Webcam, bật tắt AI và kiểm tra kết nối.</p>
          </Link>

          <Link to="/zones" className="panel block hover:border-[var(--accent)]">
            <div className="flex items-center gap-2 font-semibold text-sm mb-1.5">
              <Compass size={16} className="text-[var(--accent)]" />
              <span>Thiết lập vùng quan sát</span>
            </div>
            <p>Vẽ polygon giám sát và theo dõi nhật ký AI theo thời gian thực.</p>
          </Link>
        </div>
      </section>
    </div>
  );
}
