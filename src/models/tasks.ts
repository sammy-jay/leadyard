import type { App } from '../App';
import type { EmptyInfo } from '../views/Empty';
import { ctx } from './ctx';
import { IC } from '../../shared/blocks.ts';
import { plural } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';

export function tasks(app: App) {
  const { s, set, go, chip } = ctx(app);
  const inF = (t) => (s.tf === 'Done' ? t.done : !t.done && t.due === s.tf),
    L = s.tasks.filter(inF),
    c = L.find((t) => t.id === s.tid) || L[0],
    fin = (skip: boolean) => {
      const i = L.indexOf(c),
        nx = L[i + 1] || L[0];
      const text = s.ttext[c.id] ?? c.text;
      if (s.busy) return;
      set({ busy: true });
      void app.send('POST', '/tasks/' + c.id + (skip ? '/skip' : '/finish'), { text }).then((r) => {
        set({ busy: false });
        if (!r) return;
        set({
          tasks: app.state.tasks.map((t: Row) =>
            t.id === c.id ? (skip ? { ...t, text, due: 'Tomorrow' } : { ...t, text, done: true }) : t,
          ),
          tid: nx && nx.id !== c.id ? nx.id : null,
        });
        app.say(skip ? 'Moved to tomorrow' : r.status === 'test' ? 'Done. Recorded in test mode, not delivered.' : 'Done');
      });
    },
    icon = { Approve: IC.gate, Call: IC.phone, WhatsApp: IC.chat, Email: IC.mail };
  const open = s.tasks.filter((t) => !t.done).length,
    start: EmptyInfo =
      s.tf === 'Done'
        ? { icon: IC.tasks, title: 'Nothing finished yet today', text: 'What you finish today is listed here.' }
        : s.tf === 'Today' && open
          ? {
              icon: IC.tasks,
              title: 'All done for today',
              text: plural(open, 'task') + ' waiting for tomorrow.',
              acts: [{ name: 'See tomorrow', go: () => set({ tf: 'Tomorrow' }) }],
            }
          : s.tasks.length || s.leads.length
            ? {
                icon: IC.tasks,
                title: 'Nothing needs you right now',
                text: 'Calls to make and messages to approve appear here when an automation reaches one, or when you add a task from the inbox.',
              }
            : {
                icon: IC.tasks,
                title: 'Nothing to do yet',
                text: 'Automations leave the parts that need a person here: calls to make and messages to approve.',
                acts: [{ name: 'See automations', go: go('autos') }],
              };
  return {
    picked: !!s.tid && !!c,
    back: () => set({ tid: null }),
    start,
    tBare: !s.tasks.length,
    tfs: ['Today', 'Tomorrow', 'Done'].map((k) => ({
      ...chip(k, s.tf === k, () => set({ tf: k })),
      n: s.tasks.filter((t) => (k === 'Done' ? t.done : !t.done && t.due === k)).length,
    })),
    tl: L.map((t) => ({
      icon: icon[t.kind],
      who: t.who,
      what: t.what,
      auto: t.auto || 'Added by you',
      on: t === c,
      bg: t === c ? '#F1EEF8' : '#FFFFFF',
      pick: () => set({ tid: t.id }),
    })),
    tNone: !c,
    tAny: !!c,
    tc: c
      ? {
          ...app.av(c.who),
          who: c.who,
          kind: c.kind,
          what: c.what,
          auto: c.auto || 'Added by you',
          left: plural(L.length, 'task') + ' left',
          label: c.kind === 'Call' ? 'What to say' : 'Message',
          text: s.ttext[c.id] ?? c.text,
          setText: (e) => set({ ttext: { ...s.ttext, [c.id]: e.target.value } }),
          go: { Approve: 'Approve and send', Call: 'Mark call as done', WhatsApp: 'Send on WhatsApp', Email: 'Send email' }[
            c.kind
          ],
          open: !c.done,
          finish: () => fin(false),
          skip: () => fin(true),
        }
      : ({} as any),
  };
}
export type TasksVM = ReturnType<typeof tasks>;
