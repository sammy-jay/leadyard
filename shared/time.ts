// Time zone arithmetic for sending windows, schedules and daily limits.
import { PLACES } from './places.ts';
const ZONES: Record<string, string> = {
  'Lagos (UTC+1)': 'Africa/Lagos',
  'Accra (UTC)': 'Africa/Accra',
  'Nairobi (UTC+3)': 'Africa/Nairobi',
  'London (UTC)': 'Europe/London',
  'Johannesburg (UTC+2)': 'Africa/Johannesburg',
  'Cairo (UTC+2)': 'Africa/Cairo',
  'Dubai (UTC+4)': 'Asia/Dubai',
  'New York (UTC-5)': 'America/New_York',
};
export const TIMEZONES = Object.keys(ZONES);
const COUNTRIES: Record<string, string> = {
  Nigeria: 'Africa/Lagos',
  Ghana: 'Africa/Accra',
  Kenya: 'Africa/Nairobi',
  Uganda: 'Africa/Kampala',
  Rwanda: 'Africa/Kigali',
  Tanzania: 'Africa/Dar_es_Salaam',
  Ethiopia: 'Africa/Addis_Ababa',
  'South Africa': 'Africa/Johannesburg',
  Egypt: 'Africa/Cairo',
  Morocco: 'Africa/Casablanca',
  Senegal: 'Africa/Dakar',
  'Ivory Coast': 'Africa/Abidjan',
  'United Kingdom': 'Europe/London',
  'United Arab Emirates': 'Asia/Dubai',
  'United States': 'America/New_York',
  Canada: 'America/Toronto',
};
export const zoneOf = (label: string) => ZONES[label] || 'Africa/Lagos';
export const cityZone = (city: string, fallback: string) =>
  city === 'Houston' ? 'America/Chicago' : COUNTRIES[PLACES[city]?.[2]] || fallback;

const fmts = new Map<string, Intl.DateTimeFormat>();
export interface Local {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  wd: number;
}
export function local(ts: number, tz: string): Local {
  let f = fmts.get(tz);
  if (!f)
    fmts.set(
      tz,
      (f = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
      })),
    );
  const p = Object.fromEntries(f.formatToParts(ts).map((x) => [x.type, Number(x.value)]));
  return {
    y: p.year,
    mo: p.month,
    d: p.day,
    h: p.hour,
    mi: p.minute,
    wd: new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(),
  };
}
/** The moment a wall-clock time happens in a zone, `days` after the local date of ts. */
export function at(ts: number, tz: string, h: number, mi = 0, days = 0): number {
  const l = local(ts, tz),
    want = Date.UTC(l.y, l.mo - 1, l.d + days, h, mi);
  let g = want;
  for (let i = 0; i < 2; i++) {
    const x = local(g, tz);
    g += want - Date.UTC(x.y, x.mo - 1, x.d, x.h, x.mi);
  }
  return g;
}
export const dayStart = (ts: number, tz: string, days = 0) => at(ts, tz, 0, 0, days);

/** When a message may go out: ts itself if the window is open, otherwise the next opening. */
export function windowAt(ts: number, tz: string, from: string, to: string, weekdays: boolean): number {
  const [fh, fm] = from.split(':').map(Number),
    [th, tm] = to.split(':').map(Number);
  for (let i = 0; i < 8; i++) {
    const open = at(ts, tz, fh, fm, i),
      shut = at(ts, tz, th, tm, i),
      wd = local(open, tz).wd;
    if (weekdays && (wd === 0 || wd === 6)) continue;
    if (ts < open) return open;
    if (ts < shut) return ts;
  }
  return ts;
}
const HOUR = 3600e3,
  DAY = 24 * HOUR;
export const waitMs: Record<string, number> = {
  '1 hour': HOUR,
  '1 day': DAY,
  '2 days': 2 * DAY,
  '3 days': 3 * DAY,
  '5 days': 5 * DAY,
  '1 week': 7 * DAY,
};
/** The next 08:00 a schedule block should fire at, strictly after ts. */
export function nextSchedule(every: string, ts: number, tz: string): number {
  for (let i = 0; i < 40; i++) {
    const t = at(ts, tz, 8, 0, i),
      l = local(t, tz);
    if (
      t > ts &&
      (every.startsWith('Every day') ||
        (every.startsWith('Every Monday') && l.wd === 1) ||
        (every.startsWith('First day') && l.d === 1))
    )
      return t;
  }
  return ts + DAY;
}
