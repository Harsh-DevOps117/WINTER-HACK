import type { Metadata } from "next";
import {
  TrainFront,
  CloudFog,
  ArrowLeftRight,
  Bell,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";
import { PageHeader } from "@/components/dashboard";
export const metadata: Metadata = { title: "How it works" };
const steps = [
  {
    icon: TrainFront,
    title: "Tell us about both trains.",
    body: "Add each train, your travel dates, and the station where you change. Times are shown in India Standard Time. Use the correct arrival date for an overnight trip.",
  },
  {
    icon: ArrowLeftRight,
    title: "We leave room for the transfer.",
    body: "Your walking time and personal buffer are combined with an extra allowance: 5 minutes for different platforms, or 8 minutes if either platform is unknown.",
  },
  {
    icon: CloudFog,
    title: "Uncertainty stays visible.",
    body: "An update more than 8 minutes old, a missing timestamp, or an invalid forecast means the connection is uncertain. We never turn missing information into an “on time” claim. If your connecting train hasn’t reported yet, we use its timetable departure, because trains don’t leave early.",
  },
  {
    icon: Bell,
    title: "A heads-up when it matters.",
    body: "Risk is confirmed by two distinct upstream observations. If departure is within 10 minutes, a train is cancelled, or your connection leaves before you could change, we alert immediately. The same warning has a 15-minute cooldown, and when a warned connection recovers we send one all-clear.",
  },
  {
    icon: ShieldCheck,
    title: "A possible plan B.",
    body: "When fresh data supports it, we look for the next service after your arrival and transfer allowance. Suggestions are not bookings. Check ticket eligibility, availability, and station announcements before boarding.",
  },
];
export default function Page() {
  const demo = process.env.DATA_MODE !== "aws";
  return (
    <>
      <PageHeader
        eyebrow="LESS GUESSWORK, MORE PEACE OF MIND"
        title="We watch the in-between."
        description="A thoughtful safety net for a journey with more than one train."
      />
      <div className="how-grid">
        {steps.map((s, i) => (
          <section className="card how-card" key={s.title}>
            <span className="how-number">0{i + 1}</span>
            <span className="icon-tile">
              <s.icon size={24} />
            </span>
            <h2>{s.title}</h2>
            <p>{s.body}</p>
          </section>
        ))}
      </div>
      <div className="card about-demo">
        <CloudFog size={30} />
        <div>
          <h2>{demo ? "You’re in demo mode." : "About live information."}</h2>
          <p>
            {demo
              ? "This workspace uses an illustrative timetable and simulated observations. Train names and numbers are examples; no real journey is tracked and no email or SMS is sent. Use the journey’s options menu to explore delay, missing updates, and recovery."
              : "Live information is supplied by an independent train data provider and can lag real conditions. Each signed-in traveller has a separate SNS topic. Alerts go only to their verified and confirmed email. Check official station information before changing your plans."}
          </p>
          <p>
            Signed-in journeys belong to your verified account. Guest demo
            journeys stay in the current browser. Searching never enables email
            alerts.
          </p>
        </div>
      </div>
    </>
  );
}
