import { monitorIntervalMs } from "@/lib/provider-config";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  TrainFront,
  Clock,
  ShieldCheck,
  ArrowLeftRight,
  MapPin,
  Bell,
  Check,
  CloudFog,
  Info,
  Activity,
  ChevronRight,
  Footprints,
} from "lucide-react";
import { NewJourney, RefreshOverview, JourneyControls } from "./controls";
import { RouteMap, type MapTone } from "./route-map";
import { time, dateLabel, fullDate, ago, statusLabel } from "@/lib/format";
import { evaluate, feasibleAlternatives, minutes } from "@/lib/risk";
import type { Journey, Snapshot, Alert } from "@/lib/types";
export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="heading-actions">{children}</div>
    </div>
  );
}
export function Badge({ status }: { status: Journey["decision"]["status"] }) {
  return (
    <span className={`status-badge ${status}`}>
      <span />
      {statusLabel[status]}
    </span>
  );
}
export function JourneyCard({
  journey: j,
  demo,
  compact = false,
}: {
  journey: Journey;
  demo: boolean;
  compact?: boolean;
}) {
  const d = evaluate(j);
  const delay = Math.max(
    0,
    Math.round(minutes(j.first.arrivalAt, j.leg1.arrivalAt)),
  );
  return (
    <section className={`card journey-card ${compact ? "compact" : ""}`}>
      <div className="card-top">
        <div className="journey-label">
          <span className="icon-tile">
            <TrainFront size={19} />
          </span>
          <div>
            <h3>
              {j.leg1.from} <ArrowRight size={14} /> {j.leg2.to}
            </h3>
            <p>
              {dateLabel(j.leg1.departureAt)} <span>·</span> 2 trains{" "}
              <span>·</span> Change at {j.leg1.to}
            </p>
          </div>
        </div>
        {j.active ? (
          <Badge status={d.status} />
        ) : (
          <span className="neutral-badge">Monitoring stopped</span>
        )}
      </div>
      <div className="trip-route">
        <div className="route-end">
          <span className="station-code">{j.leg1.fromCode}</span>
          <strong>{j.leg1.from}</strong>
          <span>{time(j.leg1.departureAt)}</span>
        </div>
        <div className="route-middle">
          <span className="rail-line">
            <i />
            <TrainFront size={17} />
            <i />
          </span>
          <span className="change-station">
            <ArrowLeftRight size={12} />
            {j.leg1.toCode}
          </span>
        </div>
        <div className="route-end destination">
          <span className="station-code">{j.leg2.toCode}</span>
          <strong>{j.leg2.to}</strong>
          <span>{time(j.leg2.arrivalAt)}</span>
        </div>
      </div>
      <div className="train-legs">
        <div>
          <span className="leg-number">01</span>
          <div>
            <strong>{j.leg1.name}</strong>
            <span>
              #{j.leg1.number} <i>·</i> Platform {j.first.platform || "—"}
            </span>
          </div>
          <span className={`leg-status ${delay ? "delayed" : ""}`}>
            {d.pending
              ? `Starts ${time(j.leg1.departureAt)}`
              : d.stale
                ? "Awaiting data"
                : delay
                  ? `+${delay} min`
                  : "On schedule"}
          </span>
        </div>
        <div>
          <span className="leg-number">02</span>
          <div>
            <strong>{j.leg2.name}</strong>
            <span>
              #{j.leg2.number} <i>·</i> Platform {j.second.platform || "—"}
            </span>
          </div>
          <span className={`leg-status ${j.second.cancelled ? "delayed" : ""}`}>
            {j.second.cancelled
              ? "Cancelled"
              : j.second.updatedAt === null
                ? `Timetable ${time(j.leg2.departureAt)}`
                : d.stale
                  ? "Awaiting data"
                  : `Departs ${time(j.second.departureAt)}`}
          </span>
        </div>
      </div>
      <div className="journey-card-footer">
        <span className="update-label">
          <span className={d.stale ? "stale-dot" : "fresh-dot"} />
          {demo ? "Sample data · " : ""}
          {ago(j.first.updatedAt)}
        </span>
        <JourneyControls
          id={j.id}
          enabled={j.alertsEnabled}
          demo={demo}
          active={j.active}
        />
      </div>
    </section>
  );
}
function Outlook({ journey: j }: { journey: Journey }) {
  const d = evaluate(j);
  const duration = Math.max(
    0,
    Math.round(minutes(j.second.departureAt, j.first.arrivalAt)),
  );
  const safe = d.status === "safe";
  return (
    <section className="card outlook-card">
      <div className="section-card-heading">
        <h3>Connection outlook</h3>
        <span
          className="icon-help"
          title="Includes your walking time, personal buffer, and platform uncertainty."
        >
          <Info size={16} />
        </span>
      </div>
      <div className={`gauge ${safe ? "good" : ""}`}>
        <svg viewBox="0 0 220 128" aria-hidden="true">
          <path
            d="M 25 112 A 85 85 0 0 1 195 112"
            fill="none"
            stroke="#e8eef6"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d="M 25 112 A 85 85 0 0 1 195 112"
            fill="none"
            stroke={safe ? "#4a9a7d" : "#e8b57c"}
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={safe ? "240 270" : "100 270"}
          />
          <circle
            cx={safe ? "184" : "76"}
            cy={safe ? "70" : "34"}
            r="7"
            fill={safe ? "#4a9a7d" : "#d89c5f"}
            stroke="white"
            strokeWidth="4"
          />
        </svg>
        <div className="gauge-label">
          <strong>
            {d.marginMinutes === null ? "—" : `${Math.abs(d.marginMinutes)}`}
            <span>{d.marginMinutes === null ? "" : "min"}</span>
          </strong>
          <span>
            {d.marginMinutes === null
              ? d.pending
                ? "Journey not started"
                : "Fresh data needed"
              : d.marginMinutes < 0
                ? "short of a comfortable transfer"
                : "to spare after transfer"}
          </span>
        </div>
      </div>
      <div className="outlook-metrics">
        <div>
          <span>Time between trains</span>
          <strong>{d.stale ? "—" : `${duration} min`}</strong>
        </div>
        <div>
          <span>Your transfer allowance</span>
          <strong>{d.transferMax} min</strong>
        </div>
      </div>
      <div className={`outlook-note ${safe ? "safe" : ""}`}>
        <span>{safe ? <ShieldCheck size={17} /> : <CloudFog size={17} />}</span>
        <p>
          {safe
            ? "Looking good. We’ll keep watching for changes."
            : d.pending
              ? "Your journey hasn’t started yet. Live checks begin 10 minutes before your first train."
              : d.stale
                ? "Updates are patchy. We’ll avoid giving you false certainty."
                : "A close call. We’re watching for changes and checking your options."}
        </p>
      </div>
    </section>
  );
}
export function mapTone(status: Journey["decision"]["status"]): MapTone {
  if (status === "safe") return "safe";
  if (status === "tight") return "tight";
  if (status === "uncertain") return "unknown";
  return "risk";
}
function JourneyMap({ journey: j }: { journey: Journey }) {
  const d = evaluate(j);
  const note = d.pending
    ? "Live checks not started"
    : d.marginMinutes === null
      ? "No live update yet"
      : d.marginMinutes >= 0
        ? `${d.marginMinutes} min to spare`
        : `${-d.marginMinutes} min short`;
  const query = new URLSearchParams({
    from: j.leg1.fromCode,
    via: j.leg1.toCode,
    to: j.leg2.toCode,
  });
  return (
    <section className="card journey-map-card">
      <div className="section-card-heading">
        <div>
          <h3>Your route</h3>
          <p>
            {j.leg1.from} to {j.leg2.to}, changing trains at {j.leg1.to}.
          </p>
        </div>
        <span className="muted-icon">
          <MapPin size={19} />
        </span>
      </div>
      <RouteMap
        src={`/api/path?${query}`}
        tone={mapTone(d.status)}
        changeNote={note}
        height={300}
      />
    </section>
  );
}
function ConnectionDetail({ journey: j }: { journey: Journey }) {
  const d = evaluate(j);
  return (
    <section className="card connection-detail">
      <div className="section-card-heading">
        <div>
          <h3>The change at {j.leg1.to}</h3>
          <p>A clearer picture of the in-between.</p>
        </div>
        <span className="muted-icon">
          <ArrowLeftRight size={19} />
        </span>
      </div>
      <div className="connection-track">
        <div className="track-point">
          <span className="track-dot purple" />
          <div>
            <span>Arrive · Platform {j.first.platform || "TBC"}</span>
            <strong>
              {time(j.first.arrivalAt)}{" "}
              {j.first.arrivalAt !== j.leg1.arrivalAt && (
                <del>{time(j.leg1.arrivalAt)}</del>
              )}
            </strong>
            <small>{j.leg1.name}</small>
          </div>
        </div>
        <div className="walk-segment">
          <Footprints size={17} />
          <span>
            {d.transferMin}–{d.transferMax} min transfer
          </span>
          <span className="walk-line" />
        </div>
        <div className="track-point">
          <span className="track-dot orange" />
          <div>
            <span>Depart · Platform {j.second.platform || "TBC"}</span>
            <strong>{time(j.second.departureAt)}</strong>
            <small>{j.leg2.name}</small>
          </div>
        </div>
      </div>
      <div className="detail-caption">
        <Info size={14} />
        <span>
          {d.stale
            ? "Times shown are last known estimates."
            : `${j.transferMinutes} min walk + ${j.extraBuffer} min personal buffer + platform allowance.`}{" "}
          All times IST.
        </span>
      </div>
    </section>
  );
}
function Alternatives({
  journey: j,
  demo,
}: {
  journey: Journey;
  demo: boolean;
}) {
  const alternatives = feasibleAlternatives(
    j.alternatives,
    j.first,
    evaluate(j),
  );
  return (
    <section className="card alternatives-card">
      <div className="section-card-heading">
        <div>
          <h3>A plan B, just in case.</h3>
          <p>
            Next services from {j.leg1.to} to {j.leg2.to}.
          </p>
        </div>
        <span className="icon-tile">
          <ArrowUpRight size={19} />
        </span>
      </div>
      {alternatives.length ? (
        alternatives.slice(0, 2).map((a, i) => (
          <div className="alternative" key={a.number}>
            <span className="alternative-train">
              <TrainFront size={20} />
            </span>
            <div className="alternative-name">
              <strong>{a.name}</strong>
              <span>
                #{a.number} <i>·</i> Platform {a.platform || "TBC"}{" "}
                {demo && <i>· Sample</i>}
              </span>
            </div>
            <div className="alternative-time">
              <strong>{time(a.departureAt)}</strong>
              <span>{dateLabel(a.departureAt)}</span>
            </div>
            {i === 0 && <span className="next-label">NEXT</span>}
          </div>
        ))
      ) : (
        <div className="empty-alternatives">
          <CloudFog size={25} />
          <p>No verified service to suggest yet.</p>
          <small>
            {evaluate(j).pending
              ? "Plan B appears once your first train is running, from two hours before the connection."
              : evaluate(j).stale
                ? "We need fresh arrival data before suggesting a feasible train."
                : "We’ll check again as the connection approaches."}
          </small>
        </div>
      )}
      <div className="detail-caption">
        <Info size={14} />
        <span>
          {demo
            ? "Illustrative services, not a real timetable."
            : "Possible services only. Verify running status and ticket eligibility before boarding."}
        </span>
      </div>
    </section>
  );
}
export function AlertList({
  alerts,
  limit,
}: {
  alerts: Alert[];
  limit?: number;
}) {
  const rows = limit ? alerts.slice(0, limit) : alerts;
  return rows.length ? (
    <div className="alert-list">
      {rows.map((a) => (
        <article key={a.id} className="alert-row">
          <span className={`alert-icon ${a.status}`}>
            <Bell size={17} />
          </span>
          <div>
            <strong>{a.title}</strong>
            <p>{a.message}</p>
            <small>
              {a.simulated
                ? "Demo alert · Not sent externally"
                : a.delivery === "sent"
                  ? "Published to SNS"
                  : a.delivery === "skipped"
                    ? "Email not sent · check consent in Preferences"
                    : "Queued for delivery"}
            </small>
          </div>
          <time dateTime={a.at}>
            {time(a.at)}
            <small>{dateLabel(a.at)}</small>
          </time>
        </article>
      ))}
    </div>
  ) : (
    <div className="quiet-alerts">
      <span className="quiet-icon">
        <Bell size={21} />
      </span>
      <div>
        <strong>A quiet inbox is a good thing.</strong>
        <p>We’ll give you a heads-up when your connection needs attention.</p>
      </div>
      <ShieldCheck size={20} />
    </div>
  );
}
export function Dashboard({ data, demo }: { data: Snapshot; demo: boolean }) {
  const journeys = data.journeys.filter((j) => j.active);
  const j = journeys[0];
  const d = j ? evaluate(j) : null;
  const next = j ? feasibleAlternatives(j.alternatives, j.first, d!)[0] : null;
  return (
    <>
      <PageHeader
        eyebrow="A LITTLE CERTAINTY, ALONG THE WAY"
        title="Your way home, looked after."
        description="Two trains. One connection. We’ll keep an eye on the in-between."
      >
        <NewJourney preferences={data.preferences} />
      </PageHeader>
      <div className="overview-toolbar">
        <div className="section-title">
          <span className="small-sun">◷</span>
          <span>Your journey overview</span>
          <span className="today-label">
            {dateLabel(new Date().toISOString())}
          </span>
        </div>
        <RefreshOverview />
      </div>
      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-icon lilac">
            <RouteIcon />
          </span>
          <div>
            <span>Journeys being watched</span>
            <strong>
              {String(journeys.length).padStart(2, "0")}
              <small>
                {journeys.length === 1
                  ? "One less thing to think about"
                  : "We’ve got your connections"}
              </small>
            </strong>
          </div>
          <span className="stat-decoration">
            <Activity size={37} />
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-icon peach">
            <Clock size={21} />
          </span>
          <div>
            <span>Connection breathing room</span>
            <strong>
              {d?.marginMinutes === null || !d
                ? "—"
                : `${d.marginMinutes > 0 ? "+" : ""}${d.marginMinutes}`}
              <em>{d?.marginMinutes === null || !d ? "" : "min"}</em>
              <small>
                {!d
                  ? "Add a journey to get started"
                  : d.pending
                    ? "Live checks start before departure"
                    : d.stale
                      ? "Waiting for a fresh update"
                      : d.marginMinutes! < 0
                        ? "A little tight. Let’s keep watching."
                        : "After your transfer allowance"}
              </small>
            </strong>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon sage">
            <TrainFront size={21} />
          </span>
          <div>
            <span>Your next possible service</span>
            <strong>
              {next ? time(next.departureAt) : "—"}
              <small>
                {next
                  ? `${j!.leg1.to} → ${j!.leg2.to}`
                  : "We’ll find a plan B when we can"}
              </small>
            </strong>
          </div>
          <ArrowUpRight size={19} className="stat-arrow" />
        </div>
      </div>
      {j ? (
        <>
          <div className="active-section-label">
            <h2>
              Your active journey{" "}
              <span>{String(journeys.length).padStart(2, "0")}</span>
            </h2>
            <Link href="/journeys">
              View all journeys <ArrowRight size={14} />
            </Link>
          </div>
          <div className="dashboard-grid">
            <div className="dashboard-primary">
              <JourneyCard journey={j} demo={demo} />
              <ConnectionDetail journey={j} />
              <JourneyMap journey={j} />
            </div>
            <div className="dashboard-secondary">
              <Outlook journey={j} />
              <Alternatives journey={j} demo={demo} />
              <div className="watch-note">
                <span className="watch-icon">
                  <ShieldCheck size={24} />
                </span>
                <div>
                  <strong>Consider it looked after.</strong>
                  <p>
                    {demo
                      ? "Try delay, patchy data, or recovery from the journey’s ··· menu."
                      : `We check every ${monitorIntervalMs() / 60000} minutes during your journey and only alert when it matters.`}
                  </p>
                  <Link href="/how-it-works">
                    How we watch your connection <ArrowUpRight size={12} />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="card empty-state">
          <span className="empty-state-icon">
            <TrainFront size={35} />
          </span>
          <h2>Your next journey starts here.</h2>
          <p>Add both trains and we’ll watch the connection for you.</p>
          <NewJourney preferences={data.preferences} />
        </div>
      )}
      <section className="card recent-alerts">
        <div className="section-card-heading">
          <h3>Recent heads-ups</h3>
          <Link href="/alerts">
            View all alerts <ArrowRight size={14} />
          </Link>
        </div>
        <AlertList alerts={data.alerts} limit={2} />
      </section>
      {demo && (
        <div className="demo-banner">
          <span>
            <CloudFog size={17} />
            <strong>A little preview of a calmer commute.</strong> You’re
            exploring sample data. No real trains are being tracked.
          </span>
          <Link href="/how-it-works">
            About demo mode <ArrowUpRight size={14} />
          </Link>
        </div>
      )}
    </>
  );
}
function RouteIcon() {
  return <ArrowLeftRight size={22} />;
}
