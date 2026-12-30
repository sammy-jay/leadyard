// Sends one message to one lead on any channel, and enforces the rules that keep an account from being banned.
import nodemailer from 'nodemailer';
import { all, clock, get, id, insert, run } from './db.ts';
import { env } from './env.ts';
import { api } from './http.ts';
import { alone, away, sharing } from './turns.ts';
import { open } from './crypto.ts';
import { accessToken } from './google.ts';
import { isRemoved } from './removed.ts';
import { blocked, emit, log, paid, planOf, prospect, setStatus, settings, track, tzOf, paused } from './workspace.ts';
import { dayStart } from '../shared/time.ts';
import { noticed } from '../shared/leads.ts';
import type { Row } from '../shared/leads.ts';

export const APP_OF: Record<string, string> = { Email: 'gm', WhatsApp: 'wa', TikTok: 'tt', Instagram: 'ig', Phone: 'ph' };
const HOUR = 36e5;
/** How long after a customer's last message each channel lets us write freely. */
export const WINDOW: Record<string, number> = { WhatsApp: 24 * HOUR, Instagram: 24 * HOUR, TikTok: 48 * HOUR };
/** kind: skip = this lead can never get it, later = try again after `until`, person = someone must step in, setup = the account is not ready. */
export class CannotSend extends Error {
  kind: 'skip' | 'later' | 'person' | 'setup';
  until?: number;
  constructor(kind: CannotSend['kind'], m: string, until?: number) {
    super(m);
    this.kind = kind;
    this.until = until;
  }
}

const first = (r: Row) =>
  r.ty === 'ppl' ? r.name.split(' ')[0] : r.ty === 'soc' ? r.name : r.ty === 'web' ? 'there' : r.name + ' team';
export const ownerName = (ws: string) =>
  get("SELECT u.name FROM members m JOIN users u ON u.id=m.user WHERE m.ws=? AND m.role='Owner' ORDER BY m.created", ws)?.name ||
  '';
/** Fills in {placeholders}. Anything it cannot fill stays in the text, and send() refuses to deliver it. */
export function render(ws: string, text: string, r: Row, vars: Row = {}): string {
  const s = settings(ws),
    note = vars.research || get('SELECT text FROM research WHERE ws=? AND prospect=?', ws, r.id)?.text || '';
  const v: Record<string, string> = {
    'first name': first(r),
    business: r.comp || r.name,
    name: r.name,
    city: r.city || '',
    role: r.title || '',
    'your name': ownerName(ws),
    'your business': s.biz,
    'example link': s.example,
    research: note || noticed(r),
    'ai text': vars.ai || '',
    'one thing we noticed about the business': vars.ai || note || noticed(r),
  };
  return text.replace(/\{([^{}]+)\}/g, (m, k) => v[k.trim().toLowerCase()] || m);
}
export const gaps = (t: string) => [...new Set(t.match(/\{[^{}\n]{1,60}\}/g) || [])];

export function emailLimit(ws: string) {
  const c = settings(ws),
    days = c.warmFrom ? Math.floor((clock.now() - c.warmFrom) / 864e5) : 0;
  return c.cfg.warm ? Math.min(c.cfg.day, 10 + 10 * Math.floor(days / 3)) : c.cfg.day;
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function transport(ws: string, cfg: Row) {
  if (cfg.refresh)
    return nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { type: 'OAuth2', user: cfg.user, accessToken: await accessToken(ws, 'gm') },
    });
  return nodemailer.createTransport({
    host: cfg.host,
    port: Number(cfg.port),
    secure: Number(cfg.port) === 465,
    ...(cfg.pass ? { auth: { user: cfg.user, pass: cfg.pass } } : {}),
    connectionTimeout: 15000,
  });
}
async function sendEmail(
  ws: string,
  cfg: Row,
  to: string,
  subject: string,
  text: string,
  ref: Row,
  reply?: string,
): Promise<string> {
  const s = settings(ws),
    link = (kind: string, url?: string) => {
      const l = id('l');
      insert('links', {
        id: l,
        ws,
        prospect: ref.prospect,
        run: ref.run,
        auto: ref.auto,
        kind,
        url: url || null,
        at: clock.now(),
      });
      return l;
    };
  const off = `${env.url}/u/${link('unsub')}`,
    foot = s.cfg.unsub.trim() || 'Reply stop and we will not write again.';
  let html = esc(text)
    .replace(/https?:\/\/[^\s<]+/g, (u) => {
      const raw = u.replace(/&amp;/g, '&');
      return `<a href="${s.cfg.track ? env.url + '/c/' + link('click', raw) : u}">${u}</a>`;
    })
    .replace(/\n/g, '<br>');
  html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">${html}<p style="font-size:12px;color:#666">${esc(foot)} <a href="${off}" style="color:#666">Unsubscribe</a></p>${s.cfg.track ? `<img src="${env.url}/o/${link('open')}.gif" width="1" height="1" alt="">` : ''}</div>`;
  const t = await transport(ws, cfg),
    m = await away(() =>
      t.sendMail({
        from: { name: s.biz || cfg.user, address: cfg.from || cfg.user },
        to,
        subject,
        text: `${text}\n\n${foot}\nUnsubscribe: ${off}`,
        html,
        headers: { 'List-Unsubscribe': `<${off}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        ...(reply ? { inReplyTo: reply, references: reply } : {}),
      }),
    );
  return m.messageId;
}

export interface Out {
  ch: string;
  prospect?: string | null;
  conv?: string;
  text: string;
  subject?: string;
  run?: string;
  auto?: string;
  side: 1 | 2;
  user?: string;
  place?: string;
  check?: () => void;
}
export function findConv(ws: string, ch: string, pid: string | null | undefined, addr = '') {
  return (
    (addr && get('SELECT * FROM convs WHERE ws=? AND ch=? AND lower(addr)=lower(?)', ws, ch, addr)) ||
    (pid && get('SELECT * FROM convs WHERE ws=? AND ch=? AND prospect=? ORDER BY updated DESC', ws, ch, pid)) ||
    undefined
  );
}

/** One delivery at a time per workspace, so messages sent together cannot slip past a daily limit. */
const queue = new Map<string, Promise<unknown>>();
function turn<T>(ws: string, fn: () => Promise<T>): Promise<T> {
  if (sharing()) return alone('send:' + ws, fn);
  const mine = (queue.get(ws) || Promise.resolve()).then(fn),
    quiet = mine.catch(() => {});
  queue.set(ws, quiet);
  quiet.then(() => {
    if (queue.get(ws) === quiet) queue.delete(ws);
  });
  return mine;
}
/** Delivers a message, records it, and moves the lead along. Throws CannotSend when a rule or a missing detail stops it. */
export const send = (ws: string, o: Out) => {
  if (paused(ws)) return Promise.reject(new CannotSend('setup', 'This account is paused'));
  return turn(ws, () => deliver(ws, o));
};
async function deliver(ws: string, o: Out): Promise<{ conv: string; status: string }> {
  o.check?.();
  let c: Row | undefined = o.conv ? get('SELECT * FROM convs WHERE id=? AND ws=?', o.conv, ws) : findConv(ws, o.ch, o.prospect);
  const r = prospect(ws, o.prospect || c?.prospect || null),
    now = clock.now(),
    s = settings(ws);
  const app = APP_OF[o.ch],
    cn = get('SELECT * FROM conns WHERE ws=? AND app=?', ws, app);
  if (!cn)
    throw new CannotSend(
      'setup',
      'Connect ' +
        ({ gm: 'your email', wa: 'WhatsApp', tt: 'TikTok', ig: 'Instagram', ph: 'a phone number' } as Row)[app] +
        ' first',
    );
  const to: string = c?.addr || (o.ch === 'Email' ? r?.email : o.ch === 'WhatsApp' ? r?.phone.replace(/[^\d+]/g, '') : '') || '',
    who = r?.name || c?.who || to;
  if (!to)
    throw new CannotSend(
      'skip',
      o.ch === 'Email'
        ? 'No email address for ' + who
        : o.ch === 'WhatsApp'
          ? 'No phone number for ' + who
          : who + ' has not written to you on ' + o.ch,
    );
  if (blocked(ws, to, r?.id) || (!c?.inbound && isRemoved(to))) throw new CannotSend('skip', who + ' asked not to be contacted');
  const text = r ? render(ws, o.text, r) : o.text,
    subject = o.subject && r ? render(ws, o.subject, r) : o.subject,
    gap = gaps(text + ' ' + (subject || ''));
  if (gap.length) throw new CannotSend('person', 'Fill in ' + gap[0] + ' before sending');
  const live = c?.last_in && now - c.last_in < (WINDOW[o.ch] || Infinity),
    cfg = open(cn.config);
  let template = false;
  if (o.ch === 'WhatsApp' && !live) {
    if (
      !c?.inbound &&
      !(r && get('SELECT 1 FROM convs WHERE ws=? AND prospect=? AND inbound=1', ws, r.id)) &&
      !(r && get('SELECT opt_in FROM leads WHERE ws=? AND prospect=?', ws, r.id)?.opt_in)
    )
      throw new CannotSend('skip', who + ' has not agreed to WhatsApp messages');
    if (cn.mode === 'live') {
      if (!cfg.template) throw new CannotSend('person', 'WhatsApp only allows an approved template after 24 hours');
      template = true;
    }
  }
  if ((o.ch === 'TikTok' || o.ch === 'Instagram') && !live)
    throw new CannotSend('skip', o.ch + ' only allows replies within ' + WINDOW[o.ch] / HOUR + ' hours');
  if (o.ch === 'Email') {
    const n = get(
      "SELECT COUNT(*) n FROM activity WHERE ws=? AND kind='sent' AND ch='Email' AND at>=?",
      ws,
      dayStart(now, tzOf(ws)),
    )!.n;
    if (o.side === 1 && n >= emailLimit(ws))
      throw new CannotSend('later', 'Daily email limit reached', dayStart(now, tzOf(ws), 1));
  }
  const cost = o.ch === 'WhatsApp' ? 1 : 0;
  let ext: string | null = null;
  const status = cn.mode === 'live' ? 'sent' : 'test';
  await paid(
    ws,
    cost,
    { kind: 'wa', what: 'Sent a WhatsApp message', place: o.place || 'Inbox', user: o.user, auto: o.auto },
    async () => {
      if (cn.mode !== 'live') return;
      const ref = { prospect: r?.id || null, run: o.run || null, auto: o.auto || null };
      if (o.ch === 'Email') {
        const last = c && get('SELECT ext FROM msgs WHERE conv=? AND ext IS NOT NULL ORDER BY at DESC', c.id),
          subj =
            subject ||
            (c && get('SELECT subject FROM msgs WHERE conv=? AND subject IS NOT NULL ORDER BY at DESC', c.id)?.subject) ||
            'Hello from ' + s.biz;
        ext = await sendEmail(ws, cfg, to, last && !/^re:/i.test(subj) ? 'Re: ' + subj : subj, text, ref, last?.ext);
      } else if (o.ch === 'WhatsApp')
        ext = (
          await api(`https://graph.facebook.com/v23.0/${cfg.phoneId}/messages`, {
            headers: { authorization: 'Bearer ' + cfg.token },
            body: {
              messaging_product: 'whatsapp',
              to: to.replace(/\D/g, ''),
              ...(template
                ? {
                    type: 'template',
                    template: {
                      name: cfg.template,
                      language: { code: cfg.lang || 'en' },
                      components: [{ type: 'body', parameters: [{ type: 'text', text: text.replace(/\s+/g, ' ') }] }],
                    },
                  }
                : { type: 'text', text: { body: text } }),
            },
          })
        ).messages?.[0]?.id;
      else if (o.ch === 'Instagram')
        ext = (
          await api('https://graph.instagram.com/v23.0/me/messages', {
            headers: { authorization: 'Bearer ' + cfg.token },
            body: { recipient: { id: to }, message: { text } },
          })
        ).message_id;
      else if (o.ch === 'TikTok') {
        const j = await api('https://business-api.tiktok.com/open_api/v1.3/business/message/send/', {
          headers: { 'Access-Token': cfg.token },
          body: {
            business_id: cfg.businessId,
            recipient_type: 'CONVERSATION',
            recipient: to,
            message_type: 'TEXT',
            text: { body: text },
          },
        });
        if (j.code) throw new Error('TikTok: ' + j.message);
        ext = j.data?.message?.message_id || null;
      }
    },
  );
  if (!c) {
    const cid = id('c');
    insert('convs', {
      id: cid,
      ws,
      prospect: r?.id || null,
      who,
      ch: o.ch,
      addr: to,
      want: 'Question',
      sum: '',
      draft: '',
      unread: 0,
      updated: now,
    });
    c = { id: cid };
  }
  insert('msgs', { id: id('g'), conv: c.id, side: o.side, text, subject: subject || null, ext: ext || null, status, at: now });
  run('UPDATE convs SET unread=0, sent=1, updated=? WHERE id=?', now, c.id);
  track(ws, 'sent', o.ch, r?.id || null, o.auto || null, cost, !!r?.sig);
  if (r) {
    setStatus(ws, r.id, 'Contacted', true);
    run('UPDATE leads SET touched=? WHERE ws=? AND prospect=?', now, ws, r.id);
  }
  emit(ws, ['convs', 'leads']);
  return { conv: c.id, status };
}

/** Starts an AI phone call. The result arrives later at /hooks/vapi. */
type CallRef = { run?: string; auto?: string; place: string; user?: string; check?: () => void };
export const call = (ws: string, r: Row, script: string, ref: CallRef) => turn(ws, () => dial(ws, r, script, ref));
async function dial(ws: string, r: Row, script: string, ref: CallRef) {
  ref.check?.();
  const cn = get("SELECT * FROM conns WHERE ws=? AND app='ph'", ws);
  if (!cn) throw new CannotSend('setup', 'Connect a phone number first');
  if (!planOf(ws).calls) throw new CannotSend('setup', 'Move to the Growth plan for AI phone calls');
  const to = r.phone.replace(/[^\d+]/g, '');
  if (!to) throw new CannotSend('skip', 'No phone number for ' + r.name);
  if (blocked(ws, to, r.id) || isRemoved(to)) throw new CannotSend('skip', r.name + ' asked not to be contacted');
  const agreed =
    get('SELECT opt_in FROM leads WHERE ws=? AND prospect=?', ws, r.id)?.opt_in ||
    all('SELECT 1 FROM convs WHERE ws=? AND prospect=? AND inbound=1', ws, r.id).length;
  if (!agreed) throw new CannotSend('person', r.name + ' has not agreed to an AI call');
  const text = render(ws, script, r),
    gap = gaps(text);
  if (gap.length) throw new CannotSend('person', 'Fill in ' + gap[0] + ' before calling');
  await paid(
    ws,
    10,
    { kind: 'call', what: 'AI phone call to ' + r.name, place: ref.place, auto: ref.auto, user: ref.user },
    async () => {
      if (cn.mode !== 'live') return;
      const cfg = open(cn.config),
        biz = settings(ws).biz;
      await api('https://api.vapi.ai/call', {
        headers: { authorization: 'Bearer ' + cfg.key },
        body: {
          phoneNumberId: cfg.phoneId,
          customer: { number: to },
          metadata: { ws, prospect: r.id, run: ref.run || '' },
          assistant: {
            firstMessage: `Hello, this is an AI assistant calling for ${biz}. Is now a good time?`,
            model: {
              provider: 'anthropic',
              model: cfg.model || env.aiModel,
              messages: [
                {
                  role: 'system',
                  content: `You are an AI phone assistant for ${biz}. You already said you are an AI. Be brief and polite, one question at a time. If they ask not to be called, apologise and end the call. You are calling ${r.name}.\n\n${text}`,
                },
              ],
            },
            voice: { provider: 'vapi', voiceId: 'Elliot' },
            server: { url: env.url + '/hooks/vapi', ...(env.vapiSecret ? { secret: env.vapiSecret } : {}) },
          },
        },
      });
    },
  );
  track(ws, 'sent', 'Phone', r.id, ref.auto || null, 10, !!r.sig);
  log(ws, r.id, 'AI phone call' + (cn.mode === 'live' ? '' : ' (test)'), '#FF9B7A');
  setStatus(ws, r.id, 'Contacted', true);
}
