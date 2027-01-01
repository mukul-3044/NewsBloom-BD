import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "NEWSBLOOM BD",
    short_name: "NEWSBLOOM",
    description: "বাংলাদেশ ও বিশ্বের সর্বশেষ সংবাদ।",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f8faf8",
    theme_color: "#102f23",
    categories: ["news"],
    icons: [
      {
        src: "/pwa-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
