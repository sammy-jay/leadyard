import type { App } from '../App';
import { ctx, links } from './ctx';
import { connect } from './connections';
import { chains } from './steps';
import type { PhoneVM } from './steps';
import { DEF, GROUPS, IC, K, PLAYS, TONE, portsOf, subLine, tidy, tipsOf } from '../../shared/blocks.ts';
import { num, plural } from '../../shared/leads.ts';
import type { Row } from '../../shared/leads.ts';
import { ago } from '../format';

export function builder(app: App) {
  const { s, set, go, listNames } = ctx(app);
  const a = app.auto();
  if (!a) throw new Error('No automation is open');
  const iss = app.issues(a),
    sn = a.nodes.find((n) => n.id === s.nid),
    by = Object.fromEntries(a.nodes.map((n) => [n.id, n])),
    cnt: Record<string, number> = a.prog + a.done ? a.hits : {},
    px = (n, p) => n.x + (p === 'y' || p === 'a' ? 50 : p === 'n' || p === 'b' ? 180 : 115),
    wire = (x1, y1, x2, y2) => {
      const m = Math.max(22, (y2 - y1) / 2);
      return 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + (y1 + m) + ' ' + x2 + ' ' + (y2 - m) + ' ' + x2 + ' ' + y2;
    };
  const E = a.edges
      .filter((e) => by[e.a] && by[e.b])
      .map((e) => ({
        ...e,
        d: wire(px(by[e.a], e.p), by[e.a].y + 64, by[e.b].x + 115, by[e.b].y),
        mx: (px(by[e.a], e.p) + by[e.b].x + 115) / 2,
        my: (by[e.a].y + 64 + by[e.b].y) / 2,
      })),
    t = s.test,
    passed = t ? t.ids.slice(0, t.i) : [],
    d = s.drag,
    rel = (e) => {
      if (e.currentTarget.hasPointerCapture && e.currentTarget.hasPointerCapture(e.pointerId))
        e.currentTarget.releasePointerCapture(e.pointerId);
    };
  const done = {
      email: 'Email would be sent',
      wa: 'WhatsApp would be sent',
      tt: 'TikTok reply would be sent',
      ig: 'Instagram reply would be sent',
      call: 'Agent would call',
      wait: 'Skipped for this test',
      cond: 'Answered yes',
      ab: 'Went to version A',
      gate: 'Approved for this test',
      save: 'Status changed',
      sheet: 'Row added',
      hook: 'Data sent',
      notify: 'You were notified',
      aiw: 'Text written',
      aic: 'Reply understood',
      find: 'Found a sample lead',
      enrich: 'Email found',
      research: 'Notes written',
      score: 'Scored 84',
      task: 'Task created',
      deal: 'Deal opened',
      book: 'Times offered',
    },
    kq = s.kq.trim().toLowerCase(),
    R = { from: '08:00', to: '17:00', cap: '50', stop: true, budget: '200', wk: true, ...(a.rules || {}) },
    setR = (o: Row) => app.edit(() => ({ rules: { ...R, ...o } })),
    cost = app.costs(a);
  const runs: Row[] = s.runs[a.id] || [],
    ink: Record<string, string> = {
      Replied: '#08683E',
      'In progress': '#1F49D6',
      Waiting: '#855000',
      'Waiting for you': '#855000',
    };
  const tips = tipsOf(a);
  const vm = {
    ...links(app),
    aName: a.name,
    setAName: (e) => app.edit(() => ({ name: e.target.value })),
    aState: a.on ? (iss.length ? 'Needs a fix' : 'Running') : 'Off',
    aTone: a.on ? (iss.length ? '#855000' : '#08683E') : '#5A6272',
    turnText: a.on ? 'Turn off' : 'Turn on',
    noTest: !a.nodes.length,
    test: () => {
      if (a.nodes.some((n) => K[n.k].g === 0)) set({ bs: 'block', side: 'block' });
      app.runTest();
    },
    turn: () => {
      if (!a.on && iss.length) {
        set({ nid: iss[0].id || s.nid, side: 'check', bs: 'block' });
        app.say(iss[0].text + ' first.');
        return;
      }
      void app
        .live2(a, !a.on)
        .then((ok) => ok && app.say(a.on ? 'Turned off' : 'Running. Up to ' + plural(cost, 'credit') + ' for each lead.'));
    },
    bts: [
      ['b', 'Build'],
      ['r', 'Runs'],
      ['s', 'Rules'],
    ].map(([k, n]) => ({
      name: n,
      on: s.bt === k,
      bg: s.bt === k ? '#FFFFFF' : 'transparent',
      w: s.bt === k ? 600 : 500,
      pick: () => set({ bt: k }),
    })),
    bB: s.bt === 'b',
    bR: s.bt === 'r',
    bS: s.bt === 's',
    kq: s.kq,
    setKq: (e) => set({ kq: e.target.value }),
    palette: GROUPS.map((name, g) => ({
      name,
      items: Object.keys(K)
        .filter((k) => K[k].g === g && (!kq || K[k].name.toLowerCase().includes(kq)))
        .map((k) => ({
          name: K[k].name,
          icon: K[k].icon,
          tint: TONE[g][0],
          ink: TONE[g][1],
          c: K[k].c || '',
          aria: K[k].name + (K[k].c ? ', ' + plural(K[k].c, 'credit') : ''),
          grab: (e) => {
            if (e.pointerType === 'touch') return;
            rel(e);
            set({ drag: { t: 'new', k } });
          },
          add: () => {
            if (s.bs === 'add') {
              set({ bs: 'block', side: 'block' });
              if (sn && K[k].g !== 0) return app.insert(k, sn, null, s.bp);
            }
            const last = sn || a.nodes[a.nodes.length - 1];
            if (!last) app.addNode(k, 174, 24);
            else {
              let y = last.y + 108;
              const taken = (yy) => a.nodes.some((n) => Math.abs(n.x - last.x) < 200 && Math.abs(n.y - yy) < 80);
              while (taken(y)) y += 108;
              app.addNode(k, last.x, y, last.id);
            }
          },
        })),
    })).filter((g) => g.items.length),
    cvP: 100 / s.zoom + '%',
    cvW: Math.max(560, ...a.nodes.map((n) => n.x + 250)) + 'px',
    cvH: Math.max(640, ...a.nodes.map((n) => n.y + 130)) + 'px',
    zoom: s.zoom,
    zText: Math.round(s.zoom * 100) + '%',
    zIn: () => set({ zoom: Math.min(1.4, +(s.zoom + 0.1).toFixed(1)) }),
    zOut: () => set({ zoom: Math.max(0.5, +(s.zoom - 0.1).toFixed(1)) }),
    arrange: () => {
      app.snap();
      app.edit((x) => tidy(x));
    },
    undo: () => {
      const h = s.hist[s.hist.length - 1];
      if (h) {
        app.edit(() => h);
        set({ hist: s.hist.slice(0, -1), nid: null });
      }
    },
    noUndo: !s.hist.length,
    wires: E.map((e) => e.d).join(' ') || 'M0 0',
    hot:
      E.filter((e) => passed.includes(e.a) && passed.includes(e.b))
        .map((e) => e.d)
        .join(' ') || 'M0 0',
    loose: d && d.t === 'link' && d.x !== undefined && by[d.a] ? wire(px(by[d.a], d.p), by[d.a].y + 64, d.x, d.y) : 'M0 0',
    nodes: [
      ...a.nodes,
      ...(d && d.t === 'new' && d.in ? [{ id: 'ghost', k: d.k, x: d.x - 115, y: d.y - 32, v: DEF[d.k] || {} }] : []),
    ].map((n) => {
      const k = K[n.k],
        off = k.app && !s.conn[k.app],
        two = portsOf(n.k).length > 1;
      return {
        name: k.name,
        icon: k.icon,
        tint: TONE[k.g][0],
        ink: TONE[k.g][1],
        c: k.c || '',
        hasC: !!k.c,
        cT: plural(k.c || 0, 'credit'),
        cnt: cnt[n.id] !== undefined ? num(cnt[n.id]) : '',
        hasCnt: cnt[n.id] !== undefined,
        sub: off ? 'Needs a connection' : subLine(n),
        subInk: off ? '#855000' : '#5A6272',
        px: n.x + 'px',
        py: n.y + 'px',
        on: n.id === s.nid,
        line: passed.includes(n.id) ? '#08683E' : n.id === s.nid ? '#1B1726' : off ? '#D99A2B' : '#D3D8E2',
        two,
        l1: n.k === 'ab' ? 'A' : 'Yes',
        l2: n.k === 'ab' ? 'B' : 'No',
        pick: () => set({ nid: n.id, side: 'block' }),
        grab: (e) => {
          const p = app.pt(e);
          if (!p) return;
          rel(e);
          app.moved = false;
          set({ nid: n.id, side: 'block', drag: { t: 'node', id: n.id, dx: p.x - n.x, dy: p.y - n.y } });
        },
        ports: portsOf(n.k).map((q) => ({
          x: px({ x: 0 }, q) + 'px',
          aria: 'Connect from ' + k.name + (q ? ', ' + { y: 'yes', n: 'no', a: 'version A', b: 'version B' }[q] : ''),
          grab: (e) => {
            e.stopPropagation();
            rel(e);
            set({ nid: n.id, drag: { t: 'link', a: n.id, p: q } });
          },
        })),
      };
    }),
    cuts: E.filter((e) => e.a === s.nid || e.b === s.nid).map((e) => ({
      x: e.mx + 'px',
      y: e.my + 'px',
      cut: () => {
        app.snap();
        app.edit(() => ({ edges: a.edges.filter((x) => !(x.a === e.a && x.p === e.p && x.b === e.b)) }));
      },
    })),
    move: (e) => {
      const g = app.state.drag;
      if (!g) return;
      const p = app.pt(e);
      if (!p) return;
      if (g.t === 'node') {
        if (!app.moved) {
          app.moved = true;
          app.snap();
        }
        app.edit((x) => ({
          nodes: x.nodes.map((n) =>
            n.id === g.id
              ? { ...n, x: Math.max(0, Math.round((p.x - g.dx) / 6) * 6), y: Math.max(0, Math.round((p.y - g.dy) / 6) * 6) }
              : n,
          ),
        }));
      } else set({ drag: { ...g, x: p.x, y: p.y, in: p.inside } });
    },
    up: (e) => {
      const g = app.state.drag;
      if (!g) return;
      const p = app.pt(e);
      if (g.t === 'new' && g.in && p) app.addNode(g.k, Math.round((p.x - 115) / 6) * 6, Math.round((p.y - 32) / 6) * 6);
      if (g.t === 'link' && p) {
        const h = a.nodes.find((n) => p.x > n.x - 12 && p.x < n.x + 242 && p.y > n.y - 16 && p.y < n.y + 72 && n.id !== g.a);
        if (h) app.link(g.a, g.p, h.id);
      }
      app.setState({ drag: null });
    },
    blank: !a.nodes.length && !(d && d.in),
    bplays: PLAYS.slice(0, 4).map((p) => ({ name: p.name, text: p.text, use: () => app.chatSend(p.text) })),
    costText: a.nodes.length
      ? cost
        ? 'Up to ' + plural(cost, 'credit') + ' for each lead'
        : 'Uses no credits'
      : 'No credits used yet',
    costMore:
      a.nodes.length && cost
        ? 'Your ' + num(s.credits) + ' credits cover about ' + num(Math.floor(s.credits / cost)) + ' leads'
        : '',
    sides: [
      ['block', 'Block', ''],
      ['ai', 'Assistant', ''],
      ['check', 'Checks', iss.length + tips.length || ''],
    ].map(([k, n, c]) => ({
      name: n,
      n: c,
      on: s.side === k,
      w: s.side === k ? 600 : 500,
      line: s.side === k ? '#1B1726' : 'transparent',
      pick: () => set({ side: k }),
    })),
    sheet: s.bs as string,
    closeSheet: () => set({ bs: '' }),
    sB: s.side === 'block',
    sA: s.side === 'ai',
    sC: s.side === 'check',
    chat: s.chat.map((c) => ({ text: c.text, side: c.me ? 'flex-end' : 'flex-start', bg: c.me ? '#E9E2FF' : '#F0F1F4' })),
    noChat: !s.chat.length,
    prompt: s.prompt,
    setPrompt: (e) => set({ prompt: e.target.value }),
    chatGo: (e) => {
      e.preventDefault();
      app.chatSend(s.prompt);
    },
    asks: (a.nodes.length
      ? ['Add a WhatsApp message after the wait', 'Make the email shorter', 'Make it cheaper', 'How much does this cost?']
      : [PLAYS[2].text, PLAYS[4].text]
    ).map((x) => ({ name: x, go: () => app.chatSend(x) })),
    hasIss: iss.length > 0,
    noIss: !iss.length && a.nodes.length > 0,
    issues: iss.map((x) => ({
      text: x.text,
      btn: x.app ? 'Connect' : 'Show',
      go: () => (x.app ? connect(app, x.app) : set({ nid: x.id, side: 'block' })),
    })),
    tips: tips.map(([w, b, c]) => ({ why: w, btn: b, go: () => void app.command(c).then(() => app.say('Added')) })),
    hasTips: tips.length > 0,
    hasLog: !!t,
    logTitle: t && t.i >= t.ids.length ? 'Test finished' : 'Testing',
    closeLog: () => set({ test: null }),
    log: passed
      .map((i) => by[i])
      .filter(Boolean)
      .map((n) => K[n.k].name + ': ' + (done[n.k] || 'Started with a sample lead')),
    hasSel: !!sn,
    noSel: !sn,
    sName: sn ? K[sn.k].name : '',
    sCost: sn ? (K[sn.k].c ? plural(K[sn.k].c!, 'credit') + ' for each lead' : 'No credits') : '',
    sIcon: sn ? K[sn.k].icon : IC.list,
    sTint: sn ? TONE[K[sn.k].g][0] : '#fff',
    sInk: sn ? TONE[K[sn.k].g][1] : '#000',
    sHasNote: !!(sn && (K[sn.k].note || sn.k === 'tForm')),
    sNote: !sn
      ? ''
      : sn.k === 'tForm'
        ? 'Your form: ' + s.server.formUrl + '?form=' + encodeURIComponent(sn.v.msg || 'Contact form')
        : K[sn.k].note || '',
    sDel: () => {
      app.drop([s.nid]);
      set({ bs: '' });
    },
    sCopy: () => {
      if (sn) app.insert(sn.k, sn, sn.v);
    },
    canRe: !!sn && ['email', 'wa', 'tt', 'ig', 'aiw'].includes(sn.k),
    rewrite: async () => {
      if (!sn) return;
      await app.flush('auto:' + a.id);
      await app.chain;
      const r = await app.send('POST', '/autos/' + a.id + '/rewrite', { k: sn.k, msg: sn.v.msg || '' });
      if (r) {
        app.snap();
        app.edit((x) => ({ nodes: x.nodes.map((n) => (n.id === sn.id ? { ...n, v: { ...n.v, msg: r.msg } } : n)) }));
        app.say('1 credit used');
      }
    },
    sFields: sn
      ? K[sn.k].f.map(([k, name, ty]) => {
          const val = sn.v[k] ?? '',
            sv = (x) => app.edit(() => ({ nodes: a.nodes.map((n) => (n.id === sn.id ? { ...n, v: { ...n.v, [k]: x } } : n)) })),
            os = k === 'list' ? ['Any list', ...new Set([...listNames, val].filter((x) => x && x !== 'Any list'))] : ty;
          return {
            id: sn.id + k,
            name,
            val,
            set: (e) => sv(e.target.value),
            isText: ty === 'text',
            isArea: ty === 'area',
            isOpts: Array.isArray(ty),
            opts: Array.isArray(os)
              ? os.map((o) => ({
                  name: o,
                  on: o === val,
                  line: o === val ? '#1B1726' : '#CBD1DC',
                  bg: o === val ? '#FFEFBF' : '#FFFFFF',
                  pick: () => sv(o),
                }))
              : [],
          };
        })
      : [],
    sOuts: sn
      ? portsOf(sn.k)
          .map((p) => ({
            name: { y: 'If yes, go to', n: 'If no, go to', a: 'Version A goes to', b: 'Version B goes to' }[p] || 'Then go to',
            to: a.nodes
              .filter((n) => n.id !== sn.id && K[n.k].g !== 0)
              .map((n) => {
                const on = a.edges.some((e) => e.a === sn.id && e.p === p && e.b === n.id),
                  dup = a.nodes.filter((x) => x.k === n.k).length > 1;
                return {
                  name: K[n.k].name + (dup ? ': ' + subLine(n).slice(0, 18) : ''),
                  on,
                  line: on ? '#1B1726' : '#CBD1DC',
                  bg: on ? '#FFEFBF' : '#FFFFFF',
                  pick: () =>
                    on
                      ? app.edit(() => ({ edges: a.edges.filter((e) => !(e.a === sn.id && e.p === p)) }))
                      : app.link(sn.id, p, n.id),
                };
              })
              .filter((x) => x.on || a.nodes.length < 9),
          }))
          .filter((o) => o.to.length)
      : [],
    noRuns: !runs.length,
    anyRuns: runs.length > 0,
    runs: runs.map((r) => ({
      ...app.av(r.name),
      name: r.name,
      at: ago(r.at, { clock: true }),
      step: r.step,
      res: r.res,
      tone: ink[r.res] || '#414959',
      c: r.c,
    })),
    rTot: [
      ['Leads in', a.done + a.prog],
      ['In progress', a.prog],
      ['Replied', a.rep],
      ['Credits used', a.used],
    ].map(([k, n]) => ({ k: k as string, n: num(n as number) })),
    R,
    setFrom: (e) => setR({ from: e.target.value }),
    setTo: (e) => setR({ to: e.target.value }),
    setCap: (e) => setR({ cap: e.target.value }),
    setBud: (e) => setR({ budget: e.target.value }),
    swS: () => setR({ stop: !R.stop }),
    swW: () => setR({ wk: !R.wk }),
    stopT: R.stop ? '#1B1726' : '#8B94A5',
    stopJ: R.stop ? 'flex-end' : 'flex-start',
    wkT: R.wk ? '#1B1726' : '#8B94A5',
    wkJ: R.wk ? 'flex-end' : 'flex-start',
  };
  const phone: PhoneVM = {
    chains: chains(app, a, vm.nodes),
    blank: !a.nodes.length,
    plays: vm.bplays,
    first: () => set({ bs: 'add', nid: null }),
    assistant: () => set({ bs: 'block', side: 'ai' }),
    check: () => set({ bs: 'block', side: 'check' }),
    checks: iss.length + tips.length,
    undo: vm.undo,
    noUndo: vm.noUndo,
    costText: vm.costText,
    costMore: vm.costMore,
  };
  return { ...vm, phone };
}
export type BuilderVM = ReturnType<typeof builder>;
