// Connecting and checking outside accounts.
import { ImapFlow } from 'imapflow';
import { clock, insert, run } from './db.ts';
import { env } from './env.ts';
import { api, publicHost, safeFetch } from './http.ts';
import { away } from './turns.ts';
import { seal, token } from './crypto.ts';
import { transport } from './channels.ts';
import { emit, patchSettings } from './workspace.ts';
import type { Row } from '../shared/leads.ts';

export function connect(ws: string, app: string, mode: 'live' | 'test', label: string, cfg: Row, route: string | null = null) {
  run('DELETE FROM conns WHERE ws=? AND app=?', ws, app);
  insert('conns', { ws, app, mode, label, config: seal(cfg), route, created: clock.now() });
  if (app === 'gm')
    patchSettings(ws, (s) => {
      s.warmFrom ||= clock.now();
    });
  emit(ws, ['conn', 'settings']);
}
const PRESET: Record<string, Row> = {
  'gmail.com': { host: 'smtp.gmail.com', port: 465, imap: 'imap.gmail.com', imapPort: 993 },
  'googlemail.com': { host: 'smtp.gmail.com', port: 465, imap: 'imap.gmail.com', imapPort: 993 },
  'outlook.com': { host: 'smtp-mail.outlook.com', port: 587, imap: 'outlook.office365.com', imapPort: 993 },
  'hotmail.com': { host: 'smtp-mail.outlook.com', port: 587, imap: 'outlook.office365.com', imapPort: 993 },
};
const need = (c: Row, ...k: string[]) => {
  for (const x of k) if (!String(c[x] || '').trim()) throw new Error('Fill in every field first.');
};
/** Tries the details before saving them, so a typing mistake shows up now and not at the first send. */
export async function connectLive(ws: string, app: string, c: Row): Promise<void> {
  if (app === 'gm') {
    need(c, 'user', 'pass');
    const p = PRESET[c.user.split('@')[1]?.toLowerCase()] || {},
      cfg: Row = {
        user: c.user.trim(),
        pass: c.pass.replace(/ /g, ''),
        from: c.user.trim(),
        host: c.host || p.host,
        port: Number(c.port || p.port || 465),
        imap: c.imap || p.imap,
        imapPort: Number(c.imapPort || p.imapPort || 993),
      };
    need(cfg, 'host', 'imap');
    await publicHost(cfg.host);
    await publicHost(cfg.imap);
    try {
      const t = await transport(ws, cfg);
      await away(() => t.verify());
    } catch (e) {
      throw new Error('Sending did not work: ' + (e instanceof Error ? e.message : e));
    }
    const im = new ImapFlow({
      host: cfg.imap,
      port: cfg.imapPort,
      secure: cfg.imapPort === 993,
      auth: { user: cfg.user, pass: cfg.pass },
      logger: false,
      connectionTimeout: 15000,
    });
    im.on('error', () => {});
    try {
      await away(async () => {
        await im.connect();
        await im.logout();
      });
    } catch (e) {
      throw new Error('Reading replies did not work: ' + (e instanceof Error ? e.message : e));
    }
    return connect(ws, app, 'live', cfg.user, cfg);
  }
  if (app === 'wa') {
    need(c, 'phoneId', 'token');
    const r = await api(
      `https://graph.facebook.com/v23.0/${encodeURIComponent(c.phoneId)}?fields=display_phone_number,verified_name`,
      { headers: { authorization: 'Bearer ' + c.token } },
    );
    return connect(
      ws,
      app,
      'live',
      r.display_phone_number || c.phoneId,
      { phoneId: c.phoneId, token: c.token, template: c.template || '', lang: c.lang || 'en', notify: c.notify || '' },
      c.phoneId,
    );
  }
  if (app === 'ig') {
    need(c, 'token');
    const r = await api('https://graph.instagram.com/v23.0/me?fields=user_id,username', {
      headers: { authorization: 'Bearer ' + c.token },
    });
    return connect(ws, app, 'live', '@' + r.username, { token: c.token }, String(r.user_id));
  }
  if (app === 'tt') {
    need(c, 'businessId', 'token');
    return connect(ws, app, 'live', c.businessId, { businessId: c.businessId, token: c.token }, c.businessId);
  }
  if (app === 'ph') {
    need(c, 'key', 'phoneId');
    const r = await api('https://api.vapi.ai/phone-number/' + encodeURIComponent(c.phoneId), {
      headers: { authorization: 'Bearer ' + c.key },
    });
    return connect(ws, app, 'live', r.number || c.phoneId, { key: c.key, phoneId: c.phoneId }, c.phoneId);
  }
  if (app === 'ap') {
    need(c, 'url');
    const u = new URL(c.url),
      key = c.key || token(24),
      r = await safeFetch(u.href, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
        body: JSON.stringify({ event: 'Test', at: new Date().toISOString(), data: {} }),
      });
    if (r.status >= 400) throw new Error('Your address answered ' + r.status + ' to a test event.');
    return connect(ws, app, 'live', u.host, { url: u.href, key });
  }
  throw new Error(
    env.googleId
      ? 'Use the Google button to connect this.'
      : 'This needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server.',
  );
}
