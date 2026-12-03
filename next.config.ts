import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Silenciar el warning de Turbopack al declarar config vacía
  turbopack: {},
  // Permitir cargas grandes en las API routes (chunks de audio)
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
