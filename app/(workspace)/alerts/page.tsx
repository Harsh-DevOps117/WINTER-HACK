import type { Metadata } from "next";
import { Bell, ShieldCheck, Clock } from "lucide-react";
import { owner } from "@/lib/auth";
import { snapshot } from "@/lib/store";
import { PageHeader, AlertList } from "@/components/dashboard";
export const metadata: Metadata = { title: "Alerts" };
export default async function Page() {
  const data = await snapshot(await owner());
  return (
    <>
      <PageHeader
        eyebrow="ONLY WHEN IT MATTERS"
        title="A heads-up, not a distraction."
        description="Connection risks, patchy updates, and a way forward."
      />
      <div className="alert-intro">
        <span className="icon-tile">
          <ShieldCheck size={24} />
        </span>
        <div>
          <strong>Thoughtful alerts. A quieter journey.</strong>
          <p>
            We confirm risk with distinct train updates, allow for your transfer
            time, and avoid repeating the same warning for 15 minutes.
          </p>
        </div>
      </div>
      <section className="card alerts-page">
        <div className="section-card-heading">
          <h3>
            Your heads-ups{" "}
            <span className="count-badge">{data.alerts.length}</span>
          </h3>
          <span className="form-hint">
            <Clock size={13} /> Last 24 hours
          </span>
        </div>
        <AlertList alerts={data.alerts} />
      </section>
      <p className="standalone-hint">
        <Bell size={15} />
        {process.env.DATA_MODE === "aws"
          ? "Messages are published to the configured SNS topic. Subscription confirmation is required for email delivery."
          : "Demo alerts appear here only. Try “Increase delay” or “Patchy updates” from your journey’s options menu."}
      </p>
    </>
  );
}
