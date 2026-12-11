'use client';

import { formatCoordinates } from '@/lib/services/location';
import type { AlertRecord, Tone } from '@/lib/types';
import { useHaven, useHavenState } from './haven-provider';
import { Callout, Modal, StatusPill } from './primitives';

const SOURCE_LABELS = {
  shake: 'Triggered by foreground shake',
  timer: 'Opened from overdue check-in timer',
  manual: 'Triggered manually'
} as const;

function deliveryTone(record: AlertRecord): Tone {
  if (record.deliveryState === 'delivered') return 'safe';
  if (record.deliveryState === 'failed') return 'danger';
  return 'info';
}

function deliveryLabel(record: AlertRecord): string {
  if (record.deliveryState === 'delivered') return 'Relay Confirmed';
  if (record.deliveryState === 'failed') return 'Not Delivered';
  return 'Demo / Not Sent';
}

function Countdown() {
  const { sos } = useHavenState();
  const { actions } = useHaven();
  const pct = Math.max(0, Math.min(100, Math.round((sos.remainingSeconds / sos.totalSeconds) * 100)));

  return (
    <>
      <h2 id="sos-dialog-title" className="page-title" style={{ fontSize: '1.5rem' }}>
        Preparing SOS Alert
      </h2>
      <p id="sos-dialog-desc" className="card__meta" style={{ marginBottom: '1rem' }}>
        {SOURCE_LABELS[sos.triggeredBy ?? 'manual']}. Cancel anytime before the countdown ends—nothing has been sent yet.
      </p>

      <div className="countdown-ring" aria-live="assertive">
        <span className="countdown-ring__num">{sos.remainingSeconds}</span>
        <span>seconds until alert is prepared</span>
        <div className="progress-track" aria-hidden="true">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="stack" style={{ marginTop: '1.25rem' }}>
        <button
          type="button"
          className="btn btn--primary btn--full"
          style={{ minHeight: 56, fontSize: '1.0625rem' }}
          onClick={() => actions.cancelSos(true)}
        >
          Cancel SOS (Esc)
        </button>
        <button type="button" className="btn btn--sos btn--full" onClick={() => void actions.finalizeSos()}>
          Prepare Alert Now
        </button>
      </div>
    </>
  );
}

function AlertStatus({ record }: { record: AlertRecord }) {
  const { location } = useHavenState();
  const { actions } = useHaven();
  const tone = deliveryTone(record);
  const loading = location.status === 'loading';

  return (
    <>
      <div className="page-header__row" style={{ marginBottom: '0.75rem' }}>
        <h2 id="sos-dialog-title" className="page-title" style={{ fontSize: '1.45rem' }}>
          {record.headline}
        </h2>
        <StatusPill tone={tone}>{deliveryLabel(record)}</StatusPill>
      </div>

      <div id="sos-dialog-desc" style={{ marginBottom: '1rem' }}>
        <Callout tone={tone} title="Delivery status">
          <p>{record.statusDetail}</p>
        </Callout>
      </div>

      <div className="fact-box" style={{ marginBottom: '1rem' }}>
        <div className="fact-box__label">Location included</div>
        {record.hasLocation && record.mapUrl ? (
          <>
            <div className="fact-box__value mono">{formatCoordinates(record.coords)}</div>
            <p className="card__meta">
              <a href={record.mapUrl} target="_blank" rel="noopener noreferrer">
                Open map link
              </a>
            </p>
          </>
        ) : (
          <>
            <p className="card__meta" style={{ marginTop: '0.25rem' }}>
              Location is not attached yet ({location.status}).
            </p>
            <button
              type="button"
              className="btn btn--secondary"
              style={{ marginTop: '0.5rem' }}
              disabled={loading}
              onClick={() => void actions.fetchLocationForSos()}
            >
              {loading ? 'Checking Location…' : 'Fetch & Include Location'}
            </button>
          </>
        )}
      </div>

      <div className="field" style={{ marginBottom: '1rem' }}>
        <label className="field__label" htmlFor="sos-prepared-message">
          Prepared alert message
        </label>
        <textarea
          id="sos-prepared-message"
          className="textarea mono"
          rows={5}
          readOnly
          style={{ fontSize: '0.85rem' }}
          value={record.message}
        />
      </div>

      <div className="btn-group" style={{ marginBottom: '1rem' }}>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => void actions.copyText(record.message, 'Prepared alert copied to clipboard.')}
        >
          Copy Message &amp; Link
        </button>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => void actions.share('Haven SOS Alert', record.message, record.mapUrl || undefined)}
        >
          Share via Device
        </button>
        {record.deliveryState === 'failed' && (
          <button type="button" className="btn btn--sos" onClick={() => void actions.finalizeSos()}>
            Retry Relay
          </button>
        )}
      </div>

      {record.selectedContacts.length > 0 ? (
        <div style={{ marginBottom: '1rem' }}>
          <p className="field__label" style={{ marginBottom: '0.4rem' }}>
            Hand off to your SMS app (you must tap Send):
          </p>
          <div className="btn-group">
            {record.selectedContacts.map((c) =>
              c.smsUri ? (
                <a key={c.id} className="btn btn--secondary" href={c.smsUri}>
                  SMS {c.name}
                </a>
              ) : null
            )}
          </div>
        </div>
      ) : (
        <p className="card__meta" style={{ marginBottom: '1rem' }}>
          No trusted contacts are selected.{' '}
          <a
            href="#contacts"
            onClick={(e) => {
              e.preventDefault();
              actions.cancelSos();
              actions.navigate('contacts');
            }}
          >
            Add or select contacts
          </a>
          .
        </p>
      )}

      <div
        className="btn-group"
        style={{ justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.85rem' }}
      >
        <span className="field__hint">In immediate danger, dial your local emergency number.</span>
        <button type="button" className="btn btn--secondary" onClick={() => actions.cancelSos()}>
          Done
        </button>
      </div>
    </>
  );
}

export function SosDialog() {
  const { sos } = useHavenState();
  const { actions } = useHaven();
  const open = sos.phase === 'countdown' || (sos.phase === 'status' && Boolean(sos.alertRecord));

  return (
    <Modal
      open={open}
      role="alertdialog"
      labelledBy="sos-dialog-title"
      describedBy="sos-dialog-desc"
      className="modal-panel--sos"
      onEscape={() => actions.cancelSos(sos.phase === 'countdown')}
    >
      {sos.phase === 'countdown' ? <Countdown /> : sos.alertRecord ? <AlertStatus record={sos.alertRecord} /> : null}
    </Modal>
  );
}
