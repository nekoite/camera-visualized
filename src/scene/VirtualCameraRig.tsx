import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ThreeEvent, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import {
  CAMERA_LENS_Y,
  CAMERA_RAIL_MAX_Z,
  CAMERA_RAIL_MIN_Z,
} from '../data/sceneObjects';
import { getActiveSensorSpec, useCameraStore } from '../store/useCameraStore';
import { assignLayerRecursive, LAYER_CAMERA_RIG } from './layers';

interface VirtualCameraRigProps {
  /** Reference to the active observer/lateral viewing camera for accurate drag raycasting */
  viewCameraRef: React.MutableRefObject<THREE.Camera | null>;
  /** Viewport DOM element used by the 3D/Lateral view so pointer NDC maps accurately even in PiP */
  viewDomRef: React.MutableRefObject<HTMLDivElement | null>;
  onDragStateChange?: (dragging: boolean) => void;
}

export const VirtualCameraRig: React.FC<VirtualCameraRigProps> = ({
  viewCameraRef,
  viewDomRef,
  onDragStateChange,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const { invalidate } = useThree();

  const cameraZ = useCameraStore((s) => s.cameraZ);
  const focalLengthMm = useCameraStore((s) => s.focalLengthMm);
  const aperture = useCameraStore((s) => s.aperture);
  const focusDistanceM = useCameraStore((s) => s.focusDistanceM);
  const sensorFormat = useCameraStore((s) => s.sensorFormat);
  const showFrustum = useCameraStore((s) => s.showFrustum);
  const sceneViewMode = useCameraStore((s) => s.sceneViewMode);
  const setCameraZ = useCameraStore((s) => s.setCameraZ);

  const sensor = getActiveSensorSpec({ sensorFormat });

  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragOffsetZRef = useRef(0);

  // Assign entire rig & rail hierarchy to LAYER_CAMERA_RIG (1) so Virtual Photo Camera (Layer 0) never sees itself
  useLayoutEffect(() => {
    assignLayerRecursive(rootRef.current, LAYER_CAMERA_RIG);
  });

  useEffect(() => {
    document.body.style.cursor = dragging ? 'grabbing' : hovered ? 'grab' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [dragging, hovered]);

  // Compute Z coordinate along rail from pointer clientX/clientY
  const projectPointerToRailZ = (clientX: number, clientY: number): number | null => {
    const cam = viewCameraRef.current;
    const dom = viewDomRef.current;
    if (!cam || !dom) return null;

    const rect = dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), cam);

    // Plane containing the entire Z-axis line (0, CAMERA_LENS_Y, z) facing the viewing camera
    const camPos = new THREE.Vector3();
    cam.getWorldPosition(camPos);
    const normalXY = new THREE.Vector3(camPos.x, camPos.y - CAMERA_LENS_Y, 0);
    if (normalXY.lengthSq() < 1e-4) {
      normalXY.set(0, 1, 0);
    } else {
      normalXY.normalize();
    }

    const railOrigin = new THREE.Vector3(0, CAMERA_LENS_Y, 0);
    const dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(normalXY, railOrigin);
    const hitPoint = new THREE.Vector3();
    const hit = raycaster.ray.intersectPlane(dragPlane, hitPoint);
    return hit ? hitPoint.z : null;
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    // Only Left-Click (button 0) drags the camera rig; Right-Click is reserved for panning the screen
    if (e.button !== 0) return;
    e.stopPropagation();
    const hitZ = projectPointerToRailZ(e.nativeEvent.clientX, e.nativeEvent.clientY);
    dragOffsetZRef.current = hitZ !== null ? hitZ - cameraZ : 0;
    setDragging(true);
    onDragStateChange?.(true);

    const onMove = (ev: PointerEvent) => {
      const z = projectPointerToRailZ(ev.clientX, ev.clientY);
      if (z !== null) {
        setCameraZ(z - dragOffsetZRef.current);
        invalidate();
      }
    };

    const onUp = () => {
      setDragging(false);
      onDragStateChange?.(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Lens physical proportions driven by focalLengthMm (14..200mm) and aperture (1.4..22)
  const zoomNorm = (focalLengthMm - 14) / (200 - 14);
  const barrelLength = 0.14 + zoomNorm * 0.24; // 0.14m (wide) -> 0.38m (200mm tele)
  const maxIrisRadius = 0.056;
  // Visual aperture opening proportional to relative pupil 1/N (clamped smoothly)
  const irisOpenRadius = Math.max(
    0.008,
    Math.min(maxIrisRadius, (1.4 / aperture) * maxIrisRadius * 0.92 + 0.006)
  );

  // Sensor visual indicator scaled (1mm -> 0.0045m on rear plate so 36x24mm = 0.162m x 0.108m)
  const sensorVisW = sensor.widthMm * 0.0042;
  const sensorVisH = sensor.heightMm * 0.0042;

  // 3D FOV Frustum geometry out to focus plane s
  const frustumData = useMemo(() => {
    const s = Math.min(focusDistanceM, 14.0);
    const halfW = (s * (sensor.widthMm / focalLengthMm)) / 2;
    const halfH = (s * (sensor.heightMm / focalLengthMm)) / 2;

    const origin: [number, number, number] = [0, 0, 0];
    const tl: [number, number, number] = [halfW, halfH, s];
    const tr: [number, number, number] = [-halfW, halfH, s];
    const br: [number, number, number] = [-halfW, -halfH, s];
    const bl: [number, number, number] = [halfW, -halfH, s];

    return { origin, tl, tr, br, bl };
  }, [focusDistanceM, sensor.widthMm, sensor.heightMm, focalLengthMm]);

  const railLength = CAMERA_RAIL_MAX_Z - CAMERA_RAIL_MIN_Z + 0.6;
  const railCenterZ = (CAMERA_RAIL_MAX_Z + CAMERA_RAIL_MIN_Z) / 2;

  const tiePositions = useMemo(() => {
    const arr: number[] = [];
    for (let z = CAMERA_RAIL_MIN_Z - 0.2; z <= CAMERA_RAIL_MAX_Z + 0.25; z += 0.3) {
      arr.push(Number(z.toFixed(2)));
    }
    return arr;
  }, []);

  return (
    <group ref={rootRef} name="virtual-camera-rig-layer">
      {/* ================================================================= */}
      {/* Fixed Single-Axis Optical Dolly Rail along Z-axis (X = 0)         */}
      {/* ================================================================= */}
      <group position={[0, 0, 0]}>
        {/* Left & Right Steel Tracks */}
        {[-0.17, 0.17].map((rx) => (
          <mesh key={rx} position={[rx, 0.03, railCenterZ]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.018, railLength, 16]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
          </mesh>
        ))}
        {/* Cross Sleepers */}
        {tiePositions.map((tz) => (
          <mesh key={tz} position={[0, 0.014, tz]}>
            <boxGeometry args={[0.44, 0.024, 0.045]} />
            <meshStandardMaterial color="#334155" metalness={0.4} roughness={0.6} />
          </mesh>
        ))}
        {/* Glowing Center Optical Axis Line on Floor */}
        <mesh position={[0, 0.006, 8.5]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.025, 18.0]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.35} />
        </mesh>
      </group>

      {/* ================================================================= */}
      {/* Draggable Camera Dolly Cart & 3D Camera Model at Z = cameraZ      */}
      {/* ================================================================= */}
      <group
        position={[0, 0, cameraZ]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
        onPointerDown={handlePointerDown}
      >
        {/* Invisible Expanded Hitbox for effortless grabbing in both 3D & Lateral views */}
        <mesh position={[0, CAMERA_LENS_Y * 0.65, -0.05]}>
          <boxGeometry args={[1.2, 1.6, 0.78]} />
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Rolling Dolly Base Plate */}
        <mesh position={[0, 0.06, -0.08]}>
          <boxGeometry args={[0.46, 0.05, 0.44]} />
          <meshStandardMaterial
            color={dragging || hovered ? '#0ea5e9' : '#1e293b'}
            metalness={0.6}
            roughness={0.35}
          />
        </mesh>

        {/* Forward / Backward Rail Direction Arrows on Dolly Base */}
        <mesh position={[0, 0.09, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.055, 0.11, 12]} />
          <meshBasicMaterial color={dragging || hovered ? '#38bdf8' : '#64748b'} />
        </mesh>
        <mesh position={[0, 0.09, -0.36]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.055, 0.11, 12]} />
          <meshBasicMaterial color={dragging || hovered ? '#38bdf8' : '#64748b'} />
        </mesh>

        {/* Telescoping Center Pedestal Column */}
        <mesh position={[0, CAMERA_LENS_Y / 2, -0.11]}>
          <cylinderGeometry args={[0.036, 0.048, CAMERA_LENS_Y - 0.1, 20]} />
          <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.28} />
        </mesh>

        {/* =============================================================== */}
        {/* 3D Camera Body & Dynamic Optical Assembly (Nodal Z = 0 local)   */}
        {/* =============================================================== */}
        <group position={[0, CAMERA_LENS_Y, 0]}>
          {/* Main Magnesium Camera Body (positioned slightly behind nodal plane Z = -0.11) */}
          <mesh position={[0, 0, -0.12]}>
            <boxGeometry args={[0.3, 0.21, 0.13]} />
            <meshStandardMaterial
              color={hovered || dragging ? '#334155' : '#1e2430'}
              metalness={0.5}
              roughness={0.42}
            />
          </mesh>

          {/* Top EVF Prism Hump */}
          <mesh position={[0, 0.13, -0.12]}>
            <boxGeometry args={[0.13, 0.065, 0.12]} />
            <meshStandardMaterial color="#181c24" metalness={0.5} roughness={0.4} />
          </mesh>

          {/* Ergonomic Right-Hand Grip (+X is camera-left when facing +Z, so grip at -X) */}
          <mesh position={[-0.14, -0.005, -0.09]}>
            <boxGeometry args={[0.06, 0.2, 0.12]} />
            <meshStandardMaterial color="#0f1319" roughness={0.8} />
          </mesh>

          {/* Shutter Release Red Accent Button */}
          <mesh position={[-0.13, 0.115, -0.07]}>
            <cylinderGeometry args={[0.018, 0.018, 0.02, 16]} />
            <meshStandardMaterial color="#ef4444" metalness={0.6} roughness={0.3} />
          </mesh>

          {/* Dynamic Glowing Sensor Format Cutaway Frame on Rear of Body */}
          <mesh position={[0, 0, -0.188]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[sensorVisW, sensorVisH]} />
            <meshBasicMaterial color="#f59e0b" transparent opacity={0.85} />
          </mesh>
          {/* Full-frame reference outline on rear so user sees crop factor shrink visually! */}
          <Line
            points={[
              [-36 * 0.0021, -24 * 0.0021, -0.189],
              [36 * 0.0021, -24 * 0.0021, -0.189],
              [36 * 0.0021, 24 * 0.0021, -0.189],
              [-36 * 0.0021, 24 * 0.0021, -0.189],
              [-36 * 0.0021, -24 * 0.0021, -0.189],
            ]}
            color="#94a3b8"
            lineWidth={1.2}
          />

          {/* Lens Mount Ring */}
          <mesh position={[0, 0, -0.045]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.082, 0.082, 0.025, 32]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
          </mesh>

          {/* Dynamic Zooming Outer & Inner Lens Barrel extending toward +Z */}
          <mesh
            position={[0, 0, barrelLength * 0.45 - 0.03]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.074, 0.078, barrelLength, 32]} />
            <meshStandardMaterial
              color={focalLengthMm >= 70 ? '#e2e8f0' : '#1e293b'}
              metalness={0.45}
              roughness={0.38}
            />
          </mesh>

          {/* Red Pro Lens Accent Ring near Front Element */}
          <mesh
            position={[0, 0, barrelLength * 0.95 - 0.035]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <torusGeometry args={[0.0745, 0.0045, 12, 40]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>

          {/* Visible Aperture Iris Diaphragm Blades & Glass Element at Front of Lens */}
          <group position={[0, 0, barrelLength * 0.95 - 0.028]}>
            {/* Dark Iris Diaphragm Ring whose inner radius = irisOpenRadius */}
            <mesh>
              <ringGeometry args={[irisOpenRadius, 0.071, 9]} />
              <meshStandardMaterial
                color="#0f172a"
                roughness={0.7}
                metalness={0.3}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Cyan Coated Optical Entrance Pupil */}
            <mesh position={[0, 0, -0.002]}>
              <circleGeometry args={[irisOpenRadius, 24]} />
              <meshBasicMaterial
                color="#38bdf8"
                transparent
                opacity={0.42}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>

          {/* ============================================================= */}
          {/* 3D FOV Frustum Pyramid & Focus Plane Frame (Observer View)    */}
          {/* ============================================================= */}
          {showFrustum && sceneViewMode === 'observer' && (
            <group>
              {/* 4 Corner FOV Rays from Nodal Point (0,0,0) to Focus Plane */}
              <Line
                points={[frustumData.origin, frustumData.tl]}
                color="#38bdf8"
                lineWidth={1.2}
                transparent
                opacity={0.45}
              />
              <Line
                points={[frustumData.origin, frustumData.tr]}
                color="#38bdf8"
                lineWidth={1.2}
                transparent
                opacity={0.45}
              />
              <Line
                points={[frustumData.origin, frustumData.br]}
                color="#38bdf8"
                lineWidth={1.2}
                transparent
                opacity={0.45}
              />
              <Line
                points={[frustumData.origin, frustumData.bl]}
                color="#38bdf8"
                lineWidth={1.2}
                transparent
                opacity={0.45}
              />
              {/* Focus Plane Framing Rectangle at distance s */}
              <Line
                points={[
                  frustumData.tl,
                  frustumData.tr,
                  frustumData.br,
                  frustumData.bl,
                  frustumData.tl,
                ]}
                color="#10b981"
                lineWidth={2}
                transparent
                opacity={0.8}
              />
            </group>
          )}
        </group>
      </group>
    </group>
  );
};
