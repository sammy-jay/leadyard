// Tells people when something needs them: in the app, by email or on WhatsApp. Also sends signed webhooks.
import { all, clock, get } from './db.ts';
import { env } from './env.ts';
import { api, safeFetch } from './http.ts';
import { hmac, open } from './crypto.ts';
import { systemMail } from './mail.ts';
import { away, later } from './turns.ts';
import { emit, hooks, planOf, settings } from './workspace.ts';
import type { Row } from '../shared/leads.ts';

export const owner = (ws: string) =>
  get("SELECT u.* FROM members m JOIN users u ON u.id=m.user WHERE m.ws=? AND m.role='Owner' ORDER BY m.created", ws);
async function whatsappOwner(ws: string, text: string) {
  const c = get("SELECT mode,config FROM conns WHERE ws=? AND app='wa'", ws);
  if (c?.mode !== 'live') return;
  const cfg = open(c.config);
  if (!cfg.notify) return;
  await api(`https://graph.facebook.com/v23.0/${cfg.phoneId}/messages`, {
    headers: { authorization: 'Bearer ' + cfg.token },
    body: { messaging_product: 'whatsapp', to: cfg.notify.replace(/\D/g, ''), type: 'text', text: { body: text } },
  });
}
/** kind 0-5 follows the Alerts table in Settings. -1, -2 and -3 mean only in the app, only email, only WhatsApp. */
export function alert(ws: string, kind: number, title: string, body: string) {
  const [app, mail, wa] = kind >= 0 ? settings(ws).mx[kind] || [1, 0, 0] : [kind === -1, kind === -2, kind === -3];
  if (app) emit(ws, [], title);
  const o = owner(ws);
  if (mail && o)
    later('Alert by email', () =>
      systemMail(o.contact, title, body, {
        link: ['Open Leadyard', env.url + '/home'],
        note: 'Choose what you hear about in Settings, Alerts.',
      }),
    );
  if (wa) later('WhatsApp alert', () => whatsappOwner(ws, title + '\n' + body));
}
const RETRY = [0, 5e3, 6e4];
export async function post(url: string, body: string, headers: Record<string, string>): Promise<number> {
  for (let i = 0; ; i++) {
    if (RETRY[i]) await away(() => new Promise((r) => setTimeout(r, RETRY[i]).unref()));
    try {
      const r = await safeFetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });
      if (r.status < 500 || i === RETRY.length - 1) return r.status;
    } catch (e) {
      if (i === RETRY.length - 1) throw e;
    }
  }
}
export const sign = (secret: string, body: string) => 'sha256=' + hmac('sha256', secret, body);
export function event(ws: string, name: string, data: Row) {
  const s = settings(ws),
    body = JSON.stringify({ event: name, at: new Date(clock.now()).toISOString(), data });
  if (s.cfg.hook.trim() && s.evs.includes(name) && planOf(ws).api)
    later('Webhook', () => post(s.cfg.hook.trim(), body, { 'x-leadyard-signature': sign(s.cfg.hookSecret, body) }));
  for (const c of all("SELECT config FROM conns WHERE ws=? AND app='ap' AND mode='live'", ws)) {
    const cfg = open(c.config);
    if (name === 'New lead saved') later('Webhook', () => post(cfg.url, body, { authorization: 'Bearer ' + cfg.key }));
  }
}
hooks.alert = (ws, k, t, b) => {
  alert(ws, k, t, b);
  if (k === 4) event(ws, 'Credits low', { message: b });
};
hooks.event = event;
