import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { PersonProfile } from '@/types/person.types';
import { fetchPersons, upsertPerson, updatePerson } from '@/services/personService';
import PersonDetailModal from '@/components/person/PersonDetailModal';
import { downloadCsvFile } from '@/utils/csv';
import { PREVIEW_PERSONS } from '@/data/previewData';

interface MembersStudioProps {
  onNotify?: (message: string) => void;
  eyebrowText?: string;
}

export interface MemberRow {
  id: string;
  badge: string;
  name: string;
  code: string;
  group: 'Tiêu chuẩn' | 'Cao cấp';
  isPresent: boolean;
  timeStr: string;
  profile: PersonProfile;
}

export default function MembersStudio({
  onNotify,
}: MembersStudioProps): React.JSX.Element {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [memberFilter, setMemberFilter] = useState<'ALL' | 'ACTIVE' | 'OVER' | 'GUEST'>('ALL');
  const [backendPersons, setBackendPersons] = useState<PersonProfile[]>([]);
  const [previewPersons, setPreviewPersons] = useState(PREVIEW_PERSONS);
  const [showPreviewWhenOffline, setShowPreviewWhenOffline] = useState<boolean>(true);

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedPerson, setSelectedPerson] = useState<PersonProfile | null>(null);
  const [isPersonModalOpen, setIsPersonModalOpen] = useState<boolean>(false);

  // Add Member Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [newMemberName, setNewMemberName] = useState<string>('');
  const [newMemberLocked, setNewMemberLocked] = useState<boolean>(true);
  const [savingMember, setSavingMember] = useState<boolean>(false);

  const loadPersons = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchPersons();
      setBackendPersons(Array.isArray(data) ? data : []);
    } catch {
      setBackendPersons([]);
      setLoadError('Backend cổng 3500 đang ngoại tuyến.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPersons();
  }, [loadPersons]);

  const isPreviewMode =
    Boolean(loadError) && backendPersons.length === 0 && showPreviewWhenOffline;

  const activePersons: Array<
    PersonProfile & { tierLabel?: string; visitsMonth?: number }
  > = isPreviewMode ? previewPersons : backendPersons;

  const filteredPersons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activePersons.filter((p) => {
      const dwellMin = Math.round((p.total_dwell_seconds || 0) / 60);
      const mQ =
        !q ||
        (p.name || '').toLowerCase().includes(q) ||
        p.person_id.toLowerCase().includes(q) ||
        (p.current_zone || '').toLowerCase().includes(q);
      const mF =
        memberFilter === 'ALL' ||
        (memberFilter === 'ACTIVE' && Boolean(p.is_present)) ||
        (memberFilter === 'OVER' && dwellMin >= 45) ||
        (memberFilter === 'GUEST' && !p.is_locked);
      return mQ && mF;
    });
  }, [activePersons, searchQuery, memberFilter]);

  const presentCount = activePersons.filter((p) => Boolean(p.is_present)).length;
  const lockedCount = activePersons.filter((p) => Boolean(p.is_locked)).length;
  const guestCount = Math.max(0, activePersons.length - lockedCount);

  const handleToggleLock = async (person: PersonProfile) => {
    const nextLocked = !person.is_locked;
    if (isPreviewMode) {
      setPreviewPersons((prev) =>
        prev.map((x) =>
          x.person_id === person.person_id
            ? {
                ...x,
                is_locked: nextLocked,
                tierLabel: nextLocked ? 'Hội viên Standard' : 'Chưa gán hồ sơ',
              }
            : x,
        ),
      );
      onNotify?.(
        `${nextLocked ? 'Đã khóa cố định' : 'Đã mở khóa'} mã nhận diện ${person.person_id} (Xem trước).`,
      );
      return;
    }

    try {
      const updated = await updatePerson(person.person_id, {
        name: person.name || person.person_id,
        is_locked: nextLocked,
        notes: person.notes,
      });
      setBackendPersons((prev) =>
        prev.map((p) => (p.person_id === updated.person_id ? updated : p)),
      );
      onNotify?.(
        `${nextLocked ? 'Đã khóa cố định' : 'Đã mở khóa'} mã nhận diện ${updated.person_id}.`,
      );
    } catch {
      onNotify?.('Không thể cập nhật trạng thái khóa Re-ID trên máy chủ.');
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newMemberName.trim();
    if (!trimmed) {
      onNotify?.('Vui lòng nhập tên hoặc bí danh hội viên.');
      return;
    }
    const codeId = `#${Math.floor(140 + Math.random() * 800)}`;

    if (isPreviewMode) {
      setPreviewPersons((prev) => [
        {
          person_id: codeId,
          name: trimmed,
          tierLabel: newMemberLocked ? 'Hội viên Gold' : 'Khách tập thử',
          visitsMonth: 1,
          camera_id: 'CAM-02',
          confidence: 95,
          first_seen_at: new Date().toISOString(),
          last_seen_at: new Date().toISOString(),
          current_zone: 'Cổng Check-in L1',
          is_present: true,
          is_locked: newMemberLocked,
          total_dwell_seconds: 60,
          timeline: [],
        },
        ...prev,
      ]);
      setNewMemberName('');
      setIsAddModalOpen(false);
      onNotify?.(`Đã thêm hồ sơ ${trimmed} (${codeId}) ở chế độ xem trước.`);
      return;
    }

    setSavingMember(true);
    try {
      const saved = await upsertPerson({
        person_id: `TV-${Date.now().toString().slice(-6)}`,
        name: trimmed,
        is_present: true,
        is_locked: newMemberLocked,
        current_zone: 'Cổng Check-in L1',
      });
      setBackendPersons((prev) => [saved, ...prev]);
      setNewMemberName('');
      setIsAddModalOpen(false);
      onNotify?.(`Đã lưu hồ sơ ${trimmed} (${saved.person_id}) lên máy chủ.`);
    } catch {
      onNotify?.('Không thể lưu hồ sơ lên máy chủ Backend.');
    } finally {
      setSavingMember(false);
    }
  };

  const handleExportCsv = () => {
    const header = 'Mã AI,Tên hội viên,Khu vực hiện tại,Camera,Lưu lại (phút),Khóa Re-ID\n';
    const body = activePersons
      .map((p) => {
        const mins = Math.round((p.total_dwell_seconds || 0) / 60);
        return `${p.person_id},"${(p.name || p.person_id).replace(/"/g, '""')}","${(
          p.current_zone || ''
        ).replace(/"/g, '""')}",${p.camera_id || ''},${mins},${
          p.is_locked ? 'Đã khóa' : 'Mặc định'
        }`;
      })
      .join('\n');
    downloadCsvFile('hoi-vien-hien-dien-spacelens.csv', `${header}${body}`);
    onNotify?.('Đã xuất danh sách phiên hiện diện hôm nay (CSV).');
  };

  return (
    <div className="su-page-stack">
      {loadError && (
        <div className="su-mode-strip" role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="su-pill amber">
              ● {isPreviewMode ? 'Chế độ xem trước hội viên' : 'Backend ngoại tuyến'}
            </span>
            <span>
              {loadError} Khi bật Backend cổng 3500, danh sách `/api/v1/persons` thật sẽ tự đồng bộ.
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="su-btn xs"
              onClick={() => setShowPreviewWhenOffline((v) => !v)}
            >
              {isPreviewMode ? 'Xem trạng thái trống API' : 'Bật danh sách mẫu'}
            </button>
            <button
              type="button"
              className="su-btn xs primary"
              disabled={loading}
              onClick={loadPersons}
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              Thử tải lại
            </button>
          </div>
        </div>
      )}

      <section className="su-grid-4">
        <article className="su-card" style={{ padding: '18px 20px' }}>
          <span className="su-stat-label">Đang có mặt tại sàn</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              {presentCount}
            </span>
            <span className="su-pill mint">Hiện diện</span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 20px' }}>
          <span className="su-stat-label">Đã khóa định danh Re-ID</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              {lockedCount}
            </span>
            <span className="su-pill teal num">
              {activePersons.length > 0
                ? `${Math.round((lockedCount / activePersons.length) * 100)}%`
                : '0%'}
            </span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 20px' }}>
          <span className="su-stat-label">Khách vãng lai / Tập thử</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num num" style={{ fontSize: 28 }}>
              {guestCount}
            </span>
            <span className="su-pill sky">Chờ gán thẻ</span>
          </div>
        </article>

        <article className="su-card" style={{ padding: '18px 20px' }}>
          <span className="su-stat-label">Sinh trắc khuôn mặt</span>
          <div className="su-stat-row" style={{ margin: '8px 0 0' }}>
            <span className="su-stat-num" style={{ fontSize: 26 }}>
              Tắt 100%
            </span>
            <span className="su-pill mint">Chỉ Re-ID trang phục</span>
          </div>
        </article>
      </section>

      <section className="su-filter-bar">
        <div className="su-filter-left">
          <div className="su-input-wrap">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.8-3.8" />
            </svg>
            <input
              className="su-input"
              aria-label="Tìm hội viên"
              placeholder="Tìm tên hội viên, mã #ID hoặc khu vực..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="su-tabs">
            <button
              type="button"
              className={`su-tab ${memberFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => setMemberFilter('ALL')}
            >
              Tất cả ({activePersons.length})
            </button>
            <button
              type="button"
              className={`su-tab ${memberFilter === 'ACTIVE' ? 'active' : ''}`}
              onClick={() => setMemberFilter('ACTIVE')}
            >
              Đang trong sàn
            </button>
            <button
              type="button"
              className={`su-tab ${memberFilter === 'OVER' ? 'active' : ''}`}
              onClick={() => setMemberFilter('OVER')}
            >
              Lưu lại lâu
            </button>
            <button
              type="button"
              className={`su-tab ${memberFilter === 'GUEST' ? 'active' : ''}`}
              onClick={() => setMemberFilter('GUEST')}
            >
              Chưa khóa thẻ
            </button>
          </div>
        </div>

        <div className="su-filter-right">
          <button type="button" className="su-btn sm" onClick={handleExportCsv}>
            → Xuất CSV
          </button>
          <button
            type="button"
            className="su-btn primary sm"
            onClick={() => setIsAddModalOpen(true)}
          >
            + Thêm hồ sơ
          </button>
        </div>
      </section>

      <section className="su-card" style={{ padding: '8px 16px' }}>
        {loading && !loadError && backendPersons.length === 0 ? (
          <div
            style={{
              padding: '38px 18px',
              textAlign: 'center',
              color: 'var(--sl-ink-muted)',
              fontSize: 14,
            }}
          >
            Đang đồng bộ danh sách hội viên từ máy chủ...
          </div>
        ) : filteredPersons.length === 0 ? (
          <div
            style={{
              padding: '38px 18px',
              textAlign: 'center',
              color: 'var(--sl-ink-muted)',
              fontSize: 14,
            }}
          >
            Không tìm thấy hồ sơ hội viên phù hợp với bộ lọc hiện tại.
          </div>
        ) : (
          <div className="su-table-wrap">
            <table className="su-table">
              <thead>
                <tr>
                  <th>Mã AI &amp; Hội viên</th>
                  <th>Hạng thẻ / Chế độ</th>
                  <th>Khu vực hiện tại</th>
                  <th>Thời gian lưu lại</th>
                  <th>Khóa Re-ID</th>
                  <th style={{ textAlign: 'right' }}>Hồ sơ &amp; Lộ trình</th>
                </tr>
              </thead>
              <tbody>
                {filteredPersons.map((p) => {
                  const dwellMin = Math.round((p.total_dwell_seconds || 0) / 60);
                  const tier =
                    p.tierLabel ||
                    (p.is_locked ? 'Khóa ID cố định' : 'Theo dõi mặc định');

                  return (
                    <tr key={p.person_id}>
                      <td>
                        <div
                          style={{ fontWeight: 600, cursor: 'pointer' }}
                          onClick={() => {
                            setSelectedPerson(p);
                            setIsPersonModalOpen(true);
                          }}
                        >
                          {p.name || p.person_id}{' '}
                          <span
                            className="mono"
                            style={{ color: 'var(--sl-teal)', fontSize: 13 }}
                          >
                            {p.person_id}
                          </span>
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--sl-ink-muted)' }}>
                          {p.visitsMonth
                            ? `${p.visitsMonth} buổi tập trong tháng`
                            : p.is_present
                            ? 'Đang có mặt tại cơ sở'
                            : 'Đã rời cơ sở'}
                        </div>
                      </td>
                      <td>
                        <span className={`su-pill ${p.is_locked ? 'teal' : 'neutral'}`}>
                          {tier}
                        </span>
                      </td>
                      <td>
                        {p.current_zone || 'Chưa xác định'}{' '}
                        {p.camera_id && (
                          <span
                            className="mono"
                            style={{ fontSize: 13, color: 'var(--sl-ink-muted)' }}
                          >
                            ({p.camera_id})
                          </span>
                        )}
                      </td>
                      <td className="num">
                        <strong>{dwellMin} phút</strong>
                      </td>
                      <td>
                        <input
                          type="checkbox"
                          className="su-switch"
                          aria-label={`Khóa Re-ID ${p.person_id}`}
                          checked={Boolean(p.is_locked)}
                          onChange={() => handleToggleLock(p)}
                        />
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="su-btn xs primary"
                          onClick={() => {
                            setSelectedPerson(p);
                            setIsPersonModalOpen(true);
                          }}
                        >
                          Chi tiết lộ trình
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {isAddModalOpen && (
        <div
          className="su-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddModalOpen(false);
          }}
        >
          <form
            className="su-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-member-modal-title"
            onSubmit={handleAddMember}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <h2 id="add-member-modal-title" style={{ margin: 0, fontSize: 18.5 }}>
                Tạo hồ sơ theo dõi mới
              </h2>
              <button
                type="button"
                className="su-more-btn"
                onClick={() => setIsAddModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="su-field">
              <label htmlFor="m-member-name">Tên hoặc bí danh hiển thị</label>
              <input
                id="m-member-name"
                className="su-input"
                maxLength={80}
                placeholder="VD: Nguyễn Minh Khôi"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                required
              />
            </div>

            <label className="su-switch-label">
              <input
                type="checkbox"
                className="su-switch"
                checked={newMemberLocked}
                onChange={(e) => setNewMemberLocked(e.target.checked)}
              />
              <span>Khóa cố định mã định danh Re-ID cho hội viên này</span>
            </label>

            <div className="su-modal-foot">
              <button
                type="button"
                className="su-btn"
                onClick={() => setIsAddModalOpen(false)}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="su-btn primary"
                disabled={savingMember}
              >
                {savingMember ? 'Đang lưu...' : 'Lưu hồ sơ'}
              </button>
            </div>
          </form>
        </div>
      )}

      <PersonDetailModal
        isOpen={isPersonModalOpen}
        person={selectedPerson}
        onClose={() => setIsPersonModalOpen(false)}
        onNotify={onNotify}
        onPersonUpdated={(updated) => {
          setSelectedPerson(updated);
          setBackendPersons((prev) =>
            prev.map((p) => (p.person_id === updated.person_id ? updated : p)),
          );
        }}
      />
    </div>
  );
}
