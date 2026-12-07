import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Carbon Coaching",
    short_name: "Carbon",
    description: "Your training plan, logs and progress.",
    start_url: "/app",
    display: "standalone",
    background_color: "#0f100f",
    theme_color: "#0f100f",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
