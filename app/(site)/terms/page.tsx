import { about, facts } from '../../../server/site.ts';
import { Terms } from '../../../src/site/Legal';

export const metadata = about('/terms');
export default function Page() {
  return <Terms site={facts()} />;
}
