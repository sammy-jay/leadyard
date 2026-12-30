import React from 'react';
import type { App } from './App';
import { auth } from './models/auth';
import { automations } from './models/automations';
import { builder } from './models/builder';
import { credits } from './models/credits';
import { deals } from './models/deals';
import { enrich } from './models/enrich';
import { find } from './models/find';
import { home } from './models/home';
import { inbox } from './models/inbox';
import { leads } from './models/leads';
import { reports } from './models/reports';
import { settings } from './models/settings';
import { setup } from './models/setup';
import { signals } from './models/signals';
import { tasks } from './models/tasks';
import { Auth } from './views/Auth';
import { Automations } from './views/Automations';
import { Builder } from './views/Builder';
import { Credits } from './views/Credits';
import { Deals } from './views/Deals';
import { Enrich } from './views/Enrich';
import { Enter } from './views/Enter';
import { Find } from './views/Find';
import { Home } from './views/Home';
import { Inbox } from './views/Inbox';
import { Leads } from './views/Leads';
import { Reports } from './views/Reports';
import { Settings } from './views/Settings';
import { Setup } from './views/Setup';
import { Signals } from './views/Signals';
import { Tasks } from './views/Tasks';

/** Draws the current screen. Only the model behind it is worked out. */
export function screens(app: App): React.ReactNode {
  switch (app.state.view) {
    case 'signup':
      return app.state.auth === 'signup' ? <Auth vm={auth(app)} /> : <Enter vm={auth(app)} />;
    case 'setup':
      return <Setup vm={setup(app)} />;
    case 'find':
      return <Find vm={find(app)} />;
    case 'lists':
      return <Leads vm={leads(app)} />;
    case 'signals':
      return <Signals vm={signals(app)} />;
    case 'enrich':
      return <Enrich vm={enrich(app)} />;
    case 'inbox':
      return <Inbox vm={inbox(app)} />;
    case 'tasks':
      return <Tasks vm={tasks(app)} />;
    case 'autos':
      return <Automations vm={automations(app)} />;
    case 'build':
      return app.auto() ? <Builder vm={builder(app)} /> : <Automations vm={automations(app)} />;
    case 'deals':
      return <Deals vm={deals(app)} />;
    case 'reports':
      return <Reports vm={reports(app)} />;
    case 'credits':
      return <Credits vm={credits(app)} />;
    case 'settings':
      return <Settings vm={settings(app)} />;
    default:
      return <Home vm={home(app)} />;
  }
}
