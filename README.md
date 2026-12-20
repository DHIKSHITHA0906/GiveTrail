<<<<<<< HEAD
# GiveTrail frontend

React 18 + Vite single-page app for GiveTrail (Team FrozenX, Winter Hacks 2026). Donor, organisation and admin screens, Cognito login, and a public QR verify page.

## Requirements
Node 18 or newer and npm.

## Install, run, build
    npm install
    cp .env.example .env     # then fill in the values (see below)
    npm run dev              # local dev server
    npm run build            # production build into dist/
    npm run preview          # serve the build locally

## Environment variables (all in `.env`, never committed)
| Variable | Meaning |
| --- | --- |
| VITE_API_URL | API Gateway URL including the stage, no trailing slash |
| VITE_COGNITO_POOL_ID | Cognito User Pool ID |
| VITE_COGNITO_CLIENT_ID | Cognito app client ID (no client secret) |
| VITE_AUTH_BEARER | `true` sends `Authorization: Bearer <token>`; default `false` sends the raw token. Flip it if protected calls return 401 |
| VITE_COGNITO_FLOW | Set `USER_PASSWORD_AUTH` only if login says the SRP flow is not enabled |
| VITE_ENABLE_PASSPORT | `false` hides the Impact Passport |

If `VITE_API_URL` is empty the app runs on built-in SAMPLE mock data with a "Demo login as" menu. With it set, no mock data is used.

## Roles and pages
The role comes from the user's Cognito group (`donor`, `org`, `admin`) in the ID token.
- Public: needs board `/`, verify page `/verify/:collectorId`, `/login`, `/signup`
- Donor: `/me` (pledges, handoff code, proof photo), `/passport` (badges, certificates)
- Organisation: `/org` (register, upload documents, post needs, collector QR cards, confirm handoffs, upload proof)
- Admin: `/admin` (review organisations, view documents, set tier or reject, revoke a card, run cold-night check)

## Deploy on AWS Amplify
1. Push this repo to GitHub.
2. Amplify console > Host web app > GitHub > pick the repo and branch. `amplify.yml` is picked up automatically.
3. App settings > Environment variables: add the variables above (at least the first three).
4. Hosting > Rewrites and redirects: add source `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>`, target `/index.html`, type `200 (Rewrite)`. Without it, QR links such as `/verify/<id>` return 404.
5. Backend: set `VERIFY_BASE_URL` to the Amplify URL (no trailing slash) so QR codes open `/verify/<id>`. Enable CORS for the Amplify domain on the API and the S3 buckets (PUT for uploads).

## Push to GitHub
    git init && git checkout -b main
    git add . && git commit -m "GiveTrail frontend"
    git remote add origin <your-repo-url>
    git push -u origin main
`.env` is git-ignored; share real values privately.

## API endpoints used
Public: GET /orgs, GET /needs, GET /verify/{id}. Organisation: POST /orgs, GET /orgs/mine, POST /orgs/{id}/docs/upload-url, POST /needs, POST /pledges/{id}/confirm, POST /pledges/{id}/proof/upload-url, POST /pledges/{id}/proof, POST /collectors, GET /collectors, POST /collectors/{id}/revoke. Donor: POST /needs/{id}/pledge, GET /pledges/mine, GET /passport, GET /passport/certificates/{id}, GET /pledges/{id}/proof. Admin: GET /admin/orgs, PATCH /admin/orgs/{id}/tier, GET /admin/orgs/{id}/docs, POST /admin/run-cold-check.

## Unfinished or dependent on the backend
1. Not yet tested against the live API and Cognito (needs the demo accounts).
2. `GET /pledges/org` is not in the backend list, so organisations confirm handoffs with the donor's pledge reference and code instead of picking from a list.
3. New sign-ups have no role until the backend adds them to a Cognito group. The app shows a notice. Confirm how roles are assigned.
4. `GET /pledges/mine` should return `needTitle`; otherwise donors see "Your pledge".
5. No token refresh: after the ID token expires (about an hour) the user logs in again. No forgot-password screen.
6. Bearer vs raw token header is unconfirmed (see VITE_AUTH_BEARER).
7. Needs and pledge response shapes are read defensively and should be confirmed.
=======
# GiveTrail
GiveTrail – Verified Community Donations
>>>>>>> f784b0b0215590d8eb6623e16550397d6ac20eca
