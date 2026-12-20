// Public verify page. Route: /verify/:collectorId  (no login needed)
// Works with react-router-dom. Set VITE_API_URL (e.g. https://xxxx.execute-api.ap-south-1.amazonaws.com/prod).
// For Create React App use process.env.REACT_APP_API_URL instead of import.meta.env.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from './api';


const LOOK = {
  VALID:        { bg: '#e8f6ec', border: '#1a7f37', icon: '✓', title: 'Verified collector' },
  EXPIRED:      { bg: '#fff6e0', border: '#b7791f', icon: '!', title: 'Card expired' },
  REVOKED:      { bg: '#fdeaea', border: '#c62828', icon: '✕', title: 'Card no longer valid' },
  NOT_VERIFIED: { bg: '#fdeaea', border: '#c62828', icon: '✕', title: 'Not verified' },
};

export default function VerifyPage() {
  const { collectorId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.verify(collectorId)
      .then(setData)
      .catch(() => setError('Could not reach the server. Check your connection and scan again.'));
  }, [collectorId]);

  if (error) return <p style={{ padding: 24 }}>{error}</p>;
  if (!data) return <p style={{ padding: 24 }}>Checking card…</p>;

  const look = LOOK[data.result] || LOOK.NOT_VERIFIED;
  return (
    <div style={{ maxWidth: 480, margin: '24px auto', padding: 16, fontFamily: 'system-ui, sans-serif' }}>
      <section style={{ background: look.bg, border: `3px solid ${look.border}`, borderRadius: 16, padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 64, color: look.border, lineHeight: 1 }} aria-hidden="true">{look.icon}</div>
        <h1 style={{ margin: '8px 0', color: look.border }}>{look.title}</h1>
        {data.orgName && <h2 style={{ margin: '4px 0' }}>{data.orgName}</h2>}
        {data.tierLabel && <p style={{ margin: 0 }}>{data.tierLabel}</p>}
        {data.collectorName && <p style={{ fontSize: 20 }}>Card holder: <b>{data.collectorName}</b></p>}
        {data.validUntil && <p style={{ margin: 0 }}>Valid until {new Date(data.validUntil).toLocaleDateString()}</p>}
        <p style={{ marginTop: 16 }}>{data.message}</p>
        {data.isSample && <p style={{ fontSize: 12, opacity: 0.7 }}>SAMPLE data for the hackathon demo</p>}
      </section>
    </div>
  );
}
