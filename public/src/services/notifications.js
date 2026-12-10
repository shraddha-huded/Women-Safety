export function isNotificationsSupported(win = globalThis.window) {
  return Boolean(win && 'Notification' in win);
}

export function getNotificationPermission(win = globalThis.window) {
  if (!isNotificationsSupported(win)) return 'unsupported';
  return win.Notification.permission || 'default';
}

export async function requestNotificationPermission(win = globalThis.window) {
  if (!isNotificationsSupported(win)) return 'unsupported';
  try {
    return await win.Notification.requestPermission();
  } catch {
    return win.Notification.permission || 'denied';
  }
}

export function showLocalNotification(title, body, win = globalThis.window) {
  if (!isNotificationsSupported(win) || win.Notification.permission !== 'granted') {
    return false;
  }
  try {
    new win.Notification(title, {
      body,
      icon: '/icons/icon.svg',
      tag: 'haven-safety-checkin'
    });
    return true;
  } catch {
    return false;
  }
}
