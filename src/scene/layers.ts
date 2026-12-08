import * as THREE from 'three';

/** Layer 0: Photographed 3D Studio Scene (visible to Virtual Camera, Observer View, and Lateral View) */
export const LAYER_SCENE = 0;

/** Layer 1: 3D Virtual Camera Model, Dolly Rail & 3D Frustum (visible to Observer View & Lateral View ONLY) */
export const LAYER_CAMERA_RIG = 1;

/** Layer 2: Lateral Orthographic DoF Bands, Focus Plane Line & Metric Ruler (visible to Lateral View ONLY) */
export const LAYER_LATERAL_OVERLAY = 2;

/** Recursively assigns an Object3D and all its descendants to a single Three.js layer */
export function assignLayerRecursive(root: THREE.Object3D | null, layer: number): void {
  if (!root) return;
  root.traverse((child) => {
    child.layers.set(layer);
  });
}

/** Shared mutable uniform bridge so Virtual Camera pass applies shutter motion blur while Observer pass stays sharp */
export const pinwheelRenderBridge = {
  isPhotoPass: false,
  shutterSweepRad: 0,
};
