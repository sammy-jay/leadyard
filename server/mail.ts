// Leadyard's own email: codes, password resets, invites, alerts. Customer messages go through channels.ts.
import nodemailer from 'nodemailer';
import type { SendMailOptions } from 'nodemailer';
import fs from 'node:fs';
import path from 'node:path';
import { all, clock, id, insert, run } from './db.ts';
import { DATA_DIR, VERCEL, env, site } from './env.ts';
import { away } from './turns.ts';

const { url, host, port, user, pass } = env.smtp;
export const mailReady = !!(url || host);
const local = /^(localhost|127\.|\[?::1)/.test(host);
const transport = !mailReady
  ? null
  : url
    ? nodemailer.createTransport(url)
    : nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        requireTLS: port !== 465 && !local,
        ...(user ? { auth: { user, pass } } : {}),
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 30000,
      });
/** Who our email comes from. An address that was never filled in is replaced by the mailbox we send with. */
export function sender() {
  const login = user || (url && decodeURIComponent(URL.parse(url)?.username || '')) || '';
  return !/your-domain|\.example\b/.test(env.mailFrom) && env.mailFrom
    ? env.mailFrom
    : login.includes('@')
      ? `Leadyard <${login}>`
      : 'Leadyard <no-reply@leadyard.example>';
}

const h = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export interface Extra {
  replyTo?: string;
  /** Shown large, to be typed over. */
  code?: string;
  /** A button: what it says and where it goes. */
  link?: [string, string];
  /** Small print under the button. */
  note?: string;
  /** Someone is waiting for this one, so do not try again later. */
  now?: boolean;
}
export function compose(subject: string, text: string, o: Extra = {}) {
  const font = "font-family:Inter,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;",
    p = (t: string, css: string) =>
      t
        .split(/\n{2,}/)
        .filter((x) => x.trim())
        .map((x) => `<p style="margin:0 0 16px;${css}">${h(x.trim()).replace(/\n/g, '<br>')}</p>`)
        .join(''),
    about = [site.company, site.address].filter(Boolean).join(', ');
  return {
    text: [text.trim(), o.code, o.link && o.link[0] + ':\n' + o.link[1], o.note].filter(Boolean).join('\n\n') + '\n\nLeadyard',
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${h(subject)}</title></head>
<body style="margin:0;background:#F3F1F8;${font}color:#1B1726">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F1F8"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:18px;overflow:hidden">
<tr><td style="background:#FFC83D;padding:20px 32px;font-size:22px;font-weight:800;letter-spacing:-0.02em">Leadyard</td></tr>
<tr><td style="padding:32px 32px 20px">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;letter-spacing:-0.015em">${h(subject)}</h1>
${p(text, 'font-size:16px;line-height:1.55;color:#3C3650')}
${o.code ? `<div style="margin:8px 0 24px;background:#F3F1F8;border-radius:12px;padding:18px;text-align:center;font-size:34px;font-weight:700;letter-spacing:0.28em">${h(o.code)}</div>` : ''}
${o.link ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="background:#1B1726;border-radius:12px"><a href="${h(o.link[1])}" style="display:inline-block;padding:14px 26px;color:#FFFFFF;font-size:16px;font-weight:600;text-decoration:none">${h(o.link[0])}</a></td></tr></table>` : ''}
${o.note ? p(o.note, 'font-size:14px;line-height:1.5;color:#5A6272') : ''}
</td></tr></table>
<p style="max-width:520px;margin:18px 0 0;font-size:12px;line-height:1.5;color:#6B6480">Sent by <a href="${h(env.url)}" style="color:#6B6480">Leadyard</a>${about ? ', ' + h(about) : ''}</p>
</td></tr></table></body></html>`,
  };
}

/** Wrong address or refused message: trying again would not help. */
const final = (e: unknown) => ((e as { responseCode?: number }).responseCode || 0) >= 550;
const why = (e: unknown) => (e as Error).message.split('\n')[0];
/** Sends one message. False means it did not leave and will not be tried again. */
export async function systemMail(to: string, subject: string, text: string, o: Extra = {}): Promise<boolean> {
  const mail: SendMailOptions = {
    from: sender(),
    to,
    subject,
    replyTo: o.replyTo,
    headers: { 'auto-submitted': 'auto-generated' },
    ...compose(subject, text, o),
  };
  if (transport)
    try {
      await away(() => transport.sendMail(mail));
      return true;
    } catch (e) {
      const later = !o.now && !final(e);
      console.error(`Email could not be sent${later ? ', trying again in a minute' : ''}: ${why(e)}`);
      if (later)
        insert('mails', { id: id('e'), mail: JSON.stringify(mail), tries: 1, next_at: clock.now() + 6e4, created: clock.now() });
      return later;
    }
  // Files do not last on Vercel. Its log does, and only the owner of the project can read it.
  if (VERCEL) console.log(`Email is not set up, so this one was not sent.\nTo: ${to}\nSubject: ${subject}\n\n${mail.text}`);
  const dir = path.join(DATA_DIR, 'outbox');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, Date.now() + '-' + Math.random().toString(36).slice(2, 6) + '.txt'),
    `To: ${to}\nSubject: ${subject}\n\n${mail.text}\n`,
  );
  return true;
}
const WAIT = [1, 5, 15, 60, 180, 360, 720];
/** Sends what failed earlier. Gives up after about a day. */
export async function resend() {
  if (!transport) return;
  for (const m of all('SELECT * FROM mails WHERE next_at<=? ORDER BY next_at LIMIT 50', clock.now()))
    try {
      await away(() => transport.sendMail(JSON.parse(m.mail)));
      run('DELETE FROM mails WHERE id=?', m.id);
    } catch (e) {
      if (final(e) || m.tries >= WAIT.length) {
        console.error('Email was given up: ' + why(e));
        run('DELETE FROM mails WHERE id=?', m.id);
      } else run('UPDATE mails SET tries=tries+1, next_at=? WHERE id=?', clock.now() + WAIT[m.tries] * 6e4, m.id);
    }
}
/** Signs in to the mail server without sending anything. Returns what is wrong in words people can act on. */
export async function mailProblem(): Promise<string> {
  if (!transport) return 'Not set up: fill in SMTP_HOST, SMTP_USER and SMTP_PASS in .env.';
  try {
    await away(() => transport.verify());
  } catch (e) {
    const code = (e as { code?: string }).code;
    return (
      (code === 'EAUTH'
        ? 'The mail server refused the user name or password. Gmail and Outlook need an app password, not your normal one.'
        : code === 'EDNS' || code === 'ENOTFOUND'
          ? 'There is no mail server at that address. Check SMTP_HOST.'
          : code === 'ETIMEDOUT' || code === 'ECONNREFUSED' || code === 'ESOCKET' || code === 'ECONNECTION'
            ? 'The mail server did not answer. Check SMTP_HOST and SMTP_PORT (587 or 465). Some networks block sending.'
            : 'The mail server does not work.') +
      ' It said: ' +
      why(e)
    );
  }
  return /\.example\b/.test(sender()) ? 'Set MAIL_FROM to an address your mail provider lets you send from.' : '';
}
