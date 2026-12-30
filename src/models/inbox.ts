import type { App } from '../App';
import type { EmptyInfo } from '../views/Empty';
import { ctx } from './ctx';
import { IC } from '../../shared/blocks.ts';
import { WANT } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';
import { ago } from '../format';

export function inbox(app: App) {
  const { s, set, go, chip } = ctx(app),
    anyC = ['gm', 'wa', 'tt', 'ig'].some((k) => s.conn[k]);
  const L = s.convs.filter((c) => s.cf === 'All' || c.want === s.cf),
    c = L.find((x) => x.id === s.cid) || L[0];
  const post = async (path: string, body: Row, ok: string) => {
    const r = await app.send('POST', '/convs/' + c.id + path, body);
    if (r) {
      const { status, ...more } = r;
      app.setState({ ...app.take(more), reply: { ...s.reply, [c.id]: '' } });
      if (status === 'test') app.say('Recorded in test mode. Nothing was delivered.');
      else if (ok) app.say(ok);
    }
    return r;
  };
  if (!c)
    return {
      picked: false,
      noConvs: !s.convs.length,
      start: (s.convs.length
        ? {
            icon: IC.inbox,
            title: 'Nobody here',
            text: 'No conversation is marked “' + s.cf + '”.',
            acts: [{ name: 'Show all', go: () => set({ cf: 'All' }) }],
          }
        : anyC
          ? {
              icon: IC.inbox,
              title: 'No replies yet',
              text: 'Answers to your messages arrive here from every channel. We sort them by what people want and draft a reply for you.',
              acts: [{ name: 'Write to your leads', go: go('lists') }],
            }
          : {
              icon: IC.inbox,
              title: 'Connect where you talk to people',
              text: 'Once your email, WhatsApp, TikTok or Instagram is connected, every reply arrives here with an answer drafted for you.',
              acts: [{ name: 'Connect an app', go: go('conn') }],
            }) as EmptyInfo,
      iNone: true,
      iAny: false,
      ifs: ['All', ...Object.keys(WANT)].map((k) => chip(k, s.cf === k, () => set({ cf: k }))),
      convs: [],
      cm: { msgs: [] } as any,
    };
  const rep = s.reply[c.id] ?? (c.sent ? '' : c.draft),
    w = WANT[c.want],
    ld = s.leads.find((l) => (c.pid ? l.id === c.pid : l.name === c.who));
  return {
    picked: L.some((x) => x.id === s.cid),
    noConvs: false,
    start: null,
    back: () => set({ cid: null }),
    iNone: false,
    iAny: true,
    ifs: ['All', ...Object.keys(WANT)].map((k) => ({ ...chip(k, s.cf === k, () => set({ cf: k })) })),
    convs: L.map((x) => ({
      ...app.av(x.who),
      who: x.who,
      ch: x.ch,
      time: ago(x.at, { short: true }),
      want: x.want,
      wbg: WANT[x.want][0],
      wink: WANT[x.want][1],
      last: x.msgs[x.msgs.length - 1][1],
      fw: x.unread ? 600 : 500,
      bg: x.id === c.id ? '#F1EEF8' : '#FFFFFF',
      on: x.id === c.id,
      pick: () => set({ cid: x.id }),
    })),
    cm: {
      ...app.av(c.who),
      who: c.who,
      ch: c.ch,
      want: c.want,
      wbg: w[0],
      wink: w[1],
      sum: c.sum,
      auto: ld && ld.auto ? ld.auto : 'None',
      status: ld ? ld.status : 'Not saved',
      list: ld ? ld.list : 'None',
      msgs: c.msgs.map((m) => ({
        text: m[1],
        side: m[0] ? 'flex-end' : 'flex-start',
        bg: m[0] ? '#E9E2FF' : '#F0F1F4',
        by: m[0] ? (m[0] === 2 ? 'You' : 'Automation') : c.who,
      })),
    },
    iStop: c.want === 'Stop',
    iCan: c.want !== 'Stop',
    rep,
    setRep: (e) => set({ reply: { ...s.reply, [c.id]: e.target.value } }),
    isAi: !!rep && rep === c.draft,
    sendText: 'Send on ' + (c.ch === 'Email' ? 'email' : c.ch),
    send: () => {
      if (rep.trim()) void post('/send', { text: rep }, '');
    },
    short: () =>
      void app
        .send('POST', '/shorten', { text: rep || c.draft })
        .then((r) => r && set({ reply: { ...app.state.reply, [c.id]: r.text } })),
    toDeal: () => {
      if (s.deals.some((d) => d.name === c.who && d.stage !== 'Lost')) {
        app.say('There is already a deal for ' + c.who);
        return;
      }
      void app
        .send('POST', '/deals', { name: c.who, prospect: c.pid, next: 'Added from inbox' })
        .then((r) => r && app.say('Deal opened for ' + c.who));
    },
    toBook: () => void post('/book', {}, 'Three free times sent'),
    toTask: () =>
      void app
        .send('POST', '/tasks', { kind: 'Call', who: c.who, prospect: c.pid, what: 'Follow up on their message', text: c.sum })
        .then((r) => r && app.say('Task added for today')),
  };
}
export type InboxVM = ReturnType<typeof inbox>;
