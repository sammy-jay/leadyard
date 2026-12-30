import type { NextConfig } from 'next';

const config: NextConfig = {
  // Tests build into a folder of their own, so a server that is running keeps its files.
  distDir: process.env.NEXT_DIST || '.next',
  // Settings that Vercel only promises while building.
  env: {
    ON_VERCEL: process.env.VERCEL ? '1' : '',
    ON_VERCEL_ENV: process.env.VERCEL_ENV || '',
    ON_VERCEL_HOST: process.env.VERCEL_PROJECT_PRODUCTION_URL || '',
  },
  // Files that are opened by name, which the build cannot see: the sample on the landing page and the engine that reads maps.
  outputFileTracingIncludes: {
    '/**': ['./.demo/*', './node_modules/.pnpm/@duckdb+node-bindings-*/node_modules/@duckdb/node-bindings-*/*'],
  },
  // Never part of what is put online.
  outputFileTracingExcludes: {
    '/**': [
      './data/**',
      './node_modules/.pnpm/@duckdb+node-bindings-*musl*/**',
      './.env*',
      './tests/**',
      './src/**',
      './.git/**',
      './.next*/cache/**',
      './*.md',
    ],
  },
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  reactStrictMode: true,
  // These read files or open sockets by themselves, so they are used as they are instead of being bundled.
  serverExternalPackages: [
    '@duckdb/node-api',
    'mongodb',
    'mongodb-memory-server-core',
    'imapflow',
    'mailparser',
    'nodemailer',
    'qrcode',
    '@anthropic-ai/sdk',
  ],
};
export default config;
