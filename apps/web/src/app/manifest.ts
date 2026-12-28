import type { MetadataRoute } from "next";

/**
 * The web app manifest: Halaqat installs like an app (an icon, full screen,
 * Arabic and right to left). Google Play is closed to Syria for now, so the
 * installed web app is the app (reference study, part 7).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "حلقات",
    short_name: "حلقات",
    description: "متابعة حلقات القرآن في المسجد: الحضور والتسميع والحفظ",
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#16a34a",
    icons: [
      { src: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
