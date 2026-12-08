export interface ShutterStop {
  value: number;
  label: string;
}

export const APERTURE_STOPS: number[] = [1.4, 1.8, 2.0, 2.8, 4.0, 5.6, 8.0, 11, 16, 22];

export const SHUTTER_STOPS: ShutterStop[] = [
  { value: 1 / 4000, label: '1/4000s' },
  { value: 1 / 2000, label: '1/2000s' },
  { value: 1 / 1000, label: '1/1000s' },
  { value: 1 / 500, label: '1/500s' },
  { value: 1 / 250, label: '1/250s' },
  { value: 1 / 125, label: '1/125s' },
  { value: 1 / 60, label: '1/60s' },
  { value: 1 / 30, label: '1/30s' },
  { value: 1 / 15, label: '1/15s' },
  { value: 1 / 8, label: '1/8s' },
  { value: 1 / 4, label: '1/4s' },
  { value: 1 / 2, label: '1/2s' },
  { value: 1.0, label: '1.0s' },
  { value: 2.0, label: '2.0s' },
];

export const ISO_STOPS: number[] = [100, 200, 400, 800, 1600, 3200, 6400, 12800, 25600];

export const FOCAL_PRESETS: number[] = [16, 24, 35, 50, 85, 135, 200];

/**
 * Calibrated studio daylight illumination EV100 = 10.0
 * (At f/4, 1/125s, ISO 200 -> EV_cam = log2(16 * 125) - 1 = 9.966 ≈ 10.0 EV -> ΔEV ≈ 0.0)
 */
export const SCENE_BASE_EV = 10.0;

/** Constant rotation frequency of the dynamic pinwheel (revolutions per second) */
export const PINWHEEL_RPS = 1.5;

export interface ExposureInput {
  aperture: number;
  shutterSpeedSec: number;
  iso: number;
  aeLockAssist: boolean;
}

export interface ExposureMetrics {
  /** EV at ISO 100: log2(N^2 / t) */
  ev100: number;
  /** Effective camera EV setting accounting for ISO */
  evCamera: number;
  /** Scene reference EV */
  evScene: number;
  /** Exposure bias in stops: positive = overexposed, negative = underexposed */
  deltaEv: number;
  /** True linear luminance multiplier 2^(deltaEv) */
  physicalGain: number;
  /** Applied shader exposure multiplier (1.0 when AE Lock Assist is enabled) */
  effectiveGain: number;
  /** Luminance shot noise intensity [0..1] */
  lumaNoise: number;
  /** Color read noise intensity [0..1] */
  chromaNoise: number;
  /** Angular sweep of spinning pinwheel during shutter open time (degrees) */
  pinwheelSweepDeg: number;
  /** Angular sweep of spinning pinwheel during shutter open time (radians) */
  pinwheelSweepRad: number;
}

export function computeExposureMetrics(input: ExposureInput): ExposureMetrics {
  const N = Math.max(0.95, input.aperture);
  const t = Math.max(1 / 8000, input.shutterSpeedSec);
  const iso = Math.max(50, input.iso);

  const ev100 = Math.log2((N * N) / t);
  const evCamera = ev100 - Math.log2(iso / 100);
  const deltaEv = SCENE_BASE_EV - evCamera;

  const physicalGain = Math.pow(2, Math.max(-6, Math.min(6, deltaEv)));
  const effectiveGain = input.aeLockAssist ? 1.0 : physicalGain;

  // Sensor noise scales with sqrt(ISO/100)
  const maxSqrt = Math.sqrt(25600 / 100) - 1; // 15
  const normNoise = Math.max(0, Math.min(1, (Math.sqrt(iso / 100) - 1) / maxSqrt));
  const lumaNoise = Math.pow(normNoise, 1.15) * 0.34;
  const chromaNoise = Math.pow(normNoise, 1.35) * 0.24;

  const pinwheelSweepDeg = 360 * PINWHEEL_RPS * t;
  const pinwheelSweepRad = 2 * Math.PI * PINWHEEL_RPS * t;

  return {
    ev100,
    evCamera,
    evScene: SCENE_BASE_EV,
    deltaEv,
    physicalGain,
    effectiveGain,
    lumaNoise,
    chromaNoise,
    pinwheelSweepDeg,
    pinwheelSweepRad,
  };
}

export function formatShutterSpeed(seconds: number): string {
  // Match closest standard stop if within 2%
  for (const stop of SHUTTER_STOPS) {
    if (Math.abs(stop.value - seconds) / stop.value < 0.03) {
      return stop.label;
    }
  }
  if (seconds >= 0.4) {
    return `${seconds.toFixed(1)}s`;
  }
  const denom = Math.round(1 / seconds);
  return `1/${denom}s`;
}
