import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CalendarClock,
  Footprints,
  Languages,
  Lock,
  Mail,
  Map as MapIcon,
  Mic,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrainFront,
} from "lucide-react";
import { verify } from "@/lib/session";
import { aiConfigured } from "@/lib/assistant";
import { approximatePath } from "@/lib/route-path";
import { Assistant } from "@/components/assistant";
import { RouteMap } from "@/components/route-map";
import s from "./landing.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Make every connection",
  description:
    "Fog Mode watches both trains of a two-leg journey, shows where the change happens on a map, answers questions in English or Hindi, and emails you only when the connection is genuinely at risk.",
};

const REPO = "https://github.com/Harsh-DevOps117/WINTER-HACK";

function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <span className={`${s.wordmark} ${light ? s.light : ""}`}>
      <span className={s.mark} aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>
        fog mode<span className={s.dot}>.</span>
      </span>
    </span>
  );
}

// A light, seasonal snowfall. Values are fixed per flake so the server markup is stable.
const flakes = Array.from({ length: 56 }, (_, i) => {
  const r = (n: number) => {
    const v = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  return {
    "--x": `${(r(1) * 100).toFixed(1)}%`,
    "--s": `${(2.5 + r(2) * 4.5).toFixed(1)}px`,
    "--d": `${(11 + r(3) * 12).toFixed(1)}s`,
    "--delay": `${(-r(4) * 24).toFixed(1)}s`,
    "--drift": `${((r(5) - 0.5) * 70).toFixed(0)}px`,
    "--o": (0.55 + r(6) * 0.45).toFixed(2),
  } as CSSProperties;
});

function Snow() {
  return (
    <div className={s.snow} aria-hidden="true" data-snow>
      {flakes.map((style, i) => (
        <i key={i} style={style} />
      ))}
    </div>
  );
}

function JourneyMock() {
  return (
    <div className={s.journey}>
      <div className={s.journeyTop}>
        <div>
          <p className={s.route}>
            Pune <ArrowRight size={14} aria-hidden="true" /> Nashik Road
          </p>
          <p className={s.meta}>Tonight · change at Kalyan</p>
        </div>
        <span className={`${s.pill} ${s.risk}`}>At risk</span>
      </div>
      <ol className={s.legs}>
        <li>
          <span className={s.legNo}>01</span>
          <span className={s.legName}>
            Deccan Queen <small>12124 · arrives Kalyan</small>
          </span>
          <span className={s.legTime}>
            <b>23:56</b>
            <small>
              <s>23:32</s> <em>+24 min</em>
            </small>
          </span>
        </li>
        <li>
          <span className={s.legNo}>02</span>
          <span className={s.legName}>
            Panchavati Express <small>12109 · platform 6</small>
          </span>
          <span className={s.legTime}>
            <b>00:05</b>
            <small>On time</small>
          </span>
        </li>
      </ol>
      <div className={s.change}>
        <div className={s.changeHead}>
          <span>The change at Kalyan</span>
          <strong>9 min short</strong>
        </div>
        <div className={s.bars}>
          <div className={s.barRow}>
            <span>You have</span>
            <span className={s.track}>
              <span className={s.have} style={{ width: "50%" }} />
            </span>
            <b>9 min</b>
          </div>
          <div className={s.barRow}>
            <span>You need</span>
            <span className={s.track}>
              <span className={s.need} style={{ width: "100%" }} />
            </span>
            <b>18 min</b>
          </div>
        </div>
        <p className={s.changeNote}>
          <Footprints size={13} aria-hidden="true" /> 10 min walk + 3 min buffer
          + 5 min platform change
        </p>
      </div>
    </div>
  );
}

function MailMock() {
  return (
    <div className={s.mail}>
      <span className={s.mailIcon}>
        <Mail size={15} aria-hidden="true" />
      </span>
      <div>
        <p className={s.mailFrom}>
          Fog Mode <span>now</span>
        </p>
        <p className={s.mailTitle}>Your connection at Kalyan is at risk</p>
        <p className={s.mailBody}>Next possible: 11025 at 00:36, platform 5.</p>
      </div>
    </div>
  );
}

function TicketMock() {
  return (
    <div className={s.ticket}>
      <p className={s.ticketHead}>
        <span>Plan B</span>
        <span>Kalyan → Nashik Road</span>
      </p>
      <p className={s.ticketMain}>
        <b>11025</b>
        <strong>00:36</strong>
      </p>
      <p className={s.ticketFoot}>
        <span>Platform 5</span>
        <span className={`${s.pill} ${s.safe}`}>Running</span>
      </p>
    </div>
  );
}

function RouteSketch() {
  return (
    <div className={s.sketch}>
      <svg viewBox="0 0 220 130" aria-hidden="true">
        <path
          d="M28 104 C 60 96, 70 70, 96 62"
          fill="none"
          stroke="#1677ff"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M96 62 C 130 52, 160 40, 194 22"
          fill="none"
          stroke="#7357f6"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <circle
          cx="28"
          cy="104"
          r="6"
          fill="#fff"
          stroke="#1677ff"
          strokeWidth="3"
        />
        <circle
          cx="194"
          cy="22"
          r="6"
          fill="#fff"
          stroke="#7357f6"
          strokeWidth="3"
        />
        <circle cx="96" cy="62" r="13" fill="#d9622b" opacity="0.22" />
        <circle
          cx="96"
          cy="62"
          r="7"
          fill="#d9622b"
          stroke="#fff"
          strokeWidth="3"
        />
      </svg>
      <p>
        <strong>Change at Kalyan</strong>
        <span>9 min short</span>
      </p>
    </div>
  );
}

const states = [
  ["safe", "Looking good", "10 or more minutes to spare after your transfer."],
  [
    "tight",
    "Tight",
    "Under 10 minutes to spare. Shown in the app, never emailed.",
  ],
  [
    "risk",
    "At risk",
    "Short of your transfer time, confirmed by two separate updates.",
  ],
  [
    "unknown",
    "Waiting for updates",
    "Data is missing or older than 8 minutes. No guessing.",
  ],
  [
    "idle",
    "Not started",
    "Live checks begin 10 minutes before your first train.",
  ],
] as const;

const more = [
  [
    Mail,
    "Email alerts",
    "One private, encrypted topic per traveller on Amazon SNS.",
  ],
  [
    CalendarClock,
    "Timetable fallback",
    "No live data for the second train yet? We use its timetable and say so.",
  ],
  [Languages, "Hindi or English", "Ask the way you speak. Hinglish works too."],
  [
    MapIcon,
    "Real rail paths",
    "Signed-in journeys follow the stations on the actual line.",
  ],
  [
    BellRing,
    "One all-clear",
    "If things recover after a warning, you hear about it once.",
  ],
  [
    Smartphone,
    "Made for phones",
    "Check your connection from the platform, one-handed.",
  ],
] as const;

const flow = [
  ["EventBridge Scheduler", "Every 5 minutes"],
  ["Monitor Lambda", "Live train data"],
  ["DynamoDB", "Journeys + decisions"],
  ["Notify Lambda", "Triggered by the stream"],
  ["Amazon SNS", "One private topic per traveller"],
] as const;

const faqs = [
  [
    "Is Fog Mode free?",
    "Yes. Create an account, add the two trains you hold tickets for, and turn on email alerts if you want them.",
  ],
  [
    "Where does the train data come from?",
    "Live running status and timetables come from RailKit. When an update is missing or older than 8 minutes we treat it as unknown instead of guessing.",
  ],
  [
    "Does it book tickets?",
    "No. Plan B lists later trains you could take from the interchange. Always check your ticket and the platform before boarding.",
  ],
  [
    "Which languages can I ask in?",
    "English, Hindi and the mix most of us actually speak. You can type or use your voice; speech is transcribed by Whisper on Groq.",
  ],
  [
    "Who can see my journeys?",
    "Only you. Accounts use Amazon Cognito, and alerts go to the verified email on your own encrypted notification topic.",
  ],
] as const;

export default async function Page() {
  const signedIn = Boolean(verify((await cookies()).get("fog-auth")?.value));
  const demo = process.env.DATA_MODE !== "aws";
  const voice = aiConfigured();
  const primary = signedIn
    ? { href: "/", label: "Open your journeys" }
    : demo
      ? { href: "/", label: "Try the demo" }
      : { href: "/signup", label: "Create a free account" };
  const path = approximatePath("PUNE", "KYN", "NK");
  return (
    <div className={s.page}>
      <Snow />
      <section className={s.sky}>
        <header className={s.header}>
          <nav className={s.nav} aria-label="Fog Mode">
            <Link href="/welcome" className={s.brandLink} aria-label="Fog Mode">
              <Wordmark light />
            </Link>
            <div className={s.anchors}>
              <a href="#map">Map</a>
              <a href="#ask">Ask</a>
              <a href="#honest">Reliability</a>
              <a href="#faq">FAQ</a>
            </div>
            <div className={s.navActions}>
              {!signedIn && (
                <Link href="/login" className={s.signIn}>
                  Sign in
                </Link>
              )}
              <Link href={primary.href} className={s.navCta}>
                {signedIn
                  ? "Your journeys"
                  : demo
                    ? "Try the demo"
                    : "Get started"}
              </Link>
            </div>
          </nav>
        </header>

        <main id="main-content" className={s.hero}>
          <p className={s.badge}>
            <span className={s.badgeDot} aria-hidden="true" />
            New: ask by voice, in Hindi or English
          </p>
          <h1>Make every connection.</h1>
          <p className={s.lede}>
            Fog Mode watches both of your trains, works out the change at the
            station, and tells you early when it&apos;s slipping, with the next
            train you could take.
          </p>
          <div className={s.askWrap}>
            <Assistant
              variant="hero"
              voice={voice}
              placeholder="Where are you going? e.g. Pune to Nashik Road via Kalyan tomorrow"
              examples={[
                "Pune to Nashik Road via Kalyan tomorrow",
                "Kal Mumbai se Nashik jaana hai",
                "How do you decide a risk?",
              ]}
              tone="risk"
            />
          </div>
          <div className={s.heroCtas}>
            <Link href={primary.href} className={s.bigCta}>
              {primary.label}
            </Link>
            {!signedIn && (
              <Link href="/login" className={s.ghostCta}>
                Sign in <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
          </div>
          <div className={s.floaters} aria-hidden="true">
            <div className={`${s.float} ${s.f1}`}>
              <JourneyMock />
            </div>
            <div className={`${s.float} ${s.f2}`}>
              <MailMock />
            </div>
            <div className={`${s.float} ${s.f3}`}>
              <TicketMock />
            </div>
            <div className={`${s.float} ${s.f4}`}>
              <RouteSketch />
            </div>
          </div>
        </main>
        <div className={s.cloudBank} aria-hidden="true" />
      </section>

      <p className={s.strip}>
        Live running status from RailKit <span aria-hidden="true">·</span>{" "}
        Alerts on Amazon SNS <span aria-hidden="true">·</span> AI on Groq
      </p>

      <section id="map" className={s.feature} aria-labelledby="map-title">
        <h2 id="map-title">See exactly where the change happens.</h2>
        <p className={s.sub}>
          Both trains on a real map, with the station where you switch marked by
          how safe the change looks right now.
        </p>
        <div className={s.panel}>
          <div className={s.window}>
            <div className={s.windowBar} aria-hidden="true">
              <i />
              <i />
              <i />
              <span>Pune → Kalyan → Nashik Road</span>
            </div>
            <RouteMap
              path={path}
              tone="risk"
              changeNote="9 min short"
              height={420}
            />
          </div>
        </div>
      </section>

      <section id="ask" className={s.feature} aria-labelledby="ask-title">
        <h2 id="ask-title">Ask in plain words. Or just say it.</h2>
        <p className={s.sub}>
          Type or speak in English, Hindi or Hinglish. Plans open a real search;
          answers about your journey come from live data, never from guesswork.
        </p>
        <div className={`${s.panel} ${s.chatPanel}`}>
          <div className={s.chat}>
            <p className={s.you}>
              <Mic size={14} aria-hidden="true" /> Kal Pune se Nashik jaana hai,
              Kalyan hoke
            </p>
            <div className={s.bot}>
              <p>Pune to Nashik Road tomorrow, changing at Kalyan.</p>
              <ol className={s.chips}>
                <li>
                  <small>From</small>
                  <b>Pune</b>
                </li>
                <li>
                  <small>Change at</small>
                  <b>Kalyan</b>
                </li>
                <li>
                  <small>To</small>
                  <b>Nashik Road</b>
                </li>
              </ol>
              <span className={s.botCta}>
                Find trains for this connection <ArrowRight size={14} />
              </span>
            </div>
            <p className={s.you}>Will I make my connection?</p>
            <div className={s.bot}>
              <p>
                Not as things stand. The Deccan Queen is 24 minutes late, which
                leaves 9 of the 18 minutes you need at Kalyan. Next possible:
                11025 at 00:36, platform 5.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className={s.pair} aria-label="How Fog Mode decides">
        <article className={s.pairCard}>
          <h3>We do the maths every five minutes.</h3>
          <p>
            Your walking time and buffer are part of the sum, plus 5 minutes
            when platforms differ and 8 when they are unknown.
          </p>
          <div className={s.equation} aria-hidden="true">
            <span>
              <b>00:05</b>
              <small>train 2 leaves</small>
            </span>
            <i>−</i>
            <span>
              <b>23:56</b>
              <small>you arrive</small>
            </span>
            <i>−</i>
            <span>
              <b>18</b>
              <small>transfer</small>
            </span>
            <i>=</i>
            <span className={s.result}>
              <b>−9</b>
              <small>minutes</small>
            </span>
          </div>
        </article>
        <article className={s.pairCard}>
          <h3>We only write when it matters.</h3>
          <p>
            One email when a risk is confirmed by two updates, and one all-clear
            if things recover. Nothing in between.
          </p>
          <ul className={s.timeline} aria-hidden="true">
            <li>
              <span className={`${s.pill} ${s.risk}`}>At risk</span>
              <span>23:41 · Next possible 11025 at 00:36</span>
            </li>
            <li>
              <span className={`${s.pill} ${s.safe}`}>Back on track</span>
              <span>23:51 · 17 minutes to spare</span>
            </li>
          </ul>
        </article>
      </section>

      <section className={s.trio} aria-label="Principles">
        <article className={s.trioLead}>
          <ShieldCheck size={20} aria-hidden="true" />
          <h3>Honest about patchy data</h3>
          <p>Old or missing updates are shown as unknown, never as on time.</p>
        </article>
        <article>
          <TrainFront size={20} aria-hidden="true" />
          <h3>Plan B, ready</h3>
          <p>
            Later trains from your interchange that the station board shows
            running.
          </p>
        </article>
        <article>
          <Lock size={20} aria-hidden="true" />
          <h3>Private by design</h3>
          <p>Your journeys are yours. Alerts reach only your verified email.</p>
        </article>
      </section>

      <section id="honest" className={s.feature} aria-labelledby="honest-title">
        <h2 id="honest-title">When the data is patchy, we say so.</h2>
        <p className={s.sub}>
          Five clear states, and the rules that keep alerts calm.
        </p>
        <div className={s.statesCard}>
          <ul className={s.states}>
            {states.map(([tone, label, text]) => (
              <li key={label}>
                <span className={`${s.pill} ${s[tone]}`}>{label}</span>
                <p>{text}</p>
              </li>
            ))}
          </ul>
          <ul className={s.rules}>
            <li>
              <b>2 updates</b>
              <span>needed to confirm a risk</span>
            </li>
            <li>
              <b>15 min</b>
              <span>before the same warning repeats</span>
            </li>
            <li>
              <b>10 min</b>
              <span>the oldest a warning can be when it reaches you</span>
            </li>
          </ul>
        </div>
      </section>

      <section className={s.feature} aria-labelledby="more-title">
        <h2 id="more-title">Wait, there&apos;s more.</h2>
        <ul className={s.more}>
          {more.map(([Icon, title, text]) => (
            <li key={title}>
              <span className={s.moreArt} aria-hidden="true">
                <Icon size={24} />
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.feature} aria-labelledby="aws-title">
        <h2 id="aws-title">Serverless where it counts.</h2>
        <p className={s.sub}>
          Each traveller gets their own encrypted SNS topic, so an alert can
          only reach the verified email that owns the journey.
        </p>
        <ol className={s.flow}>
          {flow.map(([name, note]) => (
            <li key={name}>
              <b>{name}</b>
              <span>{note}</span>
            </li>
          ))}
        </ol>
        <p className={s.flowFoot}>
          Accounts on Amazon Cognito · Web app on ECS Express Mode · AI on Groq
          · Deployed from GitHub Actions with OIDC
        </p>
      </section>

      <section id="faq" className={s.faq} aria-labelledby="faq-title">
        <div className={s.faqInner}>
          <h2 id="faq-title">Questions, answered.</h2>
          <div className={s.faqList}>
            {faqs.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className={s.final} aria-labelledby="final-title">
        <div className={s.finalText}>
          <h2 id="final-title">Travel lighter.</h2>
          <p>Your next two-train journey, looked after.</p>
          <Link href={primary.href} className={s.bigCta}>
            {primary.label}
          </Link>
        </div>
        <div className={s.finalArt} aria-hidden="true">
          <MailMock />
          <TicketMock />
        </div>
      </section>

      <footer className={s.footer}>
        <p className={s.footTag}>
          <Sparkles size={14} aria-hidden="true" /> Made for the connections
          that matter
        </p>
        <Wordmark />
        <p>
          Train data via RailKit. Not affiliated with Indian Railways. Always
          confirm at the station.
        </p>
        <a href={REPO} className={s.footLink}>
          Source on GitHub <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <svg
          className={s.scene}
          viewBox="0 0 1440 220"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          <path
            d="M0 150 C 180 96 300 110 460 138 C 620 166 760 92 940 104 C 1120 116 1260 150 1440 120 L1440 220 L0 220 Z"
            fill="#dde9f8"
          />
          <path
            d="M0 176 C 220 140 420 150 620 168 C 820 186 1040 140 1240 150 C 1340 155 1400 162 1440 160 L1440 220 L0 220 Z"
            fill="#eef5fd"
          />
          {[120, 168, 1090, 1150, 1210, 1320].map((x, i) => (
            <g key={x} transform={`translate(${x} ${i % 2 ? 128 : 136})`}>
              <path d="M0 40 L14 0 L28 40 Z" fill="#a9c2e2" />
              <path d="M7 20 L14 0 L21 20 Z" fill="#fff" />
            </g>
          ))}
          <rect x="0" y="186" width="1440" height="34" fill="#f8fbff" />
          <line
            x1="0"
            y1="186"
            x2="1440"
            y2="186"
            stroke="#9eb6d4"
            strokeWidth="2"
          />
          <g className={s.train}>
            {[0, 76, 152].map((x) => (
              <g key={x} transform={`translate(${x} 150)`}>
                <rect width="70" height="30" rx="6" fill="#1f74dc" />
                <rect y="24" width="70" height="6" fill="#155bc0" />
                {[8, 26, 44].map((wx) => (
                  <rect
                    key={wx}
                    x={wx}
                    y="7"
                    width="12"
                    height="9"
                    rx="2"
                    fill="#d6e9ff"
                  />
                ))}
                <circle cx="16" cy="33" r="4" fill="#12355f" />
                <circle cx="54" cy="33" r="4" fill="#12355f" />
              </g>
            ))}
            <g transform="translate(228 146)">
              <path d="M0 4 Q0 0 6 0 H44 Q64 2 70 22 V34 H0 Z" fill="#1f74dc" />
              <rect x="8" y="9" width="16" height="10" rx="2" fill="#d6e9ff" />
              <rect y="28" width="70" height="6" fill="#155bc0" />
              <circle cx="16" cy="37" r="4" fill="#12355f" />
              <circle cx="52" cy="37" r="4" fill="#12355f" />
            </g>
          </g>
        </svg>
      </footer>
    </div>
  );
}
