const API_BASE = import.meta.env?.VITE_API_BASE_URL || '';
const form = document.querySelector('#auth-form');
const tabs = [...document.querySelectorAll('[data-mode]')];
const registerField = document.querySelector('.register-field');
const passwordInput = form.elements.password;
let mode = 'login';
let authToken = null;
let pollingJobId = null;

function showMessage(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function setMode(nextMode) {
  mode = nextMode;
  const registering = mode === 'register';
  tabs.forEach((tab) => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  registerField.hidden = !registering;
  registerField.querySelector('input').required = registering;
  passwordInput.minLength = registering ? 8 : 0;
  passwordInput.autocomplete = registering ? 'new-password' : 'current-password';
  document.querySelector('#password-hint').textContent = registering ? '8 characters minimum' : '';
  document.querySelector('#form-title').textContent = registering ? 'Create your account' : 'Sign in to VIRTUCRAFT';
  document.querySelector('#form-subtitle').textContent = registering ? 'Set up your personal workspace.' : 'Continue to your personal workspace.';
  document.querySelector('#submit-label').textContent = registering ? 'Create account' : 'Sign in';
  showMessage(document.querySelector('#error-message'), '');
  showMessage(document.querySelector('#status-message'), '');
}

function showSession(user, token = authToken) {
  authToken = token;
  document.querySelector('#auth-view').hidden = true;
  document.querySelector('#studio-view').hidden = false;
  document.querySelector('#account-email').textContent = user.email;
  const savedJobId = sessionStorage.getItem('virtucraft-job-id');
  if (savedJobId) void resumeGeneration(savedJobId);
}

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

tabs.forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.mode)));
if (window.location.pathname === '/register') setMode('register');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#submit-button');
  const label = document.querySelector('#submit-label');
  const values = new FormData(form);
  const body = Object.fromEntries(values.entries());
  if (mode === 'register') {
    if (!body.displayName?.trim()) {
      showMessage(document.querySelector('#error-message'), 'Enter your display name.');
      return;
    }
    if (!body.email?.trim()) {
      showMessage(document.querySelector('#error-message'), 'Enter a valid email address.');
      return;
    }
    if (String(body.password || '').length < 8) {
      showMessage(document.querySelector('#error-message'), 'Password must contain at least 8 characters.');
      passwordInput.focus();
      return;
    }
  }
  button.disabled = true;
  label.textContent = 'Please wait…';
  showMessage(document.querySelector('#error-message'), '');
  showMessage(document.querySelector('#status-message'), '');
  try {
    const result = await apiRequest(`/api/auth/${mode === 'register' ? 'register' : 'login'}`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    sessionStorage.setItem('virtucraft-token', result.accessToken);
    showSession(result.user, result.accessToken);
  } catch (error) {
    const detail = error instanceof TypeError
      ? 'Cannot reach the API. Restart the backend and refresh this page.'
      : error.status === 409
      ? 'An account with this email already exists. Use Sign in instead.'
      : error.status === 401
      ? 'Invalid email or password.'
      : error.status === 502 || error.status === 503
      ? 'Backend is unavailable. Restart the Spring Boot server and try again.'
      : error.status
      ? `${error.message || 'The request failed.'} (HTTP ${error.status})`
      : error.message;
    showMessage(document.querySelector('#error-message'), detail);
  } finally {
    button.disabled = false;
    label.textContent = mode === 'register' ? 'Create account' : 'Sign in';
  }
});

const generationForm = document.querySelector('#generator-form');
const promptInput = document.querySelector('#model-prompt');
const generationPanel = document.querySelector('#generation-panel');
const generationError = document.querySelector('#generation-error');

function showJob(job) {
  const status = (job.status || 'PENDING').toUpperCase();
  const progress = Math.max(0, Math.min(100, Number(job.progress) || 0));
  const completed = status === 'SUCCEEDED';
  const failed = status === 'FAILED' || status === 'CANCELED';
  generationPanel.hidden = false;
  document.querySelector('#workspace-empty').hidden = true;
  document.querySelector('#generation-percent').textContent = `${progress}%`;
  document.querySelector('#progress-fill').style.width = `${progress}%`;
  document.querySelector('#generation-status').textContent = status.replaceAll('_', ' ');
  document.querySelector('#generation-progress-copy').textContent = `${progress}% complete`;
  document.querySelector('#generation-title').textContent = completed ? 'Your model is ready' : failed ? 'Generation stopped' : 'Creating your model';
  document.querySelector('#generation-eyebrow').textContent = completed ? 'COMPLETE' : failed ? 'NEEDS ATTENTION' : 'IN PROGRESS';
  document.querySelector('#history-prompt').textContent = job.prompt;
  document.querySelector('#history-status').textContent = status.replaceAll('_', ' ');
  document.querySelector('#result-prompt').textContent = job.prompt;
  const result = document.querySelector('#model-result');
  result.hidden = !completed || !job.modelUrl;
  if (job.modelUrl) {
    document.querySelector('#download-model').href = job.modelUrl;
    const editorLink = document.querySelector('#open-model-editor');
    editorLink.onclick = () => sessionStorage.setItem('virtucraft-model-url', job.modelUrl);
  }
  const thumbnail = document.querySelector('#model-thumbnail');
  if (job.thumbnailUrl) thumbnail.src = job.thumbnailUrl;
  else thumbnail.removeAttribute('src');
  showMessage(document.querySelector('#task-error'), job.errorMessage || (completed && !job.modelUrl ? 'The provider completed the task but returned no GLB URL.' : ''));
  document.querySelector('#generate-button').disabled = !completed && !failed;
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function pollGeneration(jobId) {
  if (pollingJobId === String(jobId)) return;
  pollingJobId = String(jobId);
  try {
    while (authToken && pollingJobId === String(jobId)) {
      await sleep(2500);
      const job = await apiRequest(`/api/generations/${jobId}`, { token: authToken });
      showJob(job);
      if (['SUCCEEDED', 'FAILED', 'CANCELED'].includes(job.status.toUpperCase())) break;
    }
  } catch (error) {
    showMessage(document.querySelector('#task-error'), error instanceof TypeError
      ? 'Lost connection to the generation API. Your job is saved; retry after the backend is available.'
      : error.message);
  } finally {
    if (pollingJobId === String(jobId)) pollingJobId = null;
  }
}

async function resumeGeneration(jobId) {
  try {
    const job = await apiRequest(`/api/generations/${jobId}`, { token: authToken });
    showJob(job);
    if (!['SUCCEEDED', 'FAILED', 'CANCELED'].includes(job.status.toUpperCase())) {
      void pollGeneration(jobId);
    }
  } catch {
    sessionStorage.removeItem('virtucraft-job-id');
  }
}

generationForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!authToken) {
    showMessage(generationError, 'Preview only: sign in to the workspace before sending a real generation request.');
    return;
  }
  const button = document.querySelector('#generate-button');
  const label = document.querySelector('#generate-label');
  button.disabled = true;
  label.textContent = 'Sending to TRELLIS…';
  showMessage(generationError, '');
  try {
    const job = await apiRequest('/api/generations', {
      method: 'POST',
      token: authToken,
      body: JSON.stringify({ prompt: promptInput.value.trim() }),
    });
    sessionStorage.setItem('virtucraft-job-id', job.id);
    showJob(job);
    if (!['SUCCEEDED', 'FAILED', 'CANCELED'].includes(job.status.toUpperCase())) {
      void pollGeneration(job.id);
    }
  } catch (error) {
    if (error.message.includes('self-hosted TRELLIS worker is not configured')) {
      sessionStorage.setItem('virtucraft-procedural-prompt', promptInput.value.trim());
      window.location.assign('/editor-preview?mode=procedural');
      return;
    }
    showMessage(generationError, error instanceof TypeError
      ? 'Cannot reach the generation API. Start the Spring Boot backend first.'
      : error.message);
    button.disabled = false;
  } finally {
    label.textContent = 'Generate 3D model';
  }
});

document.querySelector('#procedural-preview').addEventListener('click', () => {
  const prompt = promptInput.value.trim();
  if (!prompt) {
    showMessage(generationError, 'Describe a house, chair, car, tree, or teapot for the local demo.');
    return;
  }
  sessionStorage.setItem('virtucraft-procedural-prompt', prompt);
  window.location.assign('/editor-preview?mode=procedural');
});

promptInput.addEventListener('input', () => {
  document.querySelector('#prompt-count').textContent = promptInput.value.length;
});

document.querySelector('#new-generation').addEventListener('click', () => {
  pollingJobId = null;
  sessionStorage.removeItem('virtucraft-job-id');
  generationForm.reset();
  document.querySelector('#prompt-count').textContent = '0';
  document.querySelector('#generate-button').disabled = false;
  generationPanel.hidden = true;
  document.querySelector('#workspace-empty').hidden = false;
  showMessage(generationError, '');
});

document.querySelector('#sign-out').addEventListener('click', () => {
  sessionStorage.removeItem('virtucraft-token');
  sessionStorage.removeItem('virtucraft-job-id');
  authToken = null;
  pollingJobId = null;
  document.querySelector('#studio-view').hidden = true;
  document.querySelector('#auth-view').hidden = false;
  form.reset();
  setMode('login');
});

const token = sessionStorage.getItem('virtucraft-token');
if (window.location.pathname === '/workspace-preview' && !token) {
  document.querySelector('#auth-view').hidden = true;
  document.querySelector('#studio-view').hidden = false;
  document.querySelector('#account-email').textContent = 'PREVIEW ONLY';
} else if (token) {
  apiRequest('/api/auth/me', { token })
    .then((user) => showSession(user, token))
    .catch(() => sessionStorage.removeItem('virtucraft-token'));
}
