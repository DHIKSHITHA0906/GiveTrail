import { useState } from 'react';
import { Link } from 'react-router-dom';
import { signUp, confirmSignUp, resendCode } from './cognito';
import { MOCK } from './api';
import PasswordField from './PasswordField';

const problem = (email, pw, pw2) =>
  !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Enter a valid email address.'
  : pw.length < 8 || !/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw) ? 'Password needs 8+ characters with an uppercase letter, a lowercase letter and a number.'
  : pw !== pw2 ? 'The two passwords do not match.' : '';

export default function SignUp() {
  const [step, setStep] = useState('form');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [code, setCode] = useState('');
  const [er, setEr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (MOCK) return <div className="card login"><h1>Sign up</h1><p>Mock mode is on (no API URL set), so sign-up is switched off.</p></div>;
  const run = async (fn) => { setBusy(true); setEr(''); setNote(''); try { await fn(); } catch (e) { setEr(e.message || 'Something went wrong. Try again.'); } setBusy(false); };
  const bad = problem(email, pw, pw2);
  return (
    <div className="card login">
      <h1>{step === 'form' ? 'Create your account' : step === 'code' ? 'Check your email' : 'Account ready'}</h1>
      {step === 'form' && (
        <>
          <label htmlFor="su-email">Email</label>
          <input id="su-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
          <label htmlFor="su-pw">Password</label>
          <PasswordField id="su-pw" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
          <label htmlFor="su-pw2">Confirm password</label>
          <PasswordField id="su-pw2" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
          {(email || pw || pw2) && bad && <p className="muted">{bad}</p>}
          {er && <p className="err" role="alert">{er}</p>}
          <button className="cta" style={{ width: '100%', marginTop: 14 }} disabled={busy || !!bad} onClick={() => run(async () => { await signUp(email.trim(), pw); setStep('code'); })}>{busy ? 'Creating…' : 'Create account'}</button>
        </>
      )}
      {step === 'code' && (
        <>
          <p>We sent a confirmation code to <b>{email}</b>.</p>
          <label htmlFor="su-code">Confirmation code</label>
          <input id="su-code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
          {er && <p className="err" role="alert">{er}</p>}{note && <p className="okmsg">{note}</p>}
          <div className="row" style={{ marginTop: 14 }}>
            <button disabled={busy || code.trim().length < 4} onClick={() => run(async () => { await confirmSignUp(email.trim(), code.trim()); setStep('done'); })}>Confirm</button>
            <button className="ghost" disabled={busy} onClick={() => run(async () => { await resendCode(email.trim()); setNote('A new code was sent.'); })}>Resend code</button>
          </div>
        </>
      )}
      {step === 'done' && (
        <>
          <p>Your email is confirmed. <Link to="/login">Log in</Link> to continue.</p>
          <p className="muted">New accounts get their role (donor, organisation or admin) from the GiveTrail team. Until then you can browse needs and use the verify page.</p>
        </>
      )}
      {step !== 'done' && <p className="muted" style={{ textAlign: 'center' }}>Already have an account? <Link to="/login">Log in</Link></p>}
    </div>
  );
}
