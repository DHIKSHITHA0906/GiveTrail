# GiveTrail DynamoDB schema (Person C -> hand this to Person A)

All tables: on-demand billing (PAY_PER_REQUEST), partition key only, string keys.
Matches section 7 of the team plan, plus the extra indexes the Person C code needs (marked NEW).

| Table | Partition key | Indexes (GSI) |
| --- | --- | --- |
| Orgs | `orgId` | `ownerUserId-index` on `ownerUserId` (NEW)  |
| Collectors | `collectorId` (random UUID) | `orgId-index` on `orgId` (NEW) |
| Needs | `needId` | `city-index` on `city` |
| Pledges | `pledgeId` | `donorId-index` on `donorId`, `needId-index` on `needId` |
| Proofs | `proofId` | `imageHash-index` on `imageHash` (NEW, for the duplicate photo check) |

All GSIs use projection type ALL.

## Item shapes

**Orgs**: orgId, name, type (orphanage | shelter | elder_care | school | other), city, regNumber, darpanId?, tier (0|1|2), status (pending | approved | rejected), ownerUserId (Cognito sub), docKeys [{key, fileName, contentType, addedAt}], createdAt, reviewedBy?, reviewedAt?, isSample

**Collectors**: collectorId, orgId, name, validUntil (ISO), status (active | revoked), createdAt, createdBy?, revokedAt?, revokedBy?, isSample

**Needs**: needId, orgId, city, category (blankets | clothes | food | books | stationery | ...), title, needed, remaining, received, priority (number, higher = shown first), status (open | closed), createdAt, isSample

**Pledges**: pledgeId, needId, donorId (Cognito sub), qty, code (6 digits), status (pledged | received | proof_uploaded), createdAt, receivedAt?, proofId?, proofAt?, isSample

**Proofs**: proofId, pledgeId, orgId, s3Key, imageHash (sha256 hex), lat?, lng?, locationRecorded, takenAt (SERVER time), clientTakenAt?, isSample

## Counter rule (no over-pledging) - Person A owns this

`remaining` is a stored counter. Pledge with:

    UpdateExpression:    SET remaining = remaining - :q
    ConditionExpression: remaining >= :q

If the condition fails, return 409 with `{ error: "Only N left", code: "NOT_ENOUGH_LEFT" }`.
On handoff confirm, `received = received + :q` in the same transaction as the pledge status change.

## Cognito groups

`donor`, `org`, `admin`. The Person C Lambdas read the `cognito:groups` claim from the API Gateway
Cognito authorizer. Users must be added to a group (a post-confirmation Lambda, or manually for the demo accounts).

## API additions beyond the frozen contract (tell the team!)

| Method and path | Who | Why |
| --- | --- | --- |
| GET /orgs/mine | org | Org dashboard needs its own record and tier |
| POST /collectors/{id}/revoke | org owner or admin | Plan says admin revokes, and the test script revokes a card |
| GET /collectors | org | List my cards |
| GET /collectors/{id}/qr | org or admin | QR image for a card |
| GET /pledges/{id}/proof | donor, org, admin | Donor sees the proof (private S3 -> short-lived link) |
| GET /admin/orgs/{id}/docs | admin | Admin must open the uploaded documents to verify |

`POST /orgs` and `GET /orgs` are also in the Person C code (small). Check with A that nobody builds them twice.
