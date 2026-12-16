import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand/colors";
import { ICONS } from "@/lib/brand/pwa-assets";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NITOR",
    short_name: "NITOR",
    description: "Strength log.",
    id: "/",
    start_url: "/",
    display: "standalone",
    background_color: BRAND.basalt,
    theme_color: BRAND.basalt,
    icons: [ICONS.any192, ICONS.any512, ICONS.maskable512].map((icon) => ({
      src: icon.src,
      sizes: `${icon.size}x${icon.size}`,
      type: "image/png",
      purpose: icon.purpose,
    })),
  };
}
