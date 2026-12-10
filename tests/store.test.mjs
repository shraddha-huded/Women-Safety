import test from 'node:test';
import assert from 'node:assert/strict';

import { createMemoryStorage } from '../public/src/state/storage.js';
import { createStore, validateContactInput } from '../public/src/state/store.js';

test('validateContactInput rejects invalid inputs and cleans valid ones', () => {
  const empty = validateContactInput({ name: '   ', phone: '' });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.name);
  assert.ok(empty.errors.phone);

  const shortPhone = validateContactInput({ name: 'Maya', phone: '12345' });
  assert.equal(shortPhone.valid, false);
  assert.ok(shortPhone.errors.phone);

  const ok = validateContactInput({
    name: '  Maya Rao  ',
    phone: ' +1 (555) 234-5678 ',
    relationship: ' Sister '
  });
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.cleaned, {
    name: 'Maya Rao',
    phone: '+1 (555) 234-5678',
    relationship: 'Sister'
  });
});

test('contact CRUD persists cleanly and supports edit, toggle, remove, and reset', () => {
  const storage = createMemoryStorage();
  const store1 = createStore({ storage });

  assert.equal(store1.getState().contacts.length, 0);

  const added = store1.addContact({ name: 'Ananya', phone: '+91 98765 43210', relationship: 'Friend' });
  assert.equal(added.ok, true);
  const contactId = added.contact.id;

  store1.updateContact(contactId, { name: 'Ananya S', phone: '+91 98765 43210', relationship: 'Colleague' });
  store1.toggleContactSelected(contactId);

  // Reload from the same storage adapter
  const store2 = createStore({ storage });
  assert.equal(store2.getState().contacts.length, 1);
  assert.equal(store2.getState().contacts[0].name, 'Ananya S');
  assert.equal(store2.getState().contacts[0].selected, false);

  assert.equal(store2.removeContact(contactId), true);
  assert.equal(store2.getState().contacts.length, 0);

  store2.addContact({ name: 'Priya', phone: '5551234567' });
  store2.resetAllData();
  assert.equal(store2.getState().contacts.length, 0);
  assert.equal(store2.getState().activityLog.length, 0);
});

test('safety timer transitions across active, extend, expire, and check-in', () => {
  const storage = createMemoryStorage();
  const store = createStore({ storage });

  const bad = store.startTimer(0);
  assert.equal(bad.ok, false);

  const startMs = 1_000_000;
  const started = store.startTimer(15, 'Walking home', startMs);
  assert.equal(started.ok, true);
  assert.equal(store.getState().timer.status, 'active');
  assert.equal(store.getState().timer.endsAt, startMs + 15 * 60 * 1000);

  assert.equal(store.extendTimer(10), true);
  assert.equal(store.getState().timer.endsAt, startMs + 25 * 60 * 1000);

  // Not yet due
  assert.equal(store.expireTimerIfDue(startMs + 24 * 60 * 1000), false);
  assert.equal(store.getState().timer.status, 'active');

  // Past deadline
  assert.equal(store.expireTimerIfDue(startMs + 26 * 60 * 1000), true);
  assert.equal(store.getState().timer.status, 'expired');

  // User checks in safely after expiry
  assert.equal(store.checkInSafe(startMs + 27 * 60 * 1000), true);
  assert.equal(store.getState().timer.status, 'checked_in');
});

test('SOS countdown supports cancel before completion', () => {
  const storage = createMemoryStorage();
  const store = createStore({ storage });

  store.updateSettings({ countdownSeconds: 3 });
  store.beginSosCountdown('manual');
  assert.equal(store.getState().sos.phase, 'countdown');
  assert.equal(store.getState().sos.remainingSeconds, 3);

  assert.equal(store.tickSosCountdown(), false);
  assert.equal(store.getState().sos.remainingSeconds, 2);

  store.cancelSos();
  assert.equal(store.getState().sos.phase, 'closed');
});
