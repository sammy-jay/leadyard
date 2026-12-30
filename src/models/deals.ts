import type { App } from '../App';
import type { EmptyInfo } from '../views/Empty';
import { ctx } from './ctx';
import { IC } from '../../shared/blocks.ts';
import { STAGE, naira } from '../../shared/leads.ts';

export function deals(app: App) {
  const { s, set, go } = ctx(app);
  const mv = (id, st) => {
      set({
        deals: s.deals.map((d) => (d.id === id ? { ...d, stage: st, days: 0, next: 'Moved to ' + st.toLowerCase() } : d)),
        drag2: null,
      });
      void app.send('PATCH', '/deals/' + id, { stage: st }, ['deals']);
    },
    win = (id, st) => {
      mv(id, st);
      if (st === 'Won') app.say('Marked as won.');
    },
    money = (n: number) => naira(n, s.cfg.cur),
    sum = (f) => money(s.deals.filter(f).reduce((n, d) => n + d.val, 0));
  const add = () =>
      app.dialog({
        title: 'New deal',
        fields: [
          { k: 'name', name: 'Who is it with?' },
          {
            k: 'val',
            name: 'What is it worth?',
            optional: true,
            hint: 'In ' + (s.cfg.cur.split(' (')[0] || 'your currency') + '. You can add it later.',
          },
        ],
        yes: 'Add deal',
        go: async (v) => {
          const n = Number(v.val.replace(/[^\d.]/g, '') || 0),
            who = v.name.trim(),
            l = s.leads.find((x) => x.name.toLowerCase() === who.toLowerCase());
          if (!Number.isFinite(n)) return 'Type a number for the value.';
          try {
            await app.api('POST', '/app/deals', {
              name: l?.name || who,
              prospect: l?.id,
              next: 'Added by you',
              val: Math.round(n),
            });
          } catch (e) {
            return (e as Error).message;
          }
          app.refresh(['deals']);
          app.say('Deal added for ' + (l?.name || who));
        },
      }),
    start: EmptyInfo = {
      icon: IC.deals,
      title: 'No deals yet',
      text: 'When someone wants to talk, open a deal and move it along until it is won. You can also open one from a conversation in the inbox.',
      acts: [
        { name: 'New deal', go: add },
        { name: 'Open inbox', go: go('inbox') },
      ],
    };
  return {
    add,
    start,
    canAdd: s.user.role !== 'Viewer',
    dOpen: sum((d) => !['Won', 'Lost'].includes(d.stage)),
    dWon: sum((d) => d.stage === 'Won'),
    noDeals: !s.deals.length,
    stages: STAGE.map((st, i) => {
      const L = s.deals.filter((d) => d.stage === st);
      return {
        name: st,
        bg: ['#E7E3F0', '#DCE9FF', '#FFE7A6', '#A9E9CB', '#ECEAF0'][i],
        n: L.length,
        sum: sum((d) => d.stage === st),
        over: (e) => e.preventDefault(),
        drop: (e) => {
          e.preventDefault();
          if (s.drag2) win(s.drag2, st);
        },
        none: !L.length,
        deals: L.map((d) => ({
          ...app.av(d.name),
          name: d.name,
          val: d.val ? money(d.val) : 'No value yet',
          setVal: () =>
            app.dialog({
              title: 'What is this deal worth?',
              fields: [{ k: 'v', name: 'Value of ' + d.name, val: d.val ? String(d.val) : '' }],
              yes: 'Save',
              go: async (v) => {
                const n = Number(v.v.replace(/[^\d.]/g, ''));
                if (!Number.isFinite(n) || n < 0) return 'Type a number.';
                await app.send('PATCH', '/deals/' + d.id, { val: Math.round(n) });
                app.refresh(['deals']);
              },
            }),
          next: d.days > 7 ? 'No activity for ' + d.days + ' days' : d.next,
          tone: d.days > 7 ? '#855000' : '#5A6272',
          drag: () => set({ drag2: d.id }),
          fwd: () => win(d.id, STAGE[i + 1]),
          hasFwd: i < 3,
          fText: 'Move to ' + (STAGE[i + 1] || '').toLowerCase(),
          lose: () => mv(d.id, 'Lost'),
          canLose: i < 3,
        })),
      };
    }),
  };
}
export type DealsVM = ReturnType<typeof deals>;
