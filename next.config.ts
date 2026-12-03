import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Images are served from R2 through /media (or a custom R2 domain); no Next image optimizer needed.
  images: { unoptimized: true },
  async redirects() {
    // One canonical address: www.deelush.co.za -> deelush.co.za
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.deelush.co.za" }],
        destination: "https://deelush.co.za/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

// Makes D1 / R2 bindings and .dev.vars available to `next dev` via getCloudflareContext().
initOpenNextCloudflareForDev();
