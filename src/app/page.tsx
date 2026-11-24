import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import { Landing, type LandingPlan } from "@/components/landing";
import { createAdminClient, getSession } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/admin";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "es_MX", url: "/", siteName: SITE_NAME, title: SITE_TITLE, description: SITE_DESCRIPTION },
};

export default async function Home() {
  const s = await getSession();
  if (s) {
    // Administrador de la plataforma sin consultorio propio: su inicio es el panel
    if (s.role === "nutriologo" && !s.clinicId && (await isPlatformAdmin(s.userId))) redirect("/admin");
    redirect(s.role === "nutriologo" ? "/consultorio" : "/portal");
  }
  // Los planes son públicos (nombre, límite y tope de IA); se leen en el servidor
  const { data } = await createAdminClient().from("plans").select("code, name, max_patients, price_mxn, ai_budget_usd").eq("active", true).order("sort");
  const plans: LandingPlan[] = (data ?? []).map((p) => ({ ...p, price_mxn: p.price_mxn == null ? null : Number(p.price_mxn), ai_budget_usd: Number(p.ai_budget_usd) }));
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(plans) }} />
      <Landing plans={plans} />
    </>
  );
}

// Datos estructurados (Schema.org) para que Google muestre nombre, logo y precios en los resultados
function jsonLd(plans: LandingPlan[]) {
  const offers = plans.filter((p) => p.price_mxn != null).map((p) => ({
    "@type": "Offer", name: p.name, price: p.price_mxn, priceCurrency: "MXN", url: `${SITE_URL}/registro`,
  }));
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": `${SITE_URL}/#org`, name: SITE_NAME, url: SITE_URL, logo: `${SITE_URL}/brand/vitalia-logo.png` },
      { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: SITE_NAME, url: SITE_URL, inLanguage: "es-MX", publisher: { "@id": `${SITE_URL}/#org` } },
      {
        "@type": "SoftwareApplication", name: SITE_NAME, url: SITE_URL, description: SITE_DESCRIPTION,
        applicationCategory: "HealthApplication", operatingSystem: "Web", inLanguage: "es-MX",
        image: `${SITE_URL}/opengraph-image.png`, publisher: { "@id": `${SITE_URL}/#org` },
        ...(offers.length ? { offers } : {}),
      },
    ],
  };
  // Evita que un "<" en los datos cierre la etiqueta <script>
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
