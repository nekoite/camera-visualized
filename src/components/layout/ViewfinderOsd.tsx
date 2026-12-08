import React, { useEffect, useState } from 'react';
import { computeOpticalMetrics, formatDistance } from '../../core/optics';
import { computeExposureMetrics, formatShutterSpeed } from '../../core/exposure';
import { AfIndicatorState } from '../../scene/DualViewportRenderer';
import { getActiveSensorSpec, useCameraStore } from '../../store/useCameraStore';

interface ViewfinderOsdProps {
  afIndicator: AfIndicatorState | null;
  compact?: boolean;
}

/**
 * Authentic Mirrorless Camera Viewfinder HUD Overlay (displayed over whichever viewport
 * currently renders the Virtual Camera Captured Photo).
 */
export const ViewfinderOsd: React.FC<ViewfinderOsdProps> = ({
  afIndicator,
  compact = false,
}) => {
  const sensorFormat = useCameraStore((s) => s.sensorFormat);
  const focalLengthMm = useCameraStore((s) => s.focalLengthMm);
  const aperture = useCameraStore((s) => s.aperture);
  const shutterSpeedSec = useCameraStore((s) => s.shutterSpeedSec);
  const iso = useCameraStore((s) => s.iso);
  const wbKelvin = useCameraStore((s) => s.wbKelvin);
  const focusDistanceM = useCameraStore((s) => s.focusDistanceM);
  const aeLockAssist = useCameraStore((s) => s.aeLockAssist);
  const afContinuous = useCameraStore((s) => s.afContinuous);

  const [showAfBox, setShowAfBox] = useState(false);

  useEffect(() => {
    if (!afIndicator) return;
    setShowAfBox(true);
    const timer = window.setTimeout(() => setShowAfBox(false), 1800);
    return () => window.clearTimeout(timer);
  }, [afIndicator]);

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

  const evClamped = Math.max(-3, Math.min(3, exposure.deltaEv));
  const evPercent = ((evClamped + 3) / 6) * 100;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2.5 select-none">
      {/* Top Viewfinder Info Strip */}
      <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono tabular-nums text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
        <div className="flex items-center gap-1 bg-black/50 px-2 py-0.5 rounded-md backdrop-blur-[2px] border border-white/10 whitespace-nowrap">
          <span className="px-1 py-0.2 bg-white/15 rounded font-bold text-[10px]">
            {aeLockAssist ? 'M+AE' : 'M'}
          </span>
          <span className="text-amber-300">{sensor.shortName}</span>
          {!compact && (
            <>
              <span className="text-white/40">·</span>
              <span>{sensor.aspectLabel}</span>
              <span className="text-white/40">·</span>
              <span className="text-emerald-300">
                {afContinuous ? 'AF-C' : 'MF/AF'}
              </span>
            </>
          )}
        </div>

        <div className="bg-black/50 px-2 py-0.5 rounded-md backdrop-blur-[2px] border border-white/10 text-slate-200 whitespace-nowrap">
          <span>{focalLengthMm}mm</span>
          <span className="text-white/40 mx-1">/</span>
          <span>{optical.fovHorizontalDeg.toFixed(0)}°</span>
        </div>
      </div>

      {/* Subtle Corner Viewfinder Brackets + Animated Green Click-to-Focus AF Box */}
      <div className="relative flex-1 my-1">
        {/* 4 Corner Frame Marks */}
        <div className="absolute top-2 left-2 w-3.5 h-3.5 border-t border-l border-white/35" />
        <div className="absolute top-2 right-2 w-3.5 h-3.5 border-t border-r border-white/35" />
        <div className="absolute bottom-2 left-2 w-3.5 h-3.5 border-b border-l border-white/35" />
        <div className="absolute bottom-2 right-2 w-3.5 h-3.5 border-b border-r border-white/35" />

        {/* Center Crosshair */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 opacity-35">
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white" />
          <div className="absolute top-1/2 left-0 right-0 h-px bg-white" />
        </div>

        {/* Active AF-S Confirmation Box */}
        {showAfBox && afIndicator && (
          <div
            style={{
              left: `${afIndicator.xNorm * 100}%`,
              top: `${afIndicator.yNorm * 100}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
          >
            <div className="w-11 h-11 border-2 border-emerald-400 rounded-sm shadow-[0_0_10px_rgba(16,185,129,0.6)] animate-pulse" />
            <span className="mt-1 px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-400/60 text-[10px] font-mono text-emerald-300 whitespace-nowrap">
              AF {afIndicator.distanceM.toFixed(2)}m
            </span>
          </div>
        )}
      </div>

      {/* Bottom Camera Exposure Telemetry Bar */}
      <div className="flex items-center justify-between gap-1.5 bg-black/55 backdrop-blur-xs px-2 py-1 rounded-lg border border-white/10 text-[11px] font-mono tabular-nums text-slate-100 whitespace-nowrap overflow-hidden">
        <div className="flex items-center gap-2.5">
          <span className="text-sky-300 font-bold">f/{aperture.toFixed(1)}</span>
          <span>{formatShutterSpeed(shutterSpeedSec)}</span>
          <span>ISO {iso}</span>
          {!compact && <span className="text-amber-200">{wbKelvin}K</span>}
          <span className="text-emerald-300">
            s={formatDistance(optical.focusDistanceM)}
          </span>
        </div>

        {/* Mini Viewfinder EV Scale (-3 .. 0 .. +3) */}
        <div className="flex items-center gap-1.5">
          <span
            className={`text-[10px] font-semibold ${
              Math.abs(exposure.deltaEv) <= 0.6
                ? 'text-emerald-400'
                : 'text-amber-400'
            }`}
          >
            {exposure.deltaEv >= 0 ? '+' : ''}
            {exposure.deltaEv.toFixed(1)}EV
          </span>
          <div className="relative w-16 h-2 bg-white/15 rounded-full overflow-hidden">
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/60" />
            <div
              style={{ left: `${evPercent}%` }}
              className={`absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full ${
                Math.abs(exposure.deltaEv) <= 0.6
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
