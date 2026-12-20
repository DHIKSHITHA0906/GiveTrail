// All Cognito calls live here. IDs come from VITE_COGNITO_POOL_ID / VITE_COGNITO_CLIENT_ID.
import { CognitoUserPool, CognitoUser, AuthenticationDetails, CognitoUserAttribute } from 'amazon-cognito-identity-js';

const pool = () => new CognitoUserPool({ UserPoolId: import.meta.env.VITE_COGNITO_POOL_ID, ClientId: import.meta.env.VITE_COGNITO_CLIENT_ID });
const user = (email) => new CognitoUser({ Username: email, Pool: pool() });
const cb = (resolve, reject) => (err, res) => (err ? reject(err) : resolve(res));

export function signIn(email, password) {
  return new Promise((resolve, reject) => {
    const u = user(email);
    if (import.meta.env.VITE_COGNITO_FLOW === 'USER_PASSWORD_AUTH') u.setAuthenticationFlowType('USER_PASSWORD_AUTH');
    u.authenticateUser(new AuthenticationDetails({ Username: email, Password: password }), {
      onSuccess: (s) => { localStorage.setItem('idToken', s.getIdToken().getJwtToken()); resolve(); },
      onFailure: reject,
      newPasswordRequired: () => reject(new Error('This account needs a permanent password. Ask the team to set one in the Cognito console.')),
    });
  });
}
export const signUp = (email, password) => new Promise((res, rej) => pool().signUp(email, password, [new CognitoUserAttribute({ Name: 'email', Value: email })], null, cb(res, rej)));
export const confirmSignUp = (email, code) => new Promise((res, rej) => user(email).confirmRegistration(code, true, cb(res, rej)));
export const resendCode = (email) => new Promise((res, rej) => user(email).resendConfirmationCode(cb(res, rej)));
