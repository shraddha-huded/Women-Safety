import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  clearAllStoredData,
  isCountdownSeconds,
  loadPersistedState,
  resolveStorage,
  saveKey
} from './storage';
import type {
  ActivityEntry,
  AlertRecord,
  AppState,
  Contact,
  ContactErrors,
  ContactInput,
  LocationState,
  MotionState,
  NotificationsState,
  Route,
  Settings,
  SosState,
  StorageAdapter,
  TimerState,
  TriggerSource
} from './types';

export const ALLOWED_ROUTES: readonly Route[] = ['home', 'contacts', 'location', 'timer', 'guide', 'settings'];

export function isRoute(value: unknown): value is Route {
  return ALLOWED_ROUTES.includes(value as Route);
}

export function createId(prefix = 'id'): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function validateContactInput({ name, phone, relationship = '' }: Partial<ContactInput>) {
  const errors: ContactErrors = {};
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
    cleaned: { name: cleanName, phone: cleanPhone, relationship: cleanRelationship }
  };
}

export function createInitialTimer(): TimerState {
  return { status: 'idle', durationMinutes: 15, endsAt: null, startedAt: null, completedAt: null, note: '' };
}

function closedSos(seconds: number): SosState {
  return { phase: 'closed', remainingSeconds: seconds, totalSeconds: seconds, triggeredBy: 'manual', alertRecord: null };
}

export interface StoreOptions {
  storage?: StorageAdapter;
  initialRoute?: Route;
  initialOnline?: boolean;
}

export type ContactResult = { ok: true; contact?: Contact } | { ok: false; errors: ContactErrors };

export function createStore(options: StoreOptions = {}) {
  const storage = resolveStorage(options.storage);
  const persisted = loadPersistedState(storage);
  const listeners = new Set<(state: AppState) => void>();

  let timerState = persisted.timer || createInitialTimer();
  if (timerState.status === 'active' && timerState.endsAt && Date.now() >= timerState.endsAt) {
    timerState = { ...timerState, status: 'expired' };
  }

  let state: AppState = {
    route: isRoute(options.initialRoute) ? options.initialRoute : 'home',
    online: typeof options.initialOnline === 'boolean' ? options.initialOnline : true,
    serverCapabilities: { checked: false, webhookConfigured: false },
    contacts: persisted.contacts,
    settings: persisted.settings,
    timer: timerState,
    location: {
      status: persisted.lastLocation ? 'available' : 'idle',
      coords: persisted.lastLocation,
      permissionState: 'unknown',
      errorMessage: null
    },
    sos: closedSos(persisted.settings.countdownSeconds),
    motion: { supported: false, active: false, permissionState: 'unknown', lastTestShakeAt: null, errorMessage: null },
    notifications: { supported: false, permissionState: 'unknown' },
    activityLog: persisted.activityLog
  };

  // Every update produces a new state object so React's useSyncExternalStore sees the change
  function set(patch: Partial<AppState>, notify = true) {
    state = { ...state, ...patch };
    if (notify) {
      for (const listener of listeners) listener(state);
    }
  }

  function appendLog(type: ActivityEntry['type'], summary: string, detail = '') {
    const entry: ActivityEntry = { id: createId('log'), type, summary, detail, timestamp: Date.now() };
    const activityLog = [entry, ...state.activityLog].slice(0, 25);
    saveKey(storage, STORAGE_KEYS.activityLog, activityLog);
    set({ activityLog }, false);
  }

  function saveContacts(contacts: Contact[]) {
    saveKey(storage, STORAGE_KEYS.contacts, contacts);
    return contacts;
  }

  function saveTimer(timer: TimerState) {
    saveKey(storage, STORAGE_KEYS.timer, timer);
    return timer;
  }

  return {
    getState: () => state,

    subscribe(listener: (state: AppState) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    setRoute(route: string) {
      const next = isRoute(route) ? route : 'home';
      if (state.route !== next) set({ route: next });
    },

    setOnline(isOnline: boolean) {
      set({ online: Boolean(isOnline) });
    },

    setServerCapabilities(capabilities: { webhookConfigured?: boolean } | null) {
      set({ serverCapabilities: { checked: true, webhookConfigured: Boolean(capabilities?.webhookConfigured) } });
    },

    addContact(input: ContactInput): ContactResult {
      const validation = validateContactInput(input);
      if (!validation.valid) return { ok: false, errors: validation.errors };
      const now = Date.now();
      const contact: Contact = { id: createId('c'), ...validation.cleaned, selected: true, createdAt: now, updatedAt: now };
      const contacts = saveContacts([contact, ...state.contacts]);
      appendLog('contact', `Added trusted contact: ${contact.name}`);
      set({ contacts });
      return { ok: true, contact };
    },

    updateContact(id: string, input: ContactInput): ContactResult {
      if (!state.contacts.some((c) => c.id === id)) {
        return { ok: false, errors: { form: 'Contact not found.' } };
      }
      const validation = validateContactInput(input);
      if (!validation.valid) return { ok: false, errors: validation.errors };
      const contacts = saveContacts(
        state.contacts.map((c) => (c.id === id ? { ...c, ...validation.cleaned, updatedAt: Date.now() } : c))
      );
      appendLog('contact', `Updated contact: ${validation.cleaned.name}`);
      set({ contacts });
      return { ok: true };
    },

    toggleContactSelected(id: string) {
      const contacts = saveContacts(
        state.contacts.map((c) => (c.id === id ? { ...c, selected: !c.selected, updatedAt: Date.now() } : c))
      );
      set({ contacts });
    },

    removeContact(id: string): boolean {
      const existing = state.contacts.find((c) => c.id === id);
      if (!existing) return false;
      const contacts = saveContacts(state.contacts.filter((c) => c.id !== id));
      appendLog('contact', `Removed contact: ${existing.name}`);
      set({ contacts });
      return true;
    },

    updateSettings(partial: Partial<Settings>) {
      const next: Settings = { ...state.settings, ...partial };
      if (!isCountdownSeconds(next.countdownSeconds)) {
        next.countdownSeconds = state.settings.countdownSeconds;
      }
      next.customSosNote = String(next.customSosNote ?? '').slice(0, 160);
      saveKey(storage, STORAGE_KEYS.settings, next);
      set({ settings: next });
    },

    setLocationState(patch: Partial<LocationState>) {
      if (patch.coords !== undefined) saveKey(storage, STORAGE_KEYS.location, patch.coords);
      set({ location: { ...state.location, ...patch } });
    },

    clearCachedLocation() {
      saveKey(storage, STORAGE_KEYS.location, null);
      appendLog('privacy', 'Cleared cached location');
      set({
        location: {
          ...state.location,
          status: state.location.permissionState === 'denied' ? 'denied' : 'idle',
          coords: null,
          errorMessage: null
        }
      });
    },

    setMotionState(patch: Partial<MotionState>) {
      set({ motion: { ...state.motion, ...patch } });
    },

    setNotificationState(patch: Partial<NotificationsState>) {
      set({ notifications: { ...state.notifications, ...patch } });
    },

    startTimer(durationMinutes: number, note = '', now = Date.now()): { ok: true; timer: TimerState } | { ok: false; error: string } {
      const mins = Number(durationMinutes);
      if (!Number.isFinite(mins) || mins < 1 || mins > 480) {
        return { ok: false, error: 'Choose a duration between 1 and 480 minutes.' };
      }
      const roundedMins = Math.round(mins);
      const timer = saveTimer({
        status: 'active',
        durationMinutes: roundedMins,
        startedAt: now,
        endsAt: now + roundedMins * 60 * 1000,
        completedAt: null,
        note: String(note ?? '').trim().slice(0, 120)
      });
      appendLog('timer', `Started ${roundedMins}-minute safety check-in timer`);
      set({ timer });
      return { ok: true, timer };
    },

    extendTimer(extraMinutes = 10): boolean {
      if (state.timer.status !== 'active' || !state.timer.endsAt) return false;
      const addMs = Math.max(1, Number(extraMinutes)) * 60 * 1000;
      const timer = saveTimer({
        ...state.timer,
        endsAt: state.timer.endsAt + addMs,
        durationMinutes: state.timer.durationMinutes + Math.round(extraMinutes)
      });
      appendLog('timer', `Extended safety timer by ${extraMinutes} minutes`);
      set({ timer });
      return true;
    },

    checkInSafe(now = Date.now()): boolean {
      if (state.timer.status !== 'active' && state.timer.status !== 'expired') return false;
      const timer = saveTimer({ ...state.timer, status: 'checked_in', completedAt: now });
      appendLog('timer', 'Checked in safely');
      set({ timer });
      return true;
    },

    cancelTimer(): boolean {
      if (state.timer.status === 'idle') return false;
      const timer = saveTimer(createInitialTimer());
      appendLog('timer', 'Canceled safety timer');
      set({ timer });
      return true;
    },

    expireTimerIfDue(now = Date.now()): boolean {
      if (state.timer.status === 'active' && state.timer.endsAt && now >= state.timer.endsAt) {
        const timer = saveTimer({ ...state.timer, status: 'expired' });
        appendLog('timer', 'Safety timer expired while tab was open (awaiting check-in)');
        set({ timer });
        return true;
      }
      return false;
    },

    beginSosCountdown(triggeredBy: TriggerSource = 'manual') {
      const total = state.settings.countdownSeconds;
      set({ sos: { phase: 'countdown', remainingSeconds: total, totalSeconds: total, triggeredBy, alertRecord: null } });
    },

    /** Returns true when the countdown has reached its final second and the alert should be prepared. */
    tickSosCountdown(): boolean {
      if (state.sos.phase !== 'countdown') return false;
      if (state.sos.remainingSeconds > 1) {
        set({ sos: { ...state.sos, remainingSeconds: state.sos.remainingSeconds - 1 } });
        return false;
      }
      return true;
    },

    cancelSos() {
      const wasActive = state.sos.phase !== 'closed';
      if (state.sos.phase === 'countdown') {
        appendLog('sos', 'SOS countdown canceled before confirmation');
      }
      set({ sos: closedSos(state.settings.countdownSeconds) }, wasActive);
    },

    setSosStatus(alertRecord: AlertRecord) {
      appendLog('sos', alertRecord.logSummary, alertRecord.statusDetail);
      set({ sos: { ...state.sos, phase: 'status', remainingSeconds: 0, alertRecord } });
    },

    clearActivityLog() {
      saveKey(storage, STORAGE_KEYS.activityLog, []);
      set({ activityLog: [] });
    },

    resetAllData() {
      clearAllStoredData(storage);
      set({
        contacts: [],
        settings: { ...DEFAULT_SETTINGS },
        timer: createInitialTimer(),
        location: { status: 'idle', coords: null, permissionState: state.location.permissionState, errorMessage: null },
        sos: closedSos(DEFAULT_SETTINGS.countdownSeconds),
        activityLog: []
      });
    }
  };
}

export type HavenStore = ReturnType<typeof createStore>;
