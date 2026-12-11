'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { createStore, isRoute } from '@/lib/store';
import type { HavenStore } from '@/lib/store';
import type { AppState, Route, TriggerSource } from '@/lib/types';
import { exportStoredSnapshot } from '@/lib/storage';
import { buildMapUrl, queryLocationPermission, requestCurrentLocation } from '@/lib/services/location';
import { createShakeDetector, isMotionSupported, requestMotionPermission } from '@/lib/services/motion';
import { prepareAndDispatchSos } from '@/lib/services/delivery';
import {
  getNotificationPermission,
  isNotificationsSupported,
  requestNotificationPermission,
  showLocalNotification
} from '@/lib/services/notifications';

export interface ConfirmRequest {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

interface HavenActions {
  navigate(route: Route): void;
  showToast(message: string): void;
  requestConfirm(request: ConfirmRequest): void;
  startSos(source?: TriggerSource): void;
  cancelSos(showMessage?: boolean): void;
  finalizeSos(): Promise<void>;
  fetchLocationForSos(): Promise<void>;
  requestLocation(): Promise<void>;
  copyText(text: string, successMessage: string): Promise<void>;
  share(title: string, text: string, url?: string): Promise<void>;
  copyMapLink(): Promise<void>;
  shareLocation(): Promise<void>;
  setShakeEnabled(enabled: boolean): Promise<boolean>;
  enableNotifications(): Promise<void>;
  exportData(): void;
}

interface HavenContextValue {
  store: HavenStore;
  actions: HavenActions;
  toast: string | null;
  confirm: ConfirmRequest | null;
  closeConfirm(): void;
}

const HavenContext = createContext<HavenContextValue | null>(null);

function useHavenContext(): HavenContextValue {
  const ctx = useContext(HavenContext);
  if (!ctx) throw new Error('Haven hooks must be used inside <HavenProvider>.');
  return ctx;
}

export function useHavenState(): AppState {
  const { store } = useHavenContext();
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

export function useHaven() {
  const { store, actions } = useHavenContext();
  return { store, actions };
}

export function useHavenOverlays() {
  const { toast, confirm, closeConfirm } = useHavenContext();
  return { toast, confirm, closeConfirm };
}

function readHashRoute(): Route {
  const hash = window.location.hash.replace(/^#/, '').toLowerCase();
  return isRoute(hash) ? hash : 'home';
}

export function HavenProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => createStore({ initialOnline: navigator.onLine, initialRoute: readHashRoute() }));
  const [toast, setToast] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sosInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const shakeDetector = useRef(createShakeDetector({ sensitivity: store.getState().settings.shakeSensitivity }));

  const showToast = useCallback((message: string) => {
    if (!message) return;
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const actions = useMemo<HavenActions>(() => {
    const clearSosInterval = () => {
      if (sosInterval.current) {
        clearInterval(sosInterval.current);
        sosInterval.current = null;
      }
    };

    const finalizeSos = async () => {
      clearSosInterval();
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
    };

    const requestLocation = async () => {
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
        store.setLocationState({ status: result.status, permissionState: result.permissionState, errorMessage: result.message });
        showToast(result.message);
      }
    };

    const copyText = async (text: string, successMessage: string) => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          showToast(successMessage);
          return;
        }
      } catch {
        // Fall through to manual copy guidance
      }
      showToast('Clipboard access unavailable in this browser. Copy from the text box manually.');
    };

    const share = async (title: string, text: string, url?: string) => {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title, text, url });
          showToast('Shared via your device.');
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }
      await copyText(url ? `${text}\n${url}` : text, 'Web Share unavailable — copied to clipboard instead.');
    };

    const currentMapUrl = () => {
      const coords = store.getState().location.coords;
      return coords ? buildMapUrl(coords.latitude, coords.longitude) : null;
    };

    return {
      navigate(route) {
        if (window.location.hash !== `#${route}`) {
          window.location.hash = `#${route}`;
        }
        store.setRoute(route);
      },
      showToast,
      requestConfirm: setConfirm,
      startSos(source = 'manual') {
        clearSosInterval();
        store.beginSosCountdown(source);
        sosInterval.current = setInterval(() => {
          if (store.tickSosCountdown()) void finalizeSos();
        }, 1000);
      },
      cancelSos(showMessage = false) {
        clearSosInterval();
        store.cancelSos();
        if (showMessage) showToast('SOS alert canceled.');
      },
      finalizeSos,
      async fetchLocationForSos() {
        await requestLocation();
        if (store.getState().sos.phase === 'status') await finalizeSos();
      },
      requestLocation,
      copyText,
      share,
      async copyMapLink() {
        const url = currentMapUrl();
        if (url) await copyText(url, 'Map link copied to clipboard.');
      },
      async shareLocation() {
        const url = currentMapUrl();
        if (url) await share('My Current Location', `Here is my current location: ${url}`, url);
      },
      async setShakeEnabled(enabled) {
        if (!enabled) {
          store.updateSettings({ shakeEnabled: false });
          showToast('Shake trigger turned off.');
          return true;
        }
        const perm = await requestMotionPermission();
        if (perm !== 'granted') {
          store.updateSettings({ shakeEnabled: false });
          store.setMotionState({ permissionState: perm });
          showToast('Motion permission was denied. Manual SOS remains active.');
          return false;
        }
        store.setMotionState({ permissionState: 'granted' });
        store.updateSettings({ shakeEnabled: true });
        showToast('Foreground shake trigger enabled.');
        return true;
      },
      async enableNotifications() {
        const perm = await requestNotificationPermission();
        store.setNotificationState({ supported: isNotificationsSupported(), permissionState: perm });
        store.updateSettings({ timerNotifications: perm === 'granted' });
        showToast(perm === 'granted' ? 'Timer notifications enabled.' : `Notification permission: ${perm}.`);
      },
      exportData() {
        const blob = new Blob([exportStoredSnapshot(store.getState())], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `haven-safety-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Exported local data.');
      }
    };
  }, [store, showToast]);

  // Bootstrap: capabilities, permissions, browser events, service worker
  useEffect(() => {
    store.setMotionState({ supported: isMotionSupported() });
    store.setNotificationState({ supported: isNotificationsSupported(), permissionState: getNotificationPermission() });

    const controller = new AbortController();
    fetch('/api/capabilities', { cache: 'no-store', signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((caps: { webhookConfigured?: boolean } | null) => store.setServerCapabilities(caps))
      .catch(() => {
        if (!controller.signal.aborted) store.setServerCapabilities(null);
      });

    void queryLocationPermission().then((permissionState) => {
      const current = store.getState().location;
      store.setLocationState({
        permissionState,
        status: permissionState === 'denied' && !current.coords ? 'denied' : current.status
      });
    });

    const onHash = () => {
      const route = readHashRoute();
      if (window.location.hash !== `#${route}`) window.history.replaceState(null, '', `#${route}`);
      store.setRoute(route);
    };
    const onOnline = () => store.setOnline(true);
    const onOffline = () => store.setOnline(false);
    onHash();
    window.addEventListener('hashchange', onHash);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    return () => {
      controller.abort();
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [store]);

  // Safety timer expiry tick
  useEffect(() => {
    const id = setInterval(() => {
      if (store.getState().timer.status === 'active' && store.expireTimerIfDue(Date.now())) {
        showLocalNotification(
          'Haven safety check-in expired',
          'Your timer reached zero while this tab is open. Confirm you are safe or open SOS.'
        );
      }
    }, 1000);
    return () => clearInterval(id);
  }, [store]);

  // Foreground shake listener follows settings
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const shouldListenForShake = state.motion.supported && state.settings.shakeEnabled;
  const sensitivity = state.settings.shakeSensitivity;

  useEffect(() => {
    shakeDetector.current.setSensitivity(sensitivity);
  }, [sensitivity]);

  useEffect(() => {
    if (!shouldListenForShake) {
      if (store.getState().motion.active) store.setMotionState({ active: false });
      return;
    }
    const onMotion = (event: DeviceMotionEvent) => {
      const current = store.getState();
      if (!current.settings.shakeEnabled || document.visibilityState !== 'visible' || current.sos.phase !== 'closed') return;
      const result = shakeDetector.current.processSample(event.acceleration || event.accelerationIncludingGravity);
      if (result.triggered) {
        store.setMotionState({ lastTestShakeAt: Date.now() });
        actions.startSos('shake');
      }
    };
    window.addEventListener('devicemotion', onMotion);
    store.setMotionState({ active: true });
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [shouldListenForShake, store, actions]);

  useEffect(
    () => () => {
      if (sosInterval.current) clearInterval(sosInterval.current);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    []
  );

  const value = useMemo<HavenContextValue>(
    () => ({ store, actions, toast, confirm, closeConfirm: () => setConfirm(null) }),
    [store, actions, toast, confirm]
  );

  return <HavenContext.Provider value={value}>{children}</HavenContext.Provider>;
}
