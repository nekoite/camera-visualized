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

/**
 * Unified semantic color palette linking optical symbols, substituted numerical values,
 * and 3D / Lateral DoF visual indicators.
 */
const COL = {
  focal: '#60a5fa',      // f: 物理焦距 (Royal Blue)
  aperture: '#22d3ee',   // N: 光圈 F值 (Cyan-Teal)
  sensor: '#fde047',     // w, h, d, K: 画幅尺寸 (Soft Yellow)
  coc: '#f472b6',        // c: 容许弥散圆 (Rose Pink)
  focus: '#34d399',      // s: 对焦距离 (Emerald — matches Focus Plane line)
  hyper: '#c084fc',      // H: 超焦距 (Purple — matches Hyperfocal diamond)
  frontDof: '#38bdf8',   // Dn, ΔL1: 近界与前景深 (Sky Blue — matches Front DoF band)
  rearDof: '#fbbf24',    // Df, ΔL2: 远界与后景深 (Amber — matches Rear DoF band)
  blur: '#fb923c',       // b(x): 实际弥散圆直径 (Vibrant Orange)
  dist: '#cbd5e1',       // x: 物体实时物距 (Silver Slate)
  shutter: '#fb7185',    // t: 快门时间 (Coral Rose)
  iso: '#facc15',        // ISO: 感光度 (Warm Gold)
  wb: '#fdba74',         // T_WB: 设定白平衡色温 (Warm Peach)
} as const;

/** Wraps a LaTeX expression in KaTeX \textcolor{#hex}{...} */
const tc = (hex: string, expr: string | number): string =>
  `\\textcolor{${hex}}{${expr}}`;

/** Formats distance with upright LaTeX unit spacing (e.g. \mathbf{26.1}\text{ cm}) */
function formatMathDistance(meters: number): string {
  const raw = formatDistance(meters);
  if (raw === '∞') return '\\mathbf{\\infty}';
  const [num, unit] = raw.split(' ');
  return unit ? `\\mathbf{${num}}\\text{ ${unit}}` : `\\mathbf{${raw}}`;
}

const LEGEND_ITEMS: Array<{ symbol: string; label: string; color: string }> = [
  { symbol: 'f', label: '焦距', color: COL.focal },
  { symbol: 'N', label: '光圈值', color: COL.aperture },
  { symbol: 'w,h,d', label: '画幅尺寸', color: COL.sensor },
  { symbol: 'c', label: '容许弥散圆', color: COL.coc },
  { symbol: 's', label: '对焦距离', color: COL.focus },
  { symbol: 'H', label: '超焦距', color: COL.hyper },
  { symbol: 'D_n,\\Delta L_1', label: '前景深', color: COL.frontDof },
  { symbol: 'D_f,\\Delta L_2', label: '后景深', color: COL.rearDof },
  { symbol: 'b(x)', label: '实际弥散圆', color: COL.blur },
  { symbol: 't', label: '快门', color: COL.shutter },
  { symbol: 'ISO', label: '感光度', color: COL.iso },
];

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
  const nStr = N.toFixed(1);
  const cStr = opt.cocMm.toFixed(4);
  const sMm = Math.round(opt.focusDistanceMm);
  const hMm = Math.round(opt.hyperfocalMm);

  // Sample far bokeh lights (index 4) for live b(x) numeric substitution demonstration
  const sampleObj = SCENE_LANDMARKS[4];
  const sampleXM = Math.max(0.2, sampleObj.worldZ - cameraZ);
  const sampleXMm = Math.round(sampleXM * 1000);
  const sampleBlurMm = computeBlurCircleMm(sampleXM, f, N, opt.focusDistanceM);

  const shutterDisplay = formatShutterSpeed(shutterSpeedSec).replace('s', '');

  return (
    <div className="space-y-4 text-xs text-slate-200">
      {/* Semantic Variable Color Legend */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-300">
            公式概念颜色图例（符号与下方代入数值颜色一一对应）
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {LEGEND_ITEMS.map((item) => (
            <span
              key={item.symbol}
              style={{
                borderColor: `${item.color}55`,
                backgroundColor: `${item.color}14`,
              }}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px]"
            >
              <span
                style={{ backgroundColor: item.color }}
                className="w-2 h-2 rounded-full shrink-0"
              />
              <span style={{ color: item.color }} className="font-mono font-bold">
                {item.symbol
                  .replace('\\Delta ', 'Δ')
                  .replace('_n', 'n')
                  .replace('_f', 'f')
                  .replace('_1', '₁')
                  .replace('_2', '₂')}
              </span>
              <span className="text-slate-300">{item.label}</span>
            </span>
          ))}
        </div>
      </div>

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
          人眼观看整幅照片的分辨极限约为画幅对角线长度{' '}
          <KatexMath math={tc(COL.sensor, 'd')} /> 的 <KatexMath math="1/1500" />：
        </p>
        <div className="bg-black/35 rounded-lg px-3 py-2 border border-white/6">
          <KatexMath
            block
            math={`${tc(COL.sensor, 'd')} = \\sqrt{${tc(COL.sensor, 'w')}^2 + ${tc(COL.sensor, 'h')}^2}, \\qquad ${tc(COL.coc, 'c')} = \\frac{${tc(COL.sensor, 'd')}}{1500}, \\qquad ${tc(COL.sensor, 'K')} = \\frac{d_{\\text{FF}}}{${tc(COL.sensor, 'd')}}`}
          />
          <KatexMath
            block
            math={`${tc(COL.sensor, 'd')} = \\sqrt{${tc(COL.sensor, sensor.widthMm)}^2 + ${tc(COL.sensor, sensor.heightMm)}^2} = ${tc(COL.sensor, `${sensor.diagonalMm.toFixed(2)}\\text{ mm}`)} \\implies ${tc(COL.coc, 'c')} = \\frac{${tc(COL.sensor, sensor.diagonalMm.toFixed(2))}}{1500} = ${tc(COL.coc, `\\mathbf{${cStr}}\\text{ mm}`)}`}
          />
        </div>
      </div>

      {/* Formula 2: Exact Hyperfocal Distance H */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="font-semibold text-purple-300">
          2. 超焦距精确公式 (<KatexMath math={tc(COL.hyper, 'H')} />)
        </div>
        <p className="text-[11px] text-slate-400">
          当对焦距离 <KatexMath math={`${tc(COL.focus, 's')} \\ge ${tc(COL.hyper, 'H')}`} /> 时，后景深远界直接延伸至无穷远{' '}
          <KatexMath math="\infty" />：
        </p>
        <div className="bg-black/35 rounded-lg px-3 py-2 border border-white/6">
          <KatexMath
            block
            math={`${tc(COL.hyper, 'H')} = \\frac{${tc(COL.focal, 'f')}^2}{${tc(COL.aperture, 'N')} \\cdot ${tc(COL.coc, 'c')}} + ${tc(COL.focal, 'f')}`}
          />
          <KatexMath
            block
            math={`${tc(COL.hyper, 'H')} = \\frac{${tc(COL.focal, f)}^2}{${tc(COL.aperture, nStr)} \\times ${tc(COL.coc, cStr)}} + ${tc(COL.focal, f)} = ${tc(COL.hyper, `${hMm}\\text{ mm}`)} = ${tc(COL.hyper, `\\mathbf{${opt.hyperfocalM.toFixed(2)}}\\text{ m}`)}`}
          />
        </div>
      </div>

      {/* Formula 3: Near Limit Dn & Front DoF ΔL1 */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="font-semibold text-sky-300">
          3. 景深近界 (<KatexMath math={tc(COL.frontDof, 'D_n')} />) 与前景深 (
          <KatexMath math={tc(COL.frontDof, '\\Delta L_1')} />)
        </div>
        <div className="bg-black/35 rounded-lg px-3 py-2 border border-white/6">
          <KatexMath
            block
            math={`${tc(COL.frontDof, 'D_n')} = \\frac{${tc(COL.focus, 's')} \\cdot (${tc(COL.hyper, 'H')} - ${tc(COL.focal, 'f')})}{${tc(COL.hyper, 'H')} + ${tc(COL.focus, 's')} - 2${tc(COL.focal, 'f')}}, \\qquad ${tc(COL.frontDof, '\\Delta L_1')} = ${tc(COL.focus, 's')} - ${tc(COL.frontDof, 'D_n')}`}
          />
          <KatexMath
            block
            math={`${tc(COL.frontDof, 'D_n')} = \\frac{${tc(COL.focus, sMm)} \\times (${tc(COL.hyper, hMm)} - ${tc(COL.focal, f)})}{${tc(COL.hyper, hMm)} + ${tc(COL.focus, sMm)} - 2 \\times ${tc(COL.focal, f)}} = ${tc(COL.frontDof, `${Math.round(opt.nearLimitMm)}\\text{ mm}`)} = ${tc(COL.frontDof, formatMathDistance(opt.nearLimitM))}`}
          />
          <KatexMath
            block
            math={`${tc(COL.frontDof, '\\Delta L_1')} = ${tc(COL.focus, `${opt.focusDistanceM.toFixed(2)}\\text{ m}`)} - ${tc(COL.frontDof, `${opt.nearLimitM.toFixed(3)}\\text{ m}`)} = ${tc(COL.frontDof, formatMathDistance(opt.frontDofM))}`}
          />
        </div>
      </div>

      {/* Formula 4: Far Limit Df, Rear DoF ΔL2 & Asymmetry Ratio */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <div className="font-semibold text-amber-300">
          4. 景深远界 (<KatexMath math={tc(COL.rearDof, 'D_f')} />)、后景深 (
          <KatexMath math={tc(COL.rearDof, '\\Delta L_2')} />) 与前后不对称比
        </div>
        <div className="bg-black/35 rounded-lg px-3 py-2 border border-white/6">
          <KatexMath
            block
            math={`${tc(COL.rearDof, 'D_f')} = \\begin{cases} \\dfrac{${tc(COL.focus, 's')} \\cdot (${tc(COL.hyper, 'H')} - ${tc(COL.focal, 'f')})}{${tc(COL.hyper, 'H')} - ${tc(COL.focus, 's')}}, & ${tc(COL.focus, 's')} < ${tc(COL.hyper, 'H')} \\\\[8pt] \\infty, & ${tc(COL.focus, 's')} \\ge ${tc(COL.hyper, 'H')} \\end{cases}, \\qquad \\frac{${tc(COL.rearDof, '\\Delta L_2')}}{${tc(COL.frontDof, '\\Delta L_1')}} = \\frac{${tc(COL.hyper, 'H')} + ${tc(COL.focus, 's')} - 2${tc(COL.focal, 'f')}}{${tc(COL.hyper, 'H')} - ${tc(COL.focus, 's')}}`}
          />
          {opt.isHyperfocal ? (
            <KatexMath
              block
              math={`\\because ${tc(COL.focus, `s = ${sMm}\\text{ mm}`)} \\ge ${tc(COL.hyper, `H = ${hMm}\\text{ mm}`)} \\implies ${tc(COL.rearDof, 'D_f = \\mathbf{\\infty}')}, \\quad ${tc(COL.rearDof, '\\Delta L_2 = \\mathbf{\\infty}')}`}
            />
          ) : (
            <>
              <KatexMath
                block
                math={`${tc(COL.rearDof, 'D_f')} = \\frac{${tc(COL.focus, sMm)} \\times (${tc(COL.hyper, hMm)} - ${tc(COL.focal, f)})}{${tc(COL.hyper, hMm)} - ${tc(COL.focus, sMm)}} = ${tc(COL.rearDof, `${Math.round(opt.farLimitMm)}\\text{ mm}`)} = ${tc(COL.rearDof, formatMathDistance(opt.farLimitM))}`}
              />
              <KatexMath
                block
                math={`${tc(COL.rearDof, '\\Delta L_2')} = ${tc(COL.rearDof, `${opt.farLimitM.toFixed(3)}\\text{ m}`)} - ${tc(COL.focus, `${opt.focusDistanceM.toFixed(2)}\\text{ m}`)} = ${tc(COL.rearDof, formatMathDistance(opt.rearDofM))}, \\quad \\frac{${tc(COL.rearDof, '\\Delta L_2')}}{${tc(COL.frontDof, '\\Delta L_1')}} = ${tc(COL.rearDof, `\\mathbf{${opt.rearToFrontRatio.toFixed(2)}}`)}`}
              />
            </>
          )}
        </div>
      </div>

      {/* Formula 5: Exact Physical Blur Circle Diameter b(x) & 5-Object Table */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">
        <div className="font-semibold text-orange-300">
          5. 任意物距物理弥散圆直径 <KatexMath math={tc(COL.blur, 'b(x)')} />（决定画面焦外虚化程度）
        </div>
        <div className="bg-black/35 rounded-lg px-3 py-2 border border-white/6">
          <KatexMath
            block
            math={`${tc(COL.blur, 'b')} (${tc(COL.dist, 'x')}) = \\frac{${tc(COL.focal, 'f')}^2}{${tc(COL.aperture, 'N')} \\cdot (${tc(COL.focus, 's')} - ${tc(COL.focal, 'f')})} \\cdot \\frac{|${tc(COL.dist, 'x')} - ${tc(COL.focus, 's')}|}{${tc(COL.dist, 'x')}} \\quad (${tc(COL.blur, 'b(x)')} \\le ${tc(COL.coc, 'c')} \\iff \\text{景深内清晰})`}
          />
          <div className="text-[11px] text-slate-400 pt-1 border-t border-white/6 mt-1">
            以远景散景灯（实时物距{' '}
            <span style={{ color: COL.dist }} className="font-mono">
              x = {sampleXM.toFixed(2)} m = {sampleXMm} mm
            </span>
            ）代入计算：
          </div>
          <KatexMath
            block
            math={`${tc(COL.blur, 'b')} = \\frac{${tc(COL.focal, f)}^2}{${tc(COL.aperture, nStr)} \\times (${tc(COL.focus, sMm)} - ${tc(COL.focal, f)})} \\cdot \\frac{|${tc(COL.dist, sampleXMm)} - ${tc(COL.focus, sMm)}|}{${tc(COL.dist, sampleXMm)}} = ${tc(COL.blur, `\\mathbf{${sampleBlurMm.toFixed(4)}}\\text{ mm}`)}`}
          />
        </div>

        {/* Live 5-Object Verification Table */}
        <div className="overflow-x-auto rounded-lg border border-white/10">
          <table className="w-full text-left text-[11px] font-mono">
            <thead className="bg-white/6 text-slate-300">
              <tr>
                <th className="px-2.5 py-1.5">场景物体</th>
                <th className="px-2 py-1.5" style={{ color: COL.dist }}>
                  物距 x
                </th>
                <th className="px-2 py-1.5" style={{ color: COL.blur }}>
                  弥散圆 b(x)
                </th>
                <th className="px-2.5 py-1.5">
                  成像判定 (阈值{' '}
                  <span style={{ color: COL.coc }}>c={opt.cocMm.toFixed(3)}mm</span>)
                </th>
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
                    <td className="px-2 py-1.5" style={{ color: COL.dist }}>
                      {behind ? '< 0m' : `${xM.toFixed(2)}m`}
                    </td>
                    <td className="px-2 py-1.5" style={{ color: COL.blur }}>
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
            math={`\\text{FOV}_H = 2\\arctan\\!\\left(\\frac{${tc(COL.sensor, 'w')}}{2${tc(COL.focal, 'f')}}\\right) = 2\\arctan\\!\\left(\\frac{${tc(COL.sensor, sensor.widthMm)}}{2 \\times ${tc(COL.focal, f)}}\\right) = ${tc(COL.focal, `\\mathbf{${opt.fovHorizontalDeg.toFixed(1)}^\\circ}`)}`}
          />
          <KatexMath
            block
            math={`\\text{EV}_{\\text{cam}} = \\log_2\\!\\left(\\frac{${tc(COL.aperture, 'N')}^2}{${tc(COL.shutter, 't')}}\\right) - \\log_2\\!\\left(\\frac{${tc(COL.iso, '\\text{ISO}')}}{100}\\right) = \\log_2\\!\\left(\\frac{${tc(COL.aperture, nStr)}^2}{${tc(COL.shutter, `\\text{${shutterDisplay}}`)}}\\right) - \\log_2\\!\\left(\\frac{${tc(COL.iso, iso)}}{100}\\right) = ${exp.evCamera.toFixed(2)}`}
          />
          <KatexMath
            block
            math={`\\Delta\\text{EV} = \\text{EV}_{\\text{scene}}(${SCENE_BASE_EV.toFixed(1)}) - \\text{EV}_{\\text{cam}}(${exp.evCamera.toFixed(2)}) = \\mathbf{${exp.deltaEv >= 0 ? '+' : ''}${exp.deltaEv.toFixed(2)}\\text{ EV}} \\implies \\text{Gain} = 2^{\\Delta\\text{EV}} = ${exp.physicalGain.toFixed(2)}\\times`}
          />
          <KatexMath
            block
            math={`\\mathbf{G}_{\\text{WB}} = \\text{norm}\\!\\left(\\frac{\\mathbf{C}(${SCENE_LIGHT_KELVIN}\\text{K})}{\\mathbf{C}(${tc(COL.wb, `${wbKelvin}\\text{K}`)})}\\right) = \\left(${tc('#f87171', `${wbGain[0].toFixed(2)}R`)},\\ ${tc('#4ade80', `${wbGain[1].toFixed(2)}G`)},\\ ${tc('#60a5fa', `${wbGain[2].toFixed(2)}B`)}\\right)`}
          />
        </div>
      </div>
    </div>
  );
};
