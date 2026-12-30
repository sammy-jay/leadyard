import { about } from '../../server/site.ts';
import { Landing } from '../../src/site/Landing';

export const metadata = about('/');
export default function Page() {
  return <Landing />;
}
