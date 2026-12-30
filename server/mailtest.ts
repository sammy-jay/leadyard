// npm run mail:test -- you@your-domain.com : checks the email settings and sends one message.
import { mailProblem, sender, systemMail } from './mail.ts';
import { env } from './env.ts';

const to = process.argv[2];
if (!to?.includes('@')) {
  console.log('Say where to send it: npm run mail:test -- you@your-domain.com');
  process.exit(1);
}
const bad = await mailProblem();
if (bad) {
  console.log(bad);
  process.exit(1);
}
const ok = await systemMail(
  to,
  'Your Leadyard email works',
  'If you can read this, Leadyard can send codes, invites and alerts.',
  {
    link: ['Open Leadyard', env.url],
    note: 'Check that this did not land in spam. If it did, ask your provider how to set up SPF and DKIM for your domain.',
    now: true,
  },
);
console.log(ok ? `Sent to ${to} from ${sender()}.` : 'It was not sent. The reason is above.');
process.exit(ok ? 0 : 1);
