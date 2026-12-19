const API_BASE = import.meta.env?.VITE_API_BASE_URL || '';
const token = sessionStorage.getItem('virtucraft-token');
const recent = document.querySelector('#recent-models');
const state = document.querySelector('#dashboard-state');

async function request(path) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || `Request failed (${response.status})`);
  return payload;
}

function showState(title, message, error = false) {
  recent.replaceChildren();
  state.hidden = false;
  state.classList.toggle('is-error', error);
  state.querySelector('h2').textContent = title;
  state.querySelector('p').textContent = message;
}

function renderRecent(models) {
  recent.replaceChildren();
  const latest = models.slice(0, 5);
  if (latest.length === 0) {
    showState('No models yet', 'Start with a prompt to create your first asset.');
    return;
  }
  state.hidden = true;
  latest.forEach((model) => {
    const row = document.createElement('article');
    row.className = 'recent-row';
    const copy = document.createElement('div');
    copy.className = 'recent-copy';
    const name = document.createElement('h3');
    name.textContent = model.prompt;
    const time = document.createElement('time');
    time.textContent = model.createdAt ? new Date(model.createdAt).toLocaleString() : '—';
    copy.append(name, time);
    const badge = document.createElement('span');
    const status = (model.status || 'PENDING').toUpperCase();
    badge.className = `status-badge status-${status.toLowerCase().replaceAll('_', '-')}`;
    badge.textContent = status.replaceAll('_', ' ');
    const action = document.createElement('a');
    action.className = 'small-action';
    action.href = status === 'SUCCEEDED' && model.modelUrl ? '/editor-preview' : '/projects';
    action.textContent = status === 'SUCCEEDED' && model.modelUrl ? 'Open' : 'Details';
    if (action.href.endsWith('/editor-preview')) {
      action.addEventListener('click', () => sessionStorage.setItem('virtucraft-model-url', model.modelUrl));
    }
    row.append(copy, badge, action);
    recent.append(row);
  });
}

async function loadDashboard() {
  if (!token) {
    showState('Sign in to view your dashboard', 'Your activity is tied to your account.', true);
    return;
  }
  if (token.startsWith('demo-')) {
    let user = null;
    try {
      user = JSON.parse(sessionStorage.getItem('virtucraft-demo-user') || 'null');
    } catch {
      user = null;
    }
    if (!user) {
      showState('Sign in to view your dashboard', 'Your demo session could not be restored.', true);
      return;
    }
    document.querySelector('#dashboard-user').textContent = user.email;
    document.querySelector('#dashboard-greeting').textContent = `Welcome, ${user.displayName}`;
    document.querySelector('#metric-total').textContent = '0';
    document.querySelector('#metric-ready').textContent = '0';
    document.querySelector('#metric-active').textContent = '0';
    showState('No models yet', 'Start with a prompt to create your first asset.');
    return;
  }
  try {
    const [user, models] = await Promise.all([request('/api/auth/me'), request('/api/generations')]);
    document.querySelector('#dashboard-user').textContent = user.email;
    document.querySelector('#dashboard-greeting').textContent = `Welcome, ${user.displayName}`;
    document.querySelector('#metric-total').textContent = models.length;
    document.querySelector('#metric-ready').textContent = models.filter((model) => model.status === 'SUCCEEDED').length;
    document.querySelector('#metric-active').textContent = models.filter((model) => ['PENDING', 'IN_PROGRESS', 'QUEUED'].includes(model.status)).length;
    renderRecent(models);
  } catch (error) {
    showState('Could not load dashboard', error.message, true);
  }
}

document.querySelector('#sign-out').addEventListener('click', () => {
  sessionStorage.removeItem('virtucraft-token');
  sessionStorage.removeItem('virtucraft-job-id');
  sessionStorage.removeItem('virtucraft-model-url');
  window.location.assign('/');
});

void loadDashboard();
