import { about } from '../../../server/site.ts';
import { HowItWorks } from '../../../src/site/HowItWorks';

export const metadata = about('/how-it-works');
export default function Page() {
  return <HowItWorks />;
}
