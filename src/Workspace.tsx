'use client';
// Puts the app on the page and tells it when the address changes.
import React from 'react';
import { usePathname } from 'next/navigation';
import { App } from './App';

export function Workspace() {
  const app = React.useRef<App>(null),
    path = usePathname();
  React.useEffect(() => app.current?.follow(), [path]);
  return <App ref={app} />;
}
