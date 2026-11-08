import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen is per-user, authenticated and live, so the classic dynamic
  // rendering model is used instead of Cache Components. See DECISIONS.md.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "lh3.googleusercontent.com" }],
  },
};

export default nextConfig;
