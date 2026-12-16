import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const nextConfig: NextConfig = {
  output: "standalone",
  // The Expo web app is in public/app (see the Dockerfile). It does its own
  // routing, so every /app path that is not a file gets its index.html.
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [{ source: "/app/:path*", destination: "/app/index.html" }],
    };
  },
};

export default withSentryConfig(nextConfig, {
  // Disable source map upload — not needed for GlitchTip
  sourcemaps: {
    disable: true,
  },
  // Disable telemetry
  telemetry: false,
});
