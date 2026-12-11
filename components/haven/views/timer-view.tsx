'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { formatTimeRemaining, formatTimestamp } from '@/lib/format';
import { getTimerSummary } from '@/lib/summaries';
import { useHaven, useHavenState } from '../haven-provider';
import { Callout, PageHeader, StatusPill } from '../primitives';
import { useNow } from '../use-now';

const PRESETS = [15, 30, 60] as const;

function TimerForm({ initialMinutes }: { initialMinutes: number }) {
  const { store, actions } = useHaven();
  const [minutes, setMinutes] = useState(String(initialMinutes));
  const [note, setNote] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const result = store.startTimer(Number(minutes), note);
    actions.showToast(result.ok ? `Check-in timer started for ${result.timer.durationMinutes} minutes.` : result.error);
  };

  return (
    <form className="form-grid" style={{ marginTop: '0.75rem' }} onSubmit={handleSubmit}>
      <div className="field">
        <span className="field__label" id="timer-preset-label">
          Duration preset
        </span>
        <div className="preset-row" role="group" aria-labelledby="timer-preset-label">
          {PRESETS.map((mins) => (
            <button
              key={mins}
              type="button"
              className="preset-btn"
              aria-pressed={Number(minutes) === mins}
              onClick={() => setMinutes(String(mins))}
            >
              {mins} min
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label className="field__label" htmlFor="timer-minutes">
          Custom minutes (1–480)
        </label>
        <input
          id="timer-minutes"
          name="minutes"
          className="input tabular"
          type="number"
          min={1}
          max={480}
          required
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field__label" htmlFor="timer-note">
          Trip or context note (optional)
        </label>
        <input
          id="timer-note"
          name="note"
          className="input"
          type="text"
          maxLength={120}
          placeholder="e.g. Evening train commute home"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <button type="submit" className="btn btn--primary">
        Start Safety Timer
      </button>
    </form>
  );
}

export function TimerView() {
  const { timer } = useHavenState();
  const { store, actions } = useHaven();
  const now = useNow(timer.status === 'active');
  const summary = getTimerSummary(timer, now);
  const remaining = timer.endsAt ? Math.max(0, timer.endsAt - now) : 0;

  const checkIn = () => {
    store.checkInSafe();
    actions.showToast('Checked in safely.');
  };
  const cancel = () => {
    store.cancelTimer();
    actions.showToast('Safety timer canceled.');
  };

  const heading =
    timer.status === 'active' ? 'Check-In Countdown Active' : timer.status === 'expired' ? 'Check-In Overdue' : 'Start a Safety Timer';

  return (
    <>
      <PageHeader title="Safety Check-In Timer" pill={<StatusPill tone={summary.tone}>{summary.label}</StatusPill>}>
        Set a check-in countdown before walking alone or taking transit. Keep this tab open so the browser can alert you
        if time runs out.
      </PageHeader>

      <div className="grid-2">
        <section className="card" aria-labelledby="timer-control-title">
          <h2 className="card__title" id="timer-control-title">
            {heading}
          </h2>

          {timer.status === 'active' && (
            <>
              <div style={{ margin: '1.25rem 0' }}>
                <div className="timer-readout" role="timer" aria-live="off">
                  {formatTimeRemaining(remaining)}
                </div>
                <p className="card__meta">
                  Ends at {formatTimestamp(timer.endsAt)}
                  {timer.note ? ` · ${timer.note}` : ''}
                </p>
              </div>
              <div className="btn-group">
                <button type="button" className="btn btn--primary" onClick={checkIn}>
                  {"I'm Safe — Check In Now"}
                </button>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => {
                    store.extendTimer(10);
                    actions.showToast('Timer extended by 10 minutes.');
                  }}
                >
                  +10 min
                </button>
                <button type="button" className="btn btn--danger-outline" onClick={cancel}>
                  Cancel Timer
                </button>
              </div>
            </>
          )}

          {timer.status === 'expired' && (
            <>
              <div style={{ margin: '1rem 0' }}>
                <Callout tone="danger" title="Timer expired without check-in">
                  <p>
                    {timer.note ? `Trip note: ${timer.note}. ` : ''}No automatic SMS or emergency call was sent by the
                    browser. Confirm you are safe or open the SOS flow now.
                  </p>
                </Callout>
              </div>
              <div className="btn-group">
                <button type="button" className="btn btn--primary" onClick={checkIn}>
                  {"I'm Safe — Check In"}
                </button>
                <button type="button" className="btn btn--sos" onClick={() => actions.startSos('timer')}>
                  Open SOS Flow
                </button>
                <button type="button" className="btn btn--secondary" onClick={cancel}>
                  Dismiss
                </button>
              </div>
            </>
          )}

          {(timer.status === 'idle' || timer.status === 'checked_in') && (
            <>
              {timer.status === 'checked_in' && (
                <div style={{ margin: '0.75rem 0' }}>
                  <Callout tone="safe" title="Checked in safely">
                    <p>Completed at {formatTimestamp(timer.completedAt)}.</p>
                  </Callout>
                </div>
              )}
              <TimerForm initialMinutes={timer.durationMinutes || 15} />
            </>
          )}
        </section>

        <section className="card card--subtle" aria-labelledby="timer-expiry-title">
          <h2 className="card__title" id="timer-expiry-title">
            What happens if the timer expires?
          </h2>
          <ul className="guide-list">
            <li>
              <strong>While this tab is open:</strong> Haven switches to an <em>Overdue</em> state, highlights the warning
              across screens, plays an alert notification (if you granted notification permission), and puts a one-tap
              SOS shortcut on screen.
            </li>
            <li>
              <strong>If you close the browser or lock your phone:</strong> Browsers suspend JavaScript timers when a tab
              is closed, so Haven cannot reliably wake up or send messages on its own.
            </li>
            <li>
              <strong>No silent auto-dispatch:</strong> Haven never claims an alert was sent on expiry unless a configured
              server relay confirms delivery.
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}
