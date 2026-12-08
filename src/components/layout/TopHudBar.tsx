import React from 'react';
import {
  Camera,
  Eye,
  Lock,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  SunMedium,
  ArrowLeftRight,
} from 'lucide-react';
import { computeOpticalMetrics, formatDistance } from '../../core/optics';
import { computeExposureMetrics, formatShutterSpeed } from '../../core/exposure';
import { getActiveSensorSpec, useCameraStore } from '../../store/useCameraStore';

interface TopHudBarProps {
  onResetLateralView: () => void;
}

export const TopHudBar: React.FC<TopHudBarProps> = ({ onResetLateralView }) => {
  const sceneViewMode = useCameraStore((s) => s.sceneViewMode);
  const setSceneViewMode = useCameraStore((s) => s.setSceneViewMode);
  const aeLockAssist = useCameraStore((s) => s.aeLockAssist);
  const setAeLockAssist = useCameraStore((s) => s.setAeLockAssist);
  const showFrustum = useCameraStore((s) => s.showFrustum);
  const setShowFrustum = useCameraStore((s) => s.setShowFrustum);
  const isViewportSwapped = useCameraStore((s) => s.isViewportSwapped);
  const toggleViewportSwap = useCameraStore((s) => s.toggleViewportSwap);
  const isPanelOpen = useCameraStore((s) => s.isPanelOpen);
  const togglePanel = useCameraStore((s) => s.togglePanel);

  const sensorFormat = useCameraStore((s) => s.sensorFormat);
  const focalLengthMm = useCameraStore((s) => s.focalLengthMm);
  const aperture = useCameraStore((s) => s.aperture);
  const shutterSpeedSec = useCameraStore((s) => s.shutterSpeedSec);
  const iso = useCameraStore((s) => s.iso);
  const wbKelvin = useCameraStore((s) => s.wbKelvin);
  const focusDistanceM = useCameraStore((s) => s.focusDistanceM);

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

  const evFormatted = `${exposure.deltaEv >= 0 ? '+' : ''}${exposure.deltaEv.toFixed(1)} EV`;
  const evColor =
    Math.abs(exposure.deltaEv) <= 0.6
      ? 'text-emerald-400'
      : Math.abs(exposure.deltaEv) <= 1.8
        ? 'text-amber-400'
        : 'text-rose-400';

  return (
    <header
      data-hud-interactive="true"
      className="fixed top-3 left-3 right-3 z-35 flex flex-wrap items-center justify-between gap-2 pointer-events-none"
    >
      {/* Left Group: Brand + 3D / Lateral Perspective Switcher */}
      <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#12151c]/88 backdrop-blur-md border border-white/12 shadow-lg">
          <Camera className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="text-xs font-semibold tracking-wide text-slate-100 hidden sm:inline">
            相机 3D 光学可视化
          </span>
        </div>

        {/* Segmented Perspective Switcher */}
        <div className="flex items-center p-1 rounded-xl bg-[#12151c]/88 backdrop-blur-md border border-white/12 shadow-lg">
          <button
            type="button"
            onClick={() => setSceneViewMode('observer')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              sceneViewMode === 'observer'
                ? 'bg-sky-500/25 text-sky-300 border border-sky-400/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>3D 观察视角</span>
          </button>
          <button
            type="button"
            onClick={() => setSceneViewMode('lateral')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              sceneViewMode === 'lateral'
                ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>横向景深剖面</span>
          </button>
        </div>

        {/* Context Helper Action */}
        {sceneViewMode === 'observer' ? (
          <button
            type="button"
            onClick={() => setShowFrustum(!showFrustum)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-medium backdrop-blur-md border transition-all cursor-pointer shadow-lg ${
              showFrustum
                ? 'bg-[#12151c]/88 border-sky-400/35 text-sky-300'
                : 'bg-[#12151c]/80 border-white/10 text-slate-400 hover:text-slate-200'
            }`}
            title="显示或隐藏3D视场角棱锥与对焦框"
          >
            视锥线: {showFrustum ? '开' : '关'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onResetLateralView}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[#12151c]/88 backdrop-blur-md border border-white/12 text-slate-300 hover:text-white hover:border-white/25 transition-all cursor-pointer shadow-lg"
            title="重置横向剖面缩放与平移位置（滚轮可缩放横向标尺）"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>复位剖面</span>
          </button>
        )}
      </div>

      {/* Center Telemetry Strip (Compact Readout) */}
      <div className="hidden xl:flex items-center gap-3 px-3.5 py-1.5 rounded-xl bg-[#12151c]/85 backdrop-blur-md border border-white/10 text-xs font-mono tabular-nums text-slate-300 pointer-events-auto shadow-lg">
        <span className="text-amber-300 font-semibold">{sensor.shortName}</span>
        <span className="text-white/20">|</span>
        <span>
          {focalLengthMm}mm
          {sensor.id !== 'full-frame' && (
            <span className="text-slate-400 ml-1">
              (等效{Math.round(optical.equivalentFocalLengthMm)}mm)
            </span>
          )}
        </span>
        <span className="text-white/20">|</span>
        <span className="text-sky-300 font-semibold">f/{aperture.toFixed(1)}</span>
        <span className="text-white/20">|</span>
        <span>{formatShutterSpeed(shutterSpeedSec)}</span>
        <span className="text-white/20">|</span>
        <span>ISO {iso}</span>
        <span className="text-white/20">|</span>
        <span>{wbKelvin}K</span>
        <span className="text-white/20">|</span>
        <span className="text-emerald-300">
          总景深 {formatDistance(optical.totalDofM)}
        </span>
      </div>

      {/* Right Group: Exposure Mode + Swap + Control Panel Button (Esc) */}
      <div className="flex items-center gap-2 pointer-events-auto">
        {/* Exposure Mode Switch */}
        <button
          type="button"
          onClick={() => setAeLockAssist(!aeLockAssist)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium backdrop-blur-md border transition-all cursor-pointer shadow-lg ${
            aeLockAssist
              ? 'bg-[#12151c]/88 border-emerald-400/35 text-emerald-300'
              : 'bg-[#12151c]/88 border-amber-400/45 text-amber-300'
          }`}
          title={
            aeLockAssist
              ? '当前开启曝光锁定辅助：保持取景画面正常亮度以便观察景深/画幅；点击切换为M档真实物理曝光明暗'
              : '当前为M档全手动真实曝光：光圈/快门/ISO直接决定画面过曝或欠曝；点击开启亮度锁定辅助'
          }
        >
          {aeLockAssist ? (
            <Lock className="w-3.5 h-3.5" />
          ) : (
            <SunMedium className="w-3.5 h-3.5" />
          )}
          <span>{aeLockAssist ? '曝光锁定辅助' : 'M档真实明暗'}</span>
          <span className={`font-mono tabular-nums ml-1 ${evColor}`}>
            ({evFormatted})
          </span>
        </button>

        {/* Quick Swap Main <-> PiP Button */}
        <button
          type="button"
          onClick={toggleViewportSwap}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[#12151c]/88 backdrop-blur-md border border-white/12 text-slate-200 hover:border-sky-400/40 hover:text-sky-300 transition-all cursor-pointer shadow-lg"
          title="互换主视窗与画中画显示内容"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span className="hidden md:inline">
            {isViewportSwapped ? '主窗:实拍画面' : '切换主副画面'}
          </span>
        </button>

        {/* Primary Floating Panel Toggle (Click or Esc) */}
        <button
          type="button"
          onClick={togglePanel}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold backdrop-blur-md border transition-all cursor-pointer shadow-lg ${
            isPanelOpen
              ? 'bg-sky-500 text-slate-950 border-sky-300 shadow-sky-500/25'
              : 'bg-[#161b26]/92 text-sky-300 border-sky-400/45 hover:bg-sky-500/20'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>控制与公式面板</span>
          <kbd
            className={`px-1.5 py-0.5 text-[10px] font-mono rounded ${
              isPanelOpen
                ? 'bg-slate-950/25 text-slate-950'
                : 'bg-white/10 text-slate-300'
            }`}
          >
            Esc
          </kbd>
        </button>
      </div>
    </header>
  );
};
