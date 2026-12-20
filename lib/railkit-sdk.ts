import { z } from "zod";

export type RailkitOperation =
  "info" | "live" | "search" | "station" | "route" | "stations";
export type RailkitSdk = Pick<
  typeof import("railkit"),
  | "configure"
  | "getTrainInfo"
  | "trackTrain"
  | "searchTrainBetweenStations"
  | "liveAtStation"
  | "stationRoutes"
  | "stationsByName"
>;
export class ProviderError extends Error {
  constructor(
    public readonly code:
      | "configuration"
      | "unavailable"
      | "quota"
      | "busy"
      | "timeout"
      | "invalid-response",
  ) {
    const messages = {
      configuration: "Live train data is not configured yet.",
      unavailable:
        "RailKit could not return train data. Please try again later.",
      quota:
        "The train data request allowance has been reached. You can still enter your known trains manually.",
      busy: "This train record is being refreshed. Please try again shortly.",
      timeout:
        "The train provider took too long to respond. Please try again later.",
      "invalid-response": "The train provider returned an incomplete record.",
    };
    super(messages[code]);
    this.name = "ProviderError";
  }
}
const envelope = z.object({
  success: z.boolean(),
  data: z.unknown().optional(),
  statusCode: z.number().optional(),
});
export function createSdkTransport(options: {
  key: () => Promise<string>;
  sdk?: () => Promise<RailkitSdk>;
  timeoutMs?: number;
}) {
  let configured: Promise<RailkitSdk> | undefined;
  const ready = async () => {
    configured ??= (async () => {
      const key = await options.key();
      if (!key) throw new ProviderError("configuration");
      const sdk = await (options.sdk?.() ?? import("railkit"));
      sdk.configure(key);
      return sdk;
    })();
    try {
      return await configured;
    } catch {
      configured = undefined;
      throw new ProviderError("configuration");
    }
  };
  return {
    ready,
    async call(operation: RailkitOperation, args: string[]): Promise<unknown> {
      const sdk = await ready();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const request =
          operation === "info"
            ? sdk.getTrainInfo(args[0])
            : operation === "live"
              ? sdk.trackTrain(args[0], args[1])
              : operation === "search"
                ? sdk.searchTrainBetweenStations(args[0], args[1], args[2])
                : operation === "route"
                  ? sdk.stationRoutes(args[0], args[1])
                  : operation === "stations"
                    ? sdk.stationsByName(args[0])
                    : sdk.liveAtStation(args[0], 8);
        const raw = await Promise.race([
          request,
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new ProviderError("timeout")),
              options.timeoutMs ?? 15000,
            );
          }),
        ]);
        const parsed = envelope.safeParse(raw);
        if (!parsed.success) throw new ProviderError("invalid-response");
        if (!parsed.data.success)
          throw new ProviderError(
            parsed.data.statusCode === 429 ? "quota" : "unavailable",
          );
        return parsed.data.data;
      } catch (error) {
        if (error instanceof ProviderError) throw error;
        // SDK error strings can contain request details. Never expose or log them.
        throw new ProviderError("unavailable");
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
  };
}
