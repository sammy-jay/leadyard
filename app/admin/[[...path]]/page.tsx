import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Admin } from '../../../src/admin/Admin';
import { ADMIN } from '../../../shared/pages.ts';

type Props = { params: Promise<{ path?: string[] }> };
const known = (p: string[] = []) => Object.hasOwn(ADMIN, p[0] || '') && p.length <= (p[0] === 'customers' ? 2 : 1);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path } = await params;
  return { title: known(path) ? 'Admin: ' + ADMIN[path?.[0] || ''] : 'Page not found', robots: { index: false, follow: false } };
}
/** The pages of the platform's owner. The server decides who sees anything: see server/admin.ts. */
export default async function Page({ params }: Props) {
  if (!known((await params).path)) notFound();
  return <Admin />;
}
