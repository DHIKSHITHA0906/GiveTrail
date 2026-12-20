'use strict';
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
} = require('@aws-sdk/lib-dynamodb');

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

// Logical name -> environment variable that holds the real table name.
const ENV = {
  orgs: 'ORGS_TABLE',
  collectors: 'COLLECTORS_TABLE',
  needs: 'NEEDS_TABLE',
  pledges: 'PLEDGES_TABLE',
  proofs: 'PROOFS_TABLE',
};
// Logical name -> partition key attribute.
const KEYS = {
  orgs: 'orgId',
  collectors: 'collectorId',
  needs: 'needId',
  pledges: 'pledgeId',
  proofs: 'proofId',
};

function tableName(logical) {
  const envName = ENV[logical];
  if (!envName) throw new Error(`Unknown table: ${logical}`);
  const value = process.env[envName];
  if (!value) throw new Error(`Missing environment variable ${envName}`);
  return value;
}

const isConditionFailed = (e) => !!e && e.name === 'ConditionalCheckFailedException';
const isTxCanceled = (e) => !!e && e.name === 'TransactionCanceledException';

const orUndefined = (obj) => (obj && Object.keys(obj).length ? obj : undefined);

async function get(logical, key) {
  const r = await client.send(new GetCommand({ TableName: tableName(logical), Key: key }));
  return r.Item || null;
}

async function put(logical, item, { condition, names, values } = {}) {
  await client.send(
    new PutCommand({
      TableName: tableName(logical),
      Item: item,
      ConditionExpression: condition,
      ExpressionAttributeNames: orUndefined(names),
      ExpressionAttributeValues: orUndefined(values),
    })
  );
  return item;
}

async function update(logical, key, { update: expr, condition, names, values }) {
  const r = await client.send(
    new UpdateCommand({
      TableName: tableName(logical),
      Key: key,
      UpdateExpression: expr,
      ConditionExpression: condition,
      ExpressionAttributeNames: orUndefined(names),
      ExpressionAttributeValues: orUndefined(values),
      ReturnValues: 'ALL_NEW',
    })
  );
  return r.Attributes;
}

async function query(logical, { index, keyCondition, filter, names, values, limit, forward = true }) {
  const items = [];
  let startKey;
  do {
    const r = await client.send(
      new QueryCommand({
        TableName: tableName(logical),
        IndexName: index,
        KeyConditionExpression: keyCondition,
        FilterExpression: filter,
        ExpressionAttributeNames: orUndefined(names),
        ExpressionAttributeValues: orUndefined(values),
        ScanIndexForward: forward,
        ExclusiveStartKey: startKey,
      })
    );
    items.push(...(r.Items || []));
    startKey = r.LastEvaluatedKey;
  } while (startKey && (!limit || items.length < limit));
  return limit ? items.slice(0, limit) : items;
}

// Fine at hackathon scale (hundreds of rows). Use a GSI if data grows.
async function scan(logical, { filter, names, values, limit } = {}) {
  const items = [];
  let startKey;
  do {
    const r = await client.send(
      new ScanCommand({
        TableName: tableName(logical),
        FilterExpression: filter,
        ExpressionAttributeNames: orUndefined(names),
        ExpressionAttributeValues: orUndefined(values),
        ExclusiveStartKey: startKey,
      })
    );
    items.push(...(r.Items || []));
    startKey = r.LastEvaluatedKey;
  } while (startKey && (!limit || items.length < limit));
  return limit ? items.slice(0, limit) : items;
}

// items: [{ Put: {TableName, Item, ConditionExpression...} }, { Update: {...} }]
async function transact(items) {
  await client.send(new TransactWriteCommand({ TransactItems: items }));
}

module.exports = {
  client,
  ENV,
  KEYS,
  tableName,
  isConditionFailed,
  isTxCanceled,
  get,
  put,
  update,
  query,
  scan,
  transact,
};
