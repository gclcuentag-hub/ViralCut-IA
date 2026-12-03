import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vercel usa su propio sistema de build; standalone solo para self-hosting
  ...(process.env.VERCEL ? {} : { output: "standalone" }),
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
