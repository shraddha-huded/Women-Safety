'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { COUNTDOWN_OPTIONS, isCountdownSeconds } from '@/lib/storage';
import { formatTimestamp } from '@/lib/format';
import { isDemoMode } from '@/lib/summaries';
import { useHaven, useHavenState } from '../haven-provider';

function SettingRow({ title, desc, children }: { title: string; desc: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="setting-row">
      <div className="setting-row__info">
        <p className="setting-row__title">{title}</p>
        <p className="setting-row__desc">{desc}</p>
      </div>
      {children}
    </div>
  );
}

function SosNoteForm({ initialNote }: { initialNote: string }) {
  const { store, actions } = useHaven();
  const [note, setNote] = useState(initialNote);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    store.updateSettings({ customSosNote: note });
    actions.showToast('Default SOS note saved.');
  };

  return (
    <form className="form-grid" style={{ marginTop: '1rem' }} onSubmit={onSubmit}>
      <div className="field">
        <label className="field__label" htmlFor="setting-sos-note">
          Default SOS Note (optional)
        </label>
        <input
          id="setting-sos-note"
          name="customSosNote"
          className="input"
          type="text"
          maxLength={160}
          placeholder="e.g. Call me back immediately if you see this."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <div>
        <button type="submit" className="btn btn--primary">
          Save Note
        </button>
      </div>
    </form>
  );
}

export function SettingsView() {
  const state = useHavenState();
  const { store, actions } = useHaven();
  const demo = isDemoMode(state);
  const relayConfigured = state.serverCapabilities.webhookConfigured;
  const { notifications, motion, settings } = state;

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Settings &amp; Privacy</h1>
        <p className="page-subtitle">
          Manage countdown timing, optional foreground shake activation, notification permissions, and all locally
          stored data.
        </p>
      </div>

      <div className="grid-2">
        <section className="card" aria-labelledby="settings-sos-title">
          <h2 className="card__title" id="settings-sos-title">
            Alert &amp; Trigger Preferences
          </h2>

          <SettingRow title="SOS Countdown Duration" desc="Time to cancel before an alert is prepared or forwarded.">
            <select
              id="setting-countdown"
              className="select"
              aria-label="SOS countdown duration"
              value={settings.countdownSeconds}
              onChange={(e) => {
                const value = Number(e.target.value);
                if (!isCountdownSeconds(value)) return;
                store.updateSettings({ countdownSeconds: value });
                actions.showToast('SOS countdown updated.');
              }}
            >
              {COUNTDOWN_OPTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  {sec} seconds
                </option>
              ))}
            </select>
          </SettingRow>

          <SettingRow
            title="Practice / Demo Mode"
            desc={
              relayConfigured
                ? 'Server relay is configured. Turn off Demo Mode only when ready to forward confirmed alerts.'
                : 'No server messaging relay is configured. Alerts always prepare locally in Demo Mode and are never auto-sent.'
            }
          >
            <label className="checkbox-target">
              <input
                id="setting-demo-mode"
                type="checkbox"
                checked={demo}
                disabled={!relayConfigured}
                aria-label="Enable Demo Mode"
                onChange={(e) => {
                  store.updateSettings({ demoMode: e.target.checked });
                  actions.showToast(e.target.checked ? 'Demo mode enabled.' : 'Live server relay mode enabled.');
                }}
              />
            </label>
          </SettingRow>

          <SettingRow
            title="Foreground Shake-to-SOS (Optional)"
            desc={
              motion.supported
                ? 'Works ONLY while this page is open in the foreground. Cannot detect shaking in the background or when the screen is locked.'
                : 'Motion sensors (DeviceMotionEvent) are not supported or unavailable in this browser. Manual SOS remains available.'
            }
          >
            <label className="checkbox-target">
              <input
                id="setting-shake-enabled"
                type="checkbox"
                checked={settings.shakeEnabled}
                disabled={!motion.supported}
                aria-label="Enable optional foreground shake trigger"
                onChange={(e) => void actions.setShakeEnabled(e.target.checked)}
              />
            </label>
          </SettingRow>

          {motion.supported && (
            <SettingRow
              title="Shake Sensitivity"
              desc={
                motion.lastTestShakeAt
                  ? `Last foreground shake detected at ${formatTimestamp(motion.lastTestShakeAt)}.`
                  : 'Requires two firm shakes within 1 second to reduce false triggers.'
              }
            >
              <select
                id="setting-shake-sensitivity"
                className="select"
                aria-label="Shake sensitivity"
                value={settings.shakeSensitivity}
                onChange={(e) => {
                  store.updateSettings({ shakeSensitivity: e.target.value === 'medium' ? 'medium' : 'firm' });
                  actions.showToast('Shake sensitivity updated.');
                }}
              >
                <option value="firm">Firm (recommended)</option>
                <option value="medium">Medium</option>
              </select>
            </SettingRow>
          )}

          <SettingRow
            title="Timer Browser Notifications"
            desc={
              <>
                Permission: <strong>{notifications.permissionState}</strong>. Used only for open-tab check-in reminders.
              </>
            }
          >
            <button
              type="button"
              className="btn btn--secondary"
              disabled={!notifications.supported}
              onClick={() => void actions.enableNotifications()}
            >
              {!notifications.supported
                ? 'Unsupported'
                : notifications.permissionState === 'granted'
                  ? 'Notifications Allowed'
                  : 'Allow Notifications'}
            </button>
          </SettingRow>

          <SosNoteForm key={settings.customSosNote} initialNote={settings.customSosNote} />
        </section>

        <section className="card" aria-labelledby="settings-privacy-title">
          <h2 className="card__title" id="settings-privacy-title">
            Data Storage &amp; Privacy
          </h2>
          <p className="card__meta" style={{ marginTop: '0.5rem' }}>
            {'Haven stores your contacts, preferences, active check-in timer, recent local log, and last fetched coordinates strictly in your browser\'s '}
            <span className="mono">localStorage</span>. No analytics, trackers, or third-party scripts are loaded.
          </p>

          <div className="btn-group" style={{ marginTop: '1.25rem' }}>
            <button type="button" className="btn btn--secondary" onClick={actions.exportData}>
              Export Local Data (JSON)
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => {
                store.clearCachedLocation();
                actions.showToast('Cached location cleared.');
              }}
            >
              Clear Cached Location
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => {
                store.clearActivityLog();
                actions.showToast('Activity log cleared.');
              }}
            >
              Clear Activity Log
            </button>
            <button
              type="button"
              className="btn btn--danger-outline"
              onClick={() =>
                actions.requestConfirm({
                  title: 'Reset all local Haven data?',
                  body: 'This permanently removes all saved contacts, settings, cached location, active timer, and activity logs from this browser.',
                  confirmLabel: 'Reset Everything',
                  danger: true,
                  onConfirm: () => {
                    store.resetAllData();
                    actions.showToast('All local data cleared.');
                  }
                })
              }
            >
              Reset All Local Data
            </button>
          </div>

          <h3 style={{ margin: '1.5rem 0 0.5rem', fontSize: '1rem' }}>Recent Local Activity ({state.activityLog.length})</h3>
          {state.activityLog.length === 0 ? (
            <p className="card__meta">No local activity recorded yet.</p>
          ) : (
            <ul className="activity-list">
              {state.activityLog.slice(0, 8).map((entry) => (
                <li key={entry.id}>
                  <strong>{entry.summary}</strong>{' '}
                  <span className="mono" style={{ fontSize: '0.75rem' }}>
                    ({formatTimestamp(entry.timestamp)})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
