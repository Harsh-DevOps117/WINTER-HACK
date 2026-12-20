import { owner } from "@/lib/auth";
import { snapshot } from "@/lib/store";
import { Dashboard } from "@/components/dashboard";
export default async function Page() {
  const data = await snapshot(await owner());
  return <Dashboard data={data} demo={process.env.DATA_MODE !== "aws"} />;
}
