import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  clearAllStoredData,
  loadPersistedState,
  resolveStorage,
  saveKey
} from './storage.js';

export const ALLOWED_ROUTES = ['home', 'contacts', 'location', 'timer', 'guide', 'settings'];

export function createId(prefix = 'id') {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function validateContactInput({ name, phone, relationship = '' }) {
  const errors = {};
  const cleanName = String(name ?? '').trim();
  const cleanPhone = String(phone ?? '').trim();
  const cleanRelationship = String(relationship ?? '').trim();

  if (!cleanName) {
    errors.name = 'Enter a contact name.';
  } else if (cleanName.length > 60) {
    errors.name = 'Name must be 60 characters or fewer.';
  }

  const digitsOnly = cleanPhone.replace(/[^\d]/g, '');
  if (!cleanPhone) {
    errors.phone = 'Enter a phone number.';
  } else if (!/^[+\d\s().-]+$/.test(cleanPhone)) {
    errors.phone = 'Use digits and standard phone symbols (+, -, spaces, parentheses) only.';
  } else if (digitsOnly.length < 7 || digitsOnly.length > 15) {
    errors.phone = 'Phone number should contain between 7 and 15 digits.';
  }

  if (cleanRelationship.length > 40) {
    errors.relationship = 'Relationship label must be 40 characters or fewer.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    cleaned: {
      name: cleanName,
      phone: cleanPhone,
      relationship: cleanRelationship
    }
  };
}

export function createInitialTimer() {
  return {
    status: 'idle',
    durationMinutes: 15,
    endsAt: null,
    startedAt: null,
    completedAt: null,
    note: ''
  };
}

export function createStore(options = {}) {
  const storage = resolveStorage(options.storage);
  const persisted = loadPersistedState(storage);
  const listeners = new Set();

  let timerState = persisted.timer || createInitialTimer();
  if (timerState.status === 'active' && timerState.endsAt && Date.now() >= timerState.endsAt) {
    timerState = { ...timerState, status: 'expired' };
  }

  const state = {
    route: ALLOWED_ROUTES.includes(options.initialRoute) ? options.initialRoute : 'home',
    online: typeof options.initialOnline === 'boolean' ? options.initialOnline : true,
    serverCapabilities: {
      checked: false,
      webhookConfigured: false
    },
    contacts: persisted.contacts,
    settings: persisted.settings || { ...DEFAULT_SETTINGS },
    timer: timerState,
    location: {
      status: persisted.lastLocation ? 'available' : 'idle',
      coords: persisted.lastLocation,
      permissionState: 'unknown',
      errorMessage: null
    },
    sos: {
      phase: 'closed',
      remainingSeconds: persisted.settings.countdownSeconds,
      totalSeconds: persisted.settings.countdownSeconds,
      triggeredBy: 'manual',
      alertRecord: null
    },
    motion: {
      supported: false,
      active: false,
      permissionState: 'unknown',
      lastTestShakeAt: null,
      errorMessage: null
    },
    notifications: {
      supported: false,
      permissionState: 'unknown'
    },
    activityLog: persisted.activityLog,
    toast: null
  };

  function emit() {
    for (const listener of listeners) {
      listener(state);
    }
  }

  function appendLog(type, summary, detail = '') {
    const entry = {
      id: createId('log'),
      type,
      summary,
      detail,
      timestamp: Date.now()
    };
    state.activityLog = [entry, ...state.activityLog].slice(0, 25);
    saveKey(storage, STORAGE_KEYS.activityLog, state.activityLog);
  }

  return {
    getState() {
      return state;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    setRoute(route) {
      const next = ALLOWED_ROUTES.includes(route) ? route : 'home';
      if (state.route !== next) {
        state.route = next;
        emit();
      }
    },

    setOnline(isOnline) {
      state.online = Boolean(isOnline);
      emit();
    },

    setServerCapabilities(capabilities) {
      state.serverCapabilities = {
        checked: true,
        webhookConfigured: Boolean(capabilities?.webhookConfigured)
      };
      emit();
    },

    showToast(message) {
      state.toast = message ? { id: createId('toast'), message } : null;
      emit();
    },

    addContact(input) {
      const validation = validateContactInput(input);
      if (!validation.valid) {
        return { ok: false, errors: validation.errors };
      }
      const now = Date.now();
      const contact = {
        id: createId('c'),
        name: validation.cleaned.name,
        phone: validation.cleaned.phone,
        relationship: validation.cleaned.relationship,
        selected: true,
        createdAt: now,
        updatedAt: now
      };
      state.contacts = [contact, ...state.contacts];
      saveKey(storage, STORAGE_KEYS.contacts, state.contacts);
      appendLog('contact', `Added trusted contact: ${contact.name}`);
      emit();
      return { ok: true, contact };
    },

    updateContact(id, input) {
      const existing = state.contacts.find((c) => c.id === id);
      if (!existing) {
        return { ok: false, errors: { form: 'Contact not found.' } };
      }
      const validation = validateContactInput(input);
      if (!validation.valid) {
        return { ok: false, errors: validation.errors };
      }
      state.contacts = state.contacts.map((c) =>
        c.id === id
          ? {
              ...c,
              name: validation.cleaned.name,
              phone: validation.cleaned.phone,
              relationship: validation.cleaned.relationship,
              updatedAt: Date.now()
            }
          : c
      );
      saveKey(storage, STORAGE_KEYS.contacts, state.contacts);
      appendLog('contact', `Updated contact: ${validation.cleaned.name}`);
      emit();
      return { ok: true };
    },

    toggleContactSelected(id) {
      state.contacts = state.contacts.map((c) =>
        c.id === id ? { ...c, selected: !c.selected, updatedAt: Date.now() } : c
      );
      saveKey(storage, STORAGE_KEYS.contacts, state.contacts);
      emit();
    },

    removeContact(id) {
      const existing = state.contacts.find((c) => c.id === id);
      if (!existing) return false;
      state.contacts = state.contacts.filter((c) => c.id !== id);
      saveKey(storage, STORAGE_KEYS.contacts, state.contacts);
      appendLog('contact', `Removed contact: ${existing.name}`);
      emit();
      return true;
    },

    updateSettings(partial) {
      const next = { ...state.settings, ...partial };
      if (![3, 5, 10].includes(next.countdownSeconds)) {
        next.countdownSeconds = state.settings.countdownSeconds;
      }
      next.customSosNote = String(next.customSosNote ?? '').slice(0, 160);
      state.settings = next;
      saveKey(storage, STORAGE_KEYS.settings, state.settings);
      emit();
    },

    setLocationState(patch) {
      state.location = { ...state.location, ...patch };
      if (patch.coords !== undefined) {
        saveKey(storage, STORAGE_KEYS.location, patch.coords);
      }
      emit();
    },

    clearCachedLocation() {
      state.location = {
        ...state.location,
        status: state.location.permissionState === 'denied' ? 'denied' : 'idle',
        coords: null,
        errorMessage: null
      };
      saveKey(storage, STORAGE_KEYS.location, null);
      appendLog('privacy', 'Cleared cached location');
      emit();
    },

    setMotionState(patch) {
      state.motion = { ...state.motion, ...patch };
      emit();
    },

    setNotificationState(patch) {
      state.notifications = { ...state.notifications, ...patch };
      emit();
    },

    startTimer(durationMinutes, note = '', now = Date.now()) {
      const mins = Number(durationMinutes);
      if (!Number.isFinite(mins) || mins < 1 || mins > 480) {
        return { ok: false, error: 'Choose a duration between 1 and 480 minutes.' };
      }
      const roundedMins = Math.round(mins);
      state.timer = {
        status: 'active',
        durationMinutes: roundedMins,
        startedAt: now,
        endsAt: now + roundedMins * 60 * 1000,
        completedAt: null,
        note: String(note ?? '').trim().slice(0, 120)
      };
      saveKey(storage, STORAGE_KEYS.timer, state.timer);
      appendLog('timer', `Started ${roundedMins}-minute safety check-in timer`);
      emit();
      return { ok: true, timer: state.timer };
    },

    extendTimer(extraMinutes = 10) {
      if (state.timer.status !== 'active' || !state.timer.endsAt) return false;
      const addMs = Math.max(1, Number(extraMinutes)) * 60 * 1000;
      state.timer = {
        ...state.timer,
        endsAt: state.timer.endsAt + addMs,
        durationMinutes: state.timer.durationMinutes + Math.round(extraMinutes)
      };
      saveKey(storage, STORAGE_KEYS.timer, state.timer);
      appendLog('timer', `Extended safety timer by ${extraMinutes} minutes`);
      emit();
      return true;
    },

    checkInSafe(now = Date.now()) {
      if (state.timer.status !== 'active' && state.timer.status !== 'expired') return false;
      state.timer = {
        ...state.timer,
        status: 'checked_in',
        completedAt: now
      };
      saveKey(storage, STORAGE_KEYS.timer, state.timer);
      appendLog('timer', 'Checked in safely');
      emit();
      return true;
    },

    cancelTimer() {
      if (state.timer.status === 'idle') return false;
      state.timer = createInitialTimer();
      saveKey(storage, STORAGE_KEYS.timer, state.timer);
      appendLog('timer', 'Canceled safety timer');
      emit();
      return true;
    },

    expireTimerIfDue(now = Date.now()) {
      if (state.timer.status === 'active' && state.timer.endsAt && now >= state.timer.endsAt) {
        state.timer = {
          ...state.timer,
          status: 'expired'
        };
        saveKey(storage, STORAGE_KEYS.timer, state.timer);
        appendLog('timer', 'Safety timer expired while tab was open (awaiting check-in)');
        emit();
        return true;
      }
      return false;
    },

    beginSosCountdown(triggeredBy = 'manual') {
      const total = state.settings.countdownSeconds;
      state.sos = {
        phase: 'countdown',
        remainingSeconds: total,
        totalSeconds: total,
        triggeredBy,
        alertRecord: null
      };
      emit();
    },

    tickSosCountdown() {
      if (state.sos.phase !== 'countdown') return false;
      if (state.sos.remainingSeconds > 1) {
        state.sos = {
          ...state.sos,
          remainingSeconds: state.sos.remainingSeconds - 1
        };
        emit();
        return false;
      }
      return true;
    },

    cancelSos() {
      const wasActive = state.sos.phase !== 'closed';
      if (state.sos.phase === 'countdown') {
        appendLog('sos', 'SOS countdown canceled before confirmation');
      }
      state.sos = {
        phase: 'closed',
        remainingSeconds: state.settings.countdownSeconds,
        totalSeconds: state.settings.countdownSeconds,
        triggeredBy: 'manual',
        alertRecord: null
      };
      if (wasActive) emit();
    },

    setSosStatus(alertRecord) {
      state.sos = {
        ...state.sos,
        phase: 'status',
        remainingSeconds: 0,
        alertRecord
      };
      appendLog('sos', alertRecord.logSummary, alertRecord.statusDetail);
      emit();
    },

    clearActivityLog() {
      state.activityLog = [];
      saveKey(storage, STORAGE_KEYS.activityLog, []);
      emit();
    },

    resetAllData() {
      clearAllStoredData(storage);
      state.contacts = [];
      state.settings = { ...DEFAULT_SETTINGS };
      state.timer = createInitialTimer();
      state.location = {
        status: 'idle',
        coords: null,
        permissionState: state.location.permissionState,
        errorMessage: null
      };
      state.sos = {
        phase: 'closed',
        remainingSeconds: DEFAULT_SETTINGS.countdownSeconds,
        totalSeconds: DEFAULT_SETTINGS.countdownSeconds,
        triggeredBy: 'manual',
        alertRecord: null
      };
      state.activityLog = [];
      emit();
    }
  };
}
