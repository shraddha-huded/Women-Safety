import { createStore, ALLOWED_ROUTES } from './state/store.js';
import { exportStoredSnapshot } from './state/storage.js';
import { buildMapUrl, queryLocationPermission, requestCurrentLocation } from './services/location.js';
import {
  createShakeDetector,
  isMotionSupported,
  requestMotionPermission
} from './services/motion.js';
import { prepareAndDispatchSos } from './services/delivery.js';
import {
  getNotificationPermission,
  isNotificationsSupported,
  requestNotificationPermission,
  showLocalNotification
} from './services/notifications.js';
import { createFocusTrapController, escapeHtml, formatTimeRemaining } from './ui/components.js';
import {
  renderContactsView,
  renderGuideView,
  renderHomeView,
  renderLocationView,
  renderSettingsView,
  renderSosDialog,
  renderTimerView
} from './ui/views.js';

const store = createStore({
  initialOnline: typeof navigator !== 'undefined' ? navigator.onLine : true
});

const uiState = {
  editingContactId: null,
  contactFormErrors: {},
  contactDraft: null,
  timerPreset: 15,
  pendingConfirm: null
};

const viewRoot = document.getElementById('view-root');
const networkPill = document.getElementById('network-pill');
const modePill = document.getElementById('mode-pill');
const globalBannerSlot = document.getElementById('global-banner-slot');
const toastRegion = document.getElementById('toast-region');

const sosBackdrop = document.getElementById('sos-modal');
const sosDialog = document.getElementById('sos-dialog');
const sosDialogContent = document.getElementById('sos-dialog-content');

const genericBackdrop = document.getElementById('generic-modal');
const genericDialog = document.getElementById('generic-dialog');
const genericDialogContent = document.getElementById('generic-dialog-content');

const sosModalTrap = createFocusTrapController(sosBackdrop, sosDialog, () => {
  store.cancelSos();
});

const genericModalTrap = createFocusTrapController(genericBackdrop, genericDialog, () => {
  closeGenericModal();
});

const shakeDetector = createShakeDetector({ sensitivity: store.getState().settings.shakeSensitivity });
let motionListenerAttached = false;
let sosIntervalId = null;
let toastTimerId = null;

function openGenericModal(title, bodyHtml, confirmLabel, onConfirm, isDanger = false) {
  uiState.pendingConfirm = onConfirm;
  genericDialogContent.innerHTML = `
    <h2 id="generic-dialog-title" class="card__title" style="font-size:1.25rem;">${escapeHtml(title)}</h2>
    <p class="card__meta" style="margin:0.6rem 0 1.25rem;">${bodyHtml}</p>
    <div class="btn-group" style="justify-content:flex-end;">
      <button type="button" class="btn btn--secondary" data-action="close-generic-modal">Cancel</button>
      <button type="button" class="btn ${isDanger ? 'btn--sos' : 'btn--primary'}" data-action="confirm-generic-modal">${escapeHtml(confirmLabel)}</button>
    </div>
  `;
  genericModalTrap.open();
}

function closeGenericModal() {
  uiState.pendingConfirm = null;
  genericModalTrap.close();
}

function showToast(message) {
  if (!message) return;
  toastRegion.innerHTML = `<div class="toast" role="status">${escapeHtml(message)}</div>`;
  if (toastTimerId) clearTimeout(toastTimerId);
  toastTimerId = setTimeout(() => {
    toastRegion.innerHTML = '';
  }, 3500);
}

function syncRouteFromHash() {
  const hash = (window.location.hash || '#home').replace(/^#/, '').toLowerCase();
  const route = ALLOWED_ROUTES.includes(hash) ? hash : 'home';
  if (window.location.hash !== `#${route}`) {
    window.history.replaceState(null, '', `#${route}`);
  }
  store.setRoute(route);
}

function updateNavActiveState(route) {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    if (el.getAttribute('data-nav') === route) {
      el.setAttribute('aria-current', 'page');
    } else {
      el.removeAttribute('aria-current');
    }
  });
}

function updateTopChrome(state) {
  networkPill.textContent = state.online ? 'Online' : 'Offline';
  networkPill.className = `status-pill ${state.online ? 'status-pill--safe' : 'status-pill--warn'}`;

  const isDemo = state.settings.demoMode || !state.serverCapabilities.webhookConfigured;
  modePill.textContent = isDemo ? 'Demo Mode' : 'Relay Ready';
  modePill.className = `status-pill ${isDemo ? 'status-pill--info' : 'status-pill--safe'}`;

  const banners = [];
  if (!state.online) {
    banners.push(
      `<div class="global-banner global-banner--warn"><span>You are offline. Local contacts, timer, and SMS handoff links still work; online relays and map tiles require connectivity.</span></div>`
    );
  }
  if (state.timer.status === 'expired' && state.route !== 'timer') {
    banners.push(
      `<div class="global-banner global-banner--danger">
        <span><strong>Safety timer expired.</strong> Confirm you are safe or open SOS.</span>
        <div class="btn-group">
          <button type="button" class="btn btn--secondary" style="min-height:36px; padding:0 0.75rem;" data-action="timer-checkin">I'm Safe</button>
          <button type="button" class="btn btn--sos" style="min-height:36px; padding:0 0.75rem;" data-action="start-sos" data-source="timer">SOS</button>
        </div>
      </div>`
    );
  }
  globalBannerSlot.innerHTML = banners.join('');
}

function renderActiveView(state) {
  updateNavActiveState(state.route);
  updateTopChrome(state);

  let html = '';
  switch (state.route) {
    case 'contacts':
      html = renderContactsView(state, uiState);
      break;
    case 'location':
      html = renderLocationView(state);
      break;
    case 'timer':
      html = renderTimerView(state, uiState);
      break;
    case 'guide':
      html = renderGuideView(state);
      break;
    case 'settings':
      html = renderSettingsView(state);
      break;
    case 'home':
    default:
      html = renderHomeView(state);
      break;
  }
  viewRoot.innerHTML = html;

  if (state.sos.phase === 'closed') {
    if (sosModalTrap.isOpen()) {
      sosModalTrap.close();
    }
  } else {
    sosDialogContent.innerHTML = renderSosDialog(state);
    if (!sosModalTrap.isOpen()) {
      sosModalTrap.open();
    }
  }
}

async function handleRequestLocation() {
  store.setLocationState({ status: 'loading', errorMessage: null });
  const result = await requestCurrentLocation();
  if (result.ok) {
    store.setLocationState({
      status: 'available',
      permissionState: result.permissionState,
      coords: result.coords,
      errorMessage: null
    });
    showToast('Location updated.');
  } else {
    store.setLocationState({
      status: result.status,
      permissionState: result.permissionState,
      errorMessage: result.message
    });
    showToast(result.message);
  }
}

async function finalizeSosTrigger() {
  clearSosCountdownTimer();
  const state = store.getState();
  const record = await prepareAndDispatchSos({
    contacts: state.contacts,
    coords: state.location.coords,
    note: state.settings.customSosNote,
    demoMode: state.settings.demoMode,
    webhookConfigured: state.serverCapabilities.webhookConfigured,
    triggeredBy: state.sos.triggeredBy,
    online: state.online
  });
  store.setSosStatus(record);
}

function clearSosCountdownTimer() {
  if (sosIntervalId) {
    clearInterval(sosIntervalId);
    sosIntervalId = null;
  }
}

function startSosFlow(source = 'manual') {
  clearSosCountdownTimer();
  store.beginSosCountdown(source);
  sosIntervalId = setInterval(() => {
    const done = store.tickSosCountdown();
    if (done) {
      finalizeSosTrigger();
    }
  }, 1000);
}

function handleDeviceMotion(event) {
  const state = store.getState();
  if (!state.settings.shakeEnabled || document.visibilityState !== 'visible') return;
  if (state.sos.phase !== 'closed') return;

  const accel = event.acceleration || event.accelerationIncludingGravity;
  const result = shakeDetector.processSample(accel);
  if (result.triggered) {
    store.setMotionState({ lastTestShakeAt: Date.now() });
    startSosFlow('shake');
  }
}

function syncMotionListener() {
  const state = store.getState();
  const shouldListen = state.motion.supported && state.settings.shakeEnabled;
  shakeDetector.setSensitivity(state.settings.shakeSensitivity);

  if (shouldListen && !motionListenerAttached) {
    window.addEventListener('devicemotion', handleDeviceMotion);
    motionListenerAttached = true;
    store.setMotionState({ active: true });
  } else if (!shouldListen && motionListenerAttached) {
    window.removeEventListener('devicemotion', handleDeviceMotion);
    motionListenerAttached = false;
    store.setMotionState({ active: false });
  }
}

async function copyTextToClipboard(text, successMsg) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
      return;
    }
  } catch {
    // Fallback below
  }
  showToast('Clipboard access unavailable in this browser. Copy from the text box manually.');
}

async function shareViaWebShare(title, text, url) {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      showToast('Shared via your device.');
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  await copyTextToClipboard(url ? `${text}\n${url}` : text, 'Web Share unavailable — copied to clipboard instead.');
}

// Global click delegation
document.addEventListener('click', async (event) => {
  const navLink = event.target.closest('[data-nav]');
  if (navLink) {
    const targetRoute = navLink.getAttribute('data-nav');
    if (targetRoute) {
      uiState.contactFormErrors = {};
      store.setRoute(targetRoute);
    }
  }

  const actionEl = event.target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.getAttribute('data-action');
  const id = actionEl.getAttribute('data-id');

  switch (action) {
    case 'start-sos': {
      const source = actionEl.getAttribute('data-source') || 'manual';
      startSosFlow(source);
      break;
    }
    case 'cancel-sos': {
      clearSosCountdownTimer();
      store.cancelSos();
      showToast('SOS alert canceled.');
      break;
    }
    case 'confirm-sos-now': {
      await finalizeSosTrigger();
      break;
    }
    case 'close-sos': {
      clearSosCountdownTimer();
      store.cancelSos();
      break;
    }
    case 'close-sos-go-contacts': {
      event.preventDefault();
      clearSosCountdownTimer();
      store.cancelSos();
      window.location.hash = '#contacts';
      store.setRoute('contacts');
      break;
    }
    case 'sos-fetch-location': {
      await handleRequestLocation();
      if (store.getState().sos.phase === 'status') {
        await finalizeSosTrigger();
      }
      break;
    }
    case 'retry-sos-relay': {
      await finalizeSosTrigger();
      break;
    }
    case 'copy-sos-message': {
      const msg = store.getState().sos.alertRecord?.message;
      if (msg) await copyTextToClipboard(msg, 'Prepared alert copied to clipboard.');
      break;
    }
    case 'share-sos-message': {
      const rec = store.getState().sos.alertRecord;
      if (rec) await shareViaWebShare('Haven SOS Alert', rec.message, rec.mapUrl || undefined);
      break;
    }
    case 'request-location': {
      await handleRequestLocation();
      break;
    }
    case 'copy-map-link': {
      const coords = store.getState().location.coords;
      const url = coords ? buildMapUrl(coords.latitude, coords.longitude) : null;
      if (url) await copyTextToClipboard(url, 'Map link copied to clipboard.');
      break;
    }
    case 'share-location': {
      const coords = store.getState().location.coords;
      const url = coords ? buildMapUrl(coords.latitude, coords.longitude) : null;
      if (url) await shareViaWebShare('My Current Location', `Here is my current location: ${url}`, url);
      break;
    }
    case 'clear-location': {
      store.clearCachedLocation();
      showToast('Cached location cleared.');
      break;
    }
    case 'edit-contact': {
      uiState.editingContactId = id;
      uiState.contactFormErrors = {};
      uiState.contactDraft = null;
      renderActiveView(store.getState());
      document.getElementById('contact-name')?.focus();
      break;
    }
    case 'cancel-edit-contact': {
      uiState.editingContactId = null;
      uiState.contactFormErrors = {};
      uiState.contactDraft = null;
      renderActiveView(store.getState());
      break;
    }
    case 'confirm-remove-contact': {
      const contact = store.getState().contacts.find((c) => c.id === id);
      if (!contact) break;
      openGenericModal(
        'Remove trusted contact?',
        `Remove <strong>${escapeHtml(contact.name)}</strong> (${escapeHtml(contact.phone)}) from your saved contacts?`,
        'Remove Contact',
        () => {
          if (uiState.editingContactId === id) {
            uiState.editingContactId = null;
            uiState.contactDraft = null;
          }
          store.removeContact(id);
          showToast('Contact removed.');
        },
        true
      );
      break;
    }
    case 'select-timer-preset': {
      const mins = Number(actionEl.getAttribute('data-minutes'));
      uiState.timerPreset = mins;
      const input = document.getElementById('timer-minutes');
      if (input) input.value = String(mins);
      renderActiveView(store.getState());
      break;
    }
    case 'timer-checkin': {
      store.checkInSafe();
      showToast('Checked in safely.');
      break;
    }
    case 'timer-extend': {
      store.extendTimer(10);
      showToast('Timer extended by 10 minutes.');
      break;
    }
    case 'timer-cancel': {
      store.cancelTimer();
      showToast('Safety timer canceled.');
      break;
    }
    case 'enable-notifications': {
      const perm = await requestNotificationPermission();
      store.setNotificationState({
        supported: isNotificationsSupported(),
        permissionState: perm
      });
      store.updateSettings({ timerNotifications: perm === 'granted' });
      showToast(perm === 'granted' ? 'Timer notifications enabled.' : `Notification permission: ${perm}.`);
      break;
    }
    case 'export-data': {
      const json = exportStoredSnapshot(store.getState());
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `haven-safety-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported local data.');
      break;
    }
    case 'clear-log': {
      store.clearActivityLog();
      showToast('Activity log cleared.');
      break;
    }
    case 'confirm-reset-all': {
      openGenericModal(
        'Reset all local Haven data?',
        'This permanently removes all saved contacts, settings, cached location, active timer, and activity logs from this browser.',
        'Reset Everything',
        () => {
          uiState.editingContactId = null;
          uiState.contactDraft = null;
          uiState.contactFormErrors = {};
          store.resetAllData();
          syncMotionListener();
          showToast('All local data cleared.');
        },
        true
      );
      break;
    }
    case 'close-generic-modal': {
      closeGenericModal();
      break;
    }
    case 'confirm-generic-modal': {
      const cb = uiState.pendingConfirm;
      closeGenericModal();
      if (typeof cb === 'function') cb();
      break;
    }
  }
});

// Form submissions & input changes
document.addEventListener('submit', (event) => {
  const form = event.target;
  if (form.id === 'contact-form') {
    event.preventDefault();
    const formData = new FormData(form);
    const contactId = String(formData.get('contactId') || '');
    const payload = {
      name: String(formData.get('name') || ''),
      phone: String(formData.get('phone') || ''),
      relationship: String(formData.get('relationship') || '')
    };

    const result = contactId
      ? store.updateContact(contactId, payload)
      : store.addContact(payload);

    if (!result.ok) {
      uiState.contactFormErrors = result.errors;
      uiState.contactDraft = payload;
      renderActiveView(store.getState());
    } else {
      uiState.editingContactId = null;
      uiState.contactFormErrors = {};
      uiState.contactDraft = null;
      showToast(contactId ? 'Contact updated.' : 'Trusted contact saved.');
    }
  } else if (form.id === 'timer-form') {
    event.preventDefault();
    const formData = new FormData(form);
    const minutes = Number(formData.get('minutes'));
    const note = String(formData.get('note') || '');
    const result = store.startTimer(minutes, note);
    if (!result.ok) {
      showToast(result.error);
    } else {
      showToast(`Check-in timer started for ${Math.round(minutes)} minutes.`);
    }
  } else if (form.id === 'custom-note-form') {
    event.preventDefault();
    const formData = new FormData(form);
    store.updateSettings({ customSosNote: String(formData.get('customSosNote') || '') });
    showToast('Default SOS note saved.');
  }
});

document.addEventListener('change', async (event) => {
  const target = event.target;
  if (target.matches('input[data-action="toggle-contact"]')) {
    const id = target.getAttribute('data-id');
    store.toggleContactSelected(id);
    return;
  }
  if (target.id === 'setting-countdown') {
    store.updateSettings({ countdownSeconds: Number(target.value) });
    showToast('SOS countdown updated.');
  } else if (target.id === 'setting-demo-mode') {
    store.updateSettings({ demoMode: target.checked });
    showToast(target.checked ? 'Demo mode enabled.' : 'Live server relay mode enabled.');
  } else if (target.id === 'setting-shake-sensitivity') {
    store.updateSettings({ shakeSensitivity: target.value === 'medium' ? 'medium' : 'firm' });
    syncMotionListener();
    showToast('Shake sensitivity updated.');
  } else if (target.id === 'setting-shake-enabled') {
    if (target.checked) {
      const perm = await requestMotionPermission();
      if (perm !== 'granted') {
        target.checked = false;
        store.updateSettings({ shakeEnabled: false });
        store.setMotionState({ permissionState: perm });
        showToast('Motion permission was denied. Manual SOS remains active.');
        return;
      }
      store.setMotionState({ permissionState: 'granted' });
      store.updateSettings({ shakeEnabled: true });
      syncMotionListener();
      showToast('Foreground shake trigger enabled.');
    } else {
      store.updateSettings({ shakeEnabled: false });
      syncMotionListener();
      showToast('Shake trigger turned off.');
    }
  }
});

// Background 1-second timer tick for Safety Check-In Timer
setInterval(() => {
  const state = store.getState();
  if (state.timer.status === 'active') {
    const expiredNow = store.expireTimerIfDue(Date.now());
    if (expiredNow) {
      showLocalNotification(
        'Haven safety check-in expired',
        'Your timer reached zero while this tab is open. Confirm you are safe or open SOS.'
      );
    } else if (state.route === 'timer') {
      const readout = document.getElementById('live-timer-readout');
      if (readout && state.timer.endsAt) {
        readout.textContent = formatTimeRemaining(Math.max(0, state.timer.endsAt - Date.now()));
      }
    }
  }
}, 1000);

window.addEventListener('hashchange', syncRouteFromHash);
window.addEventListener('online', () => store.setOnline(true));
window.addEventListener('offline', () => store.setOnline(false));

store.subscribe(renderActiveView);

async function bootstrap() {
  store.setMotionState({ supported: isMotionSupported() });
  store.setNotificationState({
    supported: isNotificationsSupported(),
    permissionState: getNotificationPermission()
  });

  const locPerm = await queryLocationPermission();
  if (locPerm !== 'unknown') {
    store.setLocationState({ permissionState: locPerm });
  }

  try {
    const res = await fetch('/api/capabilities');
    if (res.ok) {
      const data = await res.json();
      store.setServerCapabilities(data);
    }
  } catch {
    // Offline or static hosting — stay safely in Demo Mode
  }

  syncMotionListener();
  syncRouteFromHash();
  renderActiveView(store.getState());

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration may be unavailable in restricted contexts
    });
  }
}

bootstrap();
