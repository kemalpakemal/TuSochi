import type { NextConfig } from "next";
const config: NextConfig = {
  output: "standalone",
  transpilePackages: ["@tusochi/shared", "@tusochi/tokens"],
  poweredByHeader: false,
  devIndicators: false,
  allowedDevOrigins: [
    "*.europe-west2.run.app",
    "*.run.app",
    "127.0.0.1",
    "localhost",
  ],
};
export default config;
