// Copies real accounts from the old SQLite file into MongoDB, once. Demo accounts and made-up leads stay behind.
import { DatabaseSync } from 'node:sqlite';
import { db, insert, TABLES, tx } from './db.ts';

export function bringOver(file: string) {
  const old = new DatabaseSync(file, { readOnly: true }),
    has = (t: string) =>
      old
        .prepare(`SELECT name FROM pragma_table_info('${t}')`)
        .all()
        .map((x) => x.name as string),
    demo = "SELECT m.ws FROM members m JOIN users u ON u.id=m.user WHERE u.email LIKE '%@brightdesk.example'",
    fake = "SELECT id FROM prospects WHERE source='sample'",
    skip: Record<string, string> = {
      users: "email LIKE '%@brightdesk.example'",
      workspaces: `id IN (${demo})`,
      msgs: `conv IN (SELECT id FROM convs WHERE ws IN (${demo}) OR prospect IN (${fake}))`,
      hits: `auto IN (SELECT id FROM autos WHERE ws IN (${demo}))`,
      prospects: `source='sample' OR ws IN (${demo})`,
    },
    came: string[] = [];
  db.exec('PRAGMA foreign_keys=OFF');
  tx(() => {
    for (const t of TABLES.values()) {
      const cols = has(t.name).filter((c) => t.cols.includes(c));
      if (!cols.length) continue;
      const not = [
        skip[t.name],
        !skip[t.name] && cols.includes('ws') && `ws IN (${demo})`,
        !skip[t.name] && cols.includes('prospect') && `prospect IN (${fake})`,
      ].filter(Boolean);
      const rows = old
        .prepare(
          `SELECT ${cols.join(',')} FROM ${t.name} ${not.length ? `WHERE NOT COALESCE(${not.join(' OR ')},0)` : ''} ORDER BY rowid`,
        )
        .all();
      rows.forEach((r) => insert(t.name, r as Record<string, any>));
      if (rows.length && ['users', 'workspaces', 'leads', 'autos', 'prospects'].includes(t.name))
        came.push(rows.length + ' ' + t.name);
    }
  });
  db.exec('PRAGMA foreign_keys=ON');
  old.close();
  console.log(`Copied from the old database: ${came.join(', ') || 'nothing'}. The file ${file} was not changed.`);
}
