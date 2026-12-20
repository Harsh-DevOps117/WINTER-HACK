import { DEMO_WAYPOINTS, stationByCode } from "./stations";

export type PathPoint = [number, number];
export type PathStation = {
  code: string;
  name: string;
  lat: number;
  lon: number;
};
export type JourneyPath = {
  from: PathStation;
  via: PathStation;
  to: PathStation;
  leg1: PathPoint[];
  leg2: PathPoint[];
  /** "railkit" follows the stations on the real line; "approximate" joins known stations. */
  source: "railkit" | "approximate";
};
type RouteLookup = (
  from: string,
  to: string,
) => Promise<{ stations: PathStation[] }>;

const point = (s: PathStation): PathPoint => [s.lat, s.lon];

/** A path built only from bundled station data. No network calls. */
export function approximatePath(
  fromCode: string,
  viaCode: string,
  toCode: string,
): JourneyPath | null {
  const [from, via, to] = [fromCode, viaCode, toCode].map((c) =>
    stationByCode(c),
  );
  if (!from || !via || !to) return null;
  const leg = (a: PathStation, b: PathStation) =>
    DEMO_WAYPOINTS[`${a.code}-${b.code}`] ??
    DEMO_WAYPOINTS[`${b.code}-${a.code}`]?.slice().reverse() ?? [
      point(a),
      point(b),
    ];
  return {
    from: pick(from),
    via: pick(via),
    to: pick(to),
    leg1: leg(from, via),
    leg2: leg(via, to),
    source: "approximate",
  };
}

const pick = (s: PathStation): PathStation => ({
  code: s.code,
  name: s.name,
  lat: s.lat,
  lon: s.lon,
});

/** Uses live route data when available and falls back to bundled stations. */
export async function journeyPath(
  fromCode: string,
  viaCode: string,
  toCode: string,
  lookup?: RouteLookup,
): Promise<JourneyPath | null> {
  if (lookup) {
    try {
      const [a, b] = await Promise.all([
        lookup(fromCode, viaCode),
        lookup(viaCode, toCode),
      ]);
      if (a.stations.length >= 2 && b.stations.length >= 2) {
        const known = (code: string, fallback: PathStation) => {
          const local = stationByCode(code);
          return {
            ...fallback,
            code,
            name: local?.name ?? fallback.name,
          };
        };
        return {
          from: known(fromCode, a.stations[0]),
          via: known(viaCode, a.stations.at(-1)!),
          to: known(toCode, b.stations.at(-1)!),
          leg1: a.stations.map(point),
          leg2: b.stations.map(point),
          source: "railkit",
        };
      }
    } catch {
      // Live route data is optional; fall through to bundled stations.
    }
  }
  return approximatePath(fromCode, viaCode, toCode);
}
