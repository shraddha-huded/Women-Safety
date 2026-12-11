import { formatTimeRemaining, formatTimestamp } from './format';
import { formatCoordinates } from './services/location';
import type { AppState, LocationState, TimerState, Tone } from './types';

export interface Summary {
  tone: Tone;
  label: string;
  detail: string;
}

export function getLocationSummary(location: LocationState): Summary {
  if (location.status === 'loading') {
    return { tone: 'info', label: 'Checking GPS…', detail: 'Waiting for browser location response.' };
  }
  if (location.coords) {
    return {
      tone: 'safe',
      label: 'Coordinates ready',
      detail: `${formatCoordinates(location.coords)} (±${location.coords.accuracy}m · ${formatTimestamp(location.coords.timestamp)})`
    };
  }
  if (location.status === 'denied') {
    return { tone: 'danger', label: 'Permission denied', detail: 'Enable location access in browser site settings to share coordinates.' };
  }
  if (location.status === 'unavailable') {
    return { tone: 'warn', label: 'Unavailable', detail: location.errorMessage || 'Location API unavailable in this browser context.' };
  }
  if (location.status === 'error') {
    return { tone: 'warn', label: 'Lookup failed', detail: location.errorMessage || 'Could not obtain coordinates.' };
  }
  return {
    tone: 'neutral',
    label: 'Not fetched yet',
    detail: 'Location is only requested when you tap Check Location or Include Location.'
  };
}

export function getTimerSummary(timer: TimerState, now = Date.now()): Summary {
  if (timer.status === 'active' && timer.endsAt) {
    return {
      tone: 'warn',
      label: `${formatTimeRemaining(Math.max(0, timer.endsAt - now))} left`,
      detail: timer.note ? `Trip: ${timer.note}` : 'Check in before timer ends.'
    };
  }
  if (timer.status === 'expired') {
    return { tone: 'danger', label: 'Check-in overdue', detail: 'Timer ended while tab is open. Confirm you are safe or start SOS.' };
  }
  if (timer.status === 'checked_in') {
    return { tone: 'safe', label: 'Checked in safely', detail: `Last check-in: ${formatTimestamp(timer.completedAt)}` };
  }
  return { tone: 'neutral', label: 'No active timer', detail: 'Set a timed check-in when walking or traveling.' };
}

export function isDemoMode(state: Pick<AppState, 'settings' | 'serverCapabilities'>): boolean {
  return state.settings.demoMode || !state.serverCapabilities.webhookConfigured;
}
