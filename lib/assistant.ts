import "server-only";
import { z } from "zod";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import {
  basicInterpret,
  parseDate,
  withinWeek,
  type Intent,
  type Interpretation,
} from "./assistant-basic";
import { findStation } from "./stations";
import { journeyPath, type JourneyPath } from "./route-path";
import { istDate } from "./provider-date";
import { time, dateLabel, statusLabel } from "./format";
import type { Journey } from "./types";

export type ResolvedStation = { code: string; name: string };
export type AssistantResult = {
  transcript?: string;
  intent: Intent;
  reply: string;
  plan?: {
    from: ResolvedStation | null;
    via: ResolvedStation | null;
    to: ResolvedStation | null;
    viaSuggested: boolean;
    date: string;
  };
  action?: { href: string; label: string };
  path?: JourneyPath | null;
  engine: "groq" | "basic";
};
export type AssistantContext = {
  /** Signed-in traveller or demo workspace; null for signed-out visitors. */
  journeys: Journey[] | null;
  /** Live station lookups spend the shared RailKit allowance. */
  lookupStation?: (name: string) => Promise<ResolvedStation | null>;
  lookupRoute?: Parameters<typeof journeyPath>[3];
  /** Where a complete plan should send the traveller. */
  planHref: (q: { from: string; via: string; to: string; date: string }) => {
    href: string;
    label: string;
  };
  now?: Date;
};

const CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";
const AUDIO_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const model = () => process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const audioModel = () =>
  process.env.GROQ_TRANSCRIBE_MODEL || "whisper-large-v3-turbo";

export const aiConfigured = () =>
  Boolean(process.env.GROQ_API_KEY || process.env.GROQ_SECRET_PARAMETER);

let keyPromise: Promise<string> | undefined;
async function groqKey() {
  if (process.env.GROQ_API_KEY) return process.env.GROQ_API_KEY;
  keyPromise ??= (async () => {
    const name = process.env.GROQ_SECRET_PARAMETER;
    if (!name) throw new Error("AI is not configured.");
    const response = await new SSMClient({}).send(
      new GetParameterCommand({ Name: name, WithDecryption: true }),
    );
    if (!response.Parameter?.Value) throw new Error("AI key is empty.");
    return response.Parameter.Value;
  })();
  try {
    return await keyPromise;
  } catch (e) {
    keyPromise = undefined;
    throw e;
  }
}

async function groq(url: string, body: BodyInit, json: boolean, ms: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await groqKey()}`,
        ...(json ? { "Content-Type": "application/json" } : {}),
      },
      body,
      signal: controller.signal,
    });
    // Provider error bodies can echo request details; never surface them.
    if (!response.ok)
      throw new Error(`AI service returned ${response.status}.`);
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

const VOCABULARY =
  "Indian Railways journey with a change of trains. Stations: Pune, Kalyan, Nashik Road, Mumbai CSMT, Dadar, Thane, Lonavala, Igatpuri, Manmad, Bhusaval, New Delhi, Howrah, Chennai Central, Bengaluru, Secunderabad.";

/** Speech to text with Whisper on Groq. Hindi, English and mixed speech are detected automatically. */
export async function transcribe(audio: Blob, filename: string) {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", audioModel());
  form.append("response_format", "json");
  form.append("temperature", "0");
  form.append("prompt", VOCABULARY);
  const data = z
    .object({ text: z.string() })
    .parse(await groq(AUDIO_URL, form, false, 20000));
  return data.text.trim().slice(0, 400);
}

const nullableText = z
  .string()
  .nullish()
  .transform((v) => (v && v.trim() ? v.trim().slice(0, 60) : null));
const modelReply = z.object({
  intent: z.enum(["plan", "status", "explain", "other"]).catch("other"),
  reply: z.string().max(1200).catch(""),
  from: nullableText,
  via: nullableText,
  to: nullableText,
  viaSuggested: z.boolean().nullish().transform(Boolean),
  date: nullableText,
  time: nullableText,
});

const FACTS = `Fog Mode facts. Spare time = second train's departure − first train's arrival − transfer time. Transfer time = the traveller's walking time + personal buffer + 5 minutes when platforms differ (8 when unknown). Checked every 5 minutes. Statuses: "Looking good" = 10 or more minutes spare. "Tight" = 0 to 9 minutes spare; shown in the app, never emailed. "At risk" = negative spare time (the gap is shorter than the transfer time), and an email needs two separate updates agreeing, or departure within 10 minutes. "Waiting for updates" = live data missing or older than 8 minutes; never guessed as on time. "Not started" = live checks begin 10 minutes before the first train. Emails only if alerts are on, at most one per status every 15 minutes, plus one all-clear if things recover. Plan B = later trains from the interchange that the live station board shows running and that leave after the transfer time.`;

function journeyFacts(journeys: Journey[] | null) {
  if (!journeys) return "none (the visitor is signed out)";
  const active = journeys.filter((j) => j.active).slice(0, 5);
  if (!active.length) return "none (no journeys are being tracked)";
  return JSON.stringify(
    active.map((j) => ({
      id: j.id,
      route: `${j.leg1.from} → ${j.leg2.to}, change at ${j.leg1.to}`,
      date: dateLabel(j.leg1.departureAt),
      train1: `${j.leg1.number} ${j.leg1.name}, scheduled ${time(j.leg1.departureAt)}–${time(j.leg1.arrivalAt)}, expected arrival ${time(j.first.arrivalAt)}${j.first.platform ? `, platform ${j.first.platform}` : ""}`,
      train2: `${j.leg2.number} ${j.leg2.name}, departs ${time(j.second.departureAt)}${j.second.platform ? `, platform ${j.second.platform}` : ""}`,
      status: statusLabel[j.decision.status],
      spareTime:
        j.decision.marginMinutes === null
          ? "unknown"
          : j.decision.marginMinutes >= 0
            ? `${j.decision.marginMinutes} minutes spare`
            : `${-j.decision.marginMinutes} minutes short`,
      transferNeeded: j.decision.transferMax,
      dataIsStale: j.decision.stale,
      notStarted: Boolean(j.decision.pending),
      reason: j.decision.reason,
      planB: j.alternatives
        .filter((a) => a.verified)
        .slice(0, 3)
        .map(
          (a) =>
            `${a.number} at ${time(a.departureAt)}${a.platform ? `, platform ${a.platform}` : ""}`,
        ),
      alertsOn: j.alertsEnabled,
      checkedAt: time(j.decision.evaluatedAt),
    })),
  ).slice(0, 6000);
}

async function aiInterpret(
  text: string,
  journeys: Journey[] | null,
  now: Date,
): Promise<Interpretation> {
  const today = istDate(now.toISOString());
  const weekday = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
  }).format(now);
  const system = `You are the travel assistant inside Fog Mode, an app that watches Indian Railways journeys with one change of trains.
Today is ${weekday} ${today}; the time is ${time(now.toISOString())} IST.
Reply with one JSON object only, using exactly these keys:
{"intent":"plan"|"status"|"explain"|"other","reply":string,"from":string|null,"via":string|null,"to":string|null,"viaSuggested":boolean,"date":"YYYY-MM-DD"|null,"time":"HH:MM"|null}
Rules:
- "plan": the traveller wants to go somewhere or find trains. Give from, via (the station where they change trains) and to as English station names, e.g. "Pune", "Kalyan", "Nashik Road". If they did not name a change station, choose a common interchange on the way and set viaSuggested to true; if nothing sensible exists, use null. Turn today/aaj, tomorrow and day after/parso into dates; in Hindi and Hinglish travel plans "kal" means tomorrow. Only dates from today to 6 days ahead, otherwise null. Do not repeat the date in the reply; the app shows it.
- "status": questions about their tracked journeys. Use ONLY the JOURNEYS data. Mention the status, the minutes to spare or short, and when at risk the first Plan B train with its time and platform. Never invent times, delays, platforms or trains. If data is stale, missing or the journey has not started, say so plainly. If there are no journeys, say that nothing is being tracked.
- "explain": how Fog Mode works. Use only these facts. ${FACTS}
- "other": anything else. Briefly say you can plan a two-train journey or check a tracked one.
- "reply": at most two short sentences of plain text, no markdown. Write in the same language and script the traveller used (English, Hindi or Hinglish).
JOURNEYS: ${journeyFacts(journeys)}`;
  const fast = model().startsWith("openai/gpt-oss");
  const data = await groq(
    CHAT_URL,
    JSON.stringify({
      model: model(),
      temperature: 0.2,
      max_completion_tokens: 700,
      response_format: { type: "json_object" },
      ...(fast ? { reasoning_effort: "low", include_reasoning: false } : {}),
      messages: [
        { role: "system", content: system },
        { role: "user", content: text },
      ],
    }),
    true,
    15000,
  );
  const content = z
    .object({
      choices: z
        .array(z.object({ message: z.object({ content: z.string() }) }))
        .min(1),
    })
    .parse(data).choices[0].message.content;
  const parsed = modelReply.parse(JSON.parse(content));
  return {
    ...parsed,
    reply: parsed.reply.slice(0, 400),
    // Explicit date words are parsed deterministically; the model only fills gaps.
    date: parseDate(text, today) ?? withinWeek(parsed.date, today),
    time: parsed.time && /^\d{2}:\d{2}$/.test(parsed.time) ? parsed.time : null,
  };
}

function statusReply(journeys: Journey[] | null) {
  const j = journeys?.find((x) => x.active);
  if (!j) return "You are not tracking a journey right now.";
  const head = `${j.leg1.from} → ${j.leg2.to}: ${statusLabel[j.decision.status]}.`;
  const planB = j.alternatives.find((a) => a.verified);
  return `${head} ${j.decision.reason}${planB && ["at-risk", "missed", "cancelled"].includes(j.decision.status) ? ` Next possible: ${planB.number} at ${time(planB.departureAt)}.` : ""}`;
}

async function resolve(
  name: string | null,
  lookup: AssistantContext["lookupStation"],
): Promise<ResolvedStation | null> {
  if (!name) return null;
  const local = findStation(name);
  if (local) return { code: local.code, name: local.name };
  if (!lookup) return null;
  try {
    return await lookup(name);
  } catch {
    return null;
  }
}

export async function answer(
  text: string,
  ctx: AssistantContext,
): Promise<AssistantResult> {
  const now = ctx.now ?? new Date();
  const today = istDate(now.toISOString());
  let engine: AssistantResult["engine"] = "basic";
  let meaning: Interpretation | undefined;
  if (aiConfigured())
    try {
      meaning = await aiInterpret(text, ctx.journeys, now);
      engine = "groq";
    } catch {
      // Fall back to offline understanding so the assistant still answers.
    }
  meaning ??= basicInterpret(text, today, {
    hasJourneys: Boolean(ctx.journeys?.some((j) => j.active)),
  });

  if (meaning.intent === "status")
    return {
      intent: "status",
      reply:
        engine === "groq" && meaning.reply
          ? meaning.reply
          : statusReply(ctx.journeys),
      action: ctx.journeys
        ? { href: "/", label: "Open your overview" }
        : undefined,
      engine,
    };
  if (meaning.intent === "explain")
    return {
      intent: "explain",
      reply: meaning.reply,
      action: { href: "/how-it-works", label: "How Fog Mode works" },
      engine,
    };
  if (meaning.intent !== "plan")
    return { intent: "other", reply: meaning.reply, engine };

  const [from, via, to] = await Promise.all([
    resolve(meaning.from, ctx.lookupStation),
    resolve(meaning.via, ctx.lookupStation),
    resolve(meaning.to, ctx.lookupStation),
  ]);
  const date = meaning.date ?? today;
  const plan = { from, via, to, viaSuggested: meaning.viaSuggested, date };
  const missing = [
    [meaning.from, from],
    [meaning.via, via],
    [meaning.to, to],
  ].find(([asked, found]) => asked && !found);
  if (missing)
    return {
      intent: "plan",
      reply: `I couldn't find a station called “${missing[0]}”. Try its station code, for example KYN for Kalyan.`,
      plan,
      engine,
    };
  if (!from || !to)
    return {
      intent: "plan",
      reply:
        meaning.reply ||
        "Tell me where you start and where you are going, for example “Pune to Nashik Road via Kalyan”.",
      plan,
      engine,
    };
  if (!via)
    return {
      intent: "plan",
      reply:
        meaning.reply ||
        `${from.name} to ${to.name}. Where would you like to change trains?`,
      plan,
      engine,
    };
  if (new Set([from.code, via.code, to.code]).size < 3)
    return {
      intent: "plan",
      reply:
        "The start, change and destination need to be three different stations.",
      plan,
      engine,
    };
  const path = await journeyPath(from.code, via.code, to.code, ctx.lookupRoute);
  return {
    intent: "plan",
    reply:
      meaning.reply ||
      `${from.name} to ${to.name}, changing at ${via.name}, on ${dateLabel(`${date}T12:00:00+05:30`)}.`,
    plan,
    action: ctx.planHref({ from: from.code, via: via.code, to: to.code, date }),
    path,
    engine,
  };
}
