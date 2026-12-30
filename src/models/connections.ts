// Connecting outside accounts. Every app can also run in test mode, where messages are recorded and never delivered.
import type { App } from '../App';
import type { Field } from '../Dialog';
import { APPS } from '../../shared/leads.ts';

const HELP: Record<string, { text: string; fields: Field[] }> = {
  gm: {
    text: 'Use an app password, not your normal one. In Gmail you create it under Google Account, Security, App passwords. Leadyard sends from this address and only reads replies from leads you saved.',
    fields: [
      { k: 'user', name: 'Email address', type: 'email' },
      { k: 'pass', name: 'App password', type: 'password' },
      { k: 'host', name: 'Sending server (SMTP)', optional: true, hint: 'Gmail and Outlook are filled in for you.' },
      { k: 'imap', name: 'Reading server (IMAP)', optional: true },
    ],
  },
  wa: {
    text: 'From your app in Meta for Developers, under WhatsApp, API setup.',
    fields: [
      { k: 'phoneId', name: 'Phone number ID' },
      { k: 'token', name: 'Permanent access token', type: 'password' },
      {
        k: 'template',
        name: 'Approved template name',
        optional: true,
        hint: 'Needed to write to someone more than 24 hours after their last message. It must have one text field.',
      },
      { k: 'notify', name: 'Your own WhatsApp number', optional: true, hint: 'For alerts to you.' },
    ],
  },
  tt: {
    text: 'Needs a TikTok Business account with access to the Business Messaging API.',
    fields: [
      { k: 'businessId', name: 'Business ID' },
      { k: 'token', name: 'Access token', type: 'password' },
    ],
  },
  ig: {
    text: 'Needs a professional Instagram account and a token with permission to manage messages.',
    fields: [{ k: 'token', name: 'Access token', type: 'password' }],
  },
  ph: {
    text: 'Calls are made through Vapi. You find both values in the Vapi dashboard.',
    fields: [
      { k: 'key', name: 'Vapi private key', type: 'password' },
      { k: 'phoneId', name: 'Phone number ID' },
    ],
  },
  ap: {
    text: 'We send every new lead to this address as JSON.',
    fields: [
      { k: 'url', name: 'Your web address', type: 'url' },
      { k: 'key', name: 'Your key', optional: true, hint: 'We send it as a Bearer token.' },
    ],
  },
};
const HOOK: Record<string, string> = { wa: 'whatsapp', ig: 'instagram', tt: 'tiktok', ph: 'vapi' };

export function connect(app: App, id: string) {
  const s = app.state,
    name = APPS.find((a) => a[0] === id)![1],
    google = s.server.google && ['gm', 'ca', 'gs'].includes(id),
    h = HELP[id];
  if (s.user.role !== 'Owner') return app.say('Only the owner can connect apps.');
  const post = async (body: unknown) => {
    try {
      await app.api('POST', '/app/conns/' + id, body);
      app.refresh(['conn', 'autos']);
      return true;
    } catch (e) {
      return (e as Error).message;
    }
  };
  const test = async () => {
    const r = await post({ mode: 'test' });
    if (r === true) {
      app.close();
      app.say(name + ' is in test mode. Nothing is really sent.');
    } else app.say(r);
  };
  const withGoogle = {
      name: 'Continue with Google',
      go: () => {
        location.href = '/auth/google/connect/' + id;
      },
    },
    more = [
      ...(google && id !== 'gs' ? [withGoogle] : []),
      ...(s.server.testMode ? [{ name: 'Use test mode', go: () => void test() }] : []),
    ];
  if (id === 'gs' && google)
    return app.dialog({
      title: 'Connect ' + name,
      text: 'Paste the address of the sheet you want us to add rows to.',
      fields: [{ k: 'sheet', name: 'Sheet address' }],
      yes: 'Continue with Google',
      more,
      go: (v) => {
        const m = v.sheet.match(/\/d\/([\w-]+)/) || v.sheet.match(/^([\w-]{20,})$/);
        if (!m) return 'That does not look like a Google Sheets address.';
        location.href = '/auth/google/connect/gs?sheet=' + m[1];
      },
    });
  if (!h)
    return app.dialog({
      title: 'Connect ' + name,
      text: google
        ? 'Google will ask you to allow access.'
        : 'This server has no Google keys yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to connect it for real.' +
          (s.server.testMode ? ' Until then you can try it in test mode.' : ''),
      more,
    });
  app.dialog({
    title: 'Connect ' + name,
    text:
      h.text +
      (HOOK[id] ? '\n\nTo receive messages, set this as the webhook address there: ' + s.server.url + '/hooks/' + HOOK[id] : ''),
    fields: h.fields,
    yes: 'Connect',
    more,
    go: async (v) => {
      const r = await post({ mode: 'live', config: v });
      if (r !== true) return r;
      app.say(name + ' connected');
    },
  });
}
/** In test mode there is no customer, so this lets you play one. */
function pretend(app: App, id: string, ch: string) {
  const social = ch === 'TikTok' || ch === 'Instagram';
  app.dialog({
    title: 'Pretend to be a customer',
    text: 'This arrives in your inbox as a ' + ch + ' message and starts matching automations.',
    fields: [
      { k: 'who', name: 'Who is writing', val: social ? '@test.customer' : 'Test Customer' },
      { k: 'text', name: 'Message', val: 'How much is it?' },
    ],
    yes: 'Send',
    no: 'Close',
    more: [
      {
        name: 'Disconnect',
        go: () => {
          app.close();
          off(app, id);
        },
      },
    ],
    go: async (v) => {
      const lead = app.state.leads.find((l: any) => l.name.toLowerCase() === v.who.trim().toLowerCase());
      try {
        await app.api('POST', '/app/test/inbound', {
          ch,
          name: v.who,
          text: v.text,
          addr: lead ? lead.name : v.who.trim().toLowerCase().replace(/\s+/g, '.') + (ch === 'Email' ? '@test.example' : ''),
          prospect: lead?.id,
        });
      } catch (e) {
        return (e as Error).message;
      }
      app.say('Message received. Look in your inbox.');
    },
  });
}
const off = (app: App, id: string) => {
  const name = APPS.find((a) => a[0] === id)![1];
  void app.send('DELETE', '/conns/' + id, {}, ['conn']).then((r) => r && app.say(name + ' disconnected'));
};
const CH: Record<string, string> = { gm: 'Email', wa: 'WhatsApp', tt: 'TikTok', ig: 'Instagram' };
export function appRow(app: App, a: string[]) {
  const mode = app.state.conn[a[0]],
    on = !!mode,
    info = app.state.connInfo[a[0]],
    live = mode === 'live',
    bad = live && info?.error;
  return {
    name: a[1],
    use: a[3],
    rule: bad ? 'Problem: ' + info.error : a[4],
    state: !on ? 'Not connected' : bad ? 'Needs a fix' : live ? 'Connected' : 'Test mode',
    tone: !on ? '#5A6272' : live && !bad ? '#08683E' : '#855000',
    btn: !on ? 'Connect' : live || !CH[a[0]] ? 'Disconnect' : 'Try it',
    cls: on ? 'b' : 'b p',
    flip: () => (!on ? connect(app, a[0]) : live || !CH[a[0]] ? off(app, a[0]) : pretend(app, a[0], CH[a[0]])),
  };
}
