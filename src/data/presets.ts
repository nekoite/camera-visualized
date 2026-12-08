import { SensorFormatId } from './sensorFormats';

export interface CameraPreset {
  id: string;
  title: string;
  badge: string;
  summary: string;
  params: {
    sensorFormat: SensorFormatId;
    focalLengthMm: number;
    aperture: number;
    shutterSpeedSec: number;
    iso: number;
    wbKelvin: number;
    cameraZ: number;
    focusDistanceM: number;
    afContinuous?: boolean;
  };
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'portrait-bokeh',
    title: '大光圈人像虚化',
    badge: '85mm f/1.4',
    summary: '全画幅 85mm 大光圈特写：总景深仅十余厘米，主体锐利，远景串灯化作硕大柔美的圆形散景光斑。',
    params: {
      sensorFormat: 'full-frame',
      focalLengthMm: 85,
      aperture: 1.4,
      shutterSpeedSec: 1 / 1000,
      iso: 100,
      wbKelvin: 5500,
      cameraZ: 1.6,
      focusDistanceM: 3.4,
      afContinuous: false,
    },
  },
  {
    id: 'hyperfocal-landscape',
    title: '超焦距风光全清晰',
    badge: '24mm f/11',
    summary: '24mm 广角配合 f/11 小光圈并对焦在超焦距附近：后景深直接延伸至无穷远 ∞，近景到远景全部清晰。',
    params: {
      sensorFormat: 'full-frame',
      focalLengthMm: 24,
      aperture: 11,
      shutterSpeedSec: 1 / 30,
      iso: 400,
      wbKelvin: 5500,
      cameraZ: 2.0,
      focusDistanceM: 2.0,
      afContinuous: false,
    },
  },
  {
    id: 'dolly-wide',
    title: '希区柯克对比①：广角近拍',
    badge: '24mm 近机位',
    summary: '推近镜头至主体前 1.2m 用 24mm 广角拍摄：近景台灯显得极大、远景拱门显得极远，空间纵深强烈夸张。',
    params: {
      sensorFormat: 'full-frame',
      focalLengthMm: 24,
      aperture: 5.6,
      shutterSpeedSec: 1 / 125,
      iso: 400,
      wbKelvin: 5500,
      cameraZ: 3.8,
      focusDistanceM: 1.2,
      afContinuous: true,
    },
  },
  {
    id: 'dolly-tele',
    title: '希区柯克对比②：长焦远拍',
    badge: '105mm 远机位',
    summary: '拉远镜头至 0.0m 用 105mm 长焦拍摄：主体雕像大小几乎不变，但后方拱门与串灯被强烈“拉近放大”（空间压缩）。',
    params: {
      sensorFormat: 'full-frame',
      focalLengthMm: 105,
      aperture: 5.6,
      shutterSpeedSec: 1 / 125,
      iso: 400,
      wbKelvin: 5500,
      cameraZ: 0.0,
      focusDistanceM: 5.0,
      afContinuous: true,
    },
  },
  {
    id: 'fast-shutter-freeze',
    title: '高速快门瞬间定格',
    badge: '1/2000s 凝固',
    summary: '1/2000 秒极短曝光时间：正在高速旋转的六色风车叶片边缘分毫毕现，完全凝固无残影。',
    params: {
      sensorFormat: 'full-frame',
      focalLengthMm: 50,
      aperture: 2.0,
      shutterSpeedSec: 1 / 2000,
      iso: 800,
      wbKelvin: 5500,
      cameraZ: 2.0,
      focusDistanceM: 3.15,
      afContinuous: false,
    },
  },
  {
    id: 'slow-shutter-motion',
    title: '慢速快门旋转拉丝',
    badge: '1/2s 动态拖影',
    summary: '1/2 秒长曝光配合 f/16 小光圈与 ISO 100：风车在快门开启期间旋转 270°，形成绚丽的扇形丝滑色彩轨迹。',
    params: {
      sensorFormat: 'full-frame',
      focalLengthMm: 50,
      aperture: 16,
      shutterSpeedSec: 0.5,
      iso: 100,
      wbKelvin: 5500,
      cameraZ: 2.0,
      focusDistanceM: 3.15,
      afContinuous: false,
    },
  },
];
