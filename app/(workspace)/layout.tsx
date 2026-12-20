import { owner, currentUser } from "@/lib/auth";
import { Shell } from "@/components/shell";
import { aiConfigured } from "@/lib/assistant";
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  await owner();
  const user = await currentUser();
  return (
    <Shell
      user={user}
      demo={process.env.DATA_MODE !== "aws"}
      ai={aiConfigured()}
    >
      {children}
    </Shell>
  );
}
