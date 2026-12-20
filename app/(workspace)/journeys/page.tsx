import type { Metadata } from "next";
import { owner } from "@/lib/auth";
import { snapshot } from "@/lib/store";
import { PageHeader, JourneyCard } from "@/components/dashboard";
import { NewJourney } from "@/components/controls";
export const metadata: Metadata = { title: "My journeys" };
export default async function Page() {
  const data = await snapshot(await owner());
  const active = data.journeys.filter((j) => j.active);
  const past = data.journeys.filter((j) => !j.active);
  return (
    <>
      <PageHeader
        eyebrow="EVERY CONNECTION, IN ONE PLACE"
        title="The journeys ahead."
        description="Your trains, your transfers, and a little peace of mind."
      >
        <NewJourney preferences={data.preferences} />
      </PageHeader>
      <div className="active-section-label">
        <h2>
          Being watched <span>{active.length}</span>
        </h2>
        <span className="form-hint">Up to 10 active journeys</span>
      </div>
      <div className="journeys-grid">
        {active.length ? (
          active.map((j) => (
            <JourneyCard
              key={j.id}
              journey={j}
              demo={process.env.DATA_MODE !== "aws"}
              compact
            />
          ))
        ) : (
          <div className="card empty-state">
            <h2>A fresh start.</h2>
            <p>Plan a journey to start monitoring your connection.</p>
          </div>
        )}
      </div>
      {past.length > 0 && (
        <>
          <div className="active-section-label">
            <h2>
              Monitoring stopped <span>{past.length}</span>
            </h2>
          </div>
          <div className="journeys-grid">
            {past.map((j) => (
              <JourneyCard
                key={j.id}
                journey={j}
                demo={process.env.DATA_MODE !== "aws"}
                compact
              />
            ))}
          </div>
        </>
      )}
    </>
  );
}
