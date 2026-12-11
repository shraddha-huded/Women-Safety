'use client';

import dynamic from 'next/dynamic';

// The store reads localStorage, navigator and the URL hash on creation, so the app renders client-only.
const ClientApp = dynamic(
  async () => {
    const [{ HavenProvider }, { AppShell }] = await Promise.all([import('./haven-provider'), import('./app-shell')]);
    return function HavenClientApp() {
      return (
        <HavenProvider>
          <AppShell />
        </HavenProvider>
      );
    };
  },
  {
    ssr: false,
    loading: () => (
      <div className="app-loading" role="status">
        Loading Haven…
      </div>
    )
  }
);

export function HavenApp() {
  return <ClientApp />;
}
