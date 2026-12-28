import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vitest/config";

// Verified against the built app: samples, trends, reload, PDF upload (PDF.js worker) and the three downloads.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

/** Adds the CSP meta tag to the built page only. The dev server needs inline scripts for hot reload. */
const cspMeta: Plugin = {
  name: "csp-meta",
  apply: "build",
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" }],
};

export default defineConfig({
  base: "./",
  plugins: [react(), cspMeta],
  build: {
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
