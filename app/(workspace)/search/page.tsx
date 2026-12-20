import {
  Search,
  MapPin,
  ArrowRight,
  TrainFront,
  Info,
  Clock,
} from "lucide-react";
import type { Metadata } from "next";
import { owner } from "@/lib/auth";
import { snapshot } from "@/lib/store";
import { PageHeader } from "@/components/dashboard";
import { NewJourney } from "@/components/controls";
import {
  findConnections,
  searchSchema,
  type ConnectionOption,
} from "@/lib/search";
import { istDate } from "@/lib/provider-date";
import { ProviderError } from "@/lib/railkit-sdk";
import { time, dateLabel } from "@/lib/format";
import { RouteMap } from "@/components/route-map";
export const metadata: Metadata = { title: "Find a connection" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    via?: string;
    to?: string;
    date?: string;
  }>;
}) {
  const ownerId = await owner();
  const data = await snapshot(ownerId);
  const params = await searchParams;
  const demo = process.env.DATA_MODE !== "aws";
  const defaultDate = istDate(
    new Date(Date.now() + (demo ? 86400000 : 0)).toISOString(),
  );
  let options: ConnectionOption[] = [];
  let error = "";
  const requested = Boolean(params.from || params.via || params.to);
  const parsed = searchSchema.safeParse(params);
  if (requested) {
    if (!parsed.success) error = parsed.error.issues[0].message;
    else
      try {
        options = await findConnections(ownerId, parsed.data);
      } catch (e) {
        error =
          e instanceof ProviderError ||
          (e as Error).message.includes("wait a minute")
            ? (e as Error).message
            : "Live search is unavailable. Check the train provider configuration or enter your known trains using Plan a journey.";
      }
  }
  return (
    <>
      <PageHeader
        eyebrow="A CONNECTION WORTH MAKING"
        title="Find your way home."
        description="Search both legs, choose a connection, and let us watch the transfer."
      >
        <NewJourney preferences={data.preferences} />
      </PageHeader>
      <form className="card connection-search-form" action="/search">
        <label>
          <span>
            <MapPin size={14} /> From station code
          </span>
          <input
            name="from"
            placeholder="PUNE"
            defaultValue={params.from || ""}
            pattern="[A-Za-z]{2,6}"
            maxLength={6}
            required
          />
        </label>
        <label>
          <span>
            <ArrowRight size={14} /> Change at
          </span>
          <input
            name="via"
            placeholder="KYN"
            defaultValue={params.via || ""}
            pattern="[A-Za-z]{2,6}"
            maxLength={6}
            required
          />
        </label>
        <label>
          <span>
            <MapPin size={14} /> To station code
          </span>
          <input
            name="to"
            placeholder="NK"
            defaultValue={params.to || ""}
            pattern="[A-Za-z]{2,6}"
            maxLength={6}
            required
          />
        </label>
        <label>
          <span>
            <Clock size={14} /> Travel date · IST
          </span>
          <input
            name="date"
            type="date"
            min={istDate(new Date().toISOString())}
            defaultValue={params.date || defaultDate}
            required
          />
        </label>
        <button className="button primary">
          <Search size={16} /> Find connections
        </button>
      </form>
      <div className="search-disclosure">
        <Info size={15} />
        <p>
          {demo
            ? "Demo search shows illustrative trains, not an actual timetable."
            : "Search shows scheduled same-day connections, not guaranteed availability. Check full dates before saving. Overnight transfers onto the next departure date may need manual entry."}{" "}
          Searching does not enable email alerts.
        </p>
      </div>
      {parsed.success && (
        <section className="card connection-search-map">
          <div className="section-card-heading">
            <div>
              <h3>Where the change happens</h3>
              <p>
                Train 1 to {parsed.data.via}, then train 2 on to{" "}
                {parsed.data.to}.
              </p>
            </div>
          </div>
          <RouteMap
            src={`/api/path?${new URLSearchParams({
              from: parsed.data.from,
              via: parsed.data.via,
              to: parsed.data.to,
            })}`}
            height={260}
          />
        </section>
      )}
      {error && (
        <div className="card search-error" role="alert">
          <Info size={23} />
          <p>{error}</p>
        </div>
      )}
      {options.length > 0 && (
        <div className="active-section-label">
          <h2>
            Possible connections <span>{options.length}</span>
          </h2>
          <span className="form-hint">Scheduled services · not bookings</span>
        </div>
      )}
      <div className="search-results">
        {options.map((o, i) => (
          <section
            className="card search-result"
            key={`${o.first.number}-${o.second.number}`}
          >
            <div className="search-result-heading">
              <span className="connection-choice">
                OPTION {String(i + 1).padStart(2, "0")}
              </span>
              <span className="neutral-badge">
                {demo ? "Demo timetable" : "Schedule only"}
              </span>
            </div>
            <div className="search-result-route">
              <div>
                <span>{o.first.fromCode}</span>
                <strong>{time(o.first.departureAt)}</strong>
                <small>{dateLabel(o.first.departureAt)}</small>
              </div>
              <span className="search-rail">
                <TrainFront size={18} />
                <i />
                <span>{o.first.toCode}</span>
                <i />
                <TrainFront size={18} />
              </span>
              <div>
                <span>{o.second.toCode}</span>
                <strong>{time(o.second.arrivalAt)}</strong>
                <small>{dateLabel(o.second.arrivalAt)}</small>
              </div>
            </div>
            <p>
              {o.first.name} <ArrowRight size={13} /> {o.second.name}
            </p>
            <div className="search-result-footer">
              <span>
                <Clock size={14} />
                {o.transferMinutes} min scheduled transfer
              </span>
              <NewJourney
                preferences={data.preferences}
                initial={{ first: o.first, second: o.second }}
                label="Monitor this connection"
              />
            </div>
          </section>
        ))}
      </div>
      {!options.length && !error && (
        <section className="card empty-state">
          <span className="empty-state-icon">
            <TrainFront size={32} />
          </span>
          <h2>
            {requested
              ? "No matching same-day connection."
              : "Two trains. A clearer plan."}
          </h2>
          <p>
            {requested
              ? "Try another date or enter your known trains manually."
              : "Enter your station codes and travel date to explore connections."}
          </p>
        </section>
      )}
    </>
  );
}
