import type { Metadata } from "next";
import { owner, currentUser } from "@/lib/auth";
import { snapshot } from "@/lib/store";
import { PageHeader } from "@/components/dashboard";
import { EmailSettings } from "@/components/email-settings";
import { PreferencesForm } from "@/components/controls";
export const metadata: Metadata = { title: "Preferences" };
export default async function Page() {
  const data = await snapshot(await owner());
  return (
    <>
      <PageHeader
        eyebrow="YOUR JOURNEY, YOUR PACE"
        title="A little room to make it yours."
        description="Set your transfer time and how you’d like us to look after your connections."
      />
      <EmailSettings
        user={await currentUser()}
        demo={process.env.DATA_MODE !== "aws"}
      />
      <section className="card settings-card">
        <PreferencesForm
          value={data.preferences}
          demo={process.env.DATA_MODE !== "aws"}
        />
      </section>
      <p className="standalone-hint">
        Signed-in preferences belong to your account. Guest demo preferences
        stay in this browser workspace.
      </p>
    </>
  );
}
