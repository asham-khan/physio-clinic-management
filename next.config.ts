import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  experimental: {
    // Patchy clinic Wi-Fi: if the connection drops, keep saves/navigations
    // pending and retry them when it's back instead of failing. Safe because
    // create actions are de-duplicated (src/lib/submission.ts).
    useOffline: true,
  },
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
