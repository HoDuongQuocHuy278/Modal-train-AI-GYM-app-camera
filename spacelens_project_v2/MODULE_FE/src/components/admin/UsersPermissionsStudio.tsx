import React, { useState, useMemo } from 'react';
import {
  INITIAL_RBAC_MATRIX,
  INITIAL_TEAM_USERS,
  RbacPermissionRow,
  TeamUserItem,
} from '@/data/previewData';

interface UsersPermissionsStudioProps {
  onNotify?: (message: string) => void;
  eyebrowText?: string;
}

const ROLE_OPTIONS: TeamUserItem['role'][] = [
  'Quản trị hệ thống',
  'Quản lý vận hành ca',
  'Kỹ thuật viên AI',
  'Lễ tân & HLV',
];

export default function UsersPermissionsStudio({
  onNotify,
}: UsersPermissionsStudioProps): React.JSX.Element {
  const [subTab, setSubTab] = useState<'members' | 'rbac'>('members');
  const [userSearch, setUserSearch] = useState<string>('');
  const [teamUsers, setTeamUsers] = useState<TeamUserItem[]>(INITIAL_TEAM_USERS);
  const [rbacMatrix, setRbacMatrix] =
    useState<RbacPermissionRow[]>(INITIAL_RBAC_MATRIX);

  // Invite Modal
  const [inviteOpen, setInviteOpen] = useState<boolean>(false);
  const [invName, setInvName] = useState<string>('');
  const [invEmail, setInvEmail] = useState<string>('');
  const [invRole, setInvRole] = useState<TeamUserItem['role']>('Quản lý vận hành ca');
  const [invError, setInvError] = useState<string>('');

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return teamUsers;
    return teamUsers.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q),
    );
  }, [teamUsers, userSearch]);

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emailTrim = invEmail.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailTrim)) {
      setInvError('Vui lòng nhập địa chỉ email công việc hợp lệ.');
      return;
    }

    const nameTrim = invName.trim() || emailTrim.split('@')[0];
    setTeamUsers((prev) => [
      {
        id: `U-0${prev.length + 1}`,
        name: nameTrim,
        email: emailTrim,
        role: invRole,
        branch: 'CN-04 · Trung tâm',
        active: true,
        lastSeen: 'Vừa mời',
      },
      ...prev,
    ]);
    setInvName('');
    setInvEmail('');
    setInvError('');
    setInviteOpen(false);
    onNotify?.(`Đã thêm ${nameTrim} (${invRole}) vào danh sách phân quyền.`);
  };

  return (
    <div className="su-page-stack">
      <section className="su-grid-3">
        {[
          {
            role: 'Quản trị hệ thống',
            count: '2 tài khoản',
            desc: 'Toàn quyền cấu hình nguồn RTSP, chính sách xóa camera và ma trận phân quyền.',
            pill: 'teal',
          },
          {
            role: 'Quản lý vận hành ca',
            count: '4 tài khoản',
            desc: 'Giám sát tường camera, bật/tắt AI, điều chỉnh vùng quan sát và xuất báo cáo.',
            pill: 'sky',
          },
          {
            role: 'Kỹ thuật AI & Lễ tân',
            count: '8 tài khoản',
            desc: 'Kỹ thuật viên kiểm tra sức khỏe luồng; lễ tân theo dõi mật độ & hội viên tại sàn.',
            pill: 'mint',
          },
        ].map((r) => (
          <article key={r.role} className="su-card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
              }}
            >
              <strong style={{ fontSize: 15.5 }}>{r.role}</strong>
              <span className={`su-pill ${r.pill} num`}>{r.count}</span>
            </div>
            <div style={{ fontSize: 14, color: 'var(--sl-ink-body)' }}>{r.desc}</div>
          </article>
        ))}
      </section>

      <section className="su-filter-bar">
        <div className="su-filter-left">
          <div className="su-tabs">
            <button
              type="button"
              className={`su-tab ${subTab === 'members' ? 'active' : ''}`}
              onClick={() => setSubTab('members')}
            >
              Danh sách nhân sự ({teamUsers.length})
            </button>
            <button
              type="button"
              className={`su-tab ${subTab === 'rbac' ? 'active' : ''}`}
              onClick={() => setSubTab('rbac')}
            >
              Ma trận quyền hạn RBAC
            </button>
          </div>

          {subTab === 'members' && (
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
                placeholder="Tìm tên hoặc email nhân sự..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>
          )}
        </div>

        <div className="su-filter-right">
          {subTab === 'rbac' ? (
            <button
              type="button"
              className="su-btn primary sm"
              onClick={() =>
                onNotify?.('Đã lưu cấu hình ma trận phân quyền RBAC thành công.')
              }
            >
              Lưu ma trận quyền
            </button>
          ) : (
            <button
              type="button"
              className="su-btn primary sm"
              onClick={() => {
                setInvError('');
                setInviteOpen(true);
              }}
            >
              + Mời thành viên
            </button>
          )}
        </div>
      </section>

      {subTab === 'members' ? (
        <section className="su-card" style={{ padding: '8px 16px' }}>
          <div className="su-table-wrap">
            <table className="su-table">
              <thead>
                <tr>
                  <th>Nhân sự</th>
                  <th>Phạm vi cơ sở</th>
                  <th>Vai trò</th>
                  <th>Hoạt động gần nhất</th>
                  <th>Kích hoạt</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{u.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--sl-ink-muted)' }}>
                        {u.email}
                      </div>
                    </td>
                    <td>{u.branch}</td>
                    <td>
                      <select
                        className="su-select"
                        style={{ height: 33, fontSize: 13.5 }}
                        aria-label={`Vai trò ${u.name}`}
                        value={u.role}
                        onChange={(e) => {
                          const nextRole = e.target.value as TeamUserItem['role'];
                          setTeamUsers((prev) =>
                            prev.map((item) =>
                              item.id === u.id ? { ...item, role: nextRole } : item,
                            ),
                          );
                          onNotify?.(`Đã đổi vai trò cho ${u.name}`);
                        }}
                      >
                        {ROLE_OPTIONS.map((rl) => (
                          <option key={rl} value={rl}>
                            {rl}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ color: 'var(--sl-ink-body)', fontSize: 13.5 }}>
                      {u.lastSeen}
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        className="su-switch"
                        aria-label={`Trạng thái ${u.name}`}
                        checked={u.active}
                        onChange={(e) => {
                          const active = e.target.checked;
                          setTeamUsers((prev) =>
                            prev.map((item) =>
                              item.id === u.id ? { ...item, active } : item,
                            ),
                          );
                          onNotify?.('Đã cập nhật trạng thái tài khoản nhân sự.');
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="su-card" style={{ padding: '8px 16px' }}>
          <div className="su-table-wrap">
            <table className="su-table">
              <thead>
                <tr>
                  <th>Quyền thao tác chi tiết</th>
                  <th style={{ textAlign: 'center' }}>Quản trị</th>
                  <th style={{ textAlign: 'center' }}>Quản lý ca</th>
                  <th style={{ textAlign: 'center' }}>Kỹ thuật AI</th>
                  <th style={{ textAlign: 'center' }}>Lễ tân</th>
                </tr>
              </thead>
              <tbody>
                {rbacMatrix.map((row, rIdx) => (
                  <tr key={row.perm}>
                    <td>
                      <strong>{row.perm}</strong>
                    </td>
                    {(['admin', 'manager', 'tech', 'staff'] as const).map((col) => (
                      <td key={col} style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          className="su-switch"
                          aria-label={`${row.perm} - ${col}`}
                          checked={row[col]}
                          disabled={col === 'admin'}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setRbacMatrix((prev) =>
                              prev.map((item, idx) =>
                                idx === rIdx ? { ...item, [col]: checked } : item,
                              ),
                            );
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {inviteOpen && (
        <div
          className="su-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInviteOpen(false);
          }}
        >
          <form
            className="su-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-user-modal-title"
            onSubmit={handleInviteSubmit}
            noValidate
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <h2 id="invite-user-modal-title" style={{ margin: 0, fontSize: 18.5 }}>
                Mời thành viên vận hành
              </h2>
              <button
                type="button"
                className="su-more-btn"
                onClick={() => setInviteOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="su-field">
              <label htmlFor="inv-name">Họ và tên nhân sự</label>
              <input
                id="inv-name"
                className="su-input"
                placeholder="Lê Hoàng Phúc"
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
              />
            </div>

            <div className="su-field">
              <label htmlFor="inv-email">Email công việc</label>
              <input
                id="inv-email"
                type="email"
                className="su-input"
                placeholder="phuc.le@spacelens.example"
                value={invEmail}
                onChange={(e) => {
                  setInvEmail(e.target.value);
                  setInvError('');
                }}
                required
              />
              {invError && (
                <span style={{ fontSize: 13, color: 'var(--sl-coral-ink)' }}>
                  {invError}
                </span>
              )}
            </div>

            <div className="su-field">
              <label htmlFor="inv-role">Vai trò phân quyền</label>
              <select
                id="inv-role"
                className="su-select"
                value={invRole}
                onChange={(e) =>
                  setInvRole(e.target.value as TeamUserItem['role'])
                }
              >
                {ROLE_OPTIONS.map((rl) => (
                  <option key={rl} value={rl}>
                    {rl}
                  </option>
                ))}
              </select>
            </div>

            <div className="su-modal-foot">
              <button
                type="button"
                className="su-btn"
                onClick={() => setInviteOpen(false)}
              >
                Đóng
              </button>
              <button type="submit" className="su-btn primary">
                Gửi lời mời
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
