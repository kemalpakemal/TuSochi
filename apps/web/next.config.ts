import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@tusochi/shared", "@tusochi/tokens"],
  poweredByHeader: false,
  devIndicators: false,
};
export default config;
