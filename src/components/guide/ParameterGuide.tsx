import React from 'react';
import { FlaskConical, HelpCircle, Lightbulb } from 'lucide-react';
import {
  PARAMETER_TUTORIALS,
  ParameterTopicId,
} from '../../data/tutorials';
import { useCameraStore } from '../../store/useCameraStore';

const TOPIC_BUTTONS: Array<{ id: ParameterTopicId; label: string }> = [
  { id: 'aperture', label: '光圈 F值' },
  { id: 'focalLength', label: '物理焦距' },
  { id: 'sensorFormat', label: '画幅底片' },
  { id: 'focusDistance', label: '前后景深' },
  { id: 'shutterSpeed', label: '快门速度' },
  { id: 'iso', label: 'ISO 感光度' },
  { id: 'whiteBalance', label: '白平衡 K值' },
  { id: 'cameraPosition', label: '机位移动' },
];

export const ParameterGuide: React.FC = () => {
  const activeTopic = useCameraStore((s) => s.activeTopic);
  const setActiveTopic = useCameraStore((s) => s.setActiveTopic);
  const setSceneViewMode = useCameraStore((s) => s.setSceneViewMode);

  const tutorial = PARAMETER_TUTORIALS[activeTopic];

  return (
    <div className="space-y-3.5 text-xs text-slate-200">
      {/* Topic Selector Pills */}
      <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
        {TOPIC_BUTTONS.map((btn) => {
          const active = btn.id === activeTopic;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => setActiveTopic(btn.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                active
                  ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                  : 'bg-white/5 text-slate-300 hover:bg-white/12 hover:text-white'
              }`}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* Main Tutorial Card */}
      <div className="p-4 rounded-xl bg-gradient-to-b from-white/[0.05] to-white/[0.02] border border-white/12 space-y-3.5">
        <div>
          <h3 className="text-sm font-bold text-sky-300">{tutorial.title}</h3>
          <p className="text-xs text-slate-400 mt-0.5">{tutorial.subtitle}</p>
        </div>

        {/* Intuitive Analogy */}
        <div className="p-3 rounded-lg bg-sky-950/35 border border-sky-400/25 space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-sky-300">
            <Lightbulb className="w-3.5 h-3.5 shrink-0" />
            <span>一句话直觉理解</span>
          </div>
          <p className="text-slate-200 leading-relaxed">{tutorial.analogy}</p>
        </div>

        {/* Concrete Visual Effects */}
        <div className="space-y-1.5">
          <div className="font-semibold text-slate-200">调节参数对画面的影响：</div>
          <ul className="space-y-1.5 pl-1">
            {tutorial.effects.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-slate-300 leading-relaxed"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 mt-1.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Hands-on Interactive Experiment */}
        <div className="p-3 rounded-lg bg-emerald-950/35 border border-emerald-400/30 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
              <FlaskConical className="w-3.5 h-3.5 shrink-0" />
              <span>互动小实验（动手试一试）</span>
            </div>
            {(activeTopic === 'aperture' ||
              activeTopic === 'focusDistance' ||
              activeTopic === 'sensorFormat') && (
              <button
                type="button"
                onClick={() => setSceneViewMode('lateral')}
                className="px-2 py-0.5 rounded bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/40 text-[11px] text-emerald-200 cursor-pointer"
              >
                切至横向景深剖面 →
              </button>
            )}
          </div>
          <p className="text-slate-200 leading-relaxed">{tutorial.experiment}</p>
        </div>

        {/* Beginner Myth-Buster */}
        <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-400/25 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-amber-300">
            <HelpCircle className="w-3.5 h-3.5 shrink-0" />
            <span>新手常见误区解惑：{tutorial.mythBuster.question}</span>
          </div>
          <p className="text-slate-300 leading-relaxed">
            {tutorial.mythBuster.answer}
          </p>
        </div>
      </div>
    </div>
  );
};
