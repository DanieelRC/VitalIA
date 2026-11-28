"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export type MapPoint = { lat: number; lng: number; label?: string; href?: string; radiusKm?: number; tone?: "primary" | "muted" };

/** Mapa de OpenStreetMap (Leaflet) con puntos, radios de servicio y clic opcional para elegir un punto. */
export function MapView({ points, center, zoom = 12, onPick, className = "h-72" }: {
  points: MapPoint[]; center?: { lat: number; lng: number }; zoom?: number; onPick?: (p: { lat: number; lng: number }) => void; className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<import("leaflet").Map | null>(null);
  const layer = useRef<import("leaflet").LayerGroup | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    let alive = true;
    import("leaflet").then((L) => {
      if (!alive || !el.current || map.current) return;
      const m = L.map(el.current, { scrollWheelZoom: false, attributionControl: true }).setView([19.4326, -99.1332], zoom);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(m);
      m.on("click", (e) => pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      layer.current = L.layerGroup().addTo(m);
      map.current = m;
      draw(L);
    });
    return () => { alive = false; map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { import("leaflet").then(draw); });

  function draw(L: typeof import("leaflet")) {
    const m = map.current, g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const color = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || "#2f7d4f";
    const bounds: [number, number][] = [];
    for (const p of points) {
      if (p.radiusKm) L.circle([p.lat, p.lng], { radius: p.radiusKm * 1000, color, weight: 1.5, fillOpacity: 0.12 }).addTo(g);
      const mk = L.circleMarker([p.lat, p.lng], { radius: 8, color: "#fff", weight: 2, fillColor: p.tone === "muted" ? "#888" : color, fillOpacity: 1 }).addTo(g);
      if (p.label) mk.bindPopup(p.href ? `<a href="${p.href}">${escape(p.label)}</a>` : escape(p.label));
      bounds.push([p.lat, p.lng]);
    }
    if (center) m.setView([center.lat, center.lng], zoom);
    else if (bounds.length === 1) m.setView(bounds[0], zoom);
    else if (bounds.length > 1) m.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
  }

  return <div ref={el} className={`${className} z-0 w-full overflow-hidden rounded-2xl border border-border`} role="region" aria-label="Mapa" />;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
