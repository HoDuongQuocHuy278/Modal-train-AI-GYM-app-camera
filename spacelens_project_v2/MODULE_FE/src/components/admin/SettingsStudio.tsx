import React, { useState, useEffect } from 'react';
import { FacilitySettings, DEFAULT_FACILITY_SETTINGS } from '@/types/ui.types';

interface SettingsStudioProps {
  settings: FacilitySettings;
  onSaveSettings: (next: FacilitySettings) => void;
  onNotify?: (message: string) => void;
  eyebrowText?: string;
}

type SettingsTab = 'ai' | 'alerts' | 'facility' | 'storage';

export default function SettingsStudio({
  settings,
  onSaveSettings,
  onNotify,
}: SettingsStudioProps): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<SettingsTab>('ai');
  const [formState, setFormState] = useState<FacilitySettings>(settings);

  // Local AI & Stream tuning parameters
  const [aiModel, setAiModel] = useState<string>('YOLOv8m');
  const [aiConfidence, setAiConfidence] = useState<number>(55);
  const [rtspTimeoutMs, setRtspTimeoutMs] = useState<number>(5000);
  const [defaultDeletePolicy, setDefaultDeletePolicy] = useState<string>('deactivate');
  const [alertThresholdPct, setAlertThresholdPct] = useState<number>(80);

  useEffect(() => {
    setFormState(settings);
  }, [settings]);

  const handleSaveAll = () => {
    if (!formState.facilityName.trim() || !formState.branchCode.trim()) {
      onNotify?.('Vui lòng nhập đầy đủ Tên cơ sở và Mã chi nhánh.');
      setActiveTab('facility');
      return;
    }

    onSaveSettings({
      ...formState,
      facilityName: formState.facilityName.trim(),
      branchCode: formState.branchCode.trim().toUpperCase(),
    });
    onNotify?.('Đã lưu cấu hình hệ thống SpaceLens.');
  };

  const handleReset = () => {
    setFormState(DEFAULT_FACILITY_SETTINGS);
    onSaveSettings(DEFAULT_FACILITY_SETTINGS);
    setAiModel('YOLOv8m');
    setAiConfidence(55);
    setRtspTimeoutMs(5000);
    setDefaultDeletePolicy('deactivate');
    setAlertThresholdPct(80);
    onNotify?.('Đã đặt lại toàn bộ cấu hình mặc định.');
  };

  const handleExportJsonBackup = () => {
    const payload = JSON.stringify(
      {
        facility: formState,
        ai: { aiModel, aiConfidence, rtspTimeoutMs, defaultDeletePolicy },
        alerts: { alertThresholdPct },
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spacelens-settings-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('Đã tải xuống bản sao lưu cấu hình JSON.');
  };

  return (
    <div className="su-page-stack">
      <section className="su-filter-bar">
        <div className="su-tabs">
          <button
            type="button"
            className={`su-tab ${activeTab === 'ai' ? 'active' : ''}`}
            onClick={() => setActiveTab('ai')}
          >
            AI &amp; Luồng Video
          </button>
          <button
            type="button"
            className={`su-tab ${activeTab === 'alerts' ? 'active' : ''}`}
            onClick={() => setActiveTab('alerts')}
          >
            Cảnh báo &amp; Ngưỡng
          </button>
          <button
            type="button"
            className={`su-tab ${activeTab === 'facility' ? 'active' : ''}`}
            onClick={() => setActiveTab('facility')}
          >
            Cơ sở &amp; Giao diện
          </button>
          <button
            type="button"
            className={`su-tab ${activeTab === 'storage' ? 'active' : ''}`}
            onClick={() => setActiveTab('storage')}
          >
            Lưu trữ &amp; Bảo mật
          </button>
        </div>

        <div className="su-filter-right">
          <button type="button" className="su-btn sm" onClick={handleReset}>
            Đặt lại
          </button>
          <button
            type="button"
            className="su-btn primary sm"
            onClick={handleSaveAll}
          >
            Lưu mọi thay đổi
          </button>
        </div>
      </section>

      {activeTab === 'ai' && (
        <section className="su-grid-2">
          <article
            className="su-card"
            style={{ display: 'flex', flexDirection: 'column', gap: 15 }}
          >
            <div className="su-card-head" style={{ marginBottom: 0 }}>
              <h2 className="su-card-title">Cấu hình mô hình nhận diện YOLOv8</h2>
              <span className="su-pill teal">{aiModel}</span>
            </div>

            <div className="su-field">
              <label htmlFor="st-model">Phiên bản trọng số AI Tracking</label>
              <select
                id="st-model"
                className="su-select"
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
              >
                <option value="YOLOv8s">
                  YOLOv8s (Ưu tiên tốc độ cao · CPU/Edge)
                </option>
                <option value="YOLOv8m">
                  YOLOv8m (Cân bằng tốc độ &amp; độ chính xác · Khuyên dùng)
                </option>
                <option value="YOLOv8l">
                  YOLOv8l (Độ chính xác tối đa · GPU Dedicated)
                </option>
              </select>
            </div>

            <div className="su-field">
              <label>
                Ngưỡng độ tin cậy nhận diện (Confidence):{' '}
                <strong className="num">{aiConfidence}%</strong>
              </label>
              <input
                type="range"
                min={25}
                max={90}
                value={aiConfidence}
                className="su-range"
                onChange={(e) => setAiConfidence(Number(e.target.value))}
              />
            </div>
          </article>

          <article
            className="su-card"
            style={{ display: 'flex', flexDirection: 'column', gap: 15 }}
          >
            <div className="su-card-head" style={{ marginBottom: 0 }}>
              <h2 className="su-card-title">Kết nối RTSP &amp; Chính sách dữ liệu</h2>
              <span className="su-pill sky num">AI cổng 8500 · BE cổng 3500</span>
            </div>

            <div className="su-field">
              <label htmlFor="st-timeout">
                Thời gian chờ tối đa khi mở nguồn RTSP (ms)
              </label>
              <input
                id="st-timeout"
                type="number"
                className="su-input num"
                value={rtspTimeoutMs}
                onChange={(e) => setRtspTimeoutMs(Number(e.target.value))}
              />
            </div>

            <div className="su-field">
              <label htmlFor="st-del-pol">Chính sách xử lý vùng khi xóa Camera</label>
              <select
                id="st-del-pol"
                className="su-select"
                value={defaultDeletePolicy}
                onChange={(e) => setDefaultDeletePolicy(e.target.value)}
              >
                <option value="block">
                  Chặn xóa nếu còn vùng quan sát đang gắn
                </option>
                <option value="deactivate">
                  Tắt kích hoạt vùng liên kết (An toàn · Khuyên dùng)
                </option>
                <option value="delete">
                  Xóa kèm toàn bộ vùng quan sát của camera
                </option>
              </select>
            </div>
          </article>
        </section>
      )}

      {activeTab === 'alerts' && (
        <section
          className="su-card"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            maxWidth: 760,
          }}
        >
          <div className="su-card-head" style={{ marginBottom: 0 }}>
            <h2 className="su-card-title">Quy tắc cảnh báo tự động &amp; Kênh nhận tin</h2>
            <button
              type="button"
              className="su-btn xs"
              onClick={() =>
                onNotify?.('Đã gửi thông báo kiểm tra thử tới trung tâm thông báo.')
              }
            >
              Gửi thử cảnh báo
            </button>
          </div>

          <div className="su-field">
            <label>
              Ngưỡng cảnh báo đông người mặc định:{' '}
              <strong className="num">{alertThresholdPct}% sức chứa</strong>
            </label>
            <input
              type="range"
              min={50}
              max={95}
              step={5}
              value={alertThresholdPct}
              className="su-range"
              onChange={(e) => setAlertThresholdPct(Number(e.target.value))}
            />
          </div>

          <label className="su-switch-label">
            <input
              type="checkbox"
              className="su-switch"
              checked={formState.capacityAlerts}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  capacityAlerts: e.target.checked,
                }))
              }
            />
            <span>Hiển thị cảnh báo khi khu vực vượt ngưỡng sức chứa thiết lập</span>
          </label>

          <label className="su-switch-label">
            <input
              type="checkbox"
              className="su-switch"
              checked={formState.connectionAlerts}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  connectionAlerts: e.target.checked,
                }))
              }
            />
            <span>Báo ngay khi camera mất kết nối RTSP quá 3 giây</span>
          </label>
        </section>
      )}

      {activeTab === 'facility' && (
        <section
          className="su-card"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            maxWidth: 760,
          }}
        >
          <h2 className="su-card-title">Thông tin cơ sở &amp; Giao diện hiển thị</h2>

          <div className="su-form-grid-2">
            <div className="su-field">
              <label htmlFor="fac-name">Tên cơ sở vận hành</label>
              <input
                id="fac-name"
                className="su-input"
                value={formState.facilityName}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    facilityName: e.target.value,
                  }))
                }
              />
            </div>

            <div className="su-field">
              <label htmlFor="fac-code">Mã định danh chi nhánh</label>
              <input
                id="fac-code"
                className="su-input mono"
                value={formState.branchCode}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    branchCode: e.target.value,
                  }))
                }
              />
            </div>

            <div className="su-field">
              <label htmlFor="fac-tz">Múi giờ</label>
              <select
                id="fac-tz"
                className="su-select"
                value={formState.timezone}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    timezone: e.target.value,
                  }))
                }
              >
                <option value="Việt Nam · UTC+07:00">Việt Nam · UTC+07:00</option>
                <option value="Singapore · UTC+08:00">Singapore · UTC+08:00</option>
                <option value="Tokyo · UTC+09:00">Tokyo · UTC+09:00</option>
              </select>
            </div>

            <div className="su-field">
              <label htmlFor="fac-lang">Ngôn ngữ</label>
              <select
                id="fac-lang"
                className="su-select"
                value={formState.language}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    language: e.target.value,
                  }))
                }
              >
                <option value="Tiếng Việt">Tiếng Việt</option>
                <option value="English">English</option>
              </select>
            </div>
          </div>

          <label className="su-switch-label">
            <input
              type="checkbox"
              className="su-switch"
              checked={formState.darkMode}
              onChange={(e) => {
                const next = { ...formState, darkMode: e.target.checked };
                setFormState(next);
                onSaveSettings(next);
              }}
            />
            <span>Chế độ nền tối (Dark Mode)</span>
          </label>
        </section>
      )}

      {activeTab === 'storage' && (
        <section
          className="su-card"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            maxWidth: 760,
          }}
        >
          <h2 className="su-card-title">
            Lưu trữ dữ liệu &amp; Bảo mật thông tin luồng
          </h2>

          <div className="su-form-grid-2">
            <div className="su-field">
              <label htmlFor="ret-ana">Thời hạn lưu dữ liệu phân tích</label>
              <select
                id="ret-ana"
                className="su-select"
                value={formState.analyticsRetention}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    analyticsRetention: e.target.value,
                  }))
                }
              >
                <option value="30 ngày">30 ngày tiêu chuẩn</option>
                <option value="90 ngày">90 ngày kiểm toán</option>
                <option value="180 ngày">180 ngày lưu trữ</option>
              </select>
            </div>

            <div className="su-field">
              <label htmlFor="ret-log">Thời hạn lưu nhật ký kết nối</label>
              <select
                id="ret-log"
                className="su-select"
                value={formState.logsRetention}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    logsRetention: e.target.value,
                  }))
                }
              >
                <option value="7 ngày">7 ngày gần nhất</option>
                <option value="30 ngày">30 ngày tiêu chuẩn</option>
                <option value="90 ngày">90 ngày kiểm toán</option>
              </select>
            </div>
          </div>

          <label className="su-switch-label">
            <input
              type="checkbox"
              className="su-switch"
              checked={formState.anonymizeAnalytics}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  anonymizeAnalytics: e.target.checked,
                }))
              }
            />
            <span>Ẩn danh 100% dữ liệu phân tích lưu lượng &amp; hành trình</span>
          </label>

          <label className="su-switch-label">
            <input type="checkbox" className="su-switch" checked disabled />
            <span>
              Luôn che mật khẩu RTSP trên toàn bộ giao diện &amp; gói tin phản hồi API
            </span>
          </label>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 4 }}>
            <button
              type="button"
              className="su-btn sm"
              onClick={handleExportJsonBackup}
            >
              Sao lưu cấu hình JSON
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
