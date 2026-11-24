// Datos públicos del sitio para SEO (metadatos, sitemap, robots y Schema.org).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
export const SITE_NAME = "VitalIA";
export const SITE_TITLE = "VitalIA · Software para nutriólogos con copiloto de IA";
export const SITE_DESCRIPTION =
  "Software para nutriólogos en México: expediente SOAP/PES, fórmulas, plan por equivalentes SMAE, agenda, pagos y portal del paciente, con un copiloto de IA que calcula con tus fórmulas y te deja borradores para revisar.";
export const SITE_KEYWORDS = [
  "software para nutriólogos",
  "software de nutrición",
  "expediente nutricional",
  "plan de alimentación",
  "equivalentes SMAE",
  "nota SOAP nutrición",
  "consultorio de nutrición",
  "app para nutriólogos",
  "inteligencia artificial nutrición",
  "portal del paciente",
  "VitalIA",
];
