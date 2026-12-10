export const SHAKE_THRESHOLDS = Object.freeze({
  medium: 14,
  firm: 20
});

export function computeAccelerationMagnitude(accel) {
  if (!accel) return 0;
  const x = Number(accel.x) || 0;
  const y = Number(accel.y) || 0;
  const z = Number(accel.z) || 0;
  return Math.sqrt(x * x + y * y + z * z);
}

export function createShakeDetector({
  sensitivity = 'firm',
  requiredPeaks = 2,
  peakWindowMs = 900,
  cooldownMs = 5000
} = {}) {
  let peaks = [];
  let lastTriggerAt = null;

  return {
    getThreshold() {
      return SHAKE_THRESHOLDS[sensitivity] ?? SHAKE_THRESHOLDS.firm;
    },
    setSensitivity(next) {
      sensitivity = next === 'medium' ? 'medium' : 'firm';
      peaks = [];
    },
    processSample(accel, now = Date.now()) {
      const threshold = this.getThreshold();
      const magnitude = computeAccelerationMagnitude(accel);

      if (magnitude < threshold) {
        return { triggered: false, magnitude };
      }

      if (lastTriggerAt !== null && now - lastTriggerAt < cooldownMs) {
        return { triggered: false, magnitude, coolingDown: true };
      }

      peaks = peaks.filter((ts) => now - ts <= peakWindowMs);
      // Avoid counting multiple frames from the exact same physical spike (<120ms apart)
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

export function isMotionSupported(win = globalThis.window) {
  return Boolean(win && 'DeviceMotionEvent' in win);
}

export function requiresMotionPermission(win = globalThis.window) {
  return Boolean(
    win &&
      win.DeviceMotionEvent &&
      typeof win.DeviceMotionEvent.requestPermission === 'function'
  );
}

export async function requestMotionPermission(win = globalThis.window) {
  if (!isMotionSupported(win)) {
    return 'unsupported';
  }
  if (!requiresMotionPermission(win)) {
    return 'granted';
  }
  try {
    const result = await win.DeviceMotionEvent.requestPermission();
    return result === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}
