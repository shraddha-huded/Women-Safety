export type Route = 'home' | 'contacts' | 'location' | 'timer' | 'guide' | 'settings';

export type Tone = 'neutral' | 'info' | 'safe' | 'warn' | 'danger';

export type CountdownSeconds = 3 | 5 | 10;
export type ShakeSensitivity = 'firm' | 'medium';
export type TriggerSource = 'manual' | 'shake' | 'timer';

export interface Contact {
  id: string;
  name: string;
  phone: string;
  relationship: string;
  selected: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ContactInput {
  name: string;
  phone: string;
  relationship?: string;
}

export type ContactErrors = Partial<Record<'name' | 'phone' | 'relationship' | 'form', string>>;

export interface Settings {
  countdownSeconds: CountdownSeconds;
  demoMode: boolean;
  shakeEnabled: boolean;
  shakeSensitivity: ShakeSensitivity;
  timerNotifications: boolean;
  customSosNote: string;
}

export type TimerStatus = 'idle' | 'active' | 'expired' | 'checked_in';

export interface TimerState {
  status: TimerStatus;
  durationMinutes: number;
  endsAt: number | null;
  startedAt: number | null;
  completedAt: number | null;
  note: string;
}

export interface Coords {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp?: number;
}

export type LocationStatus = 'idle' | 'loading' | 'available' | 'denied' | 'unavailable' | 'error';
export type PermissionLabel = PermissionState | 'unknown' | 'unsupported';

export interface LocationState {
  status: LocationStatus;
  coords: Coords | null;
  permissionState: PermissionLabel;
  errorMessage: string | null;
}

export type DeliveryState = 'demo_prepared' | 'delivered' | 'failed';

export interface AlertRecipient {
  id: string;
  name: string;
  phone: string;
  smsUri: string | null;
}

export interface AlertRecord {
  createdAt: number;
  triggeredBy: TriggerSource;
  selectedContacts: AlertRecipient[];
  hasLocation: boolean;
  coords: Coords | null;
  mapUrl: string | null;
  message: string;
  isDemo: boolean;
  webhookConfigured: boolean;
  deliveryState: DeliveryState;
  headline: string;
  statusDetail: string;
  logSummary: string;
}

export type SosPhase = 'closed' | 'countdown' | 'status';

export interface SosState {
  phase: SosPhase;
  remainingSeconds: number;
  totalSeconds: number;
  triggeredBy: TriggerSource;
  alertRecord: AlertRecord | null;
}

export interface MotionState {
  supported: boolean;
  active: boolean;
  permissionState: PermissionLabel;
  lastTestShakeAt: number | null;
  errorMessage: string | null;
}

export type NotificationPermissionLabel = NotificationPermission | 'unknown' | 'unsupported';

export interface NotificationsState {
  supported: boolean;
  permissionState: NotificationPermissionLabel;
}

export interface ActivityEntry {
  id: string;
  type: 'contact' | 'timer' | 'sos' | 'privacy';
  summary: string;
  detail: string;
  timestamp: number;
}

export interface ServerCapabilities {
  checked: boolean;
  webhookConfigured: boolean;
}

export interface AppState {
  route: Route;
  online: boolean;
  serverCapabilities: ServerCapabilities;
  contacts: Contact[];
  settings: Settings;
  timer: TimerState;
  location: LocationState;
  sos: SosState;
  motion: MotionState;
  notifications: NotificationsState;
  activityLog: ActivityEntry[];
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
