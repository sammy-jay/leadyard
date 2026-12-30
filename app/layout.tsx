import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import { address } from '../server/site.ts';
import '../src/app.css';
import '../src/phone.css';

export const generateMetadata = (): Metadata => ({
  metadataBase: new URL(address()),
  title: { default: 'Leadyard', template: '%s' },
});
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1b1726',
};
export default async function Layout({ children }: { children: React.ReactNode }) {
  // Pages are made for each request: the security header needs a fresh number, and company details come from the settings.
  await connection();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
