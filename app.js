(() => {
  'use strict';

  const bank = globalThis.QUESTION_BANK;
  const core = globalThis.QuizCore;
  const storageKey = 'on-quan-ly.session.v1';
  const pageSize = 12;
  const letters = 'ABCDE';
  const byId = id => document.getElementById(id);
  const views = ['home', 'bank', 'quiz', 'results'];
  const routes = { '#on-tap': 'home', '#ngan-hang': 'bank', '#bai-lam': 'quiz', '#ket-qua': 'results' };
  const form = byId('setup-form');
  const dialog = byId('confirm-dialog');
  const presenceBase = getPresenceBase();
  const presenceUrl = presenceBase ? new URL('api/presence', presenceBase) : null;

  let session = readSession();
  let questions = session ? core.getQuestions(bank, session) : [];
  let currentView;
  let bankPage = 0;
  let confirmAction;
  let toastTimer;
  let lastTimeText;
  let presenceId;
  let presenceTimer;

  const scopeRanges = [];
  const lastSourceNumber = Math.max(...bank.map(question => question.sourceNumber));
  for (let start = 1; start <= lastSourceNumber; start += 50) {
    scopeRanges.push([start, Math.min(start + 49, lastSourceNumber)]);
  }

  function readSession() {
    try {
      const saved = core.restoreSession(bank, JSON.parse(localStorage.getItem(storageKey)));
      if (saved?.nickname) saved.nickname = normalizeNickname(saved.nickname);
      return saved;
    } catch {
      return null;
    }
  }

  function saveSession() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(session));
    } catch {
      // Continue the session in memory when browser storage is unavailable.
    }
  }

  function getPresenceBase() {
    if (location.protocol === 'file:' || !globalThis.PRESENT_QUIZ_API || !globalThis.crypto?.randomUUID) return null;
    try {
      const base = new URL(globalThis.PRESENT_QUIZ_API);
      const localHttp = base.protocol === 'http:' && base.hostname === 'localhost' && location.hostname === 'localhost';
      if (base.protocol !== 'https:' && !localHttp) return null;
      base.pathname = `${base.pathname.replace(/\/$/, '')}/`;
      return base;
    } catch {
      return null;
    }
  }

  function normalizeNickname(value) {
    if (typeof value !== 'string') return '';
    return [...value.normalize('NFC').replace(/\s+/gu, ' ').trim()].slice(0, 32).join('');
  }

  function postPresence(data) {
    // A lightweight cross-origin signal. Expiry on the server covers interrupted connections.
    fetch(presenceUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(data),
      credentials: 'omit',
      keepalive: true,
      referrerPolicy: 'no-referrer',
    }).catch(() => {});
  }

  function stopPresence() {
    if (!presenceId) return;
    const id = presenceId;
    presenceId = undefined;
    clearInterval(presenceTimer);
    postPresence({ id, action: 'leave' });
  }

  function syncPresence() {
    const nickname = session?.nickname;
    const sharing = Boolean(presenceUrl && currentView === 'quiz' && nickname && !session.finished);
    byId('presence-notice').hidden = !sharing;
    byId('presence-name').textContent = sharing ? nickname : '';

    if (!sharing || document.visibilityState !== 'visible') {
      stopPresence();
      return;
    }
    if (presenceId) return;

    presenceId = crypto.randomUUID();
    const report = () => postPresence({ id: presenceId, nickname, mode: session.mode });
    report();
    presenceTimer = setInterval(report, 25_000);
  }

  function makeElement(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function fillScope(select) {
    select.add(new Option('Toàn bộ tài liệu', 'all'));
    scopeRanges.forEach(([start, end], index) => select.add(new Option(`Câu ${start}–${end}`, index)));
  }

  function scopedQuestions(value) {
    if (value === 'all') return bank;
    const [start, end] = scopeRanges[Number(value)];
    return bank.filter(question => question.sourceNumber >= start && question.sourceNumber <= end);
  }

  function updateCounts() {
    const select = byId('question-count');
    const previous = select.value || '20';
    const total = scopedQuestions(byId('scope').value).length;
    const sizes = [5, 10, 20, 30, 50].filter(size => size < total);
    select.replaceChildren(...sizes.map(size => new Option(`${size} câu`, size)));
    select.add(new Option(`Tất cả (${total} câu)`, 'all'));
    select.value = sizes.includes(Number(previous)) ? previous : 'all';
  }

  function updateMode() {
    byId('duration-field').hidden = form.elements.mode.value !== 'exam';
  }

  function navigate(hash) {
    if (location.hash !== hash) {
      location.hash = hash;
    } else {
      renderRoute();
    }
  }

  function renderRoute() {
    const previousView = currentView;
    currentView = routes[location.hash] || 'home';
    if (!session && (currentView === 'quiz' || currentView === 'results')) {
      currentView = 'home';
      history.replaceState(null, '', '#on-tap');
    } else if (currentView === 'quiz' || currentView === 'results') {
      if (!session.finished && core.remainingSeconds(session) === 0) finish(true, false);
      currentView = session.finished ? 'results' : 'quiz';
      history.replaceState(null, '', session.finished ? '#ket-qua' : '#bai-lam');
    }

    for (const view of views) byId(`${view}-view`).hidden = view !== currentView;
    byId('home-link').setAttribute('aria-current', currentView === 'bank' ? 'false' : 'page');
    byId('bank-link').setAttribute('aria-current', currentView === 'bank' ? 'page' : 'false');

    if (currentView === 'home') renderResume();
    if (currentView === 'bank') renderBank();
    if (currentView === 'quiz') renderQuiz();
    if (currentView === 'results') renderResults();
    syncPresence();

    if (previousView !== currentView) {
      window.scrollTo(0, 0);
      if (previousView) {
        const headingId = { home: 'hero-title', bank: 'bank-title', quiz: 'question-title', results: 'results-title' }[currentView];
        byId(headingId).focus({ preventScroll: true });
      }
    }
  }

  function renderResume() {
    byId('resume-card').hidden = !session;
    if (!session) return;

    const answered = session.answers.filter(answer => answer !== null).length;
    const modeName = session.mode === 'exam' ? 'Thi thử' : 'Luyện tập';
    byId('resume-summary').textContent = `${modeName} · Đã trả lời ${answered}/${questions.length} câu`;
    byId('resume').textContent = session.finished ? 'Xem kết quả →' : 'Tiếp tục →';
  }

  function start(config, nickname = '') {
    stopPresence();
    session = core.createSession(bank, config);
    if (nickname) session.nickname = nickname;
    byId('quiz-nickname').value = '';
    questions = core.getQuestions(bank, session);
    byId('review-missed').checked = true;
    lastTimeText = undefined;
    saveSession();
    navigate('#bai-lam');
  }

  function requestConfirmation(title, text, actionText, action) {
    confirmAction = action;
    byId('confirm-title').textContent = title;
    byId('confirm-text').textContent = text;
    byId('confirm-action').textContent = actionText;
    dialog.returnValue = '';
    dialog.showModal();
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
    return `${minutes}:${(seconds % 60).toString().padStart(2, '0')}`;
  }

  function updateTimer() {
    if (!session || session.finished || session.deadline === null) return;
    const remaining = core.remainingSeconds(session);
    if (remaining === 0) {
      finish(true, currentView === 'quiz');
      return;
    }
    if (currentView === 'quiz' && lastTimeText !== remaining) {
      byId('time-value').textContent = formatTime(remaining);
      byId('timer').classList.toggle('urgent', remaining <= 60);
      lastTimeText = remaining;
    }
  }

  function showQuestion() {
    const question = questions[session.index];
    const answer = session.answers[session.index];
    const locked = session.mode === 'practice' && answer !== null;
    byId('question-title').textContent = question.question;
    byId('options').replaceChildren(...question.options.map((optionText, index) => {
      const option = makeElement('button', 'option');
      option.type = 'button';
      option.dataset.choice = index;
      option.setAttribute('aria-pressed', String(index === answer));
      if (locked) option.setAttribute('aria-disabled', 'true');

      const letter = makeElement('span', 'option-letter', letters[index]);
      const label = makeElement('span', 'option-text', optionText);
      option.append(letter, label);

      // Immediate right/wrong feedback adapted from RaminMikayilov/quiz-app.
      if (locked && core.checkAnswer(question, index)) {
        option.classList.add('correct');
        option.append(makeElement('span', 'option-status', 'Đáp án đúng'));
      } else if (locked && index === answer) {
        option.classList.add('incorrect');
        option.append(makeElement('span', 'option-status', 'Bạn chọn'));
      } else if (index === answer) {
        option.classList.add('selected');
      }
      return option;
    }));

    const feedback = byId('feedback');
    feedback.hidden = !locked;
    feedback.className = 'feedback';
    feedback.textContent = '';
    if (locked) {
      const isCorrect = core.checkAnswer(question, answer);
      feedback.classList.add(isCorrect ? 'correct' : 'incorrect');
      feedback.textContent = isCorrect ? 'Bạn trả lời đúng.' : `Đáp án đúng là ${letters[question.correctIndex]}.`;
    }
  }

  function updateQuizNavigation() {
    const total = questions.length;
    const answered = session.answers.filter(answer => answer !== null).length;
    byId('progress-label').textContent = `Câu ${session.index + 1} / ${total}`;
    byId('progress-summary').textContent = `Đã trả lời ${answered}/${total}`;
    byId('progress').max = total;
    byId('progress').value = answered;
    byId('prev').disabled = session.index === 0;
    byId('next').textContent = session.index === total - 1 ? 'Nộp bài →' : 'Câu tiếp →';

    const map = byId('question-map');
    if (map.children.length !== total) {
      map.replaceChildren(...questions.map((_, index) => {
        const button = makeElement('button', 'map-cell', index + 1);
        button.type = 'button';
        button.dataset.index = index;
        return button;
      }));
    }
    Array.from(map.children).forEach((button, index) => {
      const answer = session.answers[index];
      const answered = answer !== null;
      const active = index === session.index;
      const visibleResult = session.mode === 'practice' && answered;
      const right = visibleResult && core.checkAnswer(questions[index], answer);
      button.classList.toggle('current', active);
      button.classList.toggle('answered', answered);
      button.classList.toggle('correct', right);
      button.classList.toggle('incorrect', visibleResult && !right);
      button.setAttribute('aria-current', active ? 'step' : 'false');
      button.setAttribute('aria-label', `Câu ${index + 1}, ${answered ? 'đã trả lời' : 'chưa trả lời'}`);
    });
  }

  function renderQuiz() {
    byId('quiz-title').textContent = session.mode === 'exam' ? 'Thi thử' : 'Luyện tập';
    byId('timer').hidden = session.deadline === null;
    updateTimer();
    showQuestion();
    updateQuizNavigation();
  }

  function moveQuestion(index) {
    if (session.finished || index < 0 || index >= questions.length) return;
    session.index = index;
    saveSession();
    showQuestion();
    updateQuizNavigation();
    byId('question-title').focus();
  }

  function choose(index) {
    if (session.finished || index < 0 || index >= questions[session.index].options.length) return;
    if (core.remainingSeconds(session) === 0) {
      finish(true, true);
      return;
    }
    if (session.mode === 'practice' && session.answers[session.index] !== null) return;

    session.answers[session.index] = index;
    saveSession();
    showQuestion();
    updateQuizNavigation();
    byId('options').children[index].focus({ preventScroll: true });
  }

  function finish(timedOut, showResult) {
    if (session.finished) return;
    session.finished = true;
    session.timedOut = timedOut;
    delete session.nickname;
    syncPresence();
    saveSession();
    if (dialog.open) {
      confirmAction = null;
      dialog.close('cancel');
    }
    if (showResult) navigate('#ket-qua');
    if (currentView === 'home') renderResume();
  }

  function submit() {
    if (session.finished) return;
    if (core.remainingSeconds(session) === 0) {
      finish(true, true);
      return;
    }
    const empty = session.answers.filter(answer => answer === null).length;
    if (empty) {
      requestConfirmation('Nộp bài?', `Bạn còn ${empty} câu chưa trả lời.`, 'Nộp bài', () => finish(false, true));
    } else {
      finish(false, true);
    }
  }

  function questionDetails(question, number, answer) {
    const details = makeElement('details', 'question-details');
    const summary = makeElement('summary');
    const label = makeElement('span', 'detail-number', `Câu ${number}`);
    if (answer !== undefined) {
      const right = core.checkAnswer(question, answer);
      label.classList.add(right ? 'correct' : answer === null ? 'unanswered' : 'incorrect');
      label.textContent += right ? ' · Đúng' : answer === null ? ' · Bỏ trống' : ' · Sai';
    }
    summary.append(label, makeElement('span', 'detail-title', question.question));
    const options = makeElement('ol', 'detail-options');
    options.type = 'A';
    question.options.forEach((text, index) => {
      const item = makeElement('li', '', text);
      if (core.checkAnswer(question, index)) {
        item.className = 'correct';
        item.append(makeElement('span', 'detail-status', 'Đáp án đúng'));
      } else if (index === answer) {
        item.className = 'incorrect';
        item.append(makeElement('span', 'detail-status', 'Bạn chọn'));
      }
      options.append(item);
    });
    details.append(summary, options);
    return details;
  }

  function normalize(text) {
    return text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd').trim();
  }

  const searchIndex = new Map(bank.map(question => [question.id, normalize([question.question, ...question.options].join(' '))]));

  function renderBank() {
    const query = normalize(byId('bank-search').value);
    const numberMatch = /^(?:cau\s*)?(\d+)$/.exec(query);
    const selected = scopedQuestions(byId('bank-scope').value);
    const matches = selected.filter(question => numberMatch
      ? question.sourceNumber === Number(numberMatch[1])
      : searchIndex.get(question.id).includes(query));
    const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
    bankPage = Math.min(bankPage, pageCount - 1);

    byId('bank-match').textContent = `${matches.length} câu hỏi`;
    const page = matches.slice(bankPage * pageSize, (bankPage + 1) * pageSize);
    byId('bank-list').replaceChildren(...(page.length
      ? page.map(question => questionDetails(question, question.sourceNumber))
      : [makeElement('p', 'empty-state panel', 'Không tìm thấy câu hỏi phù hợp.')]));
    byId('bank-pagination').hidden = pageCount <= 1;
    byId('bank-prev').disabled = bankPage === 0;
    byId('bank-next').disabled = bankPage >= pageCount - 1;
    byId('bank-page').textContent = `Trang ${bankPage + 1} / ${pageCount}`;
  }

  function renderReview() {
    const missedOnly = byId('review-missed').checked;
    const entries = questions.flatMap((question, index) => {
      const answer = session.answers[index];
      if (missedOnly && core.checkAnswer(question, answer)) return [];
      return [questionDetails(question, index + 1, answer)];
    });
    byId('review-list').replaceChildren(...(entries.length
      ? entries : [makeElement('p', 'empty-state panel', 'Bạn đã trả lời đúng tất cả câu hỏi.')]));
  }

  function renderResults() {
    const result = core.score(bank, session);
    byId('results-note').textContent = session.timedOut ? 'Hết giờ. Bài làm đã được nộp tự động.' : 'Bài làm đã được chấm.';
    byId('result-score').textContent = `${result.percent}%`;
    byId('result-total').textContent = `${result.correct}/${result.total} câu đúng`;
    byId('result-correct').textContent = result.correct;
    byId('result-wrong').textContent = result.wrong;
    byId('result-empty').textContent = result.empty;
    byId('retry').hidden = result.wrong + result.empty === 0;
    renderReview();
  }

  async function share() {
    const url = new URL('./', location.href).href;
    if (location.protocol === 'file:') {
      showToast('Mở trang trực tuyến để sao chép đường dẫn chia sẻ.');
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('Đã sao chép đường dẫn.');
    } catch {
      window.prompt('Sao chép đường dẫn để chia sẻ', url);
    }
  }

  function showToast(message) {
    const toast = byId('toast');
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 3000);
  }

  document.querySelector('.skip').addEventListener('click', event => {
    event.preventDefault();
    byId('main').focus();
  });
  byId('bank-size').textContent = bank.length;
  byId('nickname-field').hidden = !presenceUrl;
  if (presenceBase) {
    const dashboard = byId('presence-dashboard');
    dashboard.href = presenceBase.href;
    dashboard.hidden = false;
  }
  byId('hide-nickname').addEventListener('click', () => {
    delete session.nickname;
    saveSession();
    syncPresence();
    byId('question-title').focus({ preventScroll: true });
    showToast('Đã ẩn biệt danh cho bài này.');
  });
  fillScope(byId('scope'));
  fillScope(byId('bank-scope'));
  updateCounts();
  updateMode();
  byId('scope').addEventListener('change', updateCounts);
  form.addEventListener('change', event => {
    if (event.target.name === 'mode') updateMode();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const mode = form.elements.mode.value;
    const nickname = presenceUrl ? normalizeNickname(byId('quiz-nickname').value) : '';
    const selected = scopedQuestions(byId('scope').value);
    const countValue = byId('question-count').value;
    const config = {
      mode,
      durationMinutes: mode === 'exam' ? Number(byId('duration').value) : 0,
      ids: selected.map(question => question.id),
      count: countValue === 'all' ? selected.length : Number(countValue),
      shuffle: byId('shuffle').checked,
    };
    if (session && !session.finished && session.answers.some(answer => answer !== null)) {
      requestConfirmation('Bắt đầu đề mới?', 'Bài đang làm sẽ được thay bằng đề mới.', 'Bắt đầu đề mới', () => start(config, nickname));
    } else {
      start(config, nickname);
    }
  });
  dialog.addEventListener('close', () => {
    const action = confirmAction;
    confirmAction = null;
    if (dialog.returnValue === 'confirm' && action) action();
  });
  byId('resume').addEventListener('click', () => navigate(session.finished ? '#ket-qua' : '#bai-lam'));
  byId('share').addEventListener('click', share);
  byId('options').addEventListener('click', event => {
    const button = event.target.closest('[data-choice]');
    if (button) choose(Number(button.dataset.choice));
  });
  byId('question-map').addEventListener('click', event => {
    const button = event.target.closest('[data-index]');
    if (button) moveQuestion(Number(button.dataset.index));
  });
  byId('prev').addEventListener('click', () => moveQuestion(session.index - 1));
  byId('next').addEventListener('click', () => {
    if (session.index === questions.length - 1) submit();
    else moveQuestion(session.index + 1);
  });
  byId('submit').addEventListener('click', submit);
  byId('retry').addEventListener('click', () => {
    const result = core.score(bank, session);
    start({ ids: [...result.wrongIds, ...result.emptyIds] });
  });
  byId('review-missed').addEventListener('change', renderReview);
  for (const id of ['bank-scope', 'bank-search']) {
    byId(id).addEventListener(id === 'bank-search' ? 'input' : 'change', () => {
      bankPage = 0;
      renderBank();
    });
  }
  function moveBankPage(offset) {
    bankPage += offset;
    renderBank();
    byId('bank-list').focus();
  }
  byId('bank-prev').addEventListener('click', () => moveBankPage(-1));
  byId('bank-next').addEventListener('click', () => moveBankPage(1));
  document.addEventListener('keydown', event => {
    if (currentView !== 'quiz' || session.finished || dialog.open || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest('input, select, textarea, [contenteditable]')) return;
    const index = letters.indexOf(event.key.toUpperCase());
    if (event.key.length === 1 && index >= 0) choose(index);
  });
  window.addEventListener('hashchange', renderRoute);
  document.addEventListener('visibilitychange', syncPresence);
  window.addEventListener('pagehide', stopPresence);
  window.addEventListener('pageshow', syncPresence);
  window.addEventListener('focus', updateTimer);
  setInterval(updateTimer, 250);
  renderRoute();
})();
