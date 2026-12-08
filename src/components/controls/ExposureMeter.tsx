import React from 'react';
import { Lock, SunMedium } from 'lucide-react';
import { computeExposureMetrics } from '../../core/exposure';
import { useCameraStore } from '../../store/useCameraStore';

const EV_TICKS = [-3, -2, -1, 0, 1, 2, 3];

export const ExposureMeter: React.FC = () => {
  const aperture = useCameraStore((s) => s.aperture);
  const shutterSpeedSec = useCameraStore((s) => s.shutterSpeedSec);
  const iso = useCameraStore((s) => s.iso);
  const aeLockAssist = useCameraStore((s) => s.aeLockAssist);
  const setAeLockAssist = useCameraStore((s) => s.setAeLockAssist);

  const exp = computeExposureMetrics({
    aperture,
    shutterSpeedSec,
    iso,
    aeLockAssist,
  });

  const clamped = Math.max(-3.2, Math.min(3.2, exp.deltaEv));
  const pointerPercent = ((clamped + 3.2) / 6.4) * 100;

  const statusText =
    Math.abs(exp.deltaEv) <= 0.4
      ? '标准正常曝光'
      : exp.deltaEv > 0
        ? `过曝偏亮 +${exp.deltaEv.toFixed(1)} 档`
        : `欠曝偏暗 ${exp.deltaEv.toFixed(1)} 档`;

  return (
    <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-200">相机测光表 (EV)</span>
          <span
            className={`text-xs font-mono font-semibold px-1.5 py-0.5 rounded ${
              Math.abs(exp.deltaEv) <= 0.5
                ? 'bg-emerald-500/20 text-emerald-300'
                : Math.abs(exp.deltaEv) <= 1.8
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-rose-500/20 text-rose-300'
            }`}
          >
            {exp.deltaEv >= 0 ? '+' : ''}
            {exp.deltaEv.toFixed(2)} EV · {statusText}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setAeLockAssist(!aeLockAssist)}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
            aeLockAssist
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
              : 'bg-amber-500/20 border-amber-400/45 text-amber-300'
          }`}
        >
          {aeLockAssist ? (
            <Lock className="w-3 h-3" />
          ) : (
            <SunMedium className="w-3 h-3" />
          )}
          <span>{aeLockAssist ? '亮度锁定辅助: 开' : 'M档真实明暗'}</span>
        </button>
      </div>

      {/* Meter Scale Track */}
      <div className="relative pt-1 pb-3">
        <div className="relative h-2.5 rounded-full bg-gradient-to-r from-slate-900 via-slate-700 to-amber-100/80 border border-white/15">
          {/* Center 0 EV marker */}
          <div className="absolute left-1/2 -top-1 -bottom-1 w-0.5 bg-emerald-400" />
          {/* Live EV Needle */}
          <div
            style={{ left: `${pointerPercent}%` }}
            className={`absolute -top-1 -bottom-1 w-2.5 -translate-x-1/2 rounded-full shadow-md transition-all duration-75 ${
              Math.abs(exp.deltaEv) <= 0.5
                ? 'bg-emerald-400 ring-2 ring-emerald-950'
                : 'bg-amber-400 ring-2 ring-amber-950'
            }`}
          />
        </div>

        {/* Scale Numbers */}
        <div className="flex justify-between mt-1.5 px-1 text-[10px] font-mono text-slate-400">
          {EV_TICKS.map((t) => (
            <span
              key={t}
              className={t === 0 ? 'text-emerald-400 font-bold' : ''}
            >
              {t > 0 ? `+${t}` : t}
            </span>
          ))}
        </div>
      </div>

      {aeLockAssist && Math.abs(exp.deltaEv) > 0.6 && (
        <p className="text-[11px] text-slate-400 leading-relaxed">
          提示：当前物理曝光偏差为{' '}
          <span className="text-amber-300 font-mono">
            {exp.deltaEv >= 0 ? '+' : ''}
            {exp.deltaEv.toFixed(1)} EV
          </span>
          ，因开启了「曝光锁定辅助」，取景画面维持正常亮度以便观察景深。切换为「M档真实明暗」可查看真实过曝/欠曝效果。
        </p>
      )}
    </div>
  );
};
