import type { Metadata } from 'next';
import { Workspace } from '../../src/Workspace';

export const metadata: Metadata = { robots: { index: false } };
/** One running app for all of its screens, so moving between them is instant and nothing typed is lost. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Workspace />
      {children}
    </>
  );
}
