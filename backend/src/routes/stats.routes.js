const express = require('express');
const { query } = require('../config/db');
const { attachUserIfPresent } = require('../middleware/auth');

const router = express.Router();

// GET /api/stats/overview
router.get('/overview', attachUserIfPresent, async (req, res, next) => {
  try {
    const [bankSummary] = await query(`
      SELECT
        COUNT(*) AS totalQuestions,
        SUM(CASE WHEN needs_manual_review = 0 THEN 1 ELSE 0 END) AS verifiedQuestions,
        SUM(CASE WHEN needs_manual_review = 1 THEN 1 ELSE 0 END) AS reviewQuestions,
        SUM(CASE WHEN has_code = 1 THEN 1 ELSE 0 END) AS codeQuestions
      FROM questions
    `);

    const chapters = await query(`
      SELECT
        chapter,
        chapter_title AS title,
        COUNT(*) AS questionCount
      FROM questions
      GROUP BY chapter, chapter_title
      ORDER BY chapter ASC
    `);

    let userStats = null;
    let activeExam = null;

    if (req.user) {
      const [statsRow] = await query(
        `SELECT
           COUNT(*) AS completedExams,
           COALESCE(ROUND(AVG(score), 2), 0) AS averageScore,
           COALESCE(MAX(score), 0) AS bestScore,
           COALESCE(ROUND(AVG(accuracy_percent), 1), 0) AS averageAccuracy,
           COALESCE(SUM(correct_count), 0) AS totalCorrect,
           COALESCE(SUM(total_questions), 0) AS totalAttempted
         FROM exam_results
         WHERE user_id = ?`,
        [req.user.id]
      );

      const activeRows = await query(
        `SELECT id, mode, exam_type AS examType, total_questions AS totalQuestions,
                started_at AS startedAt, expires_at AS expiresAt,
                GREATEST(0, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at)) AS remainingSeconds
         FROM exams
         WHERE user_id = ? AND status = 'in_progress'
         ORDER BY created_at DESC
         LIMIT 1`,
        [req.user.id]
      );

      userStats = {
        completedExams: Number(statsRow.completedExams || 0),
        averageScore: Number(statsRow.averageScore || 0),
        bestScore: Number(statsRow.bestScore || 0),
        averageAccuracy: Number(statsRow.averageAccuracy || 0),
        totalCorrect: Number(statsRow.totalCorrect || 0),
        totalAttempted: Number(statsRow.totalAttempted || 0),
      };

      activeExam = activeRows[0] || null;
    }

    return res.json({
      bank: {
        totalQuestions: Number(bankSummary.totalQuestions || 0),
        verifiedQuestions: Number(bankSummary.verifiedQuestions || 0),
        reviewQuestions: Number(bankSummary.reviewQuestions || 0),
        codeQuestions: Number(bankSummary.codeQuestions || 0),
        chapters: chapters.map((c) => ({
          chapter: Number(c.chapter),
          title: c.title,
          questionCount: Number(c.questionCount),
        })),
      },
      userStats,
      activeExam,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
