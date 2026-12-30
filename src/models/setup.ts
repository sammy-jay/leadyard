import type { App } from '../App';
import { ctx, icpPicks } from './ctx';
import { IC } from '../../shared/blocks.ts';
import { APPS, INDS, readSearch } from '../../shared/leads.ts';

export function setup(app: App) {
  const { s, set, appRow } = ctx(app);
  /** Until setup is done, the signature follows the name and the business. */
  const who = (o: { name?: string; biz?: string }) => {
      const { name, biz } = { ...s.cfg, ...o };
      app.save({ cfg: { ...o, sign: [name.trim().split(' ')[0], biz.trim()].filter(Boolean).join(', ') } });
    },
    /** Picks the industries and cities that a description names, unless some are picked already. */
    fromWords = (text: string, over = false) => {
      const { f } = readSearch(text),
        or = (k: 'ind' | 'city') => (over || !s.icp[k].length ? f[k]?.in || s.icp[k] : s.icp[k]);
      return { ...s.icp, ind: or('ind'), city: or('city') };
    };
  return {
    ...icpPicks(app, [...INDS, 'Fintech', 'E-commerce', 'Health', 'Beauty']),
    stepNo: s.step as number,
    step1: s.step === 1,
    step2: s.step === 2,
    step3: s.step === 3,
    name: s.cfg.name as string,
    biz: s.cfg.biz as string,
    setName: (e: any) => who({ name: e.target.value }),
    setBiz: (e: any) => who({ biz: e.target.value }),
    sell: s.sell as string,
    ideal: s.ideal as string,
    setSell: (e: any) => app.save({ sell: e.target.value }),
    setIdeal: (e: any) => app.save({ ideal: e.target.value }),
    apps4: APPS.slice(0, 4).map(appRow),
    goals: [
      ['Find new leads', 'Search people, companies, local businesses, social accounts and websites.', IC.find],
      ['Automate my follow-up', 'Reply, remind and book on email, WhatsApp, TikTok and phone.', IC.autos],
    ].map((g, i) => ({
      name: g[0],
      text: g[1],
      icon: g[2],
      on: s.goal === i,
      line: s.goal === i ? '#1B1726' : '#DCE0E7',
      bg: s.goal === i ? '#F6F4FB' : '#FFFFFF',
      pick: () => app.save({ goal: i }),
    })),
    ideals: ['Restaurants in Lagos with no website', 'Hotels in Abuja', 'Marketing directors in fintech'].map((n) => ({
      name: n,
      pick: () => app.save({ ideal: n, icp: fromWords(n, true) }),
    })),
    busy: false,
    backText: s.step > 1 ? 'Back' : 'Sign out',
    back: () => {
      if (s.step > 1) return set({ step: s.step - 1 });
      app.flushAll();
      void app.api('POST', '/auth/logout').finally(() => app.setState({ view: 'signup', auth: 'signup', email: '', pass: '' }));
    },
    nextText: s.step < 3 ? 'Continue' : s.goal ? 'Build my first automation' : 'Go to search',
    next: () => {
      if (s.step === 1 && !s.cfg.name.trim()) return app.say('Type your name first.');
      if (s.step === 1 && !s.cfg.biz.trim()) return app.say('Type the name of your business first.');
      if (s.step === 2) {
        const icp = fromWords(s.ideal);
        app.save({ icp });
        if (!icp.ind.length || !icp.city.length)
          return app.say('Pick at least one ' + (icp.ind.length ? 'city' : 'industry') + ', so we know who suits you.');
      }
      if (s.step < 3) {
        scrollTo(0, 0);
        return set({ step: s.step + 1 });
      }
      app.save({ onboarded: true });
      if (s.goal) app.create(null, 'New automation');
      else app.go('find', { type: s.ideal.trim() && app.canFind(readSearch(s.ideal).type) ? readSearch(s.ideal).type : s.type });
    },
  };
}
export type SetupVM = ReturnType<typeof setup>;
