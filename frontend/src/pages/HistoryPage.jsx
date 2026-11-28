import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getExamHistory,
  getOverviewStats,
  deleteExamHistoryItem,
  clearAllExamHistory,
} from '../engine/localExamStore';

export default function HistoryPage() {
  const [exams, setExams] = useState([]);
  const [stats, setStats] = useState(null);

  const reload = async () => {
    setExams(getExamHistory());
    try {
      const ov = await getOverviewStats();
      setStats(ov.userStats);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    reload();
  }, []);

  const handleDelete = (id) => {
    deleteExamHistoryItem(id);
    reload();
  };

  const handleClearAll = () => {
    if (!window.confirm('Xóa toàn bộ lịch sử bài thi đã lưu trên trình duyệt này?')) return;
    clearAllExamHistory();
    reload();
  };

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 72 }}>
      <div className="sec-head">
        <span className="k">
          <b>01</b> THỐNG KÊ &amp; LỊCH SỬ LÀM BÀI
        </span>
        <span className="rule" />
      </div>

      <div className="stat-cards-grid" style={{ marginBottom: 28 }}>
        <div className="stat-card">
          <span className="icon-circle">
            <i className="fa-solid fa-clipboard-check" aria-hidden="true" />
          </span>
          <div>
            <b>{stats?.completedExams ?? 0}</b>
            <span>Bài đã hoàn thành</span>
          </div>
        </div>
        <div className="stat-card">
          <span className="icon-circle icon-circle--cyan">
            <i className="fa-solid fa-chart-simple" aria-hidden="true" />
          </span>
          <div>
            <b>{stats && stats.completedExams > 0 ? `${stats.averageScore}/10` : '—'}</b>
            <span>Điểm trung bình</span>
          </div>
        </div>
        <div className="stat-card">
          <span className="icon-circle icon-circle--warn">
            <i className="fa-solid fa-trophy" aria-hidden="true" />
          </span>
          <div>
            <b>{stats && stats.completedExams > 0 ? `${stats.bestScore}/10` : '—'}</b>
            <span>Điểm cao nhất</span>
          </div>
        </div>
        <div className="stat-card">
          <span className="icon-circle icon-circle--ok">
            <i className="fa-solid fa-bullseye" aria-hidden="true" />
          </span>
          <div>
            <b>{stats && stats.completedExams > 0 ? `${stats.averageAccuracy}%` : '—'}</b>
            <span>Độ chính xác TB</span>
          </div>
        </div>
      </div>

      <div className="panel">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <div className="eyebrow">
            <span className="dot" />
            <span>LỊCH SỬ BÀI THI ({exams.length})</span>
          </div>

          {exams.length > 0 && (
            <button
              type="button"
              className="btn-ghost"
              onClick={handleClearAll}
              style={{ color: 'var(--danger)', borderColor: 'rgba(220,38,38,0.25)' }}
            >
              <i className="fa-solid fa-trash-can" aria-hidden="true" />
              <span>Xóa tất cả</span>
            </button>
          )}
        </div>

        {exams.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 12px' }}>
            <p className="body-muted" style={{ marginBottom: 18 }}>
              Bạn chưa thực hiện bài thi nào trên trình duyệt này.
            </p>
            <Link to="/" className="cta cta--sm cta--vermilion">
              <i className="fa-solid fa-rocket" aria-hidden="true" />
              <span>Bắt đầu làm bài ngay</span>
            </Link>
          </div>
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
                    <td style={{ color: 'var(--ink)', fontWeight: 600 }}>
                      {ex.label ||
                        (ex.mode === 'full'
                          ? `Toàn bộ (${ex.totalQuestions})`
                          : ex.mode === 'chapter'
                          ? `Theo phần (${ex.totalQuestions})`
                          : 'Ngẫu nhiên 50')}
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
                    <td className="mono" style={{ color: 'var(--primary)', fontWeight: 700 }}>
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
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {ex.status === 'in_progress' ? (
                          <Link to={`/exam/${ex.id}`} className="btn-ghost">
                            <i className="fa-solid fa-play" aria-hidden="true" />
                            <span>Tiếp tục</span>
                          </Link>
                        ) : (
                          <Link to={`/result/${ex.id}`} className="btn-ghost">
                            <i className="fa-solid fa-eye" aria-hidden="true" />
                            <span>Xem lại</span>
                          </Link>
                        )}
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => handleDelete(ex.id)}
                          title="Xóa bài thi này"
                          style={{ color: 'var(--danger)', padding: '9px 11px' }}
                        >
                          <i className="fa-solid fa-trash" aria-hidden="true" />
                        </button>
                      </div>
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
