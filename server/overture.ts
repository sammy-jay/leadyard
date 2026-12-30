// Local businesses from Overture Maps (overturemaps.org): free, open data that may be used in a paid product.
// The first search in a city downloads that city once, which takes a few seconds. After that it is read from DATA_DIR/places.
import fs from 'node:fs';
import { totalmem } from 'node:os';
import path from 'node:path';
import type { DuckDBConnection } from '@duckdb/node-api';
import { DATA_DIR } from './env.ts';
import { keepFile, keptFile } from './share.ts';
import { away, later } from './turns.ts';
import { OVERTURE, PLACES } from '../shared/places.ts';

/** A third of the memory this server may use, so a small one keeps enough for everything else. */
const MEMORY = Math.min(1024, Math.max(128, Math.floor((process.constrainedMemory() || totalmem()) / 3 / 2 ** 20)));

const DIR = path.join(DATA_DIR, 'places'),
  INDEX = 'https://stac.overturemaps.org/',
  /** A new release comes out every month. An older copy is good enough while a new one is on its way. */
  FRESH = 40 * 864e5,
  /** Half the width of the square that is downloaded, in degrees. About 22 km. */
  REACH = 0.2;
export interface Place {
  id: string;
  name: string;
  city: string;
  /** The kind of business as it was asked for, or as Overture calls it. */
  kind: string;
  web: string | null;
  email: string | null;
  phone: string | null;
  socials: string[];
  addr: string | null;
}
const text = (s: string) => "'" + s.replace(/'/g, "''") + "'";

let opened: Promise<DuckDBConnection> | null = null;
/** One small database engine for the whole server, held back so it never takes the machine over. */
const duck = () =>
  (opened ||= (async () => {
    fs.mkdirSync(DIR, { recursive: true });
    const { DuckDBInstance } = await import('@duckdb/node-api'),
      db = await DuckDBInstance.create(':memory:', {
        memory_limit: MEMORY + 'MB',
        threads: MEMORY < 512 ? '2' : '4',
        home_directory: DIR,
        extension_directory: path.join(DIR, 'engine'),
        temp_directory: path.join(DIR, 'tmp'),
      });
    return db.connect();
  })().catch((e) => {
    opened = null;
    throw e;
  }));
const rows = async (sql: string) => (await (await duck()).runAndReadAll(sql)).getRowObjectsJson() as Record<string, any>[];

const slug = (city: string) => city.toLowerCase().replace(/[^a-z]+/g, '-'),
  file = (city: string) => path.join(DIR, slug(city) + '.parquet'),
  age = (city: string) => {
    try {
      return Date.now() - fs.statSync(file(city)).mtimeMs;
    } catch {
      return Infinity;
    }
  };
/** One city at a time, however many people ask. */
let line: Promise<unknown> = Promise.resolve();
const coming = new Map<string, Promise<void>>();
const json = async (url: string) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Overture Maps answered ${r.status}`);
  return (await r.json()) as any;
};
/** The files of the latest release with the part of the world in each. Reading only the right one saves most of the time. */
let index: { at: number; files: { box: number[]; url: string }[] } | null = null;
async function filesFor(la: number, lo: number) {
  if (!index || Date.now() - index.at > 864e5) {
    const { latest } = await json(INDEX + 'catalog.json');
    if (!/^[\w.-]+$/.test(latest || '')) throw new Error('Overture Maps did not say which release is the latest');
    const at = `${INDEX}${latest}/places/place/`,
      { links } = await json(at + 'collection.json'),
      parts = await Promise.all(
        (links as { rel: string; href: string }[]).filter((l) => l.rel === 'item').map((l) => json(new URL(l.href, at).href)),
      );
    index = { at: Date.now(), files: parts.map((p) => ({ box: p.bbox, url: p.assets.aws.alternate.s3.href })) };
  }
  const L = index.files.filter(
    ({ box: [x0, y0, x1, y1], url }) =>
      x0 <= lo + REACH && x1 >= lo - REACH && y0 <= la + REACH && y1 >= la - REACH && url.startsWith('s3://overturemaps-'),
  );
  if (!L.length) throw new Error('Overture Maps has no file for this place');
  return L.map((f) => text(f.url)).join();
}
async function download(city: string) {
  const [la, lo] = PLACES[city],
    from = await filesFor(la, lo),
    c = await duck(),
    part = file(city) + '.part';
  await c.run("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'");
  await c.run(`COPY (
    SELECT id, names.primary AS name, basic_category AS cat, taxonomy.primary AS tax, confidence AS conf, websites[1] AS web,
      emails[1] AS email, phones[1] AS phone, socials, addresses[1].freeform AS addr
    FROM read_parquet([${from}])
    WHERE bbox.xmin BETWEEN ${lo - REACH} AND ${lo + REACH} AND bbox.ymin BETWEEN ${la - REACH} AND ${la + REACH}
      AND confidence>=0.5 AND coalesce(operating_status,'open')='open' AND names.primary IS NOT NULL
  ) TO ${text(part)} (FORMAT parquet)`);
  fs.renameSync(part, file(city));
  await keepFile(slug(city), fs.readFileSync(file(city)));
}
function fetchCity(city: string) {
  let p = coming.get(city);
  if (!p) {
    p = line.then(() => download(city)).finally(() => coming.delete(city));
    line = p.catch(() => {});
    coming.set(city, p);
  }
  return p;
}
/** Makes sure a city is here. An older copy is used right away and replaced in the background. */
async function ready(city: string) {
  if (age(city) === Infinity) {
    // Another server may have downloaded it already.
    const f = await keptFile(slug(city));
    if (!f) return fetchCity(city);
    fs.mkdirSync(DIR, { recursive: true });
    const part = file(city) + '.' + process.hrtime.bigint();
    fs.writeFileSync(part, f.data);
    fs.utimesSync(part, new Date(), new Date(f.at));
    fs.renameSync(part, file(city));
  }
  if (age(city) > FRESH) later('Overture Maps', () => away(() => fetchCity(city)));
}
const pretty = (s: string | null) => {
  const t = (s || 'Business').replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const like = (p: string) => new RegExp('^' + p.replace(/%/g, '.*') + '$');
const TESTS = Object.entries(OVERTURE).map(([k, L]) => [k, L.map(like)] as const);
interface Ask {
  kinds: string[];
  cities: string[];
  /** Used when no kind is known: looked for in the name and the kind of business. */
  word?: string;
  /** true: only with a website. false: only without. */
  web?: boolean;
  skip?: number;
  most: number;
}
async function look(q: Ask): Promise<{ rows: Place[]; total: number }> {
  for (const c of q.cities) await ready(c);
  const words = (q.word || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N} ]/gu, '')
      .split(' ')
      .filter(Boolean),
    kinds = q.kinds.flatMap((k) => OVERTURE[k] || []),
    any = [...new Set(kinds)].map((k) =>
      k.includes('%') ? `tax LIKE ${text(k)} OR cat LIKE ${text(k)}` : `tax=${text(k)} OR (cat=${text(k)} AND tax=cat)`,
    ),
    what = kinds.length
      ? '(' + any.join(' OR ') + ')'
      : words.length
        ? `(${words.map((w) => `contains(lower(concat_ws(' ',name,cat,tax)),${text(w)})`).join(' AND ')})`
        : 'true',
    from = q.cities.map((c) => `SELECT *, ${text(c)} AS city FROM read_parquet(${text(file(c))})`).join(' UNION ALL ');
  const L = await rows(`
    WITH m AS (
      SELECT *, (CASE WHEN email IS NOT NULL THEN 4 ELSE 0 END)+(CASE WHEN phone IS NOT NULL THEN 3 ELSE 0 END)
        +(CASE WHEN web IS NOT NULL THEN 1 ELSE 0 END) AS worth,
        lower(regexp_replace(name,'[^\\p{L}\\p{N}]','','g')) AS plain
      FROM (${from}) WHERE ${what} ${q.web === undefined ? '' : 'AND web IS ' + (q.web ? 'NOT NULL' : 'NULL')}
    ), one AS (
      SELECT * FROM m WHERE plain<>'' QUALIFY row_number() OVER (PARTITION BY city,plain ORDER BY worth DESC,conf DESC,id)=1
    )
    SELECT *, count(*) OVER ()::INT AS total FROM one ORDER BY worth DESC,conf DESC,id LIMIT ${q.most} OFFSET ${q.skip || 0}`);
  return {
    total: L[0]?.total || 0,
    rows: L.map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      kind:
        (q.kinds.length ? TESTS.filter(([k]) => q.kinds.includes(k)) : TESTS).find(([, T]) =>
          T.some((t) => t.test(r.tax || '') || t.test(r.cat || '')),
        )?.[0] || pretty(r.tax || r.cat),
      web: r.web,
      email: r.email,
      phone: r.phone,
      socials: r.socials || [],
      addr: r.addr,
    })),
  };
}
/** The businesses that match, the ones that are easiest to reach first, and how many there are in all. */
export const places = (q: Ask) => away(() => look(q));
