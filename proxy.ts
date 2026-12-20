import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { sign, verify } from "./lib/session";
export function proxy(request: NextRequest) {
  // In AWS mode, signed-out visitors to the root see the landing page instead of a login redirect.
  const landing =
    request.nextUrl.pathname === "/" &&
    process.env.DATA_MODE === "aws" &&
    !verify(request.cookies.get("fog-auth")?.value);
  const pass = (init?: Parameters<typeof NextResponse.next>[0]) =>
    landing
      ? NextResponse.rewrite(new URL("/welcome", request.url), init)
      : NextResponse.next(init);
  const existing = request.cookies.get("fog-session")?.value;
  if (verify(existing)) return pass();
  const value = sign(randomUUID());
  const headers = new Headers(request.headers);
  request.cookies.set("fog-session", value);
  headers.set("cookie", request.cookies.toString());
  const response = pass({ request: { headers } });
  response.cookies.set("fog-session", value, {
    httpOnly: true,
    sameSite: "lax",
    secure:
      process.env.NODE_ENV === "production" && process.env.DATA_MODE === "aws",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
