import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { sign, verify } from "./lib/session";
export function proxy(request: NextRequest) {
  const existing = request.cookies.get("fog-session")?.value;
  if (verify(existing)) return NextResponse.next();
  const value = sign(randomUUID());
  const headers = new Headers(request.headers);
  request.cookies.set("fog-session", value);
  headers.set("cookie", request.cookies.toString());
  const response = NextResponse.next({ request: { headers } });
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
