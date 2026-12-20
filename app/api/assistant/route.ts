import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { isDemo } from "@/lib/accounts";
import { verify } from "@/lib/session";
import { snapshot } from "@/lib/store";
import { railkitEnabled } from "@/lib/provider-config";
import { findStationsByName, getStationRoute } from "@/lib/provider";
import { aiConfigured, answer, transcribe } from "@/lib/assistant";
import { allow } from "@/lib/rate-limit";
import type { Journey } from "@/lib/types";

export const dynamic = "force-dynamic";
const MAX_AUDIO = 4 * 1024 * 1024;
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function caller(request: Request) {
  const user = await currentUser();
  if (user && user.status !== "suspended")
    return { subject: user.id, ownerId: user.id, live: !isDemo() };
  if (isDemo()) {
    const id = verify((await cookies()).get("fog-session")?.value);
    if (id && /^[a-f0-9-]{36}$/.test(id))
      return { subject: id, ownerId: id, live: false };
  }
  const ip = (request.headers.get("x-forwarded-for") ?? "unknown")
    .split(",")[0]
    .trim();
  const hashed = createHash("sha256").update(ip).digest("hex").slice(0, 24);
  return { subject: `PUBLIC#${hashed}`, ownerId: null, live: false };
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Forbidden." }, 403);
  const who = await caller(request);
  const signedOut = who.ownerId === null;
  const [perMinute, perDay] = signedOut ? [5, 30] : [12, 200];
  const allowed =
    (await allow(who.subject, "ASK", perMinute, 60)) &&
    (await allow(who.subject, "ASKDAY", perDay, 86400)) &&
    (!signedOut || (await allow("PUBLIC", "ASKDAY", 1500, 86400)));
  if (!allowed)
    return json(
      { error: "You've asked a lot in a short time. Try again in a minute." },
      429,
    );

  let text = "";
  let transcript: string | undefined;
  const type = request.headers.get("content-type") ?? "";
  if (type.startsWith("multipart/form-data")) {
    if (!aiConfigured())
      return json({ error: "Voice questions aren't switched on yet." }, 503);
    const form = await request.formData().catch(() => null);
    const audio = form?.get("audio");
    if (!(audio instanceof Blob) || audio.size === 0)
      return json({ error: "No recording arrived. Try again." }, 400);
    if (audio.size > MAX_AUDIO)
      return json({ error: "That recording is too long." }, 413);
    if (
      !/^(audio|video)\/(webm|ogg|mp4|mpeg|wav|x-wav|m4a|x-m4a|aac)/.test(
        audio.type,
      )
    )
      return json({ error: "Unsupported recording format." }, 415);
    try {
      const ext =
        audio.type.includes("mp4") || audio.type.includes("m4a")
          ? "m4a"
          : audio.type.includes("ogg")
            ? "ogg"
            : audio.type.includes("wav")
              ? "wav"
              : "webm";
      transcript = await transcribe(audio, `question.${ext}`);
    } catch {
      return json(
        { error: "We couldn't hear that clearly. Try again or type it." },
        502,
      );
    }
    text = transcript;
    if (!text)
      return json({ error: "We didn't catch any words. Try again." }, 422);
  } else {
    const body = z
      .object({ query: z.string().trim().min(2).max(400) })
      .safeParse(await request.json().catch(() => null));
    if (!body.success)
      return json({ error: "Ask a question of up to 400 characters." }, 400);
    text = body.data.query;
  }

  let journeys: Journey[] | null = null;
  if (who.ownerId) journeys = (await snapshot(who.ownerId)).journeys;
  const live = who.live && railkitEnabled();
  const result = await answer(text, {
    journeys,
    lookupStation: live
      ? async (name) => {
          const [first] = await findStationsByName(name);
          return first ? { code: first.code, name: first.name } : null;
        }
      : undefined,
    lookupRoute: live ? getStationRoute : undefined,
    planHref: ({ from, via, to, date }) =>
      signedOut
        ? { href: "/signup", label: "Create a free account to search trains" }
        : {
            href: `/search?${new URLSearchParams({ from, via, to, date })}`,
            label: "Find trains for this connection",
          },
  });
  return json({ ...result, transcript });
}
