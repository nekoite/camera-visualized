import { SensorFormatSpec } from '../data/sensorFormats';

export interface OpticalInput {
  /** Actual lens focal length f (mm) */
  focalLengthMm: number;
  /** Aperture f-number N (e.g. 2.8 for f/2.8) */
  aperture: number;
  /** Focus distance s measured from lens principal plane (m) */
  focusDistanceM: number;
  /** Active sensor format specification */
  sensor: SensorFormatSpec;
}

export interface OpticalMetrics {
  focalLengthMm: number;
  aperture: number;
  /** Clamped safe focus distance in meters and millimeters */
  focusDistanceM: number;
  focusDistanceMm: number;
  /** Permissible Circle of Confusion diameter c (mm) */
  cocMm: number;
  cropFactor: number;
  equivalentFocalLengthMm: number;
  /** Entrance pupil diameter A = f / N (mm) */
  entrancePupilMm: number;
  fovHorizontalDeg: number;
  fovVerticalDeg: number;
  fovDiagonalDeg: number;
  /** Exact hyperfocal distance H = f^2 / (N * c) + f */
  hyperfocalMm: number;
  hyperfocalM: number;
  /** Near DoF limit Dn from lens principal plane */
  nearLimitMm: number;
  nearLimitM: number;
  /** Whether focus distance s >= H (far limit extends to infinity) */
  isHyperfocal: boolean;
  /** Far DoF limit Df from lens principal plane (Infinity if s >= H) */
  farLimitMm: number;
  farLimitM: number;
  /** Front DoF: ΔL1 = s - Dn (m) */
  frontDofM: number;
  /** Rear DoF: ΔL2 = Df - s (m, Infinity if s >= H) */
  rearDofM: number;
  /** Total DoF: ΔL = Df - Dn (m, Infinity if s >= H) */
  totalDofM: number;
  /** Ratio ΔL2 / ΔL1 (Infinity if s >= H) */
  rearToFrontRatio: number;
  /** Percentage share of front DoF in total DoF (0 if s >= H) */
  frontSharePercent: number;
  /** Percentage share of rear DoF in total DoF (100 if s >= H) */
  rearSharePercent: number;
}

export function getMinFocusDistanceM(focalLengthMm: number): number {
  return Math.max(0.35, (5 * focalLengthMm) / 1000);
}

/**
 * Exact thin-lens geometric optics calculation for FOV, Hyperfocal Distance,
 * Near/Far Depth-of-Field limits, and Front/Rear asymmetry.
 */
export function computeOpticalMetrics(input: OpticalInput): OpticalMetrics {
  const f = Math.max(8, input.focalLengthMm);
  const N = Math.max(0.95, input.aperture);
  const { sensor } = input;
  const c = sensor.cocMm;

  const minFocusM = getMinFocusDistanceM(f);
  const focusDistanceM = Math.max(minFocusM, input.focusDistanceM);
  const s = focusDistanceM * 1000; // mm

  const cropFactor = sensor.cropFactor;
  const equivalentFocalLengthMm = f * cropFactor;
  const entrancePupilMm = f / N;

  const radToDeg = 180 / Math.PI;
  const fovHorizontalDeg = 2 * Math.atan(sensor.widthMm / (2 * f)) * radToDeg;
  const fovVerticalDeg = 2 * Math.atan(sensor.heightMm / (2 * f)) * radToDeg;
  const fovDiagonalDeg = 2 * Math.atan(sensor.diagonalMm / (2 * f)) * radToDeg;

  // Exact hyperfocal distance: H = f^2 / (N * c) + f
  const hMinusF = (f * f) / (N * c);
  const H = hMinusF + f;

  // Exact near limit: Dn = s * (H - f) / (H + s - 2f)
  const nearLimitMm = (s * hMinusF) / (H + s - 2 * f);
  const nearLimitM = nearLimitMm / 1000;

  const isHyperfocal = s >= H - 1e-4;
  const farLimitMm = isHyperfocal ? Number.POSITIVE_INFINITY : (s * hMinusF) / (H - s);
  const farLimitM = isHyperfocal ? Number.POSITIVE_INFINITY : farLimitMm / 1000;

  const frontDofM = Math.max(0, (s - nearLimitMm) / 1000);
  const rearDofM = isHyperfocal ? Number.POSITIVE_INFINITY : Math.max(0, (farLimitMm - s) / 1000);
  const totalDofM = isHyperfocal ? Number.POSITIVE_INFINITY : frontDofM + rearDofM;

  const rearToFrontRatio = isHyperfocal
    ? Number.POSITIVE_INFINITY
    : (H + s - 2 * f) / Math.max(1e-4, H - s);

  const frontSharePercent =
    isHyperfocal || totalDofM <= 0 ? 0 : (frontDofM / totalDofM) * 100;
  const rearSharePercent =
    isHyperfocal || totalDofM <= 0 ? 100 : (rearDofM / totalDofM) * 100;

  return {
    focalLengthMm: f,
    aperture: N,
    focusDistanceM,
    focusDistanceMm: s,
    cocMm: c,
    cropFactor,
    equivalentFocalLengthMm,
    entrancePupilMm,
    fovHorizontalDeg,
    fovVerticalDeg,
    fovDiagonalDeg,
    hyperfocalMm: H,
    hyperfocalM: H / 1000,
    nearLimitMm,
    nearLimitM,
    isHyperfocal,
    farLimitMm,
    farLimitM,
    frontDofM,
    rearDofM,
    totalDofM,
    rearToFrontRatio,
    frontSharePercent,
    rearSharePercent,
  };
}

/**
 * Exact physical blur circle diameter b(x) (in mm) on the sensor plane
 * for a point located at distance xM (in meters) from the lens principal plane:
 *   b(x) = [f^2 / (N * (s - f))] * (|x - s| / x)
 */
export function computeBlurCircleMm(
  objectDistanceM: number,
  focalLengthMm: number,
  aperture: number,
  focusDistanceM: number
): number {
  const f = Math.max(8, focalLengthMm);
  const N = Math.max(0.95, aperture);
  const minFocusMm = Math.max(350, 5 * f);
  const s = Math.max(minFocusMm, focusDistanceM * 1000);
  const x = Math.max(f * 1.05, objectDistanceM * 1000);

  return ((f * f) / (N * (s - f))) * (Math.abs(x - s) / x);
}

/**
 * Smart human-readable distance formatter for UI labels & formula results.
 */
export function formatDistance(meters: number, digits = 2): string {
  if (!Number.isFinite(meters)) {
    return '∞';
  }
  if (meters < 0.01) {
    return `${(meters * 1000).toFixed(1)} mm`;
  }
  if (meters < 1.0) {
    return `${(meters * 100).toFixed(1)} cm`;
  }
  if (meters >= 100) {
    return `${meters.toFixed(1)} m`;
  }
  return `${meters.toFixed(digits)} m`;
}
