'use client';
import React from 'react';
import { api } from '../api';
import { Done, Field, Problem, Talk, big, useForm } from './Talk';
import type { Site } from '../../server/site.ts';

const FACTS: [string, React.ReactNode][] = [
  ['What gets deleted', 'Your name, contact details, score and any notes our AI wrote about you.'],
  ['What we keep', 'A scrambled version of your email or number, only so we can block it in future.'],
  ['Do I need an account?', 'No. It is free, and you do not have to give a reason.'],
];
export function RemoveMe({ site }: { site: Site }) {
  const [saved, setSaved] = React.useState(false),
    f = useForm({ what: '', name: '', email: '', mine: false }, async (v) => {
      const r = await api('POST', '/remove', v);
      if (r.failed) return 'We could not send the confirmation email. Check the address, or try again in a few minutes.';
      setSaved(r.saved);
    });
  return (
    <Talk
      top="#C3B1FF"
      title="Take me off Leadyard"
      lead="If one of our customers found you here and you would rather not be, we will delete your details and block them from coming back."
      facts={FACTS}
    >
      {f.ok ? (
        <Done
          title="Request received"
          text={
            saved
              ? 'Email is not set up on this server, so the confirmation was written to the data/outbox folder. Open the link in it to finish.'
              : `We sent you an email to confirm it is you. Once you confirm, we delete the record within ${site.deadline || '[YOUR DEADLINE]'}.`
          }
          again="Remove another"
          more={f.again}
        />
      ) : (
        <form onSubmit={f.submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Field name="Email or phone number to remove">
            <input className="i" type="text" maxLength={200} style={big} {...f.text('what')} />
          </Field>
          <Field name="Your name or business, so we find the right record">
            <input className="i" type="text" autoComplete="name" maxLength={200} style={big} {...f.text('name')} />
          </Field>
          <Field name="Where to send the confirmation">
            <input
              className="i"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              maxLength={200}
              style={big}
              {...f.text('email')}
            />
          </Field>
          <label style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
            <input
              type="checkbox"
              className="k"
              checked={f.v.mine}
              onChange={(e) => f.set({ mine: e.target.checked })}
              style={{ marginTop: '5px' }}
            />
            These details are mine, or I am allowed to ask for them.
          </label>
          <Problem text={f.err} />
          <button type="submit" className="b p x" disabled={f.busy} style={{ alignSelf: 'flex-start' }}>
            {f.busy ? 'Sending…' : 'Remove my details'}
          </button>
        </form>
      )}
    </Talk>
  );
}
