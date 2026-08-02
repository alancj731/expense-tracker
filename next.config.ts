import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // postgres.js opens raw TCP sockets, so it has to stay outside the bundle.
  serverExternalPackages: ["postgres"],
};

export default nextConfig;
