import { about, facts } from '../../../server/site.ts';
import { Contact } from '../../../src/site/Contact';

export const metadata = about('/contact');
export default function Page() {
  return <Contact site={facts()} />;
}
