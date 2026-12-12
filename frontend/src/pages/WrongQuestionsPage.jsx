import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  getWrongQuestionsList,
  removeWrongQuestion,
  clearAllWrongQuestions,
  createExam,
} from '../engine/localExamStore';
import QuestionText from '../components/QuestionText';

export default function WrongQuestionsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const list = await getWrongQuestionsList();
      setItems(list);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleStartWrongExam = async (examType) => {
    if (!items.length || creating) return;
    setCreating(true);
    setError('');
    try {
      const { examId } = await createExam({
        mode: 'wrong',
        examType,
        shuffleOptions: false,
        label: `Ôn tập câu sai (${items.length} câu)`,
      });
      navigate(`/exam/${examId}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleRemoveOne = (questionId) => {
    removeWrongQuestion(questionId);
    load();
  };

  const handleClearAll = () => {
    if (!window.confirm('Bạn có chắc muốn xóa toàn bộ danh sách câu sai?')) return;
    clearAllWrongQuestions();
    load();
  };

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 72 }}>
      <div className="sec-head">
        <span className="k">
          <b><i className="fa-solid fa-circle-xmark" aria-hidden="true" /></b> DANH SÁCH CÂU ĐÃ LÀM SAI
        </span>
        <span className="rule" />
      </div>

      {error && (
        <div className="alert alert--error">
          <i className="fa-solid fa-circle-exclamation" style={{ marginRight: 8 }} aria-hidden="true" />
          {error}
        </div>
      )}

      <div className="panel" style={{ marginBottom: 24 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div>
            <div className="eyebrow" style={{ marginBottom: 8 }}>
              <span className="dot" />
              <span>KHO CÂU SAI TỰ ĐỘNG LƯU</span>
            </div>
            <h1 className="display" style={{ fontSize: 'clamp(22px, 2.6vw, 32px)', marginBottom: 6 }}>
              BẠN CÓ {items.length} CÂU CẦN ÔN LẠI
            </h1>
            <p className="body-muted" style={{ margin: 0 }}>
              Mọi câu bạn từng chọn sai đều được lưu cố định tại đây (kể cả khi bạn chọn lại đáp án đúng trong lúc làm bài) để bạn ôn luyện kỹ hơn.
            </p>
          </div>

          {items.length > 0 && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="cta cta--sm cta--vermilion"
                disabled={creating}
                onClick={() => handleStartWrongExam('practice')}
              >
                <i className="fa-solid fa-rotate-right" aria-hidden="true" />
                <span>Làm lại câu sai (Luyện tập)</span>
              </button>
              <button
                type="button"
                className="cta cta--sm"
                disabled={creating}
                onClick={() => handleStartWrongExam('real')}
              >
                <i className="fa-solid fa-shield-halved" aria-hidden="true" />
                <span>Thi lại câu sai</span>
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={handleClearAll}
                style={{ color: 'var(--danger)', borderColor: 'rgba(220,38,38,0.25)' }}
              >
                <i className="fa-solid fa-trash-can" aria-hidden="true" />
                <span>Xóa tất cả</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 48 }}>
          <p className="eyebrow" style={{ justifyContent: 'center' }}>
            <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
            <span>Đang tải danh sách câu sai...</span>
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="panel" style={{ textAlign: 'center', padding: '44px 20px' }}>
          <span
            className="icon-circle icon-circle--ok"
            style={{ margin: '0 auto 14px', width: 56, height: 56, fontSize: 24 }}
          >
            <i className="fa-solid fa-circle-check" aria-hidden="true" />
          </span>
          <h3 style={{ fontSize: 19, marginBottom: 8 }}>Tuyệt vời! Chưa có câu sai nào</h3>
          <p className="body-muted" style={{ maxWidth: 440, margin: '0 auto 22px' }}>
            Khi bạn làm bài và chọn nhầm một câu bất kỳ, câu đó sẽ tự động được đưa vào đây để bạn làm lại bất cứ lúc nào.
          </p>
          <Link to="/" className="cta cta--sm cta--vermilion">
            <i className="fa-solid fa-rocket" aria-hidden="true" />
            <span>Bắt đầu làm bài ngay</span>
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {items.map((entry, idx) => {
            const q = entry.question;
            return (
              <article key={entry.questionId} className="question-card">
                <div className="question-meta">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div className="q-badge">
                      <i className="fa-solid fa-circle-xmark" style={{ color: 'var(--danger)' }} aria-hidden="true" />
                      <span>CÂU SAI #{String(idx + 1).padStart(2, '0')}</span>
                    </div>
                    <span className="pill-tag">
                      <i className="fa-solid fa-book-bookmark" style={{ marginRight: 6 }} aria-hidden="true" />
                      Phần {q.chapter} · Câu {q.chapter_question_number}
                    </span>
                    <span className="pill-tag pill-tag--danger">
                      <i className="fa-solid fa-fire" style={{ marginRight: 5 }} aria-hidden="true" />
                      Sai {entry.wrongCount} lần
                    </span>
                  </div>

                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => handleRemoveOne(entry.questionId)}
                    title="Đánh dấu đã thuộc và xóa khỏi danh sách câu sai"
                    style={{ fontSize: 12, padding: '6px 12px', color: 'var(--ok)', borderColor: 'rgba(5,150,105,0.28)' }}
                  >
                    <i className="fa-solid fa-check" aria-hidden="true" />
                    <span>Đã thuộc</span>
                  </button>
                </div>

                <QuestionText content={q.content} hasCode={q.has_code} />

                <div className="options-list">
                  {q.options.map((opt) => {
                    const isRight = opt.label === q.correct_answer;
                    return (
                      <div
                        key={opt.label}
                        className={`option-btn ${isRight ? 'correct' : ''}`}
                        style={{ cursor: 'default' }}
                      >
                        <span className="option-letter">{opt.label}</span>
                        <span className="option-text">{opt.content}</span>
                        {isRight && (
                          <span className="option-status option-status--correct">
                            <i className="fa-solid fa-circle-check" aria-hidden="true" />
                            Đúng
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
