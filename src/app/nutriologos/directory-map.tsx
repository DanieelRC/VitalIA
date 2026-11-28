"use client";
import dynamic from "next/dynamic";
import type { MapPoint } from "@/components/map-view";

const MapView = dynamic(() => import("@/components/map-view").then((m) => m.MapView), { ssr: false, loading: () => <div className="h-56 animate-pulse rounded-2xl bg-surface-2 lg:h-[32rem]" /> });

export function DirectoryMap({ points, center }: { points: MapPoint[]; center?: { lat: number; lng: number } }) {
  const pts = center ? [...points, { ...center, label: "Tu ubicación", tone: "muted" as const }] : points;
  return <MapView points={pts} center={points.length ? undefined : center} zoom={12} className="h-56 lg:h-[32rem]" />;
}
