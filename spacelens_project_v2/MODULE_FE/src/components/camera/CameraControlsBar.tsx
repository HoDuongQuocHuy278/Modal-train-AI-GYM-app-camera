import React from 'react';
import { Grid, List } from 'lucide-react';
import { ViewMode } from '@/types/ui.types';

interface CameraControlsBarProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  locationFilter: string;
  onLocationFilterChange: (val: string) => void;
  statusFilter: string;
  onStatusFilterChange: (val: string) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  locations?: string[];
  totalCount?: number;
  shownCount?: number;
  onOpenAddModal?: () => void;
}

export default function CameraControlsBar({
  searchQuery,
  onSearchChange,
  locationFilter,
  onLocationFilterChange,
  statusFilter,
  onStatusFilterChange,
  viewMode,
  onViewModeChange,
  locations = [],
  totalCount = 0,
  shownCount = 0,
}: CameraControlsBarProps): React.JSX.Element {
  const isAllFilter =
    !searchQuery && locationFilter === 'ALL' && statusFilter === 'ALL';

  return (
    <section className="panel toolbar">
      <input
        type="text"
        aria-label="Tìm camera"
        placeholder="Tìm mã camera, tên hoặc khu vực…"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
      />

      <div className="actions" style={{ flexWrap: 'wrap' }}>
        <button
          type="button"
          className={isAllFilter ? 'active' : ''}
          aria-pressed={isAllFilter}
          onClick={() => {
            onSearchChange('');
            onLocationFilterChange('ALL');
            onStatusFilterChange('ALL');
          }}
        >
          Tất cả
        </button>

        {locations.length > 0 && (
          <select
            aria-label="Lọc theo khu vực"
            className="form-select"
            style={{ width: 'auto', minHeight: 38, padding: '6px 10px' }}
            value={locationFilter}
            onChange={(e) => onLocationFilterChange(e.target.value)}
          >
            <option value="ALL">Mọi vị trí</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Lọc theo trạng thái"
          className="form-select"
          style={{ width: 'auto', minHeight: 38, padding: '6px 10px' }}
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
        >
          <option value="ALL">Mọi trạng thái</option>
          <option value="AI_ACTIVE">AI đang bật</option>
          <option value="READY">Sẵn sàng (READY)</option>
          <option value="STREAMING">Đang phát AI (STREAMING)</option>
          <option value="STARTING">Đang khởi động (STARTING)</option>
          <option value="RECONNECTING">Đang kết nối lại (RECONNECTING)</option>
          <option value="STOPPED">Đã dừng (STOPPED)</option>
          <option value="ERROR">Lỗi kết nối (ERROR)</option>
          <option value="INACTIVE">Ngừng hoạt động (INACTIVE)</option>
          <option value="ARCHIVED">Đã lưu trữ (ARCHIVED)</option>
        </select>

        <div className="flex items-center gap-1">
          <button
            type="button"
            className={viewMode === 'grid' ? 'active' : ''}
            aria-pressed={viewMode === 'grid'}
            onClick={() => onViewModeChange('grid')}
            title="Chế độ lưới thẻ"
          >
            <Grid size={13} />
          </button>
          <button
            type="button"
            className={viewMode === 'list' ? 'active' : ''}
            aria-pressed={viewMode === 'list'}
            onClick={() => onViewModeChange('list')}
            title="Chế độ bảng danh sách"
          >
            <List size={13} />
          </button>
        </div>

        <span className="tag good">
          {totalCount} thiết bị · Hiển thị {shownCount}
        </span>
      </div>
    </section>
  );
}
