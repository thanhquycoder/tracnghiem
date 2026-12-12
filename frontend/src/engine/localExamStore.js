/**
 * 100% Client-Side Exam Engine for GitHub Pages (No Database / No Backend required)
 * - Loads all 360 verified questions from ./questions.json
 * - Supports Full (360), Random 50 (unique, optional A/B/C/D shuffle), Chapter/Part, and Wrong Questions Review modes
 * - Sticky-Wrong Rule: once a user answers a question wrong, it is added to the Wrong Questions Bank
 *   and remains marked wrong in the exam even if the user later clicks the correct option.
 * - Persists active exams, timer, answers, wrong questions bank, and history in localStorage
 */

const EXAMS_KEY = 'oop2025_static_exams_v1';
const WRONG_KEY = 'oop2025_wrong_questions_v1';
const DISPLAY_LABELS = ['A', 'B', 'C', 'D'];

let cachedBank = null;

function notifyWrongChange() {
  try {
    window.dispatchEvent(new CustomEvent('oop-wrong-updated'));
  } catch {
    // ignore in non-browser env
  }
}

export async function loadQuestionBank() {
  if (cachedBank) return cachedBank;
  const res = await fetch('./questions.json');
  if (!res.ok) {
    throw new Error('Không thể tải dữ liệu ngân hàng câu hỏi (questions.json).');
  }
  const data = await res.json();
  cachedBank = data;
  return data;
}

function readAllExams() {
  try {
    const raw = localStorage.getItem(EXAMS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAllExams(map) {
  try {
    localStorage.setItem(EXAMS_KEY, JSON.stringify(map));
  } catch {
    const entries = Object.entries(map)
      .sort((a, b) => new Date(b[1].startedAt) - new Date(a[1].startedAt))
      .slice(0, 25);
    localStorage.setItem(EXAMS_KEY, JSON.stringify(Object.fromEntries(entries)));
  }
}

/* ============================================================================
   WRONG QUESTIONS BANK (Sticky-Wrong Persistence)
   ============================================================================ */

function readWrongMap() {
  try {
    const raw = localStorage.getItem(WRONG_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeWrongMap(map) {
  localStorage.setItem(WRONG_KEY, JSON.stringify(map));
  notifyWrongChange();
}

export function recordWrongQuestion(questionId, selectedOriginalLabel = null) {
  const map = readWrongMap();
  const key = String(questionId);
  const prev = map[key] || {
    questionId: Number(questionId),
    wrongCount: 0,
    firstWrongAt: new Date().toISOString(),
  };
  map[key] = {
    ...prev,
    wrongCount: (prev.wrongCount || 0) + 1,
    lastWrongAt: new Date().toISOString(),
    lastSelectedOriginalLabel: selectedOriginalLabel || prev.lastSelectedOriginalLabel || null,
  };
  writeWrongMap(map);
}

export function getWrongQuestionsCount() {
  return Object.keys(readWrongMap()).length;
}

export async function getWrongQuestionsList() {
  const bank = await loadQuestionBank();
  const questionMap = new Map((bank.questions || []).map((q) => [q.id, q]));
  const wrongMap = readWrongMap();

  return Object.values(wrongMap)
    .map((entry) => {
      const q = questionMap.get(entry.questionId);
      if (!q) return null;
      return {
        ...entry,
        question: q,
      };
    })
    .filter(Boolean)
    .sort((a, b) => new Date(b.lastWrongAt) - new Date(a.lastWrongAt));
}

export function removeWrongQuestion(questionId) {
  const map = readWrongMap();
  delete map[String(questionId)];
  writeWrongMap(map);
}

export function clearAllWrongQuestions() {
  localStorage.removeItem(WRONG_KEY);
  notifyWrongChange();
}

/* ============================================================================
   EXAM HELPERS
   ============================================================================ */

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `exam_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function getOverviewStats() {
  const bank = await loadQuestionBank();
  const questions = bank.questions || [];

  const chapterMap = new Map();
  let verifiedQuestions = 0;
  let reviewQuestions = 0;
  let codeQuestions = 0;

  for (const q of questions) {
    if (q.needs_manual_review) reviewQuestions++;
    else verifiedQuestions++;
    if (q.has_code) codeQuestions++;
    const cur = chapterMap.get(q.chapter) || {
      chapter: q.chapter,
      title: q.chapter_title || `Chương ${q.chapter}`,
      questionCount: 0,
    };
    cur.questionCount++;
    chapterMap.set(q.chapter, cur);
  }

  const chapters = Array.from(chapterMap.values()).sort((a, b) => a.chapter - b.chapter);

  const allExams = Object.values(readAllExams()).sort(
    (a, b) => new Date(b.startedAt) - new Date(a.startedAt)
  );

  const completed = allExams.filter((e) => e.status !== 'in_progress' && e.result);
  const completedExams = completed.length;
  const averageScore =
    completedExams > 0
      ? Number(
          (
            completed.reduce((sum, e) => sum + Number(e.result.score || 0), 0) / completedExams
          ).toFixed(2)
        )
      : 0;
  const bestScore =
    completedExams > 0
      ? Math.max(...completed.map((e) => Number(e.result.score || 0)))
      : 0;
  const averageAccuracy =
    completedExams > 0
      ? Number(
          (
            completed.reduce((sum, e) => sum + Number(e.result.accuracyPercent || 0), 0) /
            completedExams
          ).toFixed(1)
        )
      : 0;

  const activeRaw = allExams.find((e) => e.status === 'in_progress') || null;
  let activeExam = null;
  if (activeRaw) {
    const remainingSeconds = Math.max(
      0,
      Math.floor((new Date(activeRaw.expiresAt).getTime() - Date.now()) / 1000)
    );
    if (remainingSeconds > 0) {
      activeExam = {
        id: activeRaw.id,
        mode: activeRaw.mode,
        examType: activeRaw.examType,
        totalQuestions: activeRaw.totalQuestions,
        remainingSeconds,
        label: activeRaw.label || null,
      };
    }
  }

  return {
    bank: {
      totalQuestions: questions.length,
      verifiedQuestions,
      reviewQuestions,
      codeQuestions,
      chapters,
    },
    userStats: {
      completedExams,
      averageScore,
      bestScore,
      averageAccuracy,
      wrongCount: getWrongQuestionsCount(),
    },
    activeExam,
  };
}

export async function createExam({
  mode,
  examType,
  shuffleQuestions = false,
  shuffleOptions = true,
  durationMinutes,
  chapters,
  questionIds,
  label,
}) {
  const bank = await loadQuestionBank();
  const allQuestions = bank.questions || [];

  let chosen = [];
  if (mode === 'full') {
    chosen = [...allQuestions].sort((a, b) => a.order_index - b.order_index);
    if (shuffleQuestions) {
      chosen = shuffleArray(chosen);
    }
  } else if (mode === 'chapter') {
    const set = new Set(chapters || []);
    chosen = allQuestions
      .filter((q) => set.has(q.chapter))
      .sort((a, b) => a.order_index - b.order_index);
    if (!chosen.length) {
      throw new Error('Không tìm thấy câu hỏi cho phần/chương đã chọn.');
    }
    if (shuffleQuestions) {
      chosen = shuffleArray(chosen);
    }
  } else if (mode === 'wrong') {
    const targetIds =
      Array.isArray(questionIds) && questionIds.length > 0
        ? new Set(questionIds.map(Number))
        : new Set(Object.values(readWrongMap()).map((w) => Number(w.questionId)));
    chosen = allQuestions
      .filter((q) => targetIds.has(q.id))
      .sort((a, b) => a.order_index - b.order_index);
    if (!chosen.length) {
      throw new Error('Hiện chưa có câu sai nào để làm lại.');
    }
    if (shuffleQuestions) {
      chosen = shuffleArray(chosen);
    }
  } else {
    // random50 (all chapters OR selected chapters)
    let eligible = allQuestions.filter((q) => !q.needs_manual_review);
    if (Array.isArray(chapters) && chapters.length > 0) {
      const set = new Set(chapters.map(Number));
      eligible = eligible.filter((q) => set.has(q.chapter));
    }
    if (eligible.length < 50) {
      throw new Error(
        `Các chương đã chọn chỉ có ${eligible.length} câu, cần tối thiểu 50 câu để tạo đề ngẫu nhiên 50 câu.`
      );
    }
    chosen = shuffleArray(eligible).slice(0, 50);
  }

  const shouldShuffleOpts =
    mode === 'random50' || (mode === 'chapter' && shuffleQuestions)
      ? Boolean(shuffleOptions)
      : false;
  const defaultMinutes =
    mode === 'random50'
      ? 60
      : mode === 'chapter' || mode === 'wrong'
      ? Math.max(15, Math.min(240, Math.ceil(chosen.length * 1.2)))
      : 180;
  const durationSeconds = (Number(durationMinutes) || defaultMinutes) * 60;

  const now = Date.now();
  const examId = generateId();

  const items = chosen.map((q, idx) => ({
    questionId: q.id,
    questionOrder: idx + 1,
    optionOrder: shouldShuffleOpts ? shuffleArray(DISPLAY_LABELS) : [...DISPLAY_LABELS],
  }));

  const examRecord = {
    id: examId,
    mode,
    examType,
    label: label || (mode === 'wrong' ? `Ôn tập câu sai (${items.length} câu)` : null),
    shuffleOptions: shouldShuffleOpts,
    totalQuestions: items.length,
    durationSeconds,
    startedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + durationSeconds * 1000).toISOString(),
    submittedAt: null,
    status: 'in_progress',
    items,
    answers: {}, // { [questionId]: { selectedLabel, isCorrect, everWrong, firstWrongLabel } }
    result: null,
  };

  const all = readAllExams();
  all[examId] = examRecord;
  writeAllExams(all);

  return { examId };
}

function hydrateQuestions(examRecord, questionMap, revealAll = false) {
  const isPractice = examRecord.examType === 'practice';

  return examRecord.items.map((item) => {
    const q = questionMap.get(item.questionId);
    const saved = examRecord.answers[item.questionId] || null;
    const origMap = {};
    for (const o of q?.options || []) {
      origMap[o.label] = o.content;
    }

    let correctDisplayLabel = null;
    const options = item.optionOrder.map((origLabel, i) => {
      const displayLabel = DISPLAY_LABELS[i];
      if (q?.correct_answer && origLabel === q.correct_answer) {
        correctDisplayLabel = displayLabel;
      }
      return {
        label: displayLabel,
        content: origMap[origLabel] || '',
      };
    });

    const canReveal = revealAll || (isPractice && Boolean(saved?.selectedLabel));

    const resultItem = {
      questionId: item.questionId,
      questionOrder: item.questionOrder,
      originalOrderIndex: q?.order_index || item.questionOrder,
      chapter: q?.chapter || 1,
      chapterTitle: q?.chapter_title || 'Chương 1',
      chapterQuestionNumber: q?.chapter_question_number || item.questionOrder,
      content: q?.content || '',
      hasCode: Boolean(q?.has_code),
      needsManualReview: Boolean(q?.needs_manual_review),
      options,
      selectedLabel: saved?.selectedLabel || null,
    };

    if (canReveal) {
      resultItem.correctLabel = correctDisplayLabel;
      resultItem.everWrong = Boolean(saved?.everWrong);
      resultItem.firstWrongLabel = saved?.firstWrongLabel || null;
      // Sticky-wrong: if the user ever answered this question wrong in this exam,
      // it remains marked wrong (isCorrect = false) even if they later click the right option!
      resultItem.isCorrect = saved?.everWrong
        ? false
        : saved && saved.isCorrect !== undefined
        ? saved.isCorrect
        : null;
      resultItem.explanation = q?.explanation || null;
    }

    return resultItem;
  });
}

export async function getExamById(examId) {
  const bank = await loadQuestionBank();
  const questionMap = new Map((bank.questions || []).map((q) => [q.id, q]));

  const all = readAllExams();
  const exam = all[examId];
  if (!exam) {
    throw new Error('Không tìm thấy bài thi này trên trình duyệt.');
  }

  let remainingSeconds = Math.max(
    0,
    Math.floor((new Date(exam.expiresAt).getTime() - Date.now()) / 1000)
  );

  if (exam.status === 'in_progress' && remainingSeconds <= 0) {
    await submitExam(examId, true);
    const updated = readAllExams()[examId];
    return {
      exam: { ...updated, remainingSeconds: 0 },
      questions: hydrateQuestions(updated, questionMap, true),
    };
  }

  return {
    exam: {
      id: exam.id,
      mode: exam.mode,
      examType: exam.examType,
      label: exam.label || null,
      shuffleOptions: exam.shuffleOptions,
      totalQuestions: exam.totalQuestions,
      durationSeconds: exam.durationSeconds,
      remainingSeconds,
      startedAt: exam.startedAt,
      expiresAt: exam.expiresAt,
      submittedAt: exam.submittedAt,
      status: exam.status,
    },
    questions: hydrateQuestions(exam, questionMap, exam.status !== 'in_progress'),
  };
}

export async function saveExamAnswer(examId, questionId, selectedLabel) {
  const bank = await loadQuestionBank();
  const questionMap = new Map((bank.questions || []).map((q) => [q.id, q]));

  const all = readAllExams();
  const exam = all[examId];
  if (!exam) throw new Error('Không tìm thấy bài thi.');
  if (exam.status !== 'in_progress') {
    const err = new Error('Bài thi đã kết thúc.');
    err.code = 'EXAM_ENDED';
    throw err;
  }

  const remainingSeconds = Math.max(
    0,
    Math.floor((new Date(exam.expiresAt).getTime() - Date.now()) / 1000)
  );
  if (remainingSeconds <= 0) {
    await submitExam(examId, true);
    const err = new Error('Hết thời gian làm bài.');
    err.code = 'EXAM_EXPIRED';
    throw err;
  }

  const item = exam.items.find((i) => i.questionId === questionId);
  const q = questionMap.get(questionId);
  if (!item || !q) throw new Error('Câu hỏi không hợp lệ.');

  const displayIdx = DISPLAY_LABELS.indexOf(selectedLabel);
  const origSelected = item.optionOrder[displayIdx];
  const correctDisplayIdx = q.correct_answer
    ? item.optionOrder.indexOf(q.correct_answer)
    : -1;
  const correctDisplayLabel =
    correctDisplayIdx >= 0 ? DISPLAY_LABELS[correctDisplayIdx] : null;

  const currentSelectionCorrect =
    q.needs_manual_review || !q.correct_answer
      ? null
      : origSelected === q.correct_answer;

  const prev = exam.answers[questionId] || {};

  // Sticky-Wrong logic in practice mode:
  // Once answered wrong, it is permanently recorded in the Wrong Questions Bank
  // and stays marked wrong (everWrong = true, isCorrect = false) even if re-clicked right!
  let everWrong = Boolean(prev.everWrong);
  let firstWrongLabel = prev.firstWrongLabel || null;

  if (exam.examType === 'practice' && currentSelectionCorrect === false) {
    everWrong = true;
    if (!firstWrongLabel) {
      firstWrongLabel = selectedLabel;
    }
    recordWrongQuestion(questionId, origSelected);
  }

  const effectiveIsCorrect = everWrong ? false : currentSelectionCorrect;

  exam.answers[questionId] = {
    selectedLabel,
    isCorrect: effectiveIsCorrect,
    everWrong,
    firstWrongLabel,
  };
  all[examId] = exam;
  writeAllExams(all);

  if (exam.examType === 'real') {
    return { saved: true, questionId, selectedLabel, remainingSeconds };
  }

  return {
    saved: true,
    questionId,
    selectedLabel,
    correctLabel: correctDisplayLabel,
    isCorrect: effectiveIsCorrect,
    everWrong,
    firstWrongLabel,
    needsManualReview: Boolean(q.needs_manual_review),
    explanation: q.explanation || null,
    remainingSeconds,
  };
}

export async function submitExam(examId, expired = false) {
  const bank = await loadQuestionBank();
  const questionMap = new Map((bank.questions || []).map((q) => [q.id, q]));

  const all = readAllExams();
  const exam = all[examId];
  if (!exam) throw new Error('Không tìm thấy bài thi.');

  if (exam.status !== 'in_progress' && exam.result) {
    return { examId, status: exam.status, result: exam.result };
  }

  const totalQuestions = exam.items.length;
  let gradedQuestions = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  for (const item of exam.items) {
    const q = questionMap.get(item.questionId);
    const ans = exam.answers[item.questionId];
    if (!ans || !ans.selectedLabel) {
      unansweredCount++;
      if (!q?.needs_manual_review) gradedQuestions++;
    } else if (q?.needs_manual_review || !q?.correct_answer) {
      ans.isCorrect = null;
    } else {
      gradedQuestions++;
      const origSelected = item.optionOrder[DISPLAY_LABELS.indexOf(ans.selectedLabel)];
      // Sticky-wrong: if everWrong is true, it STILL counts as wrong even if changed to correct!
      const isRight = ans.everWrong ? false : origSelected === q.correct_answer;
      ans.isCorrect = isRight;
      if (isRight) {
        correctCount++;
      } else {
        wrongCount++;
        if (exam.examType === 'real') {
          recordWrongQuestion(item.questionId, origSelected);
        }
      }
    }
  }

  const score =
    totalQuestions > 0 ? Number(((correctCount / totalQuestions) * 10).toFixed(2)) : 0;
  const accuracyPercent =
    totalQuestions > 0 ? Number(((correctCount / totalQuestions) * 100).toFixed(2)) : 0;
  const durationUsedSeconds = Math.min(
    exam.durationSeconds,
    Math.max(0, Math.floor((Date.now() - new Date(exam.startedAt).getTime()) / 1000))
  );

  exam.status = expired ? 'expired' : 'submitted';
  exam.submittedAt = new Date().toISOString();
  exam.result = {
    totalQuestions,
    gradedQuestions,
    correctCount,
    wrongCount,
    unansweredCount,
    score,
    accuracyPercent,
    durationUsedSeconds,
    completedAt: exam.submittedAt,
  };

  all[examId] = exam;
  writeAllExams(all);

  return { examId, status: exam.status, result: exam.result };
}

export async function getExamResult(examId) {
  const bank = await loadQuestionBank();
  const questionMap = new Map((bank.questions || []).map((q) => [q.id, q]));

  const all = readAllExams();
  let exam = all[examId];
  if (!exam) throw new Error('Không tìm thấy kết quả bài thi.');

  if (exam.status === 'in_progress') {
    await submitExam(examId, false);
    exam = readAllExams()[examId];
  }

  return {
    exam: {
      id: exam.id,
      mode: exam.mode,
      examType: exam.examType,
      label: exam.label || null,
      totalQuestions: exam.totalQuestions,
      durationSeconds: exam.durationSeconds,
      startedAt: exam.startedAt,
      submittedAt: exam.submittedAt,
      status: exam.status,
    },
    result: exam.result,
    review: hydrateQuestions(exam, questionMap, true),
  };
}

export function getExamHistory() {
  const all = Object.values(readAllExams()).sort(
    (a, b) => new Date(b.startedAt) - new Date(a.startedAt)
  );
  return all.map((e) => ({
    id: e.id,
    mode: e.mode,
    examType: e.examType,
    label: e.label || null,
    totalQuestions: e.totalQuestions,
    startedAt: e.startedAt,
    status: e.status,
    correctCount: e.result?.correctCount ?? null,
    score: e.result?.score ?? null,
    accuracyPercent: e.result?.accuracyPercent ?? null,
  }));
}

export function deleteExamHistoryItem(examId) {
  const all = readAllExams();
  delete all[examId];
  writeAllExams(all);
}

export function clearAllExamHistory() {
  localStorage.removeItem(EXAMS_KEY);
}
