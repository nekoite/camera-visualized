import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ThreeEvent, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import {
  computeBlurCircleMm,
  computeOpticalMetrics,
  formatDistance,
} from '../core/optics';
import { CAMERA_LENS_Y, SCENE_LANDMARKS } from '../data/sceneObjects';
import { getActiveSensorSpec, useCameraStore } from '../store/useCameraStore';
import { assignLayerRecursive, LAYER_LATERAL_OVERLAY } from './layers';

type BadgeVariant = 'card' | 'tick';

/** Logical pixels per world meter (at zoomScale = 1) — guarantees strict 1:1 isotropic glyph proportions */
const LOGICAL_PX_PER_METER = 220;
/** 2x Retina supersampling multiplier for razor-sharp CJK & monospace text */
const TEXTURE_SUPER_SAMPLE = 2;

const TITLE_FONT = '700 26px "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
const SUB_FONT = '600 19px "Consolas", "Segoe UI", "PingFang SC", "Microsoft YaHei", monospace';
const TICK_FONT = '600 20px "Consolas", "Segoe UI", monospace';

let sharedMeasureCtx: CanvasRenderingContext2D | null = null;
function getMeasureContext(): CanvasRenderingContext2D {
  if (!sharedMeasureCtx) {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    sharedMeasureCtx = c.getContext('2d')!;
  }
  return sharedMeasureCtx;
}

interface BadgeDimensions {
  logicalW: number;
  logicalH: number;
  worldW: number;
  worldH: number;
}

/**
 * Measures the natural unstretched text width and computes exact 1:1 matching
 * logical canvas dimensions and 3D plane dimensions (worldW / worldH === logicalW / logicalH).
 */
function measureBadgeDimensions(
  text: string,
  subtext?: string,
  variant: BadgeVariant = 'card'
): BadgeDimensions {
  const ctx = getMeasureContext();

  if (variant === 'tick') {
    ctx.font = TICK_FONT;
    const textW = ctx.measureText(text).width;
    const logicalW = Math.ceil(Math.max(48, textW + 24));
    const logicalH = 40;
    return {
      logicalW,
      logicalH,
      worldW: logicalW / LOGICAL_PX_PER_METER,
      worldH: logicalH / LOGICAL_PX_PER_METER,
    };
  }

  ctx.font = TITLE_FONT;
  const titleW = ctx.measureText(text).width;

  let subW = 0;
  if (subtext) {
    ctx.font = SUB_FONT;
    subW = ctx.measureText(subtext).width;
  }

  const padX = 24;
  const logicalW = Math.ceil(Math.max(110, Math.max(titleW, subW) + padX * 2));
  const logicalH = subtext ? 94 : 56;

  return {
    logicalW,
    logicalH,
    worldW: logicalW / LOGICAL_PX_PER_METER,
    worldH: logicalH / LOGICAL_PX_PER_METER,
  };
}

interface CanvasBadgeProps {
  text: string;
  subtext?: string;
  position: [number, number, number];
  variant?: BadgeVariant;
  bgColor?: string;
  borderColor?: string;
  textColor?: string;
  subtextColor?: string;
  zoomScale?: number;
}

/**
 * High-DPI Auto-Sized Canvas2D Billboard Plane facing -X (directly toward Lateral Orthographic Camera).
 * Canvas aspect ratio matches PlaneGeometry aspect ratio 1:1 so glyphs are never stretched or squashed.
 */
const CanvasBadge: React.FC<CanvasBadgeProps> = ({
  text,
  subtext,
  position,
  variant = 'card',
  bgColor = 'rgba(15, 23, 42, 0.90)',
  borderColor = '#38bdf8',
  textColor = '#f8fafc',
  subtextColor = '#94a3b8',
  zoomScale = 1.0,
}) => {
  const { texture, worldW, worldH } = useMemo(() => {
    const dims = measureBadgeDimensions(text, subtext, variant);
    const { logicalW, logicalH } = dims;

    const canvas = document.createElement('canvas');
    canvas.width = logicalW * TEXTURE_SUPER_SAMPLE;
    canvas.height = logicalH * TEXTURE_SUPER_SAMPLE;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(TEXTURE_SUPER_SAMPLE, TEXTURE_SUPER_SAMPLE);

    ctx.clearRect(0, 0, logicalW, logicalH);

    // Rounded pill background & border
    const pad = 3;
    const radius = variant === 'tick' ? 9 : 14;
    const rectW = logicalW - pad * 2;
    const rectH = logicalH - pad * 2;

    ctx.beginPath();
    ctx.roundRect(pad, pad, rectW, rectH, radius);
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.lineWidth = variant === 'tick' ? 1.6 : 2.4;
    ctx.strokeStyle = borderColor;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (variant === 'tick') {
      ctx.fillStyle = textColor;
      ctx.font = TICK_FONT;
      ctx.fillText(text, logicalW / 2, logicalH * 0.52);
    } else if (subtext) {
      ctx.fillStyle = textColor;
      ctx.font = TITLE_FONT;
      ctx.fillText(text, logicalW / 2, logicalH * 0.36);

      ctx.fillStyle = subtextColor;
      ctx.font = SUB_FONT;
      ctx.fillText(subtext, logicalW / 2, logicalH * 0.72);
    } else {
      ctx.fillStyle = textColor;
      ctx.font = TITLE_FONT;
      ctx.fillText(text, logicalW / 2, logicalH * 0.52);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;

    return {
      texture: tex,
      worldW: dims.worldW,
      worldH: dims.worldH,
    };
  }, [text, subtext, variant, bgColor, borderColor, textColor, subtextColor]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <mesh
      position={position}
      rotation={[0, -Math.PI / 2, 0]}
      scale={[zoomScale, zoomScale, 1]}
      renderOrder={25}
    >
      <planeGeometry args={[worldW, worldH]} />
      <meshBasicMaterial
        map={texture}
        transparent
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
};

interface LateralDoFOverlayProps {
  viewCameraRef: React.MutableRefObject<THREE.Camera | null>;
  viewDomRef: React.MutableRefObject<HTMLDivElement | null>;
  /** Current horizontal half-span (meters) of the Lateral Orthographic view for adaptive label sizing */
  orthoHalfWidthM: number;
  onDragStateChange?: (dragging: boolean) => void;
}

export const LateralDoFOverlay: React.FC<LateralDoFOverlayProps> = ({
  viewCameraRef,
  viewDomRef,
  orthoHalfWidthM,
  onDragStateChange,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const { invalidate } = useThree();

  const cameraZ = useCameraStore((s) => s.cameraZ);
  const focalLengthMm = useCameraStore((s) => s.focalLengthMm);
  const aperture = useCameraStore((s) => s.aperture);
  const focusDistanceM = useCameraStore((s) => s.focusDistanceM);
  const sensorFormat = useCameraStore((s) => s.sensorFormat);
  const sceneViewMode = useCameraStore((s) => s.sceneViewMode);
  const setFocusDistance = useCameraStore((s) => s.setFocusDistance);
  const setCameraZ = useCameraStore((s) => s.setCameraZ);
  const focusOnWorldZ = useCameraStore((s) => s.focusOnWorldZ);

  const [focusHovered, setFocusHovered] = useState(false);
  const [focusDragging, setFocusDragging] = useState(false);
  const [camPlaneHovered, setCamPlaneHovered] = useState(false);
  const [camPlaneDragging, setCamPlaneDragging] = useState(false);
  const [cardHovered, setCardHovered] = useState(false);
  const camDragOffsetRef = useRef(0);

  const sensor = getActiveSensorSpec({ sensorFormat });
  const metrics = useMemo(
    () =>
      computeOpticalMetrics({
        focalLengthMm,
        aperture,
        focusDistanceM,
        sensor,
      }),
    [focalLengthMm, aperture, focusDistanceM, sensor]
  );

  // Assign entire Lateral Overlay group strictly to LAYER_LATERAL_OVERLAY (2)
  useLayoutEffect(() => {
    assignLayerRecursive(rootRef.current, LAYER_LATERAL_OVERLAY);
  });

  useEffect(() => {
    if (sceneViewMode !== 'lateral') return;
    if (focusDragging || camPlaneDragging) {
      document.body.style.cursor = 'ew-resize';
    } else if (focusHovered || camPlaneHovered) {
      document.body.style.cursor = 'ew-resize';
    } else if (cardHovered) {
      document.body.style.cursor = 'pointer';
    } else {
      document.body.style.cursor = 'auto';
    }
  }, [
    focusDragging,
    focusHovered,
    camPlaneDragging,
    camPlaneHovered,
    cardHovered,
    sceneViewMode,
  ]);

  // Project pointer onto YZ plane (X = 0) to get world Z for dragging the focus plane line
  const projectPointerToYZPlaneZ = (clientX: number, clientY: number): number | null => {
    const cam = viewCameraRef.current;
    const dom = viewDomRef.current;
    if (!cam || !dom) return null;

    const rect = dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), cam);

    const yzPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
    const hitPoint = new THREE.Vector3();
    const hit = raycaster.ray.intersectPlane(yzPlane, hitPoint);
    return hit ? hitPoint.z : null;
  };

  const handleFocusLinePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (sceneViewMode !== 'lateral' || e.button !== 0) return;
    e.stopPropagation();
    setFocusDragging(true);
    onDragStateChange?.(true);

    const onMove = (ev: PointerEvent) => {
      const worldZ = projectPointerToYZPlaneZ(ev.clientX, ev.clientY);
      if (worldZ !== null) {
        setFocusDistance(worldZ - useCameraStore.getState().cameraZ);
        invalidate();
      }
    };

    const onUp = () => {
      setFocusDragging(false);
      onDragStateChange?.(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleCamPlanePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (sceneViewMode !== 'lateral' || e.button !== 0) return;
    e.stopPropagation();
    const hitZ = projectPointerToYZPlaneZ(e.nativeEvent.clientX, e.nativeEvent.clientY);
    camDragOffsetRef.current = hitZ !== null ? hitZ - cameraZ : 0;
    setCamPlaneDragging(true);
    onDragStateChange?.(true);

    const onMove = (ev: PointerEvent) => {
      const worldZ = projectPointerToYZPlaneZ(ev.clientX, ev.clientY);
      if (worldZ !== null) {
        setCameraZ(worldZ - camDragOffsetRef.current);
        invalidate();
      }
    };

    const onUp = () => {
      setCamPlaneDragging(false);
      onDragStateChange?.(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Scale badges proportionally to current ortho zoom so text keeps constant, readable screen size
  const badgeScale = Math.max(0.35, Math.min(1.65, orthoHalfWidthM / 9.2));

  // World Z coordinates for optical planes
  const lensWorldZ = cameraZ;
  const nearWorldZ = cameraZ + metrics.nearLimitM;
  const focusWorldZ = cameraZ + metrics.focusDistanceM;
  const maxVisualWorldZ = 24.5;
  const farWorldZ = metrics.isHyperfocal
    ? maxVisualWorldZ
    : Math.min(maxVisualWorldZ, cameraZ + metrics.farLimitM);
  const hyperfocalWorldZ = cameraZ + metrics.hyperfocalM;

  const frontBandWidth = Math.max(0.005, focusWorldZ - nearWorldZ);
  const rearBandWidth = Math.max(0.005, farWorldZ - focusWorldZ);
  const bandBottomY = 0.02;
  const bandTopY = 3.05;
  const bandHeight = bandTopY - bandBottomY;
  const bandCenterY = (bandBottomY + bandTopY) / 2;

  // Measure Front & Rear DoF badge widths accurately so they never collide across focusWorldZ
  const frontTitle = `前景深 ΔL₁ = ${formatDistance(metrics.frontDofM)}`;
  const frontSub = metrics.isHyperfocal
    ? `近界 Dn = ${formatDistance(metrics.nearLimitM)}`
    : `近界 Dn = ${formatDistance(metrics.nearLimitM)} (${metrics.frontSharePercent.toFixed(0)}%)`;

  const rearTitle = metrics.isHyperfocal
    ? '后景深 ΔL₂ = ∞ (超焦距状态 →)'
    : `后景深 ΔL₂ = ${formatDistance(metrics.rearDofM)}`;
  const rearSub = metrics.isHyperfocal
    ? `对焦 s ≥ 超焦距 H (${formatDistance(metrics.hyperfocalM)})`
    : `远界 Df = ${formatDistance(metrics.farLimitM)} (${metrics.rearSharePercent.toFixed(0)}% · 后/前=${metrics.rearToFrontRatio.toFixed(2)}×)`;

  const frontHalfW = (measureBadgeDimensions(frontTitle, frontSub).worldW * badgeScale) / 2;
  const rearHalfW = (measureBadgeDimensions(rearTitle, rearSub).worldW * badgeScale) / 2;
  const centerClearanceM = 0.14 * badgeScale;

  const frontBadgeZ = Math.min(
    focusWorldZ - frontHalfW - centerClearanceM,
    (nearWorldZ + focusWorldZ) / 2
  );
  const rearBadgeZ = Math.max(
    focusWorldZ + rearHalfW + centerClearanceM,
    Math.min(16.8, (focusWorldZ + Math.min(farWorldZ, 18.0)) / 2)
  );

  // Side Vertical FOV rays from (0, CAMERA_LENS_Y, cameraZ)
  const fovRayLen = 19.0;
  const halfFovVRad = (metrics.fovVerticalDeg * Math.PI) / 360;
  const fovDeltaY = Math.tan(halfFovVRad) * fovRayLen;

  // Distance ruler ticks relative to lens principal plane (0m .. 18m)
  const rulerTicks = useMemo(() => {
    const ticks: number[] = [];
    for (let d = 0; d <= 18; d += 1) {
      ticks.push(d);
    }
    return ticks;
  }, []);

  return (
    <group ref={rootRef} name="lateral-dof-overlay">
      {/* ================================================================= */}
      {/* 1. Front Depth-of-Field Translucent Cyan Band [Dn, s]             */}
      {/* ================================================================= */}
      <mesh
        position={[-0.05, bandCenterY, (nearWorldZ + focusWorldZ) / 2]}
        rotation={[0, -Math.PI / 2, 0]}
        renderOrder={10}
      >
        <planeGeometry args={[frontBandWidth, bandHeight]} />
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0.19}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Near Limit Dn Dashed Boundary Line */}
      <Line
        points={[
          [-0.1, bandBottomY, nearWorldZ],
          [-0.1, bandTopY + 0.12, nearWorldZ],
        ]}
        color="#38bdf8"
        lineWidth={2}
        dashed
        dashSize={0.14}
        gapSize={0.08}
      />

      {/* Front DoF Callout Badge */}
      <CanvasBadge
        position={[-0.2, bandTopY + 0.36 * badgeScale, frontBadgeZ]}
        text={frontTitle}
        subtext={frontSub}
        bgColor="rgba(8, 47, 73, 0.92)"
        borderColor="#38bdf8"
        textColor="#7dd3fc"
        subtextColor="#bae6fd"
        zoomScale={badgeScale}
      />

      {/* ================================================================= */}
      {/* 2. Rear Depth-of-Field Translucent Amber Band [s, Df]             */}
      {/* ================================================================= */}
      <mesh
        position={[-0.05, bandCenterY, (focusWorldZ + farWorldZ) / 2]}
        rotation={[0, -Math.PI / 2, 0]}
        renderOrder={10}
      >
        <planeGeometry args={[rearBandWidth, bandHeight]} />
        <meshBasicMaterial
          color="#f59e0b"
          transparent
          opacity={0.18}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Far Limit Df Dashed Boundary Line (only if finite within scene range) */}
      {!metrics.isHyperfocal && cameraZ + metrics.farLimitM <= maxVisualWorldZ && (
        <Line
          points={[
            [-0.1, bandBottomY, farWorldZ],
            [-0.1, bandTopY + 0.12, farWorldZ],
          ]}
          color="#f59e0b"
          lineWidth={2}
          dashed
          dashSize={0.14}
          gapSize={0.08}
        />
      )}

      {/* Rear DoF Callout Badge */}
      <CanvasBadge
        position={[-0.2, bandTopY + 0.36 * badgeScale, rearBadgeZ]}
        text={rearTitle}
        subtext={rearSub}
        bgColor="rgba(69, 26, 3, 0.92)"
        borderColor="#f59e0b"
        textColor="#fcd34d"
        subtextColor="#fde68a"
        zoomScale={badgeScale}
      />

      {/* ================================================================= */}
      {/* 3. Draggable Exact Focus Plane Line (s)                           */}
      {/* ================================================================= */}
      <group
        position={[0, 0, focusWorldZ]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setFocusHovered(true);
        }}
        onPointerOut={() => setFocusHovered(false)}
        onPointerDown={handleFocusLinePointerDown}
      >
        {/* Hitboxes placed at X = -4.5m so foreground/subject 3D props never block grabbing the focus line or badge! */}
        <mesh position={[-4.5, 1.75, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[0.65 * badgeScale, 4.3]} />
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh
          position={[-4.5, bandTopY + 1.0 * badgeScale, 0]}
          rotation={[0, -Math.PI / 2, 0]}
        >
          <planeGeometry args={[1.95 * badgeScale, 0.56 * badgeScale]} />
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        <Line
          points={[
            [-0.15, -0.25, 0],
            [-0.15, bandTopY + 0.82 * badgeScale, 0],
          ]}
          color={focusDragging || focusHovered ? '#34d399' : '#10b981'}
          lineWidth={3}
        />

        <CanvasBadge
          position={[-0.25, bandTopY + 1.0 * badgeScale, 0]}
          text={`🎯 对焦平面 s = ${formatDistance(metrics.focusDistanceM)}`}
          subtext="⇄ 左右拖拽此线实时调焦"
          bgColor={
            focusDragging || focusHovered
              ? 'rgba(6, 95, 70, 0.96)'
              : 'rgba(6, 78, 59, 0.92)'
          }
          borderColor="#10b981"
          textColor="#6ee7b7"
          subtextColor="#a7f3d0"
          zoomScale={badgeScale}
        />
      </group>

      {/* ================================================================= */}
      {/* 4. Draggable Camera Principal Nodal Plane Reference Line (0.00 m) */}
      {/* ================================================================= */}
      <group
        position={[0, 0, lensWorldZ]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setCamPlaneHovered(true);
        }}
        onPointerOut={() => setCamPlaneHovered(false)}
        onPointerDown={handleCamPlanePointerDown}
      >
        {/* Foreground X = -4.5m hitboxes over the camera nodal line & top badge */}
        <mesh position={[-4.5, 1.2, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[0.75 * badgeScale, 3.0]} />
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[-4.5, 2.58, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[2.1 * badgeScale, 0.56 * badgeScale]} />
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        <Line
          points={[
            [-0.12, -0.32, 0],
            [-0.12, 2.35, 0],
          ]}
          color={camPlaneDragging || camPlaneHovered ? '#38bdf8' : '#e2e8f0'}
          lineWidth={camPlaneDragging || camPlaneHovered ? 2.6 : 1.6}
          dashed
          dashSize={0.1}
          gapSize={0.08}
        />
        <CanvasBadge
          position={[-0.25, 2.58, 0]}
          text="📷 镜头主平面 0.00m"
          subtext={`机位 Z=${cameraZ.toFixed(2)}m (⇄ 左键拖拽前后移动)`}
          bgColor={
            camPlaneDragging || camPlaneHovered
              ? 'rgba(12, 74, 110, 0.95)'
              : 'rgba(30, 41, 59, 0.92)'
          }
          borderColor={camPlaneDragging || camPlaneHovered ? '#38bdf8' : '#94a3b8'}
          textColor="#f1f5f9"
          subtextColor="#cbd5e1"
          zoomScale={badgeScale}
        />
      </group>

      {/* ================================================================= */}
      {/* 5. Hyperfocal Distance Marker (H)                                 */}
      {/* ================================================================= */}
      {hyperfocalWorldZ <= 23.0 ? (
        <group position={[-0.18, -0.24, hyperfocalWorldZ]}>
          {/* Purple Diamond Marker on Optical Ruler */}
          <mesh
            rotation={[0, -Math.PI / 2, Math.PI / 4]}
            scale={[badgeScale, badgeScale, 1]}
          >
            <planeGeometry args={[0.16, 0.16]} />
            <meshBasicMaterial color="#a855f7" depthTest={false} />
          </mesh>
          <Line
            points={[
              [0, 0, 0],
              [0, 1.05, 0],
            ]}
            color="#a855f7"
            lineWidth={1.6}
            dashed
            dashSize={0.1}
            gapSize={0.08}
          />
          <CanvasBadge
            position={[-0.08, -0.36 * badgeScale, 0]}
            text={`◆ 超焦距 H = ${formatDistance(metrics.hyperfocalM)}`}
            bgColor="rgba(59, 7, 100, 0.92)"
            borderColor="#a855f7"
            textColor="#e9d5ff"
            zoomScale={badgeScale}
          />
        </group>
      ) : (
        <CanvasBadge
          position={[-0.22, 0.58, Math.min(13.2, cameraZ + 10.2)]}
          text={`◆ 超焦距 H = ${formatDistance(metrics.hyperfocalM)} →`}
          subtext="位于右侧更远处（收小光圈或换广角可拉近 H）"
          bgColor="rgba(59, 7, 100, 0.88)"
          borderColor="#a855f7"
          textColor="#e9d5ff"
          subtextColor="#d8b4fe"
          zoomScale={badgeScale}
        />
      )}

      {/* ================================================================= */}
      {/* 6. Vertical Field-of-View Rays (FOV_v) from Nodal Point           */}
      {/* ================================================================= */}
      <Line
        points={[
          [-0.08, CAMERA_LENS_Y, lensWorldZ],
          [-0.08, CAMERA_LENS_Y + fovDeltaY, lensWorldZ + fovRayLen],
        ]}
        color="#38bdf8"
        lineWidth={1.3}
        dashed
        dashSize={0.22}
        gapSize={0.14}
        transparent
        opacity={0.55}
      />
      <Line
        points={[
          [-0.08, CAMERA_LENS_Y, lensWorldZ],
          [-0.08, CAMERA_LENS_Y - fovDeltaY, lensWorldZ + fovRayLen],
        ]}
        color="#38bdf8"
        lineWidth={1.3}
        dashed
        dashSize={0.22}
        gapSize={0.14}
        transparent
        opacity={0.55}
      />
      {/* Optical Axis Centerline */}
      <Line
        points={[
          [-0.08, CAMERA_LENS_Y, lensWorldZ],
          [-0.08, CAMERA_LENS_Y, lensWorldZ + 20.0],
        ]}
        color="#64748b"
        lineWidth={1}
        dashed
        dashSize={0.15}
        gapSize={0.15}
        transparent
        opacity={0.45}
      />

      {/* ================================================================= */}
      {/* 7. Dynamic Metric Optical Distance Ruler (Origin = Lens 0.00m)    */}
      {/* ================================================================= */}
      <Line
        points={[
          [-0.15, -0.24, lensWorldZ],
          [-0.15, -0.24, lensWorldZ + 18.5],
        ]}
        color="#94a3b8"
        lineWidth={2}
      />
      {rulerTicks.map((distM) => {
        const tz = lensWorldZ + distM;
        const showNumber = orthoHalfWidthM > 11 ? distM % 2 === 0 : true;
        return (
          <group key={distM} position={[-0.15, -0.24, tz]}>
            <Line
              points={[
                [0, 0.09, 0],
                [0, -0.09, 0],
              ]}
              color="#cbd5e1"
              lineWidth={1.6}
            />
            {showNumber && (
              <CanvasBadge
                position={[-0.05, -0.24 * badgeScale, 0]}
                text={`${distM}m`}
                variant="tick"
                bgColor="rgba(15, 23, 42, 0.85)"
                borderColor="rgba(148, 163, 184, 0.4)"
                textColor="#cbd5e1"
                zoomScale={badgeScale}
              />
            )}
          </group>
        );
      })}

      {/* ================================================================= */}
      {/* 8. Per-Object Live Distance & Physical Blur Circle Status Cards   */}
      {/* ================================================================= */}
      {SCENE_LANDMARKS.map((item, idx) => {
        const objDistM = item.worldZ - cameraZ;
        const isBehindLens = objDistM <= 0.15;
        const blurMm = isBehindLens
          ? 999
          : computeBlurCircleMm(objDistM, focalLengthMm, aperture, metrics.focusDistanceM);
        const isSharp = !isBehindLens && blurMm <= metrics.cocMm * 1.02;
        const blurRatio = blurMm / metrics.cocMm;

        // Stagger Row A (indices 1, 3, 4: 5.0m, 8.5m, 14.5m) vs Row B (indices 0, 2: 3.3m, 5.35m)
        const isLowerRow = idx === 0 || idx === 2;
        const rowY = isLowerRow
          ? -1.48 * badgeScale - 0.34
          : -0.86 * badgeScale - 0.34;

        return (
          <group key={item.id}>
            <Line
              points={[
                [-0.14, 0.02, item.worldZ],
                [-0.14, rowY + 0.21 * badgeScale, item.worldZ],
              ]}
              color={isSharp ? '#10b981' : '#64748b'}
              lineWidth={1.4}
              dashed
              dashSize={0.09}
              gapSize={0.07}
            />
            <group
              position={[0, rowY, item.worldZ]}
              onPointerOver={(e) => {
                e.stopPropagation();
                setCardHovered(true);
              }}
              onPointerOut={() => setCardHovered(false)}
              onClick={(e) => {
                if (e.button !== 0 || e.delta > 4) return;
                e.stopPropagation();
                focusOnWorldZ(item.worldZ);
              }}
            >
              <mesh position={[-4.5, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
                <planeGeometry args={[1.65 * badgeScale, 0.48 * badgeScale]} />
                <meshBasicMaterial
                  transparent
                  opacity={0}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                />
              </mesh>
              <CanvasBadge
                position={[-0.22, 0, 0]}
                text={`${item.shortName} · ${objDistM >= 0 ? `${objDistM.toFixed(2)}m` : '镜头后方'}`}
                subtext={
                  isBehindLens
                    ? '位于镜头后方（未入画）'
                    : isSharp
                      ? `✓ 清晰 | b=${blurMm.toFixed(3)}mm ≤ c`
                      : `× 虚化 (${blurRatio.toFixed(1)}×c) | b=${blurMm.toFixed(3)}mm`
                }
                bgColor={
                  isSharp ? 'rgba(6, 78, 59, 0.92)' : 'rgba(15, 23, 42, 0.92)'
                }
                borderColor={isSharp ? '#10b981' : item.accentColor}
                textColor={isSharp ? '#6ee7b7' : '#f1f5f9'}
                subtextColor={isSharp ? '#a7f3d0' : '#94a3b8'}
                zoomScale={badgeScale}
              />
            </group>
          </group>
        );
      })}
    </group>
  );
};
