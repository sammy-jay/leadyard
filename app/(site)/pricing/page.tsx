import { about, facts } from '../../../server/site.ts';
import { Pricing } from '../../../src/site/Pricing';

export const metadata = about('/pricing');
export default function Page() {
  return <Pricing site={facts()} />;
}
