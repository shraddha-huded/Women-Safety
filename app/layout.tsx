import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Haven — Personal Safety Companion',
  description:
    'Haven is a calm, mobile-first personal safety web companion with an accessible SOS countdown, trusted contacts, on-demand location sharing, check-in timer, and honest privacy controls.',
  manifest: '/manifest.webmanifest',
  icons: { icon: { url: '/icons/icon.svg', type: 'image/svg+xml' } }
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#124E54'
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" style={{ background: 'var(--bg-canvas)' }}>
      <body>{children}</body>
    </html>
  );
}
