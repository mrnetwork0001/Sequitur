import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second build run without clobbering a server already serving .next
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The share-card image reads its fonts and backdrop from disk; ship them with the route.
  outputFileTracingIncludes: {
    "/api/card/**": ["./assets/fonts/*.woff", "./public/art/closing-horizon.jpg"],
  },
  serverExternalPackages: [
    "@coral-xyz/anchor",
    "@solana/web3.js",
    "@solana/spl-token",
  ],
  turbopack: {
    root: path.resolve(__dirname, ".."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
