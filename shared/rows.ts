// Reads the lines of a pasted list or a CSV file, whatever order the columns are in.

export interface Given {
  /** The line as it was typed. */
  line: string;
  name: string;
  comp: string;
  title: string;
  city: string;
  email: string;
  phone: string;
  site: string;
}
export const MAXROWS = 500;
const EMAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}$/i,
  SITE = /^(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i,
  isPhone = (x: string) => /^[+(\d][\d\s().-]+$/.test(x) && x.replace(/\D/g, '').length >= 7;
/** One line of a CSV file, with quoted cells. Tabs and semicolons also separate cells. */
export function cells(line: string): string[] {
  const sep = line.includes('\t') ? '\t' : !line.includes(',') && line.includes(';') ? ';' : ',',
    out = [''];
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && q && line[i + 1] === '"') {
      out[out.length - 1] += '"';
      i++;
    } else if (c === '"') q = !q;
    else if (c === sep && !q) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((x) => x.trim());
}
const HEAD: [keyof Given | 'first' | 'last', RegExp][] = [
  ['first', /^first ?name$/],
  ['last', /^(last ?name|surname)$/],
  ['email', /^(e-?mail( address)?|work email)$/],
  ['phone', /^(phone( number)?|mobile|telephone|whatsapp|tel)$/],
  ['comp', /^(company( name)?|organi[sz]ation|employer|business)$/],
  ['title', /^(job ?title|title|role|position)$/],
  ['city', /^(city|town|location)$/],
  ['site', /^(website|site|url|domain|web)$/],
  ['name', /^(name|full ?name|contact( name)?|business name|lead)$/],
];
/** Understands a first line of column names. Without one, each cell is recognised by what it looks like. */
export function readRows(lines: string[]): Given[] {
  const L = lines.map((x) => x.trim()).filter(Boolean),
    first = L.length ? cells(L[0]).map((x) => HEAD.find((h) => h[1].test(x.toLowerCase().replace(/_/g, ' ')))?.[0]) : [],
    headed = first.filter(Boolean).length >= Math.min(2, first.length) && first.some(Boolean);
  return (headed ? L.slice(1) : L).slice(0, MAXROWS).map((line) => {
    const g: Given = { line, name: '', comp: '', title: '', city: '', email: '', phone: '', site: '' },
      c = cells(line);
    if (headed) {
      const by: Record<string, string> = {};
      first.forEach((k, i) => k && c[i] && (by[k] ||= c[i]));
      const { first: a = '', last: z = '', ...rest } = by;
      Object.assign(g, rest);
      g.name ||= [a, z].filter(Boolean).join(' ') || g.comp;
      if (!EMAIL.test(g.email)) g.email = '';
      if (!isPhone(g.phone)) g.phone = '';
    } else {
      const words: string[] = [];
      for (const x of c.filter(Boolean))
        if (!g.email && EMAIL.test(x)) g.email = x;
        else if (!g.phone && isPhone(x)) g.phone = x;
        else if (!g.site && SITE.test(x)) g.site = x;
        else words.push(x);
      [g.name, g.comp] = [words[0] || '', words[1] || ''];
    }
    g.email = g.email.toLowerCase();
    return g;
  });
}
