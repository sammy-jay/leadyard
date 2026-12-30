// Loads the made-up sample leads into the shared catalog once.
import { clock, get, insert, tx } from './db.ts';
import { SAMPLE } from './sample.ts';
export function samples() {
  if (get("SELECT 1 FROM prospects WHERE ws IS NULL AND source='sample'")) return;
  tx(() => {
    for (const L of Object.values(SAMPLE))
      for (const { id, ty, name, email, phone, sig, ...data } of L)
        insert('prospects', {
          id,
          ws: null,
          ty,
          name,
          email: email || null,
          phone: phone || null,
          data: JSON.stringify(data),
          sig: sig || null,
          source: 'sample',
          ext: id,
          created: clock.now(),
        });
  });
}
