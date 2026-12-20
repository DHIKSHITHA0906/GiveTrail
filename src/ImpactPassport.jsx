// Donor "Impact Passport" page + printable certificate. Give this file to Person B.
// Props: apiUrl (e.g. https://xxxx.execute-api.ap-south-1.amazonaws.com/prod), token (raw Cognito ID token, no "Bearer ").
// Route suggestion: /passport  (donor only).
// The certificate is printed or saved as PDF with the browser's Print button (window.print()).
import { useEffect, useState } from 'react';

import { api } from './api';
import Snowman from './Snowman';
import { BadgeIcon } from './Art';

const card = { background: '#fff', border: '1px solid #e3e3e3', borderRadius: 12, padding: 16 };

function Stat({ label, value }) {
  return (
    <div style={{ ...card, textAlign: 'center', flex: '1 1 130px' }}>
      <div style={{ fontSize: 32, fontWeight: 700 }}>{value}</div>
      <div style={{ fontSize: 13, color: '#555' }}>{label}</div>
    </div>
  );
}

function Badge({ b }) {
  const pct = Math.round((b.progress.current / b.progress.target) * 100);
  return (
    <div className={'gt-badge ' + (b.earned ? 'on' : 'off')}>
      <div className="gt-ic"><BadgeIcon id={b.id} />{!b.earned && <span className="gt-lock" role="img" aria-label="Locked">🔒</span>}</div>
      <b>{b.name}</b>{b.earned && <span className="gt-unl">Unlocked</span>}
      <div style={{ fontSize: 13, color: '#555', margin: '4px 0 8px' }}>{b.description}</div>
      {!b.earned && (
        <>
          <div style={{ background: '#e3edf5', borderRadius: 6, height: 6 }}>
            <div style={{ width: `${pct}%`, background: '#4DA8DA', height: 6, borderRadius: 6 }} />
          </div>
          <div style={{ fontSize: 12, marginTop: 4 }}>{b.progress.current} of {b.progress.target}</div>
        </>
      )}
    </div>
  );
}

export function Certificate({ data, onClose }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', display: 'grid', placeItems: 'center', padding: 16, zIndex: 50 }}>
      <style>{`@media print { body * { visibility: hidden } #gt-cert, #gt-cert * { visibility: visible } #gt-cert { position: absolute; inset: 0; margin: auto } .gt-noprint { display: none !important } }`}</style>
      <div>
        <div id="gt-cert" style={{ background: '#f6fbff', border: '6px double #2f6fa8', padding: 32, maxWidth: 560, textAlign: 'center', fontFamily: 'Georgia, serif' }}>
          <Snowman size={48} />
          <div style={{ letterSpacing: 3, fontSize: 12 }}>GIVETRAIL</div>
          <h1 style={{ margin: '8px 0' }}>Certificate of Kindness</h1>
          <p>This certifies that</p>
          <h2 style={{ margin: '4px 0' }}>{data.donorName}</h2>
          <p>donated <b>{data.qty} × {data.itemTitle}</b> to</p>
          <h3 style={{ margin: '4px 0' }}>{data.orgName}</h3>
          {data.verifiedNow && <p style={{ margin: 0 }}>{data.tierLabel}</p>}
          {data.receivedAt && <p>Handed over on {new Date(data.receivedAt).toLocaleDateString()}</p>}
          <p style={{ fontSize: 13 }}>{data.statement}</p>
          <p style={{ fontSize: 12, color: '#666' }}>Certificate no. {data.certificateNo}</p>
          {data.isSample && <p style={{ fontSize: 12, color: '#999' }}>SAMPLE data for the hackathon demo</p>}
        </div>
        <div className="gt-noprint" style={{ textAlign: 'center', marginTop: 12 }}>
          <button onClick={() => window.print()}>Print or save as PDF</button>{' '}
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

export default function ImpactPassport() {
  const [data, setData] = useState(null);
  const [cert, setCert] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.passport().then(setData).catch((e) => setError(e.message));
  }, []);

  const openCertificate = (pledgeId) =>
    api.certificate(pledgeId).then(setCert).catch((e) => setError(e.message));

  if (error) return <p style={{ padding: 24 }}>{error}</p>;
  if (!data) return <p style={{ padding: 24 }}>Loading your passport…</p>;

  const s = data.stats;
  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: 16, fontFamily: 'system-ui, sans-serif' }}>
      <h1>Impact Passport</h1>
      <p>{data.donorName}, here is where your kindness landed.</p>

      {data.firstCertificatePledgeId && (
        <div style={{ ...card, background: '#e8f4fc', marginBottom: 16 }}>
          <Snowman size={30} /> <b>Your first donation is confirmed.</b>{' '}
          <button onClick={() => openCertificate(data.firstCertificatePledgeId)}>View your certificate</button>
        </div>
      )}

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Stat label="Donations completed" value={s.completedDonations} />
        <Stat label="Items given" value={s.totalItems} />
        <Stat label="Organisations helped" value={s.organisationsHelped} />
        <Stat label="Proof photos received" value={s.proofsReceived} />
      </div>

      <h2>Badges</h2>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {data.badges.map((b) => <Badge key={b.id} b={b} />)}
      </div>

      <h2>Donation history</h2>
      {data.history.length === 0 && <p>No donations yet. Pick a need on the board to start your trail.</p>}
      {data.history.map((h) => (
        <div key={h.pledgeId} style={{ ...card, marginBottom: 8, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <b>{h.qty} × {h.title}</b>
            <div style={{ fontSize: 13, color: '#555' }}>
              {h.orgName} · {h.status === 'pledged' ? 'Waiting for handoff' : h.status === 'received' ? 'Received' : 'Received, proof photo available'}
            </div>
          </div>
          {h.certificateAvailable && <button onClick={() => openCertificate(h.pledgeId)}>Certificate</button>}
        </div>
      ))}

      {cert && <Certificate data={cert} onClose={() => setCert(null)} />}
    </div>
  );
}
