import type { NextConfig } from "next";

// The local `prisma dev` database serves one connection at a time, so local
// builds prerender pages in a single worker. Unset in production.
const localPrismaDev = process.env.LOCAL_PRISMA_DEV === "1";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  ...(localPrismaDev && {
    experimental: {
      staticGenerationMinPagesPerWorker: 10_000,
      staticGenerationMaxConcurrency: 2,
      staticGenerationRetryCount: 2,
    },
  }),
  images: {
    // Only uploaded product images (served by app/media) may be optimised.
    // Add `remotePatterns` here when images move to Cloudinary/R2.
    localPatterns: [{ pathname: "/media/**", search: "" }],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // No one may frame the store (clickjacking); Razorpay's own window still opens.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
          // Browsers ignore this over plain http (local development).
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
