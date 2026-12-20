#!/usr/bin/env node
'use strict';
// Loads SAMPLE data into the DynamoDB tables.
//
//   node --env-file=.env seed/seed.js                    write sample data (overwrites same IDs)
//   node seed/seed.js --dry-run                          print what would be written, no AWS needed
//   node --env-file=.env seed/seed.js --reset --yes      delete ALL rows in all 5 tables first
//   node --env-file=.env seed/seed.js --owner org-sample-asha=<cognito-sub>
//        links a sample org to a real Cognito login so you can demo as that organisation
const { buildSeed, IDS } = require('./data');

function parseArgs(argv) {
  const args = { owners: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--reset') args.reset = true;
    else if (a === '--yes') args.yes = true;
    else if (a === '--no-upload') args.noUpload = true;
    else if (a === '--owner') {
      const [orgId, sub] = String(argv[++i] || '').split('=');
      if (!orgId || !sub) throw new Error('--owner needs orgId=cognitoSub');
      args.owners[orgId] = sub;
    } else throw new Error(`Unknown option: ${a}`);
  }
  return args;
}

async function resetAll(db) {
  const { BatchWriteCommand } = require('@aws-sdk/lib-dynamodb');
  for (const logical of Object.keys(db.KEYS)) {
    const keyName = db.KEYS[logical];
    const rows = await db.scan(logical, {});
    for (let i = 0; i < rows.length; i += 25) {
      const batch = rows.slice(i, i + 25).map((r) => ({ DeleteRequest: { Key: { [keyName]: r[keyName] } } }));
      await db.client.send(new BatchWriteCommand({ RequestItems: { [db.tableName(logical)]: batch } }));
    }
    console.log(`  cleared ${logical}: ${rows.length} rows`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const data = buildSeed(new Date(), { owners: args.owners });

  const counts = `${data.orgs.length} orgs, ${data.collectors.length} collectors, ${data.needs.length} needs, ${data.pledges.length} pledges, ${data.proofs.length} proofs`;
  if (args.dryRun) {
    console.log(`[dry run] would write: ${counts}`);
    for (const n of data.needs) console.log(`  need ${n.needId}: needed ${n.needed}, remaining ${n.remaining}, received ${n.received}`);
    return;
  }

  const db = require('../src/lib/db');
  if (args.reset) {
    if (!args.yes) {
      console.error('--reset deletes EVERY row in all five tables (including your teammates\' test data).\nRe-run with --reset --yes if you are sure.');
      process.exit(1);
    }
    console.log('Resetting tables...');
    await resetAll(db);
  }

  for (const logical of ['orgs', 'collectors', 'needs', 'pledges', 'proofs']) {
    for (const item of data[logical]) await db.put(logical, item);
  }
  console.log(`Seeded: ${counts}`);

  if (!args.noUpload && process.env.PROOFS_BUCKET) {
    const { PutObjectCommand } = require('@aws-sdk/client-s3');
    const { s3 } = require('../src/lib/s3');
    await s3.send(new PutObjectCommand({ Bucket: process.env.PROOFS_BUCKET, Key: data.placeholder.key, Body: data.placeholder.buffer, ContentType: 'image/png' }));
    console.log(`Uploaded placeholder proof image to s3://${process.env.PROOFS_BUCKET}/${data.placeholder.key}`);
  } else {
    console.log('Skipped placeholder proof image (no PROOFS_BUCKET set or --no-upload).');
  }

  const base = (process.env.VERIFY_BASE_URL || 'https://YOUR-APP').replace(/\/$/, '');
  console.log('\nDemo cheat sheet');
  console.log(`  Valid card:     ${base}/verify/${IDS.collectors.ashaValid}`);
  console.log(`  Expired card:   ${base}/verify/${IDS.collectors.ashaExpired}`);
  console.log(`  Revoked card:   ${base}/verify/${IDS.collectors.ashaRevoked}`);
  console.log(`  Not verified:   ${base}/verify/${IDS.collectors.pendingOrgCard}`);
  console.log(`  Race demo need: ${IDS.needs.blanketsRace} (5 blankets, nobody has pledged yet)`);
  console.log('  Handoff codes:  pledge-sample-1 = 482913 (still pledged)');
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
