import React, { useEffect, useState, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { getExamResult, createExam } from '../engine/localExamStore';
import QuestionText from '../components/QuestionText';

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m} phút ${String(r).padStart(2, '0')} giây`;
}

export default function ResultPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');

  useEffect(() => {
    getExamResult(examId)
      .then((res) => setData(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [examId]);

  const wrongQuestionIds = useMemo(() => {
    if (!data?.review) return [];
    return data.review
      .filter((item) => item.isCorrect === false)
      .map((item) => item.questionId);
  }, [data]);

  const handleRedoWrong = async () => {
    if (!wrongQuestionIds.length || creating) return;
    setCreating(true);
    try {
      const { examId: newExamId } = await createExam({
        mode: 'wrong',
        examType: 'practice',
        questionIds: wrongQuestionIds,
        label: `Làm lại ${wrongQuestionIds.length} câu sai`,
      });
      navigate(`/exam/${newExamId}`);
    } catch (err) {
      setError(err.message);
      setCreating(false);
    }
  };

  const filteredReview = useMemo(() => {
    if (!data?.review) return [];
    return data.review.filter((item) => {
      if (filter === 'CORRECT') return item.isCorrect === true;
      if (filter === 'WRONG') return item.isCorrect === false;
      if (filter === 'UNANSWERED') return !item.selectedLabel;
      return true;
    });
  }, [data, filter]);

  if (loading) {
    return (
      <div className="container" style={{ paddingTop: 64, textAlign: 'center' }}>
        <p className="eyebrow" style={{ justifyContent: 'center' }}>
          <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
          <span>Đang tổng hợp kết quả...</span>
        </p>
      </div>
    );
  }

  if (error || !data?.result) {
    return (
      <div className="container" style={{ paddingTop: 48 }}>
        <div className="alert alert--error">{error || 'Không tìm thấy kết quả bài thi.'}</div>
        <Link to="/" className="cta cta--sm">
          <i className="fa-solid fa-house" aria-hidden="true" />
          <span>Quay về trang chủ</span>
        </Link>
      </div>
    );
  }

  const { exam, result } = data;

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 72 }}>
      <div className="panel" style={{ marginBottom: 28 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: 20,
          }}
        >
          <div>
            <div className="eyebrow" style={{ marginBottom: 12 }}>
              <span className="dot" />
              <span>
                KẾT QUẢ BÀI THI ·{' '}
                {exam.label ||
                  (exam.mode === 'full'
                    ? 'TOÀN BỘ THEO THỨ TỰ'
                    : exam.mode === 'chapter'
                    ? `THEO PHẦN (${exam.totalQuestions} CÂU)`
                    : 'NGẪU NHIÊN 50 CÂU')}{' '}
                · {exam.examType === 'real' ? 'THI THẬT' : 'LUYỆN TẬP'}
              </span>
            </div>
            <h1 className="display h-sec" style={{ marginBottom: 8 }}>
              <i
                className="fa-solid fa-trophy"
                style={{ marginRight: 12, color: 'var(--primary)' }}
                aria-hidden="true"
              />
              ĐIỂM SỐ: {result.score.toFixed(2)} / 10
            </h1>
            <p className="body-muted" style={{ margin: 0 }}>
              <i className="fa-regular fa-clock" style={{ marginRight: 6 }} aria-hidden="true" />
              Thời gian: <strong style={{ color: 'var(--ink)' }}>{formatDuration(result.durationUsedSeconds)}</strong> ·
              Tỷ lệ chính xác: <strong style={{ color: 'var(--primary)' }}>{result.accuracyPercent}%</strong>
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {wrongQuestionIds.length > 0 && (
              <button
                type="button"
                className="cta cta--sm cta--danger"
                disabled={creating}
                onClick={handleRedoWrong}
              >
                <i className="fa-solid fa-rotate-left" aria-hidden="true" />
                <span>Làm lại {wrongQuestionIds.length} câu sai</span>
              </button>
            )}
            <Link to="/" className="cta cta--sm cta--vermilion">
              <i className="fa-solid fa-rotate-right" aria-hidden="true" />
              <span>Làm bài thi mới</span>
            </Link>
            <Link to="/history" className="cta cta--sm">
              <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" />
              <span>Lịch sử thi</span>
            </Link>
          </div>
        </div>

        <div className="stat-cards-grid" style={{ marginTop: 24 }}>
          <div className="stat-card">
            <span className="icon-circle">
              <i className="fa-solid fa-list-ol" aria-hidden="true" />
            </span>
            <div>
              <b>{result.totalQuestions}</b>
              <span>Tổng số câu</span>
            </div>
          </div>
          <div className="stat-card">
            <span className="icon-circle icon-circle--ok">
              <i className="fa-solid fa-circle-check" aria-hidden="true" />
            </span>
            <div>
              <b style={{ color: 'var(--ok)', WebkitTextFillColor: 'var(--ok)' }}>
                {result.correctCount}
              </b>
              <span>Số câu đúng</span>
            </div>
          </div>
          <button
            type="button"
            className={`stat-card ${wrongQuestionIds.length > 0 ? 'stat-card--clickable' : ''}`}
            disabled={!wrongQuestionIds.length || creating}
            onClick={handleRedoWrong}
            title={wrongQuestionIds.length > 0 ? 'Nhấn để làm lại các câu sai ngay' : ''}
            style={{ textAlign: 'left', width: '100%' }}
          >
            <span className="icon-circle icon-circle--danger">
              <i className="fa-solid fa-circle-xmark" aria-hidden="true" />
            </span>
            <div>
              <b style={{ color: 'var(--danger)', WebkitTextFillColor: 'var(--danger)' }}>
                {result.wrongCount}
              </b>
              <span>
                {wrongQuestionIds.length > 0 ? (
                  <>
                    Số câu sai · <strong style={{ color: 'var(--danger)' }}>Làm lại →</strong>
                  </>
                ) : (
                  'Số câu sai'
                )}
              </span>
            </div>
          </button>
          <div className="stat-card">
            <span className="icon-circle icon-circle--warn">
              <i className="fa-solid fa-circle-minus" aria-hidden="true" />
            </span>
            <div>
              <b style={{ color: 'var(--gold)', WebkitTextFillColor: 'var(--gold)' }}>
                {result.unansweredCount}
              </b>
              <span>Bỏ trống</span>
            </div>
          </div>
        </div>
      </div>

      {/* FILTER TABS */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div className="eyebrow">
          <span className="dot" />
          <span>XEM LẠI CHI TIẾT TỪNG CÂU ({filteredReview.length})</span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            { key: 'ALL', icon: 'fa-list', label: `Tất cả (${data.review.length})` },
            { key: 'CORRECT', icon: 'fa-circle-check', label: `Đúng (${result.correctCount})` },
            { key: 'WRONG', icon: 'fa-circle-xmark', label: `Sai (${result.wrongCount})` },
            { key: 'UNANSWERED', icon: 'fa-circle-minus', label: `Bỏ trống (${result.unansweredCount})` },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              className={`btn-ghost ${filter === f.key ? 'btn-ghost--active' : ''}`}
              onClick={() => setFilter(f.key)}
            >
              <i className={`fa-solid ${f.icon}`} aria-hidden="true" />
              <span>{f.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* REVIEW LIST */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {filteredReview.map((item) => (
          <article key={item.questionId} className="question-card">
            <div className="question-meta">
              <div className="q-badge">
                <i className="fa-solid fa-circle-question" aria-hidden="true" />
                <span>CÂU {String(item.questionOrder).padStart(2, '0')}</span>
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600 }}>
                {item.needsManualReview || !item.correctLabel ? (
                  <span style={{ color: 'var(--gold)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /> Cần kiểm tra thủ công
                  </span>
                ) : !item.selectedLabel ? (
                  <span style={{ color: 'var(--gold)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <i className="fa-solid fa-circle-minus" aria-hidden="true" /> Bỏ trống · Đáp án đúng: {item.correctLabel}
                  </span>
                ) : item.isCorrect ? (
                  <span style={{ color: 'var(--ok)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <i className="fa-solid fa-circle-check" aria-hidden="true" /> Chính xác ({item.correctLabel})
                  </span>
                ) : (
                  <span style={{ color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <i className="fa-solid fa-circle-xmark" aria-hidden="true" /> Bạn chọn sai ({item.firstWrongLabel || item.selectedLabel}) · Đáp án đúng: {item.correctLabel}
                  </span>
                )}
              </div>
            </div>

            <QuestionText content={item.content} hasCode={item.hasCode} />

            <div className="options-list">
              {item.options.map((opt) => {
                let cls = 'option-btn';
                let statusBadge = null;
                const wrongChoice = item.firstWrongLabel || item.selectedLabel;
                if (opt.label === item.correctLabel) {
                  cls += ' correct';
                  statusBadge = (
                    <span className="option-status option-status--correct">
                      <i className="fa-solid fa-circle-check" aria-hidden="true" />
                      Đúng
                    </span>
                  );
                } else if (opt.label === wrongChoice && wrongChoice !== item.correctLabel) {
                  cls += ' wrong';
                  statusBadge = (
                    <span className="option-status option-status--wrong">
                      <i className="fa-solid fa-circle-xmark" aria-hidden="true" />
                      Sai
                    </span>
                  );
                }
                return (
                  <div key={opt.label} className={cls} style={{ cursor: 'default' }}>
                    <span className="option-letter">{opt.label}</span>
                    <span className="option-text">{opt.content}</span>
                    {statusBadge}
                  </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
