// Everything that happens when a customer writes to us, on any channel.
import { clock, get, id, insert, run, all } from './db.ts';
import { readReply } from './ai.ts';
import { APP_OF, findConv, ownerName, send } from './channels.ts';
import { onReply, trigger } from './engine.ts';
import { bookEvent, pickSlot, slotName } from './google.ts';
import { block, emit, hooks, lead, log, prospect, saveLeads, setStatus, settings, track, tzOf } from './workspace.ts';
import { working } from './usage.ts';
import type { Row } from '../shared/leads.ts';

export interface Inbound {
  ch: string;
  addr: string;
  name?: string;
  text: string;
  ext?: string;
  subject?: string;
  prospect?: string;
}
const digits = (s: string) => s.replace(/\D/g, '');
/** The saved lead that owns an address, or null. */
export function whose(ws: string, ch: string, addr: string): string | null {
  if (ch === 'Email')
    return (
      get('SELECT p.id FROM prospects p JOIN leads l ON l.prospect=p.id AND l.ws=? WHERE lower(p.email)=lower(?)', ws, addr)
        ?.id || null
    );
  if (ch === 'WhatsApp' || ch === 'Phone') {
    const d = digits(addr);
    return d.length < 7
      ? null
      : all('SELECT p.id,p.phone FROM prospects p JOIN leads l ON l.prospect=p.id AND l.ws=? WHERE p.phone IS NOT NULL', ws).find(
          (p) => digits(p.phone) === d,
        )?.id || null;
  }
  return (
    all("SELECT p.id,p.name,p.data FROM prospects p JOIN leads l ON l.prospect=p.id AND l.ws=? WHERE p.ty='soc'", ws).find(
      (p) => p.name.toLowerCase() === addr.toLowerCase() && JSON.parse(p.data).plat === ch,
    )?.id || null
  );
}
/** Adds someone who contacted us first and is not in the catalog. */
export function newContact(
  ws: string,
  c: { name: string; ch: string; email?: string; phone?: string; source: string; site: string; data?: Row },
): string {
  const social = c.ch === 'TikTok' || c.ch === 'Instagram',
    pid = id('p');
  insert('prospects', {
    id: pid,
    ws,
    ty: social ? 'soc' : 'web',
    name: c.name,
    email: c.email || null,
    phone: c.phone || null,
    data: JSON.stringify(
      social
        ? { plat: c.ch, ind: 'Not known', city: '', fol: '0', eng: '', range: '' }
        : { site: c.site, page: '', role: 'General', ind: '', city: '', ...c.data },
    ),
    source: c.source,
    ext: pid,
    created: clock.now(),
  });
  emit(ws, ['catalog']);
  return pid;
}
export const receive = (ws: string, m: Inbound) => working(ws, () => take(ws, m));
async function take(ws: string, m: Inbound): Promise<string | null> {
  const text = m.text.trim();
  if (!text || (m.ext && get('SELECT 1 FROM msgs WHERE ext=?', m.ext))) return null;
  let c = findConv(ws, m.ch, m.prospect || null, m.addr),
    pid: string | null = m.prospect || c?.prospect || whose(ws, m.ch, m.addr);
  if (!c && pid) c = findConv(ws, m.ch, pid);
  if (!pid) {
    const name = m.name || m.addr;
    pid = newContact(ws, {
      name,
      ch: m.ch,
      source: 'inbound',
      site: m.ch,
      ...(m.ch === 'WhatsApp' || m.ch === 'Phone' ? { phone: m.addr } : m.ch === 'Email' ? { email: m.addr } : {}),
    });
  }
  if (!lead(ws, pid)) saveLeads(ws, [pid], 'Wrote to us');
  const now = clock.now(),
    who = prospect(ws, pid)?.name || m.name || m.addr;
  if (!c) {
    c = { id: id('c') };
    insert('convs', {
      id: c.id,
      ws,
      prospect: pid,
      who,
      ch: m.ch,
      addr: m.addr,
      want: 'Question',
      sum: '',
      draft: '',
      updated: now,
    });
  }
  insert('msgs', {
    id: id('g'),
    conv: c.id,
    side: 0,
    text: text.slice(0, 20000),
    subject: m.subject || null,
    ext: m.ext || null,
    status: 'in',
    at: now,
  });
  run(
    "UPDATE convs SET prospect=?, addr=CASE WHEN addr='' THEN ? ELSE addr END, inbound=1, unread=1, sent=0, last_in=?, updated=? WHERE id=?",
    pid,
    m.addr,
    now,
    now,
    c.id,
  );
  const s = settings(ws),
    thread = all('SELECT side,text FROM msgs WHERE conv=? ORDER BY at,rowid', c.id).map(
      (x) => [x.side, x.text] as [number, string],
    ),
    r = await readReply(s, ownerName(ws), who, thread),
    stop = r.want === 'Stop';
  run(
    'UPDATE convs SET want=?, sum=?, draft=?, unread=CASE WHEN ? THEN 0 ELSE unread END WHERE id=?',
    r.want,
    r.sum,
    r.draft,
    stop ? 1 : 0,
    c.id,
  );
  track(ws, 'reply', m.ch, pid, lead(ws, pid)?.auto || null, 0, !!prospect(ws, pid)?.sig);
  emit(ws, ['convs']);
  hooks.event(ws, 'Lead replied', { id: pid, name: who, channel: m.ch, wants: r.want });
  if (stop) {
    setStatus(ws, pid, 'Not interested');
    const p = prospect(ws, pid)!;
    block(ws, [...new Set([m.ch === 'Email' ? m.addr : '', p.email, p.phone])].filter(Boolean));
    await onReply(ws, pid, true);
    return c.id;
  }
  setStatus(ws, pid, 'Replied', true);
  hooks.alert(ws, 0, who + ' replied on ' + m.ch, (r.sum || text).slice(0, 300));
  const offer = c.offer && JSON.parse(c.offer),
    slot = offer && pickSlot(text, offer.slots, tzOf(ws));
  if (slot) {
    run('UPDATE convs SET offer=NULL WHERE id=?', c.id);
    try {
      await bookEvent(ws, slot, offer.len, who, prospect(ws, pid)!.email);
      setStatus(ws, pid, 'Meeting', true);
      log(ws, pid, 'Agreed on ' + slotName(slot, tzOf(ws)), '#7FDDB0');
      if (APP_OF[m.ch] !== 'ph')
        await send(ws, {
          ch: m.ch,
          conv: c.id,
          prospect: pid,
          text: 'Booked for ' + slotName(slot, tzOf(ws)) + '. Speak then.',
          side: 1,
        });
    } catch (e) {
      hooks.alert(
        ws,
        3,
        'A meeting could not be booked',
        who + ' chose ' + slotName(slot, tzOf(ws)) + '. ' + (e instanceof Error ? e.message : ''),
      );
    }
  }
  await onReply(ws, pid, false);
  const low = text.toLowerCase(),
    says = (v: string) =>
      !v?.trim() ||
      v
        .toLowerCase()
        .split(',')
        .some((w) => w.trim() && low.includes(w.trim()));
  trigger(ws, 'tReply', [pid], (n) => !n.v.on || n.v.on === 'Any channel' || n.v.on === m.ch, { replied: true });
  if (m.ch === 'TikTok') trigger(ws, 'tTik', [pid], (n) => says(n.v.has), { replied: true });
  if (m.ch === 'Instagram') trigger(ws, 'tIg', [pid], (n) => says(n.v.has), { replied: true });
  return c.id;
}
