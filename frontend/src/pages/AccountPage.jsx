import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function AccountPage() {
  const { user, updateProfile } = useAuth();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdErr, setPwdErr] = useState('');

  useEffect(() => {
    setFullName(user?.fullName || '');
  }, [user]);

  useEffect(() => {
    api
      .get('/exams/history')
      .then((res) => setExams(res.exams || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    try {
      await updateProfile(fullName);
      setProfileMsg('Cập nhật thông tin tài khoản thành công.');
    } catch (err) {
      setProfileErr(err.message);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdMsg('');
    setPwdErr('');
    try {
      const res = await api.put('/auth/password', { currentPassword, newPassword });
      setPwdMsg(res.message || 'Đổi mật khẩu thành công.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPwdErr(err.message);
    }
  };

  return (
    <div className="container" style={{ paddingTop: 36, paddingBottom: 72 }}>
      <div className="sec-head">
        <span className="k">
          <b>01</b> QUẢN LÝ TÀI KHOẢN &amp; LỊCH SỬ LÀM BÀI
        </span>
        <span className="rule" />
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 24,
          marginBottom: 32,
        }}
      >
        <div className="panel">
          <div className="eyebrow" style={{ marginBottom: 16 }}>
            <span className="dot" />
            <span>THÔNG TIN CÁ NHÂN</span>
          </div>

          {profileMsg && <div className="alert alert--ok">{profileMsg}</div>}
          {profileErr && <div className="alert alert--error">{profileErr}</div>}

          <form onSubmit={handleSaveProfile}>
            <div className="field">
              <label>Email</label>
              <input type="email" className="input" value={user?.email || ''} disabled />
            </div>
            <div className="field">
              <label htmlFor="acc-name">Họ và tên</label>
              <input
                id="acc-name"
                type="text"
                className="input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
              />
            </div>
            <button type="submit" className="cta cta--sm cta--vermilion">
              <span>Lưu thay đổi</span>
            </button>
          </form>
        </div>

        <div className="panel">
          <div className="eyebrow" style={{ marginBottom: 16 }}>
            <span className="dot" />
            <span>ĐỔI MẬT KHẨU BẢO MẬT</span>
          </div>

          {pwdMsg && <div className="alert alert--ok">{pwdMsg}</div>}
          {pwdErr && <div className="alert alert--error">{pwdErr}</div>}

          <form onSubmit={handleChangePassword}>
            <div className="field">
              <label htmlFor="cur-pwd">Mật khẩu hiện tại</label>
              <input
                id="cur-pwd"
                type="password"
                className="input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="new-pwd">Mật khẩu mới (tối thiểu 8 ký tự)</label>
              <input
                id="new-pwd"
                type="password"
                className="input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
              />
            </div>
            <button type="submit" className="cta cta--sm">
              <span>Cập nhật mật khẩu</span>
            </button>
          </form>
        </div>
      </div>

      {/* EXAM HISTORY */}
      <div className="panel">
        <div className="eyebrow" style={{ marginBottom: 18 }}>
          <span className="dot" />
          <span>LỊCH SỬ BÀI THI CỦA BẠN ({exams.length})</span>
        </div>

        {loading ? (
          <p className="body-muted">Đang tải lịch sử...</p>
        ) : exams.length === 0 ? (
          <p className="body-muted">
            Bạn chưa thực hiện bài thi nào.{' '}
            <Link to="/" style={{ color: 'var(--vermilion)', textDecoration: 'underline' }}>
              Bắt đầu ngay
            </Link>
            .
          </p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
            <thead>
              <tr>
                <th>Chế độ</th>
                <th>Hình thức</th>
                <th>Trạng thái</th>
                <th>Đúng / Tổng</th>
                <th>Điểm (10)</th>
                <th>Thời gian</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((ex) => (
                <tr key={ex.id}>
                  <td style={{ color: 'var(--bone)' }}>
                    {ex.mode === 'full'
                      ? `Toàn bộ (${ex.totalQuestions})`
                      : ex.mode === 'chapter'
                      ? `Theo phần (${ex.totalQuestions})`
                      : 'Ngẫu nhiên 50'}
                  </td>
                  <td>
                    <span
                      className={`pill-tag ${
                        ex.examType === 'real' ? 'pill-tag--real' : 'pill-tag--practice'
                      }`}
                    >
                      {ex.examType === 'real' ? 'Thi thật' : 'Luyện tập'}
                    </span>
                  </td>
                  <td>
                    {ex.status === 'in_progress'
                      ? 'Đang làm'
                      : ex.status === 'expired'
                      ? 'Hết giờ'
                      : 'Đã nộp'}
                  </td>
                  <td className="mono">
                    {ex.status === 'in_progress'
                      ? `— / ${ex.totalQuestions}`
                      : `${ex.correctCount} / ${ex.totalQuestions}`}
                  </td>
                  <td className="mono" style={{ color: 'var(--bone)', fontWeight: 500 }}>
                    {ex.score !== null && ex.score !== undefined
                      ? Number(ex.score).toFixed(2)
                      : '—'}
                  </td>
                  <td>
                    {new Date(ex.startedAt).toLocaleString('vi-VN', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {ex.status === 'in_progress' ? (
                      <Link to={`/exam/${ex.id}`} className="btn-ghost">
                        Tiếp tục <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                      </Link>
                    ) : (
                      <Link to={`/result/${ex.id}`} className="btn-ghost">
                        Xem lại <i className="fa-solid fa-eye" aria-hidden="true" />
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </div>
  );
}
