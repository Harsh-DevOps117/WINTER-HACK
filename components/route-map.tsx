"use client";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { JourneyPath } from "@/lib/route-path";

export type MapTone = "safe" | "tight" | "risk" | "unknown";
const LEG1 = "#1677ff";
const LEG2 = "#7357f6";

function label(text: string, detail?: string) {
  const el = document.createElement("span");
  const strong = document.createElement("strong");
  strong.textContent = text;
  el.append(strong);
  if (detail) {
    const small = document.createElement("small");
    small.textContent = detail;
    el.append(small);
  }
  return el;
}

export function RouteMap({
  path: given,
  src,
  tone = "unknown",
  changeNote,
  height = 320,
  className = "",
}: {
  path?: JourneyPath | null;
  /** Fetch the path from /api/path instead of passing it in. */
  src?: string;
  tone?: MapTone;
  changeNote?: string;
  height?: number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [path, setPath] = useState<JourneyPath | null | undefined>(given);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!src) return setPath(given);
    let live = true;
    setFailed(false);
    fetch(src)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((p: JourneyPath) => live && setPath(p))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [src, given]);

  useEffect(() => {
    if (!path || !box.current) return;
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current) return;
      map = L.map(box.current, {
        scrollWheelZoom: false,
        zoomSnap: 0.25,
        attributionControl: true,
      });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      const casing = { color: "#fff", weight: 9, opacity: 0.9 };
      L.polyline(path.leg1, casing).addTo(map);
      L.polyline(path.leg2, casing).addTo(map);
      L.polyline(path.leg1, { color: LEG1, weight: 5 }).addTo(map);
      L.polyline(path.leg2, { color: LEG2, weight: 5 }).addTo(map);
      const end = (
        s: JourneyPath["from"],
        color: string,
        dir: "left" | "right",
      ) =>
        L.circleMarker([s.lat, s.lon], {
          radius: 7,
          color,
          weight: 3,
          fillColor: "#fff",
          fillOpacity: 1,
        })
          .bindTooltip(label(s.name), {
            permanent: true,
            direction: dir,
            className: "rm-label",
            offset: [dir === "left" ? -8 : 8, 0],
          })
          .addTo(map!);
      const west = path.from.lon <= path.to.lon;
      end(path.from, LEG1, west ? "left" : "right");
      end(path.to, LEG2, west ? "right" : "left");
      L.marker([path.via.lat, path.via.lon], {
        icon: L.divIcon({
          className: "",
          html: `<span class="rm-change rm-${tone}"><i></i></span>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        }),
        keyboard: false,
      })
        .bindTooltip(label(`Change at ${path.via.name}`, changeNote), {
          permanent: true,
          direction: "top",
          className: `rm-label rm-label-change rm-${tone}`,
          offset: [0, -14],
        })
        .addTo(map);
      map.fitBounds(L.latLngBounds([...path.leg1, ...path.leg2]), {
        padding: [56, 56],
      });
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [path, tone, changeNote]);

  if (failed || path === null)
    return (
      <div className={`route-map route-map-empty ${className}`}>
        We couldn&apos;t place these stations on the map yet.
      </div>
    );
  const summary = path
    ? `Route map. Train 1 from ${path.from.name} to ${path.via.name}, change at ${path.via.name}, train 2 to ${path.to.name}.`
    : "Loading route map.";
  return (
    <figure className={`route-map ${className}`} aria-label={summary}>
      <div
        ref={box}
        className="route-map-canvas"
        style={{ height }}
        aria-hidden={!path || undefined}
      />
      <figcaption>
        <span>
          <i style={{ background: LEG1 }} /> Train 1
        </span>
        <span>
          <i style={{ background: LEG2 }} /> Train 2
        </span>
        <span>
          <i className={`rm-key rm-${tone}`} /> Where you change
        </span>
        {path?.source === "approximate" && (
          <em>Approximate line between stations</em>
        )}
      </figcaption>
    </figure>
  );
}
