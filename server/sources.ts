// Where leads come from. Overture Maps, OpenStreetMap and website reading need no account; the others switch on when their key is set.
import { all, clock, get, id, insert, run } from './db.ts';
import { env } from './env.ts';
import { hunterCompanies, hunterEmail, hunterPeople } from './hunter.ts';
import { places as overture } from './overture.ts';
import { api, safeFetch } from './http.ts';
import { later, together } from './turns.ts';
import { CITY, SECT, TYPES, fits } from '../shared/leads.ts';
import { KINDS, PLACES } from '../shared/places.ts';
import type { Filters, Row } from '../shared/leads.ts';
import { isRemoved } from './removed.ts';
import { emit, prospect, settings } from './workspace.ts';

export interface Found {
  ty: string;
  ext: string;
  name: string;
  email?: string;
  phone?: string;
  url?: string;
  sig?: string;
  source: string;
  data: Row;
}
/** Stores what a source returned, updating records we already have. Returns the ids that are new. */
export const upsert = (ws: string, rows: Found[]) => keep(ws, rows).fresh;
/** The same, and also returns the id of every row in the order it came in. */
function keep(ws: string, rows: Found[]): { ids: string[]; fresh: string[] } {
  const fresh: string[] = [],
    ids: string[] = [],
    now = clock.now();
  for (const r of rows) {
    const old = get('SELECT * FROM prospects WHERE ws=? AND ext=?', ws, r.ext),
      gone = [r.email, r.phone].some(isRemoved);
    if (!old) {
      if (gone || isRemoved(r.ext)) continue;
      const pid = id('x');
      insert('prospects', {
        id: pid,
        ws,
        ty: r.ty,
        name: r.name,
        email: r.email || null,
        phone: r.phone || null,
        url: r.url || null,
        data: JSON.stringify(r.data),
        sig: r.sig || null,
        sig_at: r.sig ? now : null,
        source: r.source,
        ext: r.ext,
        created: now,
      });
      fresh.push(pid);
      ids.push(pid);
      continue;
    }
    ids.push(old.id);
    const was = JSON.parse(old.data),
      dropped = was._rate && r.data._rate && r.data._rate <= was._rate - 0.1;
    run(
      'UPDATE prospects SET name=?, email=COALESCE(?,email), phone=COALESCE(?,phone), url=COALESCE(?,url), data=?, sig=COALESCE(?,sig), sig_at=CASE WHEN ? IS NULL THEN sig_at ELSE ? END WHERE id=?',
      r.name,
      isRemoved(r.email) ? null : r.email || null,
      isRemoved(r.phone) ? null : r.phone || null,
      r.url || null,
      JSON.stringify({ ...was, ...r.data, ...(r.data.site === 'Not checked' ? { site: was.site } : {}) }),
      dropped ? 'Bad review' : r.sig || null,
      dropped || r.sig ? 1 : null,
      now,
      old.id,
    );
  }
  return { ids: [...new Set(ids)], fresh };
}
const bizData = (x: {
  ind: string;
  city: string;
  site: string;
  rate?: number;
  revs?: number;
  booking?: string;
  social?: string[];
  addr?: string;
}): Row => ({
  ind: x.ind,
  city: x.city,
  site: x.site,
  rate: x.rate ? x.rate.toFixed(1) + ' (' + (x.revs || 0) + ')' : 'No rating',
  _rate: x.rate || 0,
  stars: !x.rate ? '' : x.rate >= 4.5 ? '4.5 and up' : x.rate >= 4 ? '4.0 to 4.4' : 'Below 4.0',
  revs: !x.rate ? '' : x.revs! > 200 ? 'Over 200' : x.revs! >= 50 ? '50 to 200' : 'Under 50',
  booking: x.booking || 'Not known',
  social: x.social || [],
  ...(x.addr ? { addr: x.addr } : {}),
});
/** A chain is on the map once for each branch. This keeps the listing that says most about how to reach it. */
export function best(rows: Found[], most: number): Found[] {
  const worth = (r: Found) => (r.email ? 4 : 0) + (r.phone ? 3 : 0) + (r.url ? 2 : 0) + (r.data.addr ? 1 : 0),
    seen = new Set<string>();
  return rows
    .map((r, i) => ({ r, i, n: worth(r) }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .filter(({ r }) => {
      const k = r.name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      return !seen.has(k) && seen.add(k);
    })
    .slice(0, most)
    .map((x) => x.r);
}

async function osm(ind: string, city: string): Promise<Found[]> {
  if (!KINDS[ind]?.length) return [];
  const [la, lo] = PLACES[city],
    q = `[out:json][timeout:25];(${KINDS[ind].map((t) => `nwr[${t}]["name"](around:15000,${la},${lo});`).join('')});out center tags 400;`;
  const urls = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  let j: any;
  for (const u of urls)
    try {
      j = await api(u, { form: { data: q }, ms: 30000 });
      break;
    } catch (e) {
      if (u === urls[1]) throw e;
    }
  const rows = j.elements.map((e: any): Found => {
    const t = e.tags,
      url = t.website || t['contact:website'] || t.url,
      soc = ['Instagram', 'TikTok', 'Facebook'].filter((s) => t['contact:' + s.toLowerCase()] || t[s.toLowerCase()]);
    return {
      ty: 'biz',
      ext: 'osm:' + e.type[0] + e.id,
      name: t.name,
      email: t.email || t['contact:email'],
      phone: t.phone || t['contact:phone'] || t['contact:mobile'],
      url,
      source: 'OpenStreetMap',
      data: bizData({
        ind,
        city,
        site: url ? 'Not checked' : 'No website',
        booking: t.reservation ? (/yes|required|recommended/.test(t.reservation) ? 'Online booking' : 'No online booking') : '',
        social: soc,
        addr: [[t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '), t['addr:suburb'] || t['addr:district']]
          .filter(Boolean)
          .join(', '),
      }),
    };
  });
  return best(rows, 80);
}
/** Google does not allow its listings to be kept or sold on, so this is only used when the free maps are switched off. */
async function google(ind: string, city: string): Promise<Found[]> {
  const j = await api('https://places.googleapis.com/v1/places:searchText', {
    headers: {
      'X-Goog-Api-Key': env.placesKey,
      'X-Goog-FieldMask':
        'places.id,places.displayName,places.internationalPhoneNumber,places.websiteUri,places.rating,places.userRatingCount,places.reservable,places.shortFormattedAddress',
    },
    body: { textQuery: `${ind} in ${city}, ${PLACES[city][2]}`, pageSize: 20 },
  });
  return (j.places || []).map((p: any): Found => ({
    ty: 'biz',
    ext: 'gpl:' + p.id,
    name: p.displayName.text,
    phone: p.internationalPhoneNumber,
    url: p.websiteUri,
    source: 'Google',
    data: bizData({
      ind,
      city,
      site: p.websiteUri ? 'Not checked' : 'No website',
      rate: p.rating,
      revs: p.userRatingCount,
      booking: p.reservable === true ? 'Online booking' : p.reservable === false ? 'No online booking' : '',
      addr: p.shortFormattedAddress,
    }),
  }));
}
const qs = (o: Record<string, string | string[] | number>) => {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => (Array.isArray(v) ? v.forEach((x) => p.append(k + '[]', x)) : p.append(k, String(v))));
  return p.toString();
};
const SIZE_Q: Record<string, string[]> = {
  '1 to 10': ['1,10'],
  '11 to 50': ['11,50'],
  '51 to 200': ['51,200'],
  '201 to 500': ['201,500'],
  '501 and up': ['501,1000000'],
};
const apollo = (path: string, o: Row) =>
  api('https://api.apollo.io/api/v1/' + path + '?' + qs(o as any), { method: 'POST', headers: { 'x-api-key': env.apolloKey } });
const placeNames = (f: Filters) => (f.city?.in.length ? f.city.in : CITY).map((c) => c + (PLACES[c] ? ', ' + PLACES[c][2] : ''));
async function people(f: Filters): Promise<Found[]> {
  const sen: Record<string, string[]> = {
      Founder: ['founder', 'owner', 'c_suite'],
      Director: ['director', 'vp'],
      Head: ['head'],
      Manager: ['manager'],
    },
    lv = f.level?.in.length ? f.level.in : Object.keys(sen),
    dp = f.dept?.in || [],
    ind = f.ind?.in || [],
    one = f.city?.in.length === 1 ? f.city.in[0] : '';
  const j = await apollo('mixed_people/api_search', {
    person_seniorities: lv.flatMap((l) => sen[l] || []),
    ...(dp.length ? { person_titles: dp.filter((d) => d !== 'Founders') } : {}),
    person_locations: placeNames(f),
    ...(f.size?.in.length ? { organization_num_employees_ranges: f.size.in.flatMap((s) => SIZE_Q[s] || []) } : {}),
    ...(ind.length ? { q_keywords: ind.join(' ') } : {}),
    per_page: 25,
  });
  return (j.people || []).map((p: any): Found => {
    const t = p.title || '',
      level = /founder|owner|ceo|chief/i.test(t)
        ? 'Founder'
        : /director|vp|vice/i.test(t)
          ? 'Director'
          : /head/i.test(t)
            ? 'Head'
            : 'Manager';
    return {
      ty: 'ppl',
      ext: 'apo:' + p.id,
      name: [p.first_name, p.last_name_obfuscated].filter(Boolean).join(' '),
      source: 'Apollo',
      data: {
        level,
        dept:
          level === 'Founder'
            ? 'Founders'
            : ['Marketing', 'Sales', 'Operations', 'Finance', 'Technology'].find((d) => new RegExp(d.slice(0, 6), 'i').test(t)) ||
              '',
        title: t,
        comp: p.organization?.name || '',
        ind: ind[0] || '',
        size: f.size?.in[0] || '',
        city: one,
        tech: [],
        check: p.has_email ? 'Verified' : 'Not found',
        time: '',
        apollo: p.id,
        hasEmail: !!p.has_email,
        hasPhone: p.has_direct_phone === 'Yes' || p.has_direct_phone === true,
      },
    };
  });
}
async function companies(f: Filters): Promise<Found[]> {
  const ind = f.ind?.in || [],
    one = f.city?.in.length === 1 ? f.city.in[0] : '';
  const j = await apollo('mixed_companies/search', {
    organization_locations: placeNames(f),
    ...(ind.length ? { q_organization_keyword_tags: ind } : { q_organization_keyword_tags: SECT }),
    ...(f.size?.in.length ? { organization_num_employees_ranges: f.size.in.flatMap((s) => SIZE_Q[s] || []) } : {}),
    per_page: 25,
  });
  return (j.organizations || []).map((o: any): Found => ({
    ty: 'cmp',
    ext: 'apo:' + o.id,
    name: o.name,
    phone: o.sanitized_phone || o.phone,
    url: o.website_url,
    source: 'Apollo',
    data: {
      ind: ind[0] || '',
      size: f.size?.in[0] || '',
      city: one,
      grow: 'Not known',
      _grow: 0,
      growth: '',
      fund: 'Not known',
      tech: [],
      tk: '',
      founded: String(o.founded_year || ''),
      site: o.primary_domain || '',
    },
  }));
}
const apify = (actor: string, input: Row) =>
  api<any[]>(`https://api.apify.com/v2/acts/${actor.replace('/', '~')}/run-sync-get-dataset-items?timeout=100`, {
    headers: { authorization: 'Bearer ' + env.apifyToken },
    body: input,
    ms: 110000,
  });
const social = (
  plat: string,
  h: string,
  x: { fol: number; eng: number; ind: string; city: string; last?: number; biz: boolean; bio?: string; url?: string },
): Found => {
  const d = x.last ? (clock.now() - x.last) / 864e5 : 99;
  return {
    ty: 'soc',
    ext: plat + ':' + h,
    name: '@' + h,
    email: x.bio?.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0],
    url: x.url,
    source: plat,
    data: {
      plat,
      ind: x.ind,
      fol: x.fol.toLocaleString('en'),
      _fol: x.fol,
      range: x.fol < 10000 ? 'Under 10,000' : x.fol < 50000 ? '10,000 to 50,000' : 'Over 50,000',
      eng: x.eng.toFixed(1) + '%',
      _eng: x.eng,
      engr: x.eng >= 4 ? 'High, over 4%' : x.eng >= 2 ? 'Average' : 'Low, under 2%',
      post: d < 1 ? 'Today' : d < 7 ? 'This week' : d < 31 ? 'This month' : 'Not lately',
      kind: x.biz ? 'Business account' : 'Creator account',
      city: x.city,
    },
  };
};
async function socials(f: Filters): Promise<Found[]> {
  const ind = f.ind?.in[0] || 'Beauty',
    city = f.city?.in[0] || '',
    q = (ind + ' ' + city).trim(),
    plats = f.plat?.in.length ? f.plat.in : ['TikTok', 'Instagram'],
    out: Found[] = [];
  if (plats.includes('TikTok')) {
    const by = new Map<string, any[]>();
    (
      await apify('clockworks/tiktok-scraper', {
        searchQueries: [q],
        searchSection: '/user',
        maxProfilesPerQuery: 20,
        resultsPerPage: 3,
      })
    ).forEach((v) => {
      const n = v.authorMeta?.name;
      if (n) by.set(n, [...(by.get(n) || []), v]);
    });
    by.forEach((vs, n) => {
      const a = vs[0].authorMeta,
        plays = vs.reduce((t, v) => t + (v.playCount || 0), 0),
        acts = vs.reduce((t, v) => t + (v.diggCount || 0) + (v.commentCount || 0), 0);
      out.push(
        social('TikTok', n, {
          fol: a.fans || 0,
          eng: plays ? Math.min(99, (100 * acts) / plays) : 0,
          ind,
          city,
          last: Math.max(...vs.map((v) => (v.createTime || 0) * 1000)),
          biz: !!a.commerceUserInfo?.commerceUser || !!a.ttSeller,
          bio: a.signature,
          url: a.bioLink || undefined,
        }),
      );
    });
  }
  if (plats.includes('Instagram'))
    (
      await apify('apify/instagram-scraper', {
        search: q,
        searchType: 'profile',
        searchLimit: 20,
        resultsType: 'details',
        resultsLimit: 1,
      })
    )
      .filter((p) => p.username)
      .forEach((p) => {
        const ps = p.latestPosts || [],
          acts = ps.reduce((t: number, x: any) => t + (x.likesCount || 0) + (x.commentsCount || 0), 0);
        out.push(
          social('Instagram', p.username, {
            fol: p.followersCount || 0,
            eng: ps.length && p.followersCount ? Math.min(99, (100 * acts) / ps.length / p.followersCount) : 0,
            ind,
            city,
            last: ps[0]?.timestamp ? Date.parse(ps[0].timestamp) : undefined,
            biz: !!p.isBusinessAccount,
            bio: p.biography,
            url: p.externalUrl,
          }),
        );
      });
  return out;
}

const SOCIAL: [string, RegExp][] = [
  ['Instagram', /instagram\.com/i],
  ['TikTok', /tiktok\.com/i],
  ['Facebook', /facebook\.com/i],
];
async function businesses(kinds: string[], cities: string[], o: { word?: string; web?: boolean; skip: number; most: number }) {
  const { rows, total } = await overture({ kinds, cities, ...o });
  return {
    total,
    rows: rows.map((r): Found => ({
      ty: 'biz',
      ext: 'ovt:' + r.id,
      name: r.name,
      email: r.email || undefined,
      phone: r.phone || undefined,
      url: r.web || undefined,
      source: 'Overture',
      data: bizData({
        ind: r.kind,
        city: r.city,
        site: r.web ? 'Not checked' : 'No website',
        social: SOCIAL.filter(([, x]) => r.socials.some((u) => x.test(u))).map(([n]) => n),
        addr: r.addr || '',
      }),
    })),
  };
}
/** People and companies come from Hunter, or from Apollo when only that is set. */
export const directory = () => (env.hunterKey ? 'Hunter' : env.apolloKey ? 'Apollo' : '');
const live = (type: string) =>
  ({ biz: env.overture || env.osm || !!env.placesKey, ppl: !!directory(), cmp: !!directory(), soc: !!env.apifyToken })[type] ||
  false;
/** Which kinds of lead can be searched for. The tests search made-up leads where nothing real is switched on. */
export const sources = () => Object.fromEntries(['biz', 'ppl', 'cmp', 'soc'].map((t) => [t, live(t) || env.sampleLeads]));
/** People from Hunter cost us money as soon as they are found, so finding them costs credits, with the email address included. */
export const paidSearch = (type: string) => type === 'ppl' && directory() === 'Hunter';
/** Leads shown at once. */
export const PAGE = 100;
export interface Looked {
  /** Everything that matches, best first. */
  ids: string[];
  /** The ones this workspace did not have yet. */
  fresh: string[];
  /** How many there are at the source. */
  total: number;
  from: string;
  /** What was looked for, in words. */
  name: string;
}
export interface Ask {
  /** Looked for as a word, when no filter covers it. */
  word?: string;
  /** Only people who work at this company. */
  site?: string;
  /** How many are on the screen already. */
  skip?: number;
  /** The most that this customer can pay for. */
  most?: number;
}
const list = (L: string[]) => (L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0] || '');
/** Looks outside for leads that match a search. */
export async function findLive(ws: string, type: string, f: Filters, o: Ask = {}): Promise<Looked> {
  if (env.sampleLeads && !live(type)) {
    const ids = all('SELECT id FROM prospects WHERE ws IS NULL AND ty=? ORDER BY rowid', type)
      .map((x) => x.id as string)
      .filter((x) => fits(prospect(ws, x)!, f));
    return { ids, fresh: [], total: ids.length, from: 'made-up leads', name: TYPES[type].name };
  }
  let rows: Found[] = [],
    total = -1,
    from = '',
    name = '';
  const { icp } = settings(ws),
    skip = o.skip || 0,
    // What the search leaves open comes from the ideal customer.
    pick = (asked: string[] | undefined, mine: string[], known: Row, last: string[]) => {
      const L = (asked?.length ? asked : mine).filter((x) => known[x]);
      return (L.length || asked?.length ? L : last).slice(0, 3);
    };
  if (type === 'biz' && live('biz')) {
    const word = f.ind?.in.length ? '' : o.word || '',
      kinds = word ? [] : pick(f.ind?.in, icp.ind, KINDS, ['Restaurants']),
      cities = pick(f.city?.in, icp.city, PLACES, ['Lagos']),
      site = f.site?.in || [],
      web = !site.length || (site.includes('No website') && site.length > 1) ? undefined : !site.includes('No website');
    name = (word ? word.charAt(0).toUpperCase() + word.slice(1) : list(kinds)) + ' in ' + list(cities);
    if (web === false) name += ' with no website';
    if (env.overture)
      try {
        ({ rows, total } = await businesses(kinds, cities, { word, web, skip, most: PAGE }));
        from = 'Overture Maps';
      } catch (e) {
        console.error('Overture Maps:', (e as Error).message);
        if (!env.osm || word) throw new Error('The business listings did not answer. Try again in a minute.');
      }
    if (!from && !word) {
      for (const i of kinds) for (const c of cities) rows.push(...(await (env.osm ? osm : google)(i, c)));
      from = env.osm ? 'OpenStreetMap' : 'Google';
    }
  } else if ((type === 'ppl' || type === 'cmp') && directory()) {
    const cities = (f.city?.in.length ? f.city.in : o.site ? [] : icp.city).filter((x) => PLACES[x]).slice(0, 5),
      what = list(f.ind?.in || []) || o.word || '';
    from = directory();
    if (type === 'ppl') {
      rows = env.hunterKey
        ? await hunterPeople(f, cities, Math.min(o.most ?? 20, 20), {
            ...o,
            known: (d) => !!get('SELECT 1 FROM prospects WHERE ws=? AND ext LIKE ?', ws, 'hun:%@' + d),
          })
        : await people(f);
      name = (list(f.level?.in || []) || 'People') + (o.site ? ' at ' + o.site : what ? ' in ' + what : '');
    } else {
      rows = env.hunterKey ? await hunterCompanies(f, cities, o.word) : await companies(f);
      name = what ? 'Companies in ' + what : 'Companies';
    }
    if (cities.length) name += (what || type === 'cmp' ? ', ' : ' in ') + list(cities);
  } else if (type === 'soc' && env.apifyToken) {
    rows = await socials(f);
    from = 'public profiles';
    name = list([f.ind?.in[0] || 'Beauty', ...(f.plat?.in || [])]) + (f.city?.in[0] ? ' in ' + f.city.in[0] : '');
  }
  const { ids, fresh } = keep(ws, rows);
  if (fresh.length) later('Checking websites', () => checkSites(ws, fresh));
  return { ids, fresh, total: Math.max(total, skip + ids.length), from, name };
}
/** Asks the paid source for a person's address or number once the customer has paid to see it. Returns null when there is none. */
export async function lookup(r: Row, kind: 'email' | 'phone'): Promise<string | null> {
  if (r[kind]) return r[kind];
  if (kind === 'email' && r.apollo && env.apolloKey) {
    const j = await apollo('people/match', { id: r.apollo }),
      p = j.person;
    if (p?.email && !/not_unlocked/.test(p.email) && !isRemoved(p.email)) {
      run(
        'UPDATE prospects SET email=?, name=? WHERE id=?',
        p.email,
        [p.first_name, p.last_name].filter(Boolean).join(' ') || r.name,
        r.id,
      );
      return p.email;
    }
  }
  if (kind === 'email' && r.hunter && env.hunterKey) {
    const e = await hunterEmail(r.hunter);
    if (e && !isRemoved(e)) {
      run('UPDATE prospects SET email=? WHERE id=?', e, r.id);
      return e;
    }
  }
  return null;
}

const JUNK = /\.(png|jpe?g|gif|svg|webp|css|js)$|sentry|wixpress|example\.(com|org)|domain\.com|yourname|email\.com$/i;
export function contactsIn(html: string): { emails: string[]; phones: string[] } {
  const t = html.replace(/&#64;|&commat;|\s?\[at\]\s?/gi, '@').replace(/%40/g, '@');
  return {
    emails: [
      ...new Set(
        (t.match(/[a-z0-9][\w.+-]*@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/gi) || [])
          .map((e) => e.toLowerCase())
          .filter((e) => !JUNK.test(e)),
      ),
    ].slice(0, 6),
    phones: [...new Set([...t.matchAll(/href=["']tel:([^"']+)/gi)].map((m) => decodeURIComponent(m[1]).trim()))]
      .filter((p) => p.replace(/\D/g, '').length >= 7)
      .slice(0, 4),
  };
}
export const pageText = (html: string) =>
  html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
export interface Site {
  ok: boolean;
  ms: number;
  text: string;
  html: string;
  url: string;
  hiring: boolean;
  booking: boolean;
}
export async function readSite(url: string): Promise<Site> {
  const t = Date.now();
  try {
    const r = await safeFetch(/^https?:/.test(url) ? url : 'https://' + url, { ms: 15000 });
    const text = pageText(r.text);
    return {
      ok: r.status < 400,
      ms: Date.now() - t,
      text,
      html: r.text,
      url: r.url,
      hiring: /we('| a)re hiring|join our team|open positions|current vacancies/i.test(text),
      booking: /book (now|online|a table|an appointment)|reserve|order online/i.test(text),
    };
  } catch {
    return { ok: false, ms: Date.now() - t, text: '', html: '', url, hiring: false, booking: false };
  }
}
export function siteFacts(s: Site): string[] {
  if (!s.ok) return ['Their website did not open when we checked.'];
  return [
    s.ms > 4000 && `Their site took ${Math.round(s.ms / 1000)} seconds to load.`,
    !/name=["']viewport/i.test(s.html) && 'It is not made for phones.',
    !s.booking && 'There is no clear way to book or order online.',
    s.hiring && 'They are hiring.',
    !contactsIn(s.html).emails.length && 'No email address on the front page.',
  ]
    .filter(Boolean)
    .slice(0, 3) as string[];
}
/** Opens the websites of new leads in the background: speed, booking, hiring and any public email address. */
export async function checkSites(ws: string, ids: string[]) {
  const q = ids
    .map((i) => get('SELECT * FROM prospects WHERE id=? AND url IS NOT NULL', i))
    .filter(Boolean)
    .slice(0, 60) as Row[];
  if (!q.length) return;
  await together(
    Array.from({ length: 8 }, () => async () => {
      for (let p = q.shift(); p; p = q.shift()) {
        const s = await readSite(p.url),
          d = JSON.parse(p.data),
          c = contactsIn(s.html);
        if (p.ty === 'biz') {
          d.site = s.ok ? (s.ms > 4000 ? 'Slow' : 'Good') : 'Not checked';
          if (s.booking) d.booking = 'Online booking';
        }
        run(
          "UPDATE prospects SET data=?, checked=?, email=COALESCE(email,?), phone=COALESCE(phone,?), sig_at=CASE WHEN ? AND sig IS NOT 'Hiring' THEN ? ELSE sig_at END, sig=CASE WHEN ? THEN 'Hiring' ELSE sig END WHERE id=?",
          JSON.stringify(d),
          clock.now(),
          c.emails[0] || null,
          c.phones[0] || null,
          s.hiring ? 1 : 0,
          clock.now(),
          s.hiring ? 1 : 0,
          p.id,
        );
      }
    }),
  );
  emit(ws, ['catalog']);
}
/** Pulls public contacts from websites the customer pasted. */
export async function scan(ws: string, text: string): Promise<{ ids: string[]; name: string }> {
  const hosts = [
    ...new Set(
      text
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((u) =>
          u
            .replace(/^https?:\/\//, '')
            .replace(/^www\./, '')
            .split('/')[0]
            .toLowerCase(),
        )
        .filter((h) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)),
    ),
  ].slice(0, 12);
  const ids: string[] = [];
  await together(
    hosts.map((h) => async () => {
      const rows: Found[] = [],
        add = (email: string, phone: string, page: string) => {
          const u = email.split('@')[0],
            role = /sales|business|partner|market/.test(u)
              ? 'Sales'
              : /support|help|care|service/.test(u)
                ? 'Support'
                : 'General';
          if (!rows.some((r) => r.email === email))
            rows.push({
              ty: 'web',
              ext: 'web:' + email,
              name: role + ' contact',
              email,
              phone,
              url: 'https://' + h,
              source: 'website',
              data: { site: h, page, role, ind: '', city: '' },
            });
        };
      if (h.endsWith('.example'))
        [
          ['hello', 'Contact page'],
          ['sales', 'Footer'],
          ['support', 'About page'],
        ].forEach(([u, p], i) => add(u + '@' + h, i === 1 ? '' : '+000 555 3' + (200 + i), p));
      else {
        const home = await readSite(h),
          base = home.ok ? home.url : 'https://' + h,
          links = [...home.html.matchAll(/href=["']([^"'#]+)["']/gi)]
            .map((m) => m[1])
            .filter((l) => /contact|about/i.test(l))
            .map((l) => {
              try {
                return new URL(l, base).href;
              } catch {
                return '';
              }
            })
            .filter((l) => l.includes(h));
        const pages: [Site, string][] = [[home, 'Footer']];
        for (const kind of ['contact', 'about']) {
          const l = links.find((x) => x.toLowerCase().includes(kind));
          if (l) pages.unshift([await readSite(l), kind === 'contact' ? 'Contact page' : 'About page']);
        }
        pages.forEach(([s, page]) => {
          const c = contactsIn(s.html);
          c.emails.forEach((e, i) => add(e, c.phones[i] || c.phones[0] || '', page));
        });
      }
      ids.push(...keep(ws, rows).ids);
    }),
  );
  emit(ws, ['catalog']);
  return { ids, name: list(hosts.slice(0, 3)) + (hosts.length > 3 ? ' and more' : '') };
}
/** Daily: revisits the websites of saved and watched companies to notice changes. */
export async function recheck(ws: string, watch: string[]) {
  const rows = all(
    'SELECT p.id FROM prospects p WHERE p.ws=? AND p.url IS NOT NULL AND (p.checked IS NULL OR p.checked<?) AND (p.id IN (SELECT prospect FROM leads WHERE ws=?) OR p.name IN (SELECT value FROM json_each(?))) LIMIT 40',
    ws,
    clock.now() - 20 * 36e5,
    ws,
    JSON.stringify(watch),
  );
  await checkSites(
    ws,
    rows.map((r) => r.id),
  );
}
