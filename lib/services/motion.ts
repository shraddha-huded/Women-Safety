import type { ShakeSensitivity } from '../types';

export const SHAKE_THRESHOLDS: Readonly<Record<ShakeSensitivity, number>> = Object.freeze({
  medium: 14,
  firm: 20
});

interface AccelSample {
  x?: number | null;
  y?: number | null;
  z?: number | null;
}

export function computeAccelerationMagnitude(accel: AccelSample | null | undefined): number {
  if (!accel) return 0;
  const x = Number(accel.x) || 0;
  const y = Number(accel.y) || 0;
  const z = Number(accel.z) || 0;
  return Math.sqrt(x * x + y * y + z * z);
}

export interface ShakeResult {
  triggered: boolean;
  magnitude: number;
  coolingDown?: boolean;
  peakCount?: number;
}

export interface ShakeDetector {
  getThreshold(): number;
  setSensitivity(next: ShakeSensitivity): void;
  processSample(accel: AccelSample | null | undefined, now?: number): ShakeResult;
  reset(): void;
}

export function createShakeDetector({
  sensitivity = 'firm' as ShakeSensitivity,
  requiredPeaks = 2,
  peakWindowMs = 900,
  cooldownMs = 5000
} = {}): ShakeDetector {
  let currentSensitivity: ShakeSensitivity = sensitivity;
  let peaks: number[] = [];
  let lastTriggerAt: number | null = null;

  const getThreshold = () => SHAKE_THRESHOLDS[currentSensitivity] ?? SHAKE_THRESHOLDS.firm;

  return {
    getThreshold,
    setSensitivity(next) {
      currentSensitivity = next === 'medium' ? 'medium' : 'firm';
      peaks = [];
    },
    processSample(accel, now = Date.now()) {
      const magnitude = computeAccelerationMagnitude(accel);
      if (magnitude < getThreshold()) {
        return { triggered: false, magnitude };
      }
      if (lastTriggerAt !== null && now - lastTriggerAt < cooldownMs) {
        return { triggered: false, magnitude, coolingDown: true };
      }

      peaks = peaks.filter((ts) => now - ts <= peakWindowMs);
      // Frames under 120ms apart belong to the same physical spike
      if (peaks.length === 0 || now - peaks[peaks.length - 1] >= 120) {
        peaks.push(now);
      }

      if (peaks.length >= requiredPeaks) {
        peaks = [];
        lastTriggerAt = now;
        return { triggered: true, magnitude };
      }
      return { triggered: false, magnitude, peakCount: peaks.length };
    },
    reset() {
      peaks = [];
    }
  };
}

type MotionEventCtor = typeof DeviceMotionEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

function getMotionCtor(win: Window | undefined): MotionEventCtor | undefined {
  return win && 'DeviceMotionEvent' in win ? (win.DeviceMotionEvent as MotionEventCtor) : undefined;
}

export function isMotionSupported(win: Window | undefined = typeof window === 'undefined' ? undefined : window): boolean {
  return Boolean(getMotionCtor(win));
}

export async function requestMotionPermission(
  win: Window | undefined = typeof window === 'undefined' ? undefined : window
): Promise<'granted' | 'denied' | 'unsupported'> {
  const ctor = getMotionCtor(win);
  if (!ctor) return 'unsupported';
  if (typeof ctor.requestPermission !== 'function') return 'granted';
  try {
    return (await ctor.requestPermission()) === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}
