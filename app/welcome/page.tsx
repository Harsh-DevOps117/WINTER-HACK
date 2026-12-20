import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowRight, ArrowUpRight, Footprints, Mail } from "lucide-react";
import { verify } from "@/lib/session";
import s from "./landing.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Know if you'll make your connection",
  description:
    "Fog Mode watches both trains of a two-leg journey, checks the change against your walking time, and emails you only when the connection is genuinely at risk, with the next train you could take.",
};

const REPO = "https://github.com/Harsh-DevOps117/WINTER-HACK";

function Wordmark() {
  return (
    <span className={s.wordmark}>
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

function HeroVisual() {
  return (
    <div className={s.visual} aria-label="Example journey" role="img">
      <div className={s.journey}>
        <div className={s.journeyTop}>
          <div>
            <p className={s.route}>
              Pune <ArrowRight size={15} aria-hidden="true" /> Nashik Road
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
            <Footprints size={13} aria-hidden="true" /> 10 min walk + 3 min
            buffer + 5 min platform change
          </p>
        </div>
      </div>
      <div className={s.mail}>
        <span className={s.mailIcon}>
          <Mail size={15} aria-hidden="true" />
        </span>
        <div>
          <p className={s.mailFrom}>
            Fog Mode <span>now</span>
          </p>
          <p className={s.mailTitle}>Your connection at Kalyan is at risk</p>
          <p className={s.mailBody}>
            Next possible: 11025 at 00:36, platform 5.
          </p>
        </div>
      </div>
      <p className={s.caption}>Example journey</p>
    </div>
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
    "--o": (0.45 + r(6) * 0.5).toFixed(2),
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

const flow = [
  ["EventBridge Scheduler", "Every 5 minutes"],
  ["Monitor Lambda", "Live train data"],
  ["DynamoDB", "Journeys + decisions"],
  ["Notify Lambda", "Triggered by the stream"],
  ["Amazon SNS", "One private topic per traveller"],
] as const;

export default async function Page() {
  const signedIn = Boolean(verify((await cookies()).get("fog-auth")?.value));
  const demo = process.env.DATA_MODE !== "aws";
  const primary = signedIn
    ? { href: "/", label: "Open your journeys" }
    : demo
      ? { href: "/", label: "Try the demo" }
      : { href: "/signup", label: "Create a free account" };
  return (
    <div className={s.page}>
      <header className={s.header}>
        <nav className={s.nav} aria-label="Fog Mode">
          <Link href="/welcome" className={s.brandLink} aria-label="Fog Mode">
            <Wordmark />
          </Link>
          <div className={s.anchors}>
            <a href="#how">How it works</a>
            <a href="#honest">Reliability</a>
            <a href="#plan-b">Plan B</a>
            <a href="#aws">Architecture</a>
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

      <Snow />
      <main id="main-content">
        <section className={s.hero}>
          <div className={s.heroText}>
            <p className={s.kicker}>For journeys with a change of trains</p>
            <h1>Know if you&apos;ll make your connection.</h1>
            <p className={s.lede}>
              Fog Mode watches both trains, checks the change against your
              walking time, and emails you only when the connection is genuinely
              at risk, with the next train you could take.
            </p>
            <div className={s.ctaRow}>
              <Link href={primary.href} className={s.primary}>
                {primary.label} <ArrowRight size={17} aria-hidden="true" />
              </Link>
              {!signedIn && (
                <Link href="/login" className={s.secondary}>
                  Sign in
                </Link>
              )}
            </div>
            <ul className={s.facts}>
              <li>Live running-status data</li>
              <li>Checked every 5 minutes</li>
              <li>Email alerts only if you opt in</li>
            </ul>
          </div>
          <HeroVisual />
        </section>

        <section className={s.problem} aria-labelledby="problem-title">
          <h2 id="problem-title">
            Connections are lost in the gap between two trains.
          </h2>
          <div className={s.problemGrid}>
            <div>
              <h3>Delays compound</h3>
              <p>
                Twenty minutes late on the first train can quietly erase the
                whole change.
              </p>
            </div>
            <div>
              <h3>Updates go quiet</h3>
              <p>
                Running status lags or stops. An old number on screen still
                looks current.
              </p>
            </div>
            <div>
              <h3>Platforms vary</h3>
              <p>
                A platform change at a busy junction takes longer than any
                timetable allows.
              </p>
            </div>
          </div>
        </section>

        <section id="how" className={s.how} aria-labelledby="how-title">
          <div className={s.sectionHead}>
            <p className={s.kicker}>How it works</p>
            <h2 id="how-title">Three steps. Then we keep watch.</h2>
          </div>
          <ol className={s.steps}>
            <li className={s.step}>
              <div className={s.stepText}>
                <span className={s.stepNo}>1</span>
                <h3>Add both trains</h3>
                <p>
                  Search by station codes and pick a connection, or type in the
                  trains you already have tickets for.
                </p>
              </div>
              <div className={s.fragment} aria-hidden="true">
                <div className={s.fields}>
                  <span>
                    <small>From</small>PUNE
                  </span>
                  <span>
                    <small>Change at</small>KYN
                  </span>
                  <span>
                    <small>To</small>NK
                  </span>
                  <span>
                    <small>Date</small>21 Dec
                  </span>
                </div>
              </div>
            </li>
            <li className={s.step}>
              <div className={s.stepText}>
                <span className={s.stepNo}>2</span>
                <h3>We do the maths, every five minutes</h3>
                <p>
                  Your walking time and personal buffer are part of the sum. We
                  add 5 minutes when platforms differ, 8 when they are unknown.
                </p>
              </div>
              <div className={s.fragment} aria-hidden="true">
                <div className={s.equation}>
                  <span>
                    <b>00:05</b>
                    <small>connection leaves</small>
                  </span>
                  <i>−</i>
                  <span>
                    <b>23:56</b>
                    <small>you arrive</small>
                  </span>
                  <i>−</i>
                  <span>
                    <b>18</b>
                    <small>transfer min</small>
                  </span>
                  <i>=</i>
                  <span className={s.result}>
                    <b>−9</b>
                    <small>minutes</small>
                  </span>
                </div>
              </div>
            </li>
            <li className={s.step}>
              <div className={s.stepText}>
                <span className={s.stepNo}>3</span>
                <h3>Hear from us when it matters</h3>
                <p>
                  One email when the risk is confirmed, and one all-clear if
                  things recover. Nothing in between.
                </p>
              </div>
              <div className={s.fragment} aria-hidden="true">
                <ul className={s.timeline}>
                  <li>
                    <span className={`${s.pill} ${s.risk}`}>At risk</span>
                    <span>23:41 · Next possible 11025 at 00:36</span>
                  </li>
                  <li>
                    <span className={`${s.pill} ${s.safe}`}>Back on track</span>
                    <span>23:51 · 17 minutes to spare</span>
                  </li>
                </ul>
              </div>
            </li>
          </ol>
        </section>

        <section
          id="honest"
          className={s.honest}
          aria-labelledby="honest-title"
        >
          <div className={s.honestInner}>
            <div className={s.sectionHead}>
              <p className={s.kicker}>Reliability</p>
              <h2 id="honest-title">When the data is patchy, we say so.</h2>
              <p>
                Most apps show the last number they received. Fog Mode treats
                old or missing data as unknown and never turns it into &ldquo;on
                time&rdquo;.
              </p>
            </div>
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

        <section id="plan-b" className={s.planB} aria-labelledby="planb-title">
          <div className={s.planText}>
            <p className={s.kicker}>Plan B</p>
            <h2 id="planb-title">
              If the connection slips, the next train is already lined up.
            </h2>
            <p>
              We look for later trains from your interchange to your destination
              that the live station board shows as running, and that leave after
              your transfer time. They are suggestions, not bookings, so check
              your ticket and the platform before boarding.
            </p>
          </div>
          <div className={s.alternatives} aria-hidden="true">
            <p className={s.altHead}>Kalyan → Nashik Road</p>
            <div className={s.alt}>
              <span>
                <b>11025</b> Next available
                <small>Platform 5 · running</small>
              </span>
              <span className={s.altTime}>
                00:36 <em>Next</em>
              </span>
            </div>
            <div className={s.alt}>
              <span>
                <b>12137</b> Later service
                <small>Platform 7 · running</small>
              </span>
              <span className={s.altTime}>01:11</span>
            </div>
          </div>
        </section>

        <section id="aws" className={s.aws} aria-labelledby="aws-title">
          <div className={s.sectionHead}>
            <p className={s.kicker}>Architecture</p>
            <h2 id="aws-title">Serverless where it counts.</h2>
            <p>
              Each traveller gets their own encrypted SNS topic, so an alert can
              only ever reach the verified email that owns the journey.
            </p>
          </div>
          <ol className={s.flow}>
            {flow.map(([name, note]) => (
              <li key={name}>
                <b>{name}</b>
                <span>{note}</span>
              </li>
            ))}
          </ol>
          <p className={s.flowFoot}>
            Accounts on Amazon Cognito · Web app on ECS Express Mode · Deployed
            from GitHub Actions with OIDC
          </p>
        </section>

        <section className={s.final} aria-labelledby="final-title">
          <h2 id="final-title">Your next two-train journey, looked after.</h2>
          <div className={s.ctaRow}>
            <Link href={primary.href} className={s.primary}>
              {primary.label} <ArrowRight size={17} aria-hidden="true" />
            </Link>
            {!signedIn && (
              <Link href="/login" className={s.secondaryDark}>
                Sign in
              </Link>
            )}
          </div>
        </section>
      </main>

      <footer className={s.footer}>
        <Wordmark />
        <p>
          Train data via RailKit. Not affiliated with Indian Railways. Always
          confirm at the station.
        </p>
        <a href={REPO} className={s.footLink}>
          Source on GitHub <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </footer>
    </div>
  );
}
