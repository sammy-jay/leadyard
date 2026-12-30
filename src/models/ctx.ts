import type { App, State } from '../App';
import { appRow } from './connections';
import { ALLIND, CITY, EVERYIND, num } from '../../shared/leads.ts';
import { ALLCITY } from '../../shared/places.ts';
import type { Row } from '../../shared/leads.ts';

export const chip = (name: string, on: boolean, pick: () => void) => ({
  name,
  on,
  pick,
  line: on ? '#1B1726' : '#CBD1DC',
  bg: on ? '#EDEAF6' : '#FFFFFF',
  ink: on ? '#1B1726' : '#2B3240',
});
/** What most screens need. */
export function ctx(app: App) {
  const s = app.state,
    leads: Row[] = s.leads;
  return {
    s,
    chip,
    set: (o: State) => app.setState(o),
    go: (v: string, o?: State) => () => app.go(v, o),
    appRow: (a: string[]) => appRow(app, a),
    listNames: [...new Set<string>(leads.map((l) => l.list))],
    saved: new Set<string>(leads.map((l) => l.id)),
    waiting: s.convs.filter((c: Row) => c.unread).length as number,
    dueN: s.tasks.filter((t: Row) => !t.done && t.due === 'Today').length as number,
  };
}
/** The ideal customer, as buttons. What the customer added to the usual choices comes along. */
export function icpPicks(app: App, inds: string[] = ALLIND) {
  const { icp } = app.state,
    row = (k: 'ind' | 'city', usual: string[], every: string[]) => {
      const L = [...new Set([...usual, ...(icp[k] as string[])])];
      return {
        chips: L.map((o) => chip(o, icp[k].includes(o), () => app.tog(k, o))),
        // The sample on the landing page stays as it was drawn.
        more: app.props.sample ? [] : every.filter((o) => !L.includes(o)),
      };
    },
    i = row('ind', inds, EVERYIND),
    c = row('city', CITY, ALLCITY);
  return {
    icpInd: i.chips,
    indMore: i.more,
    addInd: (o: string) => o && app.tog('ind', o),
    icpCity: c.chips,
    cityMore: c.more,
    addCity: (o: string) => o && app.tog('city', o),
    icpLevel: ['Founder', 'Director', 'Head', 'Manager'].map((o) => chip(o, icp.level.includes(o), () => app.tog('level', o))),
  };
}
/** Shortcuts and figures that several screens show. */
export function links(app: App) {
  const s = app.state,
    go = (v: string) => () => app.go(v);
  return {
    goCredits: go('credits'),
    goFind: go('find'),
    goAutos: go('autos'),
    goInbox: go('inbox'),
    goTasks: go('tasks'),
    goLists: go('lists'),
    newAuto: () => {
      app.create(null, 'New automation');
    },
    first: (s.cfg.name.trim() || 'You').split(' ')[0] as string,
    credits: num(s.credits),
    creditW: Math.min(100, Math.round((100 * s.credits) / s.maxC)) + '%',
  };
}
