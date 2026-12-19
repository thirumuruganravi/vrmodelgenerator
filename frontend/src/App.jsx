import { useEffect, useState } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';
const DEMO_ACCOUNTS_KEY = 'virtucraft-demo-accounts';

function readDemoAccounts() {
  try {
    return JSON.parse(localStorage.getItem(DEMO_ACCOUNTS_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveDemoAccounts(accounts) {
  localStorage.setItem(DEMO_ACCOUNTS_KEY, JSON.stringify(accounts));
}

function demoRegister(fields) {
  const email = String(fields.email || '').trim().toLowerCase();
  const accounts = readDemoAccounts();
  if (accounts[email]) {
    const error = new Error('An account with this email already exists. Use Sign in instead.');
    error.status = 409;
    throw error;
  }
  const user = {
    id: `demo-${Date.now()}`,
    displayName: String(fields.displayName || '').trim(),
    email,
  };
  accounts[email] = {
    displayName: user.displayName,
    password: String(fields.password || ''),
  };
  saveDemoAccounts(accounts);
  return { accessToken: `demo-${btoa(email)}`, user, expiresInSeconds: 3600 };
}

function demoLogin(fields) {
  const email = String(fields.email || '').trim().toLowerCase();
  const account = readDemoAccounts()[email];
  if (!account || account.password !== String(fields.password || '')) {
    const error = new Error('Invalid email or password.');
    error.status = 401;
    throw error;
  }
  return {
    accessToken: `demo-${btoa(email)}`,
    user: { id: `demo-${btoa(email)}`, displayName: account.displayName, email },
    expiresInSeconds: 3600,
  };
}
async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...options.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || 'The request could not be completed.');
    error.status = response.status;
    throw error;
  }
  return payload;
}

export default function App() {
  const [mode, setMode] = useState('login');
  const [fields, setFields] = useState({ displayName: '', email: '', password: '' });
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const token = sessionStorage.getItem('virtucraft-token');
    if (!token) return;
    if (token.startsWith('demo-')) {
      try {
        const rawUser = sessionStorage.getItem('virtucraft-demo-user');
        if (rawUser) setSession({ user: JSON.parse(rawUser), token });
      } catch {
        sessionStorage.removeItem('virtucraft-token');
        sessionStorage.removeItem('virtucraft-demo-user');
      }
      return;
    }
    request('/api/auth/me', { token })
      .then((user) => setSession({ user, token }))
      .catch(() => sessionStorage.removeItem('virtucraft-token'));
  }, []);

  function updateField(event) {
    setFields((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const path = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      let payload;
      try {
        payload = await request(path, {
          method: 'POST',
          body: JSON.stringify(fields),
        });
      } catch (requestError) {
        const validationOrAuthError = [400, 401, 409, 422, 429].includes(requestError.status);
        const unavailable = requestError instanceof TypeError || !validationOrAuthError;
        if (!unavailable) throw requestError;
        payload = mode === 'register' ? demoRegister(fields) : demoLogin(fields);
      }
      sessionStorage.setItem('virtucraft-token', payload.accessToken);
      if (payload.accessToken.startsWith('demo-')) {
        sessionStorage.setItem('virtucraft-demo-user', JSON.stringify(payload.user));
      }
      setSession({ user: payload.user, token: payload.accessToken });
      window.location.assign('/dashboard');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    sessionStorage.removeItem('virtucraft-token');
    sessionStorage.removeItem('virtucraft-demo-user');
    setSession(null);
    setFields({ displayName: '', email: '', password: '' });
    setMessage('You have been signed out.');
  }

  if (session) {
    return (
      <main className="signed-in">
        <Brand />
        <div className="signed-in-content">
          <span className="status-mark" aria-hidden="true">✓</span>
          <p className="eyebrow">Workspace access</p>
          <h1>Welcome, {session.user.displayName}.</h1>
          <p className="signed-in-copy">Your account is authenticated. The creation workspace is the next module.</p>
          <div className="account-line">
            <span>Signed in as</span>
            <strong>{session.user.email}</strong>
          </div>
          <button className="button button-secondary" onClick={signOut} type="button">Sign out</button>
        </div>
        <p className="page-foot">VIRTUCRAFT AI <span>·</span> AUTHENTICATED SESSION</p>
      </main>
    );
  }

  return (
    <main className="auth-shell">
      <section className="brand-panel" aria-label="VIRTUCRAFT AI">
        <Brand />
        <div className="brand-copy">
          <p className="eyebrow">A new dimension of making</p>
          <h1>Ideas take<br />shape here.</h1>
          <p>One workspace for the things you imagine in three dimensions.</p>
        </div>
        <div className="visual-field" aria-hidden="true">
          <div className="orbit orbit-one"><span /></div>
          <div className="orbit orbit-two"><span /></div>
          <div className="solid-core"><i /><b /></div>
          <div className="visual-label">VOLUME STUDY <span>01 / 03</span></div>
        </div>
        <p className="panel-foot">DESIGNED FOR SPATIAL CREATORS <span>© 2026</span></p>
      </section>

      <section className="form-panel">
        <div className="form-wrap">
          <div className="mobile-brand"><Brand /></div>
          <p className="eyebrow">Your studio, ready</p>
          <h2>{mode === 'register' ? 'Create your account' : 'Sign in to VIRTUCRAFT'}</h2>
          <p className="form-subtitle">
            {mode === 'register' ? 'Set up your personal workspace.' : 'Continue to your personal workspace.'}
          </p>

          <div className="mode-switch" role="tablist" aria-label="Account access">
            <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); setMessage(''); }}>Sign in</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setError(''); setMessage(''); }}>Create account</button>
          </div>

          <form onSubmit={submit}>
            {mode === 'register' && (
              <label className="field">
                <span>Name</span>
                <input autoComplete="name" maxLength="80" name="displayName" onChange={updateField} placeholder="Your name" required value={fields.displayName} />
              </label>
            )}
            <label className="field">
              <span>Email address</span>
              <input autoComplete="email" name="email" onChange={updateField} placeholder="name@example.com" required type="email" value={fields.email} />
            </label>
            <label className="field">
              <span>Password <small>{mode === 'register' ? '8 characters minimum' : ''}</small></span>
              <input autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={mode === 'register' ? 12 : undefined} name="password" onChange={updateField} placeholder="Enter your password" required type="password" value={fields.password} />
            </label>
            {error && <p className="form-message error" role="alert">{error}</p>}
            {message && <p className="form-message" role="status">{message}</p>}
            <button className="button button-primary" disabled={busy} type="submit">
              {busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}
              <span aria-hidden="true">↗</span>
            </button>
          </form>
          <p className="terms">By continuing, you agree to our <a href="#terms">Terms</a> and <a href="#privacy">Privacy Policy</a>.</p>
        </div>
        <p className="page-foot">SECURE ACCOUNT ACCESS <span>·</span> VIRTUCRAFT AI</p>
      </section>
    </main>
  );
}

function Brand() {
  return (
    <a className="brand" href="/" aria-label="VIRTUCRAFT AI home">
      <span className="brand-mark" aria-hidden="true"><i /><b /></span>
      <span>VIRTUCRAFT<span className="brand-ai"> AI</span></span>
    </a>
  );
}
