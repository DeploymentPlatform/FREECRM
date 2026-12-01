import { useState } from 'react';
import { post } from '../lib/api.js';
import { ErrorBox } from '../components/Modal.jsx';

export default function Login({ onDone }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post('/auth/login', { email, password });
      await onDone();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <div className="card-body stack">
          <div className="row" style={{ gap: 10 }}>
            <div className="brand-logo">S</div>
            <div>
              <h1 style={{ fontSize: 19 }}>Sahaya CRM</h1>
              <div className="small muted">Log in to your workspace</div>
            </div>
          </div>
          <form className="stack" onSubmit={submit}>
            <ErrorBox error={error} />
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus required />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <button className="btn primary" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
            <div className="small muted">Forgot your password? Ask your admin to reset it in Settings → Team.</div>
          </form>
        </div>
      </div>
    </div>
  );
}
