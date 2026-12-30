import type { App } from '../App';

type Mode = 'signup' | 'login' | 'forgot' | 'reset' | 'invite' | 'code' | 'verify';
type Art = 'ghost' | 'key' | 'letter';
const TEXT: Record<Mode, { title: string; sub: string; btn: string; art: Art; path: string }> = {
  signup: {
    title: 'Create your account',
    sub: 'Start with 200 free credits. No card needed.',
    btn: 'Create account',
    art: 'ghost',
    path: '/auth/signup',
  },
  login: { title: 'Welcome back', sub: 'Your leads have been busy.', btn: 'Log in', art: 'ghost', path: '/auth/login' },
  forgot: {
    title: 'Lost your key?',
    sub: 'Tell us your email and we will send a link to set a new password.',
    btn: 'Send the link',
    art: 'key',
    path: '/auth/forgot',
  },
  reset: {
    title: 'Choose a new password',
    sub: 'You will be logged in on this device.',
    btn: 'Save and log in',
    art: 'key',
    path: '/auth/reset',
  },
  verify: {
    title: 'Check your email',
    sub: 'We sent you a six-digit code. Type it here so we know the address is yours.',
    btn: 'Continue',
    art: 'letter',
    path: '/auth/verify',
  },
  invite: { title: 'Join your team', sub: '', btn: 'Join', art: 'ghost', path: '/auth/invite' },
  code: {
    title: 'One more step',
    sub: 'Type the 6 numbers from your authenticator app.',
    btn: 'Continue',
    art: 'ghost',
    path: '/auth/code',
  },
};
interface Link {
  name: string;
  href?: string;
  go?: () => void;
  pad?: boolean;
}
export function auth(app: App) {
  const s = app.state,
    mode: Mode = s.auth,
    t = TEXT[mode],
    /** What the server says about the code it sent. Without email set up, a test server hands the code over. */
    sentNote = (r: { code?: string; saved?: boolean; failed?: boolean }) =>
      r.code
        ? 'Email is not set up here yet, so nothing was sent. Your code is ' + r.code + '.'
        : r.failed
          ? 'We could not send the email. Check the address, then press “Send it again”.'
          : r.saved
            ? 'Email is not set up on this server. The code was written to the data/outbox folder.'
            : '',
    waitForCode = (r: any) =>
      app.setState({ busy: false, auth: 'verify', asked: r.verify, email: r.verify, pass: '', code: '', note: sentNote(r) });
  const submit = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (s.busy) return;
    app.setState({ busy: true });
    try {
      const r = await app.api('POST', t.path, {
        email: s.email,
        pass: s.pass,
        ...(mode === 'reset' || mode === 'invite' ? { token: s.token } : {}),
        ...(mode === 'code' || mode === 'verify' ? { code: s.code } : {}),
      });
      if (mode === 'forgot')
        return app.setState({
          busy: false,
          sent: r.saved
            ? ['Email is not set up here.', 'If that email has an account, the link was written to the data/outbox folder.']
            : ['Check your inbox.', 'If that email has an account, the link is on its way. It works for one hour.'],
        });
      if (r.verify) return waitForCode(r);
      if (r.two) return app.setState({ busy: false, auth: 'code', pass: '', code: '' });
      if (mode === 'reset' || mode === 'invite') history.replaceState(null, '', '/home');
      await app.boot();
    } catch (x) {
      app.setState({ busy: false });
      app.fail(x);
    }
  };
  const again = async () => {
      if (s.busy) return;
      app.setState({ busy: true });
      try {
        const r = await app.api('POST', '/auth/verify/again');
        app.setState({ note: sentNote(r), code: '', sentAgain: !r.failed });
      } catch (x) {
        app.fail(x);
      }
      app.setState({ busy: false });
    },
    leave = () => {
      if (mode === 'code') void app.api('POST', '/auth/logout').catch(() => {});
      history.replaceState(null, '', '/login');
      app.setState({ auth: 'login', pass: '', code: '' });
    },
    links: Record<Mode, Link[]> = {
      signup: [],
      login: [
        { name: 'Forgot your password?', href: '/reset' },
        { name: 'Create an account', href: '/signup' },
      ],
      forgot: [{ name: 'Back to log in', href: '/login' }],
      verify: [
        { name: s.sentAgain ? 'Sent again' : 'Send it again', go: () => void again() },
        { name: 'Change email', href: '/signup', pad: true },
      ],
      reset: [{ name: 'Back to log in', go: leave }],
      invite: [{ name: 'Back to log in', go: leave }],
      code: [{ name: 'Back to log in', go: leave }],
    };
  const old = mode === 'login' || (mode === 'invite' && s.known);
  return {
    title: t.title,
    sub:
      mode === 'invite'
        ? 'Join ' + (s.inviteBiz || 'your team') + ' as ' + s.email + (s.known ? '. Use your existing password.' : '.')
        : (mode === 'verify' && s.note) || t.sub,
    art: t.art,
    btn: s.busy ? 'One moment…' : t.btn,
    busy: !!s.busy,
    submit,
    sent: (mode === 'forgot' ? s.sent : null) as [string, string] | null,
    again: () => app.setState({ sent: null, email: '' }),
    google: mode === 'login' || mode === 'invite',
    goGoogle: () => {
      location.href = '/auth/google?' + new URLSearchParams(mode === 'invite' ? { invite: s.token } : { from: mode });
    },
    hasEmail: mode === 'signup' || mode === 'login' || mode === 'forgot',
    email: s.email as string,
    setEmail: (e: any) => app.setState({ email: e.target.value }),
    hasPass: mode === 'login' || mode === 'reset' || mode === 'invite',
    passName: mode === 'reset' ? 'New password' : 'Password',
    pass: s.pass as string,
    setPass: (e: any) => app.setState({ pass: e.target.value }),
    passHint: old ? '' : 'At least 8 characters',
    passAuto: old ? 'current-password' : 'new-password',
    hasCode: mode === 'code' || mode === 'verify',
    codeMax: mode === 'code' ? 7 : 6,
    code: s.code as string,
    setCode: (e: any) => app.setState({ code: e.target.value }),
    links: links[mode],
  };
}
export type AuthVM = ReturnType<typeof auth>;
