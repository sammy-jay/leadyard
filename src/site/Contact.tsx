'use client';
import React from 'react';
import Link from 'next/link';
import { api } from '../api';
import { Done, Field, Problem, Talk, big, useForm } from './Talk';
import type { Site } from '../../server/site.ts';

const TOPICS = ['Help with my account', 'Plans and credits', 'A demo for my team', 'Something is broken'];
const facts = (site: Site): [string, React.ReactNode][] => [
  ['Email', site.email ? <a href={'mailto:' + site.email}>{site.email}</a> : '[YOUR EMAIL]'],
  ['WhatsApp', site.phone ? <a href={'https://wa.me/' + site.phone.replace(/\D/g, '')}>{site.phone}</a> : '[YOUR NUMBER]'],
  ['Hours', (site.hours || '[YOUR HOURS]') + ', Lagos time'],
  ['Do not want to be contacted by our customers?', <Link href="/remove-me">Remove your details</Link>],
];
export function Contact({ site }: { site: Site }) {
  const f = useForm({ name: '', email: '', topic: TOPICS[0], text: '' }, async (v) => {
    await api('POST', '/contact', v);
  });
  return (
    <Talk
      top="#FF9B7A"
      title="Talk to a person"
      lead="Questions about your account, a bigger plan, or something that broke. A person reads every message."
      facts={facts(site)}
    >
      {f.ok ? (
        <Done
          title="Got it, thank you"
          text={`We will answer by email within ${site.reply || '[YOUR REPLY TIME]'}.`}
          again="Send another"
          more={f.again}
        />
      ) : (
        <form onSubmit={f.submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Field name="Your name">
            <input className="i" type="text" autoComplete="name" maxLength={200} style={big} {...f.text('name')} />
          </Field>
          <Field name="Email">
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
          <Field name="What is it about?">
            <select className="i" style={big} {...f.text('topic')}>
              {TOPICS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field name="Your message">
            <textarea
              className="i"
              rows={5}
              maxLength={8000}
              style={{ resize: 'vertical', fontSize: '17px' }}
              {...f.text('text')}
            />
          </Field>
          <Problem text={f.err} />
          <button type="submit" className="b p x" disabled={f.busy} style={{ alignSelf: 'flex-start' }}>
            {f.busy ? 'Sending…' : 'Send message'}
          </button>
        </form>
      )}
    </Talk>
  );
}
