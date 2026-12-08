import React, { useEffect, useRef, useState } from 'react';
import { MoveVertical, SlidersHorizontal } from 'lucide-react';
import {
  AfIndicatorState,
  DualViewportRenderer,
} from './scene/DualViewportRenderer';
import { TopHudBar } from './components/layout/TopHudBar';
import { PipWindow } from './components/layout/PipWindow';
import { FloatingPanel } from './components/layout/FloatingPanel';
import { ViewfinderOsd } from './components/layout/ViewfinderOsd';
import { useCameraStore } from './store/useCameraStore';

export const App: React.FC = () => {
  const pipCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipDomRef = useRef<HTMLDivElement | null>(null);

  const [lateralResetTick, setLateralResetTick] = useState(0);
  const [afIndicator, setAfIndicator] = useState<AfIndicatorState | null>(null);

  const isViewportSwapped = useCameraStore((s) => s.isViewportSwapped);
  const isPanelOpen = useCameraStore((s) => s.isPanelOpen);
  const sceneViewMode = useCameraStore((s) => s.sceneViewMode);
  const togglePanel = useCameraStore((s) => s.togglePanel);
  const nudgeCameraZ = useCameraStore((s) => s.nudgeCameraZ);

  // Global keyboard bindings:
  // - Esc: toggle Floating Control & Formula Panel
  // - W / ArrowUp: push camera forward along optical Z rail (+0.12m)
  // - S / ArrowDown: pull camera backward along optical Z rail (-0.12m)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        togglePanel();
        return;
      }

      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        e.preventDefault();
        nudgeCameraZ(0.12);
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        e.preventDefault();
        nudgeCameraZ(-0.12);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePanel, nudgeCameraZ]);

  return (
    <main
      onContextMenu={(e) => e.preventDefault()}
      className="relative w-screen h-screen overflow-hidden bg-[#0b0d11] text-slate-100"
    >
      {/* Main Fullscreen WebGL Dual-Pass Renderer */}
      <DualViewportRenderer
        pipCanvasRef={pipCanvasRef}
        pipDomRef={pipDomRef}
        lateralResetTick={lateralResetTick}
        onAfTriggered={setAfIndicator}
      />

      {/* When swapped (Main = Fullscreen Captured Photo), overlay Viewfinder OSD on Main Viewport */}
      {isViewportSwapped && (
        <div className="pointer-events-none fixed inset-x-4 top-16 bottom-4 z-20">
          <ViewfinderOsd afIndicator={afIndicator} />
        </div>
      )}

      {/* Top HUD Bar */}
      <TopHudBar
        onResetLateralView={() => setLateralResetTick((t) => t + 1)}
      />

      {/* Resizable, Draggable & Swappable Picture-in-Picture (PiP) Window */}
      <PipWindow
        pipCanvasRef={pipCanvasRef}
        pipDomRef={pipDomRef}
        afIndicator={afIndicator}
      />

      {/* Draggable & Resizable Control / Formula / Guide Panel (Click button or press Esc) */}
      <FloatingPanel />

      {/* Bottom Subtle Interaction Guide Pill (visible when panel is closed so view stays clean) */}
      {!isPanelOpen && (
        <div
          data-hud-interactive="true"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-25 flex flex-wrap items-center justify-center gap-3 px-4 py-2 rounded-full bg-[#12151e]/85 backdrop-blur-md border border-white/12 text-xs text-slate-300 shadow-xl"
        >
          <span className="flex items-center gap-1.5">
            <MoveVertical className="w-3.5 h-3.5 text-sky-400" />
            {sceneViewMode === 'observer'
              ? '左键拖拽 3D 相机（或按 W/S）前后移动 · 左键旋转 / 右键平移画面'
              : '横向剖面：左键拖拽对焦线/相机（点击物体对焦）· 右键拖拽平移画面 · 滚轮缩放'}
          </span>
          <span className="text-white/20 hidden sm:inline">|</span>
          <button
            type="button"
            onClick={togglePanel}
            className="flex items-center gap-1.5 text-sky-300 hover:text-sky-200 font-semibold cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>按 Esc 打开参数·公式·科普面板</span>
          </button>
        </div>
      )}
    </main>
  );
};

export default App;
