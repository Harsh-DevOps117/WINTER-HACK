import {
  CognitoIdentityProviderClient,
  AdminListGroupsForUserCommand,
  GetUserCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { CognitoJwtVerifier } from "aws-jwt-verify";
export const cognito = new CognitoIdentityProviderClient({
  region: process.env.AWS_REGION || "ap-south-1",
});
export const clientId = () => {
  if (!process.env.COGNITO_CLIENT_ID)
    throw new Error("Cognito app client is not configured.");
  return process.env.COGNITO_CLIENT_ID;
};
let verifier: ReturnType<typeof CognitoJwtVerifier.create> | undefined;
export async function verifiedClaims(idToken: string) {
  if (!process.env.COGNITO_USER_POOL_ID)
    throw new Error("Cognito user pool is not configured.");
  verifier ??= CognitoJwtVerifier.create({
    userPoolId: process.env.COGNITO_USER_POOL_ID,
    clientId: clientId(),
    tokenUse: "id",
  });
  return verifier.verify(idToken);
}
export async function verifiedAccess(accessToken: string) {
  const r = await cognito.send(
    new GetUserCommand({ AccessToken: accessToken }),
  );
  const attrs = Object.fromEntries(
    (r.UserAttributes || []).map((a) => [a.Name, a.Value]),
  );
  if (attrs.email_verified !== "true" || !attrs.sub || !attrs.email)
    throw new Error("A verified email is required.");
  return {
    id: attrs.sub,
    email: attrs.email,
    name: attrs.name || attrs.email.split("@")[0],
    username: r.Username!,
  };
}
export async function liveAdmin(username: string) {
  let cursor: string | undefined;
  do {
    const r = await cognito.send(
      new AdminListGroupsForUserCommand({
        UserPoolId: process.env.COGNITO_USER_POOL_ID,
        Username: username,
        NextToken: cursor,
      }),
    );
    if (r.Groups?.some((g) => g.GroupName === "admins")) return true;
    cursor = r.NextToken;
  } while (cursor);
  return false;
}
