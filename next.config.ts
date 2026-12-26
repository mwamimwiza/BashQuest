import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (see Dockerfile).
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
  // Dev-only: allow the preview proxy hostnames to load Next.js dev resources.
  allowedDevOrigins: ["*.freebuff.site", "*.agent37.app"],
};

export default nextConfig;
