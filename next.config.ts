import type { NextConfig } from 'next';

// Vercel starts a server for each request and stops it again. Automations, renewals and live updates need one that keeps running.
if (process.env.VERCEL)
  throw new Error(
    'Leadyard cannot run on Vercel: it needs one server that is always on. See "Running it for real" in README.md.',
  );

const config: NextConfig = {
  // Tests build into a folder of their own, so a server that is running keeps its files.
  distDir: process.env.NEXT_DIST || '.next',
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
