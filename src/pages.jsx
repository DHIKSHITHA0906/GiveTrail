import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { api, MOCK, PASSPORT } from './api';
import Snowman from './Snowman';
import { CatIcon, Hero } from './Art';

const CITIES = ['Chennai', 'Coimbatore', 'Delhi', 'Lucknow'];
const CATEGORIES = ['blankets', 'clothes', 'food', 'books', 'stationery']; // lowercase: the Warm Hands badge counts blankets + clothes
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const msg = (e) => (e && e.message ? e.message : 'Something went wrong. Try again.');

function useLoad(fn, deps) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const reload = useCallback(() => { setErr(''); fn().then(setData).catch((x) => setErr(msg(x))); }, deps); // eslint-disable-line
  useEffect(() => { reload(); }, [reload]);
  return [data, err, reload];
}
const Err = ({ e }) => (e ? <p className="err" role="alert">{e}</p> : null);
const Empty = ({ children }) => <div className="empty"><Snowman size={56} /><p>{children}</p></div>;
function CopyRef({ text }) {
  const [done, setDone] = useState(false);
  return <button className="ghost small" style={{ margin: '0 0 0 6px' }} onClick={() => { navigator.clipboard?.writeText(text); setDone(true); }}>{done ? 'Copied' : 'Copy'}</button>;
}
const Badge = ({ s }) => <span className={'tag ' + s}>{s.replace('_', ' ')}</span>;
function useAction() {
  const [er, setEr] = useState(''); const [busy, setBusy] = useState(false);
  const run = async (fn) => { setEr(''); setBusy(true); try { await fn(); } catch (x) { setEr(msg(x)); } setBusy(false); };
  return { er, busy, run };
}

/* ---------- Needs board (public) ---------- */
export function Needs({ role }) {
  const [city, setCity] = useState('Chennai');
  const [needs, err, reload] = useLoad(() => api.listNeeds(city), [city]);
  const [sel, setSel] = useState(null);
  return (
    <>
      <Hero />
      <h2 className="sec">What homes near you need tonight</h2>
      <label className="inline">City
        <select value={city} onChange={(e) => setCity(e.target.value)}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
      </label>
      <Err e={err} />
      {!needs && !err && <p>Loading needs…</p>}
      {needs && !needs.length && <Empty>No needs posted in {city} yet. Check another city.</Empty>}
      <div className="needs-grid">{needs && needs.map((n) => {
        const pledged = n.needed - n.remaining;
        return (
          <div className="card need" key={n.needId}>
            <div className="need-head">
              <CatIcon c={n.category} />
              <div>
                {n.priority >= 8 && <span className="tag cold">Cold night: top priority</span>}
                <h3>{n.title}</h3>
                <p className="muted">{n.orgName}, {n.tier === 2 ? 'field-verified' : 'documents verified'}</p>
              </div>
            </div>
            <div className="bar" role="progressbar" aria-valuemin="0" aria-valuemax={n.needed} aria-valuenow={pledged} aria-label="Pledged so far"><i style={{ width: `${Math.min(100, (pledged / n.needed) * 100)}%` }} /></div>
            <div className="stats"><span><b>{n.needed}</b> needed</span><span><b>{pledged}</b> pledged</span><span><b>{n.received}</b> received</span></div>
            {role === 'donor'
              ? <button className="cta" disabled={!n.remaining} onClick={() => setSel(n)}>{n.remaining ? 'Pledge items' : 'Fully pledged'}</button>
              : <p className="muted">{role ? 'Switch to a donor login to pledge.' : <Link to="/login">Log in as a donor to pledge.</Link>}</p>}
          </div>
        );
      })}</div>
      {sel && <PledgeDialog need={sel} onClose={() => { setSel(null); reload(); }} />}
    </>
  );
}

function PledgeDialog({ need, onClose }) {
  const [qty, setQty] = useState(1);
  const [pledge, setPledge] = useState(null);
  const { er, busy, run } = useAction();
  return (
    <div className="modal" role="dialog" aria-modal="true">
      <div className="card">
        {pledge ? (
          <>
            <Snowman size={56} /><h3>Pledge saved</h3>
            <p>Show this code to the organisation when you hand over the items.</p>
            <div className="code">{pledge.code}</div>
            <p className="muted">Pledge reference: {pledge.pledgeId} <CopyRef text={pledge.pledgeId} /></p>
            <button onClick={onClose}>Done</button>
          </>
        ) : (
          <>
            <h3>{need.title}</h3>
            <label>Quantity<input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
            <Err e={er} />
            <div className="row">
              <button disabled={busy || !Number.isInteger(Number(qty)) || Number(qty) < 1} onClick={() => run(async () => setPledge(await api.pledge(need.needId, Number(qty))))}>Pledge {qty}</button>
              <button className="ghost" onClick={onClose}>Cancel</button>
            </div>
            {MOCK && <button className="ghost small" onClick={() => api.rival(need.needId, 3)}>Demo: another donor pledges 3 first</button>}
          </>
        )}
      </div>
    </div>
  );
}

/* ---------- Donor ---------- */
function ProofView({ id }) {
  const [p, setP] = useState(null);
  const { er, busy, run } = useAction();
  if (!p) return <><Err e={er} /><button className="ghost" disabled={busy} onClick={() => run(async () => setP(await api.getProof(id)))}>Show proof photo</button></>;
  return (
    <>
      <img className="proof" src={p.imageUrl} alt="Proof that the items reached the organisation" />
      <p className="muted">Time recorded by the server: {new Date(p.takenAt).toLocaleString()}.{' '}
        {p.locationRecorded && p.lat != null ? `Location: ${p.lat.toFixed(3)}, ${p.lng.toFixed(3)}.` : 'Location was not shared.'} The photo link expires in 5 minutes.</p>
    </>
  );
}

export function Donor() {
  const [ps, err] = useLoad(() => api.myPledges(), []);
  return (
    <>
      <h1>My pledges</h1>
      {PASSPORT && <p className="muted"><Link to="/passport">See your Impact Passport and certificates</Link></p>}
      <Err e={err} />
      {ps && !ps.length && <Empty>You have not pledged anything yet. <Link to="/">See what is needed</Link>.</Empty>}
      {ps && ps.map((p) => (
        <div className="card" key={p.pledgeId}>
          <Badge s={p.status} />
          <h3>{p.qty} × {p.needTitle || p.title || 'Your pledge'}</h3>
          {p.status === 'pledged' && <><p>Handoff code</p><div className="code">{p.code}</div><p className="muted">Reference: {p.pledgeId} <CopyRef text={p.pledgeId} /></p></>}
          {p.status === 'received' && <p>The organisation confirmed it received your items. The proof photo will appear here.</p>}
          {p.status === 'proof_uploaded' && <ProofView id={p.pledgeId} />}
        </div>
      ))}
    </>
  );
}

/* ---------- Organisation ---------- */
function Register({ onDone }) {
  const [f, setF] = useState({ name: '', type: 'shelter', city: 'Chennai', regNumber: '', darpanId: '' });
  const problem = f.name.trim().length < 2 ? 'Enter the organisation name.' : !f.city.trim() ? 'Enter the city.' : f.regNumber.trim().length < 3 ? 'Enter the registration number.' : '';
  const { er, busy, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <h1>Register your organisation</h1>
      <p className="muted">An admin checks your documents before you can post needs or issue collector cards.</p>
      <div className="card">
        <label>Organisation name<input value={f.name} onChange={set('name')} /></label>
        <div className="row">
          <label>Type<select value={f.type} onChange={set('type')}>{['orphanage', 'shelter', 'elder_care', 'school', 'other'].map((t) => <option key={t} value={t}>{cap(t.replace('_', ' '))}</option>)}</select></label>
          <label>City<input value={f.city} onChange={set('city')} /></label>
        </div>
        <label>Registration number<input value={f.regNumber} onChange={set('regNumber')} /></label>
        <label>NGO Darpan ID (optional)<input value={f.darpanId} onChange={set('darpanId')} /></label>
        <Err e={er} />
        {problem && <p className="muted">{problem}</p>}
        <button disabled={busy || !!problem} onClick={() => run(async () => { await api.registerOrg({ ...f, darpanId: f.darpanId || undefined }); onDone(); })}>Register</button>
      </div>
    </>
  );
}

function OrgStatus({ org }) {
  const { er, busy, run } = useAction();
  const [ok, setOk] = useState('');
  const verified = org.status === 'approved' && org.tier >= 1;
  return (
    <div className="card">
      <Badge s={verified ? 'received' : org.status} />
      <p>{verified ? `Verified at Tier ${org.tier}.` : org.status === 'rejected' ? 'Your registration was not approved. Contact the GiveTrail admin.' : 'Waiting for admin review. Upload your registration documents so the admin can check them.'}</p>
      {!verified && org.status !== 'rejected' && (
        <label>Registration document (PDF, JPG or PNG)
          <input type="file" accept="application/pdf,image/jpeg,image/png" disabled={busy}
            onChange={(e) => e.target.files[0] && run(async () => { await api.uploadOrgDoc(org.orgId, e.target.files[0]); setOk('Document uploaded. The admin can now see it.'); })} />
        </label>
      )}
      {ok && <p className="okmsg">{ok}</p>}<Err e={er} />
    </div>
  );
}

function NeedForm() {
  const [f, setF] = useState({ title: '', category: 'blankets', needed: 10, city: 'Chennai' });
  const [ok, setOk] = useState('');
  const { er, busy, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="card">
      <h3>Post a need</h3>
      <label>What do you need?<input placeholder="e.g. 30 blankets" value={f.title} onChange={set('title')} /></label>
      <div className="row">
        <label>Category<select value={f.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c} value={c}>{cap(c)}</option>)}</select></label>
        <label>Quantity<input type="number" min="1" value={f.needed} onChange={set('needed')} /></label>
        <label>City<select value={f.city} onChange={set('city')}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>
      <Err e={er} />{ok && <p className="okmsg">{ok}</p>}
      <button disabled={busy || f.title.trim().length < 3 || !(Number(f.needed) >= 1)} onClick={() => run(async () => { setOk(''); await api.createNeed({ ...f, needed: Number(f.needed) }); setOk('Need posted. It now shows on the needs board.'); })}>Post need</button>
    </div>
  );
}

function Collectors() {
  const [list, err, reload] = useLoad(() => api.listCollectors(), []);
  const [name, setName] = useState('');
  const [days, setDays] = useState(90);
  const [card, setCard] = useState(null);
  const { er, busy, run } = useAction();
  const full = (u) => (u.startsWith('http') ? u : window.location.origin + u);
  return (
    <div className="card">
      <h3>Collector QR cards</h3>
      <div className="row">
        <label>Collector name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Valid for (days)<input type="number" min="1" max="365" value={days} onChange={(e) => setDays(e.target.value)} /></label>
      </div>
      <Err e={er} />
      <button disabled={busy || name.trim().length < 2} onClick={() => run(async () => { setCard(await api.createCollector({ name, validDays: Number(days) })); reload(); })}>Create card</button>
      {card && (
        <div className="qr">
          <QRCodeSVG value={full(card.verifyUrl)} size={160} />
          <p><strong>{card.name}</strong><br />Donors scan this to check the card.<br /><Link to={`/verify/${card.collectorId}`}>Open verify page</Link></p>
        </div>
      )}
      <Err e={err} />
      {list && list.map((c) => (
        <div className="row between" key={c.collectorId} style={{ marginTop: 10 }}>
          <span><strong>{c.name}</strong> <span className="muted">until {new Date(c.validUntil).toLocaleDateString()}</span></span>
          {c.status === 'revoked' ? <Badge s="revoked" /> : <button className="ghost small" onClick={() => run(async () => { await api.revoke(c.collectorId); reload(); })}>Revoke</button>}
        </div>
      ))}
    </div>
  );
}

function ManualHandoff({ onDone }) {
  const [ref, setRef] = useState('');
  const [code, setCode] = useState('');
  const [ok, setOk] = useState('');
  const { er, busy, run } = useAction();
  const id = ref.trim();
  return (
    <div className="card">
      <h3>Confirm a handoff by reference</h3>
      <p className="muted">Ask the donor for the pledge reference and the 6-digit code shown on their pledge screen.</p>
      <label>Pledge reference<input value={ref} onChange={(e) => setRef(e.target.value)} /></label>
      <div className="row">
        <input placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} />
        <button disabled={busy || !id || !code} onClick={() => run(async () => { setOk(''); await api.confirm(id, code); setOk('Marked as received. Now upload the proof photo below.'); onDone(); })}>Confirm received</button>
      </div>
      <label>Proof photo for this reference (items only, no people or children)
        <input type="file" accept="image/*" capture="environment" disabled={busy || !id}
          onChange={(e) => { const f = e.target.files[0]; if (f) run(async () => { setOk(''); await api.uploadProof(id, f); setOk('Proof photo sent to the donor.'); onDone(); }); }} />
      </label>
      {ok && <p className="okmsg">{ok}</p>}<Err e={er} />
    </div>
  );
}

function Handoff({ p, reload }) {
  const [code, setCode] = useState('');
  const { er, busy, run } = useAction();
  return (
    <div className="card">
      <Badge s={p.status} />
      <h3>{p.qty} × {p.needTitle || p.title || 'Pledge'}</h3>
      <p className="muted">Reference: {p.pledgeId}</p>
      {p.status === 'pledged' && (
        <div className="row">
          <input placeholder="6-digit code from the donor" value={code} onChange={(e) => setCode(e.target.value)} />
          <button disabled={busy || !code} onClick={() => run(async () => { await api.confirm(p.pledgeId, code); reload(); })}>Confirm received</button>
        </div>
      )}
      {p.status === 'received' && (
        <label>Upload a photo of the items (items only, no people or children)
          <input type="file" accept="image/*" capture="environment" disabled={busy}
            onChange={(e) => e.target.files[0] && run(async () => { await api.uploadProof(p.pledgeId, e.target.files[0]); reload(); })} />
        </label>
      )}
      {p.status === 'proof_uploaded' && <p className="okmsg">Proof photo sent to the donor.</p>}
      <Err e={er} />
    </div>
  );
}

export function Org() {
  const [res, err, reload] = useLoad(() => api.myOrg(), []);
  const [ps, perr, reloadP] = useLoad(() => api.orgPledges().catch(() => []), []);
  if (err) return <><h1>Organisation dashboard</h1><Err e={err} /></>;
  if (!res) return <p>Loading…</p>;
  if (!res.org) return <Register onDone={reload} />;
  const o = res.org;
  const verified = o.status === 'approved' && o.tier >= 1;
  return (
    <>
      <h1>{o.name}</h1>
      <OrgStatus org={o} />
      {verified && (
        <>
          <NeedForm />
          <Collectors />
          <h2>Handoffs</h2>
          <ManualHandoff onDone={reloadP} />
          <Err e={perr} />
          {ps && !ps.length && <Empty>No pledge list here yet. Use the form above with the donor's reference and code.</Empty>}
          {ps && ps.map((p) => <Handoff key={p.pledgeId + p.status} p={p} reload={reloadP} />)}
        </>
      )}
    </>
  );
}

/* ---------- Admin ---------- */
function OrgReview({ o, reload }) {
  const [docs, setDocs] = useState(null);
  const { er, busy, run } = useAction();
  const tier = (t, reject) => run(async () => { await api.setTier(o.orgId, t, reject); reload(); });
  return (
    <div className="card">
      <h3>{o.name}</h3>
      <p className="muted">{o.city}, {o.type}. Reg. no. {o.regNumber || 'n/a'}</p>
      <button className="ghost small" onClick={() => run(async () => setDocs(await api.orgDocs(o.orgId)))}>View documents</button>
      {docs && (docs.length ? docs.map((d) => <p key={d.url}><a href={d.url} target="_blank" rel="noreferrer">{d.fileName}</a></p>) : <p className="muted">No documents uploaded yet.</p>)}
      <div className="row" style={{ marginTop: 10 }}>
        <button disabled={busy} onClick={() => tier(1)}>Approve as Tier 1</button>
        <button className="ghost" disabled={busy} onClick={() => tier(2)}>Approve as Tier 2</button>
        <button className="ghost" disabled={busy} onClick={() => tier(0, true)}>Reject</button>
      </div>
      <Err e={er} />
    </div>
  );
}

function ColdCheck() {
  const [ok, setOk] = useState('');
  const { er, busy, run } = useAction();
  return (
    <div className="card">
      <h3>Cold-night check</h3>
      <p className="muted">Runs the weather check now and re-ranks needs on cold nights.</p>
      <button disabled={busy} onClick={() => run(async () => { setOk(''); const r = await api.runColdCheck(); setOk(r && r.message ? r.message : 'Cold-night check finished.'); })}>{busy ? 'Running…' : 'Run cold-night check'}</button>
      {ok && <p className="okmsg">{ok}</p>}<Err e={er} />
    </div>
  );
}

export function Admin() {
  const [orgs, err, reload] = useLoad(() => api.adminOrgs(), []);
  const [id, setId] = useState('');
  const [ok, setOk] = useState('');
  const { er, busy, run } = useAction();
  return (
    <>
      <h1>Admin</h1>
      <h2>Organisations waiting for review</h2>
      <Err e={err} />
      {orgs && !orgs.length && <Empty>Nothing waiting. All organisations are reviewed.</Empty>}
      {orgs && orgs.map((o) => <OrgReview key={o.orgId} o={o} reload={reload} />)}
      <ColdCheck />
      <h2>Revoke a collector card</h2>
      <div className="card">
        <label>Card ID (from the verify link)<input value={id} onChange={(e) => setId(e.target.value)} /></label>
        <Err e={er} />{ok && <p className="okmsg">{ok}</p>}
        <button disabled={busy || !id.trim()} onClick={() => run(async () => { await api.revoke(id); setOk('Card revoked. Its verify page now shows red.'); })}>Revoke card</button>
      </div>
    </>
  );
}
