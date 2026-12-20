import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verify } from "./session";
import { getSession, getTraveller, isDemo } from "./accounts";
import { liveAdmin, verifiedAccess, verifiedClaims } from "./cognito";
export const currentUser = cache(async () => {
  const jar = await cookies();
  const id = verify(jar.get("fog-auth")?.value);
  if (!id) return null;
  const session = await getSession(id);
  if (!session) return null;
  const user = await getTraveller(session.ownerId);
  if (!user || !user.verified) return null;
  if (!isDemo()) {
    try {
      if (!session.idToken || !session.accessToken) return null;
      const [claims, identity] = await Promise.all([
        verifiedClaims(session.idToken),
        verifiedAccess(session.accessToken),
      ]);
      if (
        claims.sub !== user.id ||
        identity.id !== user.id ||
        identity.email !== user.email
      )
        return null;
    } catch (e) {
      if (
        [
          "NotAuthorizedException",
          "JwtExpiredError",
          "JwtInvalidTokenError",
          "JwtInvalidClaimError",
        ].includes((e as Error).name)
      )
        return null;
      throw e;
    }
  }
  return user;
});
export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.status === "suspended") redirect("/suspended");
  return user;
}
export async function owner() {
  const user = await currentUser();
  if (user) {
    if (user.status === "suspended") redirect("/suspended");
    return user.id;
  }
  if (!isDemo()) redirect("/login");
  const id = verify((await cookies()).get("fog-session")?.value);
  if (!id || !/^[a-f0-9-]{36}$/.test(id))
    throw new Error("Session unavailable. Refresh the page.");
  return id;
}
export async function requireAdmin() {
  const user = await requireUser();
  const allowed = isDemo()
    ? user.role === "admin"
    : await liveAdmin(user.username || user.email);
  if (!allowed) redirect("/forbidden");
  return user;
}
