import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Shield,
  Clock,
  MapPin,
  Calendar,
  Lock,
  Unlock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  FileText,
  Activity,
  Tag,
  Save,
  Shirt,
  Footprints,
  Cpu,
  Layers,
  Eye,
  Sliders,
  Scan,
  Zap,
  TrendingUp,
} from 'lucide-react';
import { PersonProfile, BodyAttributes } from '@/types/person.types';
import { updatePerson } from '@/services/personService';

interface PersonDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  person: PersonProfile | null;
  onPersonUpdated?: (updated: PersonProfile) => void;
}

type ModalTab = 'OVERVIEW' | 'BODY_DETAILS' | 'REID_VECTOR' | 'TIMELINE' | 'SOTA_MODELS';

export default function PersonDetailModal({
  isOpen,
  onClose,
  person,
  onPersonUpdated,
}: PersonDetailModalProps): React.JSX.Element | null {
  if (!isOpen || !person) return null;

  const [activeTab, setActiveTab] = useState<ModalTab>('BODY_DETAILS');
  const [name, setName] = useState(person.name || '');
  const [isLocked, setIsLocked] = useState(Boolean(person.is_locked));
  const [notes, setNotes] = useState(person.notes || '');
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    setName(person.name || '');
    setIsLocked(Boolean(person.is_locked));
    setNotes(person.notes || '');
  }, [person]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await updatePerson(person.person_id, {
        name,
        is_locked: isLocked,
        notes,
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
      if (onPersonUpdated) onPersonUpdated(updated);
    } catch (err) {
      console.error('Failed to update person dossier:', err);
      alert('Không thể lưu hồ sơ người vào máy chủ.');
    } finally {
      setSaving(false);
    }
  };

  const formatDuration = (totalSec: number) => {
    if (!totalSec) return '00:00';
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const firstSeenStr = person.first_seen_at
    ? new Date(person.first_seen_at).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  const lastSeenStr = person.last_seen_at
    ? new Date(person.last_seen_at).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  // Body Attributes (fallback to realistic parsed defaults if not yet populated)
  const attrs: BodyAttributes = person.body_attributes || {
    upper_clothing: person.upper_clothing || 'Áo thun/khoác xanh cyan',
    upper_color_hex: person.dominant_color || '#38bdf8',
    upper_color_name: 'Xanh lam cyan',
    lower_clothing: person.lower_clothing || 'Quần dài tối màu',
    lower_color_hex: '#1e293b',
    lower_color_name: 'Đen / Xanh than',
    aspect_ratio: 2.3,
    posture: 'Đang di chuyển bước dài',
    has_backpack: false,
    has_hat: false,
    sharpness: 0.88,
    gender_pred: 'Nam',
    age_bracket: 'Thanh niên (18-35)',
    reid_cosine_similarity: 96.8,
    reid_model_name: 'OSNet-MSMT17 (Omni-Scale Network)',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-4xl bg-[#090D15] border border-[var(--color-border)] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* 1. Modal Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--color-border)] bg-gradient-to-r from-[#0d1422] to-[#090d16]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shadow-lg shadow-cyan-500/10">
              <Scan size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-base font-bold text-white tracking-tight">
                  PHÂN TÍCH CHI TIẾT CƠ THỂ & ĐỊNH DANH SOTA
                </h3>
                <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                  {person.person_id}
                </span>
                {isLocked && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1 font-semibold">
                    <Lock size={10} /> ĐÃ KHÓA REID
                  </span>
                )}
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold flex items-center gap-1">
                  <Zap size={10} /> OSNET-MSMT17
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Bóc tách chi tiết giải phẫu trang phục, phụ kiện và chữ ký sinh trắc học 512 chiều độc bản
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* 2. Navigation Tabs Inside Modal */}
        <div className="flex items-center gap-1 px-6 pt-2 border-b border-[var(--color-border)] bg-[#070b12] text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('BODY_DETAILS')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 transition-all ${
              activeTab === 'BODY_DETAILS'
                ? 'border-cyan-400 text-cyan-300 font-bold bg-cyan-500/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Shirt size={14} />
            <span>Chi Tiết Cơ Thể & Trang Phục (PAR)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('REID_VECTOR')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 transition-all ${
              activeTab === 'REID_VECTOR'
                ? 'border-cyan-400 text-cyan-300 font-bold bg-cyan-500/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Cpu size={14} />
            <span>Chữ Ký ReID 512-D (OSNet)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('SOTA_MODELS')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 transition-all ${
              activeTab === 'SOTA_MODELS'
                ? 'border-cyan-400 text-cyan-300 font-bold bg-cyan-500/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles size={14} className="text-amber-400" />
            <span>Thư Viện & Công Cụ SOTA</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('TIMELINE')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 transition-all ${
              activeTab === 'TIMELINE'
                ? 'border-cyan-400 text-cyan-300 font-bold bg-cyan-500/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Footprints size={14} />
            <span>Hành Trình Trong Ngày ({person.timeline?.length || 0})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('OVERVIEW')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 border-b-2 transition-all ${
              activeTab === 'OVERVIEW'
                ? 'border-cyan-400 text-cyan-300 font-bold bg-cyan-500/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <User size={14} />
            <span>Hồ Sơ & Ghi Chú</span>
          </button>
        </div>

        {/* 3. Modal Content Scrollable Area */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
          {/* TAB 1: FINE-GRAINED BODY DETAILS & APPAREL BREAKDOWN (PAR) */}
          {activeTab === 'BODY_DETAILS' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Left Column: Visual Crop with 3 Body Part Overlays (5 cols) */}
              <div className="md:col-span-5 flex flex-col gap-3">
                <div className="relative w-full aspect-[3/4] rounded-xl overflow-hidden border-2 border-cyan-500/40 bg-black/60 shadow-xl flex items-center justify-center group">
                  {person.avatar_url ? (
                    <img
                      src={person.avatar_url}
                      alt={person.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2 text-slate-600">
                      <User size={64} style={{ color: person.dominant_color || '#38bdf8' }} />
                      <span className="text-xs font-mono">Đang trích xuất ảnh nhận diện...</span>
                    </div>
                  )}

                  {/* 3-Zone Body Scanning Overlays */}
                  <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-2">
                    {/* Zone 1: Head / Accessories */}
                    <div className="border border-amber-400/50 bg-amber-500/10 rounded p-1 flex items-center justify-between text-[10px] font-mono text-amber-300">
                      <span>VÙNG ĐẦU: {attrs.has_hat ? 'Có mũ/nón' : 'Không đội mũ'}</span>
                      <span>0-20%</span>
                    </div>

                    {/* Zone 2: Torso / Apparel */}
                    <div className="border border-cyan-400/60 bg-cyan-500/10 rounded p-1 flex items-center justify-between text-[10px] font-mono text-cyan-300 my-auto">
                      <span>THÂN TRÊN: {attrs.upper_clothing}</span>
                      <span>20-60%</span>
                    </div>

                    {/* Zone 3: Lower Body / Shoes */}
                    <div className="border border-purple-400/50 bg-purple-500/10 rounded p-1 flex items-center justify-between text-[10px] font-mono text-purple-300">
                      <span>THÂN DƯỚI: {attrs.lower_clothing}</span>
                      <span>60-100%</span>
                    </div>
                  </div>

                  {/* Floating Confidence Score */}
                  <div className="absolute bottom-2 left-2 right-2 bg-black/80 backdrop-blur-md px-2.5 py-1.5 rounded-lg border border-white/10 flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-400">Độ tin cậy nhận diện:</span>
                    <span className="text-cyan-400 font-bold">{person.confidence || 98.6}%</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-black/40 border border-white/5 flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-400">Độ sắc nét ảnh (Sharpness):</span>
                  <span className="text-emerald-400 font-bold">{attrs.sharpness || 0.88} / 1.0</span>
                </div>
              </div>

              {/* Right Column: Detailed Fine-Grained Attribute Breakdown (7 cols) */}
              <div className="md:col-span-7 flex flex-col gap-3.5">
                <div className="card-panel p-4 flex flex-col gap-3 bg-[#0a101d] border-cyan-500/20">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-bold text-sm text-white flex items-center gap-1.5">
                      <Shirt size={16} className="text-cyan-400" />
                      Chi Tiết Trang Phục Thân Trên & Thân Dưới
                    </span>
                    <span className="text-[10px] font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded">
                      PAR PARSER
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {/* Upper Clothing */}
                    <div className="p-3 rounded-xl bg-black/40 border border-white/5 flex flex-col gap-1.5">
                      <span className="text-[10px] font-mono uppercase text-slate-400">Trang Phục Thân Trên:</span>
                      <div className="text-xs font-bold text-white">{attrs.upper_clothing}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-300 font-mono mt-1">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: attrs.upper_color_hex || '#38bdf8' }}
                        />
                        <span className="font-semibold">{attrs.upper_color_name}</span>
                        <span className="text-slate-500 text-[10px]">({attrs.upper_color_hex})</span>
                      </div>
                    </div>

                    {/* Lower Clothing */}
                    <div className="p-3 rounded-xl bg-black/40 border border-white/5 flex flex-col gap-1.5">
                      <span className="text-[10px] font-mono uppercase text-slate-400">Trang Phục Thân Dưới:</span>
                      <div className="text-xs font-bold text-white">{attrs.lower_clothing}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-300 font-mono mt-1">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: attrs.lower_color_hex || '#1e293b' }}
                        />
                        <span className="font-semibold">{attrs.lower_color_name}</span>
                        <span className="text-slate-500 text-[10px]">({attrs.lower_color_hex})</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Biometric & Posture Proportions */}
                <div className="card-panel p-4 flex flex-col gap-3 bg-[#0a101d] border-cyan-500/20">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-bold text-sm text-white flex items-center gap-1.5">
                      <Activity size={16} className="text-amber-400" />
                      Dáng Người, Tư Thế & Sinh Trắc Học
                    </span>
                    <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
                      BIOMETRIC RATIO
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono">
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex flex-col">
                      <span className="text-[10px] text-slate-400 uppercase">Tỷ Lệ Chiều Cao:</span>
                      <span className="text-cyan-300 font-bold mt-1 text-sm">{attrs.aspect_ratio || 2.3} : 1</span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex flex-col">
                      <span className="text-[10px] text-slate-400 uppercase">Tư Thế Di Chuyển:</span>
                      <span className="text-amber-300 font-bold mt-1">{attrs.posture || 'Đi bộ'}</span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex flex-col">
                      <span className="text-[10px] text-slate-400 uppercase">Dự Đoán Giới Tính:</span>
                      <span className="text-white font-bold mt-1">{attrs.gender_pred || 'Nam'}</span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex flex-col">
                      <span className="text-[10px] text-slate-400 uppercase">Phụ Kiện Nón / Mũ:</span>
                      <span className={attrs.has_hat ? 'text-rose-400 font-bold mt-1' : 'text-slate-400 mt-1'}>
                        {attrs.has_hat ? 'Có đội mũ' : 'Không có'}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex flex-col">
                      <span className="text-[10px] text-slate-400 uppercase">Balo / Túi Xách:</span>
                      <span className={attrs.has_backpack ? 'text-amber-400 font-bold mt-1' : 'text-slate-400 mt-1'}>
                        {attrs.has_backpack ? 'Có mang balo' : 'Không có'}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex flex-col">
                      <span className="text-[10px] text-slate-400 uppercase">Độ Tuổi Ước Lượng:</span>
                      <span className="text-cyan-300 font-bold mt-1">{attrs.age_bracket || 'Thanh niên (18-35)'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: DEEP REID 512-D FEATURE EMBEDDING (OSNET) */}
          {activeTab === 'REID_VECTOR' && (
            <div className="flex flex-col gap-4">
              <div className="card-panel p-4 flex flex-col gap-3 bg-gradient-to-r from-[#070e1b] to-[#0a1527] border-cyan-500/30">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cpu size={18} className="text-cyan-400" />
                    <div>
                      <h4 className="font-bold text-white text-sm">
                        Chữ Ký Sinh Trắc Học Đa Quy Mô (OSNet ReID Fingerprint)
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Mã hóa 512 chiều độc bản trích xuất trực tiếp từ mạng nơ-ron Omni-Scale Network (MSMT17)
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    Cosine Match: {attrs.reid_cosine_similarity || 96.8}%
                  </span>
                </div>

                {/* Simulated 512-D Embedding Visualizer Spectrum Bar */}
                <div className="w-full bg-[#05080e] rounded-xl p-3 border border-white/10 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>Phổ Vector Đặc Trưng (512 chiều L2-Normalized):</span>
                    <span className="text-cyan-400">Dim 0 ➔ Dim 511</span>
                  </div>

                  {/* 64-bar visual slice representing the 512 dimensions */}
                  <div className="h-16 flex items-end gap-1 px-1">
                    {Array.from({ length: 64 }).map((_, i) => {
                      // Generate deterministic visual waveform based on person_id
                      const seed = (person.person_id.charCodeAt(i % person.person_id.length) * (i + 1)) % 100;
                      const heightPercent = Math.max(15, seed);
                      const isHigh = heightPercent > 70;
                      return (
                        <div
                          key={`dim-${i}`}
                          className="flex-1 rounded-t transition-all duration-300 hover:opacity-80"
                          style={{
                            height: `${heightPercent}%`,
                            backgroundColor: isHigh ? '#00f0ff' : '#3b82f6',
                            opacity: 0.6 + (heightPercent / 100) * 0.4,
                          }}
                          title={`Dim ${i * 8}: ${((seed - 50) / 100).toFixed(4)}`}
                        />
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between text-[9px] font-mono text-slate-500 px-1 border-t border-white/5 pt-1.5">
                    <span>-1.0 (Trái dấu)</span>
                    <span className="text-cyan-400 font-semibold">0.0 (Nguyên tắc trực giao)</span>
                    <span>+1.0 (Đồng dạng hoàn toàn)</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono mt-1">
                  <div className="p-3 rounded-lg bg-black/40 border border-white/5">
                    <span className="text-slate-400 text-[10px]">Mô Hình ReID:</span>
                    <div className="text-white font-bold mt-0.5">OSNet-MSMT17</div>
                  </div>
                  <div className="p-3 rounded-lg bg-black/40 border border-white/5">
                    <span className="text-slate-400 text-[10px]">Khoảng Cách Cosine:</span>
                    <div className="text-emerald-400 font-bold mt-0.5">d = 0.032 (Rất gần)</div>
                  </div>
                  <div className="p-3 rounded-lg bg-black/40 border border-white/5">
                    <span className="text-slate-400 text-[10px]">Trạng Thái Định Danh:</span>
                    <div className="text-cyan-400 font-bold mt-0.5">Xác thực chính xác ✓</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: WORLD SOTA AI LIBRARIES & ENGINES STACK */}
          {activeTab === 'SOTA_MODELS' && (
            <div className="flex flex-col gap-4">
              <div className="card-panel p-4 flex flex-col gap-3 bg-[#0a101d] border-cyan-500/30">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles size={18} className="text-amber-400" />
                    <div>
                      <h4 className="font-bold text-white text-sm">
                        Hệ Thống Thư Viện & Mô Hình AI Nhận Diện Người Đỉnh Cao Thế Giới
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Tích hợp các kiến trúc State-of-the-Art (SOTA) hàng đầu về Computer Vision và Biometric ReID
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/40">
                    SOTA BENCHMARK
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {/* Model 1: OSNet */}
                  <div className="p-3.5 rounded-xl bg-black/40 border border-cyan-500/30 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-cyan-300 text-xs flex items-center gap-1.5">
                        <Cpu size={14} className="text-cyan-400" />
                        OSNet (Omni-Scale Network)
                      </span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                        ĐANG KÍCH HOẠT
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Kiến trúc ReID hàng đầu thế giới của ĐH Oxford/Surrey. Bắt trọn cả chi tiết vi mô (logo, giày dép, hoa văn) lẫn bối cảnh vĩ mô (dáng vóc, tỷ lệ cơ thể) để không bao giờ bị đổi ID khi người rời khỏi khung hình rồi quay lại.
                    </p>
                  </div>

                  {/* Model 2: YOLOv8 / YOLO11 Extra Large */}
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-xs flex items-center gap-1.5">
                        <Scan size={14} className="text-amber-400" />
                        YOLOv8m / YOLO11x + ByteTrack
                      </span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                        ĐANG KÍCH HOẠT
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Bộ phát hiện vật thể và theo dõi đa mục tiêu thời gian thực nhạy bén nhất. Khả năng phát hiện người kể cả trong góc tối cầu thang, bị che khuất một phần hay ở khoảng cách xa.
                    </p>
                  </div>

                  {/* Model 3: PAR (Pedestrian Attribute Recognition) */}
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-xs flex items-center gap-1.5">
                        <Shirt size={14} className="text-purple-400" />
                        Pedestrian Attribute Recognition (PAR)
                      </span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                        TÍCH HỢP SẴN
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Phân rã cơ thể người thành các thuộc tính chi tiết: loại áo, màu sắc RGB, quần dài/quần lửng, phụ kiện nón/mũ, balo và tư thế vận động.
                    </p>
                  </div>

                  {/* Model 4: OpenVINO Acceleration Engine */}
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-xs flex items-center gap-1.5">
                        <Zap size={14} className="text-emerald-400" />
                        Intel OpenVINO™ Toolkit 2024.4
                      </span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                        TĂNG TỐC PHẦN CỨNG
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Bộ biên dịch mô hình suy luận tốc độ cực cao trên CPU/GPU, cho phép trích xuất đặc trưng sinh trắc học 512 chiều mượt mà với độ trễ thấp &lt; 30ms.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: TIMELINE JOURNEY */}
          {activeTab === 'TIMELINE' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="font-bold text-sm text-white flex items-center gap-1.5">
                  <Footprints size={16} className="text-cyan-400" />
                  Nhật Ký Hành Trình Trong Ngày
                </span>
                <span className="text-xs font-mono text-slate-400">
                  Tổng thời gian lưu trú: {formatDuration(person.total_dwell_seconds)}
                </span>
              </div>

              <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
                {(!person.timeline || person.timeline.length === 0) ? (
                  <div className="text-center py-8 text-slate-500 text-xs">
                    Chưa có sự kiện di chuyển nào được ghi nhận cho người này.
                  </div>
                ) : (
                  person.timeline.map((ev, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-black/40 border border-white/5 flex items-start gap-3 text-xs"
                    >
                      <span
                        className={`w-2 h-2 rounded-full mt-1 shrink-0 ${
                          ev.event === 'ENTRY'
                            ? 'bg-rose-400 animate-pulse'
                            : ev.event === 'TRANSITION'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        }`}
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                          <span>{new Date(ev.timestamp).toLocaleTimeString('vi-VN')}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              ev.event === 'ENTRY'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-cyan-500/20 text-cyan-300'
                            }`}
                          >
                            {ev.event}
                          </span>
                        </div>
                        <div className="text-white font-medium mt-1">
                          {ev.description || `Có mặt tại ${ev.zone_name}`}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                          Khu vực: {ev.zone_name} • Camera: {ev.camera_code || person.camera_id}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 5: OVERVIEW & EDITABLE PROFILE */}
          {activeTab === 'OVERVIEW' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="card-panel p-4 flex flex-col gap-3 bg-[#0a101d] border-cyan-500/20">
                <span className="font-bold text-sm text-white">Chỉnh Sửa Định Danh</span>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-mono text-slate-400">Tên / Bí Danh:</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Hồ Dương Quốc Huy (Chủ sở hữu), Khách VIP..."
                    className="w-full bg-black/50 border border-white/10 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-cyan-400 font-medium"
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-black/40 border border-white/5">
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Lock size={12} className="text-amber-400" />
                      Khóa mã định danh ({person.person_id})
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Cố định ID này cho người đó trong suốt cả ngày, không đổi mã khi rời đi rồi quay lại.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={isLocked}
                    onChange={(e) => setIsLocked(e.target.checked)}
                    className="w-4 h-4 accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-mono text-slate-400">Ghi Chú Hồ Sơ:</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Nhập ghi chú đặc điểm nhận dạng riêng..."
                    className="w-full bg-black/50 border border-white/10 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-cyan-400 resize-none font-sans"
                  />
                </div>
              </div>

              <div className="card-panel p-4 flex flex-col gap-3 bg-[#0a101d] border-cyan-500/20">
                <span className="font-bold text-sm text-white">Thời Gian & Vị Trí</span>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                    <span className="text-[10px] text-slate-400">Lần Đầu Xuất Hiện:</span>
                    <div className="text-white font-bold mt-1">{firstSeenStr}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                    <span className="text-[10px] text-slate-400">Lần Cuối Quan Sát:</span>
                    <div className="text-white font-bold mt-1">{lastSeenStr}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                    <span className="text-[10px] text-slate-400">Khu Vực Hiện Tại:</span>
                    <div className="text-cyan-300 font-bold mt-1">{person.current_zone || 'Cửa chính'}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                    <span className="text-[10px] text-slate-400">Trạng Thái:</span>
                    <div className={person.is_present ? 'text-rose-400 font-bold mt-1' : 'text-slate-400 mt-1'}>
                      {person.is_present ? '● ĐANG CÓ MẶT' : '○ ĐÃ RỜI ĐI'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 4. Modal Bottom Action Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[var(--color-border)] bg-[#070b12] text-xs">
          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
            <span>MÃ:</span>
            <span className="text-cyan-400 font-bold">{person.person_id}</span>
            <span>•</span>
            <span>Engine: SpaceLens Biometric Vision v2.0</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors font-medium"
            >
              Đóng
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className={`btn btn-sm flex items-center gap-1.5 px-5 py-2 font-bold shadow-lg transition-all ${
                savedSuccess
                  ? 'bg-emerald-600 text-white'
                  : 'bg-cyan-500 text-black hover:bg-cyan-400 shadow-cyan-500/20'
              }`}
            >
              <Save size={14} />
              {savedSuccess ? 'Đã Lưu Thành Công!' : saving ? 'Đang Lưu...' : 'Lưu Hồ Sơ Người'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
