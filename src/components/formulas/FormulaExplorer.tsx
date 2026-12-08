import React from 'react';
import {
  computeBlurCircleMm,
  computeOpticalMetrics,
  formatDistance,
} from '../../core/optics';
import {
  computeExposureMetrics,
  formatShutterSpeed,
  SCENE_BASE_EV,
} from '../../core/exposure';
import {
  computeWhiteBalanceGain,
  SCENE_LIGHT_KELVIN,
} from '../../core/colorTemperature';
import { SCENE_LANDMARKS } from '../../data/sceneObjects';
import { getActiveSensorSpec, useCameraStore } from '../../store/useCameraStore';
import { KatexMath } from './KatexMath';

export const FormulaExplorer: React.FC = () => {
  const sensorFormat = useCameraStore((s) => s.sensorFormat);
  const focalLengthMm = useCameraStore((s) => s.focalLengthMm);
  const aperture = useCameraStore((s) => s.aperture);
  const shutterSpeedSec = useCameraStore((s) => s.shutterSpeedSec);
  const iso = useCameraStore((s) => s.iso);
  const wbKelvin = useCameraStore((s) => s.wbKelvin);
  const cameraZ = useCameraStore((s) => s.cameraZ);
  const focusDistanceM = useCameraStore((s) => s.focusDistanceM);
  const aeLockAssist = useCameraStore((s) => s.aeLockAssist);

  const sensor = getActiveSensorSpec({ sensorFormat });
  const opt = computeOpticalMetrics({
    focalLengthMm,
    aperture,
    focusDistanceM,
    sensor,
  });
  const exp = computeExposureMetrics({
    aperture,
    shutterSpeedSec,
    iso,
    aeLockAssist,
  });
  const wbGain = computeWhiteBalanceGain(wbKelvin);

  const f = opt.focalLengthMm;
  const N = opt.aperture;
  const cStr = opt.cocMm.toFixed(4);
  const sMm = Math.round(opt.focusDistanceMm);
  const hMm = Math.round(opt.hyperfocalMm);
  const hMinusFMm = Math.round(opt.hyperfocalMm - f);

  return (
    <div className="space-y-4 text-xs text-slate-200">
      {/* Top Visual DoF Summary Cards & Front/Rear Asymmetry Bar */}
      <div className="p-3.5 rounded-xl bg-gradient-to-br from-slate-900/90 to-slate-800/60 border border-white/12 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-100">
            实时物理景深计算总览
          </span>
          <span className="text-[11px] font-mono text-emerald-300">
            对焦平面 s = {formatDistance(opt.focusDistanceM)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-lg bg-sky-950/45 border border-sky-400/30">
            <div className="text-[11px] text-sky-300">前景深 (ΔL₁)</div>
            <div className="text-sm font-mono font-bold text-sky-200 mt-0.5 tabular-nums">
              {formatDistance(opt.frontDofM)}
            </div>
            <div className="text-[10px] font-mono text-sky-300/80 mt-0.5">
              近界 Dn = {formatDistance(opt.nearLimitM)}
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-amber-950/45 border border-amber-400/30">
            <div className="text-[11px] text-amber-300">后景深 (ΔL₂)</div>
            <div className="text-sm font-mono font-bold text-amber-200 mt-0.5 tabular-nums">
              {formatDistance(opt.rearDofM)}
            </div>
            <div className="text-[10px] font-mono text-amber-300/80 mt-0.5">
              远界 Df = {formatDistance(opt.farLimitM)}
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-emerald-950/45 border border-emerald-400/30">
            <div className="text-[11px] text-emerald-300">总景深 (ΔL)</div>
            <div className="text-sm font-mono font-bold text-emerald-200 mt-0.5 tabular-nums">
              {formatDistance(opt.totalDofM)}
            </div>
            <div className="text-[10px] font-mono text-purple-300 mt-0.5">
              超焦距 H = {formatDistance(opt.hyperfocalM)}
            </div>
          </div>
        </div>

        {/* Visual Front vs Rear DoF Proportion Bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-mono">
            <span className="text-sky-300">
              前景深占比: {opt.isHyperfocal ? '有限段' : `${opt.frontSharePercent.toFixed(1)}%`}
            </span>
            <span className="text-slate-300">
              后/前景深比:{' '}
              <strong className="text-amber-300">
                {opt.isHyperfocal ? '∞ (超焦距)' : `${opt.rearToFrontRatio.toFixed(2)} : 1`}
              </strong>
            </span>
            <span className="text-amber-300">
              后景深占比: {opt.isHyperfocal ? '→ ∞ (100%)' : `${opt.rearSharePercent.toFixed(1)}%`}
            </span>
          </div>
          <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-950 border border-white/10">
            <div
              style={{
                width: opt.isHyperfocal
                  ? '14%'
                  : `${Math.max(4, opt.frontSharePercent)}%`,
              }}
              className="bg-sky-400/75 border-r-2 border-emerald-400 transition-all duration-150"
              title="前景深 ΔL₁"
            />
            <div
              className="flex-1 bg-amber-400/75 transition-all duration-150"
              title="后景深 ΔL₂"
            />
          </div>
        </div>
      </div>

      {/* Formula 1: Sensor Format & Permissible Circle of Confusion c */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="font-semibold text-amber-300">
          1. 画幅对角线与容许弥散圆直径 (Zeiss 准则)
        </div>
        <p className="text-[11px] text-slate-400">
          人眼观看整幅照片的分辨极限约为画幅对角线长度 <KatexMath math="d" /> 的{' '}
          <KatexMath math="1/1500" />：
        </p>
        <div className="bg-black/35 rounded-lg px-3 py-2 border border-white/6">
          <KatexMath
            block
            math={`d = \\sqrt{w^2 + h^2}, \\qquad c = \\frac{d}{1500}, \\qquad K = \\frac{d_{\\text{FF}}}{d}`}
          />
          <KatexMath
            block
            math={`d = \\sqrt{${sensor.widthMm}^2 + ${sensor.heightMm}^2} = ${sensor.diagonalMm.toFixed(2)}\\text{ mm} \\implies c = \\frac{${sensor.diagonalMm.toFixed(2)}}{1500} = \\mathbf{${cStr}\\text{ mm}}`}
          />
        </div>
      </div>

      {/* Formula 2: Exact Hyperfocal Distance H */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="font-semibold text-purple-300">
          2. 超焦距精确公式 (Hyperfocal Distance H)
        </div>
        <p className="text-[11px] text-slate-400">
          当对焦距离 <KatexMath math="s \ge H" /> 时，后景深远界直接延伸至无穷远{' '}
          <KatexMath math="\infty" />：
        </p>
        <div className="bg-black/35 rounded-lg px-3 py-2 border border-white/6">
          <KatexMath block math={`H = \\frac{f^2}{N \\cdot c} + f`} />
          <KatexMath
            block
            math={`H = \\frac{${f}^2}{${N.toFixed(1)} \\times ${cStr}} + ${f} = ${hMm}\\text{ mm} = \\mathbf{${opt.hyperfocalM.toFixed(2)}\\text{ m}}`}
          />
        </div>
      </div>

      {/* Formula 3: Near Limit Dn & Front DoF ΔL1 */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="font-semibold text-sky-300">
          3. 景深近界 (<KatexMath math="D_n" />) 与前景深 (<KatexMath math="\Delta L_1" />)
        </div>
        <div className="bg-black/35 rounded-lg px-3 py-2 border border-white/6">
          <KatexMath
            block
            math={`D_n = \\frac{s \\cdot (H - f)}{H + s - 2f}, \\qquad \\Delta L_1 = s - D_n`}
          />
          <KatexMath
            block
            math={`D_n = \\frac{${sMm} \\times ${hMinusFMm}}{${hMm} + ${sMm} - ${2 * f}} = ${Math.round(opt.nearLimitMm)}\\text{ mm} = \\mathbf{${formatDistance(opt.nearLimitM)}}`}
          />
          <KatexMath
            block
            math={`\\Delta L_1 = ${opt.focusDistanceM.toFixed(2)}\\text{ m} - ${opt.nearLimitM.toFixed(3)}\\text{ m} = \\mathbf{${formatDistance(opt.frontDofM)}}`}
          />
        </div>
      </div>

      {/* Formula 4: Far Limit Df, Rear DoF ΔL2 & Asymmetry Ratio */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="font-semibold text-amber-300">
          4. 景深远界 (<KatexMath math="D_f" />)、后景深 (<KatexMath math="\Delta L_2" />) 与不对称比
        </div>
        <div className="bg-black/35 rounded-lg px-3 py-2 border border-white/6">
          <KatexMath
            block
            math={`D_f = \\begin{cases} \\dfrac{s \\cdot (H - f)}{H - s}, & s < H \\\\[8pt] \\infty, & s \\ge H \\end{cases}, \\qquad \\frac{\\Delta L_2}{\\Delta L_1} = \\frac{H + s - 2f}{H - s}`}
          />
          {opt.isHyperfocal ? (
            <KatexMath
              block
              math={`\\because s = ${sMm}\\text{ mm} \\ge H = ${hMm}\\text{ mm} \\implies D_f = \\mathbf{\\infty}, \\quad \\Delta L_2 = \\mathbf{\\infty}`}
            />
          ) : (
            <>
              <KatexMath
                block
                math={`D_f = \\frac{${sMm} \\times ${hMinusFMm}}{${hMm} - ${sMm}} = ${Math.round(opt.farLimitMm)}\\text{ mm} = \\mathbf{${formatDistance(opt.farLimitM)}}`}
              />
              <KatexMath
                block
                math={`\\Delta L_2 = ${opt.farLimitM.toFixed(3)}\\text{ m} - ${opt.focusDistanceM.toFixed(2)}\\text{ m} = \\mathbf{${formatDistance(opt.rearDofM)}}, \\quad \\frac{\\Delta L_2}{\\Delta L_1} = \\mathbf{${opt.rearToFrontRatio.toFixed(2)}}`}
              />
            </>
          )}
        </div>
      </div>

      {/* Formula 5: Exact Physical Blur Circle Diameter b(x) & 5-Object Table */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">
        <div className="font-semibold text-emerald-300">
          5. 任意物距物理弥散圆直径 <KatexMath math="b(x)" />（直接驱动实拍散景 Shader）
        </div>
        <div className="bg-black/35 rounded-lg px-3 py-2 border border-white/6">
          <KatexMath
            block
            math={`b(x) = \\frac{f^2}{N \\cdot (s - f)} \\cdot \\frac{|x - s|}{x} \\quad (b(x) \\le c \\iff \\text{景深内清晰})`}
          />
        </div>

        {/* Live 5-Object Verification Table */}
        <div className="overflow-x-auto rounded-lg border border-white/10">
          <table className="w-full text-left text-[11px] font-mono">
            <thead className="bg-white/6 text-slate-300">
              <tr>
                <th className="px-2.5 py-1.5">场景物体</th>
                <th className="px-2 py-1.5">物距 x</th>
                <th className="px-2 py-1.5">弥散圆 b(x)</th>
                <th className="px-2.5 py-1.5">成像判定 (阈值 {opt.cocMm.toFixed(3)}mm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {SCENE_LANDMARKS.map((obj) => {
                const xM = obj.worldZ - cameraZ;
                const behind = xM <= 0.15;
                const bMm = behind
                  ? 0
                  : computeBlurCircleMm(xM, f, N, opt.focusDistanceM);
                const sharp = !behind && bMm <= opt.cocMm * 1.02;
                return (
                  <tr key={obj.id} className="bg-black/20">
                    <td className="px-2.5 py-1.5 font-sans text-slate-200">
                      {obj.shortName}
                    </td>
                    <td className="px-2 py-1.5 text-slate-300">
                      {behind ? '< 0m' : `${xM.toFixed(2)}m`}
                    </td>
                    <td className="px-2 py-1.5 text-sky-300">
                      {behind ? '—' : `${bMm.toFixed(4)} mm`}
                    </td>
                    <td className="px-2.5 py-1.5">
                      {behind ? (
                        <span className="text-slate-500">镜头后方</span>
                      ) : sharp ? (
                        <span className="text-emerald-400 font-semibold">
                          ✓ 清晰 ({(bMm / opt.cocMm).toFixed(2)}×c)
                        </span>
                      ) : (
                        <span className="text-amber-300">
                          × 虚化 ({(bMm / opt.cocMm).toFixed(1)}×c)
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Formula 6: FOV, Exposure Triangle EV & White Balance Matrix */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="font-semibold text-slate-200">
          6. 视场角 (FOV)、曝光偏差 (<KatexMath math="\Delta\text{EV}" />) 与白平衡增益
        </div>
        <div className="bg-black/35 rounded-lg px-3 py-2 border border-white/6 space-y-1">
          <KatexMath
            block
            math={`\\text{FOV}_H = 2\\arctan\\!\\left(\\frac{w}{2f}\\right) = 2\\arctan\\!\\left(\\frac{${sensor.widthMm}}{${2 * f}}\\right) = \\mathbf{${opt.fovHorizontalDeg.toFixed(1)}^\\circ}`}
          />
          <KatexMath
            block
            math={`\\text{EV}_{\\text{cam}} = \\log_2\\!\\left(\\frac{N^2}{t}\\right) - \\log_2\\!\\left(\\frac{\\text{ISO}}{100}\\right) = \\log_2\\!\\left(\\frac{${N.toFixed(1)}^2}{\\text{${formatShutterSpeed(shutterSpeedSec).replace('s', '')}}}\\right) - \\log_2\\!\\left(\\frac{${iso}}{100}\\right) = ${exp.evCamera.toFixed(2)}`}
          />
          <KatexMath
            block
            math={`\\Delta\\text{EV} = \\text{EV}_{\\text{scene}}(${SCENE_BASE_EV.toFixed(1)}) - \\text{EV}_{\\text{cam}}(${exp.evCamera.toFixed(2)}) = \\mathbf{${exp.deltaEv >= 0 ? '+' : ''}${exp.deltaEv.toFixed(2)}\\text{ EV}} \\implies \\text{Gain} = 2^{\\Delta\\text{EV}} = ${exp.physicalGain.toFixed(2)}\\times`}
          />
          <KatexMath
            block
            math={`\\mathbf{G}_{\\text{WB}} = \\text{norm}\\!\\left(\\frac{\\mathbf{C}(${SCENE_LIGHT_KELVIN}\\text{K})}{\\mathbf{C}(${wbKelvin}\\text{K})}\\right) = \\left(${wbGain[0].toFixed(2)}R,\\ ${wbGain[1].toFixed(2)}G,\\ ${wbGain[2].toFixed(2)}B\\right)`}
          />
        </div>
      </div>
    </div>
  );
};
