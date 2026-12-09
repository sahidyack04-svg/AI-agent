import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // pdf-parse wraps pdfjs-dist, which dynamically imports its own worker script
  // (pdf.worker.mjs) relative to its own location at runtime. Bundling it into a
  // Turbopack/webpack chunk rewrites that path so the worker file can no longer be
  // found on disk ("Setting up fake worker failed: Cannot find module ...pdf.worker.mjs").
  // Excluding it from server bundling lets it load straight from node_modules instead,
  // where the worker file actually lives.
  // tesseract.js has the exact same problem for the same reason — its worker script
  // is resolved relative to its own on-disk location, which bundling breaks.
  serverExternalPackages: ["pdf-parse", "pdfjs-dist", "tesseract.js"],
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
