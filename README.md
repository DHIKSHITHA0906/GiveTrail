# GiveTrail – Verified Community Donation Coordination Platform

<p align="center">
  <strong>Connecting donors with community needs through transparent, trackable donations.</strong>
</p>

<p align="center">
  <a href="https://givetrail.amplify.app">Live Application</a> ·
  <a href="https://github.com/DHIKSHITHA0906/GiveTrail">GitHub Repository</a>
</p>

## 1. About the Project

GiveTrail is a community donation coordination platform that connects donors with local organisations that need essential items.

Traditional donation coordination often relies on scattered messages, phone calls and manual records. Donors may find it difficult to identify genuine organisations, discover their current requirements or track what happens after making a contribution.

GiveTrail brings these activities into one platform. Organisations can publish specific needs, donors can pledge items, and organisations can confirm handoffs and upload proof of received donations. Administrators can review organisation registrations and manage verification levels.

The platform is designed to improve coordination, accountability and transparency in local, in-kind donations.

**Live application:** https://givetrail.amplify.app

**GitHub repository:** https://github.com/DHIKSHITHA0906/GiveTrail

> The deployed demonstration uses clearly labelled SAMPLE records. These are demonstration records, not claims of real-world verified donations.

## 2. Key Features

### Donor
- Browse community donation needs.
- Explore organisations and their requirements.
- Pledge items against specific needs.
- Track pledges and handoff status.
- View donation proof where available.
- Access an Impact Passport with contribution history, badges and printable certificates.

### Organisation
- Register an organisation.
- Submit supporting documents.
- Publish and manage donation needs.
- Manage collectors and their QR-based identification.
- Confirm donation handoffs.
- Upload proof photographs for received donations.

### Administrator
- Review organisation registrations.
- View submitted verification documents.
- Assign organisation verification tiers or reject applications.
- Manage collector access, including revocation.
- Run data-quality checks on donation needs.

### Public Verification
- Scan or open collector QR codes.
- Verify collector status through a public verification page.

## 3. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, Vite, JavaScript, CSS |
| Routing | React Router |
| Authentication client | Amazon Cognito Identity SDK |
| Backend | Node.js, AWS SDK for JavaScript v3 |
| API | Amazon API Gateway |
| Serverless compute | AWS Lambda |
| Database | Amazon DynamoDB |
| File storage | Amazon S3 |
| Authentication | Amazon Cognito |
| Frontend hosting | AWS Amplify Hosting |
| Infrastructure as Code | AWS SAM and AWS CloudFormation |
| Build tooling | npm, Vite, esbuild |
| Testing | Node.js built-in test runner |

## 4. System Architecture

```mermaid
flowchart TD
    U[Donor / Organisation / Admin]
    F[React + Vite Frontend]
    A[AWS Amplify Hosting]
    C[Amazon Cognito]
    G[Amazon API Gateway]
    L[AWS Lambda Functions]
    D[(Amazon DynamoDB)]
    S[(Amazon S3)]
    
    U --> A
    A --> F
    F <--> C
    F --> G
    G --> L
    L <--> D
    L <--> S
```

### Architecture Flow

1. The React application is hosted on AWS Amplify.
2. Amazon Cognito authenticates users and provides role-based identity through Cognito groups.
3. API requests are sent to Amazon API Gateway with the user's authentication token.
4. API Gateway invokes the appropriate Lambda function.
5. Lambda functions process application logic and access DynamoDB.
6. S3 stores organisation documents and donation proof photographs.
7. Presigned S3 URLs support controlled file uploads and retrieval.

### Backend Modules

The backend is divided into separate Lambda modules:

- `admin` – organisation review, tier management and cold checks.
- `collectors` – collector registration, QR generation and revocation.
- `needs` – donation need creation and discovery.
- `orgs` – organisation registration and document handling.
- `pledges` – donor pledges and handoff confirmation.
- `proofs` – proof upload and retrieval.
- `passport` – donor contribution history and certificates.
- `verify` – public collector verification.

## 5. AWS Services Used

| AWS Service | Purpose |
|---|---|
| AWS Amplify Hosting | Hosts and deploys the React frontend from GitHub. |
| Amazon Cognito | User authentication and role-based access. |
| Amazon API Gateway | Exposes REST API endpoints. |
| AWS Lambda | Runs serverless backend operations. |
| Amazon DynamoDB | Stores organisations, collectors, needs, pledges and proof metadata. |
| Amazon S3 | Stores organisation documents and proof photographs. |
| AWS CloudFormation | Provisions infrastructure through the SAM deployment. |
| AWS SAM | Defines, builds and deploys the serverless application. |

### AWS Open-Source Tools

- **AWS SAM CLI:** Used to validate, build and deploy the serverless application.
- **AWS SDK for JavaScript v3:** Used by backend modules to communicate with Cognito, DynamoDB and S3.
- **Node.js:** Runtime used for backend functions and scripts.

## 6. Database Design

GiveTrail uses five DynamoDB tables:

| Table | Purpose |
|---|---|
| `GiveTrail-Orgs` | Organisation profiles and verification details. |
| `GiveTrail-Collectors` | Collector records and status. |
| `GiveTrail-Needs` | Donation requirements published by organisations. |
| `GiveTrail-Pledges` | Donor pledges and handoff status. |
| `GiveTrail-Proofs` | Donation proof metadata and image references. |

The tables use primary keys and secondary indexes to support application queries. The infrastructure definitions are available in `infra/tables.yaml`.

## 7. Repository Structure

```text
GiveTrail/
│
├── src/                       # React frontend
│   ├── App.jsx
│   ├── pages.jsx
│   ├── Login.jsx
│   ├── SignUp.jsx
│   ├── VerifyPage.jsx
│   ├── ImpactPassport.jsx
│   ├── api.js
│   ├── cognito.js
│   ├── proofCapture.js
│   └── styles.css
│
├── backend/
│   ├── src/
│   │   ├── admin/
│   │   ├── collectors/
│   │   ├── lib/
│   │   ├── needs/
│   │   ├── orgs/
│   │   ├── passport/
│   │   ├── pledges/
│   │   ├── proofs/
│   │   └── verify/
│   ├── seed/                  # Sample data generation
│   ├── scripts/               # Utility and flow-check scripts
│   └── test/                  # Backend tests
│
├── infra/
│   ├── functions.yaml
│   ├── passport-function.yaml
│   ├── schema.md
│   └── tables.yaml
│
├── docs/                      # Additional project documentation
├── template.yaml              # Main AWS SAM template
├── samconfig.toml             # SAM deployment configuration
├── amplify.yml                # Amplify build configuration
├── .env.example               # Frontend environment template
├── package.json
└── README.md
```

## 8. Run the Frontend Locally

### Prerequisites

- Node.js 20 or newer.
- npm.
- Git.

### Installation

```bash
git clone https://github.com/DHIKSHITHA0906/GiveTrail.git
cd GiveTrail
npm ci
```

Create a local `.env` file using `.env.example` and configure the application environment variables.

```bash
npm run dev
```

The development server will display its local URL in the terminal.

### Production Build

```bash
npm run build
npm run preview
```

The production build is generated in the `dist/` directory.

## 9. Environment Configuration

The frontend uses the following environment variables:

| Variable | Description |
|---|---|
| `VITE_API_URL` | API Gateway base URL, including the stage. |
| `VITE_COGNITO_POOL_ID` | Cognito User Pool ID. |
| `VITE_COGNITO_CLIENT_ID` | Cognito application client ID. |
| `VITE_AUTH_BEARER` | Controls whether the API sends a Bearer token. |
| `VITE_COGNITO_FLOW` | Cognito authentication flow configuration. |
| `VITE_ENABLE_PASSPORT` | Enables or disables the Impact Passport. |

Use `.env.example` as the configuration reference. Never commit actual secrets or private credentials.

The deployed frontend uses environment variables configured in AWS Amplify.

## 10. Backend Setup and Deployment

The backend infrastructure is defined in `template.yaml` using AWS SAM.

### Validate and Build

From the project root:

```bash
sam validate --lint --template-file template.yaml
sam build --template-file template.yaml
```

### Deploy

```bash
sam deploy
```

The deployment provisions the configured serverless resources through AWS CloudFormation.

The deployment configuration is maintained in `samconfig.toml`. Review the AWS account, region and permissions before deploying.

### Frontend Deployment

The frontend is deployed using AWS Amplify Hosting.

The `amplify.yml` configuration defines:
- Dependency installation using `npm ci`.
- Production build using `npm run build`.
- Deployment of the generated `dist/` directory.

The deployed application is available at:

https://givetrail.amplify.app

## 11. API Overview

The backend exposes REST endpoints through API Gateway.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/orgs` | Browse organisations. |
| POST | `/orgs` | Register an organisation. |
| GET | `/orgs/mine` | Get the current organisation. |
| POST | `/orgs/{orgId}/docs/upload-url` | Generate a document upload URL. |
| GET | `/needs` | Browse donation needs. |
| POST | `/needs` | Create a donation need. |
| POST | `/needs/{needId}/pledge` | Pledge items. |
| GET | `/pledges/mine` | View donor pledges. |
| GET | `/pledges/org` | View organisation pledges. |
| POST | `/pledges/{pledgeId}/confirm` | Confirm a handoff. |
| POST | `/pledges/{pledgeId}/proof/upload-url` | Generate a proof upload URL. |
| POST | `/pledges/{pledgeId}/proof` | Record donation proof. |
| GET | `/pledges/{pledgeId}/proof` | Retrieve donation proof. |
| POST | `/collectors` | Register a collector. |
| GET | `/collectors` | List collectors. |
| GET | `/collectors/{collectorId}/qr` | Retrieve collector QR information. |
| POST | `/collectors/{collectorId}/revoke` | Revoke a collector. |
| GET | `/verify/{collectorId}` | Verify a collector publicly. |
| GET | `/admin/orgs` | Review organisation applications. |
| PATCH | `/admin/orgs/{orgId}/tier` | Update verification tier. |
| GET | `/admin/orgs/{orgId}/docs` | View organisation documents. |
| POST | `/admin/run-cold-check` | Run data-quality checks. |
| GET | `/passport` | Retrieve donor Impact Passport. |
| GET | `/passport/certificates/{pledgeId}` | Retrieve a donation certificate. |

Protected endpoints require the appropriate authenticated user role.

## 12. Testing

Backend tests use Node.js's built-in test runner.

Run:

```bash
cd backend
npm ci
npm test
```

The backend test suite has previously passed **40 tests** in the development environment.

The project also includes:
- Sample data generation scripts.
- QR generation utilities.
- API smoke-test and flow-check scripts.

Test results may vary with code or environment changes. Run the tests again before submitting changes.

## 13. Sample Data

The project includes fixed-ID sample records for demonstrating the application.

Sample records cover:
- Approved and pending organisations.
- Active, expired and revoked collectors.
- Different donation needs.
- Pledged and received donations.
- Sample donation proof records.

These records are intended for demonstration and testing. They should not be interpreted as actual beneficiary or donation records.

## 14. Security and Data Handling

- Authentication is handled through Amazon Cognito.
- Application roles are represented using Cognito groups.
- Protected API routes validate user identity and role.
- S3 file transfers use presigned URLs.
- Environment configuration is separated from source code.
- Sample data is labelled to distinguish it from real records.

For production use, deployment permissions should follow least-privilege IAM practices, and sample data should be replaced with properly verified operational records.

## 15. Future Improvements

- Expand organisation onboarding and verification workflows.
- Improve donor and organisation notification mechanisms.
- Add richer donation analytics and reporting.
- Strengthen automated end-to-end testing.
- Improve accessibility and mobile usability.
- Introduce production-grade operational monitoring and audit capabilities.

## 16. Team

**Team:** FrozenX  
**Event:** Winter Hacks 2026

GiveTrail was developed as a collaborative project involving frontend development, backend engineering, AWS infrastructure, integration and testing.

See the GitHub repository for the project source code and commit history.

---

<p align="center">
  <strong>GiveTrail – Making community donations easier to coordinate and track.</strong>
</p>