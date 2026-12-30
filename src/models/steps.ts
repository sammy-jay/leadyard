import type { App } from '../App';
import { K, portsOf } from '../../shared/blocks.ts';
import type { Graph } from '../../shared/blocks.ts';

type Card = {
  name: string;
  sub: string;
  subInk: string;
  icon: string;
  tint: string;
  ink: string;
  line: string;
  cT: string;
  hasC: boolean;
  cnt: string;
  hasCnt: boolean;
};
export type Step = Pick<Card, 'name' | 'sub' | 'subInk' | 'icon' | 'tint' | 'ink' | 'line'> & {
  id: string;
  /** Another path already leads to this block, so it is only named. */
  again: boolean;
  right: string;
  open: () => void;
  add?: () => void;
  ways: { name: string; tint: string; steps: Step[]; add?: () => void }[];
};

/** Turns the drawing into lists that read from top to bottom. */
export function chains(app: App, a: Graph, cards: Card[]) {
  const seen = new Set<string>(),
    by = new Map(a.nodes.map((n, i) => [n.id, { n, c: cards[i] }])),
    next = (id: string, p: string | number) => a.edges.find((e) => e.a === id && e.p === p && by.has(e.b))?.b,
    adding = (id: string, p: string | number) => () => app.setState({ bs: 'add', nid: id, bp: p });
  const walk = (start?: string): Step[] => {
    const out: Step[] = [];
    for (let id = start; id !== undefined;) {
      const { n, c } = by.get(id)!,
        again = seen.has(id),
        ports = portsOf(n.k),
        here = id;
      seen.add(id);
      out.push({
        id: (again ? 'again-' : '') + id,
        again,
        name: c.name,
        sub: c.sub,
        subInk: c.subInk,
        icon: c.icon,
        tint: c.tint,
        ink: c.ink,
        line: c.line,
        right: c.hasCnt ? c.cnt : c.hasC ? c.cT : '',
        open: () => app.setState({ nid: here, side: 'block', bs: 'block' }),
        add: !again && ports.length === 1 ? adding(here, ports[0]) : undefined,
        ways:
          again || ports.length === 1
            ? []
            : ports.map((p) => {
                const steps = walk(next(here, p));
                return {
                  name: { y: 'If yes', n: 'If no', a: 'Version A', b: 'Version B' }[p as string] || String(p),
                  tint: p === 'y' || p === 'a' ? '#CDF1DF' : '#E7E3F0',
                  steps,
                  // Inside a path every step has its own button. An empty path needs one too.
                  add: steps.length ? undefined : adding(here, p),
                };
              }),
      });
      id = again || ports.length > 1 ? undefined : next(here, ports[0]);
    }
    return out;
  };
  const into = new Set(a.edges.filter((e) => by.has(e.a)).map((e) => e.b)),
    roots = a.nodes.filter((n) => !into.has(n.id)),
    starts = roots.filter((n) => K[n.k].g === 0),
    rest = roots.filter((n) => K[n.k].g !== 0);
  return [
    ...starts.map((n) => ({ loose: false, steps: walk(n.id) })),
    ...rest.map((n, i) => ({ loose: i === 0, steps: walk(n.id) })),
  ];
}

export interface PhoneVM {
  chains: ReturnType<typeof chains>;
  blank: boolean;
  plays: { name: string; text: string; use: () => void }[];
  first: () => void;
  assistant: () => void;
  check: () => void;
  checks: number;
  undo: () => void;
  noUndo: boolean;
  costText: string;
  costMore: string;
}
