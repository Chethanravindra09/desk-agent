import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ['@anthropic-ai/claude-agent-sdk'], // it launches its own helper program; must not be bundled
};

export default nextConfig;
