import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@insiderepo/shared"],
};

export default nextConfig;
