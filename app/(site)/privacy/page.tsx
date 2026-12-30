import { about, facts } from '../../../server/site.ts';
import { Privacy } from '../../../src/site/Legal';

export const metadata = about('/privacy');
export default function Page() {
  return <Privacy site={facts()} />;
}
