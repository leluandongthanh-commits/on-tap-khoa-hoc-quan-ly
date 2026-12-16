(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const refreshButton = byId('refresh');
  const timeFormatter = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const modeLabels = { practice: 'Luyện tập', exam: 'Thi thử' };
  let request;
  let pollTimer;

  function showMessage(id, message) {
    const element = byId(id);
    element.textContent = message;
    element.hidden = !message;
  }

  function showLogin(message, action) {
    byId('roster-rows').replaceChildren();
    byId('activity-view').hidden = true;
    byId('logout').hidden = true;
    byId('login-view').hidden = false;
    for (const id of ['signin', 'switch-account', 'retry']) byId(id).hidden = id !== action;
    showMessage('login-message', message);
    showMessage('activity-message', '');
  }

  function cell(content) {
    const element = document.createElement('td');
    element.textContent = content;
    return element;
  }

  function activityTimestamp(value) {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? timeFormatter.format(date) : '—';
  }

  function render(data) {
    const { sessions } = data;
    if (!Array.isArray(sessions)) throw new Error('Missing sessions');
    const rows = sessions.map(({ nickname, mode, lastSeen }) => {
      const row = document.createElement('tr');
      const modeCell = cell(Object.hasOwn(modeLabels, mode) ? modeLabels[mode] : 'Đang làm bài');
      if (Object.hasOwn(modeLabels, mode)) modeCell.classList.add(mode);
      row.append(cell(typeof nickname === 'string' ? nickname : ''), modeCell, cell(activityTimestamp(lastSeen)));
      return row;
    });
    byId('roster-rows').replaceChildren(...rows);
    byId('roster-table').hidden = !rows.length;
    byId('empty').hidden = Boolean(rows.length);
    for (const key of ['total', 'practice', 'exam']) {
      byId(key).textContent = Number.isInteger(data[key]) && data[key] >= 0 ? data[key] : '—';
    }
    byId('last-updated').textContent = `Cập nhật lúc ${timeFormatter.format()}`;
  }

  async function refresh() {
    if (request || document.hidden) return;
    clearTimeout(pollTimer);
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 10_000);
    refreshButton.disabled = byId('retry').disabled = true;

    try {
      const response = await fetch('/api/active', {
        cache: 'no-store',
        credentials: 'same-origin',
        redirect: 'error',
        signal: controller.signal,
      });
      if (controller !== request) return;
      if (response.status === 401) {
        showLogin('Đăng nhập bằng tài khoản ChatGPT của chủ trang để xem hoạt động.', 'signin');
        return;
      }
      if (response.status === 403) {
        showLogin('Tài khoản này không có quyền xem.', 'switch-account');
        return;
      }
      if (!response.ok) throw new Error('Dashboard unavailable');
      const data = await response.json();
      if (controller !== request) return;
      render(data);
      const firstLoad = byId('activity-view').hidden;
      byId('login-view').hidden = true;
      byId('activity-view').hidden = false;
      byId('logout').hidden = false;
      showMessage('activity-message', '');
      if (firstLoad) byId('activity-title').focus();
    } catch {
      if (controller !== request) return;
      if (byId('activity-view').hidden) {
        showLogin('Chưa kết nối được với bảng theo dõi.', 'retry');
      } else {
        showMessage('activity-message', 'Chưa cập nhật được. Số liệu bên dưới là lần tải thành công gần nhất.');
      }
    } finally {
      clearTimeout(timeout);
      if (controller === request) {
        request = undefined;
        refreshButton.disabled = byId('retry').disabled = false;
        if (!byId('activity-view').hidden && !document.hidden) pollTimer = setTimeout(refresh, 15_000);
      }
    }
  }

  byId('retry').addEventListener('click', refresh);
  refreshButton.addEventListener('click', refresh);
  document.addEventListener('visibilitychange', () => {
    clearTimeout(pollTimer);
    if (!document.hidden) refresh();
  });
  window.addEventListener('pagehide', () => {
    clearTimeout(pollTimer);
    request?.abort();
    request = undefined;
    showLogin('Đang kiểm tra quyền truy cập…');
  });
  window.addEventListener('pageshow', () => { refresh(); });
})();
