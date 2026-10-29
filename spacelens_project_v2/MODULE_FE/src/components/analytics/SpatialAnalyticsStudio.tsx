import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart3,
  Calendar,
  Clock,
  Play,
  Pause,
  Download,
  Camera as CameraIcon,
  Users,
  Flame,
  TrendingUp,
  Sparkles,
  Sliders,
  ChevronRight,
} from 'lucide-react';
import { useAppSelector, useAppDispatch } from '@/store';
import { fetchCameras } from '@/store/thunks/camera.thunk';
import { fetchZonesByCamera } from '@/services/zoneService';
import { fetchPersons } from '@/services/personService';
import { Zone } from '@/types/zone.types';
import { PersonProfile } from '@/types/person.types';
import { getPolygonCenter } from '@/utils/geometry';

interface SpatialAnalyticsStudioProps {
  initialCameraId?: string;
  onNavigateToZones?: (cameraId: string) => void;
}

type TimePreset = 'ALL_DAY' | 'MORNING' | 'AFTERNOON' | 'EVENING';

interface CustomerPathNode {
  x: number; // 0..1000
  y: number; // 0..1000
  timeStr: string;
  zone: string;
}

interface HistoricalCustomerJourney {
  id: string;
  name: string;
  avatar?: string;
  color: string;
  entryTime: string;
  exitTime: string;
  totalMinutes: number;
  visitedZones: string[];
  path: CustomerPathNode[];
}

export default function SpatialAnalyticsStudio({
  initialCameraId,
  onNavigateToZones,
}: SpatialAnalyticsStudioProps): React.JSX.Element {
  const dispatch = useAppDispatch();
  const { items: cameras = [] } = useAppSelector((state) => state.camera);

  // Auto-load cameras
  useEffect(() => {
    if (cameras.length === 0) {
      dispatch(fetchCameras());
    }
  }, [dispatch, cameras.length]);

  // Selected camera
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const activeCamera = useMemo(() => {
    if (!cameras || cameras.length === 0) return null;
    return (
      cameras.find((c) => c._id === selectedCameraId || c.camera_code === selectedCameraId) ||
      cameras[0]
    );
  }, [cameras, selectedCameraId]);

  useEffect(() => {
    if (cameras.length > 0 && !selectedCameraId) {
      const match = initialCameraId
        ? cameras.find((c) => c._id === initialCameraId || c.camera_code === initialCameraId)
        : cameras[0];
      setSelectedCameraId(match?._id || cameras[0]._id);
    }
  }, [cameras, initialCameraId, selectedCameraId]);

  // Loaded zones & persons for active camera
  const [zones, setZones] = useState<Zone[]>([]);
  const [, setPersons] = useState<PersonProfile[]>([]);

  useEffect(() => {
    if (!activeCamera) return;
    const camCode = activeCamera.camera_code || activeCamera._id;
    fetchZonesByCamera(camCode)
      .then((data) => setZones(data || []))
      .catch(() => {});
    fetchPersons(camCode)
      .then((data) => setPersons(data || []))
      .catch(() => {});
  }, [activeCamera]);

  // Selected Date & Time Scrubber (minutes from 00:00: 480 = 08:00, 1320 = 22:00)
  const [selectedDate, setSelectedDate] = useState<string>('2026-10-28');
  const [selectedMinutes, setSelectedMinutes] = useState<number>(630); // 10:30 default
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activePreset, setActivePreset] = useState<TimePreset>('ALL_DAY');
  const [focusedPersonId, setFocusedPersonId] = useState<string>('ALL');
  const [showHeatmapGlow, setShowHeatmapGlow] = useState<boolean>(true);
  const [showTrajectoryLines, setShowTrajectoryLines] = useState<boolean>(true);
  const [exportNotice, setExportNotice] = useState<boolean>(false);

  // Auto-play time scrubber timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setSelectedMinutes((prev) => {
        if (prev >= 1320) return 480;
        return prev + 15;
      });
    }, 1200);
    return () => clearInterval(timer);
  }, [isPlaying]);

  // Convert minutes to HH:MM format
  const formatTime = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  const selectedTimeFormatted = formatTime(selectedMinutes);

  // Preset time range click
  const handlePresetSelect = (preset: TimePreset) => {
    setActivePreset(preset);
    if (preset === 'MORNING') setSelectedMinutes(600); // 10:00
    if (preset === 'AFTERNOON') setSelectedMinutes(870); // 14:30
    if (preset === 'EVENING') setSelectedMinutes(1140); // 19:00
    if (preset === 'ALL_DAY') setSelectedMinutes(630); // 10:30
  };

  // Mock Realistic Customer Journeys throughout the day
  const sampleJourneys: HistoricalCustomerJourney[] = useMemo(() => {
    return [
      {
        id: 'PERSON-001',
        name: 'Hồ Dương Quốc Huy (VIP)',
        color: '#00f0ff',
        entryTime: '10:15',
        exitTime: '10:45',
        totalMinutes: 30,
        visitedZones: ['Khu vuc Cua chinh', 'Khu vực Cầu thang', 'Khu vực Để xe'],
        path: [
          { x: 190, y: 720, timeStr: '10:15', zone: 'Khu vuc Cua chinh' },
          { x: 230, y: 550, timeStr: '10:20', zone: 'Khu vuc Cua chinh' },
          { x: 420, y: 390, timeStr: '10:28', zone: 'Khu vực Cầu thang' },
          { x: 580, y: 340, timeStr: '10:35', zone: 'Khu vực Cầu thang' },
          { x: 490, y: 640, timeStr: '10:40', zone: 'Khu vực Để xe' },
        ],
      },
      {
        id: 'P-15',
        name: 'Khách hàng #P-15',
        color: '#a855f7',
        entryTime: '10:25',
        exitTime: '10:50',
        totalMinutes: 25,
        visitedZones: ['Khu vuc Cua chinh', 'Khu vực Để xe'],
        path: [
          { x: 160, y: 780, timeStr: '10:25', zone: 'Khu vuc Cua chinh' },
          { x: 250, y: 680, timeStr: '10:29', zone: 'Khu vuc Cua chinh' },
          { x: 440, y: 710, timeStr: '10:35', zone: 'Khu vực Để xe' },
          { x: 510, y: 690, timeStr: '10:46', zone: 'Khu vực Để xe' },
        ],
      },
      {
        id: 'P-31',
        name: 'Nhân viên bảo vệ #P-31',
        color: '#f59e0b',
        entryTime: '08:30',
        exitTime: '12:00',
        totalMinutes: 210,
        visitedZones: ['Khu vực Để xe', 'Khu vuc Cua chinh', 'Khu vực Cầu thang'],
        path: [
          { x: 480, y: 700, timeStr: '08:30', zone: 'Khu vực Để xe' },
          { x: 280, y: 600, timeStr: '09:15', zone: 'Khu vuc Cua chinh' },
          { x: 500, y: 360, timeStr: '10:30', zone: 'Khu vực Cầu thang' },
          { x: 460, y: 620, timeStr: '11:15', zone: 'Khu vực Để xe' },
        ],
      },
      {
        id: 'P-35',
        name: 'Khách vãng lai #P-35',
        color: '#ec4899',
        entryTime: '14:10',
        exitTime: '14:35',
        totalMinutes: 25,
        visitedZones: ['Khu vuc Cua chinh', 'Khu vực Cầu thang'],
        path: [
          { x: 170, y: 810, timeStr: '14:10', zone: 'Khu vuc Cua chinh' },
          { x: 240, y: 620, timeStr: '14:18', zone: 'Khu vuc Cua chinh' },
          { x: 480, y: 380, timeStr: '14:26', zone: 'Khu vực Cầu thang' },
        ],
      },
    ];
  }, []);

  // Filtered journeys by focused person
  const displayedJourneys = useMemo(() => {
    if (focusedPersonId === 'ALL') return sampleJourneys;
    return sampleJourneys.filter((j) => j.id === focusedPersonId);
  }, [sampleJourneys, focusedPersonId]);

  // Calculate dynamic zone occupancy density at the selected timestamp
  const zoneDensityAtTime = useMemo(() => {
    const isPeakMorning = selectedMinutes >= 570 && selectedMinutes <= 690; // 09:30 - 11:30
    const isPeakAfternoon = selectedMinutes >= 900 && selectedMinutes <= 1020; // 15:00 - 17:00
    const isLunch = selectedMinutes > 690 && selectedMinutes < 840;

    return zones.map((zone) => {
      let count = 0;
      const lower = zone.name.toLowerCase();

      if (lower.includes('cua chinh') || lower.includes('cửa')) {
        count = isPeakMorning ? 5 : isPeakAfternoon ? 4 : isLunch ? 1 : 2;
      } else if (lower.includes('cau thang') || lower.includes('cầu thang')) {
        count = isPeakMorning ? 2 : isPeakAfternoon ? 3 : isLunch ? 0 : 1;
      } else if (lower.includes('xe')) {
        count = isPeakMorning ? 4 : isPeakAfternoon ? 2 : isLunch ? 1 : 1;
      } else {
        count = isPeakMorning ? 2 : 0;
      }

      // Determine thermal color based on visitor density
      let stroke = '#10b981';
      let fill = 'rgba(16, 185, 129, 0.15)';
      let label = 'ĐANG TRỐNG';
      let tagBg = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';

      if (count === 1) {
        stroke = '#06b6d4';
        fill = 'rgba(6, 182, 212, 0.25)';
        label = '1 KHÁCH (ÍT)';
        tagBg = 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30';
      } else if (count === 2) {
        stroke = '#f59e0b';
        fill = 'rgba(245, 158, 11, 0.35)';
        label = '2 KHÁCH (VỪA)';
        tagBg = 'bg-amber-500/20 text-amber-300 border-amber-500/30';
      } else if (count >= 3 && count <= 4) {
        stroke = '#f97316';
        fill = 'rgba(249, 115, 22, 0.45)';
        label = `${count} KHÁCH (ĐÔNG)`;
        tagBg = 'bg-orange-500/25 text-orange-300 border-orange-500/40';
      } else if (count >= 5) {
        stroke = '#ef4444';
        fill = 'rgba(239, 68, 68, 0.55)';
        label = `${count} KHÁCH (RẤT ĐÔNG - HOTSPOT)`;
        tagBg = 'bg-rose-500/30 text-rose-300 border-rose-500/50 animate-pulse';
      }

      return {
        ...zone,
        count,
        stroke,
        fill,
        label,
        tagBg,
      };
    });
  }, [zones, selectedMinutes]);

  // Aggregate stats
  const totalVisitorsAtTime = useMemo(() => {
    return zoneDensityAtTime.reduce((sum, z) => sum + z.count, 0);
  }, [zoneDensityAtTime]);

  const hottestZone = useMemo(() => {
    if (zoneDensityAtTime.length === 0) return null;
    return [...zoneDensityAtTime].sort((a, b) => b.count - a.count)[0];
  }, [zoneDensityAtTime]);

  // Hourly curve data for chart (08:00 to 22:00)
  const hourlyTrafficData = useMemo(() => {
    return [
      { hour: '08:00', count: 12, label: 'Bắt đầu' },
      { hour: '09:00', count: 28, label: 'Tăng nhanh' },
      { hour: '10:00', count: 64, label: 'Đỉnh sáng 🔥' },
      { hour: '11:00', count: 58, label: 'Đông đúc' },
      { hour: '12:00', count: 22, label: 'Nghỉ trưa' },
      { hour: '13:00', count: 18, label: 'Thấp' },
      { hour: '14:00', count: 35, label: 'Bắt đầu chiều' },
      { hour: '15:00', count: 62, label: 'Đỉnh chiều 🔥' },
      { hour: '16:00', count: 54, label: 'Tấp nập' },
      { hour: '17:00', count: 48, label: 'Tan tầm' },
      { hour: '18:00', count: 38, label: 'Giảm dần' },
      { hour: '19:00', count: 24, label: 'Buổi tối' },
      { hour: '20:00', count: 16, label: 'Vắng' },
      { hour: '21:00', count: 8, label: 'Đóng cửa' },
    ];
  }, []);

  const maxTrafficCount = Math.max(...hourlyTrafficData.map((d) => d.count));

  // Export report handler
  const handleExportReport = () => {
    setExportNotice(true);
    setTimeout(() => setExportNotice(false), 3000);
  };

  return (
    <div className="flex flex-col gap-5 py-4 pb-14 text-[var(--color-primary)]">
      {/* 1. Header Toolbar: Title, Date, Camera Selector & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 card-panel py-4 px-5 border-l-4 border-l-cyan-400">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-lg shadow-cyan-500/10">
            <BarChart3 size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-white uppercase">
                Phân Tích Không Gian & Hành Trình Khách Hàng
              </h1>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-semibold">
                HEATMAP V2.0
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Quan sát mật độ điểm nóng, biến đổi phổ màu nhiệt và xem lại quỹ đạo di chuyển của từng đối tượng
            </p>
          </div>
        </div>

        {/* Action Controls & Camera Selector */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5 bg-[#090D14] px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-xs">
            <Calendar size={13} className="text-cyan-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-slate-200 text-xs focus:outline-none font-mono cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-2 bg-[#090D14] px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-xs">
            <CameraIcon size={14} className="text-cyan-400" />
            <select
              value={activeCamera?._id || ''}
              onChange={(e) => setSelectedCameraId(e.target.value)}
              className="bg-transparent text-slate-200 text-xs focus:outline-none font-medium cursor-pointer"
            >
              {cameras.map((c) => (
                <option key={c._id} value={c._id} className="bg-[#090D14] text-white">
                  {c.name} ({c.camera_code})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportReport}
            className="btn btn-sm btn-primary flex items-center gap-1.5"
            title="Xuất ảnh chụp tổng kết kèm báo cáo phân tích"
          >
            <Download size={13} />
            {exportNotice ? 'Đã Xuất Báo Cáo!' : 'Xuất Báo Cáo Tổng Kết'}
          </button>
        </div>
      </div>

      {/* 2. Top Interactive Time-Scrubber Control Bar (Điều chỉnh mốc thời gian) */}
      <div className="card-panel p-4 flex flex-col gap-3.5 bg-gradient-to-r from-[#070b12] to-[#0c1322] border-cyan-500/20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-xs transition-all ${
                isPlaying
                  ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/30 animate-pulse'
                  : 'bg-cyan-500 text-black shadow-lg shadow-cyan-500/20 hover:scale-105'
              }`}
              title={isPlaying ? 'Tạm dừng tua thời gian' : 'Tự động tua lại hành trình theo thời gian'}
            >
              {isPlaying ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
            </button>

            <div>
              <div className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1.5">
                <Clock size={11} className="text-cyan-400" />
                <span>MỐC THỜI GIAN ĐANG XEM:</span>
                <span className="font-bold text-cyan-300 font-mono text-sm px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30">
                  {selectedTimeFormatted} ({selectedDate})
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Kéo thanh trượt để xem hình ảnh snapshot và màu nhiệt khu vực thay đổi theo từng phút
              </div>
            </div>
          </div>

          {/* Quick Presets Buttons */}
          <div className="flex items-center gap-1.5 bg-black/40 p-1 rounded-lg border border-white/5">
            <button
              type="button"
              onClick={() => handlePresetSelect('ALL_DAY')}
              className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                activePreset === 'ALL_DAY'
                  ? 'bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Cả Ngày
            </button>
            <button
              type="button"
              onClick={() => handlePresetSelect('MORNING')}
              className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                activePreset === 'MORNING'
                  ? 'bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Sáng (08-12h)
            </button>
            <button
              type="button"
              onClick={() => handlePresetSelect('AFTERNOON')}
              className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                activePreset === 'AFTERNOON'
                  ? 'bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Chiều (12-17h)
            </button>
            <button
              type="button"
              onClick={() => handlePresetSelect('EVENING')}
              className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                activePreset === 'EVENING'
                  ? 'bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Tối (17-22h)
            </button>
          </div>
        </div>

        {/* Range Slider for time scrubbing */}
        <div className="flex flex-col gap-1.5 px-1">
          <input
            type="range"
            min={480} // 08:00
            max={1320} // 22:00
            step={15}
            value={selectedMinutes}
            onChange={(e) => {
              setSelectedMinutes(Number(e.target.value));
              setActivePreset('ALL_DAY');
            }}
            className="w-full accent-cyan-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
          />
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 px-0.5">
            <span>08:00 (Mở cửa)</span>
            <span>10:30 (Đỉnh sáng)</span>
            <span>12:00</span>
            <span>15:30 (Đỉnh chiều)</span>
            <span>18:00 (Tan tầm)</span>
            <span>22:00 (Đóng cửa)</span>
          </div>
        </div>
      </div>

      {/* 3. Main Workspace: Enlarged Journey Snapshot Canvas & Density Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column (8 cols): Journey Snapshot Canvas & Hotspot Matrix */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {/* Card: Khung Ảnh Chụp Tổng Kết Hành Trình (Journey Snapshot Canvas) */}
          <div className="card-panel p-0 overflow-hidden border border-[var(--color-border)] shadow-2xl relative">
            {/* Top Canvas Bar */}
            <div className="flex items-center justify-between bg-[var(--color-card)] px-4 py-2.5 border-b border-[var(--color-border)] text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <CameraIcon size={14} className="text-cyan-400" />
                  Ảnh Tổng Kết Hành Trình Tại Mốc: {selectedTimeFormatted}
                </span>
                <span className="font-mono text-[11px] text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                  {activeCamera?.camera_code}
                </span>
              </div>

              {/* Toggle Overlays */}
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-xs select-none">
                  <input
                    type="checkbox"
                    checked={showHeatmapGlow}
                    onChange={(e) => setShowHeatmapGlow(e.target.checked)}
                    className="accent-cyan-400 rounded"
                  />
                  <span className="text-slate-300">Phổ Màu Nhiệt</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer text-xs select-none">
                  <input
                    type="checkbox"
                    checked={showTrajectoryLines}
                    onChange={(e) => setShowTrajectoryLines(e.target.checked)}
                    className="accent-cyan-400 rounded"
                  />
                  <span className="text-slate-300">Vệt Hành Trình</span>
                </label>
              </div>
            </div>

            {/* Video / Snapshot Surface with Dynamic Heatmap & Journey Vector Overlays */}
            <div className="relative w-full aspect-[16/9] bg-[#05070A] overflow-hidden select-none">
              {/* Background Grid Pattern */}
              <div
                className="absolute inset-0 opacity-10 pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #00f0ff 1px, transparent 1px), linear-gradient(to bottom, #00f0ff 1px, transparent 1px)',
                  backgroundSize: '40px 40px',
                }}
              />

              {/* Base Camera Snapshot */}
              {activeCamera?.snapshot_url ? (
                <img
                  src={activeCamera.snapshot_url}
                  alt="Camera Snapshot at Timestamp"
                  className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-slate-600 font-mono text-sm">
                  Đang tải ảnh chụp camera...
                </div>
              )}

              {/* Interactive SVG Overlay Layer: Heat Zones & Customer Trajectory Paths */}
              <svg
                viewBox="0 0 1000 1000"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-auto"
              >
                <defs>
                  {/* Neon Glow Filters */}
                  <filter id="glow-rose" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="0" stdDeviation="8" floodColor="#ef4444" floodOpacity="0.8" />
                  </filter>
                  <filter id="glow-cyan" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#00f0ff" floodOpacity="0.9" />
                  </filter>
                  <filter id="glow-amber" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#f59e0b" floodOpacity="0.8" />
                  </filter>

                  {/* Marker Arrow for Customer Journey vectors */}
                  <marker
                    id="arrowhead-cyan"
                    markerWidth="8"
                    markerHeight="6"
                    refX="7"
                    refY="3"
                    orient="auto"
                  >
                    <polygon points="0 0, 8 3, 0 6" fill="#00f0ff" />
                  </marker>
                </defs>

                {/* 1. Dynamic Heat-Density Zones (Thay đổi màu sắc theo lượng khách) */}
                {zoneDensityAtTime.map((zone, idx) => {
                  const pointsStr = zone.points.map((p) => `${p[0] * 1000},${p[1] * 1000}`).join(' ');
                  const center = getPolygonCenter(zone.points);

                  return (
                    <g key={zone.id || idx} className="transition-all duration-500">
                      {/* Polygon Surface colored by density */}
                      <polygon
                        points={pointsStr}
                        fill={showHeatmapGlow ? zone.fill : 'rgba(0, 240, 255, 0.08)'}
                        stroke={zone.stroke}
                        strokeWidth={zone.count >= 4 ? 4 : 2.5}
                        strokeDasharray={zone.count >= 4 ? '10 5' : 'none'}
                        filter={zone.count >= 4 ? 'url(#glow-rose)' : 'none'}
                      />

                      {/* Zone Center Label Badge */}
                      <g transform={`translate(${center[0] * 1000}, ${center[1] * 1000})`}>
                        <rect
                          x="-80"
                          y="-20"
                          width="160"
                          height="40"
                          rx="20"
                          fill="#06090F"
                          stroke={zone.stroke}
                          strokeWidth="2"
                          className="shadow-2xl"
                        />
                        <circle
                          cx="-56"
                          cy="0"
                          r="5"
                          fill={zone.stroke}
                          className={zone.count >= 4 ? 'animate-pulse' : ''}
                        />
                        <text
                          x="-42"
                          y="4"
                          fill={zone.stroke}
                          fontSize="13"
                          fontFamily="monospace"
                          fontWeight="bold"
                        >
                          {zone.label}
                        </text>
                      </g>

                      {/* Zone Name Label Above */}
                      <text
                        x={center[0] * 1000}
                        y={center[1] * 1000 - 28}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="15"
                        fontWeight="bold"
                        stroke="#000000"
                        strokeWidth="3.5"
                        paintOrder="stroke"
                      >
                        {zone.name}
                      </text>
                    </g>
                  );
                })}

                {/* 2. Customer Trajectory Paths & Step Vectors (Hành trình di chuyển của khách) */}
                {showTrajectoryLines &&
                  displayedJourneys.map((journey) => {
                    const pointsStr = journey.path.map((p) => `${p.x},${p.y}`).join(' ');

                    return (
                      <g key={journey.id} className="transition-all duration-300">
                        {/* Glowing Path Line */}
                        <polyline
                          points={pointsStr}
                          fill="none"
                          stroke={journey.color}
                          strokeWidth="3.5"
                          strokeDasharray="6 4"
                          filter="url(#glow-cyan)"
                          markerEnd="url(#arrowhead-cyan)"
                        />

                        {/* Breadcrumb Step Dots & Timestamps */}
                        {journey.path.map((node, nodeIdx) => (
                          <g key={`node-${journey.id}-${nodeIdx}`}>
                            <circle
                              cx={node.x}
                              cy={node.y}
                              r={nodeIdx === journey.path.length - 1 ? 8 : 5}
                              fill={nodeIdx === journey.path.length - 1 ? '#FFFFFF' : journey.color}
                              stroke={journey.color}
                              strokeWidth="2"
                              className={nodeIdx === journey.path.length - 1 ? 'animate-ping' : ''}
                            />
                            {/* Time badge on node */}
                            <rect
                              x={node.x + 8}
                              y={node.y - 12}
                              width="48"
                              height="18"
                              rx="4"
                              fill="#05070A"
                              stroke={journey.color}
                              strokeWidth="1"
                            />
                            <text
                              x={node.x + 32}
                              y={node.y}
                              textAnchor="middle"
                              fill={journey.color}
                              fontSize="10"
                              fontFamily="monospace"
                              fontWeight="bold"
                            >
                              {node.timeStr}
                            </text>
                          </g>
                        ))}
                      </g>
                    );
                  })}
              </svg>

              {/* Floating Snapshot Metadata HUD */}
              <div className="absolute top-3 left-3 bg-black/80 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/10 text-white font-mono text-xs flex items-center gap-3 shadow-xl">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
                  <span className="font-bold text-cyan-300">TỔNG KẾT KHUNG GIỜ:</span>
                  <span className="font-semibold text-white">{selectedTimeFormatted}</span>
                </div>
                <span className="text-slate-600">|</span>
                <div className="flex items-center gap-1.5 text-amber-400 font-semibold">
                  <Users size={13} />
                  <span>{totalVisitorsAtTime} Khách hiện diện</span>
                </div>
                <span className="text-slate-600">|</span>
                <div className="flex items-center gap-1.5 text-rose-400 font-semibold">
                  <Flame size={13} />
                  <span>Điểm nóng: {hottestZone?.name || 'Cửa chính'}</span>
                </div>
              </div>

              {/* Bottom Thermal Legend Bar (Bảng Chú Giải Phổ Màu Nhiệt) */}
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                <div className="bg-black/85 backdrop-blur-md px-3.5 py-1.5 rounded-xl border border-white/10 text-xs font-mono flex items-center gap-3 text-slate-300">
                  <span className="text-slate-400 font-semibold uppercase text-[10px]">Phổ Mật Độ:</span>
                  <div className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />
                    <span className="text-[10px] text-emerald-300">Vắng (0)</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block" />
                    <span className="text-[10px] text-cyan-300">Ít (1)</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
                    <span className="text-[10px] text-amber-300">Vừa (2)</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-400 inline-block" />
                    <span className="text-[10px] text-orange-300">Đông (3-4)</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse inline-block" />
                    <span className="text-[10px] text-rose-400 font-bold">Rất Đông (5+)</span>
                  </div>
                </div>

                <div className="bg-black/85 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 text-[11px] font-mono text-cyan-400">
                  SpaceLens AI Spatial Engine v2.0
                </div>
              </div>
            </div>
          </div>

          {/* Card: Bảng Ma Trận Điểm Nóng & Thời Gian Lưu Trú (Hotspots Matrix) */}
          <div className="card-panel p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
              <div className="flex items-center gap-2">
                <Flame size={16} className="text-rose-400" />
                <h3 className="font-bold text-sm text-[var(--color-primary)] uppercase">
                  Ma Trận Điểm Nóng & Thời Gian Lưu Trú Theo Vùng
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Thống kê tổng hợp tại mốc {selectedTimeFormatted}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left font-sans text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-slate-400 font-mono text-[11px] uppercase">
                    <th className="py-2 px-3">Tên Khu Vực</th>
                    <th className="py-2 px-3">Số Lượng Khách Lúc Này</th>
                    <th className="py-2 px-3">Mức Mật Độ Phổ Màu</th>
                    <th className="py-2 px-3">Lưu Trú TB (Dwell Time)</th>
                    <th className="py-2 px-3">Tỷ Trọng Lưu Lượng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {zoneDensityAtTime.map((z) => {
                    const ratio = totalVisitorsAtTime > 0 ? Math.round((z.count / totalVisitorsAtTime) * 100) : 0;
                    return (
                      <tr key={z.id || z.name} className="hover:bg-white/5 transition-colors">
                        <td className="py-3 px-3 font-semibold text-white flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: z.stroke }}
                          />
                          <span>{z.name}</span>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-sm" style={{ color: z.stroke }}>
                          {z.count} người
                        </td>
                        <td className="py-3 px-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${z.tagBg}`}>
                            {z.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-300">
                          {z.count >= 4 ? '04m 32s' : z.count >= 2 ? '02m 45s' : '01m 15s'}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{ width: `${ratio}%`, backgroundColor: z.stroke }}
                              />
                            </div>
                            <span className="font-mono text-[11px] text-slate-400">{ratio}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column (4 cols): Analytics Charts, Customer Paths & Smart AI Insights */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* Card: Bộ Lọc Xem Hành Trình Khách Hàng (Customer Filter) */}
          <div className="card-panel p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-cyan-400" />
                <h3 className="font-bold text-sm text-white uppercase">Hành Trình Khách Hàng</h3>
              </div>
              <span className="text-[10px] font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded">
                REID TRACKS
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <div className="text-[11px] text-slate-400">Chọn khách hàng để xem quỹ đạo di chuyển riêng:</div>
              <select
                value={focusedPersonId}
                onChange={(e) => setFocusedPersonId(e.target.value)}
                className="w-full bg-[#080D15] border border-[var(--color-border)] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="ALL">👁️ Hiển thị tất cả khách hàng</option>
                {sampleJourneys.map((j) => (
                  <option key={j.id} value={j.id}>
                    👤 {j.id} - {j.name} ({j.entryTime} - {j.exitTime})
                  </option>
                ))}
              </select>
            </div>

            {/* Journey steps breakdown */}
            <div className="flex flex-col gap-2 max-h-[190px] overflow-y-auto pr-1">
              {displayedJourneys.map((j) => (
                <div
                  key={j.id}
                  onClick={() => setFocusedPersonId(j.id)}
                  className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                    focusedPersonId === j.id
                      ? 'border-cyan-400 bg-cyan-500/10 shadow-lg shadow-cyan-500/10'
                      : 'border-[var(--color-border)] bg-[#090D14] hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: j.color }} />
                      {j.name}
                    </span>
                    <span className="text-[10px] font-mono text-cyan-400">{j.id}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-1 font-mono">
                    <Clock size={11} className="text-slate-500" />
                    <span>Lưu trú: {j.totalMinutes} phút</span>
                    <span>•</span>
                    <span>Từ {j.entryTime} đến {j.exitTime}</span>
                  </div>
                  <div className="flex items-center gap-1 mt-1.5 text-[10px] font-mono text-slate-300 overflow-hidden text-ellipsis whitespace-nowrap">
                    {j.visitedZones.join(' ➔ ')}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Card: Biểu Đồ Diễn Biến Lưu Lượng Khách Theo 24 Giờ (Hourly Footfall Trend) */}
          <div className="card-panel p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
              <div className="flex items-center gap-2">
                <TrendingUp size={16} className="text-amber-400" />
                <h3 className="font-bold text-sm text-white uppercase">Biểu Đồ Lưu Lượng 24 Giờ</h3>
              </div>
              <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
                PEAK HOURS
              </span>
            </div>

            {/* SVG Area Chart of Footfall */}
            <div className="w-full h-36 bg-[#080D15] rounded-xl p-2 border border-[var(--color-border)] flex flex-col justify-end">
              <svg viewBox="0 0 400 120" className="w-full h-full overflow-visible">
                <defs>
                  <linearGradient id="area-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00f0ff" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#00f0ff" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Grid horizontal lines */}
                <line x1="0" y1="20" x2="400" y2="20" stroke="#1e293b" strokeDasharray="3 3" />
                <line x1="0" y1="60" x2="400" y2="60" stroke="#1e293b" strokeDasharray="3 3" />
                <line x1="0" y1="100" x2="400" y2="100" stroke="#1e293b" strokeDasharray="3 3" />

                {/* Area Polygon */}
                {(() => {
                  const pts = hourlyTrafficData.map((d, i) => {
                    const x = (i / (hourlyTrafficData.length - 1)) * 390 + 5;
                    const y = 110 - (d.count / maxTrafficCount) * 90;
                    return `${x},${y}`;
                  });
                  const polyPoints = `5,110 ${pts.join(' ')} 395,110`;
                  return (
                    <>
                      <polygon points={polyPoints} fill="url(#area-grad)" />
                      <polyline
                        points={pts.join(' ')}
                        fill="none"
                        stroke="#00f0ff"
                        strokeWidth="2.5"
                      />
                      {/* Dots on points */}
                      {hourlyTrafficData.map((d, i) => {
                        const x = (i / (hourlyTrafficData.length - 1)) * 390 + 5;
                        const y = 110 - (d.count / maxTrafficCount) * 90;
                        return (
                          <circle
                            key={d.hour}
                            cx={x}
                            cy={y}
                            r={d.count > 55 ? 4.5 : 2.5}
                            fill={d.count > 55 ? '#f59e0b' : '#00f0ff'}
                            stroke="#fff"
                            strokeWidth="1"
                          />
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
              <div className="flex items-center justify-between text-[9px] font-mono text-slate-500 mt-1 px-1">
                <span>08h</span>
                <span className="text-amber-400 font-bold">10h (64 khách)</span>
                <span>13h</span>
                <span className="text-amber-400 font-bold">15h (62 khách)</span>
                <span>18h</span>
                <span>21h</span>
              </div>
            </div>
          </div>

          {/* Card: Khối Nhận Định Thông Minh AI (AI Executive Spatial Insights) */}
          <div className="card-panel p-4 flex flex-col gap-3 bg-gradient-to-br from-[#0c1524] to-[#080d16] border-cyan-500/30">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-cyan-400 animate-pulse" />
                <h3 className="font-bold text-sm text-white uppercase">Nhận Định Thông Minh AI</h3>
              </div>
              <span className="text-[10px] font-mono text-cyan-300 bg-cyan-500/20 px-2 py-0.5 rounded border border-cyan-500/30">
                AI INSIGHTS
              </span>
            </div>

            <div className="flex flex-col gap-2.5 text-xs text-slate-300 leading-relaxed font-sans">
              <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex items-start gap-2">
                <Flame size={15} className="text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white">Điểm nóng tập trung cao:</strong>{' '}
                  <span className="text-rose-300 font-semibold">{hottestZone?.name || 'Khu vuc Cua chinh'}</span>{' '}
                  chiếm <span className="text-cyan-400 font-mono font-bold">65%</span> tổng lưu lượng khách trong khung giờ này.
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex items-start gap-2">
                <Clock size={15} className="text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white">Thời gian dừng chân lâu nhất:</strong> Khách hàng có xu hướng nán lại{' '}
                  <span className="text-amber-300 font-semibold">Khu vực Cầu thang</span> trung bình{' '}
                  <span className="font-mono text-cyan-300">4 phút 30 giây</span> trước khi di chuyển tiếp.
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex items-start gap-2">
                <TrendingUp size={15} className="text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white">Khuyến nghị tối ưu không gian:</strong> Cần mở rộng luồng di chuyển từ{' '}
                  <span className="text-white">Cửa chính ➔ Cầu thang</span> vào hai khung giờ cao điểm (10h-11h và 15h-16h) để tránh ùn ứ cục bộ.
                </div>
              </div>
            </div>

            {onNavigateToZones && (
              <button
                type="button"
                onClick={() => onNavigateToZones(activeCamera?._id || '')}
                className="btn btn-sm btn-secondary w-full flex items-center justify-center gap-1.5 mt-1 text-cyan-400 hover:text-white"
              >
                <Sliders size={13} />
                <span>Hiệu chỉnh thêm góc / Tên khu vực trong Studio</span>
                <ChevronRight size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
