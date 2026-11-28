const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { query, getConnection } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const DISPLAY_LABELS = ['A', 'B', 'C', 'D'];

const createExamSchema = z.object({
  mode: z.enum(['full', 'random50', 'chapter']),
  examType: z.enum(['practice', 'real']),
  shuffleOptions: z.boolean().optional().default(true),
  durationMinutes: z.number().int().min(5).max(480).optional(),
  chapters: z.array(z.number().int().min(1).max(6)).min(1).max(6).optional(),
});

const answerSchema = z.object({
  questionId: z.number().int().positive(),
  selectedLabel: z.enum(['A', 'B', 'C', 'D']),
});

function fisherYatesShuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function parseOptionOrder(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return [...DISPLAY_LABELS];
  }
}

/**
 * Grade and finalize an exam inside a transaction (idempotent).
 */
async function finalizeExam(examId, userId, markExpired = false) {
  const conn = await getConnection();
  try {
    await conn.beginTransaction();

    const [examRows] = await conn.execute(
      `SELECT * FROM exams WHERE id = ? AND user_id = ? FOR UPDATE`,
      [examId, userId]
    );
    const exam = examRows[0];
    if (!exam) {
      await conn.rollback();
      return null;
    }

    if (exam.status !== 'in_progress') {
      const [existingResult] = await conn.execute(
        'SELECT * FROM exam_results WHERE exam_id = ? LIMIT 1',
        [examId]
      );
      await conn.commit();
      return { exam, result: existingResult[0] || null };
    }

    // Recompute grading strictly on the server from DB truth
    const [eqRows] = await conn.execute(
      `SELECT eq.question_id, q.needs_manual_review,
              ua.selected_original_label,
              (SELECT a.label FROM answers a WHERE a.question_id = eq.question_id AND a.is_correct = 1 LIMIT 1) AS correct_original_label
       FROM exam_questions eq
       JOIN questions q ON q.id = eq.question_id
       LEFT JOIN user_answers ua ON ua.exam_id = eq.exam_id AND ua.question_id = eq.question_id
       WHERE eq.exam_id = ?`,
      [examId]
    );

    const totalQuestions = eqRows.length;
    let gradedQuestions = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;

    for (const row of eqRows) {
      if (!row.selected_original_label) {
        unansweredCount++;
        if (!row.needs_manual_review) gradedQuestions++;
      } else if (row.needs_manual_review || !row.correct_original_label) {
        // Question has blank answer key in source DOCX — do not penalize or fabricate
        await conn.execute(
          'UPDATE user_answers SET is_correct = NULL WHERE exam_id = ? AND question_id = ?',
          [examId, row.question_id]
        );
      } else {
        gradedQuestions++;
        const isCorrect = row.selected_original_label === row.correct_original_label ? 1 : 0;
        if (isCorrect) correctCount++;
        else wrongCount++;

        await conn.execute(
          'UPDATE user_answers SET is_correct = ? WHERE exam_id = ? AND question_id = ?',
          [isCorrect, examId, row.question_id]
        );
      }
    }

    const score =
      totalQuestions > 0
        ? Number(((correctCount / totalQuestions) * 10).toFixed(2))
        : 0;
    const accuracyPercent =
      totalQuestions > 0
        ? Number(((correctCount / totalQuestions) * 100).toFixed(2))
        : 0;

    const nowMs = Date.now();
    const startedMs = new Date(exam.started_at).getTime();
    const durationUsedSeconds = Math.min(
      exam.duration_seconds,
      Math.max(0, Math.floor((nowMs - startedMs) / 1000))
    );

    const nextStatus = markExpired ? 'expired' : 'submitted';
    await conn.execute(
      `UPDATE exams SET status = ?, submitted_at = UTC_TIMESTAMP() WHERE id = ?`,
      [nextStatus, examId]
    );

    await conn.execute(
      `INSERT INTO exam_results (
         exam_id, user_id, total_questions, graded_questions,
         correct_count, wrong_count, unanswered_count,
         score, accuracy_percent, duration_used_seconds, completed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
      [
        examId,
        userId,
        totalQuestions,
        gradedQuestions,
        correctCount,
        wrongCount,
        unansweredCount,
        score,
        accuracyPercent,
        durationUsedSeconds,
      ]
    );

    const [resultRows] = await conn.execute(
      'SELECT * FROM exam_results WHERE exam_id = ? LIMIT 1',
      [examId]
    );
    const [updatedExamRows] = await conn.execute(
      'SELECT * FROM exams WHERE id = ? LIMIT 1',
      [examId]
    );

    await conn.commit();
    return { exam: updatedExamRows[0], result: resultRows[0] };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

// POST /api/exams — Create a new exam (mode: full | random50, examType: practice | real)
router.post('/', requireAuth, async (req, res, next) => {
  const conn = await getConnection();
  try {
    const parsed = createExamSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Cấu hình bài thi không hợp lệ.',
      });
    }

    const { mode, examType, shuffleOptions, durationMinutes, chapters } = parsed.data;
    const shouldShuffleOptions = mode === 'random50' ? Boolean(shuffleOptions) : false;

    let selectedQuestions = [];
    if (mode === 'full') {
      const [rows] = await conn.execute(
        'SELECT id FROM questions ORDER BY order_index ASC'
      );
      if (rows.length === 0) {
        return res.status(400).json({ error: 'Ngân hàng câu hỏi hiện đang trống.' });
      }
      selectedQuestions = rows;
    } else if (mode === 'chapter') {
      if (!chapters || chapters.length === 0) {
        return res.status(400).json({ error: 'Vui lòng chọn ít nhất một chương.' });
      }
      const uniqueChapters = Array.from(new Set(chapters)).sort((a, b) => a - b);
      const placeholders = uniqueChapters.map(() => '?').join(',');
      const [rows] = await conn.execute(
        `SELECT id FROM questions WHERE chapter IN (${placeholders}) ORDER BY order_index ASC`,
        uniqueChapters
      );
      if (rows.length === 0) {
        return res.status(400).json({ error: 'Không tìm thấy câu hỏi cho chương đã chọn.' });
      }
      selectedQuestions = rows;
    } else {
      // random50: require at least 50 questions in bank; never fabricate fake questions
      const [rows] = await conn.execute(
        'SELECT id FROM questions WHERE needs_manual_review = 0 ORDER BY order_index ASC'
      );
      if (rows.length < 50) {
        return res.status(400).json({
          error: `Ngân hàng câu hỏi chỉ có ${rows.length} câu đã xác minh đáp án, chưa đủ 50 câu để tạo đề ngẫu nhiên.`,
          code: 'INSUFFICIENT_QUESTIONS',
        });
      }
      selectedQuestions = fisherYatesShuffle(rows).slice(0, 50);
    }

    const defaultMinutes =
      mode === 'random50'
        ? 60
        : mode === 'chapter'
        ? Math.max(15, Math.min(240, Math.ceil(selectedQuestions.length * 1.2)))
        : 180;
    const durationSeconds = (durationMinutes || defaultMinutes) * 60;
    const examId = crypto.randomUUID();

    await conn.beginTransaction();

    await conn.execute(
      `INSERT INTO exams (
         id, user_id, mode, exam_type, shuffle_options,
         total_questions, duration_seconds, started_at, expires_at, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND), 'in_progress')`,
      [
        examId,
        req.user.id,
        mode,
        examType,
        shouldShuffleOptions ? 1 : 0,
        selectedQuestions.length,
        durationSeconds,
        durationSeconds,
      ]
    );

    const insertEqSql = `
      INSERT INTO exam_questions (exam_id, question_id, question_order, option_order_json)
      VALUES (?, ?, ?, ?)
    `;

    for (let i = 0; i < selectedQuestions.length; i++) {
      const optionOrder = shouldShuffleOptions
        ? fisherYatesShuffle(DISPLAY_LABELS)
        : [...DISPLAY_LABELS];

      await conn.execute(insertEqSql, [
        examId,
        selectedQuestions[i].id,
        i + 1,
        JSON.stringify(optionOrder),
      ]);
    }

    await conn.commit();

    return res.status(201).json({
      examId,
      mode,
      examType,
      totalQuestions: selectedQuestions.length,
      durationSeconds,
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    conn.release();
  }
});

// GET /api/exams/history — User's completed and in-progress exams
router.get('/history', requireAuth, async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT
         e.id,
         e.mode,
         e.exam_type AS examType,
         e.total_questions AS totalQuestions,
         e.duration_seconds AS durationSeconds,
         e.started_at AS startedAt,
         e.expires_at AS expiresAt,
         e.submitted_at AS submittedAt,
         e.status,
         GREATEST(0, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), e.expires_at)) AS remainingSeconds,
         r.correct_count AS correctCount,
         r.wrong_count AS wrongCount,
         r.unanswered_count AS unansweredCount,
         r.score,
         r.accuracy_percent AS accuracyPercent,
         r.duration_used_seconds AS durationUsedSeconds,
         r.completed_at AS completedAt
       FROM exams e
       LEFT JOIN exam_results r ON r.exam_id = e.id
       WHERE e.user_id = ?
       ORDER BY e.created_at DESC
       LIMIT 50`,
      [req.user.id]
    );

    return res.json({ exams: rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/exams/:id — Fetch exam state & questions (STRICTLY hides answers in real mode!)
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const examId = req.params.id;
    const examRows = await query(
      `SELECT *, GREATEST(0, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at)) AS remaining_seconds
       FROM exams
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [examId, req.user.id]
    );

    let exam = examRows[0];
    if (!exam) {
      return res.status(404).json({ error: 'Không tìm thấy bài thi.' });
    }

    // Backend controls the clock: auto-finalize if expired
    if (exam.status === 'in_progress' && Number(exam.remaining_seconds) <= 0) {
      const finalized = await finalizeExam(examId, req.user.id, true);
      if (finalized) {
        exam = { ...finalized.exam, remaining_seconds: 0 };
      }
    }

    const eqRows = await query(
      `SELECT
         eq.question_order,
         eq.option_order_json,
         q.id AS question_id,
         q.order_index,
         q.chapter,
         q.chapter_title,
         q.chapter_question_number,
         q.content,
         q.has_code,
         q.needs_manual_review,
         q.explanation,
         ua.selected_display_label,
         ua.selected_original_label,
         ua.is_correct AS user_is_correct
       FROM exam_questions eq
       JOIN questions q ON q.id = eq.question_id
       LEFT JOIN user_answers ua ON ua.exam_id = eq.exam_id AND ua.question_id = eq.question_id
       WHERE eq.exam_id = ?
       ORDER BY eq.question_order ASC`,
      [examId]
    );

    const questionIds = eqRows.map((r) => r.question_id);
    const answersByQuestion = new Map();

    if (questionIds.length > 0) {
      const placeholders = questionIds.map(() => '?').join(',');
      const ansRows = await query(
        `SELECT question_id, label, content, is_correct
         FROM answers
         WHERE question_id IN (${placeholders})`,
        questionIds
      );
      for (const a of ansRows) {
        if (!answersByQuestion.has(a.question_id)) {
          answersByQuestion.set(a.question_id, {});
        }
        answersByQuestion.get(a.question_id)[a.label] = a;
      }
    }

    const isCompleted = exam.status !== 'in_progress';
    const isPractice = exam.exam_type === 'practice';

    const questions = eqRows.map((row) => {
      const optOrder = parseOptionOrder(row.option_order_json);
      const ansMap = answersByQuestion.get(row.question_id) || {};

      let correctDisplayLabel = null;
      const options = optOrder.map((origLabel, idx) => {
        const displayLabel = DISPLAY_LABELS[idx];
        const a = ansMap[origLabel];
        if (a && a.is_correct === 1) {
          correctDisplayLabel = displayLabel;
        }
        return {
          label: displayLabel,
          content: a ? a.content : '',
        };
      });

      // SECURITY RULE:
      // - In 'real' exam mode while in_progress: NEVER send correctDisplayLabel, isCorrect, or explanation!
      // - In 'practice' mode: only reveal feedback for questions the user has already answered.
      // - When exam is completed (submitted/expired): reveal everything for review.
      const canReveal = isCompleted || (isPractice && Boolean(row.selected_display_label));

      const item = {
        questionId: row.question_id,
        questionOrder: row.question_order,
        originalOrderIndex: row.order_index,
        chapter: row.chapter,
        chapterTitle: row.chapter_title,
        chapterQuestionNumber: row.chapter_question_number,
        content: row.content,
        hasCode: Boolean(row.has_code),
        needsManualReview: Boolean(row.needs_manual_review),
        options,
        selectedLabel: row.selected_display_label || null,
      };

      if (canReveal) {
        item.correctLabel = correctDisplayLabel;
        item.isCorrect =
          row.user_is_correct === null || row.user_is_correct === undefined
            ? null
            : Boolean(row.user_is_correct);
        item.explanation = row.explanation || null;
      }

      return item;
    });

    return res.json({
      exam: {
        id: exam.id,
        mode: exam.mode,
        examType: exam.exam_type,
        shuffleOptions: Boolean(exam.shuffle_options),
        totalQuestions: exam.total_questions,
        durationSeconds: exam.duration_seconds,
        remainingSeconds: Number(exam.remaining_seconds || 0),
        startedAt: exam.started_at,
        expiresAt: exam.expires_at,
        submittedAt: exam.submitted_at,
        status: exam.status,
      },
      questions,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/exams/:id/answer — Record user's answer (no double counting; no answer leak in real mode)
router.post('/:id/answer', requireAuth, async (req, res, next) => {
  try {
    const parsed = answerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Dữ liệu câu trả lời không hợp lệ.' });
    }

    const examId = req.params.id;
    const { questionId, selectedLabel } = parsed.data;

    const examRows = await query(
      `SELECT *, GREATEST(0, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at)) AS remaining_seconds
       FROM exams
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [examId, req.user.id]
    );
    const exam = examRows[0];
    if (!exam) {
      return res.status(404).json({ error: 'Không tìm thấy bài thi.' });
    }

    if (exam.status !== 'in_progress') {
      return res.status(400).json({ error: 'Bài thi đã kết thúc.', code: 'EXAM_ENDED' });
    }

    if (Number(exam.remaining_seconds) <= 0) {
      await finalizeExam(examId, req.user.id, true);
      return res.status(400).json({
        error: 'Hết thời gian làm bài. Hệ thống đã tự động nộp bài.',
        code: 'EXAM_EXPIRED',
      });
    }

    const eqRows = await query(
      `SELECT eq.option_order_json, q.needs_manual_review, q.explanation
       FROM exam_questions eq
       JOIN questions q ON q.id = eq.question_id
       WHERE eq.exam_id = ? AND eq.question_id = ?
       LIMIT 1`,
      [examId, questionId]
    );
    const eq = eqRows[0];
    if (!eq) {
      return res.status(404).json({ error: 'Câu hỏi không thuộc bài thi này.' });
    }

    const optOrder = parseOptionOrder(eq.option_order_json);
    const displayIndex = DISPLAY_LABELS.indexOf(selectedLabel);
    const originalLabel = optOrder[displayIndex];

    const ansRows = await query(
      'SELECT label, is_correct FROM answers WHERE question_id = ?',
      [questionId]
    );
    const correctOrigRow = ansRows.find((a) => a.is_correct === 1);
    const correctOrigLabel = correctOrigRow ? correctOrigRow.label : null;
    const correctDisplayIdx = correctOrigLabel ? optOrder.indexOf(correctOrigLabel) : -1;
    const correctDisplayLabel =
      correctDisplayIdx >= 0 ? DISPLAY_LABELS[correctDisplayIdx] : null;

    const isCorrect =
      eq.needs_manual_review || !correctOrigLabel
        ? null
        : originalLabel === correctOrigLabel
        ? 1
        : 0;

    // Upsert ensures unique (exam_id, question_id) — never double-counts points!
    await query(
      `INSERT INTO user_answers (
         exam_id, question_id, selected_display_label, selected_original_label, is_correct, answered_at
       ) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())
       ON DUPLICATE KEY UPDATE
         selected_display_label = VALUES(selected_display_label),
         selected_original_label = VALUES(selected_original_label),
         is_correct = VALUES(is_correct),
         updated_at = UTC_TIMESTAMP()`,
      [examId, questionId, selectedLabel, originalLabel, isCorrect]
    );

    // STRICTLY separate practice vs real exam responses
    if (exam.exam_type === 'real') {
      return res.json({
        saved: true,
        questionId,
        selectedLabel,
        remainingSeconds: Number(exam.remaining_seconds),
      });
    }

    return res.json({
      saved: true,
      questionId,
      selectedLabel,
      correctLabel: correctDisplayLabel,
      isCorrect: isCorrect === null ? null : Boolean(isCorrect),
      needsManualReview: Boolean(eq.needs_manual_review),
      explanation: eq.explanation || null,
      remainingSeconds: Number(exam.remaining_seconds),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/exams/:id/submit — Submit & grade exam
router.post('/:id/submit', requireAuth, async (req, res, next) => {
  try {
    const finalized = await finalizeExam(req.params.id, req.user.id, false);
    if (!finalized) {
      return res.status(404).json({ error: 'Không tìm thấy bài thi.' });
    }
    return res.json({
      examId: finalized.exam.id,
      status: finalized.exam.status,
      result: {
        totalQuestions: Number(finalized.result.total_questions),
        gradedQuestions: Number(finalized.result.graded_questions),
        correctCount: Number(finalized.result.correct_count),
        wrongCount: Number(finalized.result.wrong_count),
        unansweredCount: Number(finalized.result.unanswered_count),
        score: Number(finalized.result.score),
        accuracyPercent: Number(finalized.result.accuracy_percent),
        durationUsedSeconds: Number(finalized.result.duration_used_seconds),
        completedAt: finalized.result.completed_at,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/exams/:id/result — Detailed result & full answer review (only after submission)
router.get('/:id/result', requireAuth, async (req, res, next) => {
  try {
    const examId = req.params.id;
    const examRows = await query(
      `SELECT *, GREATEST(0, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at)) AS remaining_seconds
       FROM exams WHERE id = ? AND user_id = ? LIMIT 1`,
      [examId, req.user.id]
    );
    let exam = examRows[0];
    if (!exam) {
      return res.status(404).json({ error: 'Không tìm thấy bài thi.' });
    }

    if (exam.status === 'in_progress') {
      if (Number(exam.remaining_seconds) <= 0) {
        const finalized = await finalizeExam(examId, req.user.id, true);
        exam = finalized.exam;
      } else {
        return res.status(400).json({
          error: 'Bài thi chưa được nộp. Hãy nộp bài trước khi xem kết quả.',
          code: 'EXAM_NOT_SUBMITTED',
        });
      }
    }

    const resultRows = await query(
      'SELECT * FROM exam_results WHERE exam_id = ? LIMIT 1',
      [examId]
    );
    const result = resultRows[0];

    const eqRows = await query(
      `SELECT
         eq.question_order,
         eq.option_order_json,
         q.id AS question_id,
         q.order_index,
         q.chapter,
         q.chapter_title,
         q.chapter_question_number,
         q.content,
         q.has_code,
         q.needs_manual_review,
         q.explanation,
         ua.selected_display_label,
         ua.is_correct AS user_is_correct
       FROM exam_questions eq
       JOIN questions q ON q.id = eq.question_id
       LEFT JOIN user_answers ua ON ua.exam_id = eq.exam_id AND ua.question_id = eq.question_id
       WHERE eq.exam_id = ?
       ORDER BY eq.question_order ASC`,
      [examId]
    );

    const questionIds = eqRows.map((r) => r.question_id);
    const answersByQuestion = new Map();
    if (questionIds.length > 0) {
      const placeholders = questionIds.map(() => '?').join(',');
      const ansRows = await query(
        `SELECT question_id, label, content, is_correct
         FROM answers WHERE question_id IN (${placeholders})`,
        questionIds
      );
      for (const a of ansRows) {
        if (!answersByQuestion.has(a.question_id)) {
          answersByQuestion.set(a.question_id, {});
        }
        answersByQuestion.get(a.question_id)[a.label] = a;
      }
    }

    const review = eqRows.map((row) => {
      const optOrder = parseOptionOrder(row.option_order_json);
      const ansMap = answersByQuestion.get(row.question_id) || {};
      let correctDisplayLabel = null;
      const options = optOrder.map((origLabel, idx) => {
        const displayLabel = DISPLAY_LABELS[idx];
        const a = ansMap[origLabel];
        if (a && a.is_correct === 1) {
          correctDisplayLabel = displayLabel;
        }
        return {
          label: displayLabel,
          content: a ? a.content : '',
        };
      });

      return {
        questionId: row.question_id,
        questionOrder: row.question_order,
        originalOrderIndex: row.order_index,
        chapter: row.chapter,
        chapterTitle: row.chapter_title,
        chapterQuestionNumber: row.chapter_question_number,
        content: row.content,
        hasCode: Boolean(row.has_code),
        needsManualReview: Boolean(row.needs_manual_review),
        options,
        selectedLabel: row.selected_display_label || null,
        correctLabel: correctDisplayLabel,
        isCorrect:
          row.user_is_correct === null || row.user_is_correct === undefined
            ? null
            : Boolean(row.user_is_correct),
        explanation: row.explanation || null,
      };
    });

    return res.json({
      exam: {
        id: exam.id,
        mode: exam.mode,
        examType: exam.exam_type,
        totalQuestions: exam.total_questions,
        durationSeconds: exam.duration_seconds,
        startedAt: exam.started_at,
        submittedAt: exam.submitted_at,
        status: exam.status,
      },
      result: result
        ? {
            totalQuestions: Number(result.total_questions),
            gradedQuestions: Number(result.graded_questions),
            correctCount: Number(result.correct_count),
            wrongCount: Number(result.wrong_count),
            unansweredCount: Number(result.unanswered_count),
            score: Number(result.score),
            accuracyPercent: Number(result.accuracy_percent),
            durationUsedSeconds: Number(result.duration_used_seconds),
            completedAt: result.completed_at,
          }
        : null,
      review,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
