// Turns moments into the short labels used on every screen, in the workspace's own time zone.
import { local, zoneOf } from '../shared/time.ts';
import { AV } from '../shared/leads.ts';

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let zone = zoneOf('');
export const setZone = (label: string) => {
  zone = zoneOf(label);
};
const two = (n: number) => String(n).padStart(2, '0');
export const day = (at: number) => local(at, zone).d + ' ' + MONTH[local(at, zone).mo - 1];
/** "27 Dec", and with the year when it was another one. */
export const date = (at: number) => {
  const y = local(at, zone).y;
  return day(at) + (y === local(Date.now(), zone).y ? '' : ' ' + y);
};
export const monthName = (at: number) => MONTH[local(at, zone).mo - 1];
/** "20 minutes ago", "Today, 09:14", "Yesterday", "27 Dec". `clock` keeps the time on older ones. */
export function ago(at: number, o: { short?: boolean; clock?: boolean } = {}): string {
  const now = Date.now(),
    mins = Math.floor((now - at) / 60000),
    l = local(at, zone),
    n = local(now, zone),
    y = local(now - 864e5, zone),
    time = ', ' + two(l.h) + ':' + two(l.mi),
    same = (a: typeof l) => a.d === l.d && a.mo === l.mo && a.y === l.y;
  if (!o.clock && mins < 1) return 'Just now';
  if (!o.clock && mins < 60) return mins + (o.short ? ' min' : mins === 1 ? ' minute' : ' minutes') + ' ago';
  if (!o.clock && mins < 240 && same(n)) return Math.floor(mins / 60) + (mins < 120 ? ' hour' : ' hours') + ' ago';
  if (same(n)) return 'Today' + time;
  if (same(y)) return 'Yesterday' + (o.clock ? time : '');
  return l.d + ' ' + MONTH[l.mo - 1] + (o.clock ? time : '');
}
/** Initials, colour and shape of an avatar: round for people and accounts, square for businesses. */
export function av(name: string, ty?: string) {
  const n = name || '?',
    w = n.replace('@', '').split(/[ .]/).filter(Boolean),
    round = ty ? ['ppl', 'soc'].includes(ty) : n[0] === '@';
  return {
    ini: ((w[0]?.[0] || '?') + (w[1]?.[0] || '')).toUpperCase(),
    abg: AV[(n.charCodeAt(0) + n.length * 3) % 6],
    rad: round ? '50%' : '8px',
  };
}
/** The same inside a sentence: “yesterday”, but still “28 Dec”. */
export const agoIn = (at: number) => ago(at).replace(/^[A-Z]/, (x) => x.toLowerCase());
