import { Camera } from '@/types/camera.types';
import { PersonProfile } from '@/types/person.types';

export type ShiftKey = 'all' | 'morning' | 'peak';

export interface ShiftProfile {
  label: string;
  visitors: number;
  visitorsDelta: string;
  activeNow: number;
  hourly: Array<{ label: string; val: number; prev: number }>;
}

export const SHIFT_PROFILES: Record<ShiftKey, ShiftProfile> = {
  all: {
    label: 'Cả ngày',
    visitors: 1248,
    visitorsDelta: '+14,0%',
    activeNow: 115,
    hourly: [
      { label: '06h', val: 54, prev: 46 },
      { label: '09h', val: 88, prev: 79 },
      { label: '12h', val: 76, prev: 72 },
      { label: '15h', val: 112, prev: 98 },
      { label: '18h', val: 146, prev: 128 },
      { label: '21h', val: 118, prev: 109 },
    ],
  },
  morning: {
    label: 'Ca sáng (06-12h)',
    visitors: 462,
    visitorsDelta: '+9,4%',
    activeNow: 68,
    hourly: [
      { label: '06h', val: 48, prev: 41 },
      { label: '07h', val: 74, prev: 65 },
      { label: '08h', val: 92, prev: 84 },
      { label: '09h', val: 86, prev: 79 },
      { label: '10h', val: 68, prev: 64 },
      { label: '11h', val: 54, prev: 52 },
    ],
  },
  peak: {
    label: 'Cao điểm (17-21h)',
    visitors: 538,
    visitorsDelta: '+19,2%',
    activeNow: 142,
    hourly: [
      { label: '16h', val: 94, prev: 82 },
      { label: '17h', val: 128, prev: 112 },
      { label: '18h', val: 152, prev: 131 },
      { label: '19h', val: 148, prev: 126 },
      { label: '20h', val: 122, prev: 108 },
      { label: '21h', val: 84, prev: 78 },
    ],
  },
};

export const PREVIEW_ZONE_BARS = [
  { label: 'T6', zone: 'Lễ tân & Check-in', val: 58, avg: 48 },
  { label: 'T7', zone: 'Giãn cơ B1', val: 46, avg: 42 },
  { label: 'CN', zone: 'Studio Yoga', val: 82, avg: 69 },
  { label: 'T2', zone: 'Tạ tự do A', val: 94, avg: 76 },
  { label: 'T3', zone: 'Khu máy chạy', val: 78, avg: 68 },
  { label: 'T4', zone: 'Giàn đa năng', val: 68, avg: 59 },
  { label: 'T5', zone: 'Sân Functional', val: 64, avg: 54 },
];

export const COMBO_SERIES = {
  month: [
    { m: 'Thg 1', visits: 11200, aiDetections: 9400 },
    { m: 'Thg 2', visits: 14600, aiDetections: 6800 },
    { m: 'Thg 3', visits: 11800, aiDetections: 7900 },
    { m: 'Thg 4', visits: 13250, aiDetections: 7400 },
    { m: 'Thg 5', visits: 9800, aiDetections: 6100 },
    { m: 'Thg 6', visits: 13600, aiDetections: 8900 },
    { m: 'Thg 7', visits: 12300, aiDetections: 10600 },
    { m: 'Thg 8', visits: 14300, aiDetections: 14840 },
    { m: 'Thg 9', visits: 14900, aiDetections: 12400 },
  ],
  week: [
    { m: 'Thứ 2', visits: 1420, aiDetections: 1360 },
    { m: 'Thứ 3', visits: 1310, aiDetections: 1240 },
    { m: 'Thứ 4', visits: 1490, aiDetections: 1410 },
    { m: 'Thứ 5', visits: 1580, aiDetections: 1510 },
    { m: 'Thứ 6', visits: 1390, aiDetections: 1320 },
    { m: 'Thứ 7', visits: 1680, aiDetections: 1640 },
    { m: 'CN', visits: 1260, aiDetections: 1190 },
  ],
};

export interface FloorRoomDef {
  id: string;
  name: string;
  camId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  baseCount: number;
  cap: number;
  dwell: number;
  tip: string;
}

export const FLOOR_PLANS: Record<'L1' | 'L2' | 'B1', { title: string; rooms: FloorRoomDef[] }> = {
  L1: {
    title: 'Tầng L1 · Sức mạnh & Tim mạch',
    rooms: [
      {
        id: 'R-L1-A',
        name: 'Khu Tạ tự do A',
        camId: 'CAM-01',
        x: 24,
        y: 24,
        w: 264,
        h: 142,
        baseCount: 38,
        cap: 45,
        dwell: 34,
        tip: 'Đề xuất điều phối 1 HLV hỗ trợ khu ghế đẩy ngực khung 17:30-19:00.',
      },
      {
        id: 'R-L1-B',
        name: 'Khu Máy chạy bộ',
        camId: 'CAM-03',
        x: 306,
        y: 24,
        w: 270,
        h: 142,
        baseCount: 26,
        cap: 40,
        dwell: 26,
        tip: 'Lưu lượng ổn định; 4 máy chạy gần cửa sổ có tần suất dùng cao nhất.',
      },
      {
        id: 'R-L1-C',
        name: 'Giàn tạ đa năng & Cổng Check-in',
        camId: 'CAM-02',
        x: 24,
        y: 184,
        w: 552,
        h: 122,
        baseCount: 22,
        cap: 42,
        dwell: 24,
        tip: 'Luồng vào/ra thông thoáng, không phát sinh ùn ứ tại cổng từ.',
      },
    ],
  },
  L2: {
    title: 'Tầng L2 · Functional, Xe đạp & Studio',
    rooms: [
      {
        id: 'R-L2-A',
        name: 'Khu Xe đạp & Cardio',
        camId: 'CAM-04',
        x: 24,
        y: 24,
        w: 276,
        h: 142,
        baseCount: 19,
        cap: 32,
        dwell: 28,
        tip: 'Lớp đạp xe nhóm lúc 18:00 thường đẩy công suất lên 88%.',
      },
      {
        id: 'R-L2-B',
        name: 'Sân tập Functional',
        camId: 'CAM-05',
        x: 318,
        y: 24,
        w: 258,
        h: 142,
        baseCount: 14,
        cap: 30,
        dwell: 22,
        tip: 'CAM-05 hiện chưa bật AI Tracking tự động; có thể bật từ thẻ camera.',
      },
      {
        id: 'R-L2-C',
        name: 'Phòng Studio Yoga & Pilates',
        camId: 'CAM-04',
        x: 24,
        y: 184,
        w: 552,
        h: 122,
        baseCount: 24,
        cap: 28,
        dwell: 48,
        tip: 'Ca tập chiều đạt 86% sức chứa, thời gian lưu lại trung bình 48 phút.',
      },
    ],
  },
  B1: {
    title: 'Tầng B1 · Phục hồi, Giãn cơ & Locker',
    rooms: [
      {
        id: 'R-B1-A',
        name: 'Khu Giãn cơ & Phục hồi',
        camId: 'CAM-06',
        x: 24,
        y: 24,
        w: 330,
        h: 282,
        baseCount: 8,
        cap: 25,
        dwell: 16,
        tip: 'Lưu ý: CAM-06 đang mất tín hiệu RTSP, số liệu hiển thị từ lần đồng bộ gần nhất.',
      },
      {
        id: 'R-B1-B',
        name: 'Sảnh Locker & Quầy nước',
        camId: 'CAM-02',
        x: 372,
        y: 24,
        w: 204,
        h: 282,
        baseCount: 11,
        cap: 35,
        dwell: 11,
        tip: 'Tốc độ luân chuyển nhanh, trung bình 11 phút mỗi lượt hội viên.',
      },
    ],
  },
};

export interface PreviewAlertItem {
  id: string;
  type: 'device' | 'capacity' | 'dwell';
  level: 'coral' | 'teal' | 'amber' | 'sky';
  time: string;
  title: string;
  desc: string;
  camId: string;
  target: 'cameras' | 'heatmap' | 'dwell' | 'zones' | 'logs';
  resolved: boolean;
}

export const PREVIEW_ALERTS: PreviewAlertItem[] = [
  {
    id: 'AL-01',
    type: 'device',
    level: 'coral',
    time: '2 phút trước',
    title: 'CAM-06 mất phản hồi RTSP quá 3.0s',
    desc: 'Khu giãn cơ B1 chưa nhận được frame mới; đã chuyển sang trạng thái chờ khôi phục.',
    camId: 'CAM-06',
    target: 'cameras',
    resolved: false,
  },
  {
    id: 'AL-02',
    type: 'capacity',
    level: 'teal',
    time: '6 phút trước',
    title: 'Khu Tạ tự do A đạt 84% sức chứa (38/45)',
    desc: 'Vượt ngưỡng cảnh báo 80% trên CAM-01 trong khung cao điểm chiều.',
    camId: 'CAM-01',
    target: 'heatmap',
    resolved: false,
  },
  {
    id: 'AL-03',
    type: 'dwell',
    level: 'amber',
    time: '14 phút trước',
    title: 'Phát hiện lưu lại vượt ngưỡng 45 phút (#104)',
    desc: 'Hội viên tại Khung Squat trung tâm lưu lại 49 phút liên tục.',
    camId: 'CAM-02',
    target: 'dwell',
    resolved: false,
  },
  {
    id: 'AL-04',
    type: 'device',
    level: 'sky',
    time: '28 phút trước',
    title: 'CAM-05 sẵn sàng bật AI Tracking',
    desc: 'Luồng video Sân tập chức năng đạt 24 FPS ổn định nhưng chưa bật nhận diện.',
    camId: 'CAM-05',
    target: 'cameras',
    resolved: true,
  },
];

export type PreviewCameraItem = Camera & {
  peopleCount: number;
  capacityCount: number;
  bitrateLabel: string;
  latencyLabel: string;
  sceneKind: 'weights' | 'treadmill' | 'rack';
  uptime24h: number[];
  isDemoReference?: boolean;
};

export const PREVIEW_CAMERAS: PreviewCameraItem[] = [
  {
    _id: 'demo-cam-01',
    camera_code: 'CAM-01',
    name: 'Tạ tự do A',
    location_id: 'Tầng L1',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://admin:****@192.168.1.101:554/main',
    url_rtsp_masked: 'rtsp://admin:****@192.168.1.101:554/main',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    codec: 'H264',
    orientation: 'ANGLED',
    status: 'STREAMING',
    ai_process_info: { process_id: 41820 },
    is_active: true,
    created_at: '2026-11-26T08:00:00.000Z',
    updated_at: '2026-11-26T16:45:00.000Z',
    peopleCount: 38,
    capacityCount: 45,
    bitrateLabel: '4.4 Mbps',
    latencyLabel: '96ms',
    sceneKind: 'weights',
    uptime24h: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    isDemoReference: true,
  },
  {
    _id: 'demo-cam-02',
    camera_code: 'CAM-02',
    name: 'Giàn tạ đa năng',
    location_id: 'Tầng L1',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://admin:****@192.168.1.102:554/main',
    url_rtsp_masked: 'rtsp://admin:****@192.168.1.102:554/main',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    codec: 'H264',
    orientation: 'ANGLED',
    status: 'STREAMING',
    ai_process_info: { process_id: 41855 },
    is_active: true,
    created_at: '2026-11-26T08:00:00.000Z',
    updated_at: '2026-11-26T16:42:00.000Z',
    peopleCount: 18,
    capacityCount: 32,
    bitrateLabel: '4.1 Mbps',
    latencyLabel: '104ms',
    sceneKind: 'rack',
    uptime24h: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    isDemoReference: true,
  },
  {
    _id: 'demo-cam-03',
    camera_code: 'CAM-03',
    name: 'Khu máy chạy bộ',
    location_id: 'Tầng L1',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://admin:****@192.168.1.103:554/main',
    url_rtsp_masked: 'rtsp://admin:****@192.168.1.103:554/main',
    resolution: { width: 1920, height: 1080 },
    fps: 25,
    codec: 'H264',
    orientation: 'ANGLED',
    status: 'STREAMING',
    ai_process_info: { process_id: 41902 },
    is_active: true,
    created_at: '2026-11-26T08:00:00.000Z',
    updated_at: '2026-11-26T16:40:00.000Z',
    peopleCount: 26,
    capacityCount: 40,
    bitrateLabel: '3.8 Mbps',
    latencyLabel: '112ms',
    sceneKind: 'treadmill',
    uptime24h: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    isDemoReference: true,
  },
  {
    _id: 'demo-cam-04',
    camera_code: 'CAM-04',
    name: 'Khu xe đạp & Cardio',
    location_id: 'Tầng L2',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://admin:****@192.168.1.104:554/main',
    url_rtsp_masked: 'rtsp://admin:****@192.168.1.104:554/main',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    codec: 'H265',
    orientation: 'ANGLED',
    status: 'STREAMING',
    ai_process_info: { process_id: 41940 },
    is_active: true,
    created_at: '2026-11-26T08:00:00.000Z',
    updated_at: '2026-11-26T16:38:00.000Z',
    peopleCount: 19,
    capacityCount: 32,
    bitrateLabel: '4.0 Mbps',
    latencyLabel: '108ms',
    sceneKind: 'treadmill',
    uptime24h: [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    isDemoReference: true,
  },
  {
    _id: 'demo-cam-05',
    camera_code: 'CAM-05',
    name: 'Sân tập chức năng',
    location_id: 'Tầng L2',
    stream_source_type: 'VIDEO_FILE',
    url_rtsp: 'storage/functional_morning.mp4',
    url_rtsp_masked: 'storage/functional_morning.mp4',
    resolution: { width: 1920, height: 1080 },
    fps: 24,
    codec: 'H264',
    orientation: 'ANGLED',
    status: 'READY',
    is_active: true,
    created_at: '2026-11-26T08:00:00.000Z',
    updated_at: '2026-11-26T16:20:00.000Z',
    peopleCount: 14,
    capacityCount: 30,
    bitrateLabel: '3.2 Mbps',
    latencyLabel: '64ms',
    sceneKind: 'rack',
    uptime24h: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    isDemoReference: true,
  },
  {
    _id: 'demo-cam-06',
    camera_code: 'CAM-06',
    name: 'Khu giãn cơ B1',
    location_id: 'Tầng B1',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://admin:****@192.168.1.106:554/sub',
    url_rtsp_masked: 'rtsp://admin:****@192.168.1.106:554/sub',
    resolution: { width: 1280, height: 720 },
    fps: 0,
    codec: 'H264',
    orientation: 'ANGLED',
    status: 'ERROR',
    last_error_message: 'Quá thời gian chờ phản hồi RTSP (3.0s)',
    is_active: true,
    created_at: '2026-11-26T08:00:00.000Z',
    updated_at: '2026-11-26T16:38:12.000Z',
    peopleCount: 0,
    capacityCount: 25,
    bitrateLabel: '0.0 Mbps',
    latencyLabel: 'Timeout',
    sceneKind: 'weights',
    uptime24h: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 0, 0, 0],
    isDemoReference: true,
  },
];

export const PREVIEW_PERSONS: Array<PersonProfile & { tierLabel: string; visitsMonth: number }> = [
  {
    person_id: '#104',
    name: 'Nguyễn Minh Hoàng',
    tierLabel: 'Hội viên Diamond',
    visitsMonth: 22,
    camera_id: 'CAM-01',
    confidence: 96,
    dominant_color: '#0d7480',
    first_seen_at: '2026-11-26T15:48:00.000Z',
    last_seen_at: '2026-11-26T16:37:00.000Z',
    current_zone: 'Khu Tạ tự do A',
    is_present: true,
    is_locked: true,
    total_dwell_seconds: 2940, // 49m
    notes: 'Thường tập khung 17:30, ưu tiên khu ghế đẩy ngực & Squat.',
    timeline: [
      {
        timestamp: '2026-11-26T15:48:00.000Z',
        event: 'ENTRY',
        zone_name: 'Cổng Check-in L1',
        camera_code: 'CAM-02',
        description: 'Nhận diện Re-ID độ tin cậy 96%',
      },
      {
        timestamp: '2026-11-26T15:54:00.000Z',
        event: 'TRANSITION',
        zone_name: 'Khung Squat trung tâm',
        camera_code: 'CAM-02',
        description: 'Khởi động 14 phút',
      },
      {
        timestamp: '2026-11-26T16:08:00.000Z',
        event: 'DWELL',
        zone_name: 'Khu ghế đẩy tạ đơn',
        camera_code: 'CAM-01',
        description: 'Đang lưu lại 49 phút (vượt ngưỡng 45p)',
      },
    ],
  },
  {
    person_id: '#109',
    name: 'Trần Thảo Vy',
    tierLabel: 'Hội viên Gold',
    visitsMonth: 18,
    camera_id: 'CAM-03',
    confidence: 95,
    dominant_color: '#156245',
    first_seen_at: '2026-11-26T16:05:00.000Z',
    last_seen_at: '2026-11-26T16:33:00.000Z',
    current_zone: 'Khu máy chạy bộ',
    is_present: true,
    is_locked: true,
    total_dwell_seconds: 1680, // 28m
    notes: 'Chạy bộ bền 30 phút sau đó chuyển sang Studio Yoga tầng L2.',
    timeline: [
      {
        timestamp: '2026-11-26T16:05:00.000Z',
        event: 'ENTRY',
        zone_name: 'Cổng Check-in L1',
        camera_code: 'CAM-02',
        description: 'Khớp hồ sơ hội viên tự động',
      },
      {
        timestamp: '2026-11-26T16:10:00.000Z',
        event: 'DWELL',
        zone_name: 'Dãy máy chạy tốc độ',
        camera_code: 'CAM-03',
        description: 'Đang tập ổn định 28 phút',
      },
    ],
  },
  {
    person_id: '#118',
    name: 'Lê Quốc Bảo',
    tierLabel: 'Hội viên Platinum',
    visitsMonth: 15,
    camera_id: 'CAM-02',
    confidence: 94,
    dominant_color: '#1f3038',
    first_seen_at: '2026-11-26T15:58:00.000Z',
    last_seen_at: '2026-11-26T16:34:00.000Z',
    current_zone: 'Giàn tạ đa năng',
    is_present: true,
    is_locked: false,
    total_dwell_seconds: 2160, // 36m
    notes: 'Tập cùng HLV cá nhân ca chiều.',
    timeline: [
      {
        timestamp: '2026-11-26T15:58:00.000Z',
        event: 'ENTRY',
        zone_name: 'Cổng Check-in L1',
        camera_code: 'CAM-02',
        description: 'Vào sàn tầng L1',
      },
      {
        timestamp: '2026-11-26T16:04:00.000Z',
        event: 'DWELL',
        zone_name: 'Khung Squat trung tâm',
        camera_code: 'CAM-02',
        description: 'Lưu lại 36 phút',
      },
    ],
  },
  {
    person_id: '#124',
    name: 'Khách tập thử',
    tierLabel: 'Chưa gán hồ sơ',
    visitsMonth: 1,
    camera_id: 'CAM-04',
    confidence: 91,
    dominant_color: '#0b6470',
    first_seen_at: '2026-11-26T16:21:00.000Z',
    last_seen_at: '2026-11-26T16:40:00.000Z',
    current_zone: 'Khu xe đạp & Cardio',
    is_present: true,
    is_locked: false,
    total_dwell_seconds: 1140, // 19m
    notes: 'Khách tập thử ngày đầu, có thể gán tên hội viên để khóa Re-ID.',
    timeline: [
      {
        timestamp: '2026-11-26T16:21:00.000Z',
        event: 'ENTRY',
        zone_name: 'Sảnh cầu thang L2',
        camera_code: 'CAM-04',
        description: 'Tạo mã theo dõi tạm thời #124',
      },
    ],
  },
  {
    person_id: '#131',
    name: 'Phạm Đức Anh',
    tierLabel: 'Hội viên Gold',
    visitsMonth: 26,
    camera_id: 'CAM-02',
    confidence: 97,
    dominant_color: '#0d7480',
    first_seen_at: '2026-11-26T14:40:00.000Z',
    last_seen_at: '2026-11-26T15:42:00.000Z',
    current_zone: 'Đã rời phòng tập',
    is_present: false,
    is_locked: true,
    total_dwell_seconds: 3720, // 62m
    notes: 'Hoàn thành buổi tập 62 phút.',
    timeline: [
      {
        timestamp: '2026-11-26T14:40:00.000Z',
        event: 'ENTRY',
        zone_name: 'Cổng Check-in L1',
        camera_code: 'CAM-02',
        description: 'Check-in buổi chiều',
      },
      {
        timestamp: '2026-11-26T15:42:00.000Z',
        event: 'EXIT',
        zone_name: 'Cổng Check-in L1',
        camera_code: 'CAM-02',
        description: 'Tổng thời gian phiên: 62 phút',
      },
    ],
  },
];

export interface TeamUserItem {
  id: string;
  name: string;
  email: string;
  role: 'Quản trị hệ thống' | 'Quản lý vận hành ca' | 'Kỹ thuật viên AI' | 'Lễ tân & HLV';
  branch: string;
  active: boolean;
  lastSeen: string;
}

export const INITIAL_TEAM_USERS: TeamUserItem[] = [
  {
    id: 'U-01',
    name: 'Vũ Hoàng Nam',
    email: 'nam.vu@spacelens.example',
    role: 'Quản trị hệ thống',
    branch: 'Toàn hệ thống',
    active: true,
    lastSeen: 'Đang trực tuyến',
  },
  {
    id: 'U-02',
    name: 'Nguyễn Lan Anh',
    email: 'lananh.nguyen@spacelens.example',
    role: 'Quản lý vận hành ca',
    branch: 'CN-04 · Trung tâm',
    active: true,
    lastSeen: '4 phút trước',
  },
  {
    id: 'U-03',
    name: 'Đặng Minh Khoa',
    email: 'khoa.dang@spacelens.example',
    role: 'Kỹ thuật viên AI',
    branch: 'Toàn hệ thống',
    active: true,
    lastSeen: '18 phút trước',
  },
  {
    id: 'U-04',
    name: 'Phạm Thu Hà',
    email: 'ha.pham@spacelens.example',
    role: 'Lễ tân & HLV',
    branch: 'CN-04 · Trung tâm',
    active: true,
    lastSeen: '1 giờ trước',
  },
];

export interface RbacPermissionRow {
  perm: string;
  admin: boolean;
  manager: boolean;
  tech: boolean;
  staff: boolean;
}

export const INITIAL_RBAC_MATRIX: RbacPermissionRow[] = [
  { perm: 'Xem luồng video trực tiếp & Tường camera', admin: true, manager: true, tech: true, staff: false },
  { perm: 'Thêm / Chỉnh sửa nguồn RTSP & Kiểm tra frame', admin: true, manager: false, tech: true, staff: false },
  { perm: 'Xóa camera & Quyết định chính sách vùng liên kết', admin: true, manager: false, tech: false, staff: false },
  { perm: 'Bật / Tắt tiến trình AI Worker (YOLOv8)', admin: true, manager: true, tech: true, staff: false },
  { perm: 'Vẽ & Cập nhật đa giác vùng quan sát', admin: true, manager: true, tech: true, staff: false },
  { perm: 'Xem & Khóa định danh hồ sơ hội viên (Re-ID)', admin: true, manager: true, tech: false, staff: true },
  { perm: 'Tạo & Lập lịch xuất báo cáo CSV / PDF', admin: true, manager: true, tech: false, staff: false },
  { perm: 'Quản lý tài khoản & Ma trận phân quyền', admin: true, manager: false, tech: false, staff: false },
];

export interface SavedReportItem {
  id: string;
  name: string;
  type: string;
  format: string;
  created: string;
  size: string;
}

export const INITIAL_SAVED_REPORTS: SavedReportItem[] = [
  {
    id: 'RP-01',
    name: 'Báo cáo tổng hợp công suất & giờ cao điểm (Tháng 11/2026)',
    type: 'Công suất không gian',
    format: 'CSV · PDF',
    created: 'Hôm nay, 15:00',
    size: '1.4 MB',
  },
  {
    id: 'RP-02',
    name: 'Thống kê hiệu suất luồng AI & độ ổn định RTSP',
    type: 'Hạ tầng Camera & AI',
    format: 'CSV',
    created: '25/11/2026',
    size: '680 KB',
  },
  {
    id: 'RP-03',
    name: 'Phân tích hành trình chuyển tiếp & thời gian lưu lại TB',
    type: 'Hành vi hội viên',
    format: 'CSV · PDF',
    created: '23/11/2026',
    size: '2.1 MB',
  },
];

export interface PreviewLogEntry {
  id: string;
  time: string;
  camId: string;
  camName: string;
  level: 'ERROR' | 'WARN' | 'INFO';
  msg: string;
  detail: string;
}

export const INITIAL_PREVIEW_LOGS: PreviewLogEntry[] = [
  {
    id: 'LOG-01',
    time: '16:38:12',
    camId: 'CAM-06',
    camName: 'Khu giãn cơ B1',
    level: 'ERROR',
    msg: 'Quá hạn mở kết nối RTSP sau 3000ms',
    detail:
      'URI=rtsp://admin:****@192.168.1.106:554/sub · OpenCV CAP_FFMPEG trả mã lỗi ETIMEDOUT · Đã xếp lịch thử lại sau 15s.',
  },
  {
    id: 'LOG-02',
    time: '16:30:04',
    camId: 'CAM-01',
    camName: 'Tạ tự do A',
    level: 'INFO',
    msg: 'Đồng bộ trạng thái AI Worker thành công',
    detail:
      'PID=41820 · YOLOv8m · Tốc độ suy luận 18.4ms/frame · Đang xuất sự kiện vào Redis kênh tracking_events.',
  },
  {
    id: 'LOG-03',
    time: '16:15:49',
    camId: 'CAM-02',
    camName: 'Giàn tạ đa năng',
    level: 'WARN',
    msg: 'Dao động băng thông nhẹ trên luồng chính',
    detail:
      'FPS giảm tạm thời từ 30 xuống 23 FPS trong 4 giây rồi tự ổn định về 30 FPS (Bitrate 4.1 Mbps).',
  },
  {
    id: 'LOG-04',
    time: '15:52:10',
    camId: 'CAM-04',
    camName: 'Khu xe đạp & Cardio',
    level: 'INFO',
    msg: 'Cập nhật batch 2 vùng quan sát vào bộ nhớ đệm AI',
    detail:
      'Analytics Service nhận cấu hình polygon chuẩn hóa [0..1] từ NestJS Backend cổng 3500 (200 OK).',
  },
  {
    id: 'LOG-05',
    time: '15:20:00',
    camId: 'CAM-05',
    camName: 'Sân tập chức năng',
    level: 'INFO',
    msg: 'Kiểm tra đọc thử frame tệp video đạt chuẩn',
    detail:
      'Nguồn VIDEO_FILE storage/functional_morning.mp4 · Độ phân giải 1920×1080 · 24.0 FPS.',
  },
];

export function formatDot(n: number): string {
  return Number(n).toLocaleString('de-DE');
}
