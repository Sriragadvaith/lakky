import type { NextConfig } from "next";
import path from "node:path";

const config: NextConfig = {
  distDir: process.env.INVENTORY_TEST_BUILD_DIR || ".next",
  agentRules: false,
  devIndicators: false,
  turbopack: { root: path.resolve(".") },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }
    ] }, { source: "/art/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    { source: "/art/:collection/:asset.glb.gz", headers: [
      { key: "Content-Type", value: "model/gltf-binary" },
      { key: "Content-Encoding", value: "gzip" }
    ] }];
  }
};
export default config;
