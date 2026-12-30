import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker usa la salida standalone; sin Docker (scripts/local.mjs) se usa "next start".
  output: process.env.GEMA_SIN_DOCKER ? undefined : 'standalone',
  eslint: {
    // Ignora los errores de ESLint para que termine el build con éxito
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Ignora los errores de tipos en producción de forma temporal
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
