(function () {
  'use strict';

  const SESSION_VERSION = 1;

  function shuffleInPlace(items) {
    for (let index = items.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [items[index], items[other]] = [items[other], items[index]];
    }
  }

  function createSession(bank, {
    count,
    shuffle = false,
    ids,
    mode = 'practice',
    durationMinutes = 0,
  } = {}, now = Date.now()) {
    const eligibleIds = ids ? new Set(ids) : null;
    const questionIds = bank
      .filter(question => !eligibleIds || eligibleIds.has(question.id))
      .map(question => question.id);

    if (count !== undefined && (!Number.isInteger(count) || count < 1)) {
      throw new RangeError('Số câu hỏi phải là số nguyên dương.');
    }
    if (!questionIds.length) {
      throw new RangeError('Bộ đề cần có ít nhất một câu hỏi.');
    }
    if (mode !== 'practice' && mode !== 'exam') {
      throw new RangeError('Chế độ làm bài không hợp lệ.');
    }
    if (!Number.isFinite(durationMinutes) || durationMinutes < 0) {
      throw new RangeError('Thời gian làm bài không hợp lệ.');
    }

    if (shuffle) shuffleInPlace(questionIds);
    const selectedIds = questionIds.slice(0, count ?? questionIds.length);

    return {
      version: SESSION_VERSION,
      ids: selectedIds,
      answers: Array(selectedIds.length).fill(null),
      index: 0,
      mode,
      deadline: durationMinutes > 0 ? now + durationMinutes * 60_000 : null,
      finished: false,
    };
  }

  function getQuestions(bank, session) {
    const byId = new Map(bank.map(question => [question.id, question]));
    return Array.from(session.ids, id => byId.get(id));
  }

  function restoreSession(bank, stored) {
    if (
      !stored || stored.version !== SESSION_VERSION ||
      !Array.isArray(stored.ids) || !stored.ids.length ||
      new Set(stored.ids).size !== stored.ids.length ||
      !Array.isArray(stored.answers) || stored.answers.length !== stored.ids.length ||
      !Number.isInteger(stored.index) || stored.index < 0 || stored.index >= stored.ids.length ||
      (stored.mode !== 'practice' && stored.mode !== 'exam') ||
      (stored.deadline !== null && (!Number.isFinite(stored.deadline) || stored.deadline <= 0)) ||
      typeof stored.finished !== 'boolean'
    ) {
      return null;
    }

    const questions = getQuestions(bank, stored);
    const answersValid = questions.every((question, index) => {
      const answer = stored.answers[index];
      return question && (answer === null ||
        (Number.isInteger(answer) && answer >= 0 && answer < question.options.length));
    });
    return answersValid ? { ...stored, ids: [...stored.ids], answers: [...stored.answers] } : null;
  }

  // Adapted from Question.checkAnswer in RaminMikayilov/quiz-app.
  function checkAnswer(question, answer) {
    return answer === question.correctIndex;
  }

  function score(bank, session) {
    let correct = 0;
    const wrongIds = [];
    const emptyIds = [];
    const questions = getQuestions(bank, session);

    questions.forEach((question, index) => {
      const answer = session.answers[index];
      if (answer === null) {
        emptyIds.push(question.id);
      } else if (checkAnswer(question, answer)) {
        correct++;
      } else {
        wrongIds.push(question.id);
      }
    });

    return {
      correct,
      wrong: wrongIds.length,
      empty: emptyIds.length,
      total: questions.length,
      wrongIds,
      emptyIds,
      percent: Math.round(100 * correct / questions.length),
    };
  }

  function remainingSeconds(session, now = Date.now()) {
    return session.deadline === null ? null : Math.max(0, Math.ceil((session.deadline - now) / 1000));
  }

  globalThis.QuizCore = Object.freeze({ createSession, getQuestions, restoreSession, checkAnswer, score, remainingSeconds });
})();
