/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  
  i18n: {
    locales: ['en', 'es'],
    defaultLocale: 'en',
    // localeDetection: true,
  },
  
  images: {
    formats: ['image/webp', 'image/avif'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  
  sassOptions: {
    includePaths: ['./styles'],
    // prependData: `@import "./styles/variables.scss";`,
  },
  
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin',
          },
        ],
      },
    ];
  },

  async rewrites() {
    return [
      { source: '/nzt', destination: 'https://nzt-limitless-next.vercel.app/nzt' },
      { source: '/nzt/:path*', destination: 'https://nzt-limitless-next.vercel.app/nzt/:path*' },
      { source: '/vivo', destination: 'https://vivo-next.vercel.app/vivo' },
      { source: '/vivo/:path*', destination: 'https://vivo-next.vercel.app/vivo/:path*' },
      { source: '/nabi', destination: 'https://nabi-mocha.vercel.app/nabi' },
      { source: '/nabi/:path*', destination: 'https://nabi-mocha.vercel.app/nabi/:path*' },
    ];
  },
  
  experimental: {
    optimizeCss: false,
    scrollRestoration: true,
  },
  
  env: {
    SITE_URL: process.env.SITE_URL || 'http://localhost:4000',
  },
  // output: 'standalone', // Para Docker deployments
};

module.exports = nextConfig;