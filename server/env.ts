import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { address, company, home, price } from './site.ts';
import { PACKS } from '../shared/plans.ts';
import type { Cur } from '../shared/plans.ts';

if (fs.existsSync('.env')) process.loadEnvFile('.env');
const e = process.env;

export const PROD = e.NODE_ENV === 'production';
/** Vercel starts and stops servers as it needs them. */
export const VERCEL = !!(process.env.ON_VERCEL || e.VERCEL);
/** A preview or a server on somebody's own computer answers people, but leaves the background work to the real one. */
const REAL = VERCEL ? (e.VERCEL_ENV || process.env.ON_VERCEL_ENV || 'production') === 'production' : true;
/** There, only the folder for temporary files can be written to. */
export const DATA_DIR = VERCEL
  ? path.join(os.tmpdir(), 'leadyard')
  : path.resolve(/* turbopackIgnore: true */ e.DATA_DIR || 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

/** Encrypts saved passwords and tokens. Generated once for local use; production must set its own. */
function secret(): string {
  if (e.APP_SECRET) return e.APP_SECRET;
  if (PROD) throw new Error('Set APP_SECRET before running in production. It encrypts every connected account.');
  const f = path.join(DATA_DIR, 'secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
}

export const env = {
  url: address(),
  secret: secret(),
  /** Running on someone's own computer, not on the internet. */
  here: /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(address()),
  /** Where everything is kept. Empty starts a MongoDB on this computer. "off" keeps nothing: only for tests and the sample. */
  mongo: (e.MONGODB_URI || '').trim(),
  mongoPort: Number(e.LOCAL_MONGO_PORT || 27027),
  /** Several servers work on one database. Always so on Vercel. */
  shared: e.MONGODB_URI !== 'off' && (VERCEL || e.SHARED_DATABASE === 'on'),
  jobs: REAL && (VERCEL || e.SHARED_DATABASE === 'on' || !/\/\/(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(address())),
  /** Made-up leads, for the tests and the sample on the landing page. Never with a real database. */
  sampleLeads: e.LEADYARD_SAMPLE === 'on' && e.MONGODB_URI === 'off',
  /** Test connections record messages without delivering them. */
  testMode: e.TEST_MODE === 'on',
  allowPrivateUrls: e.ALLOW_PRIVATE_URLS === 'on',
  aiModel: e.AI_MODEL || 'claude-opus-5-6',
  aiOn: e.AI ? e.AI === 'on' : !!(e.ANTHROPIC_API_KEY || e.ANTHROPIC_AUTH_TOKEN || e.ANTHROPIC_PROFILE),
  googleId: e.GOOGLE_CLIENT_ID || '',
  googleSecret: e.GOOGLE_CLIENT_SECRET || '',
  metaSecret: e.META_APP_SECRET || '',
  hookVerify: e.WEBHOOK_VERIFY_TOKEN || '',
  tiktokSecret: e.TIKTOK_APP_SECRET || '',
  vapiSecret: e.VAPI_WEBHOOK_SECRET || '',
  placesKey: e.GOOGLE_PLACES_KEY || '',
  apolloKey: e.APOLLO_API_KEY || '',
  apifyToken: e.APIFY_TOKEN || '',
  hunterKey: e.HUNTER_API_KEY || '',
  /** Free business listings: Overture Maps first, OpenStreetMap when that does not answer. */
  overture: e.OVERTURE_MAPS !== 'off',
  osm: e.OPENSTREETMAP ? e.OPENSTREETMAP !== 'off' : true,
  paystackKey: e.PAYSTACK_SECRET_KEY || '',
  /** Paystack may also take dollars for a Nigerian business, once Paystack has switched that on. */
  paystackUsd: e.PAYSTACK_USD === 'on',
  stripeKey: e.STRIPE_SECRET_KEY || '',
  stripeHook: e.STRIPE_WEBHOOK_SECRET || '',
  /** Either one address, or the parts that mail providers show. */
  smtp: {
    url: e.SMTP_URL || '',
    host: (e.SMTP_HOST || '').trim(),
    port: Number(e.SMTP_PORT || 587),
    user: (e.SMTP_USER || '').trim(),
    pass: e.SMTP_PASS || '',
  },
  mailFrom: e.MAIL_FROM || '',
  /** The currency that the admin pages add up first. */
  packCurrency: home(),
  packs: PACKS,
  /** Whole units, each month for a plan and once for a pack of credits. */
  price: (cur: Cur, item: string | number) => price(cur, item),
  /** Messages from the Contact page and removal requests that need a person go here. */
  supportEmail: e.SUPPORT_EMAIL || '',
  /** Who may open /admin. Only this setting decides it, so nobody can become an admin from inside the app. */
  admins: new Set(
    (e.ADMIN_EMAILS || '')
      .split(/[\s,;]+/)
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean),
  ),
};

export const site = company();
/** What still has to be filled in before real customers arrive. */
export const missing = () => [
  ...(env.smtp.url || env.smtp.host
    ? []
    : ['SMTP_HOST, SMTP_USER, SMTP_PASS (nobody can confirm their email address without them)']),
  ...(env.mongo ? [] : ['MONGODB_URI (using a MongoDB on this computer)']),
  ...(env.admins.size ? [] : ['ADMIN_EMAILS (nobody can open /admin)']),
  ...(env.supportEmail ? [] : ['SUPPORT_EMAIL (messages from the Contact page are only kept in the database)']),
  ...(env.paystackKey ? [] : ['PAYSTACK_SECRET_KEY (customers cannot pay in naira)']),
  ...(env.stripeKey || (env.paystackKey && env.paystackUsd) ? [] : ['STRIPE_SECRET_KEY (customers cannot pay in US dollars)']),
  ...(env.stripeKey && !env.stripeHook
    ? ['STRIPE_WEBHOOK_SECRET (dollar payments are only noticed when the customer comes back)']
    : []),
  ...(env.hunterKey || env.apolloKey ? [] : ['HUNTER_API_KEY (no search for people and companies)']),
  ...(env.apifyToken ? [] : ['APIFY_TOKEN (no search for social profiles)']),
  ...(['company', 'address', 'country', 'privacy', 'legalDate', 'liability', 'refund', 'rollover'].every((k) => site[k])
    ? []
    : ['company and legal details on the public pages']),
];
