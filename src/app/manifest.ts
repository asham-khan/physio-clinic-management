import type { MetadataRoute } from "next";
import { CLINIC_NAME, CLINIC_SHORT_NAME } from "@/lib/clinic";
import { ICON_BG } from "@/lib/app-icon";

// Built per request so the name comes from CLINIC_NAME in the server's .env,
// not from whatever was set at build time.
export const dynamic = "force-dynamic";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: CLINIC_NAME,
    short_name: CLINIC_SHORT_NAME,
    description: `Patients, visits and payments for ${CLINIC_NAME}`,
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#ffffff",
    theme_color: ICON_BG,
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
