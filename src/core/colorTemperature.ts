/** Reference color temperature of the simulated studio daylight illumination (Kelvin) */
export const SCENE_LIGHT_KELVIN = 5500;

export interface WbPreset {
  kelvin: number;
  label: string;
  desc: string;
}

export const WB_PRESETS: WbPreset[] = [
  { kelvin: 2800, label: '钨丝灯', desc: '2800K · 强补冷蓝' },
  { kelvin: 4000, label: '荧光灯', desc: '4000K · 偏冷清爽' },
  { kelvin: 5500, label: '标准日光', desc: '5500K · 色彩还原准确' },
  { kelvin: 6500, label: '阴天', desc: '6500K · 轻微偏暖' },
  { kelvin: 8500, label: '阴影/日落', desc: '8500K · 画面浓郁暖黄' },
];

/**
 * Converts blackbody color temperature T (Kelvin) into linear RGB tristimulus [0..1]
 * based on Tanner Helland Planckian approximation + sRGB-to-linear gamma 2.2.
 */
export function kelvinToLinearRgb(kelvin: number): [number, number, number] {
  const temp = Math.max(1500, Math.min(15000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  const srgbToLinear = (v255: number) => {
    const c = Math.max(0.01, Math.min(1, v255 / 255));
    return Math.pow(c, 2.2);
  };

  return [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)];
}

/**
 * Computes luminance-normalized linear RGB white balance gain matrix G_wb = C(T_light) / C(T_wb).
 * - At T_wb === 5500K (matching scene light): returns [1, 1, 1] (neutral white)
 * - At T_wb > 5500K (e.g. 8500K): camera assumes blue ambient light -> boosts Red/Yellow -> warm photo!
 * - At T_wb < 5500K (e.g. 2800K): camera assumes warm ambient light -> boosts Blue -> cool blue photo!
 */
export function computeWhiteBalanceGain(
  cameraWbKelvin: number,
  sceneLightKelvin = SCENE_LIGHT_KELVIN
): [number, number, number] {
  const light = kelvinToLinearRgb(sceneLightKelvin);
  const wb = kelvinToLinearRgb(cameraWbKelvin);

  const rawR = light[0] / wb[0];
  const rawG = light[1] / wb[1];
  const rawB = light[2] / wb[2];

  // Preserve Rec.709 perceived luminance so WB adjusts chromaticity without skewing EV
  const luma = 0.2126 * rawR + 0.7152 * rawG + 0.0722 * rawB;
  return [rawR / luma, rawG / luma, rawB / luma];
}
