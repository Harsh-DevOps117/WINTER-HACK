import Link from "next/link";
import type { Metadata } from "next";
import {
  Activity,
  Users,
  Route,
  Bell,
  ShieldCheck,
  ArrowUpRight,
  CloudFog,
  Pause,
  Radio,
  CheckCircle2,
  Clock,
  Mail,
  Search,
} from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getAdminData } from "@/lib/accounts";
import { PageHeader, Badge } from "@/components/dashboard";
import { AdminControl } from "@/components/admin-controls";
import { time, dateLabel, ago } from "@/lib/format";
import { getProviderBudget } from "@/lib/railkit-cache";
import { railkitEnabled, monitorIntervalMs } from "@/lib/provider-config";
import { evaluate } from "@/lib/risk";
export const metadata: Metadata = { title: "Operations" };
const views = [
  ["overview", "Overview"],
  ["users", "Travellers"],
  ["journeys", "Journeys"],
  ["alerts", "Delivery log"],
  ["system", "System & audit"],
];
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; q?: string }>;
}) {
  const actor = await requireAdmin();
  const params = await searchParams;
  const view = views.some((v) => v[0] === params.view)
    ? params.view!
    : "overview";
  const q = (params.q || "").trim().toLowerCase().slice(0, 100);
  const data = await getAdminData();
  const demo = process.env.DATA_MODE !== "aws";
  const providerOn = !demo && railkitEnabled();
  const budget = providerOn ? await getProviderBudget() : undefined;
  const users = data.users.filter(
    (u) => !q || `${u.email} ${u.name}`.toLowerCase().includes(q),
  );
  const journeys = data.journeys.filter(
    (j) =>
      !q ||
      `${j.leg1.from} ${j.leg2.to} ${j.leg1.number} ${j.ownerId}`
        .toLowerCase()
        .includes(q),
  );
  const userById = new Map(data.users.map((u) => [u.id, u]));
  const active = data.journeys.filter((j) => j.active);
  const issues = data.alerts.filter(
    (a) => a.delivery === "pending" || a.delivery === "skipped",
  );
  return (
    <>
      <PageHeader
        eyebrow="FOG MODE / OPERATIONS"
        title="Every connection, cared for."
        description="A private control room for travellers, monitoring, and alert delivery."
      >
        <span className="operator-badge">
          <ShieldCheck size={15} /> Administrator
        </span>
      </PageHeader>
      <section
        className={`operations-banner ${data.settings.monitoringPaused ? "paused" : ""}`}
      >
        <span className="operations-indicator">
          <Activity size={24} />
        </span>
        <div>
          <strong>
            {data.settings.monitoringPaused
              ? "Monitoring is paused"
              : !demo && !providerOn
                ? "Train data is not configured"
                : "Monitoring is ready"}
          </strong>
          <p>
            {data.settings.monitoringPaused
              ? "Scheduled checks are paused. Resume to continue checking active connections."
              : demo
                ? "Demo environment · changes stay local and no emails are sent."
                : "Workers honour the pause switch before starting each scheduled batch. In-flight checks may finish."}
          </p>
        </div>
        <AdminControl
          operation={data.settings.monitoringPaused ? "resume" : "pause"}
        />
      </section>
      <div className="admin-stats">
        <div className="card">
          <span>
            <Users size={18} /> Registered travellers
          </span>
          <strong>{data.users.length}</strong>
          <small>In latest 100 account records</small>
        </div>
        <div className="card">
          <span>
            <Route size={18} /> Active journeys
          </span>
          <strong>{active.length}</strong>
          <small>In latest 100 journey records</small>
        </div>
        <div className="card">
          <span>
            <Bell size={18} /> Published to SNS
          </span>
          <strong>
            {data.alerts.filter((a) => a.delivery === "sent").length}
          </strong>
          <small>In latest 100 retained alerts</small>
        </div>
        <div className="card">
          <span>
            <Clock size={18} /> Pending or skipped
          </span>
          <strong>{issues.length}</strong>
          <small>Check consent and delivery status</small>
        </div>
      </div>
      <nav className="admin-tabs" aria-label="Admin sections">
        {views.map(([key, label]) => (
          <Link
            key={key}
            href={`/admin?view=${key}`}
            className={view === key ? "selected" : ""}
            aria-current={view === key ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {(view === "users" || view === "journeys") && (
        <form className="admin-search" action="/admin">
          <input type="hidden" name="view" value={view} />
          <Search size={16} />
          <input
            name="q"
            aria-label="Search admin records"
            placeholder={
              view === "users"
                ? "Search travellers by name or email"
                : "Search route, train number, or owner ID"
            }
            defaultValue={params.q || ""}
            maxLength={100}
          />
          <button className="button secondary">Search</button>
        </form>
      )}
      {(view === "overview" || view === "users") && (
        <section className="card admin-table-card">
          <div className="section-card-heading">
            <div>
              <h3>
                {view === "overview"
                  ? "Your traveller community"
                  : "Travellers"}
              </h3>
              <p>
                Verified identity, account access, and personal email consent.
              </p>
            </div>
            {view === "overview" && (
              <Link href="/admin?view=users">
                View travellers <ArrowUpRight size={14} />
              </Link>
            )}
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Traveller</th>
                  <th>Email verified</th>
                  <th>Email alerts</th>
                  <th>Account</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.slice(0, view === "overview" ? 5 : 100).map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="table-person">
                        <span>{u.name[0].toUpperCase()}</span>
                        <div>
                          <strong>{u.name}</strong>
                          <small>{u.email}</small>
                        </div>
                        {u.role === "admin" && <ShieldCheck size={14} />}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`table-pill ${u.verified ? "green" : ""}`}
                      >
                        {u.verified ? "Verified" : "Unverified"}
                      </span>
                    </td>
                    <td>
                      <span className="table-pill">
                        {u.notifications.enabled
                          ? u.notifications.state
                          : "Off"}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`table-pill ${u.status === "active" ? "green" : "amber"}`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td>
                      {u.id === actor.id ? (
                        <span className="own-account">Your account</span>
                      ) : (
                        <AdminControl
                          operation={
                            u.status === "active" ? "suspend" : "restore"
                          }
                          targetId={u.id}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!users.length && (
              <div className="table-empty">
                <Users size={25} />
                <p>No travellers match this search.</p>
              </div>
            )}
          </div>
        </section>
      )}
      {(view === "overview" || view === "journeys") && (
        <section className="card admin-table-card">
          <div className="section-card-heading">
            <div>
              <h3>
                {view === "overview"
                  ? "Connections on the radar"
                  : "Journey monitor"}
              </h3>
              <p>
                Each journey belongs to one traveller. Operators can stop
                monitoring.
              </p>
            </div>
            {view === "overview" && (
              <Link href="/admin?view=journeys">
                All recent journeys <ArrowUpRight size={14} />
              </Link>
            )}
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Journey</th>
                  <th>Traveller</th>
                  <th>Connection</th>
                  <th>Monitoring</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {journeys.slice(0, view === "overview" ? 6 : 100).map((j) => (
                  <tr key={j.id}>
                    <td>
                      <strong>
                        {j.leg1.from} → {j.leg2.to}
                      </strong>
                      <small>
                        via {j.leg1.to} · {dateLabel(j.leg2.departureAt)} ·{" "}
                        {time(j.leg2.departureAt)} IST
                      </small>
                    </td>
                    <td>
                      <span>
                        {userById.get(j.ownerId)?.email ||
                          "Guest demo workspace"}
                      </span>
                    </td>
                    <td>
                      <Badge status={evaluate(j).status} />
                    </td>
                    <td>
                      <span className={`table-pill ${j.active ? "green" : ""}`}>
                        {j.active ? "Active" : "Stopped"}
                      </span>
                    </td>
                    <td>
                      {j.active ? (
                        <AdminControl
                          operation="stop"
                          targetId={j.ownerId}
                          journeyId={j.id}
                        />
                      ) : (
                        <span className="own-account">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!journeys.length && (
              <div className="table-empty">
                <Route size={25} />
                <p>No journeys match this search.</p>
              </div>
            )}
          </div>
        </section>
      )}
      {view === "alerts" && (
        <section className="card admin-table-card">
          <div className="section-card-heading">
            <div>
              <h3>Delivery, without the guesswork.</h3>
              <p>
                Published means SNS accepted the message. Inbox delivery is not
                guaranteed.
              </p>
            </div>
            <Mail size={20} />
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Heads-up</th>
                  <th>Traveller</th>
                  <th>Delivery</th>
                  <th>Assessed · IST</th>
                </tr>
              </thead>
              <tbody>
                {data.alerts.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.title}</strong>
                      <small>
                        {a.deliveryReason ||
                          (a.simulated
                            ? "Demo only. No external message."
                            : "Awaiting notification worker.")}
                      </small>
                    </td>
                    <td>
                      {userById.get(a.ownerId)?.email || "Guest demo workspace"}
                    </td>
                    <td>
                      <span
                        className={`table-pill ${a.delivery === "sent" ? "green" : a.delivery === "skipped" ? "amber" : ""}`}
                      >
                        {a.delivery}
                      </span>
                    </td>
                    <td>
                      {time(a.at)}
                      <small>{dateLabel(a.at)}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.alerts.length && (
              <div className="table-empty">
                <Bell size={25} />
                <p>No heads-ups yet. New delivery records will appear here.</p>
              </div>
            )}
          </div>
        </section>
      )}
      {(view === "overview" || view === "system") && (
        <div className="admin-system-grid">
          <section className="card system-card">
            <div className="section-card-heading">
              <h3>System configuration</h3>
              <Radio size={18} />
            </div>
            <dl>
              <div>
                <dt>Environment</dt>
                <dd>{demo ? "Local demo" : "AWS"}</dd>
              </div>
              <div>
                <dt>Train provider</dt>
                <dd>
                  {demo
                    ? "Simulated timetable"
                    : providerOn
                      ? "RailKit Node.js SDK"
                      : "Not configured"}
                </dd>
              </div>
              <div>
                <dt>Scheduled checks</dt>
                <dd>
                  {data.settings.monitoringPaused
                    ? "Paused"
                    : providerOn
                      ? `Every ${monitorIntervalMs() / 60000} minutes`
                      : "Disabled"}
                </dd>
              </div>
              {budget && (
                <div>
                  <dt>Train data request budget</dt>
                  <dd>
                    {budget.used.toLocaleString()} /{" "}
                    {budget.limit.toLocaleString()}
                  </dd>
                </div>
              )}
              <div>
                <dt>Email routing</dt>
                <dd>One private SNS topic per traveller</dd>
              </div>
              <div>
                <dt>Admin authorization</dt>
                <dd>
                  {demo
                    ? "Demo account role"
                    : "Cognito admins group, live check"}
                </dd>
              </div>
              <div>
                <dt>Records shown</dt>
                <dd>Latest 100 per category</dd>
              </div>
            </dl>
            <p className="system-footnote">
              Configuration status is not a health probe. Inspect AWS logs and
              alarms for service failures. Secrets are never displayed here.
            </p>
          </section>
          <section className="card audit-card">
            <div className="section-card-heading">
              <h3>Operator activity</h3>
              <ShieldCheck size={18} />
            </div>
            {data.audit.slice(0, view === "overview" ? 5 : 100).map((a) => (
              <div className="audit-row" key={a.id}>
                <span className="audit-marker" />
                <div>
                  <strong>{a.action.replaceAll(".", " · ")}</strong>
                  <small>
                    {userById.get(a.actorId)?.email || a.actorId} ·{" "}
                    {a.target === "system" ? "System" : a.target.slice(0, 20)}
                  </small>
                </div>
                <time>
                  {time(a.at)}
                  <small>{dateLabel(a.at)}</small>
                </time>
              </div>
            ))}
            {!data.audit.length && (
              <div className="table-empty">
                <ShieldCheck size={25} />
                <p>Operator actions will leave a trail here.</p>
              </div>
            )}
          </section>
        </div>
      )}
      <p className="standalone-hint">
        <ShieldCheck size={14} /> Admin access is checked on every page and
        action. Counts describe the latest retained records, not lifetime
        totals.
      </p>
    </>
  );
}
