import path from "path";

import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

/**
 * Create the next-intl plugin
 */
const withNextIntl = createNextIntlPlugin("./src/i18n.ts");

/**
 * One id for each build: the service worker keeps each build's files and
 * pages apart and drops the earlier build's (ADR 0005). Set once, in the
 * environment, so the build's own workers read the same one.
 */
process.env.HALAQAT_BUILD_ID ??= Date.now().toString(36);
const BUILD_ID = process.env.HALAQAT_BUILD_ID;

/**
 * Next.js configuration for Halaqat Web
 *
 * @see https://nextjs.org/docs/app/api-reference/next-config-js
 */
const nextConfig: NextConfig = {
  /**
   * Output mode for Next.js.
   * Standalone mode is enabled via environment variable for production/CI/Linux environments
   * to avoid EPERM symlink errors on Windows dev machines.
   */
  output: process.env.STANDALONE_OUTPUT === "true" ? "standalone" : undefined,

  // Allow tracing files outside the app directory (monorepo support)
  outputFileTracingRoot: path.join(__dirname, "../../"),

  // Enable React strict mode for highlighting potential problems
  reactStrictMode: true,

  // Transpile shared packages
  transpilePackages: ["@halaqat/types"],

  generateBuildId: async () => BUILD_ID,

  // (each page says its build, so the service worker keeps only pages of its own build)
  headers: async () => [{ source: "/:path*", headers: [{ key: "x-halaqat-build", value: BUILD_ID }] }],

  // Environment variables exposed to the browser
  env: {
    NEXT_PUBLIC_API_URL:
      process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api",
    NEXT_PUBLIC_BUILD_ID: BUILD_ID,
  },
};

export default withNextIntl(nextConfig);
