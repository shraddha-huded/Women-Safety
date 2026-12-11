'use client';

import { formatTimestamp } from '@/lib/format';
import { buildMapUrl, formatCoordinates } from '@/lib/services/location';
import { getLocationSummary } from '@/lib/summaries';
import { useHaven, useHavenState } from '../haven-provider';
import { Callout, PageHeader, StatusPill } from '../primitives';

export function LocationView() {
  const { location: loc } = useHavenState();
  const { store, actions } = useHaven();
  const summary = getLocationSummary(loc);
  const mapUrl = loc.coords ? buildMapUrl(loc.coords.latitude, loc.coords.longitude) : null;
  const loading = loc.status === 'loading';

  return (
    <>
      <PageHeader title="Location Sharing" pill={<StatusPill tone={summary.tone}>{summary.label}</StatusPill>}>
        Haven requests your location only when you tap Check Location or explicitly ask to include it in an SOS alert.
      </PageHeader>

      <section className="card" aria-labelledby="location-controls-title">
        <div className="card__header">
          <div>
            <h2 className="card__title" id="location-controls-title">
              Current Browser Location
            </h2>
            <p className="card__meta">
              Browser permission state: <strong>{loc.permissionState}</strong>
            </p>
          </div>
        </div>

        {loading && (
          <Callout tone="info" title="Requesting GPS coordinates…">
            <p>Approve the browser prompt if asked. This may take a few seconds indoors.</p>
          </Callout>
        )}
        {loc.status === 'denied' && (
          <Callout tone="danger" title="Location permission denied">
            <p>{loc.errorMessage || 'Allow location permission in your browser settings, then try again.'}</p>
          </Callout>
        )}
        {(loc.status === 'error' || loc.status === 'unavailable') && (
          <Callout tone="warn" title="Location unavailable">
            <p>{loc.errorMessage || 'Could not obtain location.'}</p>
          </Callout>
        )}

        {loc.coords && mapUrl ? (
          <div className="fact-box" style={{ marginTop: '1rem' }}>
            <div className="fact-box__label">Coordinates</div>
            <div className="fact-box__value mono">{formatCoordinates(loc.coords)}</div>
            <p className="card__meta">
              Accuracy ~{loc.coords.accuracy} meters · Updated {formatTimestamp(loc.coords.timestamp)}
            </p>
            <p style={{ margin: '0.75rem 0 0', wordBreak: 'break-all' }}>
              <strong>Shareable Map Link:</strong>{' '}
              <a href={mapUrl} target="_blank" rel="noopener noreferrer">
                {mapUrl}
              </a>
            </p>
          </div>
        ) : (
          <div className="empty-state" style={{ marginTop: '1rem' }}>
            <h3>No location coordinates stored</h3>
            <p>
              Tap <strong>Check My Location</strong> to ask your browser for your current coordinates and generate a
              shareable map link.
            </p>
          </div>
        )}

        <div className="btn-group" style={{ marginTop: '1.25rem' }}>
          <button type="button" className="btn btn--primary" disabled={loading} onClick={() => void actions.requestLocation()}>
            {loading ? 'Checking Location…' : loc.coords ? 'Refresh Location' : 'Check My Location'}
          </button>
          {mapUrl && (
            <>
              <button type="button" className="btn btn--secondary" onClick={() => void actions.copyMapLink()}>
                Copy Map Link
              </button>
              <button type="button" className="btn btn--secondary" onClick={() => void actions.shareLocation()}>
                Share Location
              </button>
              <button
                type="button"
                className="btn btn--danger-outline"
                onClick={() => {
                  store.clearCachedLocation();
                  actions.showToast('Cached location cleared.');
                }}
              >
                Clear Cached Location
              </button>
            </>
          )}
        </div>
      </section>

      <section className="card card--subtle" aria-labelledby="location-privacy-title">
        <h2 className="card__title" id="location-privacy-title">
          How location works in a browser
        </h2>
        <p className="card__meta" style={{ marginTop: '0.5rem' }}>
          Web browsers cannot track your location continuously in the background once a tab is closed or suspended.
          Coordinates fetched here stay in local storage on your device until you clear them or deliberately share them
          via Copy, Share, SMS, or a configured relay.
        </p>
      </section>
    </>
  );
}
