// Helpers for the organisation's "upload proof photo" screen.
// Use with:  <input type="file" accept="image/*" capture="environment" onChange={...} />
// ("capture" opens the camera on phones, but browsers cannot FORCE camera-only. Say this honestly in the writeup.)
//
// IMPORTANT: send the raw Cognito ID token as the Authorization header (no "Bearer ").

export async function sha256Hex(file) {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Resolves to { lat, lng } or null if the user says no or it times out. Never blocks the upload.
export function currentPosition(timeoutMs = 8000) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 }
    );
  });
}

async function api(apiUrl, token, method, path, body) {
  const res = await fetch(apiUrl + path, {
    method,
    headers: { Authorization: token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// Full flow: ask for upload URL -> PUT photo to S3 -> record proof. Throws Error with a readable message.
export async function submitProof({ apiUrl, token, pledgeId, file }) {
  const contentType = file.type || 'image/jpeg';
  const [hash, pos] = await Promise.all([sha256Hex(file), currentPosition()]);

  const { uploadUrl, s3Key } = await api(apiUrl, token, 'POST', `/pledges/${pledgeId}/proof/upload-url`, { contentType });

  const put = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file });
  if (!put.ok) throw new Error('Photo upload failed. Please try again.');

  return api(apiUrl, token, 'POST', `/pledges/${pledgeId}/proof`, {
    s3Key,
    imageHash: hash,
    clientTakenAt: new Date().toISOString(),
    ...(pos ? { lat: pos.lat, lng: pos.lng } : {}),
  });
}

// Donor side: returns { imageUrl, takenAt, lat, lng, locationRecorded }. imageUrl expires in 5 minutes.
export function getProof({ apiUrl, token, pledgeId }) {
  return api(apiUrl, token, 'GET', `/pledges/${pledgeId}/proof`);
}
