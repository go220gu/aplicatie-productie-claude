/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: __dirname,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_APP_BUILD_ID: process.env.VERTEX_BUILD_ID || process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || (process.env.NODE_ENV === 'production' ? new Date().toISOString() : 'development') },
  // Kitul rulează pe un calculator din firmă: imaginile se servesc direct, fără procesare și fără adrese externe.
  images: { unoptimized: true },
};

module.exports = nextConfig;
