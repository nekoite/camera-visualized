export type SensorFormatId = 'full-frame' | 'aps-c' | 'm43' | 'one-inch';

export interface SensorFormatSpec {
  id: SensorFormatId;
  name: string;
  shortName: string;
  widthMm: number;
  heightMm: number;
  aspectRatio: number;
  aspectLabel: string;
  diagonalMm: number;
  cropFactor: number;
  nominalCropLabel: string;
  /** Maximum permissible Circle of Confusion (mm) via Zeiss d/1500 formula */
  cocMm: number;
  description: string;
}

const FULL_FRAME_DIAGONAL = Math.hypot(36.0, 24.0);

function createSensorSpec(
  id: SensorFormatId,
  name: string,
  shortName: string,
  widthMm: number,
  heightMm: number,
  aspectLabel: string,
  nominalCropLabel: string,
  description: string
): SensorFormatSpec {
  const diagonalMm = Math.hypot(widthMm, heightMm);
  const cropFactor = FULL_FRAME_DIAGONAL / diagonalMm;
  const cocMm = diagonalMm / 1500;
  return {
    id,
    name,
    shortName,
    widthMm,
    heightMm,
    aspectRatio: widthMm / heightMm,
    aspectLabel,
    diagonalMm,
    cropFactor,
    nominalCropLabel,
    cocMm,
    description,
  };
}

export const SENSOR_FORMATS: Record<SensorFormatId, SensorFormatSpec> = {
  'full-frame': createSensorSpec(
    'full-frame',
    '全画幅 (Full Frame)',
    '全画幅',
    36.0,
    24.0,
    '3:2',
    '1.0×',
    '传统 135 胶片标准尺寸 (36×24mm)，视野宽广、高感纯净，在相同视角构图下最容易获得浅景深虚化。'
  ),
  'aps-c': createSensorSpec(
    'aps-c',
    'APS-C 半画幅',
    'APS-C',
    23.6,
    15.7,
    '3:2',
    '1.5×',
    '主流入门与进阶微单常用画幅 (23.6×15.7mm)，等效焦距需乘以约 1.53 倍裁切系数，机身镜头更轻便。'
  ),
  m43: createSensorSpec(
    'm43',
    'M4/3 画幅 (Micro 4/3)',
    'M4/3',
    17.3,
    13.0,
    '4:3',
    '2.0×',
    '4:3 宽高比传感器 (17.3×13.0mm)，对角线恰为全画幅一半（等效系数 2.0×），同视角下景深更深。'
  ),
  'one-inch': createSensorSpec(
    'one-inch',
    '1 英寸画幅 (1-inch)',
    '1英寸',
    13.2,
    8.8,
    '3:2',
    '2.7×',
    '高端卡片机与旗舰手机主摄常见规格 (13.2×8.8mm)，等效系数约 2.73×，日常拍摄极易获得前后全清晰画面。'
  ),
};

export const SENSOR_FORMAT_LIST: SensorFormatSpec[] = [
  SENSOR_FORMATS['full-frame'],
  SENSOR_FORMATS['aps-c'],
  SENSOR_FORMATS.m43,
  SENSOR_FORMATS['one-inch'],
];
