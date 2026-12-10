export function buildMapUrl(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  const lat = latitude.toFixed(6);
  const lon = longitude.toFixed(6);
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`;
}

export function formatCoordinates(coords) {
  if (!coords || !Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) {
    return null;
  }
  return `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
}

export function mapGeolocationError(error) {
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

export async function queryLocationPermission(nav = globalThis.navigator) {
  if (!nav?.geolocation) {
    return 'unsupported';
  }
  if (!nav?.permissions?.query) {
    return 'unknown';
  }
  try {
    const result = await nav.permissions.query({ name: 'geolocation' });
    return result.state || 'unknown';
  } catch {
    return 'unknown';
  }
}

export function requestCurrentLocation({
  nav = globalThis.navigator,
  win = globalThis.window,
  timeoutMs = 12000
} = {}) {
  return new Promise((resolve) => {
    if (win && win.isSecureContext === false && win.location?.hostname !== 'localhost' && win.location?.hostname !== '127.0.0.1') {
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
        const coords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy || 0),
          timestamp: position.timestamp || Date.now()
        };
        resolve({
          ok: true,
          status: 'available',
          permissionState: 'granted',
          coords
        });
      },
      (err) => {
        const mapped = mapGeolocationError(err);
        resolve({
          ok: false,
          status: mapped.status,
          permissionState: mapped.permissionState,
          message: mapped.message
        });
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 30000
      }
    );
  });
}
