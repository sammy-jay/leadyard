// Companies, the people who work there and their work emails, from Hunter (hunter.io/api-documentation).
// Looking for companies is free. Each email address costs one Hunter credit, so people are paid for as they are found.
import { env } from './env.ts';
import { api } from './http.ts';
import { CODES, PLACES } from '../shared/places.ts';
import type { Filters, Row } from '../shared/leads.ts';
import type { Found } from './sources.ts';

const hunter = (path: string, body?: unknown) =>
  api('https://api.hunter.io/v2/' + path, { headers: { 'x-api-key': env.hunterKey }, body });
const SIZE: Record<string, string[]> = {
    '1 to 10': ['1-10'],
    '11 to 50': ['11-50'],
    '51 to 200': ['51-200'],
    '201 to 500': ['201-500'],
    '501 and up': ['501-1000', '1001-5000', '5001-10000', '10001+'],
  },
  /** Industries under the names that Hunter knows (hunter.io/files/industries.json). Others are looked for as a keyword. */
  INDUSTRY: Record<string, string[]> = {
    'E-commerce': ['Online and Mail Order Retail', 'Internet Marketplace Platforms'],
    Logistics: [
      'Transportation, Logistics, Supply Chain and Storage',
      'Freight and Package Transportation',
      'Truck Transportation',
    ],
    Health: ['Hospitals and Health Care', 'Hospitals'],
    Agriculture: ['Farming', 'Farming, Ranching, Forestry'],
    Education: ['Education', 'Higher Education', 'Primary and Secondary Education', 'Education Management'],
    Property: ['Real Estate', 'Real Estate Agents and Brokers'],
    Software: ['Software Development', 'IT Services and IT Consulting'],
    Construction: ['Construction', 'Building Construction'],
    Insurance: ['Insurance', 'Insurance Agencies and Brokerages'],
    Marketing: ['Marketing Services', 'Advertising Services'],
    Hospitality: ['Hospitality', 'Hotels and Motels', 'Restaurants'],
    Retail: ['Retail', 'Retail Apparel and Fashion', 'Retail Groceries'],
    Legal: ['Legal Services', 'Law Practice'],
  },
  LEVEL: Record<string, string[]> = {
    Founder: ['executive'],
    Director: ['executive', 'senior'],
    Head: ['senior'],
    Manager: ['senior'],
  },
  DEPT: Record<string, string> = {
    Marketing: 'marketing',
    Sales: 'sales',
    Operations: 'operations',
    Finance: 'finance',
    Technology: 'it',
    Founders: 'executive',
  };
const only = (f: Filters, k: string) => (f[k]?.in.length === 1 ? f[k].in[0] : '');

interface Company {
  domain: string;
  organization?: string;
  emails_count?: { total?: number; personal?: number };
}
async function discover(f: Filters, cities: string[], word = ''): Promise<Company[]> {
  const asked = f.ind?.in || [],
    known = asked.length > 0 && asked.every((x) => INDUSTRY[x]),
    words = known ? [] : asked.length ? asked.map((x) => x.toLowerCase()) : word ? [word] : [];
  const j = await hunter('discover', {
    ...(cities.length
      ? { headquarters_location: { include: cities.map((c) => ({ city: c, country: CODES[PLACES[c][2]] })) } }
      : {}),
    ...(known ? { industry: { include: asked.flatMap((x) => INDUSTRY[x]) } } : {}),
    ...(words.length ? { keywords: { include: words, match: 'any' } } : {}),
    ...(f.size?.in.length ? { headcount: f.size.in.flatMap((s) => SIZE[s] || []) } : {}),
  });
  return j.data || [];
}
export async function hunterCompanies(f: Filters, cities: string[], word?: string): Promise<Found[]> {
  return (await discover(f, cities, word)).map((c) => ({
    ty: 'cmp',
    ext: 'hun:' + c.domain,
    name: c.organization || c.domain,
    url: 'https://' + c.domain,
    source: 'Hunter',
    data: {
      ind: only(f, 'ind'),
      size: only(f, 'size'),
      city: cities.length === 1 ? cities[0] : '',
      grow: 'Not known',
      _grow: 0,
      growth: '',
      fund: 'Not known',
      tech: [],
      tk: '',
      founded: '',
      site: c.domain,
      hunter: c.domain,
      hasEmail: !!c.emails_count?.total,
    },
  }));
}
const levelOf = (t: string) =>
  /founder|owner|ceo|chief|president/i.test(t)
    ? 'Founder'
    : /director|vp|vice/i.test(t)
      ? 'Director'
      : /head/i.test(t)
        ? 'Head'
        : 'Manager';
/** A few from each company, so the list is not one company's whole staff. */
const EACH = 4,
  /** The most that Hunter gives at once on its free plan. */
  AT_ONCE = 10;
/** People with their work email. `site` looks at one company, otherwise at companies that fit. Costs a Hunter credit for each. */
export async function hunterPeople(
  f: Filters,
  cities: string[],
  most: number,
  /** `skip`: how many this search has found already. `known`: whether someone of this company is among them. */
  o: { site?: string; word?: string; skip?: number; known?: (domain: string) => boolean },
) {
  const skip = o.skip || 0;
  const firms = o.site
      ? [{ domain: o.site } as Company]
      : (await discover(f, cities, o.word))
          .filter((c) => c.emails_count?.personal)
          // The next page goes on with companies that were not asked yet.
          .slice(Math.floor(skip / EACH))
          .filter((c) => !skip || !o.known?.(c.domain)),
    seniority = [...new Set((f.level?.in || []).flatMap((l) => LEVEL[l] || []))],
    department = [...new Set((f.dept?.in || []).map((d) => DEPT[d]).filter(Boolean))],
    out: Found[] = [];
  const asks = o.site
    ? Array.from({ length: Math.ceil(most / AT_ONCE) }, (_, i) => ({ firm: firms[0], offset: skip + i * AT_ONCE }))
    : firms.slice(0, 12).map((firm) => ({ firm, offset: 0 }));
  for (const { firm, offset } of asks) {
    const want = Math.min(o.site ? AT_ONCE : EACH, most - out.length);
    if (want <= 0) break;
    const j = await hunter(
        'domain-search?' +
          new URLSearchParams({
            domain: firm.domain,
            type: 'personal',
            limit: String(want),
            ...(offset ? { offset: String(offset) } : {}),
            ...(seniority.length ? { seniority: seniority.join() } : {}),
            ...(department.length ? { department: department.join() } : {}),
          }),
      ).catch((e) => {
        // What was found so far has been paid for, so it is kept.
        if (!out.length) throw e;
        console.error('Hunter:', e.message);
        return null;
      }),
      d = j?.data;
    if (!d) break;
    for (const e of (d.emails || []) as Row[]) {
      const name = [e.first_name, e.last_name].filter(Boolean).join(' ');
      if (!name || !e.value) continue;
      const title = e.position || '';
      out.push({
        ty: 'ppl',
        ext: 'hun:' + e.value.toLowerCase(),
        name,
        email: e.value,
        phone: e.phone_number || undefined,
        url: e.linkedin || undefined,
        source: 'Hunter',
        data: {
          level: title ? levelOf(title) : '',
          dept: Object.keys(DEPT).find((k) => DEPT[k] === e.department) || '',
          title: title || 'Not known',
          comp: d.organization || firm.organization || firm.domain,
          ind: only(f, 'ind'),
          size: only(f, 'size'),
          city: cities.length === 1 ? cities[0] : '',
          tech: [],
          check: e.verification?.status === 'valid' ? 'Verified' : 'Likely',
          time: '',
        },
      });
    }
    if (o.site && (d.emails || []).length < want) break;
  }
  return out.slice(0, most);
}
/** The best address of a company. */
export async function hunterEmail(domain: string): Promise<string | null> {
  for (const type of ['generic', 'personal']) {
    const j = await hunter('domain-search?' + new URLSearchParams({ domain, type, limit: '1' })),
      e = j.data?.emails?.[0]?.value;
    if (e) return e;
  }
  return null;
}
