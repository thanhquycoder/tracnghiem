import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { getOverviewStats, createExam } from '../engine/localExamStore';

const CHAPTER_ICONS = [
  'fa-cube',
  'fa-code',
  'fa-diagram-project',
  'fa-sitemap',
  'fa-shapes',
  'fa-gears',
];

export default function HomePage() {
  const navigate = useNavigate();

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const [mode, setMode] = useState('random50');
  const [examType, setExamType] = useState('practice');
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [fullDuration, setFullDuration] = useState(180);

  useEffect(() => {
    let active = true;
    getOverviewStats()
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleStartExam = async (overrideMode, chaptersOverride = null, label = null) => {
    const selectedMode = overrideMode || mode;
    setError('');
    setCreating(true);
    try {
      const payload = {
        mode: selectedMode,
        examType,
        shuffleOptions: selectedMode === 'random50' ? shuffleOptions : false,
        label,
      };
      if (selectedMode === 'random50') {
        payload.durationMinutes = 60;
      } else if (selectedMode === 'full') {
        payload.durationMinutes = Number(fullDuration) || 180;
      } else if (selectedMode === 'chapter' && chaptersOverride) {
        payload.chapters = chaptersOverride;
      }
      const data = await createExam(payload);
      navigate(`/exam/${data.examId}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const bank = overview?.bank;
  const userStats = overview?.userStats;
  const activeExam = overview?.activeExam;

  return (
    <div className="container">
      {/* ACTIVE EXAM RESUME BANNER */}
      {activeExam && (
        <div className="resume-banner">
          <div className="resume-banner-info">
            <span className="icon-circle icon-circle--warn">
              <i className="fa-solid fa-hourglass-half" aria-hidden="true" />
            </span>
            <div>
              <strong>Bạn đang có bài thi chưa hoàn thành</strong>
              <p>
                {activeExam.label ||
                  (activeExam.mode === 'full'
                    ? 'Toàn bộ 360 câu'
                    : activeExam.mode === 'chapter'
                    ? `Theo phần (${activeExam.totalQuestions} câu)`
                    : 'Đề ngẫu nhiên 50 câu')}{' '}
                · {activeExam.examType === 'real' ? 'Thi thật' : 'Luyện tập'} · Còn{' '}
                <strong className="mono">{Math.ceil(activeExam.remainingSeconds / 60)} phút</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            className="cta cta--sm cta--vermilion"
            onClick={() => navigate(`/exam/${activeExam.id}`)}
          >
            <i className="fa-solid fa-play" aria-hidden="true" />
            <span>Tiếp tục làm bài</span>
          </button>
        </div>
      )}

      {/* HERO SECTION */}
      <section className="hero-wrap">
        <div>
          <div className="eyebrow" style={{ marginBottom: 16 }}>
            <span className="dot" />
            <span>THÀNH QUÝ TECH · NGÂN HÀNG ĐỀ CHUẨN HÓA 2025</span>
          </div>

          <h1 className="display h-hero" style={{ marginBottom: 18 }}>
            TRẮC NGHIỆM LẬP TRÌNH HƯỚNG ĐỐI TƯỢNG OOP 2025
          </h1>

          <p className="body-lg" style={{ maxWidth: 560, marginBottom: 28 }}>
            Toàn bộ <strong>360 câu hỏi</strong> trích xuất nguyên bản từ tài liệu{' '}
            <span className="mono" style={{ color: 'var(--primary)', fontWeight: 600 }}>
              TracNghiem_OOP - 2025.docx
            </span>
            . Hỗ trợ làm toàn bộ theo thứ tự, tạo đề ngẫu nhiên 50 câu, luyện từng phần Chương 1 →
            6 và tự động lưu tiến trình ngay trên trình duyệt.
          </p>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="cta cta--vermilion"
              disabled={creating}
              onClick={() => handleStartExam()}
            >
              <i className="fa-solid fa-rocket" aria-hidden="true" />
              <span>{creating ? 'Đang tạo đề...' : 'Bắt đầu làm bài ngay'}</span>
            </button>

            <Link to="/wrong" className="cta">
              <i className="fa-solid fa-circle-xmark" style={{ color: 'var(--danger)' }} aria-hidden="true" />
              <span>Ôn câu sai ({userStats?.wrongCount ?? 0})</span>
            </Link>

            <Link to="/history" className="cta">
              <i className="fa-solid fa-chart-line" aria-hidden="true" />
              <span>Lịch sử thi</span>
            </Link>
          </div>
        </div>

        {/* CONFIGURATOR PANEL */}
        <div className="hero-card-panel">
          <div className="eyebrow" style={{ marginBottom: 16 }}>
            <span className="dot" />
            <span>CẤU HÌNH PHIÊN THI NHANH</span>
          </div>

          {error && (
            <div className="alert alert--error">
              <i className="fa-solid fa-circle-exclamation" style={{ marginRight: 8 }} aria-hidden="true" />
              {error}
            </div>
          )}

          <div className="field">
            <label>1. Chọn chế độ đề thi</label>
            <div className="choice-grid">
              <button
                type="button"
                className={`choice-tile ${mode === 'random50' ? 'active' : ''}`}
                onClick={() => setMode('random50')}
              >
                <span className="choice-icon">
                  <i className="fa-solid fa-shuffle" aria-hidden="true" />
                </span>
                <div className="choice-body">
                  <strong>Ngẫu nhiên 50 câu</strong>
                  <span>60 phút · Không lặp câu</span>
                </div>
              </button>

              <button
                type="button"
                className={`choice-tile ${mode === 'full' ? 'active' : ''}`}
                onClick={() => setMode('full')}
              >
                <span className="choice-icon">
                  <i className="fa-solid fa-layer-group" aria-hidden="true" />
                </span>
                <div className="choice-body">
                  <strong>Toàn bộ ({bank?.totalQuestions || 360} câu)</strong>
                  <span>Đúng thứ tự · Không bỏ sót</span>
                </div>
              </button>
            </div>
          </div>

          <div className="field">
            <label>2. Chọn hình thức kiểm tra</label>
            <div className="choice-grid">
              <button
                type="button"
                className={`choice-tile ${examType === 'practice' ? 'active' : ''}`}
                onClick={() => setExamType('practice')}
              >
                <span className="choice-icon choice-icon--ok">
                  <i className="fa-solid fa-book-open" aria-hidden="true" />
                </span>
                <div className="choice-body">
                  <strong>Luyện tập</strong>
                  <span>Hiện đúng/sai ngay</span>
                </div>
              </button>

              <button
                type="button"
                className={`choice-tile ${examType === 'real' ? 'active' : ''}`}
                onClick={() => setExamType('real')}
              >
                <span className="choice-icon choice-icon--cyan">
                  <i className="fa-solid fa-shield-halved" aria-hidden="true" />
                </span>
                <div className="choice-body">
                  <strong>Thi thật</strong>
                  <span>Ẩn đáp án · Chấm khi nộp</span>
                </div>
              </button>
            </div>
          </div>

          {mode === 'random50' ? (
            <label className="check-row">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
              />
              <span>Xáo trộn thứ tự phương án A, B, C, D (tự động giữ đáp án đúng)</span>
            </label>
          ) : (
            <div className="field" style={{ marginBottom: 14 }}>
              <label htmlFor="full-duration">Thời gian làm bài toàn bộ (phút)</label>
              <input
                id="full-duration"
                type="number"
                className="input"
                min={10}
                max={480}
                value={fullDuration}
                onChange={(e) => setFullDuration(e.target.value)}
              />
            </div>
          )}

          <div className="config-meta-bar">
            <span>
              <i className="fa-regular fa-clock" aria-hidden="true" />
              Thời gian:{' '}
              <strong>{mode === 'random50' ? '60 phút' : `${fullDuration || 180} phút`}</strong>
            </span>
            <span>
              <i className="fa-solid fa-list-check" aria-hidden="true" />
              Số câu:{' '}
              <strong>{mode === 'random50' ? '50 câu' : `${bank?.totalQuestions || 360} câu`}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* 4 STAT CARDS */}
      <div className="stat-cards-grid">
        <div className="stat-card">
          <span className="icon-circle">
            <i className="fa-solid fa-database" aria-hidden="true" />
          </span>
          <div>
            <b>{loading ? '—' : bank?.totalQuestions ?? 360}</b>
            <span>Tổng câu hỏi từ Word</span>
          </div>
        </div>

        <div className="stat-card">
          <span className="icon-circle icon-circle--cyan">
            <i className="fa-solid fa-book-bookmark" aria-hidden="true" />
          </span>
          <div>
            <b>{loading ? '—' : bank?.chapters?.length ?? 6}</b>
            <span>Chương kiến thức OOP</span>
          </div>
        </div>

        <div className="stat-card">
          <span className="icon-circle icon-circle--ok">
            <i className="fa-solid fa-clipboard-check" aria-hidden="true" />
          </span>
          <div>
            <b>{userStats ? userStats.completedExams : 0}</b>
            <span>Bài thi đã hoàn thành</span>
          </div>
        </div>

        <div className="stat-card">
          <span className="icon-circle icon-circle--warn">
            <i className="fa-solid fa-trophy" aria-hidden="true" />
          </span>
          <div>
            <b>{userStats && userStats.completedExams > 0 ? `${userStats.averageScore}/10` : '—'}</b>
            <span>Điểm trung bình</span>
          </div>
        </div>
      </div>

      {/* SECTION 01: TWO MODES */}
      <section className="sec">
        <div className="sec-head">
          <span className="k">
            <b>01</b> CHẾ ĐỘ LÀM BÀI CHÍNH
          </span>
          <span className="rule" />
        </div>

        <div className="mode-list">
          <div className="les">
            <span className="k">M·01</span>
            <div>
              <h3>Chế độ 1 — Làm toàn bộ theo thứ tự</h3>
              <p>
                Trích xuất đủ {bank?.totalQuestions || 360} câu theo đúng thứ tự Chương 1 → 6,
                không xáo trộn, không bỏ sót bất kỳ câu hỏi nào.
              </p>
            </div>
            <p className="body-muted">
              Bảng điều hướng tự động mở rộng toàn bộ 360 câu kèm bộ lọc nhanh theo chương.
            </p>
            <button
              type="button"
              className="cta cta--sm"
              disabled={creating}
              onClick={() => handleStartExam('full', null, 'Toàn bộ 360 câu')}
            >
              <i className="fa-solid fa-layer-group" aria-hidden="true" />
              <span>Làm toàn bộ</span>
            </button>
            <i className="bar" />
          </div>

          <div className="les">
            <span className="k">M·02</span>
            <div>
              <h3>Chế độ 2 — Đề ngẫu nhiên 50 câu</h3>
              <p>
                Tạo đề mới gồm đúng 50 câu không trùng lặp từ toàn bộ ngân hàng, thời gian mặc định
                60 phút và tự lưu tiến trình.
              </p>
            </div>
            <p className="body-muted">
              Tải lại trang không thay đổi đề thi, không mất đáp án đã chọn và không đặt lại đồng hồ.
            </p>
            <button
              type="button"
              className="cta cta--sm cta--vermilion"
              disabled={creating}
              onClick={() => handleStartExam('random50', null, 'Đề ngẫu nhiên 50 câu')}
            >
              <i className="fa-solid fa-shuffle" aria-hidden="true" />
              <span>Tạo đề 50 câu</span>
            </button>
            <i className="bar" />
          </div>
        </div>
      </section>

      {/* SECTION 02: PARTS / CHAPTERS 1 -> 6 */}
      <section className="sec" style={{ paddingTop: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 24,
          }}
        >
          <div className="sec-head" style={{ marginBottom: 0, flex: '1 1 260px' }}>
            <span className="k">
              <b>02</b> LÀM BÀI THEO TỪNG PHẦN (CHƯƠNG 1 → 6)
            </span>
            <span className="rule" />
          </div>

          <button
            type="button"
            className="cta cta--sm cta--vermilion"
            disabled={creating}
            onClick={() =>
              handleStartExam('chapter', [2, 3, 4, 5, 6], 'Gộp Chương 2–6 (350 câu)')
            }
          >
            <i className="fa-solid fa-bolt" aria-hidden="true" />
            <span>Làm gộp Chương 2–6 (350 câu)</span>
          </button>
        </div>

        <div className="chapter-cards-grid">
          {(bank?.chapters || []).map((ch, idx) => (
            <div key={ch.chapter} className="chapter-card">
              <div className="chapter-card-top">
                <span className="choice-icon">
                  <i
                    className={`fa-solid ${CHAPTER_ICONS[idx % CHAPTER_ICONS.length]}`}
                    aria-hidden="true"
                  />
                </span>
                <span className="pill-tag mono">{ch.questionCount} câu</span>
              </div>
              <h3>
                Phần {ch.chapter} — {ch.title}
              </h3>
              <p className="body-muted">
                Luyện trọn bộ {ch.questionCount} câu hỏi thuộc {ch.title} theo đúng thứ tự gốc.
              </p>
              <button
                type="button"
                className="btn-chapter-go"
                disabled={creating}
                onClick={() =>
                  handleStartExam('chapter', [ch.chapter], `Phần ${ch.chapter} — ${ch.title}`)
                }
              >
                <span>Bắt đầu Phần {ch.chapter}</span>
                <i className="fa-solid fa-arrow-right" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
