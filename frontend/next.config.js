// Harta desenează într-un proces separat al browserului; fișierul lui trebuie servit de aplicație, în aceeași versiune cu biblioteca.
try { require('node:fs').copyFileSync(require('node:path').join(__dirname, 'node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs'), require('node:path').join(__dirname, 'public/harta-worker.mjs')); } catch { /* în pachetul construit fișierul există deja */ }

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: __dirname,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_APP_BUILD_ID: process.env.VERTEX_BUILD_ID || process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || (process.env.NODE_ENV === 'production' ? new Date().toISOString() : 'development') },
  // Kitul rulează pe un calculator din firmă: imaginile se servesc direct, fără procesare și fără adrese externe.
  // Ferestrele vechi: legături din notificări, semne de carte și pagini de start salvate.
  redirects: async () => [{ source: '/livrari', destination: '/logistica', permanent: false }, { source: '/transport', destination: '/logistica', permanent: false }],
  images: { unoptimized: true },
};

module.exports = nextConfig;
