import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: [
    "@insiderepo/core",
    "@insiderepo/analyzer",
    "@insiderepo/graph",
    "@insiderepo/shared",
  ],
};

export default nextConfig;
