import { create } from 'zustand';
import { SENSOR_FORMATS, SensorFormatId } from '../data/sensorFormats';
import { getMinFocusDistanceM } from '../core/optics';
import {
  CAMERA_RAIL_MAX_Z,
  CAMERA_RAIL_MIN_Z,
  MAIN_SUBJECT_WORLD_Z,
} from '../data/sceneObjects';
import { CameraPreset } from '../data/presets';
import { ParameterTopicId } from '../data/tutorials';

export type SceneViewMode = 'observer' | 'lateral';
export type PanelTabId = 'controls' | 'formulas' | 'guide';

export interface CameraStoreState {
  // Optical & Exposure Parameters
  sensorFormat: SensorFormatId;
  focalLengthMm: number;
  aperture: number;
  shutterSpeedSec: number;
  iso: number;
  wbKelvin: number;
  /** Camera nodal plane Z position on the rail [0.0 .. 4.2m] */
  cameraZ: number;
  /** Focus distance s relative to camera lens principal plane (meters) */
  focusDistanceM: number;
  /** Keep focus distance automatically locked onto the main sculpture when moving camera */
  afContinuous: boolean;
  /** Exposure Lock Assist: keeps viewfinder display properly lit while showing true EV bias */
  aeLockAssist: boolean;
  /** Show 3D FOV frustum rays in Observer View */
  showFrustum: boolean;

  // Viewport & UI States
  sceneViewMode: SceneViewMode;
  /** false = Main shows 3D/Lateral & PiP shows Photo; true = Main shows Photo & PiP shows 3D/Lateral */
  isViewportSwapped: boolean;
  isPanelOpen: boolean;
  activeTab: PanelTabId;
  activeTopic: ParameterTopicId;
  activePresetId: string | null;

  // Actions
  setSensorFormat: (id: SensorFormatId) => void;
  setFocalLength: (mm: number) => void;
  setAperture: (fNumber: number) => void;
  setShutterSpeed: (sec: number) => void;
  setIso: (iso: number) => void;
  setWbKelvin: (kelvin: number) => void;
  setCameraZ: (z: number) => void;
  nudgeCameraZ: (deltaZ: number) => void;
  setFocusDistance: (distanceM: number) => void;
  focusOnWorldZ: (worldZ: number) => void;
  focusOnMainSubject: () => void;
  setAfContinuous: (enabled: boolean) => void;
  setAeLockAssist: (enabled: boolean) => void;
  setShowFrustum: (show: boolean) => void;
  setSceneViewMode: (mode: SceneViewMode) => void;
  toggleViewportSwap: () => void;
  setPanelOpen: (open: boolean) => void;
  togglePanel: () => void;
  setActiveTab: (tab: PanelTabId) => void;
  setActiveTopic: (topic: ParameterTopicId) => void;
  applyPreset: (preset: CameraPreset) => void;
  resetDefault: () => void;
}

const DEFAULT_STATE = {
  sensorFormat: 'full-frame' as SensorFormatId,
  focalLengthMm: 50,
  aperture: 2.8,
  shutterSpeedSec: 1 / 250,
  iso: 200,
  wbKelvin: 5500,
  cameraZ: 2.0,
  focusDistanceM: 3.0, // Focuses cleanly on Main Sculpture at Z = 5.0m (5.0 - 2.0 = 3.0m)
  afContinuous: false,
  aeLockAssist: true, // Default ON with badge so beginners can freely explore DoF without accidental black screen, toggleable in 1 click!
  showFrustum: true,
  sceneViewMode: 'observer' as SceneViewMode,
  isViewportSwapped: false,
  isPanelOpen: false,
  activeTab: 'controls' as PanelTabId,
  activeTopic: 'aperture' as ParameterTopicId,
  activePresetId: null as string | null,
};

export const useCameraStore = create<CameraStoreState>((set, get) => ({
  ...DEFAULT_STATE,

  setSensorFormat: (sensorFormat) =>
    set({
      sensorFormat,
      activeTopic: 'sensorFormat',
      activePresetId: null,
    }),

  setFocalLength: (mm) => {
    const clampedF = Math.max(14, Math.min(200, Math.round(mm)));
    const minFocus = getMinFocusDistanceM(clampedF);
    const currentFocus = get().focusDistanceM;
    set({
      focalLengthMm: clampedF,
      focusDistanceM: Math.max(minFocus, currentFocus),
      activeTopic: 'focalLength',
      activePresetId: null,
    });
  },

  setAperture: (fNumber) =>
    set({
      aperture: Math.max(1.4, Math.min(22, Number(fNumber.toFixed(1)))),
      activeTopic: 'aperture',
      activePresetId: null,
    }),

  setShutterSpeed: (sec) =>
    set({
      shutterSpeedSec: Math.max(1 / 4000, Math.min(2.0, sec)),
      activeTopic: 'shutterSpeed',
      activePresetId: null,
    }),

  setIso: (iso) =>
    set({
      iso: Math.max(100, Math.min(25600, Math.round(iso))),
      activeTopic: 'iso',
      activePresetId: null,
    }),

  setWbKelvin: (kelvin) =>
    set({
      wbKelvin: Math.max(2500, Math.min(10000, Math.round(kelvin / 50) * 50)),
      activeTopic: 'whiteBalance',
      activePresetId: null,
    }),

  setCameraZ: (z) => {
    const clampedZ = Math.max(
      CAMERA_RAIL_MIN_Z,
      Math.min(CAMERA_RAIL_MAX_Z, Number(z.toFixed(2)))
    );
    const state = get();
    const minFocus = getMinFocusDistanceM(state.focalLengthMm);
    const nextFocus = state.afContinuous
      ? Math.max(minFocus, Number((MAIN_SUBJECT_WORLD_Z - clampedZ).toFixed(2)))
      : state.focusDistanceM;
    set({
      cameraZ: clampedZ,
      focusDistanceM: nextFocus,
      activeTopic: 'cameraPosition',
      activePresetId: null,
    });
  },

  nudgeCameraZ: (deltaZ) => {
    get().setCameraZ(get().cameraZ + deltaZ);
  },

  setFocusDistance: (distanceM) => {
    const minFocus = getMinFocusDistanceM(get().focalLengthMm);
    const clamped = Math.max(minFocus, Math.min(25.0, Number(distanceM.toFixed(2))));
    set({
      focusDistanceM: clamped,
      afContinuous: false,
      activeTopic: 'focusDistance',
      activePresetId: null,
    });
  },

  focusOnWorldZ: (worldZ) => {
    const state = get();
    const minFocus = getMinFocusDistanceM(state.focalLengthMm);
    const dist = Math.max(minFocus, Number((worldZ - state.cameraZ).toFixed(2)));
    set({
      focusDistanceM: dist,
      activeTopic: 'focusDistance',
      activePresetId: null,
    });
  },

  focusOnMainSubject: () => {
    get().focusOnWorldZ(MAIN_SUBJECT_WORLD_Z);
  },

  setAfContinuous: (enabled) => {
    const state = get();
    const minFocus = getMinFocusDistanceM(state.focalLengthMm);
    set({
      afContinuous: enabled,
      focusDistanceM: enabled
        ? Math.max(minFocus, Number((MAIN_SUBJECT_WORLD_Z - state.cameraZ).toFixed(2)))
        : state.focusDistanceM,
    });
  },

  setAeLockAssist: (aeLockAssist) => set({ aeLockAssist }),

  setShowFrustum: (showFrustum) => set({ showFrustum }),

  setSceneViewMode: (sceneViewMode) => set({ sceneViewMode }),

  toggleViewportSwap: () =>
    set((s) => ({ isViewportSwapped: !s.isViewportSwapped })),

  setPanelOpen: (isPanelOpen) => set({ isPanelOpen }),

  togglePanel: () => set((s) => ({ isPanelOpen: !s.isPanelOpen })),

  setActiveTab: (activeTab) => set({ activeTab }),

  setActiveTopic: (activeTopic) => set({ activeTopic }),

  applyPreset: (preset) =>
    set({
      sensorFormat: preset.params.sensorFormat,
      focalLengthMm: preset.params.focalLengthMm,
      aperture: preset.params.aperture,
      shutterSpeedSec: preset.params.shutterSpeedSec,
      iso: preset.params.iso,
      wbKelvin: preset.params.wbKelvin,
      cameraZ: preset.params.cameraZ,
      focusDistanceM: preset.params.focusDistanceM,
      afContinuous: preset.params.afContinuous ?? false,
      activePresetId: preset.id,
    }),

  resetDefault: () =>
    set({
      ...DEFAULT_STATE,
      isPanelOpen: get().isPanelOpen,
      sceneViewMode: get().sceneViewMode,
      isViewportSwapped: get().isViewportSwapped,
    }),
}));

export function getActiveSensorSpec(state: Pick<CameraStoreState, 'sensorFormat'>) {
  return SENSOR_FORMATS[state.sensorFormat];
}
