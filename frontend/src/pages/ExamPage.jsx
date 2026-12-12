import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getExamById, saveExamAnswer, submitExam } from '../engine/localExamStore';
import QuestionText from '../components/QuestionText';

function formatTimer(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export default function ExamPage() {
  const { examId } = useParams();
  const navigate = useNavigate();

  const [exam, setExam] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [timeWarning, setTimeWarning] = useState('');
  const [chapterFilter, setChapterFilter] = useState('ALL');
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  const autoSubmittedRef = useRef(false);
  const autoAdvanceTimerRef = useRef(null);

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearAutoAdvance();
  }, [clearAutoAdvance]);

  useEffect(() => {
    clearAutoAdvance();
  }, [currentIdx, clearAutoAdvance]);

  const loadExam = useCallback(async () => {
    try {
      const data = await getExamById(examId);
      if (data.exam.status !== 'in_progress') {
        navigate(`/result/${examId}`, { replace: true });
        return;
      }
      setExam(data.exam);
      setQuestions(data.questions);
      setRemainingSec(data.exam.remainingSeconds);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [examId, navigate]);

  useEffect(() => {
    loadExam();
  }, [loadExam]);

  const handleSubmitExam = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    setShowSubmitConfirm(false);
    try {
      await submitExam(examId, false);
      navigate(`/result/${examId}`, { replace: true });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }, [examId, navigate, submitting]);

  useEffect(() => {
    if (remainingSec === null || !exam || exam.status !== 'in_progress') return;

    if (remainingSec <= 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      handleSubmitExam();
      return;
    }

    if (remainingSec === 600) {
      setTimeWarning('Cảnh báo: Còn 10 phút làm bài!');
    } else if (remainingSec === 300) {
      setTimeWarning('Cảnh báo khẩn: Chỉ còn 5 phút! Hãy kiểm tra lại các câu chưa làm.');
    }

    const id = setInterval(() => {
      setRemainingSec((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(id);
  }, [remainingSec, exam, handleSubmitExam]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [questions.length]);

  const currentQuestion = questions[currentIdx] || null;

  const handleSelectOption = async (label) => {
    if (!currentQuestion || submitting) return;
    const qId = currentQuestion.questionId;

    try {
      const res = await saveExamAnswer(examId, qId, label);
      if (typeof res.remainingSeconds === 'number') {
        setRemainingSec(res.remainingSeconds);
      }

      setQuestions((prev) =>
        prev.map((q) =>
          q.questionId === qId
            ? {
                ...q,
                selectedLabel: res.selectedLabel,
                ...(res.correctLabel !== undefined
                  ? {
                      correctLabel: res.correctLabel,
                      isCorrect: res.isCorrect,
                      everWrong: res.everWrong,
                      firstWrongLabel: res.firstWrongLabel,
                      explanation: res.explanation,
                    }
                  : {}),
              }
            : q
        )
      );

      // Auto-advance to the next question after 1.2s when answered correctly in practice mode
      clearAutoAdvance();
      if (
        exam?.examType === 'practice' &&
        res.isCorrect === true &&
        !res.everWrong &&
        currentIdx < questions.length - 1
      ) {
        const expectedIdx = currentIdx;
        autoAdvanceTimerRef.current = setTimeout(() => {
          autoAdvanceTimerRef.current = null;
          setCurrentIdx((prev) =>
            prev === expectedIdx && prev < questions.length - 1 ? prev + 1 : prev
          );
        }, 1200);
      }
    } catch (err) {
      if (err.code === 'EXAM_EXPIRED' || err.code === 'EXAM_ENDED') {
        navigate(`/result/${examId}`, { replace: true });
      } else {
        setError(err.message);
      }
    }
  };

  const answeredCount = useMemo(
    () => questions.filter((q) => Boolean(q.selectedLabel)).length,
    [questions]
  );

  const progressPct = useMemo(
    () => (questions.length ? Math.round((answeredCount / questions.length) * 100) : 0),
    [answeredCount, questions.length]
  );

  const chaptersAvailable = useMemo(() => {
    const set = new Set(questions.map((q) => q.chapter));
    return Array.from(set).sort((a, b) => a - b);
  }, [questions]);

  const navItems = useMemo(() => {
    return questions
      .map((q, index) => ({ q, index }))
      .filter(({ q }) => chapterFilter === 'ALL' || q.chapter === Number(chapterFilter));
  }, [questions, chapterFilter]);

  if (loading) {
    return (
      <div className="container" style={{ paddingTop: 64, textAlign: 'center' }}>
        <p className="eyebrow" style={{ justifyContent: 'center' }}>
          <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
          <span>Đang tải đề thi...</span>
        </p>
      </div>
    );
  }

  if (!exam || !currentQuestion) {
    return (
      <div className="container" style={{ paddingTop: 48 }}>
        <div className="alert alert--error">{error || 'Không tìm thấy bài thi.'}</div>
      </div>
    );
  }

  const isPractice = exam.examType === 'practice';
  const timerClass =
    remainingSec <= 300 ? 'warn-5' : remainingSec <= 600 ? 'warn-10' : '';

  return (
    <div>
      {/* STICKY EXAM HEADER */}
      <div className="exam-header-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className={`pill-tag ${isPractice ? 'pill-tag--practice' : 'pill-tag--real'}`}>
            <i
              className={`fa-solid ${isPractice ? 'fa-book-open' : 'fa-shield-halved'}`}
              style={{ marginRight: 6 }}
              aria-hidden="true"
            />
            {isPractice ? 'Luyện tập' : 'Thi thật'}
          </span>
          <span className="pill-tag">
            {exam.label ||
              (exam.mode === 'full'
                ? `Toàn bộ (${exam.totalQuestions} câu)`
                : exam.mode === 'chapter'
                ? `Theo phần (${exam.totalQuestions} câu)`
                : 'Ngẫu nhiên 50 câu')}
          </span>
          <span style={{ fontSize: 13, color: 'var(--bone-dim)' }}>
            Đã làm:{' '}
            <strong className="mono" style={{ color: 'var(--primary)' }}>
              {answeredCount}/{exam.totalQuestions}
            </strong>
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className={`timer-badge mono ${timerClass}`} aria-live="polite">
            <i className="fa-solid fa-stopwatch" aria-hidden="true" />
            <span>{formatTimer(remainingSec)}</span>
          </div>

          <button
            type="button"
            className="cta cta--sm cta--vermilion"
            disabled={submitting}
            onClick={() => setShowSubmitConfirm(true)}
          >
            <i className="fa-solid fa-paper-plane" aria-hidden="true" />
            <span>{submitting ? 'Đang nộp...' : 'Nộp bài'}</span>
          </button>
        </div>

        <div className="exam-progress-track" aria-hidden="true">
          <div className="exam-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      {/* WARNINGS */}
      {(timeWarning || error) && (
        <div className="container" style={{ marginTop: 16 }}>
          {timeWarning && (
            <div className="alert alert--warn" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
              <span>{timeWarning}</span>
            </div>
          )}
          {error && <div className="alert alert--error">{error}</div>}
        </div>
      )}

      {/* MAIN EXAM GRID: LEFT (PC) / TOP (MOBILE) = BẢNG CÂU HỎI */}
      <div className="exam-grid">
        <aside className="nav-panel">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div className="eyebrow">
              <span className="dot" />
              <span>BẢNG CÂU HỎI</span>
            </div>
            <span className="mono" style={{ fontSize: 12, color: 'var(--primary)', fontWeight: 700 }}>
              {answeredCount}/{exam.totalQuestions}
            </span>
          </div>

          {exam.totalQuestions > 50 && chaptersAvailable.length > 1 && (
            <div style={{ marginTop: 10 }}>
              <select
                className="select"
                style={{ padding: '7px 10px', fontSize: 12 }}
                value={chapterFilter}
                onChange={(e) => setChapterFilter(e.target.value)}
                aria-label="Lọc theo chương"
              >
                <option value="ALL">Tất cả các chương ({exam.totalQuestions} câu)</option>
                {chaptersAvailable.map((ch) => (
                  <option key={ch} value={ch}>
                    Chương {ch}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="nav-grid-scroll">
            <div className="q-nav-grid">
              {navItems.map(({ q, index }) => {
                let cls = 'q-nav-cell';
                if (index === currentIdx) {
                  cls += ' current';
                } else if (q.selectedLabel) {
                  if (isPractice && q.isCorrect === false) {
                    cls += ' wrong';
                  } else {
                    cls += ' answered';
                  }
                }
                return (
                  <button
                    key={q.questionId}
                    type="button"
                    className={cls}
                    onClick={() => setCurrentIdx(index)}
                    title={`Câu ${q.questionOrder}`}
                  >
                    {String(q.questionOrder).padStart(2, '0')}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="legend-row">
            <span className="legend-item">
              <i className="legend-swatch" style={{ background: '#cbd5e1' }} />
              Chưa làm
            </span>
            <span className="legend-item">
              <i className="legend-swatch" style={{ background: 'var(--primary)' }} />
              Đang xem
            </span>
            <span className="legend-item">
              <i className="legend-swatch" style={{ background: 'var(--ok)' }} />
              {isPractice ? 'Đúng' : 'Đã trả lời'}
            </span>
            {isPractice && (
              <span className="legend-item">
                <i className="legend-swatch" style={{ background: '#ef4444' }} />
                Sai
              </span>
            )}
          </div>
        </aside>

        {/* QUESTION CARD */}
        <article className="question-card">
          <div className="question-meta">
            <div className="q-badge">
              <i className="fa-solid fa-circle-question" aria-hidden="true" />
              <span>CÂU {String(currentQuestion.questionOrder).padStart(2, '0')}</span>
              <span style={{ color: 'var(--muted)', fontWeight: 500 }}>
                / {String(exam.totalQuestions).padStart(2, '0')}
              </span>
            </div>

            {isPractice && currentQuestion.everWrong && (
              <span className="pill-tag pill-tag--danger">
                <i className="fa-solid fa-circle-xmark" style={{ marginRight: 6 }} aria-hidden="true" />
                Đã lưu vào Câu sai
              </span>
            )}
          </div>

          <QuestionText content={currentQuestion.content} hasCode={currentQuestion.hasCode} />

          <div className="options-list">
            {currentQuestion.options.map((opt) => {
              const isSelected = currentQuestion.selectedLabel === opt.label;
              const isFirstWrong = currentQuestion.firstWrongLabel === opt.label;
              const showPracticeState =
                isPractice &&
                Boolean(currentQuestion.selectedLabel) &&
                !currentQuestion.needsManualReview &&
                Boolean(currentQuestion.correctLabel);

              let cls = 'option-btn';
              let statusBadge = null;
              if (showPracticeState) {
                if (opt.label === currentQuestion.correctLabel) {
                  cls += ' correct';
                  statusBadge = (
                    <span className="option-status option-status--correct">
                      <i className="fa-solid fa-circle-check" aria-hidden="true" />
                      Đúng
                    </span>
                  );
                } else if (
                  (isSelected || isFirstWrong) &&
                  opt.label !== currentQuestion.correctLabel
                ) {
                  cls += ' wrong';
                  statusBadge = (
                    <span className="option-status option-status--wrong">
                      <i className="fa-solid fa-circle-xmark" aria-hidden="true" />
                      Sai
                    </span>
                  );
                }
              } else if (isSelected) {
                cls += ' selected';
              }

              return (
                <button
                  key={opt.label}
                  type="button"
                  className={cls}
                  onClick={() => handleSelectOption(opt.label)}
                >
                  <span className="option-letter">{opt.label}</span>
                  <span className="option-text">{opt.content}</span>
                  {statusBadge}
                </button>
              );
            })}
          </div>

          {isPractice &&
            currentQuestion.selectedLabel &&
            (currentQuestion.needsManualReview ||
              !currentQuestion.correctLabel ||
              currentQuestion.explanation) && (
              <div
                className={`feedback-box ${
                  currentQuestion.needsManualReview || !currentQuestion.correctLabel
                    ? 'feedback-box--review'
                    : 'feedback-box--ok'
                }`}
              >
                {(currentQuestion.needsManualReview || !currentQuestion.correctLabel) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                    <span>
                      Câu hỏi này chưa có đáp án trong bảng ĐÁP ÁN của tài liệu gốc Word nên đã
                      được đánh dấu kiểm tra thủ công (không tự suy đoán đáp án).
                    </span>
                  </div>
                )}

                {currentQuestion.explanation && (
                  <div style={{ fontSize: 13.5 }}>
                    <strong>Giải thích:</strong> {currentQuestion.explanation}
                  </div>
                )}
              </div>
            )}

          <div className="question-footer-nav">
            <button
              type="button"
              className="btn-nav-step"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            >
              <i className="fa-solid fa-arrow-left" aria-hidden="true" />
              <span>Câu trước</span>
            </button>

            <span className="mono key-hint">← / → chuyển câu nhanh</span>

            <button
              type="button"
              className="btn-nav-step btn-nav-step--next"
              disabled={currentIdx === questions.length - 1}
              onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
            >
              <span>Câu tiếp</span>
              <i className="fa-solid fa-arrow-right" aria-hidden="true" />
            </button>
          </div>
        </article>
      </div>

      {/* SUBMIT CONFIRMATION MODAL */}
      {showSubmitConfirm && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            background: 'rgba(15, 23, 42, 0.42)',
            backdropFilter: 'blur(8px)',
            display: 'grid',
            placeItems: 'center',
            padding: 20,
          }}
        >
          <div className="panel" style={{ maxWidth: 440, width: '100%' }}>
            <div className="eyebrow" style={{ marginBottom: 12 }}>
              <span className="dot" />
              <span>XÁC NHẬN NỘP BÀI</span>
            </div>
            <h3 style={{ fontSize: 20, marginBottom: 10 }}>
              Bạn có chắc chắn muốn nộp bài thi?
            </h3>
            <p className="body-muted" style={{ marginBottom: 22 }}>
              Bạn đã trả lời{' '}
              <strong style={{ color: 'var(--ink)' }}>
                {answeredCount}/{exam.totalQuestions}
              </strong>{' '}
              câu hỏi
              {exam.totalQuestions - answeredCount > 0
                ? ` (còn ${exam.totalQuestions - answeredCount} câu bỏ trống)`
                : ''}
              . Sau khi nộp bài, hệ thống sẽ chấm điểm thang 10 và hiển thị đáp án chi tiết.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowSubmitConfirm(false)}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
                <span>Tiếp tục làm</span>
              </button>
              <button
                type="button"
                className="cta cta--sm cta--vermilion"
                disabled={submitting}
                onClick={handleSubmitExam}
              >
                <i className="fa-solid fa-check" aria-hidden="true" />
                <span>Xác nhận nộp bài</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
