import type { NotificationPermissionLabel } from '../types';

const getWindow = () => (typeof window === 'undefined' ? undefined : window);

export function isNotificationsSupported(win = getWindow()): boolean {
  return Boolean(win && 'Notification' in win);
}

export function getNotificationPermission(win = getWindow()): NotificationPermissionLabel {
  if (!win || !isNotificationsSupported(win)) return 'unsupported';
  return win.Notification.permission || 'default';
}

export async function requestNotificationPermission(win = getWindow()): Promise<NotificationPermissionLabel> {
  if (!win || !isNotificationsSupported(win)) return 'unsupported';
  try {
    return await win.Notification.requestPermission();
  } catch {
    return win.Notification.permission || 'denied';
  }
}

export function showLocalNotification(title: string, body: string, win = getWindow()): boolean {
  if (!win || !isNotificationsSupported(win) || win.Notification.permission !== 'granted') {
    return false;
  }
  try {
    new win.Notification(title, { body, icon: '/icons/icon.svg', tag: 'haven-safety-checkin' });
    return true;
  } catch {
    return false;
  }
}
