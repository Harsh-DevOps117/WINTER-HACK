import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { isDemo } from "@/lib/accounts";
import { railkitEnabled } from "@/lib/provider-config";
import { getStationRoute } from "@/lib/provider";
import { journeyPath } from "@/lib/route-path";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2,6}$/);
const query = z.object({ from: code, via: code, to: code });

export async function GET(request: Request) {
  const params = query.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!params.success)
    return Response.json(
      { error: "Use three station codes." },
      { status: 400 },
    );
  const { from, via, to } = params.data;
  const user = await currentUser();
  // Live route data spends the shared RailKit allowance, so only signed-in travellers use it.
  const live = !isDemo() && Boolean(user) && railkitEnabled();
  if (live && !(await allow(user!.id, "PATH", 20, 60)))
    return Response.json(
      { error: "Too many map requests. Try again in a minute." },
      { status: 429 },
    );
  const path = await journeyPath(
    from,
    via,
    to,
    live ? getStationRoute : undefined,
  );
  if (!path)
    return Response.json(
      { error: "We could not place these stations on the map yet." },
      { status: 404 },
    );
  return Response.json(path, {
    headers: { "Cache-Control": "private, max-age=3600" },
  });
}
