import React from 'react';
import {
  BookOpen,
  Crosshair,
  RotateCcw,
  Sparkles,
  Infinity as InfinityIcon,
} from 'lucide-react';
import {
  computeOpticalMetrics,
  formatDistance,
  getMinFocusDistanceM,
} from '../../core/optics';
import {
  APERTURE_STOPS,
  computeExposureMetrics,
  FOCAL_PRESETS,
  formatShutterSpeed,
  ISO_STOPS,
  SHUTTER_STOPS,
} from '../../core/exposure';
import { WB_PRESETS } from '../../core/colorTemperature';
import { SENSOR_FORMAT_LIST } from '../../data/sensorFormats';
import { CAMERA_PRESETS } from '../../data/presets';
import {
  CAMERA_RAIL_MAX_Z,
  CAMERA_RAIL_MIN_Z,
  MAIN_SUBJECT_WORLD_Z,
} from '../../data/sceneObjects';
import { ParameterTopicId } from '../../data/tutorials';
import { getActiveSensorSpec, useCameraStore } from '../../store/useCameraStore';
import { ExposureMeter } from './ExposureMeter';

interface ParameterSlidersProps {
  /** Whether the parent panel is in wide 2-column mode (if compact, clicking ? switches tab to guide) */
  isTwoColumn: boolean;
}

export const ParameterSliders: React.FC<ParameterSlidersProps> = ({
  isTwoColumn,
}) => {
  const sensorFormat = useCameraStore((s) => s.sensorFormat);
  const focalLengthMm = useCameraStore((s) => s.focalLengthMm);
  const aperture = useCameraStore((s) => s.aperture);
  const shutterSpeedSec = useCameraStore((s) => s.shutterSpeedSec);
  const iso = useCameraStore((s) => s.iso);
  const wbKelvin = useCameraStore((s) => s.wbKelvin);
  const cameraZ = useCameraStore((s) => s.cameraZ);
  const focusDistanceM = useCameraStore((s) => s.focusDistanceM);
  const afContinuous = useCameraStore((s) => s.afContinuous);
  const aeLockAssist = useCameraStore((s) => s.aeLockAssist);
  const activePresetId = useCameraStore((s) => s.activePresetId);

  const setSensorFormat = useCameraStore((s) => s.setSensorFormat);
  const setFocalLength = useCameraStore((s) => s.setFocalLength);
  const setAperture = useCameraStore((s) => s.setAperture);
  const setShutterSpeed = useCameraStore((s) => s.setShutterSpeed);
  const setIso = useCameraStore((s) => s.setIso);
  const setWbKelvin = useCameraStore((s) => s.setWbKelvin);
  const setCameraZ = useCameraStore((s) => s.setCameraZ);
  const setFocusDistance = useCameraStore((s) => s.setFocusDistance);
  const focusOnMainSubject = useCameraStore((s) => s.focusOnMainSubject);
  const setAfContinuous = useCameraStore((s) => s.setAfContinuous);
  const applyPreset = useCameraStore((s) => s.applyPreset);
  const resetDefault = useCameraStore((s) => s.resetDefault);
  const setActiveTopic = useCameraStore((s) => s.setActiveTopic);
  const setActiveTab = useCameraStore((s) => s.setActiveTab);

  const sensor = getActiveSensorSpec({ sensorFormat });
  const optical = computeOpticalMetrics({
    focalLengthMm,
    aperture,
    focusDistanceM,
    sensor,
  });
  const exposure = computeExposureMetrics({
    aperture,
    shutterSpeedSec,
    iso,
    aeLockAssist,
  });

  const openTopicGuide = (topic: ParameterTopicId) => {
    setActiveTopic(topic);
    if (!isTwoColumn) {
      setActiveTab('guide');
    } else {
      setActiveTab('guide');
    }
  };

  // Logarithmic mapping helpers for Shutter Speed [1/4000 .. 2.0s] and ISO [100 .. 25600]
  const shutterLogMin = Math.log2(1 / 4000);
  const shutterLogMax = Math.log2(2.0);
  const shutterSliderVal =
    ((Math.log2(shutterSpeedSec) - shutterLogMin) /
      (shutterLogMax - shutterLogMin)) *
    100;

  const isoLogMin = Math.log2(100);
  const isoLogMax = Math.log2(25600);
  const isoSliderVal =
    ((Math.log2(iso) - isoLogMin) / (isoLogMax - isoLogMin)) * 100;

  // Logarithmic mapping for Focus Distance [minFocus .. 25.0m] for finer precision at close range
  const minFocusM = getMinFocusDistanceM(focalLengthMm);
  const focusLogMin = Math.log2(minFocusM);
  const focusLogMax = Math.log2(25.0);
  const focusSliderVal =
    ((Math.log2(Math.max(minFocusM, focusDistanceM)) - focusLogMin) /
      (focusLogMax - focusLogMin)) *
    100;

  return (
    <div className="space-y-4">
      {/* 1. Classic Photography Teaching Presets */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
            <Sparkles className="w-3.5 h-3.5" />
            <span>经典摄影对比预设（一键体验）</span>
          </div>
          <button
            type="button"
            onClick={resetDefault}
            className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>重置默认</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {CAMERA_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                title={preset.summary}
                className={`text-left px-2.5 py-2 rounded-lg border transition-all cursor-pointer ${
                  active
                    ? 'bg-sky-500/20 border-sky-400/60 text-sky-200 shadow-xs'
                    : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/8 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold leading-tight">
                    {preset.title}
                  </span>
                  <span className="text-[10px] font-mono px-1 py-0.2 rounded bg-black/35 text-sky-300 shrink-0 whitespace-nowrap">
                    {preset.badge}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Exposure Meter & Mode Switch */}
      <ExposureMeter />

      {/* 3. Sensor Format Selector */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            画幅规格 (Sensor Format)
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-amber-300">
              {sensor.widthMm}×{sensor.heightMm}mm · 弥散圆 c={sensor.cocMm.toFixed(3)}mm
            </span>
            <button
              type="button"
              onClick={() => openTopicGuide('sensorFormat')}
              className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3 h-3" />
              <span>科普</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {SENSOR_FORMAT_LIST.map((item) => {
            const selected = item.id === sensorFormat;
            const boxW = Math.round((item.widthMm / 36) * 28);
            const boxH = Math.round((item.heightMm / 24) * 19);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSensorFormat(item.id)}
                className={`flex flex-col items-center justify-center py-2 px-1.5 rounded-lg border transition-all cursor-pointer ${
                  selected
                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                    : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/10 text-slate-300'
                }`}
              >
                {/* Proportional visual sensor rectangle inside full-frame dashed reference */}
                <div className="w-[30px] h-[21px] border border-dashed border-slate-500/60 flex items-center justify-center mb-1 rounded-[2px]">
                  <div
                    style={{ width: boxW, height: boxH }}
                    className={`${
                      selected
                        ? 'bg-amber-400/60 border border-amber-300'
                        : 'bg-slate-400/35 border border-slate-400/70'
                    }`}
                  />
                </div>
                <span className="text-[11px] font-semibold">{item.shortName}</span>
                <span className="text-[10px] font-mono text-slate-400">
                  {item.nominalCropLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Camera Dolly Rail Position (Strictly Forward/Backward along Z) */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            镜头前后位置 (单轴导轨 Z)
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-sky-300 tabular-nums">
              Z = {cameraZ.toFixed(2)} m (距主体 {(MAIN_SUBJECT_WORLD_Z - cameraZ).toFixed(2)}m)
            </span>
            <button
              type="button"
              onClick={() => openTopicGuide('cameraPosition')}
              className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3 h-3" />
              <span>科普</span>
            </button>
          </div>
        </div>
        <input
          type="range"
          min={CAMERA_RAIL_MIN_Z}
          max={CAMERA_RAIL_MAX_Z}
          step={0.02}
          value={cameraZ}
          onChange={(e) => setCameraZ(parseFloat(e.target.value))}
          className="w-full"
        />
        <div className="flex justify-between text-[10px] text-slate-400 font-mono">
          <span>← 后退拉远 (0.0m · 按 S/↓)</span>
          <span>支持在3D场景中直接拖拽相机</span>
          <span>推进靠近 (4.2m · 按 W/↑) →</span>
        </div>
      </div>

      {/* 5. Focal Length f */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            物理焦距 (Focal Length f)
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-sky-300 tabular-nums">
              {focalLengthMm} mm{' '}
              <span className="text-slate-400 font-normal">
                (等效 {Math.round(optical.equivalentFocalLengthMm)}mm · FOV{' '}
                {optical.fovHorizontalDeg.toFixed(1)}°)
              </span>
            </span>
            <button
              type="button"
              onClick={() => openTopicGuide('focalLength')}
              className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3 h-3" />
              <span>科普</span>
            </button>
          </div>
        </div>

        <input
          type="range"
          min={14}
          max={200}
          step={1}
          value={focalLengthMm}
          onChange={(e) => setFocalLength(parseFloat(e.target.value))}
          className="w-full"
        />

        <div className="flex flex-wrap gap-1">
          {FOCAL_PRESETS.map((mm) => (
            <button
              key={mm}
              type="button"
              onClick={() => setFocalLength(mm)}
              className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                focalLengthMm === mm
                  ? 'bg-sky-500 text-slate-950 font-bold'
                  : 'bg-white/5 text-slate-400 hover:bg-white/12 hover:text-white'
              }`}
            >
              {mm}mm
            </button>
          ))}
        </div>
      </div>

      {/* 6. Aperture N */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            光圈 (Aperture F值)
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-sky-300 tabular-nums">
              f/{aperture.toFixed(1)}{' '}
              <span className="text-slate-400 font-normal">
                (入瞳孔径 {optical.entrancePupilMm.toFixed(1)}mm)
              </span>
            </span>
            <button
              type="button"
              onClick={() => openTopicGuide('aperture')}
              className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3 h-3" />
              <span>科普</span>
            </button>
          </div>
        </div>

        <input
          type="range"
          min={1.4}
          max={22}
          step={0.1}
          value={aperture}
          onChange={(e) => setAperture(parseFloat(e.target.value))}
          className="w-full"
        />

        <div className="flex flex-wrap gap-1">
          {APERTURE_STOPS.map((stop) => (
            <button
              key={stop}
              type="button"
              onClick={() => setAperture(stop)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                Math.abs(aperture - stop) < 0.08
                  ? 'bg-sky-500 text-slate-950 font-bold'
                  : 'bg-white/5 text-slate-400 hover:bg-white/12 hover:text-white'
              }`}
            >
              f/{stop}
            </button>
          ))}
        </div>
      </div>

      {/* 7. Focus Distance s */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            对焦距离 (Focus Distance s)
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-emerald-300 tabular-nums">
              s = {formatDistance(optical.focusDistanceM)}
            </span>
            <button
              type="button"
              onClick={() => openTopicGuide('focusDistance')}
              className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3 h-3" />
              <span>科普</span>
            </button>
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          step={0.2}
          value={focusSliderVal}
          onChange={(e) => {
            const pct = parseFloat(e.target.value) / 100;
            const nextM = Math.pow(
              2,
              focusLogMin + pct * (focusLogMax - focusLogMin)
            );
            setFocusDistance(nextM);
          }}
          className="w-full"
        />

        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={focusOnMainSubject}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[11px] text-emerald-300 cursor-pointer"
            >
              <Crosshair className="w-3 h-3" />
              <span>对焦主体雕像</span>
            </button>

            {optical.hyperfocalM <= 25.0 && (
              <button
                type="button"
                onClick={() => setFocusDistance(optical.hyperfocalM + 0.02)}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/40 text-[11px] text-purple-300 cursor-pointer"
                title="一键将焦点设在超焦距 H 处，体验后景深延伸至无穷远 ∞"
              >
                <InfinityIcon className="w-3 h-3" />
                <span>对焦超焦距 ({formatDistance(optical.hyperfocalM)})</span>
              </button>
            )}
          </div>

          <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={afContinuous}
              onChange={(e) => setAfContinuous(e.target.checked)}
              className="rounded accent-emerald-400"
            />
            <span>移动机位自动追焦主体 (AF-C)</span>
          </label>
        </div>
      </div>

      {/* 8. Shutter Speed t */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            快门速度 (Shutter Speed)
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-rose-300 tabular-nums">
              {formatShutterSpeed(shutterSpeedSec)}{' '}
              <span className="text-slate-400 font-normal">
                (风车旋转扫角 {Math.min(360, exposure.pinwheelSweepDeg).toFixed(1)}°)
              </span>
            </span>
            <button
              type="button"
              onClick={() => openTopicGuide('shutterSpeed')}
              className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3 h-3" />
              <span>科普</span>
            </button>
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          step={0.5}
          value={shutterSliderVal}
          onChange={(e) => {
            const pct = parseFloat(e.target.value) / 100;
            const sec = Math.pow(
              2,
              shutterLogMin + pct * (shutterLogMax - shutterLogMin)
            );
            setShutterSpeed(sec);
          }}
          className="w-full"
        />

        <div className="flex flex-wrap gap-1">
          {[
            SHUTTER_STOPS[1], // 1/2000s
            SHUTTER_STOPS[3], // 1/500s
            SHUTTER_STOPS[5], // 1/125s
            SHUTTER_STOPS[7], // 1/30s
            SHUTTER_STOPS[9], // 1/8s
            SHUTTER_STOPS[11], // 1/2s
            SHUTTER_STOPS[12], // 1.0s
          ].map((st) => (
            <button
              key={st.label}
              type="button"
              onClick={() => setShutterSpeed(st.value)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                Math.abs(shutterSpeedSec - st.value) / st.value < 0.08
                  ? 'bg-rose-500 text-white font-bold'
                  : 'bg-white/5 text-slate-400 hover:bg-white/12 hover:text-white'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* 9. ISO Sensitivity */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            感光度 (ISO)
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-amber-300 tabular-nums">
              ISO {iso}{' '}
              <span className="text-slate-400 font-normal">
                ({iso <= 400 ? '纯净低噪' : iso <= 3200 ? '轻度颗粒' : '显著高感彩噪'})
              </span>
            </span>
            <button
              type="button"
              onClick={() => openTopicGuide('iso')}
              className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3 h-3" />
              <span>科普</span>
            </button>
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          step={0.5}
          value={isoSliderVal}
          onChange={(e) => {
            const pct = parseFloat(e.target.value) / 100;
            const nextIso = Math.pow(
              2,
              isoLogMin + pct * (isoLogMax - isoLogMin)
            );
            setIso(nextIso);
          }}
          className="w-full"
        />

        <div className="flex flex-wrap gap-1">
          {ISO_STOPS.map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => setIso(val)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                Math.abs(iso - val) / val < 0.08
                  ? 'bg-amber-400 text-slate-950 font-bold'
                  : 'bg-white/5 text-slate-400 hover:bg-white/12 hover:text-white'
              }`}
            >
              {val}
            </button>
          ))}
        </div>
      </div>

      {/* 10. White Balance Kelvin */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            白平衡色温 (White Balance)
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-amber-200 tabular-nums">
              {wbKelvin} K{' '}
              <span className="text-slate-400 font-normal">
                (
                {Math.abs(wbKelvin - 5500) <= 250
                  ? '色彩准确还原'
                  : wbKelvin < 5500
                    ? '画面偏冷蓝'
                    : '画面偏暖黄'}
                )
              </span>
            </span>
            <button
              type="button"
              onClick={() => openTopicGuide('whiteBalance')}
              className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3 h-3" />
              <span>科普</span>
            </button>
          </div>
        </div>

        {/* Custom Cool-Blue -> Neutral -> Warm-Amber Gradient Slider Wrapper */}
        <div className="relative py-1">
          <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-sky-400 via-slate-100 to-amber-400 pointer-events-none" />
          <input
            type="range"
            min={2500}
            max={10000}
            step={50}
            value={wbKelvin}
            onChange={(e) => setWbKelvin(parseFloat(e.target.value))}
            className="w-full absolute inset-0 opacity-90"
          />
        </div>

        <div className="flex flex-wrap gap-1 pt-1">
          {WB_PRESETS.map((wp) => (
            <button
              key={wp.kelvin}
              type="button"
              onClick={() => setWbKelvin(wp.kelvin)}
              title={wp.desc}
              className={`px-2 py-0.5 rounded text-[10px] cursor-pointer transition-colors ${
                Math.abs(wbKelvin - wp.kelvin) <= 100
                  ? 'bg-slate-100 text-slate-950 font-bold'
                  : 'bg-white/5 text-slate-300 hover:bg-white/12'
              }`}
            >
              {wp.label} {wp.kelvin}K
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
