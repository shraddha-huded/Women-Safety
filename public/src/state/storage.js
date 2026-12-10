export const STORAGE_KEYS = {
  contacts: 'haven.v1.contacts',
  settings: 'haven.v1.settings',
  timer: 'haven.v1.timer',
  location: 'haven.v1.lastLocation',
  activityLog: 'haven.v1.activityLog'
};

export const DEFAULT_SETTINGS = Object.freeze({
  countdownSeconds: 5,
  demoMode: true,
  shakeEnabled: false,
  shakeSensitivity: 'firm',
  timerNotifications: false,
  customSosNote: ''
});

export function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    }
  };
}

export function resolveStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage;
    }
  } catch {
    // Fallback when storage is blocked by browser privacy settings
  }
  return createMemoryStorage();
}

function safeParseJson(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function loadPersistedState(storageAdapter) {
  const storage = resolveStorage(storageAdapter);

  const rawContacts = safeParseJson(storage.getItem(STORAGE_KEYS.contacts), []);
  const contacts = Array.isArray(rawContacts)
    ? rawContacts.filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.phone === 'string')
    : [];

  const rawSettings = safeParseJson(storage.getItem(STORAGE_KEYS.settings), {});
  const countdown = [3, 5, 10].includes(rawSettings?.countdownSeconds)
    ? rawSettings.countdownSeconds
    : DEFAULT_SETTINGS.countdownSeconds;

  const settings = {
    countdownSeconds: countdown,
    demoMode: typeof rawSettings?.demoMode === 'boolean' ? rawSettings.demoMode : DEFAULT_SETTINGS.demoMode,
    shakeEnabled: Boolean(rawSettings?.shakeEnabled),
    shakeSensitivity: rawSettings?.shakeSensitivity === 'medium' ? 'medium' : 'firm',
    timerNotifications: Boolean(rawSettings?.timerNotifications),
    customSosNote: typeof rawSettings?.customSosNote === 'string' ? rawSettings.customSosNote.slice(0, 160) : ''
  };

  const rawTimer = safeParseJson(storage.getItem(STORAGE_KEYS.timer), null);
  const timer = rawTimer && typeof rawTimer.status === 'string' ? rawTimer : null;

  const rawLocation = safeParseJson(storage.getItem(STORAGE_KEYS.location), null);
  const lastLocation =
    rawLocation &&
    typeof rawLocation.latitude === 'number' &&
    typeof rawLocation.longitude === 'number'
      ? rawLocation
      : null;

  const rawLog = safeParseJson(storage.getItem(STORAGE_KEYS.activityLog), []);
  const activityLog = Array.isArray(rawLog) ? rawLog.slice(0, 25) : [];

  return { contacts, settings, timer, lastLocation, activityLog };
}

export function saveKey(storageAdapter, key, value) {
  const storage = resolveStorage(storageAdapter);
  try {
    if (value === null || value === undefined) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, JSON.stringify(value));
    }
    return true;
  } catch {
    return false;
  }
}

export function clearAllStoredData(storageAdapter) {
  const storage = resolveStorage(storageAdapter);
  for (const key of Object.values(STORAGE_KEYS)) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage errors on cleanup
    }
  }
}

export function exportStoredSnapshot(state) {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'Haven Personal Safety Companion',
      contacts: state.contacts,
      settings: state.settings,
      lastLocation: state.location.coords,
      activityLog: state.activityLog
    },
    null,
    2
  );
}
