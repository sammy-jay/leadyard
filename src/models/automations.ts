import type { App, Auto } from '../App';
import { ctx, links } from './ctx';
import { K, PLAYS, TONE, parse } from '../../shared/blocks.ts';
import { APPS, num, plural } from '../../shared/leads.ts';

export function autoRows(app: App) {
  const s = app.state;
  return (s.autos as Auto[]).map((a) => {
    const iss = app.issues(a),
      bad = iss.length > 0,
      t = a.nodes.find((n) => K[n.k].g === 0),
      tot = a.done + a.prog,
      used = [
        ...new Set(
          a.nodes.filter((n) => K[n.k].g === 2 && K[n.k].app).map((n) => APPS.find((x) => x[0] === K[n.k].app)![1].split(' ')[0]),
        ),
      ];
    return {
      id: a.id,
      name: a.name,
      on: a.on,
      prog: a.prog,
      done: a.done,
      rate: tot ? Math.round((100 * a.rep) / tot) + '%' : 'None yet',
      used: num(a.used),
      per: 'Up to ' + app.costs(a),
      chans: used.join(', ') || 'No messages',
      trigger: t ? K[t.k].name : 'Not set',
      state: bad ? (a.on ? 'Needs a fix' : 'Needs setup') : a.on ? 'Running' : 'Off',
      tone: bad ? '#855000' : a.on ? '#08683E' : '#5A6272',
      aria: 'Turn ' + a.name + (a.on ? ' off' : ' on'),
      track: a.on ? '#1B1726' : '#8B94A5',
      side: a.on ? 'flex-end' : 'flex-start',
      open: () => app.openAuto(a.id),
      copy: () => {
        app.add(a.name + ' copy', a, a.rules);
        app.say('Copied');
      },
      flip: () => {
        if (!a.on && bad) {
          app.openAuto(a.id, { nid: iss[0].id || null });
          app.say(iss[0].text + ' before turning this on.');
          return;
        }
        void app.live2(a, !a.on);
      },
    };
  });
}
export function automations(app: App) {
  const { s, set, chip } = ctx(app);
  const cats = ['All', ...new Set(PLAYS.map((p) => p.cat))];
  return {
    ...links(app),
    autos: autoRows(app),
    noAutos: !s.autos.length,
    seeAll: () => set({ atab: 'plays' }),
    aMine: s.atab === 'mine',
    aPlays: s.atab === 'plays',
    atabs: [
      ['mine', 'Mine', s.autos.length],
      ['plays', 'Ready-made', PLAYS.length],
    ].map(([k, n, c]) => ({
      name: n,
      n: c,
      on: s.atab === k,
      w: s.atab === k ? 600 : 500,
      line: s.atab === k ? '#1B1726' : 'transparent',
      pick: () => set({ atab: k }),
    })),
    prompt: s.prompt,
    setPrompt: (e) => set({ prompt: e.target.value }),
    aiNew: (e) => {
      e.preventDefault();
      app.buildNew(s.prompt);
    },
    ideas: PLAYS.slice(1, 5).map((x) => ({ name: x.name, pick: () => set({ prompt: x.text }) })),
    cats: cats.map((k) => chip(k, s.cat === k, () => set({ cat: k }))),
    plays: PLAYS.filter((p, i) => (s.atab === 'mine' ? i < 3 : s.cat === 'All' || p.cat === s.cat)).map((p) => {
      const g = parse(p.text)!,
        ks = [...new Set(g.nodes.map((n) => n.k))].slice(0, 6);
      return {
        name: p.name,
        cat: p.cat,
        text: p.text,
        blocks: plural(g.nodes.length, 'block'),
        cost: app.costs(g) ? 'up to ' + plural(app.costs(g), 'credit') + ' a lead' : 'no credits needed',
        icons: ks.map((k) => ({ icon: K[k].icon, tint: TONE[K[k].g][0], ink: TONE[K[k].g][1] })),
        use: () => app.buildNew(p.text),
      };
    }),
  };
}
export type AutomationsVM = ReturnType<typeof automations>;
