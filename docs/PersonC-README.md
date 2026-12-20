# GiveTrail: Person C code pack (Team FrozenX)

Everything Person C owns in the team build plan: schema, seed data, collector QR and verify,
proof upload, organisation documents, admin tier changes, tests, and helper scripts.

**Status:** 34 unit tests pass and every Lambda bundles with esbuild. NOT tested against real AWS
(no AWS account in my environment) and the SAM fragment was not run through `sam build`.
Expect a small fix or two on first deploy, and run `npm run smoke` as soon as it is live.

## Folder map

```
backend/
  src/verify/      GET /verify/{collectorId}        PUBLIC verify page API (green / red)
  src/collectors/  create card + QR, list, QR image, revoke
  src/proofs/      presigned upload URL, record proof, view proof
  src/orgs/        register org, list verified orgs, my org, document upload URL
  src/admin/       review queue, set tier, view documents
  src/lib/         db, s3, http, auth, validation helpers
  seed/            seed.js (sample data) + data.js (fixed IDs)
  scripts/         make-qr.js, get-token.js, flow-check.js (plan section 12 test script)
  test/            unit tests (node:test, no AWS needed)
infra/             schema.md (give to Person A), tables.yaml, functions.yaml (SAM fragments)
frontend-snippets/ VerifyPage.jsx (for Person B), proofCapture.js
```

## 1. Set up (Windows, cmd or PowerShell)

```
cd backend
npm install
copy .env.example .env
npm test
```

`npm test` needs no AWS and should show `pass 34`. Needs Node 20.6 or newer (for `--env-file`).

Fill `.env` once Person A deploys the stack (table names, bucket names, app URL, API URL).
Never commit `.env`.

## 2. Hand over to Person A first (Gate 1)

1. Send `infra/schema.md`. It lists tables, GSIs (including the NEW ones my code needs), and item shapes.
2. Send `infra/tables.yaml` and `infra/functions.yaml` as starting points for the SAM template.
3. Tell A about the API additions listed at the bottom of `schema.md`.
4. Agree the table names. All code reads them from environment variables, so nothing is hard-coded.

## 3. Load the sample data

```
npm run seed:dry                                   (no AWS needed: prints what it would write)
node --env-file=.env seed/seed.js                  (writes data, uploads a placeholder proof image)
node --env-file=.env seed/seed.js --reset --yes    (deletes EVERYTHING in the 5 tables first)
```

To demo as a seeded organisation, link it to a real login (sub is printed by `npm run token`):

```
node --env-file=.env seed/seed.js --owner org-sample-asha=<cognito-sub>
```

### Fixed demo IDs (stay the same after every reseed)

| What | ID | Shows |
| --- | --- | --- |
| Valid card | 11111111-1111-4111-8111-111111111111 | green VALID |
| Expired card | 22222222-2222-4222-8222-222222222222 | amber EXPIRED |
| Revoked card | 33333333-3333-4333-8333-333333333333 | red REVOKED |
| Card of unverified org | 44444444-4444-4444-8444-444444444444 | red NOT VERIFIED |
| Race-demo need | need-sample-blankets-race | 5 blankets, nobody pledged yet |
| Pledge with known code | pledge-sample-1 | code 482913 (still "pledged") |

Print QR sheets for these: `node --env-file=.env scripts/make-qr.js` then open `out/qr/index.html`.

## 4. Check it works once deployed

```
node --env-file=.env scripts/get-token.js you@example.com "Password123!"   (prints an ID token)
npm run smoke      public checks only: the 4 demo cards + public lists
npm run flow       full plan-section-12 test script (needs TOKEN_ORG, TOKEN_ADMIN, TOKEN_DONOR1, TOKEN_DONOR2)
```

`flow` assumes the response shapes of Person A's `/needs`, `/pledge` and `/confirm` endpoints (see the top of
`scripts/flow-check.js`). Adjust the few lines there if A's responses differ.

## 5. Design decisions worth mentioning in the writeup

* **Verify page:** only says VALID, EXPIRED, REVOKED or NOT VERIFIED. Never "fraud". Unknown or malformed IDs reveal nothing.
  An organisation that is not approved at Tier 1+ makes all its cards NOT VERIFIED, so downgrading an org is instant.
* **Proof photos:** private bucket, short-lived links. The time is set by the **server**, the phone's clock is stored separately.
  Location is recorded when the browser allows it. A proof is only accepted after the handoff code was confirmed.
* **Duplicate photo check:** rejects the exact same file reused for another pledge. It does not catch a re-photographed or edited image.
* **Honest limits (say these in the video or writeup):** browsers cannot force camera-only uploads; the app proves an item
  reached a verified organisation, not how it was used afterwards; all demo data is labelled SAMPLE; no payments.

## 6. Known gaps and things I could not verify

* Not run against real AWS. API Gateway event shapes (`event.resource`, Cognito claims) follow the REST API format.
  If A uses an HTTP API (v2) instead of a REST API, the route keys and claims location change.
* Cognito groups (`donor`, `org`, `admin`) must exist and users must be placed in them, or every call returns 403.
* S3 CORS must allow PUT from your Amplify domain (included in `tables.yaml` with `*`; tighten before submitting).
* The Authorization header should carry the raw ID token without "Bearer ".
* Document uploads are stored as-is (no virus scan). Fine for a hackathon; mention it as future work.
