import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Áreas privadas (datos clínicos) y rutas técnicas: no se indexan
        disallow: ["/consultorio", "/portal", "/admin", "/admin-2fa", "/api/", "/auth/", "/invitacion", "/aviso/", "/login/verificar", "/registro/confirma"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
