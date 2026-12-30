import type { NextConfig } from 'next';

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
