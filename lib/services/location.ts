import type { Coords, LocationStatus, PermissionLabel } from '../types';

export function buildMapUrl(latitude: number, longitude: number): string | null {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  const lat = latitude.toFixed(6);
  const lon = longitude.toFixed(6);
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`;
}

export function formatCoordinates(coords: Coords | null | undefined): string | null {
  if (!coords || !Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) {
    return null;
  }
  return `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
}

interface MappedLocationError {
  status: LocationStatus;
  permissionState: PermissionLabel;
  message: string;
}

export function mapGeolocationError(error: { code?: number; message?: string } | null | undefined): MappedLocationError {
  const code = error?.code;
  if (code === 1) {
    return {
      status: 'denied',
      permissionState: 'denied',
      message: 'Location access was denied. Enable location permission in your browser site settings to include coordinates.'
    };
  }
  if (code === 2) {
    return {
      status: 'error',
      permissionState: 'granted',
      message: 'Device location is currently unavailable. Check that GPS or location services are turned on.'
    };
  }
  if (code === 3) {
    return {
      status: 'error',
      permissionState: 'unknown',
      message: 'Location lookup timed out before a fix arrived. Try again near a window or outdoors.'
    };
  }
  return {
    status: 'error',
    permissionState: 'unknown',
    message: error?.message || 'Unable to retrieve your current location.'
  };
}

export async function queryLocationPermission(nav: Navigator | undefined = globalThis.navigator): Promise<PermissionLabel> {
  if (!nav?.geolocation) return 'unsupported';
  if (!nav.permissions?.query) return 'unknown';
  try {
    const result = await nav.permissions.query({ name: 'geolocation' });
    return result.state || 'unknown';
  } catch {
    return 'unknown';
  }
}

export type LocationResult =
  | { ok: true; status: 'available'; permissionState: 'granted'; coords: Coords }
  | { ok: false; status: LocationStatus; permissionState: PermissionLabel; message: string };

export function requestCurrentLocation({
  nav = globalThis.navigator,
  win = typeof window === 'undefined' ? undefined : window,
  timeoutMs = 12000
}: { nav?: Navigator; win?: Window; timeoutMs?: number } = {}): Promise<LocationResult> {
  return new Promise((resolve) => {
    const host = win?.location?.hostname;
    if (win && win.isSecureContext === false && host !== 'localhost' && host !== '127.0.0.1') {
      resolve({
        ok: false,
        status: 'unavailable',
        permissionState: 'unsupported',
        message: 'Browser location requires HTTPS (or localhost). Serve this site over HTTPS to share location.'
      });
      return;
    }

    if (!nav?.geolocation) {
      resolve({
        ok: false,
        status: 'unavailable',
        permissionState: 'unsupported',
        message: 'This browser does not support Geolocation.'
      });
      return;
    }

    nav.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          ok: true,
          status: 'available',
          permissionState: 'granted',
          coords: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: Math.round(position.coords.accuracy || 0),
            timestamp: position.timestamp || Date.now()
          }
        });
      },
      (err) => {
        const mapped = mapGeolocationError(err);
        resolve({ ok: false, ...mapped });
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 }
    );
  });
}
