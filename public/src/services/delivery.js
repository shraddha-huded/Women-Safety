import { buildMapUrl, formatCoordinates } from './location.js';

export function buildAlertMessage({
  coords = null,
  note = '',
  isDemo = true,
  triggeredBy = 'manual',
  createdAt = Date.now()
} = {}) {
  const lines = [];
  if (isDemo) {
    lines.push('[DEMO / PRACTICE ALERT - Not an automated emergency dispatch]');
  } else {
    lines.push('SOS ALERT: I need help and am sharing my safety status.');
  }

  if (note && note.trim()) {
    lines.push(`Note: ${note.trim()}`);
  }

  const mapUrl = coords ? buildMapUrl(coords.latitude, coords.longitude) : null;
  const coordText = coords ? formatCoordinates(coords) : null;

  if (mapUrl && coordText) {
    lines.push(`Location: ${coordText} (accuracy ~${coords.accuracy ?? '?'}m)`);
    lines.push(`Map: ${mapUrl}`);
  } else {
    lines.push('Location: Not available (browser permission not granted or unavailable).');
  }

  const timeLabel = new Date(createdAt).toLocaleString();
  lines.push(`Prepared: ${timeLabel} (${triggeredBy} trigger)`);
  return lines.join('\n');
}

export function buildSmsUri(phone, messageBody) {
  const cleanPhone = String(phone ?? '').replace(/[^\d+]/g, '');
  if (!cleanPhone) return null;
  return `sms:${cleanPhone}?body=${encodeURIComponent(String(messageBody ?? ''))}`;
}

export async function prepareAndDispatchSos({
  contacts = [],
  coords = null,
  note = '',
  demoMode = true,
  webhookConfigured = false,
  triggeredBy = 'manual',
  online = true,
  fetchImpl = globalThis.fetch
} = {}) {
  const selectedContacts = contacts.filter((c) => c.selected);
  const createdAt = Date.now();
  const effectiveDemo = Boolean(demoMode || !webhookConfigured);
  const message = buildAlertMessage({
    coords,
    note,
    isDemo: effectiveDemo,
    triggeredBy,
    createdAt
  });
  const mapUrl = coords ? buildMapUrl(coords.latitude, coords.longitude) : null;

  const baseRecord = {
    createdAt,
    triggeredBy,
    selectedContacts: selectedContacts.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      smsUri: buildSmsUri(c.phone, message)
    })),
    hasLocation: Boolean(coords),
    coords,
    mapUrl,
    message,
    isDemo: effectiveDemo,
    webhookConfigured
  };

  if (effectiveDemo) {
    const reason = !webhookConfigured
      ? 'No messaging backend is configured on this server. Nothing was sent automatically.'
      : 'Demo mode is enabled in Settings. Nothing was sent automatically.';
    return {
      ...baseRecord,
      deliveryState: 'demo_prepared',
      headline: 'Alert prepared locally (Demo Mode)',
      statusDetail: `${reason} Use Copy, Share, or your SMS app below if you want to send it manually.`,
      logSummary: 'Prepared SOS alert in local Demo Mode (not sent)'
    };
  }

  if (!online) {
    return {
      ...baseRecord,
      deliveryState: 'failed',
      headline: 'Alert could not be sent (Offline)',
      statusDetail: 'You are currently offline, so the relay endpoint could not be reached. Use your SMS app directly or retry when back online.',
      logSummary: 'SOS relay delivery failed (device offline)'
    };
  }

  if (selectedContacts.length === 0) {
    return {
      ...baseRecord,
      deliveryState: 'failed',
      headline: 'No trusted contacts selected',
      statusDetail: 'Select at least one trusted contact before sending through the relay, or share manually below.',
      logSummary: 'SOS relay skipped (no trusted contacts selected)'
    };
  }

  try {
    const response = await fetchImpl('/api/sos-relay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        triggeredBy,
        createdAt,
        message,
        mapUrl,
        coords,
        recipients: selectedContacts.map((c) => ({ name: c.name, phone: c.phone }))
      })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.delivered !== true) {
      const errMsg = payload?.error || `Server responded with status ${response.status}.`;
      return {
        ...baseRecord,
        deliveryState: 'failed',
        headline: 'Relay delivery failed',
        statusDetail: `${errMsg} No delivery was confirmed. Retry below or send manually using SMS/Share.`,
        logSummary: 'SOS relay delivery failed'
      };
    }

    return {
      ...baseRecord,
      deliveryState: 'delivered',
      headline: 'Alert forwarded to configured relay',
      statusDetail: `Relay confirmed receipt for ${selectedContacts.length} contact(s) at ${new Date().toLocaleTimeString()}.`,
      logSummary: `SOS alert accepted by configured relay for ${selectedContacts.length} contact(s)`
    };
  } catch (err) {
    return {
      ...baseRecord,
      deliveryState: 'failed',
      headline: 'Relay connection failed',
      statusDetail: `${err?.message || 'Network error'} — no alert was delivered. Retry or use manual SMS/Share.`,
      logSummary: 'SOS relay connection failed'
    };
  }
}
