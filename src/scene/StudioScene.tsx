import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PINWHEEL_RPS } from '../core/exposure';
import { pinwheelRenderBridge } from './layers';
import { useCameraStore } from '../store/useCameraStore';

/** Authentic 24-Patch Macbeth ColorChecker sRGB colors (4 rows x 6 cols) */
const COLOR_CHECKER_HEX: string[] = [
  // Row 1: Natural tones
  '#735244', '#c29682', '#627a9d', '#576c43', '#8580b1', '#67bdaa',
  // Row 2: Chromatic primaries & secondaries
  '#d67e2c', '#505ba6', '#c15a63', '#5e3c6c', '#9dbc40', '#e0a32e',
  // Row 3: Saturated RGBCMY
  '#383d96', '#469449', '#af363c', '#e7c71f', '#bb5695', '#0885a1',
  // Row 4: 6-step Neutral Grayscale (White -> Black) for WB & ISO noise inspection
  '#f3f3f2', '#c8c8c8', '#a0a0a0', '#7a7a79', '#555555', '#343434',
];

/** HDR Background Bokeh Fairy Lights layout */
const BOKEH_BULBS: Array<{
  pos: [number, number, number];
  color: string;
  intensity: number;
  radius: number;
}> = [
  { pos: [-2.4, 2.25, 14.2], color: '#ffb74d', intensity: 9.5, radius: 0.075 },
  { pos: [-1.85, 1.95, 14.5], color: '#ff8a65', intensity: 8.5, radius: 0.065 },
  { pos: [-1.3, 2.35, 14.8], color: '#4fc3f7', intensity: 9.0, radius: 0.075 },
  { pos: [-0.75, 1.75, 14.3], color: '#ffd54f', intensity: 10.5, radius: 0.07 },
  { pos: [-0.25, 2.2, 14.7], color: '#f06292', intensity: 8.5, radius: 0.07 },
  { pos: [0.3, 1.88, 14.4], color: '#fff176', intensity: 11.0, radius: 0.075 },
  { pos: [0.85, 2.32, 14.9], color: '#4dd0e1', intensity: 9.0, radius: 0.07 },
  { pos: [1.4, 1.78, 14.3], color: '#ffb74d', intensity: 9.5, radius: 0.07 },
  { pos: [1.95, 2.15, 14.6], color: '#ba68c8', intensity: 8.5, radius: 0.075 },
  { pos: [2.45, 1.9, 14.4], color: '#ffd54f', intensity: 9.5, radius: 0.065 },
  // Lower string
  { pos: [-2.1, 1.25, 14.6], color: '#4dd0e1', intensity: 8.5, radius: 0.06 },
  { pos: [-1.45, 1.1, 14.2], color: '#ffb74d', intensity: 9.5, radius: 0.065 },
  { pos: [-0.9, 1.35, 14.9], color: '#ff8a65', intensity: 8.5, radius: 0.065 },
  { pos: [-0.35, 1.05, 14.5], color: '#81c784', intensity: 8.0, radius: 0.06 },
  { pos: [0.2, 1.32, 14.8], color: '#ffd54f', intensity: 10.0, radius: 0.065 },
  { pos: [0.75, 1.08, 14.3], color: '#f06292', intensity: 8.5, radius: 0.06 },
  { pos: [1.3, 1.38, 14.7], color: '#4fc3f7', intensity: 9.0, radius: 0.065 },
  { pos: [1.85, 1.15, 14.5], color: '#ffb74d', intensity: 9.5, radius: 0.065 },
];

/**
 * Custom Pinwheel Rotor with Analytical Polar Shutter-Time Integral Shader:
 * - In Observer/Lateral view (sweep = 0): crisp rotating 6-blade pinwheel at 1.5 rev/s.
 * - In Virtual Camera Photo pass (sweep = 2π * 1.5 * shutterSpeed): integrates angular motion
 *   over the exact shutter interval, producing realistic fan-shaped motion trails at 60 FPS!
 */
const SpinningPinwheelRotor: React.FC = () => {
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uAngle: { value: 0 },
      uSweepRad: { value: 0 },
    }),
    []
  );

  useFrame(({ clock }) => {
    if (materialRef.current) {
      materialRef.current.uniforms.uAngle.value =
        clock.getElapsedTime() * PINWHEEL_RPS * Math.PI * 2;
    }
  });

  const vertexShader = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uAngle;
    uniform float uSweepRad;
    varying vec2 vUv;

    #define PI 3.14159265359
    #define TWO_PI 6.28318530718

    vec3 bladePalette(int idx) {
      if (idx == 0) return vec3(0.95, 0.24, 0.34); // Coral Red
      if (idx == 1) return vec3(0.98, 0.62, 0.11); // Warm Amber
      if (idx == 2) return vec3(0.12, 0.78, 0.48); // Emerald
      if (idx == 3) return vec3(0.14, 0.68, 0.94); // Sky Cyan
      if (idx == 4) return vec3(0.42, 0.36, 0.95); // Indigo
      return vec3(0.88, 0.28, 0.78);               // Magenta
    }

    // Evaluates pinwheel color & alpha at polar coordinates (r in [0..1], theta)
    vec4 samplePinwheel(float r, float theta) {
      if (r > 0.98) return vec4(0.0);
      // Center metallic hub cap
      if (r < 0.13) {
        float hubShade = 0.88 - r * 1.4;
        return vec4(vec3(hubShade), 1.0);
      }
      // Subtle outer ring frame so diameter remains faintly readable
      float a = mod(theta, TWO_PI);
      if (a < 0.0) a += TWO_PI;

      // Slight aerodynamic curve along radius
      float curvedA = mod(a + r * 0.42, TWO_PI);
      float sectorSize = TWO_PI / 6.0;
      int bladeIdx = int(floor(curvedA / sectorSize));
      float localAngle = mod(curvedA, sectorSize) / sectorSize; // [0..1] inside sector

      // Each blade occupies 64% of its 60-degree sector, leaving 36% air gap!
      float bladeFill = smoothstep(0.02, 0.05, localAngle) * (1.0 - smoothstep(0.61, 0.65, localAngle));
      // Taper slightly near outer tip
      float radialMask = smoothstep(0.98, 0.93, r);
      float alpha = bladeFill * radialMask;
      if (alpha < 0.005) return vec4(0.0);

      vec3 baseCol = bladePalette(bladeIdx);
      // 3D vane ridge shading + radial gradient
      float ridge = 0.78 + 0.32 * sin(localAngle * 4.5);
      vec3 litCol = baseCol * ridge * (0.85 + 0.2 * r);
      // White decorative stripe at r ~ 0.72
      float stripe = smoothstep(0.03, 0.008, abs(r - 0.72));
      litCol = mix(litCol, vec3(0.97), stripe * 0.65);

      return vec4(litCol, alpha);
    }

    void main() {
      vec2 p = (vUv - 0.5) * 2.0;
      float r = length(p);
      if (r > 1.0) discard;

      float theta = atan(p.y, p.x);

      // Integrate across shutter exposure sweep angle
      float sweep = clamp(uSweepRad, 0.0, TWO_PI * 1.25);
      vec4 accum = vec4(0.0);

      if (sweep < 0.012) {
        accum = samplePinwheel(r, theta - uAngle);
      } else {
        const int SAMPLES = 28;
        float weightSum = 0.0;
        for (int i = 0; i < SAMPLES; i++) {
          float frac = float(i) / float(SAMPLES - 1);
          float sampleTheta = theta - (uAngle - frac * sweep);
          vec4 s = samplePinwheel(r, sampleTheta);
          // Premultiply alpha for physically accurate light accumulation!
          accum.rgb += s.rgb * s.a;
          accum.a += s.a;
          weightSum += 1.0;
        }
        accum /= weightSum;
        if (accum.a > 0.001) {
          accum.rgb /= accum.a;
        }
      }

      if (accum.a < 0.015) discard;
      gl_FragColor = accum;
    }
  `;

  return (
    <mesh
      position={[0, 0, 0.03]}
      onBeforeRender={() => {
        if (!materialRef.current) return;
        materialRef.current.uniforms.uSweepRad.value = pinwheelRenderBridge.isPhotoPass
          ? pinwheelRenderBridge.shutterSweepRad
          : 0.0;
      }}
    >
      <circleGeometry args={[0.46, 64]} />
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        transparent
        side={THREE.DoubleSide}
        depthWrite
      />
    </mesh>
  );
};

export const StudioScene: React.FC = () => {
  const focusOnWorldZ = useCameraStore((s) => s.focusOnWorldZ);

  // Studio floor subtle distance grid texture
  const floorGridTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#181c24';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const pos = (512 / 4) * i;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, 512);
      ctx.moveTo(0, pos);
      ctx.lineTo(512, pos);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 24);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  return (
    <group name="studio-photographed-scene">
      {/* Neutral 5500K Daylight Studio Illumination */}
      <hemisphereLight args={['#f8fafc', '#1e293b', 0.85]} />
      <directionalLight
        position={[-4.5, 7.5, 1.5]}
        intensity={2.1}
        color="#fffdf8"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <directionalLight position={[5.0, 4.0, 6.0]} intensity={0.75} color="#e2e8f0" />

      {/* Studio Floor & Twilight Backdrop */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 9.5]} receiveShadow>
        <planeGeometry args={[16, 24]} />
        <meshStandardMaterial map={floorGridTexture} roughness={0.85} metalness={0.08} />
      </mesh>

      {/* Distant dark backdrop wall & subtle horizon mountains at Z = 18.5m */}
      <mesh position={[0, 5.5, 19.0]}>
        <planeGeometry args={[26, 14]} />
        <meshStandardMaterial color="#0d111a" roughness={0.95} />
      </mesh>
      <mesh position={[-3.2, 1.4, 17.5]}>
        <coneGeometry args={[3.4, 2.8, 5]} />
        <meshStandardMaterial color="#151c2c" roughness={0.9} />
      </mesh>
      <mesh position={[2.8, 1.8, 18.0]}>
        <coneGeometry args={[4.2, 3.6, 5]} />
        <meshStandardMaterial color="#121826" roughness={0.9} />
      </mesh>

      {/* ===================================================================== */}
      {/* LAYER 1 (Z = 3.3m, X = -0.28m): Foreground Vintage Lamp & Potted Plant */}
      {/* ===================================================================== */}
      <group
        position={[-0.28, 0, 3.3]}
        onClick={(e) => {
          if (e.button !== 0 || e.delta > 4) return;
          e.stopPropagation();
          focusOnWorldZ(3.3);
        }}
      >
        {/* Cantilever Studio Prop Table (post anchored outside camera rail at X = -0.48m) */}
        <mesh position={[-0.2, 0.02, 0]} receiveShadow>
          <cylinderGeometry args={[0.14, 0.16, 0.04, 24]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.45} />
        </mesh>
        <mesh position={[-0.2, 0.4, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.026, 0.76, 16]} />
          <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.25, 0.23, 0.045, 32]} />
          <meshStandardMaterial color="#8d5b3c" roughness={0.55} />
        </mesh>

        {/* Terracotta Pot + Lush Layered Foliage */}
        <group position={[-0.08, 0.805, 0.03]}>
          <mesh position={[0, 0.1, 0]} castShadow>
            <cylinderGeometry args={[0.105, 0.075, 0.2, 24]} />
            <meshStandardMaterial color="#c86446" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.25, 0]} castShadow>
            <dodecahedronGeometry args={[0.125, 1]} />
            <meshStandardMaterial color="#2e8b57" roughness={0.5} />
          </mesh>
          <mesh position={[-0.07, 0.31, 0.03]} castShadow>
            <dodecahedronGeometry args={[0.095, 1]} />
            <meshStandardMaterial color="#3cb371" roughness={0.45} />
          </mesh>
          <mesh position={[0.07, 0.3, -0.02]} castShadow>
            <dodecahedronGeometry args={[0.09, 1]} />
            <meshStandardMaterial color="#228b22" roughness={0.5} />
          </mesh>
        </group>

        {/* Warm Brass Vintage Desk Lamp */}
        <group position={[0.1, 0.805, -0.03]}>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.065, 0.075, 0.04, 24]} />
            <meshStandardMaterial color="#d4af37" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.17, 0]}>
            <cylinderGeometry args={[0.013, 0.013, 0.28, 12]} />
            <meshStandardMaterial color="#d4af37" metalness={0.7} roughness={0.3} />
          </mesh>
          {/* Lamp Shade */}
          <mesh position={[0, 0.33, 0]}>
            <coneGeometry args={[0.11, 0.14, 24, 1, true]} />
            <meshStandardMaterial
              color="#f59e0b"
              emissive="#d97706"
              emissiveIntensity={1.2}
              roughness={0.4}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* HDR Warm Glowing Bulb */}
          <mesh position={[0, 0.28, 0]}>
            <sphereGeometry args={[0.044, 16, 16]} />
            <meshStandardMaterial
              color="#fff7ed"
              emissive="#ffb74d"
              emissiveIntensity={5.5}
            />
          </mesh>
        </group>
      </group>

      {/* ===================================================================== */}
      {/* LAYER 2 (Z = 5.0m): Main Sculpture Subject & 24-Patch ColorChecker    */}
      {/* ===================================================================== */}
      <group
        position={[-0.12, 0, 5.0]}
        onClick={(e) => {
          if (e.button !== 0 || e.delta > 4) return;
          e.stopPropagation();
          focusOnWorldZ(5.0);
        }}
      >
        {/* Fluted Museum Pedestal */}
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.46, 0.9, 0.46]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.92, 0]} castShadow>
          <boxGeometry args={[0.54, 0.05, 0.54]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.4} />
        </mesh>

        {/* Classical-Geometric Art Sculpture (centered near lens Y = 1.25m) */}
        <group position={[0, 0.95, 0]}>
          {/* Ivory bust base & torso */}
          <mesh position={[0, 0.18, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.18, 0.36, 32]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.32} />
          </mesh>
          {/* Sculpted head sphere with high-contrast equatorial ring */}
          <mesh position={[0, 0.52, 0]} castShadow>
            <sphereGeometry args={[0.15, 32, 32]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.25} />
          </mesh>
          {/* Precision Brushed Gold Gimbal Rings (great for judging exact focus sharpness!) */}
          <mesh position={[0, 0.52, 0]} rotation={[0.45, 0.3, 0]} castShadow>
            <torusGeometry args={[0.23, 0.018, 20, 64]} />
            <meshStandardMaterial color="#eab308" metalness={0.78} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.52, 0]} rotation={[-0.5, -0.4, 0.2]} castShadow>
            <torusGeometry args={[0.28, 0.012, 16, 64]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.55} roughness={0.25} />
          </mesh>
          {/* Top crown polyhedron */}
          <mesh position={[0, 0.84, 0]} rotation={[0.4, 0.6, 0]} castShadow>
            <octahedronGeometry args={[0.075, 0]} />
            <meshStandardMaterial color="#f43f5e" roughness={0.3} metalness={0.2} />
          </mesh>
        </group>

        {/* Standard 24-Patch ColorChecker Chart Stand (raised slightly so foreground plant never occludes it) */}
        <group position={[-0.48, 1.42, 0.02]} rotation={[0, -0.06, 0]}>
          {/* Matte black ColorChecker frame (0.40m x 0.29m) */}
          <mesh castShadow>
            <boxGeometry args={[0.4, 0.29, 0.02]} />
            <meshStandardMaterial color="#171717" roughness={0.85} />
          </mesh>
          {/* Stand pole */}
          <mesh position={[0, -0.78, 0]}>
            <cylinderGeometry args={[0.015, 0.015, 1.3, 12]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
          </mesh>
          {/* 4 rows x 6 cols = 24 Color Patches facing -Z (directly toward the camera!) */}
          {COLOR_CHECKER_HEX.map((hex, idx) => {
            const row = Math.floor(idx / 6);
            const col = idx % 6;
            // Facing -Z (camera view): left-to-right in photo is +X to -X
            const px = 0.15 - col * 0.06;
            const py = 0.095 - row * 0.063;
            return (
              <mesh
                key={idx}
                position={[px, py, -0.013]}
                rotation={[0, Math.PI, 0]}
              >
                <planeGeometry args={[0.052, 0.054]} />
                <meshStandardMaterial
                  color={hex}
                  roughness={0.68}
                  metalness={0.0}
                  side={THREE.DoubleSide}
                />
              </mesh>
            );
          })}
        </group>
      </group>

      {/* ===================================================================== */}
      {/* LAYER 3 (Z = 5.35m, X = +0.62m): Constant-Speed Spinning Pinwheel     */}
      {/* ===================================================================== */}
      <group
        position={[0.62, 0, 5.35]}
        onClick={(e) => {
          if (e.button !== 0 || e.delta > 4) return;
          e.stopPropagation();
          focusOnWorldZ(5.35);
        }}
      >
        {/* Heavy Base & Stand Pole */}
        <mesh position={[0, 0.03, 0]} receiveShadow>
          <cylinderGeometry args={[0.18, 0.2, 0.06, 24]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.68, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 1.32, 16]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.65} roughness={0.3} />
        </mesh>
        {/* Axle Housing at Y = 1.32m */}
        <group position={[0, 1.32, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 0.08, 20]} />
            <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.3} />
          </mesh>
          <SpinningPinwheelRotor />
        </group>
      </group>

      {/* ===================================================================== */}
      {/* LAYER 4 (Z = 8.5m): Midground Classical Stone Archway & Columns       */}
      {/* ===================================================================== */}
      <group
        position={[0, 0, 8.5]}
        onClick={(e) => {
          if (e.button !== 0 || e.delta > 4) return;
          e.stopPropagation();
          focusOnWorldZ(8.5);
        }}
      >
        {/* Left & Right Classical Pillars */}
        {[-1.35, 1.35].map((px) => (
          <group key={px} position={[px, 0, 0]}>
            <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.52, 0.28, 0.52]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.65} />
            </mesh>
            <mesh position={[0, 1.25, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.19, 0.22, 1.95, 24]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.55} />
            </mesh>
            <mesh position={[0, 2.28, 0]} castShadow>
              <boxGeometry args={[0.54, 0.18, 0.54]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
            </mesh>
          </group>
        ))}

        {/* Top Architrave Beam & Decorative Arch Ring */}
        <mesh position={[0, 2.52, 0]} castShadow>
          <boxGeometry args={[3.45, 0.32, 0.56]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.55} />
        </mesh>
        {/* Warm Architectural Sconces on Columns */}
        {[-1.35, 1.35].map((px) => (
          <mesh key={`sconce-${px}`} position={[px, 1.65, -0.24]}>
            <sphereGeometry args={[0.065, 16, 16]} />
            <meshStandardMaterial
              color="#fef3c7"
              emissive="#f59e0b"
              emissiveIntensity={4.0}
            />
          </mesh>
        ))}

        {/* Secondary Recessed Trees / Pines at Z = 9.3m */}
        {[-2.15, 2.15].map((tx) => (
          <group key={`tree-${tx}`} position={[tx, 0, 0.8]}>
            <mesh position={[0, 0.45, 0]}>
              <cylinderGeometry args={[0.09, 0.12, 0.9, 12]} />
              <meshStandardMaterial color="#5c4033" roughness={0.8} />
            </mesh>
            <mesh position={[0, 1.35, 0]}>
              <coneGeometry args={[0.58, 1.35, 16]} />
              <meshStandardMaterial color="#1e5631" roughness={0.7} />
            </mesh>
            <mesh position={[0, 2.05, 0]}>
              <coneGeometry args={[0.44, 1.1, 16]} />
              <meshStandardMaterial color="#2d6a4f" roughness={0.65} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ===================================================================== */}
      {/* LAYER 5 (Z = 14.5m): Far Background HDR Bokeh Fairy Lights            */}
      {/* ===================================================================== */}
      <group
        onClick={(e) => {
          if (e.button !== 0 || e.delta > 4) return;
          e.stopPropagation();
          focusOnWorldZ(14.5);
        }}
      >
        {/* Support Posts for Fairy Light Garland */}
        {[-2.7, 2.7].map((bx) => (
          <mesh key={`post-${bx}`} position={[bx, 1.35, 14.5]}>
            <cylinderGeometry args={[0.05, 0.06, 2.7, 12]} />
            <meshStandardMaterial color="#334155" roughness={0.7} />
          </mesh>
        ))}

        {BOKEH_BULBS.map((bulb, index) => (
          <mesh key={index} position={bulb.pos}>
            <sphereGeometry args={[bulb.radius, 20, 20]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive={bulb.color}
              emissiveIntensity={bulb.intensity}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
};
