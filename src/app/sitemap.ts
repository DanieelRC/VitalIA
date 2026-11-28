import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

// Solo páginas públicas
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const { data } = await (await createClient()).rpc("public_slugs");
  const profiles = ((data ?? []) as { slug: string; updated_at: string }[]).map((p) => ({ url: `${SITE_URL}/nutriologos/${p.slug}`, lastModified: new Date(p.updated_at), changeFrequency: "weekly" as const, priority: 0.7 }));
  return [
    { url: `${SITE_URL}/nutriologos`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    ...profiles,
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/registro`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/registro/estudiante`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/registro/paciente`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/login`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${SITE_URL}/privacidad`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/terminos`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];
}
