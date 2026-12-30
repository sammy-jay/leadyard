// The public forms: messages from the Contact page, and requests to be removed.
import { Hono } from 'hono';
import { z } from 'zod';
import { clock, id, insert } from './db.ts';
import { env, site } from './env.ts';
import { Email, body, ip, issue, limit, peek, use } from './auth.ts';
import { mailReady, systemMail } from './mail.ts';
import { h, page } from './public.ts';
import { forget, holders } from './removed.ts';
import type { Row } from '../shared/leads.ts';

export const support = new Hono();
const desk = () => env.supportEmail || site.privacy || 'support@leadyard.example';
const Line = z.string().trim().max(200);

export const TOPICS = ['Help with my account', 'Plans and credits', 'A demo for my team', 'Something is broken'] as const;
support.post('/api/contact', async (c) => {
  limit('contact:' + ip(c), 6, 36e5);
  const b = await body(
    c,
    z.object({
      name: Line.min(1, 'Tell us your name.'),
      email: Email,
      topic: z.enum(TOPICS),
      text: z
        .string()
        .trim()
        .min(1, 'Write your message first.')
        .max(8000, 'That message is too long. Keep it under 8,000 letters.'),
    }),
  );
  insert('contacts', { id: id('q'), ...b, at: clock.now() });
  await systemMail(desk(), b.topic + ', from ' + b.name, `${b.text}\n\n${b.name}\n${b.email}`, { replyTo: b.email });
  return c.json({ ok: true });
});

const FREE = /^(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|icloud|me|aol|proton|protonmail|gmx|zoho|mail)\./;
const domain = (e: string) => e.split('@')[1]?.toLowerCase() || '';
/** True when the person who opened our email clearly owns the details: the same address, or the same company's domain. */
function proven(what: string, by: string) {
  const near = (e: string) => e.toLowerCase() === by || (domain(e) === domain(by) && !FREE.test(domain(by)));
  return what.includes('@') ? near(what) : holders(what).some((p) => p.email && near(p.email));
}
support.post('/api/remove', async (c) => {
  limit('remove:' + ip(c), 6, 36e5);
  const b = await body(
    c,
    z.object({
      what: Line.refine(
        (v) => (v.includes('@') ? z.email().safeParse(v).success : /^[+\d\s().-]+$/.test(v) && v.replace(/\D/g, '').length >= 7),
        'Type the full email address or phone number to remove.',
      ),
      name: Line.min(1, 'Tell us your name or business.'),
      email: Email,
      mine: z.literal(true, 'Tick the box to say these details are yours.'),
    }),
  );
  limit('remove:' + b.email, 4, 36e5);
  const sent = await systemMail(
    b.email,
    'Confirm: take these details off Leadyard',
    `Someone asked us to delete ${b.what} from Leadyard. If it was you, confirm it on the next page.`,
    {
      link: ['Confirm', `${env.url}/remove/${issue('remove', { what: b.what, name: b.name, email: b.email }, 48)}`],
      note: 'This works for 2 days. If it was not you, do nothing.',
    },
  );
  return c.json({ ok: true, saved: !mailReady, failed: !sent });
});

const ask = (what: string, button: string) =>
  page(
    'Delete ' + what + '?',
    `<p>We delete the name, contact details, score and AI notes, and block ${h(what)} from coming back.</p><form method="post"><button>${button}</button></form>`,
  );
const old = page('This link has expired', `<p>Ask again at <a href="${env.url}/remove-me">${h(env.url)}/remove-me</a>.</p>`);
const done = (to: string, what: string) =>
  systemMail(
    to,
    'Your details are off Leadyard',
    `We deleted ${what} from Leadyard and blocked it from coming back. You do not have to do anything else.`,
  );
/** Deletes what someone asked us to delete and tells them. Returns how many records there were. */
export async function approveRemoval(d: Row) {
  const n = forget(d.what);
  await done(d.email, d.what);
  return n;
}
// Opening a link only shows a button. Mail scanners open links on their own, and must not delete anything.
support.get('/remove/:t', (c) => {
  const d = peek('remove', c.req.param('t'));
  return d ? c.html(ask(d.what, 'Yes, delete it')) : c.html(old, 404);
});
support.post('/remove/:t', async (c) => {
  const d = use('remove', c.req.param('t'));
  if (!d) return c.html(old, 404);
  if (proven(d.what, d.email)) {
    forget(d.what);
    await done(d.email, d.what);
    return c.html(page('Done', '<p>Your details are deleted. We will not let them come back.</p>'));
  }
  // Anyone could type someone else's number, so a person at Leadyard looks at the ones we cannot match.
  await systemMail(
    desk(),
    'Removal request to check: ' + d.what,
    `${d.name} (${d.email}) asked us to delete ${d.what} and confirmed their own email address. That address does not match the details, so check who they are first.`,
    {
      replyTo: d.email,
      link: ['Look at the request', `${env.url}/remove/ok/${issue('removeok', d, 24 * 30)}`],
      note: 'This works for 30 days.',
    },
  );
  return c.html(
    page(
      'Thank you',
      `<p>Your request is confirmed. A person checks it, because your email address does not match the details, and then we delete the record${site.deadline ? ' within ' + h(site.deadline) : ''}.</p>`,
    ),
  );
});
support.get('/remove/ok/:t', (c) => {
  const d = peek('removeok', c.req.param('t'));
  return d ? c.html(ask(d.what, 'Delete it for ' + h(d.name))) : c.html(old, 404);
});
support.post('/remove/ok/:t', async (c) => {
  const d = use('removeok', c.req.param('t'));
  if (!d) return c.html(old, 404);
  const n = await approveRemoval(d);
  return c.html(page('Done', `<p>${n === 1 ? '1 record' : n + ' records'} deleted. We told ${h(d.name)} by email.</p>`));
});
