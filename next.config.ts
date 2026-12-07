import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Keep the maintained native Argon2 implementation in node_modules for
  // production Node.js runtimes (Cloud Run, Vercel, or a normal VM).
  serverExternalPackages: ["argon2"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
