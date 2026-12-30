import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { env } from './env.ts';

const scrypt = promisify(crypto.scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
const key = crypto.scryptSync(env.secret, 'leadyard-config', 32);

export const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export const token = (n = 32) => crypto.randomBytes(n).toString('base64url');
export const hmac = (algo: string, k: string, body: string | Buffer) => crypto.createHmac(algo, k).update(body).digest('hex');
export function same(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export async function hashPass(p: string) {
  const s = crypto.randomBytes(16);
  return s.toString('hex') + ':' + (await scrypt(p, s, 64)).toString('hex');
}
export async function checkPass(p: string, stored: string | null) {
  const [s, h] = (stored || '00:' + '00'.repeat(64)).split(':');
  return same((await scrypt(p, Buffer.from(s, 'hex'), 64)).toString('hex'), h) && !!stored;
}

export function seal(v: unknown) {
  const iv = crypto.randomBytes(12),
    c = crypto.createCipheriv('aes-256-gcm', key, iv),
    d = Buffer.concat([c.update(JSON.stringify(v), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64');
}
export function open<T = any>(s: string): T {
  const b = Buffer.from(s, 'base64'),
    d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  let text: string;
  try {
    text = Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch {
    throw new Error('APP_SECRET has changed since this was saved. Disconnect the app in Settings and connect it again');
  }
  return JSON.parse(text);
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const totpSecret = () => Array.from(crypto.randomBytes(32), (b) => B32[b & 31]).join('');
export function totp(secret: string, at = Date.now()) {
  let bits = '';
  for (const c of secret) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const k = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2))),
    m = Buffer.alloc(8);
  m.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = crypto.createHmac('sha1', k).update(m).digest(),
    o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
export const checkTotp = (secret: string, code: string) =>
  [-1, 0, 1].some((d) => same(totp(secret, Date.now() + d * 30000), code.replace(/\s/g, '')));
