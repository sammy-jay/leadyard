import type { Metadata } from 'next';
import { NotFound } from '../src/site/NotFound';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };
export default NotFound;
