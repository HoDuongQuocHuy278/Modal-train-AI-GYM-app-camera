import React from 'react';
import { Camera } from '@/types/camera.types';
import ScoreCard from '@/components/ui/ScoreCard';
import {
  isCameraAiActive,
  isCameraAttentionNeeded,
  isCameraOnline,
} from '@/utils/cameraStatus';

interface CameraStatsBarProps {
  cameras?: Camera[];
  totalItems?: number;
}

export default function CameraStatsBar({
  cameras = [],
  totalItems,
}: CameraStatsBarProps): React.JSX.Element {
  const loadedCount = cameras.length;
  const total = typeof totalItems === 'number' ? totalItems : loadedCount;
  const connected = cameras.filter((c) => isCameraOnline(c)).length;
  const aiActiveCount = cameras.filter((c) => isCameraAiActive(c)).length;
  const issueCount = cameras.filter((c) => isCameraAttentionNeeded(c)).length;

  const onlineProgress =
    loadedCount > 0 ? Math.round((connected / loadedCount) * 100) : 0;
  const aiRatio =
    loadedCount > 0 ? Math.round((aiActiveCount / loadedCount) * 100) : 0;

  return (
    <div className="stats">
      <ScoreCard
        label="Camera trực tuyến"
        value={connected}
        valueSuffix={`/${total}`}
        context={
          total === 0
            ? 'Chưa có thiết bị nào'
            : connected === loadedCount
            ? 'Tất cả thiết bị đang sẵn sàng'
            : `${connected} thiết bị sẵn sàng`
        }
        dialColor="#62a28d"
        progress={onlineProgress}
      />

      <ScoreCard
        label="Đang chạy AI"
        value={aiActiveCount}
        valueSuffix={`/${loadedCount}`}
        context={
          aiActiveCount > 0
            ? `${aiActiveCount} luồng AI đang hoạt động`
            : 'Chưa bật luồng AI nào'
        }
        dialColor="#8271cf"
        progress={aiRatio}
      />

      <ScoreCard
        label="Tổng đã đăng ký"
        value={total}
        context={
          total > loadedCount
            ? `Đang hiển thị ${loadedCount} thiết bị trang này`
            : 'Đồng bộ từ máy chủ'
        }
        dialColor="#6b91b4"
        progress={total > 0 ? 100 : 0}
      />

      <ScoreCard
        label="Cần kiểm tra"
        value={issueCount}
        context={
          issueCount === 0
            ? 'Không có camera lỗi hoặc mất kết nối'
            : `${issueCount} thiết bị đang lỗi / kết nối lại`
        }
        dialColor={issueCount > 0 ? '#c55355' : '#62a28d'}
        icon={
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m12 3 8 4v6c0 5-8 8-8 8s-8-3-8-8V7zM9 12l2 2 4-4" />
          </svg>
        }
      />
    </div>
  );
}
