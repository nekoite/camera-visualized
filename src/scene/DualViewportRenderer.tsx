import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { computeOpticalMetrics } from '../core/optics';
import { computeExposureMetrics } from '../core/exposure';
import { computeWhiteBalanceGain } from '../core/colorTemperature';
import { CAMERA_LENS_Y } from '../data/sceneObjects';
import { createPhysicalCameraMaterial } from '../shaders/PhysicalCameraShader';
import { getActiveSensorSpec, useCameraStore } from '../store/useCameraStore';
import {
  LAYER_CAMERA_RIG,
  LAYER_LATERAL_OVERLAY,
  LAYER_SCENE,
  pinwheelRenderBridge,
} from './layers';
import { StudioScene } from './StudioScene';
import { VirtualCameraRig } from './VirtualCameraRig';
import { LateralDoFOverlay } from './LateralDoFOverlay';

export interface AfIndicatorState {
  /** Normalized coordinates [0..1] inside the photo frame */
  xNorm: number;
  yNorm: number;
  distanceM: number;
  timestamp: number;
}

interface SceneCoreProps {
  mainDomRef: React.MutableRefObject<HTMLDivElement | null>;
  pipCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  pipDomRef: React.MutableRefObject<HTMLDivElement | null>;
  lateralResetTick: number;
  photoCamExportRef: React.MutableRefObject<THREE.PerspectiveCamera | null>;
  sceneExportRef: React.MutableRefObject<THREE.Scene | null>;
}

const SceneCore: React.FC<SceneCoreProps> = ({
  mainDomRef,
  pipCanvasRef,
  pipDomRef,
  lateralResetTick,
  photoCamExportRef,
  sceneExportRef,
}) => {
  const { gl, scene, size, raycaster, set } = useThree();

  const sensorFormat = useCameraStore((s) => s.sensorFormat);
  const focalLengthMm = useCameraStore((s) => s.focalLengthMm);
  const aperture = useCameraStore((s) => s.aperture);
  const shutterSpeedSec = useCameraStore((s) => s.shutterSpeedSec);
  const iso = useCameraStore((s) => s.iso);
  const wbKelvin = useCameraStore((s) => s.wbKelvin);
  const cameraZ = useCameraStore((s) => s.cameraZ);
  const focusDistanceM = useCameraStore((s) => s.focusDistanceM);
  const aeLockAssist = useCameraStore((s) => s.aeLockAssist);
  const sceneViewMode = useCameraStore((s) => s.sceneViewMode);
  const isViewportSwapped = useCameraStore((s) => s.isViewportSwapped);

  const [isGizmoDragging, setIsGizmoDragging] = useState(false);

  // Lateral orthographic zoom & pan state
  const [orthoHalfWidthM, setOrthoHalfWidthM] = useState(9.2);
  const lateralPanRef = useRef({ z: 8.2, y: 1.15 });
  const orthoHalfWidthRef = useRef(9.2);

  useEffect(() => {
    lateralPanRef.current = { z: 8.2, y: 1.15 };
    orthoHalfWidthRef.current = 9.2;
    setOrthoHalfWidthM(9.2);
  }, [lateralResetTick]);

  // 1. Virtual Studio Photo Camera (Layer 0 ONLY)
  const virtualPhotoCam = useMemo(() => {
    const cam = new THREE.PerspectiveCamera(40, 1.5, 0.15, 50.0);
    cam.layers.set(LAYER_SCENE);
    return cam;
  }, []);

  // 2. 3D Observer Perspective Camera (Layer 0 + Layer 1)
  const observerCam = useMemo(() => {
    const cam = new THREE.PerspectiveCamera(46, 1.6, 0.1, 80.0);
    cam.position.set(-2.15, 2.35, -1.25);
    cam.lookAt(0, 1.25, 5.2);
    cam.layers.enable(LAYER_SCENE);
    cam.layers.enable(LAYER_CAMERA_RIG);
    return cam;
  }, []);

  // 3. Lateral Orthographic Profile Camera looking along +X (Screen Right = +Z, Screen Up = +Y)
  const lateralCam = useMemo(() => {
    const cam = new THREE.OrthographicCamera(-9, 9, 5, -5, 0.5, 60.0);
    cam.position.set(-18.0, 1.15, 8.2);
    cam.up.set(0, 1, 0);
    cam.lookAt(0, 1.15, 8.2);
    cam.layers.enable(LAYER_SCENE);
    cam.layers.enable(LAYER_CAMERA_RIG);
    cam.layers.enable(LAYER_LATERAL_OVERLAY);
    return cam;
  }, []);

  const activeViewCamRef = useRef<THREE.Camera | null>(observerCam);
  const orbitRef = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);

  useEffect(() => {
    photoCamExportRef.current = virtualPhotoCam;
    sceneExportRef.current = scene;
  }, [virtualPhotoCam, scene, photoCamExportRef, sceneExportRef]);

  // Sync R3F default pointer raycasting camera AND raycaster.layers with active 3D/Lateral view mode
  // (Three.js Raycaster defaults to Layer 0 only — enabling Layer 1 & Layer 2 allows left-click dragging
  // on the 3D Camera Rig and Lateral Focus Plane line!)
  useEffect(() => {
    const nextCam = sceneViewMode === 'lateral' ? lateralCam : observerCam;
    activeViewCamRef.current = nextCam;

    raycaster.layers.set(LAYER_SCENE);
    raycaster.layers.enable(LAYER_CAMERA_RIG);
    if (sceneViewMode === 'lateral') {
      raycaster.layers.enable(LAYER_LATERAL_OVERLAY);
    } else {
      raycaster.layers.disable(LAYER_LATERAL_OVERLAY);
    }

    set({ camera: nextCam as THREE.PerspectiveCamera & THREE.OrthographicCamera });
  }, [sceneViewMode, lateralCam, observerCam, raycaster, set]);

  // Lateral View Mouse-Wheel Zoom & RIGHT-CLICK (or Middle-Click) Background Pan
  const active3dDomRef = isViewportSwapped ? pipDomRef : mainDomRef;

  useEffect(() => {
    const el = active3dDomRef.current;
    if (!el) return;

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    el.addEventListener('contextmenu', onContextMenu);

    if (sceneViewMode !== 'lateral') {
      return () => {
        el.removeEventListener('contextmenu', onContextMenu);
      };
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      const nextHalfW = Math.max(2.2, Math.min(14.5, orthoHalfWidthRef.current * factor));
      orthoHalfWidthRef.current = nextHalfW;
      setOrthoHalfWidthM(nextHalfW);
    };

    let panning = false;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      // STRICTLY Right-Click (button 2) or Middle-Click (button 1) for panning the screen!
      // Left-Click (button 0) is reserved exclusively for selecting & dragging objects/planes.
      if (e.button !== 2 && e.button !== 1) return;
      if ((e.target as HTMLElement)?.closest('[data-hud-interactive="true"]')) return;
      e.preventDefault();
      panning = true;
      lastX = e.clientX;
      lastY = e.clientY;
      document.body.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!panning) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      const worldPerPx = (orthoHalfWidthRef.current * 2) / rect.width;
      lateralPanRef.current.z = Math.max(
        1.5,
        Math.min(15.5, lateralPanRef.current.z - dx * worldPerPx)
      );
      lateralPanRef.current.y = Math.max(
        -0.5,
        Math.min(3.5, lateralPanRef.current.y + dy * worldPerPx)
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      if (panning && (e.button === 2 || e.button === 1)) {
        panning = false;
        document.body.style.cursor = 'auto';
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      el.removeEventListener('contextmenu', onContextMenu);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [sceneViewMode, isViewportSwapped, active3dDomRef]);

  // HDR Offscreen FBO + DepthTexture for Virtual Photo Camera
  const hdrFbo = useMemo(() => {
    const depthTex = new THREE.DepthTexture(1280, 853);
    depthTex.type = THREE.UnsignedIntType;
    const rt = new THREE.WebGLRenderTarget(1280, 853, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      depthTexture: depthTex,
    });
    return rt;
  }, []);

  // Fullscreen Post-Processing Quad Scene
  const { postScene, postCam, postMaterial } = useMemo(() => {
    const mat = createPhysicalCameraMaterial();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    const sc = new THREE.Scene();
    sc.add(quad);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    return { postScene: sc, postCam: cam, postMaterial: mat };
  }, []);

  useEffect(() => {
    return () => {
      hdrFbo.depthTexture?.dispose();
      hdrFbo.dispose();
      postMaterial.dispose();
    };
  }, [hdrFbo, postMaterial]);

  // Helper to configure observer or lateral camera aspect/frustum for a given CSS box (w, h)
  const updateViewCameraProjection = useCallback(
    (boxW: number, boxH: number) => {
      const aspect = Math.max(0.2, boxW / Math.max(1, boxH));
      if (sceneViewMode === 'observer') {
        observerCam.aspect = aspect;
        observerCam.updateProjectionMatrix();
        observerCam.updateMatrixWorld();
        return observerCam;
      } else {
        const halfW = orthoHalfWidthRef.current;
        const halfH = halfW / aspect;
        const { z, y } = lateralPanRef.current;
        lateralCam.left = -halfW;
        lateralCam.right = halfW;
        lateralCam.top = halfH;
        lateralCam.bottom = -halfH;
        lateralCam.position.set(-18.0, y, z);
        lateralCam.lookAt(0, y, z);
        lateralCam.updateProjectionMatrix();
        lateralCam.updateMatrixWorld();
        return lateralCam;
      }
    },
    [sceneViewMode, observerCam, lateralCam]
  );

  // Master Dual-Pass Render Loop (priority = 1 overrides default single-pass render)
  useFrame((state) => {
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
    const wbGain = computeWhiteBalanceGain(wbKelvin);

    const dpr = gl.getPixelRatio();
    const mainCssW = Math.max(1, size.width);
    const mainCssH = Math.max(1, size.height);

    const pipCanvas = pipCanvasRef.current;
    const pipRect = pipCanvas?.getBoundingClientRect();
    const pipCssW = pipRect ? Math.max(1, Math.floor(pipRect.width)) : 360;
    const pipCssH = pipRect ? Math.max(1, Math.floor(pipRect.height)) : 240;

    // Determine desired photo resolution based on whether Photo is in PiP or Main Fullscreen
    const photoHostW = isViewportSwapped ? mainCssW : pipCssW;
    const photoHostH = isViewportSwapped ? mainCssH : pipCssH;
    // Fit sensor aspect ratio inside photoHost box
    let fitCssW = photoHostW;
    let fitCssH = fitCssW / sensor.aspectRatio;
    if (fitCssH > photoHostH) {
      fitCssH = photoHostH;
      fitCssW = fitCssH * sensor.aspectRatio;
    }

    const maxFboW = isViewportSwapped ? 1620 : 960;
    const fboScale = Math.min(dpr, maxFboW / Math.max(1, fitCssW));
    const targetFboW = Math.max(64, Math.round(fitCssW * fboScale));
    const targetFboH = Math.max(64, Math.round(fitCssH * fboScale));

    if (hdrFbo.width !== targetFboW || hdrFbo.height !== targetFboH) {
      hdrFbo.setSize(targetFboW, targetFboH);
    }

    // =========================================================================
    // PASS 1: Render Virtual Studio Camera into Linear HDR FBO + DepthTexture
    // =========================================================================
    virtualPhotoCam.position.set(0, CAMERA_LENS_Y, cameraZ);
    virtualPhotoCam.up.set(0, 1, 0);
    virtualPhotoCam.lookAt(0, CAMERA_LENS_Y, cameraZ + 10.0);
    virtualPhotoCam.fov = optical.fovVerticalDeg;
    virtualPhotoCam.aspect = sensor.aspectRatio;
    virtualPhotoCam.updateProjectionMatrix();

    pinwheelRenderBridge.isPhotoPass = true;
    pinwheelRenderBridge.shutterSweepRad = exposure.pinwheelSweepRad;

    const prevAutoClear = gl.autoClear;
    gl.autoClear = false;

    gl.toneMapping = THREE.NoToneMapping;
    gl.outputColorSpace = THREE.LinearSRGBColorSpace;

    gl.setRenderTarget(hdrFbo);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, hdrFbo.width, hdrFbo.height);
    gl.setClearColor(0x0b0f19, 1);
    gl.clear(true, true, false);
    gl.render(scene, virtualPhotoCam);

    pinwheelRenderBridge.isPhotoPass = false;

    // Configure PhysicalCameraShader uniforms
    const u = postMaterial.uniforms;
    u.tDiffuse.value = hdrFbo.texture;
    u.tDepth.value = hdrFbo.depthTexture;
    u.uResolution.value.set(hdrFbo.width, hdrFbo.height);
    u.uCameraNear.value = virtualPhotoCam.near;
    u.uCameraFar.value = virtualPhotoCam.far;
    u.uFocalLengthMm.value = optical.focalLengthMm;
    u.uAperture.value = optical.aperture;
    u.uFocusDistanceM.value = optical.focusDistanceM;
    u.uSensorHeightMm.value = sensor.heightMm;
    u.uWbGain.value.set(wbGain[0], wbGain[1], wbGain[2]);
    u.uExposureGain.value = exposure.effectiveGain;
    u.uLumaNoise.value = exposure.lumaNoise;
    u.uChromaNoise.value = exposure.chromaNoise;
    u.uTime.value = state.clock.elapsedTime;

    // =========================================================================
    // PASS 2: Render PiP content to temporary backbuffer region & GPU-blit to PiP
    // =========================================================================
    if (pipCanvas && pipCssW > 8 && pipCssH > 8) {
      const blitCssW = Math.min(mainCssW, pipCssW);
      const blitCssH = Math.min(mainCssH, pipCssH);
      const blitPxW = Math.max(2, Math.round(blitCssW * dpr));
      const blitPxH = Math.max(2, Math.round(blitCssH * dpr));

      if (pipCanvas.width !== blitPxW || pipCanvas.height !== blitPxH) {
        pipCanvas.width = blitPxW;
        pipCanvas.height = blitPxH;
      }

      gl.setRenderTarget(null);
      gl.setScissorTest(true);
      gl.setScissor(0, 0, blitCssW, blitCssH);
      gl.setViewport(0, 0, blitCssW, blitCssH);
      gl.setClearColor(0x07090d, 1);
      gl.clear(true, true, false);

      if (!isViewportSwapped) {
        // PiP shows Photo (letterboxed inside blitCssW x blitCssH to preserve exact 3:2 or 4:3 sensor frame!)
        let pW = blitCssW;
        let pH = pW / sensor.aspectRatio;
        if (pH > blitCssH) {
          pH = blitCssH;
          pW = pH * sensor.aspectRatio;
        }
        const pX = (blitCssW - pW) / 2;
        const pY = (blitCssH - pH) / 2;
        gl.toneMapping = THREE.NoToneMapping;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.setViewport(pX, pY, pW, pH);
        gl.setScissor(pX, pY, pW, pH);
        gl.render(postScene, postCam);
      } else {
        // PiP shows 3D Observer or Lateral Profile View
        const viewCam = updateViewCameraProjection(blitCssW, blitCssH);
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.setClearColor(0x0c1017, 1);
        gl.clear(true, true, false);
        gl.render(scene, viewCam);
      }

      const ctx2d = pipCanvas.getContext('2d');
      if (ctx2d) {
        const sy = Math.max(0, gl.domElement.height - blitPxH);
        ctx2d.clearRect(0, 0, blitPxW, blitPxH);
        ctx2d.drawImage(
          gl.domElement,
          0,
          sy,
          blitPxW,
          blitPxH,
          0,
          0,
          blitPxW,
          blitPxH
        );
      }
    }

    // =========================================================================
    // PASS 3: Render Main Fullscreen Viewport
    // =========================================================================
    gl.setRenderTarget(null);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, mainCssW, mainCssH);

    if (!isViewportSwapped) {
      // Main shows 3D Observer or Lateral Profile View
      const viewCam = updateViewCameraProjection(mainCssW, mainCssH);
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.toneMappingExposure = 1.05;
      gl.outputColorSpace = THREE.SRGBColorSpace;
      gl.setClearColor(0x0c1017, 1);
      gl.clear(true, true, false);
      gl.render(scene, viewCam);
    } else {
      // Main shows Fullscreen Captured Photo letterboxed to exact sensor aspect ratio!
      gl.toneMapping = THREE.NoToneMapping;
      gl.outputColorSpace = THREE.SRGBColorSpace;
      gl.setClearColor(0x06080c, 1);
      gl.clear(true, true, false);

      let pW = mainCssW;
      let pH = pW / sensor.aspectRatio;
      if (pH > mainCssH) {
        pH = mainCssH;
        pW = pH * sensor.aspectRatio;
      }
      const pX = (mainCssW - pW) / 2;
      const pY = (mainCssH - pH) / 2;

      gl.setScissorTest(true);
      gl.setScissor(pX, pY, pW, pH);
      gl.setViewport(pX, pY, pW, pH);
      gl.render(postScene, postCam);
      gl.setScissorTest(false);
    }

    gl.autoClear = prevAutoClear;
  }, 1);

  return (
    <>
      <StudioScene />
      <VirtualCameraRig
        viewCameraRef={activeViewCamRef}
        viewDomRef={active3dDomRef}
        onDragStateChange={setIsGizmoDragging}
      />
      <LateralDoFOverlay
        viewCameraRef={activeViewCamRef}
        viewDomRef={active3dDomRef}
        orthoHalfWidthM={orthoHalfWidthM}
        onDragStateChange={setIsGizmoDragging}
      />

      {sceneViewMode === 'observer' && !isViewportSwapped && (
        <OrbitControls
          ref={orbitRef}
          camera={observerCam}
          enabled={!isGizmoDragging}
          target={[0, 1.2, 4.8]}
          enableDamping
          dampingFactor={0.08}
          minDistance={1.5}
          maxDistance={18.0}
          maxPolarAngle={Math.PI * 0.485}
          minPolarAngle={0.12}
        />
      )}
    </>
  );
};

interface DualViewportRendererProps {
  pipCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  pipDomRef: React.MutableRefObject<HTMLDivElement | null>;
  lateralResetTick: number;
  onAfTriggered?: (af: AfIndicatorState) => void;
}

export const DualViewportRenderer: React.FC<DualViewportRendererProps> = ({
  pipCanvasRef,
  pipDomRef,
  lateralResetTick,
  onAfTriggered,
}) => {
  const mainDomRef = useRef<HTMLDivElement | null>(null);
  const photoCamRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);

  const isViewportSwapped = useCameraStore((s) => s.isViewportSwapped);
  const sensorFormat = useCameraStore((s) => s.sensorFormat);
  const cameraZ = useCameraStore((s) => s.cameraZ);
  const setFocusDistance = useCameraStore((s) => s.setFocusDistance);

  // Click-to-Autofocus (AF-S) handler when clicking inside the Photo Viewport (whether in Main or PiP!)
  const handlePhotoClickToFocus = useCallback(
    (clientX: number, clientY: number, containerEl: HTMLElement) => {
      const cam = photoCamRef.current;
      const sc = sceneRef.current;
      if (!cam || !sc) return;

      const rect = containerEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const sensor = getActiveSensorSpec({ sensorFormat });
      // Account for sensor aspect letterbox inside containerEl
      let frameW = rect.width;
      let frameH = frameW / sensor.aspectRatio;
      if (frameH > rect.height) {
        frameH = rect.height;
        frameW = frameH * sensor.aspectRatio;
      }
      const frameLeft = rect.left + (rect.width - frameW) / 2;
      const frameTop = rect.top + (rect.height - frameH) / 2;

      const xNorm = (clientX - frameLeft) / frameW;
      const yNorm = (clientY - frameTop) / frameH;
      if (xNorm < 0 || xNorm > 1 || yNorm < 0 || yNorm > 1) return;

      const ndcX = xNorm * 2 - 1;
      const ndcY = -(yNorm * 2 - 1);

      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(LAYER_SCENE);
      raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), cam);

      const hits = raycaster.intersectObjects(sc.children, true);
      // Filter out huge floor/backdrop planes if an actual prop was clicked, otherwise accept hit point Z
      const validHit = hits.find((h) => h.point.z > cameraZ + 0.35 && h.point.z < 18.2);
      if (validHit) {
        const distM = Number((validHit.point.z - cameraZ).toFixed(2));
        setFocusDistance(distM);
        onAfTriggered?.({
          xNorm,
          yNorm,
          distanceM: distM,
          timestamp: Date.now(),
        });
      }
    },
    [sensorFormat, cameraZ, setFocusDistance, onAfTriggered]
  );

  // Attach click-to-focus on PiP when PiP displays Photo (!isViewportSwapped)
  useEffect(() => {
    const pipEl = pipDomRef.current;
    if (!pipEl || isViewportSwapped) return;

    let downPos = { x: 0, y: 0 };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement)?.closest('button')) return;
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 5) {
        handlePhotoClickToFocus(e.clientX, e.clientY, pipEl);
      }
    };

    pipEl.addEventListener('pointerdown', onDown);
    pipEl.addEventListener('pointerup', onUp);
    return () => {
      pipEl.removeEventListener('pointerdown', onDown);
      pipEl.removeEventListener('pointerup', onUp);
    };
  }, [isViewportSwapped, pipDomRef, handlePhotoClickToFocus]);

  return (
    <div
      ref={mainDomRef}
      className="fixed inset-0 z-10 overflow-hidden"
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.button !== 0) return;
        if (isViewportSwapped && mainDomRef.current) {
          handlePhotoClickToFocus(e.clientX, e.clientY, mainDomRef.current);
        }
      }}
    >
      <Canvas
        dpr={[1, 2]}
        shadows
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        }}
      >
        <SceneCore
          mainDomRef={mainDomRef}
          pipCanvasRef={pipCanvasRef}
          pipDomRef={pipDomRef}
          lateralResetTick={lateralResetTick}
          photoCamExportRef={photoCamRef}
          sceneExportRef={sceneRef}
        />
      </Canvas>
    </div>
  );
};
