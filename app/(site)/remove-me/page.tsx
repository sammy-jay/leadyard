import { about, facts } from '../../../server/site.ts';
import { RemoveMe } from '../../../src/site/RemoveMe';

export const metadata = about('/remove-me');
export default function Page() {
  return <RemoveMe site={facts()} />;
}
