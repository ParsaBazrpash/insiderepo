import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";

// The workspace renders untrusted repository content. `connect-src 'self'`
// keeps any injected script from sending it elsewhere; no remote origins are
// needed. `upgrade-insecure-requests` is omitted because the app is served
// over plain HTTP on loopback.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  output: "standalone",
  images: { unoptimized: true },
  poweredByHeader: false,
  transpilePackages: [
    "@insiderepo/core",
    "@insiderepo/analyzer",
    "@insiderepo/graph",
    "@insiderepo/shared",
  ],
  headers() {
    return Promise.resolve([
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        ],
      },
    ]);
  },
};

export default nextConfig;
