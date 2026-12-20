#!/usr/bin/env node
'use strict';
// Gets a Cognito ID token for a test user, to paste into TOKEN_ORG / TOKEN_ADMIN / TOKEN_DONOR1 / TOKEN_DONOR2.
//   node --env-file=.env scripts/get-token.js user@example.com 'Password123!'
// Needs COGNITO_CLIENT_ID and the app client must allow ALLOW_USER_PASSWORD_AUTH (ask Person A).
const { CognitoIdentityProviderClient, InitiateAuthCommand } = require('@aws-sdk/client-cognito-identity-provider');

async function main() {
  const [username, password] = process.argv.slice(2);
  if (!username || !password || !process.env.COGNITO_CLIENT_ID) {
    throw new Error('Usage: node --env-file=.env scripts/get-token.js <email> <password>   (and set COGNITO_CLIENT_ID)');
  }
  const client = new CognitoIdentityProviderClient({});
  const r = await client.send(
    new InitiateAuthCommand({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: process.env.COGNITO_CLIENT_ID,
      AuthParameters: { USERNAME: username, PASSWORD: password },
    })
  );
  const token = r.AuthenticationResult && r.AuthenticationResult.IdToken;
  if (!token) throw new Error(`No token returned. Challenge: ${r.ChallengeName || 'unknown'}`);
  const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  console.error(`sub: ${payload.sub}   groups: ${JSON.stringify(payload['cognito:groups'] || [])}`);
  console.log(token);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
