import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Columns2,
  GripHorizontal,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { PanelTabId, useCameraStore } from '../../store/useCameraStore';
import { ParameterSliders } from '../controls/ParameterSliders';
import { FormulaExplorer } from '../formulas/FormulaExplorer';
import { ParameterGuide } from '../guide/ParameterGuide';

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const MIN_PANEL_W = 390;
const MIN_PANEL_H = 380;
const TWO_COL_BREAKPOINT = 780;

export const FloatingPanel: React.FC = () => {
  const isPanelOpen = useCameraStore((s) => s.isPanelOpen);
  const setPanelOpen = useCameraStore((s) => s.setPanelOpen);
  const activeTab = useCameraStore((s) => s.activeTab);
  const setActiveTab = useCameraStore((s) => s.setActiveTab);

  const [rect, setRect] = useState(() => {
    const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const winH = typeof window !== 'undefined' ? window.innerHeight : 800;
    const w = winW >= 1120 ? 840 : Math.min(480, winW - 32);
    const h = Math.min(620, winH - 96);
    return {
      x: 20,
      y: Math.max(62, winH - h - 22),
      w,
      h,
    };
  });

  const rectRef = useRef(rect);
  rectRef.current = rect;

  // Keep panel clamped on browser resize
  useEffect(() => {
    const onResize = () => {
      setRect((prev) => {
        const maxW = Math.max(MIN_PANEL_W, window.innerWidth - 20);
        const maxH = Math.max(MIN_PANEL_H, window.innerHeight - 68);
        const w = Math.min(prev.w, maxW);
        const h = Math.min(prev.h, maxH);
        const x = Math.max(8, Math.min(window.innerWidth - w - 8, prev.x));
        const y = Math.max(52, Math.min(window.innerHeight - h - 8, prev.y));
        return { x, y, w, h };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const startDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { ...rectRef.current };

    const onMove = (ev: PointerEvent) => {
      const nx = Math.max(
        6,
        Math.min(window.innerWidth - 120, orig.x + (ev.clientX - startX))
      );
      const ny = Math.max(
        48,
        Math.min(window.innerHeight - 56, orig.y + (ev.clientY - startY))
      );
      setRect((r) => ({ ...r, x: nx, y: ny }));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = useCallback((dir: ResizeDir, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { ...rectRef.current };

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      let { x, y, w, h } = orig;
      const maxW = window.innerWidth - 16;
      const maxH = window.innerHeight - 60;

      if (dir.includes('e')) {
        w = Math.max(MIN_PANEL_W, Math.min(maxW, orig.w + dx));
      }
      if (dir.includes('s')) {
        h = Math.max(MIN_PANEL_H, Math.min(maxH, orig.h + dy));
      }
      if (dir.includes('w')) {
        const nextW = Math.max(MIN_PANEL_W, Math.min(maxW, orig.w - dx));
        x = Math.max(6, orig.x + (orig.w - nextW));
        w = nextW;
      }
      if (dir.includes('n')) {
        const nextH = Math.max(MIN_PANEL_H, Math.min(maxH, orig.h - dy));
        y = Math.max(48, orig.y + (orig.h - nextH));
        h = nextH;
      }

      setRect({ x, y, w, h });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, []);

  const toggleWideTwoCol = () => {
    setRect((prev) => {
      const isWide = prev.w >= TWO_COL_BREAKPOINT;
      const nextW = isWide
        ? 450
        : Math.min(880, window.innerWidth - 24);
      const nextX = Math.max(8, Math.min(window.innerWidth - nextW - 8, prev.x));
      return { ...prev, w: nextW, x: nextX };
    });
  };

  if (!isPanelOpen) return null;

  const isTwoColumn = rect.w >= TWO_COL_BREAKPOINT;
  // In 2-column mode, Left column always shows Sliders, Right column switches between Formulas & Guide
  const rightPaneTab: 'formulas' | 'guide' =
    activeTab === 'guide' ? 'guide' : 'formulas';

  const singleTabs: Array<{ id: PanelTabId; label: string; icon: React.ReactNode }> = [
    {
      id: 'controls',
      label: '参数与机位',
      icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
    },
    {
      id: 'formulas',
      label: '光学公式计算 (KaTeX)',
      icon: <Calculator className="w-3.5 h-3.5" />,
    },
    {
      id: 'guide',
      label: '初学者科普',
      icon: <BookOpen className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <section
      data-hud-interactive="true"
      aria-label="相机参数、光学公式与科普控制面板"
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
      }}
      className="fixed z-40 flex flex-col rounded-2xl bg-[#11141c]/90 backdrop-blur-xl border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.75)] overflow-hidden"
    >
      {/* Draggable Window Title Bar */}
      <div
        onPointerDown={startDrag}
        className="h-11 px-3.5 flex items-center justify-between bg-[#171c27]/95 border-b border-white/10 cursor-move shrink-0 select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="text-xs font-bold tracking-wide text-slate-100 truncate">
            相机光学实验室 · 参数控制台与公式推演
          </span>
          <span className="hidden lg:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/8 text-slate-400 whitespace-nowrap shrink-0">
            拖拽标题移动 · 拖拽边缘缩放 · Esc 隐藏
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleWideTwoCol}
            className={`hidden md:flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] whitespace-nowrap cursor-pointer transition-colors ${
              isTwoColumn
                ? 'bg-sky-500/20 border border-sky-400/35 text-sky-300'
                : 'bg-white/6 hover:bg-white/12 text-slate-300'
            }`}
            title={isTwoColumn ? '当前为双栏对照布局，点击切换为单栏紧凑窗口' : '当前为单栏紧凑布局，点击展开为左右双栏同屏对照窗口'}
          >
            <Columns2 className="w-3.5 h-3.5 text-sky-400" />
            <span>{isTwoColumn ? '切换单栏' : '展开双栏'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-rose-500/25 cursor-pointer transition-colors"
            title="关闭控制面板 (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Responsive Body: Wide 2-Column Split vs Compact Single-Column Tabs */}
      {isTwoColumn ? (
        <div className="flex-1 grid grid-cols-12 min-h-0 divide-x divide-white/10">
          {/* Left Column (5/12): Parameter Sliders & Presets */}
          <div className="col-span-5 flex flex-col min-h-0">
            <div className="px-3.5 py-2 bg-white/[0.02] border-b border-white/8 flex items-center gap-1.5 text-xs font-semibold text-sky-300 shrink-0">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>参数调节与单轴机位</span>
            </div>
            <div className="flex-1 overflow-y-auto p-3.5">
              <ParameterSliders isTwoColumn={true} />
            </div>
          </div>

          {/* Right Column (7/12): Live KaTeX Formulas & Beginner Guide */}
          <div className="col-span-7 flex flex-col min-h-0">
            <div className="px-3 py-1.5 bg-white/[0.02] border-b border-white/8 flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('formulas')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  rightPaneTab === 'formulas'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>物理公式与实时计算 (KaTeX)</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('guide')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  rightPaneTab === 'guide'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>初学者参数科普百科</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 select-text">
              {rightPaneTab === 'formulas' ? (
                <FormulaExplorer />
              ) : (
                <ParameterGuide />
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Compact 3-Tab Switcher */}
          <div className="px-3 py-1.5 bg-white/[0.02] border-b border-white/10 flex items-center gap-1 shrink-0">
            {singleTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.icon}
                <span className="truncate">{t.label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 select-text">
            {activeTab === 'controls' && <ParameterSliders isTwoColumn={false} />}
            {activeTab === 'formulas' && <FormulaExplorer />}
            {activeTab === 'guide' && <ParameterGuide />}
          </div>
        </div>
      )}

      {/* Visual Bottom-Right Resize Grip */}
      <div className="pointer-events-none absolute right-1.5 bottom-1.5 w-3.5 h-3.5 opacity-65">
        <svg viewBox="0 0 12 12" className="w-full h-full text-sky-300">
          <path
            d="M11 3L3 11M11 7L7 11"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* 8-Way Edge & Corner Resize Handles */}
      <div
        onPointerDown={(e) => startResize('n', e)}
        className="absolute top-0 left-3.5 right-3.5 h-1.5 cursor-ns-resize z-20"
      />
      <div
        onPointerDown={(e) => startResize('s', e)}
        className="absolute bottom-0 left-3.5 right-3.5 h-2 cursor-ns-resize z-20"
      />
      <div
        onPointerDown={(e) => startResize('w', e)}
        className="absolute left-0 top-3.5 bottom-3.5 w-2 cursor-ew-resize z-20"
      />
      <div
        onPointerDown={(e) => startResize('e', e)}
        className="absolute right-0 top-3.5 bottom-3.5 w-2 cursor-ew-resize z-20"
      />
      <div
        onPointerDown={(e) => startResize('nw', e)}
        className="absolute top-0 left-0 w-3.5 h-3.5 cursor-nwse-resize z-30"
      />
      <div
        onPointerDown={(e) => startResize('ne', e)}
        className="absolute top-0 right-0 w-3.5 h-3.5 cursor-nesw-resize z-30"
      />
      <div
        onPointerDown={(e) => startResize('sw', e)}
        className="absolute bottom-0 left-0 w-3.5 h-3.5 cursor-nesw-resize z-30"
      />
      <div
        onPointerDown={(e) => startResize('se', e)}
        className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize z-30"
      />
    </section>
  );
};
