import React, { useState } from 'react';
import { Settings, Trash2, Radio, Play, Square } from 'lucide-react';
import { Camera } from '@/types/camera.types';
import {
  getCameraLiveProxyUrl,
  getCameraStatusMeta,
  isCameraAiActive,
} from '@/utils/cameraStatus';

interface CameraCardProps {
  camera: Camera & { occupancyText?: string; isDemoReference?: boolean };
  onToggleAi: (id: string) => void;
  onEdit: (camera: Camera) => void;
  onDelete: (camera: Camera) => void;
  onTestConnection: (camera: Camera) => void;
  onOpenZoneStudio?: (camera: Camera) => void;
  isTogglingAi?: boolean;
  isTesting?: boolean;
}

export default function CameraCard({
  camera,
  onToggleAi,
  onEdit,
  onDelete,
  onTestConnection,
  onOpenZoneStudio,
  isTogglingAi = false,
  isTesting = false,
}: CameraCardProps): React.JSX.Element {
  const isAiActive = isCameraAiActive(camera);
  const statusMeta = getCameraStatusMeta(camera.status);
  const isRealCamera = !camera.isDemoReference && !camera._id.startsWith('demo-');

  const [showLiveStream, setShowLiveStream] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<boolean>(false);

  const liveProxyUrl =
    showLiveStream && isRealCamera && !liveError
      ? getCameraLiveProxyUrl(camera._id)
      : '';

  const displayImgUrl =
    liveProxyUrl || camera.snapshot_url || '/camera-reference.png';

  const isShowingReference =
    !liveProxyUrl && !camera.snapshot_url;

  const subtitle = camera.location_id
    ? `${camera.name} · ${camera.location_id}`
    : camera.name;

  const occupancyDisplay =
    camera.occupancyText ||
    (isAiActive
      ? `AI đang chạy · PID ${camera.ai_process_info?.process_id}`
      : `${camera.resolution?.width || 1920}×${camera.resolution?.height || 1080} · ${
          camera.codec || 'H264'
        }`);

  const handleToggleLive = () => {
    setLiveError(false);
    setShowLiveStream((prev) => !prev);
  };

  return (
    <article className="panel camera">
      {/* 1. Top Header */}
      <div className="camera-top">
        <div>
          <h3>{camera.camera_code || camera.name}</h3>
          <p>{subtitle}</p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap justify-end">
          {isAiActive && <span className="tag good">AI Bật</span>}
          <span className={`tag ${statusMeta.tagClass}`}>● {statusMeta.label}</span>
        </div>
      </div>

      {/* 2. Video / Snapshot Feed */}
      <div className="feed">
        <img
          key={`${camera._id}-${showLiveStream}-${liveError}-${camera.snapshot_url?.slice(0, 32) || 'ref'}`}
          src={displayImgUrl}
          alt={`Khung hình ${camera.name}`}
          onError={() => {
            if (showLiveStream) {
              setLiveError(true);
              setShowLiveStream(false);
            }
          }}
        />
        <span className="stamp">
          {liveProxyUrl
            ? 'LUỒNG TRỰC TIẾP QUA PROXY · BẢO MẬT'
            : isShowingReference
            ? 'ẢNH THAM KHẢO · CHƯA CHỤP KHUNG HÌNH'
            : 'ẢNH CHỤP GẦN NHẤT · SẴN SÀNG'}
        </span>
        <span className="occupancy">{occupancyDisplay}</span>
      </div>

      {camera.last_error_message && (
        <div
          className="px-4 py-1.5 text-[11px] bg-red-500/10 text-[var(--red)] border-b border-[var(--line)] truncate"
          title={camera.last_error_message}
        >
          {camera.last_error_message}
        </div>
      )}

      {/* 3. Footer Bar */}
      <div className="camera-bottom">
        <span>
          {camera.fps || 30} khung/giây · {camera.stream_source_type || 'RTSP'}
        </span>

        <div className="flex items-center gap-1.5 flex-wrap">
          {isRealCamera && (
            <button
              type="button"
              onClick={handleToggleLive}
              className={showLiveStream ? 'active' : ''}
              title={showLiveStream ? 'Dừng xem trực tiếp' : 'Mở luồng xem trực tiếp'}
            >
              {showLiveStream ? <Square size={11} /> : <Play size={11} />}
            </button>
          )}

          <button
            type="button"
            disabled={isTogglingAi}
            onClick={() => onToggleAi(camera._id)}
            className={isAiActive ? 'active' : ''}
            aria-pressed={isAiActive}
            title={isAiActive ? 'Tắt nhận diện AI' : 'Bật nhận diện AI'}
          >
            {isTogglingAi ? 'Đang xử lý...' : isAiActive ? 'AI: Bật' : 'AI: Tắt'}
          </button>

          <button
            type="button"
            disabled={isTesting}
            onClick={() => onTestConnection(camera)}
            title="Kiểm tra kết nối & chụp khung hình thật"
            aria-label={`Kiểm tra kết nối ${camera.camera_code}`}
          >
            <Radio size={12} className={isTesting ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            onClick={() => onEdit(camera)}
            title="Cấu hình camera"
            aria-label={`Cấu hình ${camera.camera_code}`}
          >
            <Settings size={12} />
          </button>

          <button
            type="button"
            onClick={() => onDelete(camera)}
            title="Xóa camera"
            aria-label={`Xóa ${camera.camera_code}`}
          >
            <Trash2 size={12} />
          </button>

          {onOpenZoneStudio && (
            <button
              type="button"
              className="unstyled-btn"
              style={{ color: 'var(--accent)', fontWeight: 500, paddingLeft: 4 }}
              onClick={() => onOpenZoneStudio(camera)}
            >
              Thiết lập vùng ↗
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
