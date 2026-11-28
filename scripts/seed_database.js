#!/usr/bin/env node
/**
 * Idempotent MySQL seeder for OOP Trắc Nghiệm 2025.
 * Reads ../questions.json and upserts all questions + answers into MySQL
 * using prepared statements, so question data can be re-imported anytime
 * without changing application code.
 */

const fs = require('fs');
const path = require('path');

// Load env from backend/.env or root .env
const dotenvPath = fs.existsSync(path.resolve(__dirname, '../backend/.env'))
  ? path.resolve(__dirname, '../backend/.env')
  : path.resolve(__dirname, '../.env');

require(path.resolve(__dirname, '../backend/node_modules/dotenv')).config({ path: dotenvPath });
const mysql = require(path.resolve(__dirname, '../backend/node_modules/mysql2/promise'));

async function seed() {
  const jsonPath = path.resolve(__dirname, '../questions.json');
  const schemaPath = path.resolve(__dirname, '../database/schema.sql');

  if (!fs.existsSync(jsonPath)) {
    throw new Error(`questions.json not found at ${jsonPath}. Run scripts/extract_questions.py first.`);
  }

  const payload = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  const questions = payload.questions || [];
  if (!questions.length) {
    throw new Error('questions.json contains 0 questions.');
  }

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  try {
    // 1. Ensure schema exists
    const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
    await conn.query(schemaSql);

    const dbName = process.env.DB_NAME || 'oop_tracnghiem';
    await conn.query(`USE \`${dbName}\``);

    await conn.beginTransaction();

    let insertedQuestions = 0;
    let insertedAnswers = 0;

    const upsertQuestionSql = `
      INSERT INTO questions (
        id, order_index, chapter, chapter_title, chapter_question_number,
        content, has_code, needs_manual_review, explanation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        order_index = VALUES(order_index),
        chapter = VALUES(chapter),
        chapter_title = VALUES(chapter_title),
        chapter_question_number = VALUES(chapter_question_number),
        content = VALUES(content),
        has_code = VALUES(has_code),
        needs_manual_review = VALUES(needs_manual_review),
        explanation = VALUES(explanation)
    `;

    const upsertAnswerSql = `
      INSERT INTO answers (question_id, label, content, is_correct)
      VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        content = VALUES(content),
        is_correct = VALUES(is_correct)
    `;

    for (const q of questions) {
      await conn.execute(upsertQuestionSql, [
        q.id,
        q.order_index,
        q.chapter,
        q.chapter_title,
        q.chapter_question_number,
        q.content,
        q.has_code ? 1 : 0,
        q.needs_manual_review ? 1 : 0,
        q.explanation || null,
      ]);
      insertedQuestions++;

      for (const opt of q.options) {
        const isCorrect = q.correct_answer && opt.label === q.correct_answer ? 1 : 0;
        await conn.execute(upsertAnswerSql, [
          q.id,
          opt.label,
          opt.content,
          isCorrect,
        ]);
        insertedAnswers++;
      }
    }

    await conn.commit();

    const [[qCount]] = await conn.execute('SELECT COUNT(*) AS cnt FROM questions');
    const [[aCount]] = await conn.execute('SELECT COUNT(*) AS cnt FROM answers');
    const [[verifiedCount]] = await conn.execute(
      'SELECT COUNT(DISTINCT question_id) AS cnt FROM answers WHERE is_correct = 1'
    );
    const [[reviewCount]] = await conn.execute(
      'SELECT COUNT(*) AS cnt FROM questions WHERE needs_manual_review = 1'
    );

    console.log('=== DATABASE SEED COMPLETE ===');
    console.log(`Processed questions : ${insertedQuestions}`);
    console.log(`Processed answers   : ${insertedAnswers}`);
    console.log(`DB questions total  : ${qCount.cnt}`);
    console.log(`DB answers total    : ${aCount.cnt}`);
    console.log(`DB verified answers : ${verifiedCount.cnt}`);
    console.log(`DB manual review    : ${reviewCount.cnt}`);
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    await conn.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
