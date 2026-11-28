import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Onest, STIX_Two_Text } from "next/font/google";
import { SwRegister } from "@/components/sw-register";
import { SITE_DESCRIPTION, SITE_KEYWORDS, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import "./globals.css";

/*
  CONTRATO DE DIRECCIÓN (impeccable · seed e22a0faa · dirección elegida por el usuario: "Plato del Bien Comer")
  THESIS: el color es información nutricional. Cada grupo de alimentos tiene un color fijo y cada tiempo de comida
    se dibuja como un plato; se rechaza el dashboard blanco de tarjetas idénticas con un acento verde.
  OWN-WORLD: verde/amarillo/rojo del plato + azul leche, café grasas, rosa azúcares; campo verde profundo en la
    navegación; formas circulares (platos, botones píldora); Bricolage Grotesque en títulos, Onest en texto.
  STORY: el paciente ve qué le toca hoy y cómo va; el nutriólogo captura, calcula y lee sin estorbos.
  FIRST VIEWPORT: (portal) saludo + "Hoy te toca" con un plato por tiempo de comida; (consultorio) navegación en
    campo verde y la tarea al centro.
  FORM: cartel de orientación alimentaria mexicano; candidato 1 de la lista propia.
  FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md,
    and every shipping raster carrying its provenance.
*/
const display = Bricolage_Grotesque({ variable: "--font-display", subsets: ["latin"], display: "swap" });
const body = Onest({ variable: "--font-body", subsets: ["latin"], display: "swap" });
// Tipografía matemática: solo para fórmulas, para que se distingan del texto corrido
const math = STIX_Two_Text({ variable: "--font-math", subsets: ["latin"], style: ["normal", "italic"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: "%s · VitalIA" },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "health",
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: {
    type: "website",
    locale: "es_MX",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  // Código de Google Search Console (método «etiqueta HTML»), si se configura
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
  appleWebApp: { capable: true, title: "VitalIA", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  // El teclado en Android reduce el área visible (y no la tapa): el campo del chat queda a la vista
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0f3a28" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1f16" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-MX">
      <body className={`${display.variable} ${body.variable} ${math.variable} antialiased`}>
        {children}
        <SwRegister />
      </body>
    </html>
  );
}
