import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, GripHorizontal, Minimize2, Maximize2 } from 'lucide-react';
import { AfIndicatorState } from '../../scene/DualViewportRenderer';
import { useCameraStore } from '../../store/useCameraStore';
import { ViewfinderOsd } from './ViewfinderOsd';

interface PipWindowProps {
  pipCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  pipDomRef: React.MutableRefObject<HTMLDivElement | null>;
  afIndicator: AfIndicatorState | null;
}

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const MIN_W = 240;
const MIN_H = 175;

export const PipWindow: React.FC<PipWindowProps> = ({
  pipCanvasRef,
  pipDomRef,
  afIndicator,
}) => {
  const isViewportSwapped = useCameraStore((s) => s.isViewportSwapped);
  const toggleViewportSwap = useCameraStore((s) => s.toggleViewportSwap);
  const sceneViewMode = useCameraStore((s) => s.sceneViewMode);

  const [collapsed, setCollapsed] = useState(false);
  const [rect, setRect] = useState(() => {
    const w = typeof window !== 'undefined' ? Math.min(430, Math.round(window.innerWidth * 0.31)) : 400;
    const h = Math.round(w / 1.42);
    const x = typeof window !== 'undefined' ? Math.max(16, window.innerWidth - w - 18) : 820;
    return { x, y: 64, w, h };
  });

  const rectRef = useRef(rect);
  rectRef.current = rect;
  const dockedRightRef = useRef(true);

  // Keep PiP clamped & right-docked (until manually dragged away) on browser resize
  useEffect(() => {
    const onWinResize = () => {
      setRect((prev) => {
        const maxW = Math.max(MIN_W, window.innerWidth - 24);
        const maxH = Math.max(MIN_H, window.innerHeight - 80);
        const w = Math.min(prev.w, maxW);
        const h = Math.min(prev.h, maxH);
        const x = dockedRightRef.current
          ? Math.max(8, window.innerWidth - w - 18)
          : Math.max(8, Math.min(window.innerWidth - w - 8, prev.x));
        const y = Math.max(54, Math.min(window.innerHeight - h - 8, prev.y));
        return { x, y, w, h };
      });
    };
    window.addEventListener('resize', onWinResize);
    return () => window.removeEventListener('resize', onWinResize);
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
        8,
        Math.min(window.innerWidth - orig.w - 8, orig.x + (ev.clientX - startX))
      );
      const ny = Math.max(
        48,
        Math.min(window.innerHeight - 44, orig.y + (ev.clientY - startY))
      );
      dockedRightRef.current = window.innerWidth - (nx + orig.w) < 40;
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
      const maxW = Math.min(920, window.innerWidth - 20);
      const maxH = Math.min(700, window.innerHeight - 64);

      if (dir.includes('e')) {
        w = Math.max(MIN_W, Math.min(maxW, orig.w + dx));
      }
      if (dir.includes('s')) {
        h = Math.max(MIN_H, Math.min(maxH, orig.h + dy));
      }
      if (dir.includes('w')) {
        const nextW = Math.max(MIN_W, Math.min(maxW, orig.w - dx));
        x = orig.x + (orig.w - nextW);
        w = nextW;
      }
      if (dir.includes('n')) {
        const nextH = Math.max(MIN_H, Math.min(maxH, orig.h - dy));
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

  const applyPresetSize = (presetW: number) => {
    const w = Math.min(presetW, window.innerWidth - 24);
    const h = Math.round(w / 1.44);
    const x = Math.max(8, Math.min(window.innerWidth - w - 12, rect.x));
    const y = Math.max(52, Math.min(window.innerHeight - h - 12, rect.y));
    setCollapsed(false);
    setRect({ x, y, w, h });
  };

  const titleLabel = !isViewportSwapped
    ? '📷 相机实时拍摄画面 (点击主体可对焦)'
    : sceneViewMode === 'lateral'
      ? '📐 横向景深剖面视角'
      : '🎥 3D 外部观察视角';

  return (
    <div
      data-hud-interactive="true"
      style={{
        left: rect.x,
        top: rect.y,
        width: collapsed ? 270 : rect.w,
        height: collapsed ? 38 : rect.h,
      }}
      className="fixed z-30 flex flex-col rounded-2xl bg-[#10131a]/92 backdrop-blur-md border border-white/15 shadow-[0_16px_48px_rgba(0,0,0,0.65)] overflow-hidden select-none"
    >
      {/* Draggable Header Bar */}
      <div
        onPointerDown={startDrag}
        onDoubleClick={toggleViewportSwap}
        className="h-9 px-3 flex items-center justify-between bg-[#161a24]/95 border-b border-white/10 cursor-move shrink-0"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="text-xs font-medium text-slate-200 truncate">
            {titleLabel}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Quick Size Presets S / M / L */}
          {!collapsed && (
            <div className="hidden sm:flex items-center gap-0.5 mr-1 bg-white/5 rounded-md p-0.5">
              {[
                { label: '小', w: 300 },
                { label: '中', w: 410 },
                { label: '大', w: 560 },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => applyPresetSize(s.w)}
                  className="px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-white hover:bg-white/10 rounded cursor-pointer transition-colors"
                  title={`调整画中画为${s.label}尺寸`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {/* Swap Main <-> PiP Button */}
          <button
            type="button"
            onClick={toggleViewportSwap}
            className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/35 text-[11px] font-medium text-sky-300 cursor-pointer transition-colors"
            title="与全屏主视窗互换画面"
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span>设为主窗</span>
          </button>

          {/* Collapse / Expand */}
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            title={collapsed ? '展开画中画' : '折叠画中画'}
          >
            {collapsed ? (
              <Maximize2 className="w-3.5 h-3.5" />
            ) : (
              <Minimize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* PiP Viewport Body */}
      <div
        ref={pipDomRef}
        className={`relative flex-1 bg-[#07090d] overflow-hidden ${
          collapsed ? 'hidden' : 'block'
        } ${!isViewportSwapped ? 'cursor-crosshair' : 'cursor-grab'}`}
      >
        <canvas
          ref={pipCanvasRef}
          className="w-full h-full block"
        />

        {/* Render Camera Viewfinder OSD inside PiP when PiP shows the Captured Photo */}
        {!isViewportSwapped && (
          <ViewfinderOsd afIndicator={afIndicator} compact={rect.w < 340} />
        )}

        {/* Visual Bottom-Right Resize Grip */}
        <div className="pointer-events-none absolute right-1 bottom-1 w-3.5 h-3.5 opacity-60">
          <svg viewBox="0 0 12 12" className="w-full h-full text-slate-400">
            <path
              d="M11 3L3 11M11 7L7 11M11 11L11 11"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      {/* 8-Way Edge & Corner Resize Handles */}
      {!collapsed && (
        <>
          <div
            onPointerDown={(e) => startResize('n', e)}
            className="absolute top-0 left-3 right-3 h-1.5 cursor-ns-resize z-20"
          />
          <div
            onPointerDown={(e) => startResize('s', e)}
            className="absolute bottom-0 left-3 right-3 h-2 cursor-ns-resize z-20"
          />
          <div
            onPointerDown={(e) => startResize('w', e)}
            className="absolute left-0 top-3 bottom-3 w-2 cursor-ew-resize z-20"
          />
          <div
            onPointerDown={(e) => startResize('e', e)}
            className="absolute right-0 top-3 bottom-3 w-2 cursor-ew-resize z-20"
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
        </>
      )}
    </div>
  );
};
