import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Link, useLocation } from 'react-router-dom';
import { Needs, Donor, Org, Admin } from './pages';
import VerifyPage from './VerifyPage';
import ImpactPassport from './ImpactPassport';
import Login from './Login';
import SignUp from './SignUp';
import Snow from './Snow';
import Snowman from './Snowman';
import { Scenery } from './Art';
import { MOCK, PASSPORT, session } from './api';

const Guard = ({ role, need, children }) =>
  role === need ? children : <p>Please <Link to="/login">log in</Link> as {need === 'org' ? 'an organisation' : `a${need === 'admin' ? 'n' : ''} ${need}`} to see this page.</p>;

function Page({ children }) {
  const { pathname } = useLocation();
  return <div key={pathname} className="page">{children}</div>;
}

export default function App() {
  const [role, setRole] = useState(session.role());
  const change = (r) => { session.setRole(r); setRole(r); };
  const logout = () => { session.logout(); setRole(null); };
  useEffect(() => { const f = () => setRole(null); window.addEventListener('gt-logout', f); return () => window.removeEventListener('gt-logout', f); }, []);
  return (
    <BrowserRouter>
      <Snow />
      <header>
        <NavLink to="/" className="logo"><Snowman size={38} />GiveTrail</NavLink>
        <nav>
          <NavLink to="/" end>Needs</NavLink>
          {role === 'donor' && <NavLink to="/me">My pledges</NavLink>}
          {role === 'donor' && PASSPORT && <NavLink to="/passport">Impact Passport</NavLink>}
          {role === 'org' && <NavLink to="/org">Dashboard</NavLink>}
          {role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        {MOCK ? (
          <label className="inline small">Demo login as
            <select value={role} onChange={(e) => change(e.target.value)}>
              <option value="donor">Donor</option><option value="org">Organisation</option><option value="admin">Admin</option>
            </select>
          </label>
        ) : role ? <button className="ghost small" onClick={logout}>Log out</button> : <><NavLink to="/login">Log in</NavLink><NavLink to="/signup">Sign up</NavLink></>}
      </header>
      <main>
        {!MOCK && session.loggedIn() && !role && <div className="card"><b>Your account has no role yet.</b> Ask the GiveTrail team to add you to the donor, org or admin group, then log in again.</div>}
        <Page><Routes>
          <Route path="/" element={<Needs role={role} />} />
          <Route path="/verify/:collectorId" element={<div className="sheet"><VerifyPage /></div>} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/login" element={<Login onLogin={() => setRole(session.role())} />} />
          <Route path="/me" element={<Guard role={role} need="donor"><Donor /></Guard>} />
          {PASSPORT && <Route path="/passport" element={<Guard role={role} need="donor"><div className="sheet"><ImpactPassport /></div></Guard>} />}
          <Route path="/org" element={<Guard role={role} need="org"><Org /></Guard>} />
          <Route path="/admin" element={<Guard role={role} need="admin"><Admin /></Guard>} />
        </Routes></Page>
      </main>
      <Scenery />
      <footer>{MOCK ? 'Running on SAMPLE data. ' : ''}Warm hearts, cold nights. GiveTrail takes items only, never money. No photos of children.</footer>
    </BrowserRouter>
  );
}
