import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signIn } from './cognito';
import { MOCK } from './api';
import PasswordField from './PasswordField';
import Snowman from './Snowman';

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [er, setEr] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  if (MOCK) return <div className="card login"><h1>Log in</h1><p>Mock mode is on (no API URL set), so use the "Demo login as" menu in the header.</p></div>;
  const go = async () => {
    if (busy || !email || !password) return;
    setBusy(true); setEr('');
    try { await signIn(email.trim(), password); onLogin(); nav('/'); } catch (e) { setEr(e.message || 'Could not log in. Check your email and password.'); }
    setBusy(false);
  };
  const enter = (e) => { if (e.key === 'Enter') go(); };
  return (
    <div className="card login">
      <div style={{ textAlign: 'center' }}><Snowman size={68} /></div>
      <h1 style={{ textAlign: 'center' }}>Welcome back</h1>
      <p className="muted" style={{ textAlign: 'center', marginTop: 0 }}>Log in to pledge, confirm handoffs or review organisations.</p>
      <label htmlFor="gt-email">Email</label>
      <input id="gt-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={enter} autoComplete="username" />
      <label htmlFor="gt-pw">Password</label>
      <PasswordField id="gt-pw" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={enter} autoComplete="current-password" />
      {er && <p className="err" role="alert">{er}</p>}
      <button className="cta" style={{ width: '100%', marginTop: 14 }} disabled={busy || !email || !password} onClick={go}>{busy ? 'Logging in…' : 'Log in'}</button>
      <p className="muted" style={{ textAlign: 'center' }}>New here? <Link to="/signup">Create an account</Link></p>
    </div>
  );
}
