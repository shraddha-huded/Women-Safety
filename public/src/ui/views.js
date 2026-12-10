import {
  escapeHtml,
  formatTimeRemaining,
  formatTimestamp,
  renderCallout,
  renderStatusPill
} from './components.js';
import { buildMapUrl, formatCoordinates } from '../services/location.js';

function getLocationSummary(location) {
  if (location.status === 'loading') {
    return { tone: 'info', label: 'Checking GPS…', detail: 'Waiting for browser location response.' };
  }
  if (location.coords) {
    const coordStr = formatCoordinates(location.coords);
    return {
      tone: 'safe',
      label: 'Coordinates ready',
      detail: `${coordStr} (±${location.coords.accuracy}m · ${formatTimestamp(location.coords.timestamp)})`
    };
  }
  if (location.status === 'denied') {
    return {
      tone: 'danger',
      label: 'Permission denied',
      detail: 'Enable location access in browser site settings to share coordinates.'
    };
  }
  if (location.status === 'unavailable') {
    return {
      tone: 'warn',
      label: 'Unavailable',
      detail: location.errorMessage || 'Location API unavailable in this browser context.'
    };
  }
  if (location.status === 'error') {
    return {
      tone: 'warn',
      label: 'Lookup failed',
      detail: location.errorMessage || 'Could not obtain coordinates.'
    };
  }
  return {
    tone: 'neutral',
    label: 'Not fetched yet',
    detail: 'Location is only requested when you tap Check Location or Include Location.'
  };
}

function getTimerSummary(timer, now = Date.now()) {
  if (timer.status === 'active' && timer.endsAt) {
    const remaining = Math.max(0, timer.endsAt - now);
    return {
      tone: 'warn',
      label: `${formatTimeRemaining(remaining)} left`,
      detail: timer.note ? `Trip: ${timer.note}` : 'Check in before timer ends.'
    };
  }
  if (timer.status === 'expired') {
    return {
      tone: 'danger',
      label: 'Check-in overdue',
      detail: 'Timer ended while tab is open. Confirm you are safe or start SOS.'
    };
  }
  if (timer.status === 'checked_in') {
    return {
      tone: 'safe',
      label: 'Checked in safely',
      detail: `Last check-in: ${formatTimestamp(timer.completedAt)}`
    };
  }
  return {
    tone: 'neutral',
    label: 'No active timer',
    detail: 'Set a timed check-in when walking or traveling.'
  };
}

export function renderHomeView(state) {
  const selectedContacts = state.contacts.filter((c) => c.selected);
  const locSummary = getLocationSummary(state.location);
  const timerSummary = getTimerSummary(state.timer);
  const isDemo = state.settings.demoMode || !state.serverCapabilities.webhookConfigured;

  const motionLabel = !state.motion.supported
    ? 'Unsupported on device'
    : state.settings.shakeEnabled && state.motion.active
      ? 'Foreground active'
      : 'Off (manual SOS active)';

  return `
    <div class="page-header">
      <div class="page-header__row">
        <h1 class="page-title">Safety Dashboard</h1>
        ${renderStatusPill(
          isDemo ? 'info' : 'safe',
          isDemo ? 'Local Demo Mode' : 'Server Relay Configured'
        )}
      </div>
      <p class="page-subtitle">
        Keep your SOS workflow, trusted contacts, and timed check-ins one tap away. Everything stays local in your browser unless you deliberately share or configure a relay.
      </p>
    </div>

    ${
      state.timer.status === 'expired'
        ? renderCallout(
            'danger',
            'Safety check-in timer expired',
            `<p>Your check-in timer reached zero. Confirm you are safe or open the SOS flow.</p>
             <div class="btn-group" style="margin-top:0.75rem;">
               <button type="button" class="btn btn--primary" data-action="timer-checkin">I'm Safe — Check In</button>
               <button type="button" class="btn btn--sos" data-action="start-sos" data-source="timer">Open SOS Flow</button>
             </div>`
          )
        : ''
    }

    <div class="home-grid">
      <section class="sos-hero" aria-labelledby="sos-hero-heading">
        <div class="sos-hero__eyebrow">
          <span aria-hidden="true">●</span>
          <span id="sos-hero-heading">Immediate Emergency Action</span>
        </div>

        <button type="button" class="sos-hero__trigger" data-action="start-sos" data-source="manual">
          <span class="sos-hero__trigger-label">Start SOS Alert</span>
          <span class="sos-hero__trigger-sub">
            ${state.settings.countdownSeconds}-second cancelable countdown · ${
              isDemo ? 'Prepares local share / SMS' : 'Sends via relay & share tools'
            }
          </span>
        </button>

        <div class="sos-hero__facts">
          <div class="fact-box">
            <div class="fact-box__label">Selected Contacts</div>
            <div class="fact-box__value">${selectedContacts.length} of ${state.contacts.length} selected</div>
          </div>
          <div class="fact-box">
            <div class="fact-box__label">Location Status</div>
            <div class="fact-box__value">${escapeHtml(locSummary.label)}</div>
          </div>
          <div class="fact-box">
            <div class="fact-box__label">Check-In Timer</div>
            <div class="fact-box__value tabular">${escapeHtml(timerSummary.label)}</div>
          </div>
          <div class="fact-box">
            <div class="fact-box__label">Shake Trigger</div>
            <div class="fact-box__value">${escapeHtml(motionLabel)}</div>
          </div>
        </div>

        ${renderCallout(
          'warn',
          'Browser limit reminder',
          '<p>Web apps cannot dial emergency services or send SMS silently on their own. If you are in immediate danger, call your local emergency number directly.</p>'
        )}
      </section>

      <div class="stack">
        <section class="card" aria-labelledby="quick-location-title">
          <div class="card__header">
            <div>
              <h2 class="card__title" id="quick-location-title">Location Sharing</h2>
              <p class="card__meta">${escapeHtml(locSummary.detail)}</p>
            </div>
            ${renderStatusPill(locSummary.tone, locSummary.label)}
          </div>
          <div class="btn-group">
            <button type="button" class="btn btn--primary" data-action="request-location" ${
              state.location.status === 'loading' ? 'disabled' : ''
            }>
              ${state.location.status === 'loading' ? 'Checking…' : state.location.coords ? 'Refresh Location' : 'Check Location'}
            </button>
            <a href="#location" class="btn btn--secondary" data-nav="location">Open Location View</a>
          </div>
        </section>

        <section class="card" aria-labelledby="quick-shortcuts-title">
          <div class="card__header">
            <h2 class="card__title" id="quick-shortcuts-title">Safety Tools</h2>
          </div>
          <div class="shortcut-list">
            <a href="#contacts" class="shortcut-item" data-nav="contacts">
              <div>
                <span class="shortcut-item__title">Trusted Contacts</span>
                <span class="shortcut-item__desc">
                  ${
                    state.contacts.length === 0
                      ? 'No contacts added yet — add 1 to 3 people you trust'
                      : `${selectedContacts.length} selected for SOS alerts`
                  }
                </span>
              </div>
              <span aria-hidden="true">→</span>
            </a>

            <a href="#timer" class="shortcut-item" data-nav="timer">
              <div>
                <span class="shortcut-item__title">Safety Check-In Timer</span>
                <span class="shortcut-item__desc">${escapeHtml(timerSummary.detail)}</span>
              </div>
              <span aria-hidden="true">→</span>
            </a>

            <a href="#guide" class="shortcut-item" data-nav="guide">
              <div>
                <span class="shortcut-item__title">Safety Guide &amp; Emergency Info</span>
                <span class="shortcut-item__desc">Practical steps and local emergency guidance</span>
              </div>
              <span aria-hidden="true">→</span>
            </a>

            <a href="#settings" class="shortcut-item" data-nav="settings">
              <div>
                <span class="shortcut-item__title">Settings &amp; Privacy</span>
                <span class="shortcut-item__desc">Countdown, foreground shake, demo mode &amp; data</span>
              </div>
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </section>
      </div>
    </div>
  `;
}

export function renderContactsView(state, uiState = {}) {
  const editingContact = uiState.editingContactId
    ? state.contacts.find((c) => c.id === uiState.editingContactId)
    : null;
  const formErrors = uiState.contactFormErrors || {};
  const draft = uiState.contactDraft || {
    name: editingContact?.name || '',
    phone: editingContact?.phone || '',
    relationship: editingContact?.relationship || ''
  };
  const selectedCount = state.contacts.filter((c) => c.selected).length;

  return `
    <div class="page-header">
      <div class="page-header__row">
        <h1 class="page-title">Trusted Contacts</h1>
        ${renderStatusPill(
          selectedCount > 0 ? 'safe' : 'warn',
          `${selectedCount} selected for SOS`
        )}
      </div>
      <p class="page-subtitle">
        Choose the people you want ready when preparing an SOS alert or SMS message. Contacts are stored locally in this browser.
      </p>
    </div>

    <div class="grid-2">
      <section class="card" aria-labelledby="contact-form-title">
        <div class="card__header">
          <div>
            <h2 class="card__title" id="contact-form-title">
              ${editingContact ? `Edit ${escapeHtml(editingContact.name)}` : 'Add a Trusted Contact'}
            </h2>
            <p class="card__meta">Include country code (for example, +1 or +91) if you plan to hand off to SMS.</p>
          </div>
        </div>

        <form id="contact-form" class="form-grid" novalidate>
          <input type="hidden" name="contactId" value="${escapeHtml(editingContact?.id || '')}" />

          <div class="field">
            <label class="field__label" for="contact-name">Name <span aria-hidden="true">*</span></label>
            <input
              id="contact-name"
              name="name"
              class="input"
              type="text"
              maxlength="60"
              required
              autocomplete="name"
              placeholder="e.g. Maya Rao"
              value="${escapeHtml(draft.name)}"
              aria-invalid="${formErrors.name ? 'true' : 'false'}"
              ${formErrors.name ? 'aria-describedby="contact-name-error"' : ''}
            />
            ${formErrors.name ? `<span id="contact-name-error" class="field__error">${escapeHtml(formErrors.name)}</span>` : ''}
          </div>

          <div class="field">
            <label class="field__label" for="contact-phone">Phone number <span aria-hidden="true">*</span></label>
            <input
              id="contact-phone"
              name="phone"
              class="input"
              type="tel"
              inputmode="tel"
              required
              autocomplete="tel"
              placeholder="e.g. +1 555 234 5678"
              value="${escapeHtml(draft.phone)}"
              aria-invalid="${formErrors.phone ? 'true' : 'false'}"
              ${formErrors.phone ? 'aria-describedby="contact-phone-error"' : ''}
            />
            ${formErrors.phone ? `<span id="contact-phone-error" class="field__error">${escapeHtml(formErrors.phone)}</span>` : ''}
          </div>

          <div class="field">
            <label class="field__label" for="contact-relationship">Relationship (optional)</label>
            <input
              id="contact-relationship"
              name="relationship"
              class="input"
              type="text"
              maxlength="40"
              placeholder="e.g. Sister, Roommate, Friend"
              value="${escapeHtml(draft.relationship)}"
              aria-invalid="${formErrors.relationship ? 'true' : 'false'}"
            />
            ${formErrors.relationship ? `<span class="field__error">${escapeHtml(formErrors.relationship)}</span>` : ''}
          </div>

          <div class="btn-group">
            <button type="submit" class="btn btn--primary">
              ${editingContact ? 'Save Changes' : 'Add Contact'}
            </button>
            ${
              editingContact
                ? '<button type="button" class="btn btn--secondary" data-action="cancel-edit-contact">Cancel Edit</button>'
                : ''
            }
          </div>
        </form>
      </section>

      <section class="card" aria-labelledby="saved-contacts-title">
        <div class="card__header">
          <div>
            <h2 class="card__title" id="saved-contacts-title">Saved Contacts (${state.contacts.length})</h2>
            <p class="card__meta">Checked contacts are included in SOS message preparation and SMS shortcuts.</p>
          </div>
        </div>

        ${
          state.contacts.length === 0
            ? `
              <div class="empty-state">
                <h3>No trusted contacts yet</h3>
                <p>Add someone you trust so their number is ready during an SOS alert or safety check-in. Haven never preloads fake contacts.</p>
              </div>
            `
            : `
              <ul class="contact-list">
                ${state.contacts
                  .map(
                    (contact) => `
                  <li class="contact-card ${contact.selected ? 'contact-card--selected' : ''}">
                    <div class="contact-card__main">
                      <label class="checkbox-target" title="Include ${escapeHtml(contact.name)} in SOS alerts">
                        <input
                          type="checkbox"
                          data-action="toggle-contact"
                          data-id="${escapeHtml(contact.id)}"
                          ${contact.selected ? 'checked' : ''}
                          aria-label="Include ${escapeHtml(contact.name)} in SOS alerts"
                        />
                      </label>
                      <div>
                        <strong>${escapeHtml(contact.name)}</strong>
                        ${
                          contact.relationship
                            ? ` <span class="status-pill status-pill--neutral">${escapeHtml(contact.relationship)}</span>`
                            : ''
                        }
                        <div class="mono" style="margin-top:0.2rem; font-size:0.9375rem;">${escapeHtml(contact.phone)}</div>
                      </div>
                    </div>
                    <div class="btn-group">
                      <button type="button" class="btn btn--secondary" data-action="edit-contact" data-id="${escapeHtml(contact.id)}">Edit</button>
                      <button type="button" class="btn btn--danger-outline" data-action="confirm-remove-contact" data-id="${escapeHtml(contact.id)}">Remove</button>
                    </div>
                  </li>
                `
                  )
                  .join('')}
              </ul>
            `
        }
      </section>
    </div>
  `;
}

export function renderLocationView(state) {
  const loc = state.location;
  const summary = getLocationSummary(loc);
  const mapUrl = loc.coords ? buildMapUrl(loc.coords.latitude, loc.coords.longitude) : null;
  const coordStr = loc.coords ? formatCoordinates(loc.coords) : null;

  return `
    <div class="page-header">
      <div class="page-header__row">
        <h1 class="page-title">Location Sharing</h1>
        ${renderStatusPill(summary.tone, summary.label)}
      </div>
      <p class="page-subtitle">
        Haven requests your location only when you tap Check Location or explicitly ask to include it in an SOS alert.
      </p>
    </div>

    <section class="card" aria-labelledby="location-controls-title">
      <div class="card__header">
        <div>
          <h2 class="card__title" id="location-controls-title">Current Browser Location</h2>
          <p class="card__meta">Browser permission state: <strong>${escapeHtml(loc.permissionState)}</strong></p>
        </div>
      </div>

      ${
        loc.status === 'loading'
          ? renderCallout('info', 'Requesting GPS coordinates…', '<p>Approve the browser prompt if asked. This may take a few seconds indoors.</p>')
          : loc.status === 'denied'
            ? renderCallout('danger', 'Location permission denied', `<p>${escapeHtml(loc.errorMessage || 'Allow location permission in your browser settings, then try again.')}</p>`)
            : loc.status === 'error' || loc.status === 'unavailable'
              ? renderCallout('warn', 'Location unavailable', `<p>${escapeHtml(loc.errorMessage || 'Could not obtain location.')}</p>`)
              : ''
      }

      ${
        loc.coords && mapUrl
          ? `
            <div class="fact-box" style="margin-top:1rem;">
              <div class="fact-box__label">Coordinates</div>
              <div class="fact-box__value mono">${escapeHtml(coordStr)}</div>
              <p class="card__meta">Accuracy ~${escapeHtml(String(loc.coords.accuracy))} meters · Updated ${escapeHtml(formatTimestamp(loc.coords.timestamp))}</p>
              <p style="margin:0.75rem 0 0; word-break:break-all;">
                <strong>Shareable Map Link:</strong>
                <a href="${escapeHtml(mapUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(mapUrl)}</a>
              </p>
            </div>
          `
          : `
            <div class="empty-state" style="margin-top:1rem;">
              <h3>No location coordinates stored</h3>
              <p>Tap <strong>Check My Location</strong> to ask your browser for your current coordinates and generate a shareable map link.</p>
            </div>
          `
      }

      <div class="btn-group" style="margin-top:1.25rem;">
        <button type="button" class="btn btn--primary" data-action="request-location" ${loc.status === 'loading' ? 'disabled' : ''}>
          ${loc.status === 'loading' ? 'Checking Location…' : loc.coords ? 'Refresh Location' : 'Check My Location'}
        </button>
        ${
          mapUrl
            ? `
              <button type="button" class="btn btn--secondary" data-action="copy-map-link">Copy Map Link</button>
              <button type="button" class="btn btn--secondary" data-action="share-location">Share Location</button>
              <button type="button" class="btn btn--danger-outline" data-action="clear-location">Clear Cached Location</button>
            `
            : ''
        }
      </div>
    </section>

    <section class="card card--subtle" aria-labelledby="location-privacy-title">
      <h2 class="card__title" id="location-privacy-title">How location works in a browser</h2>
      <p class="card__meta" style="margin-top:0.5rem;">
        Web browsers cannot track your location continuously in the background once a tab is closed or suspended. Coordinates fetched here stay in local storage on your device until you clear them or deliberately share them via Copy, Share, SMS, or a configured relay.
      </p>
    </section>
  `;
}

export function renderTimerView(state, uiState = {}) {
  const timer = state.timer;
  const now = Date.now();
  const remaining = timer.endsAt ? Math.max(0, timer.endsAt - now) : 0;
  const selectedPreset = uiState.timerPreset ?? timer.durationMinutes ?? 15;
  const timerSummary = getTimerSummary(timer, now);

  return `
    <div class="page-header">
      <div class="page-header__row">
        <h1 class="page-title">Safety Check-In Timer</h1>
        ${renderStatusPill(timerSummary.tone, timerSummary.label)}
      </div>
      <p class="page-subtitle">
        Set a check-in countdown before walking alone or taking transit. Keep this tab open so the browser can alert you if time runs out.
      </p>
    </div>

    <div class="grid-2">
      <section class="card" aria-labelledby="timer-control-title">
        <h2 class="card__title" id="timer-control-title">
          ${timer.status === 'active' ? 'Check-In Countdown Active' : timer.status === 'expired' ? 'Check-In Overdue' : 'Start a Safety Timer'}
        </h2>

        ${
          timer.status === 'active'
            ? `
              <div style="margin:1.25rem 0;">
                <div class="timer-readout" id="live-timer-readout">${formatTimeRemaining(remaining)}</div>
                <p class="card__meta">Ends at ${escapeHtml(formatTimestamp(timer.endsAt))}${timer.note ? ` · ${escapeHtml(timer.note)}` : ''}</p>
              </div>
              <div class="btn-group">
                <button type="button" class="btn btn--primary" data-action="timer-checkin">I'm Safe — Check In Now</button>
                <button type="button" class="btn btn--secondary" data-action="timer-extend">+10 min</button>
                <button type="button" class="btn btn--danger-outline" data-action="timer-cancel">Cancel Timer</button>
              </div>
            `
            : timer.status === 'expired'
              ? `
                <div style="margin:1rem 0;">
                  ${renderCallout(
                    'danger',
                    'Timer expired without check-in',
                    `<p>${timer.note ? `Trip note: ${escapeHtml(timer.note)}. ` : ''}No automatic SMS or emergency call was sent by the browser. Confirm you are safe or open the SOS flow now.</p>`
                  )}
                </div>
                <div class="btn-group">
                  <button type="button" class="btn btn--primary" data-action="timer-checkin">I'm Safe — Check In</button>
                  <button type="button" class="btn btn--sos" data-action="start-sos" data-source="timer">Open SOS Flow</button>
                  <button type="button" class="btn btn--secondary" data-action="timer-cancel">Dismiss</button>
                </div>
              `
              : `
                ${
                  timer.status === 'checked_in'
                    ? `<div style="margin:0.75rem 0;">${renderCallout('safe', 'Checked in safely', `<p>Completed at ${escapeHtml(formatTimestamp(timer.completedAt))}.</p>`)}</div>`
                    : ''
                }
                <form id="timer-form" class="form-grid" style="margin-top:0.75rem;">
                  <div class="field">
                    <span class="field__label">Duration preset</span>
                    <div class="preset-row" role="group" aria-label="Timer duration presets">
                      ${[15, 30, 60]
                        .map(
                          (mins) => `
                        <button
                          type="button"
                          class="preset-btn"
                          data-action="select-timer-preset"
                          data-minutes="${mins}"
                          aria-pressed="${Number(selectedPreset) === mins ? 'true' : 'false'}"
                        >${mins} min</button>
                      `
                        )
                        .join('')}
                    </div>
                  </div>

                  <div class="field">
                    <label class="field__label" for="timer-minutes">Custom minutes (1–480)</label>
                    <input id="timer-minutes" name="minutes" class="input tabular" type="number" min="1" max="480" value="${escapeHtml(String(selectedPreset))}" required />
                  </div>

                  <div class="field">
                    <label class="field__label" for="timer-note">Trip or context note (optional)</label>
                    <input id="timer-note" name="note" class="input" type="text" maxlength="120" placeholder="e.g. Evening train commute home" />
                  </div>

                  <button type="submit" class="btn btn--primary">Start Safety Timer</button>
                </form>
              `
        }
      </section>

      <section class="card card--subtle" aria-labelledby="timer-expiry-title">
        <h2 class="card__title" id="timer-expiry-title">What happens if the timer expires?</h2>
        <ul style="padding-left:1.25rem; margin:0.75rem 0 0; display:flex; flex-direction:column; gap:0.6rem; color:var(--ink-secondary);">
          <li><strong>While this tab is open:</strong> Haven switches to an <em>Overdue</em> state, highlights the warning across screens, plays an alert notification (if you granted notification permission), and puts a one-tap SOS shortcut on screen.</li>
          <li><strong>If you close the browser or lock your phone:</strong> Browsers suspend JavaScript timers when a tab is closed, so Haven cannot reliably wake up or send messages on its own.</li>
          <li><strong>No silent auto-dispatch:</strong> Haven never claims an alert was sent on expiry unless a configured server relay confirms delivery.</li>
        </ul>
      </section>
    </div>
  `;
}

export function renderGuideView() {
  return `
    <div class="page-header">
      <h1 class="page-title">Safety Guide &amp; Emergency Resources</h1>
      <p class="page-subtitle">
        Practical preparation steps and honest guidance on using a web companion alongside native phone emergency tools.
      </p>
    </div>

    <div class="grid-2">
      <section class="card" aria-labelledby="guide-prep-title">
        <h2 class="card__title" id="guide-prep-title">Before You Head Out</h2>
        <ol style="padding-left:1.25rem; margin:0.75rem 0 0; display:flex; flex-direction:column; gap:0.6rem;">
          <li><strong>Verify your local emergency numbers:</strong> Emergency numbers differ by country and region. Look up and save your local police, medical, transit security, and crisis helpline numbers directly in your phone's contacts.</li>
          <li><strong>Add 1–3 trusted contacts in Haven:</strong> Make sure their numbers include the country code so SMS handoff works cleanly when traveling.</li>
          <li><strong>Install Haven to your home screen:</strong> Adding this PWA makes it quick to open even offline, and test Demo Mode once so you know how the countdown and cancel flow feel.</li>
          <li><strong>Enable phone-native SOS too:</strong> iOS and Android have built-in hardware Emergency SOS shortcuts (power-button sequences) that work from the lock screen—use those alongside Haven.</li>
        </ol>
      </section>

      <section class="card" aria-labelledby="guide-numbers-title">
        <h2 class="card__title" id="guide-numbers-title">Emergency Numbers Are Region-Specific</h2>
        <p class="card__meta" style="margin-top:0.5rem;">
          Because Haven runs locally without guessing your jurisdiction, verify the correct emergency number where you are:
        </p>
        <ul style="padding-left:1.25rem; margin:0.75rem 0 0; display:flex; flex-direction:column; gap:0.5rem; color:var(--ink-secondary);">
          <li>Many European countries &amp; India: <strong>112</strong> (verify local police/women's helpline numbers in your state or city)</li>
          <li>United States &amp; Canada: <strong>911</strong></li>
          <li>United Kingdom: <strong>999</strong> or <strong>112</strong></li>
          <li>Australia: <strong>000</strong></li>
          <li>Other regions: check official government or municipal safety directories before traveling.</li>
        </ul>
        <div style="margin-top:1rem;">
          ${renderCallout('info', 'Immediate danger', '<p>Always use your device dialer to call local emergency services directly rather than relying on a browser page.</p>')}
        </div>
      </section>
    </div>

    <section class="card" aria-labelledby="guide-action-title">
      <h2 class="card__title" id="guide-action-title">If You Feel Unsafe While Out</h2>
      <div class="grid-2" style="margin-top:0.75rem;">
        <div class="fact-box">
          <div class="fact-box__label">1. Move toward visibility</div>
          <p style="margin:0.35rem 0 0; font-size:0.9375rem;">Head into an open shop, transit booth, hotel lobby, or well-lit area with staff or other people.</p>
        </div>
        <div class="fact-box">
          <div class="fact-box__label">2. Share deliberate status</div>
          <p style="margin:0.35rem 0 0; font-size:0.9375rem;">Use <strong>Start SOS Alert</strong> or <strong>Location Sharing</strong> to copy your OpenStreetMap link or open an SMS to a trusted contact.</p>
        </div>
      </div>
    </section>
  `;
}

export function renderSettingsView(state) {
  const isDemo = state.settings.demoMode || !state.serverCapabilities.webhookConfigured;

  return `
    <div class="page-header">
      <h1 class="page-title">Settings &amp; Privacy</h1>
      <p class="page-subtitle">
        Manage countdown timing, optional foreground shake activation, notification permissions, and all locally stored data.
      </p>
    </div>

    <div class="grid-2">
      <section class="card" aria-labelledby="settings-sos-title">
        <h2 class="card__title" id="settings-sos-title">Alert &amp; Trigger Preferences</h2>

        <div class="setting-row">
          <div class="setting-row__info">
            <p class="setting-row__title">SOS Countdown Duration</p>
            <p class="setting-row__desc">Time to cancel before an alert is prepared or forwarded.</p>
          </div>
          <select id="setting-countdown" class="select" aria-label="SOS countdown duration">
            ${[3, 5, 10]
              .map(
                (sec) =>
                  `<option value="${sec}" ${state.settings.countdownSeconds === sec ? 'selected' : ''}>${sec} seconds</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="setting-row">
          <div class="setting-row__info">
            <p class="setting-row__title">Practice / Demo Mode</p>
            <p class="setting-row__desc">
              ${
                state.serverCapabilities.webhookConfigured
                  ? 'Server relay is configured. Turn off Demo Mode only when ready to forward confirmed alerts.'
                  : 'No server messaging relay is configured. Alerts always prepare locally in Demo Mode and are never auto-sent.'
              }
            </p>
          </div>
          <label class="checkbox-target">
            <input
              id="setting-demo-mode"
              type="checkbox"
              ${isDemo ? 'checked' : ''}
              ${!state.serverCapabilities.webhookConfigured ? 'disabled' : ''}
              aria-label="Enable Demo Mode"
            />
          </label>
        </div>

        <div class="setting-row">
          <div class="setting-row__info">
            <p class="setting-row__title">Foreground Shake-to-SOS (Optional)</p>
            <p class="setting-row__desc">
              ${
                state.motion.supported
                  ? 'Works ONLY while this page is open in the foreground. Cannot detect shaking in the background or when the screen is locked.'
                  : 'Motion sensors (DeviceMotionEvent) are not supported or unavailable in this browser. Manual SOS remains available.'
              }
            </p>
          </div>
          <label class="checkbox-target">
            <input
              id="setting-shake-enabled"
              type="checkbox"
              ${state.settings.shakeEnabled ? 'checked' : ''}
              ${!state.motion.supported ? 'disabled' : ''}
              aria-label="Enable optional foreground shake trigger"
            />
          </label>
        </div>

        ${
          state.motion.supported
            ? `
              <div class="setting-row">
                <div class="setting-row__info">
                  <p class="setting-row__title">Shake Sensitivity</p>
                  <p class="setting-row__desc">
                    ${
                      state.motion.lastTestShakeAt
                        ? `Last foreground shake detected at ${escapeHtml(formatTimestamp(state.motion.lastTestShakeAt))}.`
                        : 'Requires two firm shakes within 1 second to reduce false triggers.'
                    }
                  </p>
                </div>
                <select id="setting-shake-sensitivity" class="select" aria-label="Shake sensitivity">
                  <option value="firm" ${state.settings.shakeSensitivity === 'firm' ? 'selected' : ''}>Firm (recommended)</option>
                  <option value="medium" ${state.settings.shakeSensitivity === 'medium' ? 'selected' : ''}>Medium</option>
                </select>
              </div>
            `
            : ''
        }

        <div class="setting-row">
          <div class="setting-row__info">
            <p class="setting-row__title">Timer Browser Notifications</p>
            <p class="setting-row__desc">
              Permission: <strong>${escapeHtml(state.notifications.permissionState)}</strong>. Used only for open-tab check-in reminders.
            </p>
          </div>
          <button type="button" class="btn btn--secondary" data-action="enable-notifications" ${
            !state.notifications.supported ? 'disabled' : ''
          }>
            ${
              !state.notifications.supported
                ? 'Unsupported'
                : state.notifications.permissionState === 'granted'
                  ? 'Notifications Allowed'
                  : 'Allow Notifications'
            }
          </button>
        </div>

        <form id="custom-note-form" class="form-grid" style="margin-top:1rem;">
          <div class="field">
            <label class="field__label" for="setting-sos-note">Default SOS Note (optional)</label>
            <input
              id="setting-sos-note"
              name="customSosNote"
              class="input"
              type="text"
              maxlength="160"
              placeholder="e.g. Call me back immediately if you see this."
              value="${escapeHtml(state.settings.customSosNote)}"
            />
          </div>
          <div>
            <button type="submit" class="btn btn--primary">Save Note</button>
          </div>
        </form>
      </section>

      <section class="card" aria-labelledby="settings-privacy-title">
        <h2 class="card__title" id="settings-privacy-title">Data Storage &amp; Privacy</h2>
        <p class="card__meta" style="margin-top:0.5rem;">
          Haven stores your contacts, preferences, active check-in timer, recent local log, and last fetched coordinates strictly in your browser's <span class="mono">localStorage</span>. No analytics, trackers, or third-party scripts are loaded.
        </p>

        <div class="btn-group" style="margin-top:1.25rem;">
          <button type="button" class="btn btn--secondary" data-action="export-data">Export Local Data (JSON)</button>
          <button type="button" class="btn btn--secondary" data-action="clear-location">Clear Cached Location</button>
          <button type="button" class="btn btn--secondary" data-action="clear-log">Clear Activity Log</button>
          <button type="button" class="btn btn--danger-outline" data-action="confirm-reset-all">Reset All Local Data</button>
        </div>

        <h3 style="margin:1.5rem 0 0.5rem; font-size:1rem;">Recent Local Activity (${state.activityLog.length})</h3>
        ${
          state.activityLog.length === 0
            ? '<p class="card__meta">No local activity recorded yet.</p>'
            : `
              <ul style="padding-left:1.1rem; margin:0; display:flex; flex-direction:column; gap:0.45rem; font-size:0.875rem; color:var(--ink-secondary);">
                ${state.activityLog
                  .slice(0, 8)
                  .map(
                    (entry) =>
                      `<li><strong>${escapeHtml(entry.summary)}</strong> <span class="mono" style="font-size:0.75rem;">(${escapeHtml(formatTimestamp(entry.timestamp))})</span></li>`
                  )
                  .join('')}
              </ul>
            `
        }
      </section>
    </div>
  `;
}

export function renderSosDialog(state) {
  const { sos, location } = state;
  if (sos.phase === 'countdown') {
    const pct = Math.max(0, Math.min(100, Math.round((sos.remainingSeconds / sos.totalSeconds) * 100)));
    const sourceLabel =
      sos.triggeredBy === 'shake'
        ? 'Triggered by foreground shake'
        : sos.triggeredBy === 'timer'
          ? 'Opened from overdue check-in timer'
          : 'Triggered manually';

    return `
      <h2 id="sos-dialog-title" class="page-title" style="font-size:1.5rem;">Preparing SOS Alert</h2>
      <p id="sos-dialog-desc" class="card__meta" style="margin-bottom:1rem;">
        ${escapeHtml(sourceLabel)}. Cancel anytime before the countdown ends—nothing has been sent yet.
      </p>

      <div class="countdown-ring" aria-live="assertive">
        <span class="countdown-ring__num">${sos.remainingSeconds}</span>
        <span>seconds until alert is prepared</span>
        <div class="progress-track" aria-hidden="true">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
      </div>

      <div class="stack" style="margin-top:1.25rem;">
        <button type="button" class="btn btn--primary btn--full" style="min-height:56px; font-size:1.0625rem;" data-action="cancel-sos">
          Cancel SOS (Esc)
        </button>
        <button type="button" class="btn btn--sos btn--full" data-action="confirm-sos-now">
          Prepare Alert Now
        </button>
      </div>
    `;
  }

  const record = sos.alertRecord;
  if (!record) return '';

  const bannerTone =
    record.deliveryState === 'delivered'
      ? 'safe'
      : record.deliveryState === 'failed'
        ? 'danger'
        : 'info';

  return `
    <div class="page-header__row" style="margin-bottom:0.75rem;">
      <h2 id="sos-dialog-title" class="page-title" style="font-size:1.45rem;">${escapeHtml(record.headline)}</h2>
      ${renderStatusPill(
        bannerTone,
        record.deliveryState === 'delivered'
          ? 'Relay Confirmed'
          : record.deliveryState === 'failed'
            ? 'Not Delivered'
            : 'Demo / Not Sent'
      )}
    </div>

    <div id="sos-dialog-desc" style="margin-bottom:1rem;">
      ${renderCallout(bannerTone, 'Delivery status', `<p>${escapeHtml(record.statusDetail)}</p>`)}
    </div>

    <div class="fact-box" style="margin-bottom:1rem;">
      <div class="fact-box__label">Location included</div>
      ${
        record.hasLocation && record.mapUrl
          ? `<div class="fact-box__value mono">${escapeHtml(formatCoordinates(record.coords))}</div>
             <p class="card__meta"><a href="${escapeHtml(record.mapUrl)}" target="_blank" rel="noopener noreferrer">Open map link</a></p>`
          : `<p class="card__meta" style="margin-top:0.25rem;">Location is not attached yet (${escapeHtml(location.status)}).</p>
             <button type="button" class="btn btn--secondary" style="margin-top:0.5rem;" data-action="sos-fetch-location" ${
               location.status === 'loading' ? 'disabled' : ''
             }>
               ${location.status === 'loading' ? 'Checking Location…' : 'Fetch & Include Location'}
             </button>`
      }
    </div>

    <div class="field" style="margin-bottom:1rem;">
      <label class="field__label" for="sos-prepared-message">Prepared alert message</label>
      <textarea id="sos-prepared-message" class="textarea mono" rows="5" readonly style="font-size:0.85rem;">${escapeHtml(record.message)}</textarea>
    </div>

    <div class="btn-group" style="margin-bottom:1rem;">
      <button type="button" class="btn btn--primary" data-action="copy-sos-message">Copy Message &amp; Link</button>
      <button type="button" class="btn btn--secondary" data-action="share-sos-message">Share via Device</button>
      ${
        record.deliveryState === 'failed'
          ? '<button type="button" class="btn btn--sos" data-action="retry-sos-relay">Retry Relay</button>'
          : ''
      }
    </div>

    ${
      record.selectedContacts.length > 0
        ? `
          <div style="margin-bottom:1rem;">
            <p class="field__label" style="margin-bottom:0.4rem;">Hand off to your SMS app (you must tap Send):</p>
            <div class="btn-group">
              ${record.selectedContacts
                .map(
                  (c) =>
                    `<a class="btn btn--secondary" href="${escapeHtml(c.smsUri)}">SMS ${escapeHtml(c.name)}</a>`
                )
                .join('')}
            </div>
          </div>
        `
        : `<p class="card__meta" style="margin-bottom:1rem;">No trusted contacts are selected. <a href="#contacts" data-action="close-sos-go-contacts">Add or select contacts</a>.</p>`
    }

    <div class="btn-group" style="justify-content:space-between; border-top:1px solid var(--border-subtle); padding-top:0.85rem;">
      <span class="field__hint">In immediate danger, dial your local emergency number.</span>
      <button type="button" class="btn btn--secondary" data-action="close-sos">Done</button>
    </div>
  `;
}
