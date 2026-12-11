'use client';

import type { Route } from '@/lib/types';
import { getLocationSummary, getTimerSummary, isDemoMode } from '@/lib/summaries';
import { useHaven, useHavenState } from '../haven-provider';
import { Callout, NavLink, StatusPill } from '../primitives';
import { useNow } from '../use-now';

function Shortcut({ route, title, desc }: { route: Route; title: string; desc: string }) {
  return (
    <NavLink route={route} className="shortcut-item">
      <div>
        <span className="shortcut-item__title">{title}</span>
        <span className="shortcut-item__desc">{desc}</span>
      </div>
      <span aria-hidden="true">→</span>
    </NavLink>
  );
}

export function HomeView() {
  const state = useHavenState();
  const { store, actions } = useHaven();
  const now = useNow(state.timer.status === 'active');

  const selectedCount = state.contacts.filter((c) => c.selected).length;
  const loc = getLocationSummary(state.location);
  const timer = getTimerSummary(state.timer, now);
  const demo = isDemoMode(state);
  const loading = state.location.status === 'loading';

  const motionLabel = !state.motion.supported
    ? 'Unsupported on device'
    : state.settings.shakeEnabled && state.motion.active
      ? 'Foreground active'
      : 'Off (manual SOS active)';

  return (
    <>
      <div className="page-header">
        <div className="page-header__row">
          <h1 className="page-title">Safety Dashboard</h1>
          <StatusPill tone={demo ? 'info' : 'safe'}>{demo ? 'Local Demo Mode' : 'Server Relay Configured'}</StatusPill>
        </div>
        <p className="page-subtitle">
          Keep your SOS workflow, trusted contacts, and timed check-ins one tap away. Everything stays local in your
          browser unless you deliberately share or configure a relay.
        </p>
      </div>

      {state.timer.status === 'expired' && (
        <Callout tone="danger" title="Safety check-in timer expired">
          <p>Your check-in timer reached zero. Confirm you are safe or open the SOS flow.</p>
          <div className="btn-group" style={{ marginTop: '0.75rem' }}>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                store.checkInSafe();
                actions.showToast('Checked in safely.');
              }}
            >
              {"I'm Safe — Check In"}
            </button>
            <button type="button" className="btn btn--sos" onClick={() => actions.startSos('timer')}>
              Open SOS Flow
            </button>
          </div>
        </Callout>
      )}

      <div className="home-grid">
        <section className="sos-hero" aria-labelledby="sos-hero-heading">
          <div className="sos-hero__eyebrow">
            <span aria-hidden="true">●</span>
            <span id="sos-hero-heading">Immediate Emergency Action</span>
          </div>

          <button type="button" className="sos-hero__trigger" onClick={() => actions.startSos('manual')}>
            <span className="sos-hero__trigger-label">Start SOS Alert</span>
            <span className="sos-hero__trigger-sub">
              {state.settings.countdownSeconds}-second cancelable countdown ·{' '}
              {demo ? 'Prepares local share / SMS' : 'Sends via relay & share tools'}
            </span>
          </button>

          <div className="sos-hero__facts">
            <div className="fact-box">
              <div className="fact-box__label">Selected Contacts</div>
              <div className="fact-box__value">
                {selectedCount} of {state.contacts.length} selected
              </div>
            </div>
            <div className="fact-box">
              <div className="fact-box__label">Location Status</div>
              <div className="fact-box__value">{loc.label}</div>
            </div>
            <div className="fact-box">
              <div className="fact-box__label">Check-In Timer</div>
              <div className="fact-box__value tabular">{timer.label}</div>
            </div>
            <div className="fact-box">
              <div className="fact-box__label">Shake Trigger</div>
              <div className="fact-box__value">{motionLabel}</div>
            </div>
          </div>

          <Callout tone="warn" title="Browser limit reminder">
            <p>
              Web apps cannot dial emergency services or send SMS silently on their own. If you are in immediate danger,
              call your local emergency number directly.
            </p>
          </Callout>
        </section>

        <div className="stack">
          <section className="card" aria-labelledby="quick-location-title">
            <div className="card__header">
              <div>
                <h2 className="card__title" id="quick-location-title">
                  Location Sharing
                </h2>
                <p className="card__meta">{loc.detail}</p>
              </div>
              <StatusPill tone={loc.tone}>{loc.label}</StatusPill>
            </div>
            <div className="btn-group">
              <button type="button" className="btn btn--primary" disabled={loading} onClick={() => void actions.requestLocation()}>
                {loading ? 'Checking…' : state.location.coords ? 'Refresh Location' : 'Check Location'}
              </button>
              <NavLink route="location" className="btn btn--secondary">
                Open Location View
              </NavLink>
            </div>
          </section>

          <section className="card" aria-labelledby="quick-shortcuts-title">
            <div className="card__header">
              <h2 className="card__title" id="quick-shortcuts-title">
                Safety Tools
              </h2>
            </div>
            <div className="shortcut-list">
              <Shortcut
                route="contacts"
                title="Trusted Contacts"
                desc={
                  state.contacts.length === 0
                    ? 'No contacts added yet — add 1 to 3 people you trust'
                    : `${selectedCount} selected for SOS alerts`
                }
              />
              <Shortcut route="timer" title="Safety Check-In Timer" desc={timer.detail} />
              <Shortcut route="guide" title="Safety Guide & Emergency Info" desc="Practical steps and local emergency guidance" />
              <Shortcut route="settings" title="Settings & Privacy" desc="Countdown, foreground shake, demo mode & data" />
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
