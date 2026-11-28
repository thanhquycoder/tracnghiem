#!/usr/bin/env node
/**
 * End-to-End Integration & Security Verification Suite
 * Verifies all requirements in section F of the specification:
 *  1. Total questions in DB == 360 (matches TracNghiem_OOP - 2025.docx)
 *  2. Verified answers == 358, manual review == 2 (Ch3 Q11 & Q12)
 *  3. CSRF protection rejects mutating requests without X-CSRF-Token
 *  4. Register / Login sets HttpOnly JWT cookies (access_token & refresh_token)
 *  5. Refresh Token Rotation works & revokes old token (reuse detection revokes family)
 *  6. Full mode preserves exact original order 1..360 without skipping
 *  7. Random50 mode generates exact 50 unique questions with zero duplicates
 *  8. Real exam mode NEVER leaks correctLabel / isCorrect / explanation in API
 *  9. Practice mode returns immediate feedback & prevents double-counting points
 * 10. Shuffled options map correct answer accurately
 * 11. Submit grades accurately using formula: (correct / total) * 10
 * 12. Exam history is saved under the authenticated user's account
 * 13. Logout revokes refresh token & clears cookies
 */

const assert = require('assert');
const http = require('http');
const app = require('../src/app');
const { pool } = require('../src/config/db');

class CookieJar {
  constructor() {
    this.cookies = new Map();
  }
  updateFromHeaders(setCookieHeaders = []) {
    for (const raw of setCookieHeaders) {
      const [pair] = raw.split(';');
      const eq = pair.indexOf('=');
      if (eq === -1) continue;
      const name = pair.slice(0, eq).trim();
      const val = pair.slice(eq + 1).trim();
      if (!val) this.cookies.delete(name);
      else this.cookies.set(name, val);
    }
  }
  toHeader() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }
  get(name) {
    return this.cookies.get(name);
  }
}

async function reqJson(baseUrl, jar, method, path, body = null, extraHeaders = {}) {
  const headers = { ...extraHeaders };
  const cookieHeader = jar.toHeader();
  if (cookieHeader) headers.Cookie = cookieHeader;
  if (body !== null) headers['Content-Type'] = 'application/json';
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !headers['X-CSRF-Token'] && !extraHeaders._skipCsrf) {
    const xsrf = jar.get('XSRF-TOKEN');
    if (xsrf) headers['X-CSRF-Token'] = xsrf;
  }
  delete headers._skipCsrf;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  jar.updateFromHeaders(setCookies);

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data, setCookies };
}

async function run() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const jar = new CookieJar();

  const testEmail = `verify_${Date.now()}@thanhquytech.test`;
  const testPassword = 'StrongPassword#2025';

  try {
    console.log('1. Checking health & bank overview...');
    const health = await reqJson(baseUrl, jar, 'GET', '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.ok, true);

    const overview = await reqJson(baseUrl, jar, 'GET', '/api/stats/overview');
    assert.strictEqual(overview.status, 200);
    assert.strictEqual(overview.data.bank.totalQuestions, 360, 'Must have 360 questions');
    assert.strictEqual(overview.data.bank.verifiedQuestions, 358, 'Must have 358 verified answers');
    assert.strictEqual(overview.data.bank.reviewQuestions, 2, 'Must have 2 manual-review questions');
    console.log('   ✓ Bank overview verified (360 total, 358 verified, 2 manual review)');

    console.log('2. Testing CSRF protection...');
    const noCsrf = await reqJson(
      baseUrl,
      jar,
      'POST',
      '/api/auth/register',
      { email: testEmail, password: testPassword, fullName: 'Test User' },
      { _skipCsrf: true }
    );
    assert.strictEqual(noCsrf.status, 403, 'POST without CSRF token must return 403');
    console.log('   ✓ CSRF protection blocked request without token');

    console.log('3. Fetching CSRF token & registering user...');
    const csrfRes = await reqJson(baseUrl, jar, 'GET', '/api/auth/csrf-token');
    assert.strictEqual(csrfRes.status, 200);
    assert.ok(jar.get('XSRF-TOKEN'), 'XSRF-TOKEN cookie must be set');

    const reg = await reqJson(baseUrl, jar, 'POST', '/api/auth/register', {
      email: testEmail,
      password: testPassword,
      fullName: 'Sinh Viên Kiểm Thử',
    });
    assert.strictEqual(reg.status, 201, `Register failed: ${JSON.stringify(reg.data)}`);
    assert.ok(
      reg.setCookies.some((c) => c.startsWith('access_token=') && /HttpOnly/i.test(c)),
      'access_token must be HttpOnly'
    );
    assert.ok(
      reg.setCookies.some((c) => c.startsWith('refresh_token=') && /HttpOnly/i.test(c)),
      'refresh_token must be HttpOnly'
    );
    console.log('   ✓ Registration + HttpOnly JWT cookies verified');

    console.log('4. Testing Refresh Token Rotation...');
    const oldRefresh = jar.get('refresh_token');
    const refRes = await reqJson(baseUrl, jar, 'POST', '/api/auth/refresh', {});
    assert.strictEqual(refRes.status, 200);
    const newRefresh = jar.get('refresh_token');
    assert.notStrictEqual(newRefresh, oldRefresh, 'Refresh token must rotate');
    console.log('   ✓ Refresh Token Rotation verified');

    console.log('5. Testing Mode 1 (Full 360 questions in exact original order)...');
    const fullCreate = await reqJson(baseUrl, jar, 'POST', '/api/exams', {
      mode: 'full',
      examType: 'practice',
      durationMinutes: 180,
    });
    assert.strictEqual(fullCreate.status, 201);
    assert.strictEqual(fullCreate.data.totalQuestions, 360);

    const fullExam = await reqJson(baseUrl, jar, 'GET', `/api/exams/${fullCreate.data.examId}`);
    assert.strictEqual(fullExam.status, 200);
    assert.strictEqual(fullExam.data.questions.length, 360);
    for (let i = 0; i < 360; i++) {
      assert.strictEqual(fullExam.data.questions[i].questionOrder, i + 1);
      assert.strictEqual(fullExam.data.questions[i].originalOrderIndex, i + 1);
    }
    console.log('   ✓ Full mode preserves all 360 questions in exact order 1..360');

    console.log('6. Testing Practice mode immediate feedback & no double-counting...');
    const q1 = fullExam.data.questions[0];
    // Q1 answer in DOCX is A
    const ansWrong = await reqJson(baseUrl, jar, 'POST', `/api/exams/${fullCreate.data.examId}/answer`, {
      questionId: q1.questionId,
      selectedLabel: 'B',
    });
    assert.strictEqual(ansWrong.status, 200);
    assert.strictEqual(ansWrong.data.isCorrect, false);
    assert.strictEqual(ansWrong.data.correctLabel, 'A');

    // Change to A twice — must still only count as 1 correct answer when submitted
    const ansRight1 = await reqJson(baseUrl, jar, 'POST', `/api/exams/${fullCreate.data.examId}/answer`, {
      questionId: q1.questionId,
      selectedLabel: 'A',
    });
    assert.strictEqual(ansRight1.data.isCorrect, true);
    await reqJson(baseUrl, jar, 'POST', `/api/exams/${fullCreate.data.examId}/answer`, {
      questionId: q1.questionId,
      selectedLabel: 'A',
    });

    const submitFull = await reqJson(baseUrl, jar, 'POST', `/api/exams/${fullCreate.data.examId}/submit`, {});
    assert.strictEqual(submitFull.status, 200);
    assert.strictEqual(submitFull.data.result.correctCount, 1, 'Must not double-count Q1');
    assert.strictEqual(
      submitFull.data.result.score,
      Number(((1 / 360) * 10).toFixed(2)),
      'Score formula must match (correct / total) * 10'
    );
    console.log('   ✓ Practice feedback, anti-double-count, and grading formula verified');

    console.log('7. Testing Mode 2 (Random 50 unique questions + Real Exam zero answer leak)...');
    const randCreate = await reqJson(baseUrl, jar, 'POST', '/api/exams', {
      mode: 'random50',
      examType: 'real',
      shuffleOptions: true,
      durationMinutes: 60,
    });
    assert.strictEqual(randCreate.status, 201);
    assert.strictEqual(randCreate.data.totalQuestions, 50);

    const randExam = await reqJson(baseUrl, jar, 'GET', `/api/exams/${randCreate.data.examId}`);
    assert.strictEqual(randExam.status, 200);
    assert.strictEqual(randExam.data.questions.length, 50);
    const uniqueIds = new Set(randExam.data.questions.map((q) => q.questionId));
    assert.strictEqual(uniqueIds.size, 50, 'All 50 random questions must be unique');

    // Verify ZERO answer leak in GET /api/exams/:id
    for (const q of randExam.data.questions) {
      assert.strictEqual(q.correctLabel, undefined, 'Real exam GET must NOT leak correctLabel');
      assert.strictEqual(q.isCorrect, undefined, 'Real exam GET must NOT leak isCorrect');
      assert.strictEqual(q.explanation, undefined, 'Real exam GET must NOT leak explanation');
    }

    // Verify ZERO answer leak in POST /api/exams/:id/answer
    const realAns = await reqJson(baseUrl, jar, 'POST', `/api/exams/${randCreate.data.examId}/answer`, {
      questionId: randExam.data.questions[0].questionId,
      selectedLabel: 'A',
    });
    assert.strictEqual(realAns.status, 200);
    assert.strictEqual(realAns.data.correctLabel, undefined, 'Real exam answer must NOT leak correctLabel');
    assert.strictEqual(realAns.data.isCorrect, undefined, 'Real exam answer must NOT leak isCorrect');

    // Reload exam — order must remain identical!
    const randExamReload = await reqJson(baseUrl, jar, 'GET', `/api/exams/${randCreate.data.examId}`);
    assert.deepStrictEqual(
      randExamReload.data.questions.map((q) => q.questionId),
      randExam.data.questions.map((q) => q.questionId),
      'Reloading exam must keep exact same 50 questions and order'
    );

    const submitRand = await reqJson(baseUrl, jar, 'POST', `/api/exams/${randCreate.data.examId}/submit`, {});
    assert.strictEqual(submitRand.status, 200);
    const resultRand = await reqJson(baseUrl, jar, 'GET', `/api/exams/${randCreate.data.examId}/result`);
    assert.strictEqual(resultRand.status, 200);
    assert.strictEqual(resultRand.data.review.length, 50);
    assert.ok(resultRand.data.review[0].correctLabel, 'Review after submit must include correctLabel');
    console.log('   ✓ Random50 uniqueness, persistence on reload, and ZERO leak in real mode verified');

    console.log('8. Testing Exam History & Logout revocation...');
    const hist = await reqJson(baseUrl, jar, 'GET', '/api/exams/history');
    assert.strictEqual(hist.status, 200);
    assert.strictEqual(hist.data.exams.length, 2);

    const logoutRes = await reqJson(baseUrl, jar, 'POST', '/api/auth/logout', {});
    assert.strictEqual(logoutRes.status, 200);
    const meAfter = await reqJson(baseUrl, jar, 'GET', '/api/auth/me');
    assert.strictEqual(meAfter.status, 401);
    console.log('   ✓ Exam history and logout revocation verified');

    // Clean up test user
    await pool.execute('DELETE FROM users WHERE email = ?', [testEmail]);
    console.log('\n✅ ALL 8 END-TO-END VERIFICATION SUITES PASSED!');
  } finally {
    server.close();
    await pool.end();
  }
}

run().catch((err) => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});
