// Google sign-in, Calendar and Sheets.
import { env } from './env.ts';
import { api } from './http.ts';
import { seal, open } from './crypto.ts';
import { clock, get, run } from './db.ts';
import { at, local } from '../shared/time.ts';
import { tzOf } from './workspace.ts';

export const SCOPES: Record<string, string> = {
  login: 'openid email profile',
  gm: 'openid email https://mail.google.com/',
  ca: 'openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy',
  gs: 'openid email https://www.googleapis.com/auth/spreadsheets',
};
const back = env.url + '/auth/google/callback';
export const authUrl = (what: string, state: string) =>
  'https://accounts.google.com/o/oauth2/v2/auth?' +
  new URLSearchParams({
    client_id: env.googleId,
    redirect_uri: back,
    response_type: 'code',
    scope: SCOPES[what],
    state,
    ...(what === 'login' ? {} : { access_type: 'offline', prompt: 'consent' }),
  });
export const exchange = (code: string) =>
  api('https://oauth2.googleapis.com/token', {
    form: {
      code,
      client_id: env.googleId,
      client_secret: env.googleSecret,
      redirect_uri: back,
      grant_type: 'authorization_code',
    },
  });
/** The id_token comes straight from Google over TLS, so its payload can be read without checking the signature. */
export const claims = (idToken: string) => JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8'));

export async function accessToken(ws: string, app: string): Promise<string> {
  const c = get('SELECT config FROM conns WHERE ws=? AND app=?', ws, app),
    cfg = c && open(c.config);
  if (!cfg?.refresh) throw new Error('Google is not connected');
  if (cfg.access && cfg.exp > Date.now() + 60e3) return cfg.access;
  const t = await api('https://oauth2.googleapis.com/token', {
    form: { client_id: env.googleId, client_secret: env.googleSecret, refresh_token: cfg.refresh, grant_type: 'refresh_token' },
  });
  run(
    'UPDATE conns SET config=? WHERE ws=? AND app=?',
    seal({ ...cfg, access: t.access_token, exp: Date.now() + t.expires_in * 1000 }),
    ws,
    app,
  );
  return t.access_token;
}
const mode = (ws: string, app: string) => get('SELECT mode FROM conns WHERE ws=? AND app=?', ws, app)?.mode;
const minutes = (len: string) => (len === '1 hour' ? 60 : parseInt(len) || 30);

/** Three free times on the next working days, checked against the calendar when one is connected. */
export async function freeSlots(ws: string, len: string): Promise<number[]> {
  const tz = tzOf(ws),
    now = clock.now(),
    ms = minutes(len) * 6e4;
  let busy: { start: string; end: string }[] = [];
  if (mode(ws, 'ca') === 'live') {
    const t = await accessToken(ws, 'ca');
    busy = (
      await api('https://www.googleapis.com/calendar/v3/freeBusy', {
        headers: { authorization: 'Bearer ' + t },
        body: {
          timeMin: new Date(now).toISOString(),
          timeMax: new Date(now + 12 * 864e5).toISOString(),
          items: [{ id: 'primary' }],
        },
      })
    ).calendars.primary.busy;
  }
  const out: number[] = [];
  for (let d = 1; d < 12 && out.length < 3; d++)
    for (const h of [
      [11, 0],
      [14, 0],
      [9, 30],
      [16, 0],
    ]
      .slice(out.length % 3)
      .concat([
        [10, 0],
        [15, 0],
      ])) {
      const s = at(now, tz, h[0], h[1], d),
        wd = local(s, tz).wd;
      if (wd === 0 || wd === 6) break;
      if (!busy.some((b) => s < Date.parse(b.end) && s + ms > Date.parse(b.start))) {
        out.push(s);
        break;
      }
    }
  return out;
}
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function slotName(ts: number, tz: string) {
  const l = local(ts, tz),
    t = local(at(clock.now(), tz, 12, 0, 1), tz);
  return (
    (l.d === t.d && l.mo === t.mo ? 'tomorrow' : DAYS[l.wd]) +
    ' ' +
    String(l.h).padStart(2, '0') +
    ':' +
    String(l.mi).padStart(2, '0')
  );
}
export const offerText = (slots: number[], tz: string) => {
  const n = slots.map((s) => slotName(s, tz));
  return 'Here are three times that work for me: ' + n.slice(0, -1).join(', ') + ' or ' + n[n.length - 1] + '. Which suits you?';
};
/** Matches "Thursday works" or "11:00 please" to one of the offered times. */
export function pickSlot(text: string, slots: number[], tz: string): number | null {
  const t = text.toLowerCase(),
    hit = slots.filter((s) => {
      const l = local(s, tz),
        [day, time] = slotName(s, tz).toLowerCase().split(' '),
        h12 = l.h > 12 ? l.h - 12 : l.h;
      return (
        t.includes(day) ||
        t.includes(DAYS[l.wd].toLowerCase()) ||
        t.includes(time) ||
        new RegExp(`\\b${h12}\\s?${l.h >= 12 ? 'pm' : 'am'}\\b`).test(t)
      );
    });
  if (hit.length === 1) return hit[0];
  const n = [/\b(first|1st)\b/, /\b(second|2nd)\b/, /\b(third|3rd|last)\b/].findIndex((r) => r.test(t));
  return n >= 0 && slots[n] ? slots[n] : null;
}
export async function bookEvent(ws: string, ts: number, len: string, who: string, email: string) {
  if (mode(ws, 'ca') !== 'live') return;
  const t = await accessToken(ws, 'ca');
  await api('https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=all', {
    headers: { authorization: 'Bearer ' + t },
    body: {
      summary: 'Call with ' + who,
      start: { dateTime: new Date(ts).toISOString() },
      end: { dateTime: new Date(ts + minutes(len) * 6e4).toISOString() },
      ...(email ? { attendees: [{ email }] } : {}),
    },
  });
}
export async function addRow(ws: string, tab: string, cells: string[]) {
  const c = get('SELECT mode,config FROM conns WHERE ws=? AND app=?', ws, 'gs');
  if (!c) throw new Error('Google Sheets is not connected');
  if (c.mode === 'test') return;
  const cfg = open(c.config),
    t = await accessToken(ws, 'gs'),
    H = { authorization: 'Bearer ' + t },
    base = 'https://sheets.googleapis.com/v4/spreadsheets/' + cfg.sheet,
    range = encodeURIComponent(`'${tab.replace(/'/g, "''")}'!A1`);
  const add = () =>
    api(`${base}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      headers: H,
      body: { values: [cells] },
    });
  try {
    await add();
  } catch (e) {
    if (!/Unable to parse range/.test(String(e))) throw e;
    await api(base + ':batchUpdate', { headers: H, body: { requests: [{ addSheet: { properties: { title: tab } } }] } });
    await add();
  }
}
