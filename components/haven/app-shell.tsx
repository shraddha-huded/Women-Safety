'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { Route } from '@/lib/types';
import { isDemoMode } from '@/lib/summaries';
import { useHaven, useHavenOverlays, useHavenState } from './haven-provider';
import { Modal, NavLink, StatusPill } from './primitives';
import { SosDialog } from './sos-dialog';
import { HomeView } from './views/home-view';
import { ContactsView } from './views/contacts-view';
import { LocationView } from './views/location-view';
import { TimerView } from './views/timer-view';
import { GuideView } from './views/guide-view';
import { SettingsView } from './views/settings-view';

const SETTINGS_PATH =
  'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z';

const ICONS: Record<Route, ReactNode> = {
  home: <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  contacts: (
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  location: (
    <>
      <path d="M12 21s-7-5.6-7-11a7 7 0 1 1 14 0c0 5.4-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2.5" />
      <path d="M9 2h6" />
    </>
  ),
  guide: (
    <>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d={SETTINGS_PATH} />
    </>
  )
};

function Icon({ route }: { route: Route }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      {ICONS[route]}
    </svg>
  );
}

const RAIL_ITEMS: { route: Route; label: string }[] = [
  { route: 'home', label: 'Home' },
  { route: 'contacts', label: 'Trusted Contacts' },
  { route: 'location', label: 'Location Sharing' },
  { route: 'timer', label: 'Safety Timer' },
  { route: 'guide', label: 'Safety Guide' },
  { route: 'settings', label: 'Settings & Privacy' }
];

const BOTTOM_ITEMS: { route: Route; label: string }[] = [
  { route: 'home', label: 'Home' },
  { route: 'contacts', label: 'Contacts' },
  { route: 'location', label: 'Location' },
  { route: 'timer', label: 'Timer' },
  { route: 'guide', label: 'Guide' }
];

const VIEWS: Record<Route, () => ReactNode> = {
  home: HomeView,
  contacts: ContactsView,
  location: LocationView,
  timer: TimerView,
  guide: GuideView,
  settings: SettingsView
};

function TopBar() {
  const state = useHavenState();
  const { store, actions } = useHaven();
  const demo = isDemoMode(state);
  const compact = { minHeight: 36, padding: '0 0.75rem' };

  return (
    <header className="top-bar">
      <div className="top-bar__inner">
        <NavLink route="home" className="brand" aria-label="Haven home">
          <img src="/icons/icon.svg" alt="" width={32} height={32} className="brand__icon" />
          <span className="brand__text">
            <span className="brand__name">Haven</span>
            <span className="brand__tagline">Personal Safety</span>
          </span>
        </NavLink>

        <div className="top-bar__status" aria-live="polite">
          <StatusPill tone={state.online ? 'safe' : 'warn'}>{state.online ? 'Online' : 'Offline'}</StatusPill>
          <StatusPill tone={demo ? 'info' : 'safe'}>{demo ? 'Demo Mode' : 'Relay Ready'}</StatusPill>
          <NavLink
            route="settings"
            current={state.route}
            className="icon-btn top-settings-link"
            aria-label="Settings and privacy"
            title="Settings & privacy"
          >
            <Icon route="settings" />
          </NavLink>
        </div>
      </div>

      <div className="banner-slot" aria-live="polite">
        {!state.online && (
          <div className="global-banner global-banner--warn">
            <span>
              You are offline. Local contacts, timer, and SMS handoff links still work; online relays and map tiles
              require connectivity.
            </span>
          </div>
        )}
        {state.timer.status === 'expired' && state.route !== 'timer' && (
          <div className="global-banner global-banner--danger">
            <span>
              <strong>Safety timer expired.</strong> Confirm you are safe or open SOS.
            </span>
            <div className="btn-group">
              <button
                type="button"
                className="btn btn--secondary"
                style={compact}
                onClick={() => {
                  store.checkInSafe();
                  actions.showToast('Checked in safely.');
                }}
              >
                {"I'm Safe"}
              </button>
              <button type="button" className="btn btn--sos" style={compact} onClick={() => actions.startSos('timer')}>
                SOS
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

function ConfirmDialog() {
  const { confirm, closeConfirm } = useHavenOverlays();
  return (
    <Modal open={Boolean(confirm)} labelledBy="generic-dialog-title" onEscape={closeConfirm}>
      {confirm && (
        <>
          <h2 id="generic-dialog-title" className="card__title" style={{ fontSize: '1.25rem' }}>
            {confirm.title}
          </h2>
          <p className="card__meta" style={{ margin: '0.6rem 0 1.25rem' }}>
            {confirm.body}
          </p>
          <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn--secondary" onClick={closeConfirm}>
              Cancel
            </button>
            <button
              type="button"
              className={`btn ${confirm.danger ? 'btn--sos' : 'btn--primary'}`}
              onClick={() => {
                const { onConfirm } = confirm;
                closeConfirm();
                onConfirm();
              }}
            >
              {confirm.confirmLabel}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

export function AppShell() {
  const state = useHavenState();
  const { actions } = useHaven();
  const { toast } = useHavenOverlays();
  const mainRef = useRef<HTMLElement>(null);
  const isFirstRoute = useRef(true);
  const View = VIEWS[state.route];

  useEffect(() => {
    if (isFirstRoute.current) {
      isFirstRoute.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [state.route]);

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <div className="app-shell">
        <TopBar />

        <aside className="side-rail" aria-label="Primary navigation">
          <nav className="side-rail__nav">
            {RAIL_ITEMS.map((item) => (
              <NavLink key={item.route} route={item.route} current={state.route} className="rail-link">
                <Icon route={item.route} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="side-rail__footer">
            <button type="button" className="btn btn--sos btn--full" onClick={() => actions.startSos('manual')}>
              Start SOS Alert
            </button>
            <p className="side-rail__note">
              Browser tool only. Always call your local emergency number directly if in immediate danger.
            </p>
          </div>
        </aside>

        <main id="main-content" ref={mainRef} className="main-content" tabIndex={-1}>
          <div className="view-root">
            <View />
          </div>
        </main>

        <nav className="bottom-nav" aria-label="Mobile navigation">
          {BOTTOM_ITEMS.map((item) => (
            <NavLink key={item.route} route={item.route} current={state.route} className="bottom-nav__item">
              <Icon route={item.route} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <SosDialog />
      <ConfirmDialog />

      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </div>
    </>
  );
}
