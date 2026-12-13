import { DEFAULT_SAMPLE_KIND, type SampleKind } from './shoe-sample-catalog'; // Changed

export const PROJECT_VERSION = 1;
export const MAX_ASSET_BYTES = 15 * 1024 * 1024;
export const MAX_PROJECT_BYTES = 30 * 1024 * 1024;

export const PLANE_KEYS = ['side', 'medial', 'top', 'bottom', 'front', 'rear'] as const;
export type PlaneKey = typeof PLANE_KEYS[number];
export type StandardReferenceView = Exclude<PlaneKey, 'medial' | 'bottom'>;
export type ViewKey = 'iso' | PlaneKey;
export type Vec3 = [number, number, number];

// Changed: nominal sample adjustments are independent of imported model poses.
export interface SampleShape {
  length: number;
  ballWidthDelta: number;
  heelWidthDelta: number;
  toeHeightDelta: number;
  instepHeightDelta: number;
}

// Changed: controls and project validation share the same nominal mm limits.
export const SAMPLE_SHAPE_LIMITS = {
  length: [180, 330],
  ballWidthDelta: [-16, 24],
  heelWidthDelta: [-12, 18],
  toeHeightDelta: [-8, 20],
  instepHeightDelta: [-8, 20],
} as const satisfies Record<keyof SampleShape, readonly [number, number]>;

// Changed: section selection is saved independently of both model transforms.
export type SectionAxis = 'x' | 'y' | 'z';
export interface SectionSettings {
  enabled: boolean;
  axis: SectionAxis;
  percent: number;
}

export interface ImageAsset {
  name: string;
  dataUrl: string;
}

export interface PlaneState {
  imageWidthMm?: number;
  imageOffsetMm?: number;
  visible: boolean;
  flip: boolean;
  image: ImageAsset | null;
}

export interface ModelAsset {
  name: string;
  format: 'stl' | 'obj' | 'glb';
  dataUrl: string;
}

// Changed: the optional last layer has its own source, display, and transform.
export interface LastLayer {
  points?: import('./surface-points').SurfacePoint[];
  side?: 'right'|'left'|'unknown';
  enabled: boolean;
  model: ModelAsset | null;
  visible: boolean;
  opacity: number;
  wireframe: boolean;
  position: Vec3;
  rotation: Vec3;
  scale: number;
  units: 'mm' | 'cm' | 'm' | 'in';
  up: 'z' | 'y';
}

export interface SceneSettings {
  sampleKind: SampleKind; // Changed: stored selection; uploaded model retains priority.
  sampleShape: SampleShape; // Changed
  dimensions: Vec3;
  referenceCenter: Vec3 | null; // Changed: null keeps the original ground-based frame.
  section: SectionSettings; // Changed
  gap: number;
  imageOpacity: number;
  lastOpacity: number;
  grid: boolean;
  axes: boolean;
  bounds: boolean;
  wireframe: boolean;
  showLast: boolean;
  view: ViewKey;
  orthographic: boolean;
  modelPosition: Vec3;
  modelRotation: Vec3;
  modelScale: number;
  modelUnits: 'mm' | 'cm' | 'm' | 'in';
  modelUp: 'z' | 'y';
}

export interface LastProject {
  schema: 'last-studio';
  version: 1;
  title: string;
  savedAt?: string;
  settings: SceneSettings;
  planes: Record<PlaneKey, PlaneState>;
  model: ModelAsset | null;
  last: LastLayer; // Changed: a null model uses the demo only when enabled.
}

export interface ModelInfo {
  dimensions: Vec3;
  triangles: number;
  sample: boolean;
}

export const PLANE_LABELS: Record<PlaneKey, { name: string; axis: string; short: string }> = {
  side: { name: '외측', axis: 'XZ', short: 'LATERAL' },
  medial: { name: '내측', axis: 'XZ', short: 'MEDIAL' },
  top: { name: '윗면', axis: 'XY', short: 'TOP' },
  bottom: { name: '바닥면', axis: 'XY', short: 'BOTTOM' },
  front: { name: '정면', axis: 'YZ', short: 'FRONT' },
  rear: { name: '후면', axis: 'YZ', short: 'REAR' },
};

// Changed: new projects and earlier version-1 files retain the original sample.
export function createDefaultSampleShape(): SampleShape {
  return { length: 253, ballWidthDelta: 0, heelWidthDelta: 0, toeHeightDelta: 0, instepHeightDelta: 0 };
}

// Changed: fresh values also provide a lossless default for older version-1 files.
export function createDefaultLastLayer(): LastLayer {
  return {
    enabled: false, model: null, visible: true, opacity: 0.58, wireframe: false,
    position: [0, 0, 5], rotation: [0, 0, 0], scale: 1, units: 'mm', up: 'z',
  };
}

export function createDefaultProject(): LastProject {
  return {
    schema: 'last-studio', version: 1, title: 'SHOOB F240 형상 검토',
    settings: {
      sampleKind: DEFAULT_SAMPLE_KIND, // Changed
      sampleShape: createDefaultSampleShape(), // Changed
      dimensions: [253, 105.31, 79.4], referenceCenter: null, gap: 28, imageOpacity: 0.58,
      section: { enabled: false, axis: 'x', percent: 66.7 }, // Changed
      lastOpacity: 1, grid: true, axes: true, bounds: false,
      wireframe: false, showLast: true, view: 'iso', orthographic: false,
      modelPosition: [0, 0, 0], modelRotation: [0, 0, 0], modelScale: 1,
      modelUnits: 'mm', modelUp: 'z',
    },
    planes: {
      side: { visible: true, flip: false, image: null },
      medial: { visible: false, flip: false, image: null },
      bottom: { visible: false, flip: false, image: null },
      top: { visible: true, flip: false, image: null },
      front: { visible: true, flip: false, image: null },
      rear: { visible: false, flip: false, image: null },
    },
    model: null,
    last: createDefaultLastLayer(), // Changed
  };
}

export function projectFilename(title: string): string {
  return (title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim().slice(0, 90) || 'last-studio') + '.laststudio.json';
}
