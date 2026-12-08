export interface SceneLandmark {
  id: string;
  name: string;
  shortName: string;
  /** World Z coordinate along optical axis (meters) */
  worldZ: number;
  /** World X offset (meters) so objects don't completely occlude one another */
  worldX: number;
  /** Approximate top height Y (meters) for lateral leader lines */
  topY: number;
  accentColor: string;
  role: string;
}

/** Main focus target world Z coordinate (meters) */
export const MAIN_SUBJECT_WORLD_Z = 5.0;

/** Camera lens center height above ground (meters) */
export const CAMERA_LENS_Y = 1.2;

/** Allowed Z range for the single-axis camera dolly rail (meters) */
export const CAMERA_RAIL_MIN_Z = 0.0;
export const CAMERA_RAIL_MAX_Z = 4.2;

export const SCENE_LANDMARKS: SceneLandmark[] = [
  {
    id: 'foreground-lamp',
    name: '近景台灯与盆栽',
    shortName: '近景盆栽',
    worldZ: 3.3,
    worldX: -0.26,
    topY: 1.22,
    accentColor: '#38bdf8',
    role: '测试前景深虚化与广角近大远小透视',
  },
  {
    id: 'main-sculpture',
    name: '核心雕像与24色卡',
    shortName: '主体雕像',
    worldZ: 5.0,
    worldX: -0.15,
    topY: 1.85,
    accentColor: '#10b981',
    role: '主对焦目标 · 观察合焦锐度与白平衡偏色',
  },
  {
    id: 'spinning-pinwheel',
    name: '匀速旋转彩色风车',
    shortName: '旋转风车',
    worldZ: 5.35,
    worldX: 0.62,
    topY: 1.78,
    accentColor: '#f43f5e',
    role: '恒定转速 1.5圈/秒 · 观察快门定格或拖影',
  },
  {
    id: 'midground-arch',
    name: '中远景古典拱门柱',
    shortName: '中景拱门',
    worldZ: 8.5,
    worldX: 0.0,
    topY: 2.65,
    accentColor: '#f59e0b',
    role: '观察后景深清晰边界与长焦空间压缩感',
  },
  {
    id: 'bokeh-lights',
    name: '远景霓虹散景串灯',
    shortName: '远景散景灯',
    worldZ: 14.5,
    worldX: 0.0,
    topY: 2.5,
    accentColor: '#a855f7',
    role: '失焦时化为圆形焦外光斑（直径正比于弥散圆）',
  },
];
