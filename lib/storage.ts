import type {
  ActivityEntry,
  AppState,
  Contact,
  CountdownSeconds,
  Coords,
  Settings,
  StorageAdapter,
  TimerState
} from './types';

export const STORAGE_KEYS = {
  contacts: 'haven.v1.contacts',
  settings: 'haven.v1.settings',
  timer: 'haven.v1.timer',
  location: 'haven.v1.lastLocation',
  activityLog: 'haven.v1.activityLog'
} as const;

export const COUNTDOWN_OPTIONS: readonly CountdownSeconds[] = [3, 5, 10];

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  countdownSeconds: 5,
  demoMode: true,
  shakeEnabled: false,
  shakeSensitivity: 'firm',
  timerNotifications: false,
  customSosNote: ''
});

export function isCountdownSeconds(value: unknown): value is CountdownSeconds {
  return COUNTDOWN_OPTIONS.includes(value as CountdownSeconds);
}

export function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    }
  };
}

export function resolveStorage(customStorage?: StorageAdapter): StorageAdapter {
  if (customStorage) return customStorage;
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage;
    }
  } catch {
    // Storage can be blocked by browser privacy settings
  }
  return createMemoryStorage();
}

function safeParseJson<T>(raw: string | null, fallback: T): T | unknown {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export interface PersistedState {
  contacts: Contact[];
  settings: Settings;
  timer: TimerState | null;
  lastLocation: Coords | null;
  activityLog: ActivityEntry[];
}

export function loadPersistedState(storageAdapter?: StorageAdapter): PersistedState {
  const storage = resolveStorage(storageAdapter);

  const rawContacts = safeParseJson(storage.getItem(STORAGE_KEYS.contacts), []);
  const contacts = Array.isArray(rawContacts)
    ? (rawContacts.filter(
        (c) => isRecord(c) && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.phone === 'string'
      ) as Contact[])
    : [];

  const rawSettings = safeParseJson(storage.getItem(STORAGE_KEYS.settings), {});
  const s = isRecord(rawSettings) ? rawSettings : {};
  const settings: Settings = {
    countdownSeconds: isCountdownSeconds(s.countdownSeconds) ? s.countdownSeconds : DEFAULT_SETTINGS.countdownSeconds,
    demoMode: typeof s.demoMode === 'boolean' ? s.demoMode : DEFAULT_SETTINGS.demoMode,
    shakeEnabled: Boolean(s.shakeEnabled),
    shakeSensitivity: s.shakeSensitivity === 'medium' ? 'medium' : 'firm',
    timerNotifications: Boolean(s.timerNotifications),
    customSosNote: typeof s.customSosNote === 'string' ? s.customSosNote.slice(0, 160) : ''
  };

  const rawTimer = safeParseJson(storage.getItem(STORAGE_KEYS.timer), null);
  const timer = isRecord(rawTimer) && typeof rawTimer.status === 'string' ? (rawTimer as unknown as TimerState) : null;

  const rawLocation = safeParseJson(storage.getItem(STORAGE_KEYS.location), null);
  const lastLocation =
    isRecord(rawLocation) && typeof rawLocation.latitude === 'number' && typeof rawLocation.longitude === 'number'
      ? (rawLocation as unknown as Coords)
      : null;

  const rawLog = safeParseJson(storage.getItem(STORAGE_KEYS.activityLog), []);
  const activityLog = Array.isArray(rawLog) ? (rawLog.slice(0, 25) as ActivityEntry[]) : [];

  return { contacts, settings, timer, lastLocation, activityLog };
}

export function saveKey(storageAdapter: StorageAdapter | undefined, key: string, value: unknown): boolean {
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

export function clearAllStoredData(storageAdapter?: StorageAdapter): void {
  const storage = resolveStorage(storageAdapter);
  for (const key of Object.values(STORAGE_KEYS)) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage errors on cleanup
    }
  }
}

export function exportStoredSnapshot(state: AppState): string {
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
