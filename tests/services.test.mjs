import test from 'node:test';
import assert from 'node:assert/strict';

import { buildMapUrl, formatCoordinates, mapGeolocationError } from '../public/src/services/location.js';
import { createShakeDetector } from '../public/src/services/motion.js';
import { buildAlertMessage, buildSmsUri, prepareAndDispatchSos } from '../public/src/services/delivery.js';

test('location helpers build OpenStreetMap URL and map error codes honestly', () => {
  assert.equal(buildMapUrl(NaN, 77), null);
  assert.equal(
    buildMapUrl(12.9715987, 77.5945627),
    'https://www.openstreetmap.org/?mlat=12.971599&mlon=77.594563#map=17/12.971599/77.594563'
  );
  assert.equal(formatCoordinates({ latitude: 12.971598, longitude: 77.594562 }), '12.97160, 77.59456');

  assert.equal(mapGeolocationError({ code: 1 }).status, 'denied');
  assert.equal(mapGeolocationError({ code: 3 }).status, 'error');
});

test('buildAlertMessage and buildSmsUri accurately reflect demo mode and missing location', () => {
  const noLoc = buildAlertMessage({ coords: null, isDemo: true, triggeredBy: 'manual', createdAt: 1700000000000 });
  assert.match(noLoc, /DEMO \/ PRACTICE ALERT/);
  assert.match(noLoc, /Location: Not available/);

  const withLoc = buildAlertMessage({
    coords: { latitude: 37.7749, longitude: -122.4194, accuracy: 18 },
    note: 'Near station',
    isDemo: false,
    triggeredBy: 'manual',
    createdAt: 1700000000000
  });
  assert.match(withLoc, /SOS ALERT/);
  assert.match(withLoc, /Near station/);
  assert.match(withLoc, /openstreetmap\.org/);

  const uri = buildSmsUri('+1 (555) 234-5678', 'Hello');
  assert.equal(uri, 'sms:+15552345678?body=Hello');
});

test('prepareAndDispatchSos never claims delivery in demo mode or on relay failure', async () => {
  const contacts = [{ id: 'c1', name: 'Maya', phone: '+15551234567', selected: true }];

  const unconfigured = await prepareAndDispatchSos({
    contacts,
    demoMode: false,
    webhookConfigured: false
  });
  assert.equal(unconfigured.deliveryState, 'demo_prepared');
  assert.equal(unconfigured.isDemo, true);

  const offline = await prepareAndDispatchSos({
    contacts,
    demoMode: false,
    webhookConfigured: true,
    online: false
  });
  assert.equal(offline.deliveryState, 'failed');

  const failedRelay = await prepareAndDispatchSos({
    contacts,
    demoMode: false,
    webhookConfigured: true,
    online: true,
    fetchImpl: async () => new Response(JSON.stringify({ delivered: false, error: 'Gateway error' }), { status: 502 })
  });
  assert.equal(failedRelay.deliveryState, 'failed');
  assert.match(failedRelay.statusDetail, /Gateway error/);

  const succeededRelay = await prepareAndDispatchSos({
    contacts,
    demoMode: false,
    webhookConfigured: true,
    online: true,
    fetchImpl: async () => new Response(JSON.stringify({ delivered: true }), { status: 200 })
  });
  assert.equal(succeededRelay.deliveryState, 'delivered');
});

test('shake detector requires two separated spikes and honors cooldown', () => {
  const detector = createShakeDetector({ sensitivity: 'firm', requiredPeaks: 2, peakWindowMs: 900, cooldownMs: 5000 });

  // Single strong spike should not trigger yet
  assert.equal(detector.processSample({ x: 25, y: 0, z: 0 }, 1000).triggered, false);
  // Same physical spike 40ms later should be debounced
  assert.equal(detector.processSample({ x: 25, y: 0, z: 0 }, 1040).triggered, false);
  // Second distinct spike 250ms later triggers
  assert.equal(detector.processSample({ x: 24, y: 2, z: 0 }, 1250).triggered, true);
  // Immediate follow-up is in cooldown
  assert.equal(detector.processSample({ x: 24, y: 2, z: 0 }, 2000).coolingDown, true);
});
