'use client';

import { PointPanel } from '../components/point-panel';
import type { Probe } from '../lib/surface-points';
import { ImageGrading } from '../components/image-grading';
import { ImageCalibration } from '../components/image-calibration';
import { PhysicalSize } from '../components/physical-size';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, CSSProperties, ReactNode } from 'react';
import {
  Crosshair, Box, Camera, Check, CircleHelp, Copy, Download,
  Eye, EyeOff, FileJson, FlipHorizontal2, FolderOpen, Grid3X3, Image as ImageIcon,
  History, Layers, Link2, Loader2, Maximize2, Move, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Plus, RotateCcw, RotateCw, Ruler,
  Share2, Slice, Upload, X,
} from 'lucide-react';
import LastViewport from '@/components/last-viewport';
import ReferenceDimensions from '@/components/reference-dimensions';
import ReferenceCapturePanel from '@/components/reference-capture-panel'; // Changed
import SectionPanel from '@/components/section-panel'; // Changed
import DesignVersionsPanel, { type VersionComparison } from '@/components/design-versions-panel';
import type { SectionResult } from '@/lib/section-analysis';
import type { ReferenceCaptureFunction, ReferenceCaptureImage } from '@/lib/reference-capture-types'; // Changed
import {
  createDefaultProject, createDefaultLastLayer, createDefaultSampleShape, SAMPLE_SHAPE_LIMITS, MAX_PROJECT_BYTES, PLANE_KEYS, PLANE_LABELS, type LastProject, type LastLayer, type ModelInfo, type SampleShape,
  type PlaneKey, type SceneSettings, type Vec3, type ViewKey,
} from '@/lib/project';
import {
  downloadBlob, downloadProject, loadProjectSnapshot, readImageFile, readModelFile,
  readProjectFile, saveProjectSnapshot,
} from '@/lib/project-io';
import { loadDraft, saveDraft } from '@/lib/local-store';
import { createReferenceProject } from '@/lib/reference-preset';
import { REFERENCE_DIMENSIONS } from '@/lib/reference-data';
import { SHOE_SAMPLES, DEFAULT_SAMPLE_KIND } from '@/lib/shoe-sample-catalog';
import { estimateProjectBytes } from '@/lib/project-validation'; // Changed
import { applyCapturedReferences } from '@/lib/reference-registration'; // Changed
import { saveRestoreBackup } from '@/lib/design-versions';
import { compareProjects } from '@/lib/project-diff';
import { APP_NAME, APP_VERSION, STUDIO_NAME } from '@/lib/app-info'; // Changed

const SHOE_SAMPLE_NAME = '슈로프트 01-R';
const SHOE_SAMPLE_PATH = process.env.NEXT_PUBLIC_SHOELOFT_BETA_SHOE_PATH;
const LAST_SAMPLE_NAME = '슈로프트 LAST 01-R';
const LAST_SAMPLE_PATH = process.env.NEXT_PUBLIC_SHOELOFT_BETA_LAST_PATH;
const SAMPLE_FIT_POSITION: Vec3 = [-0.3, 0, 21.5];
const SAMPLE_FIT_ROTATION: Vec3 = [0, 3.1, 0];

async function loadBuiltInModel(path: string, name: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${name} 모델을 불러오지 못했습니다.`);
  const asset = await readModelFile(new File([await response.blob()], `${name}.stl`));
  return { ...asset, name };
}

async function createShoeloftSampleProject(): Promise<LastProject> {
  const [model, lastModel] = await Promise.all([
    SHOE_SAMPLE_PATH ? loadBuiltInModel(SHOE_SAMPLE_PATH, SHOE_SAMPLE_NAME) : Promise.resolve(null),
    LAST_SAMPLE_PATH ? loadBuiltInModel(LAST_SAMPLE_PATH, LAST_SAMPLE_NAME) : Promise.resolve(null),
  ]);
  const project = createDefaultProject();
  for (const key of PLANE_KEYS) project.planes[key].visible = false;
  return {
    ...project,
    title: '슈로프트 샘플 프로젝트',
    model,
    settings: { ...project.settings, showLast: model !== null, lastOpacity: 0.55 },
    last: { ...project.last, enabled: lastModel !== null, side: lastModel ? 'right' : 'unknown', model: lastModel, position: model ? SAMPLE_FIT_POSITION : [0, 0, 0], rotation: model ? SAMPLE_FIT_ROTATION : [0, 0, 0] },
  };
}

const EXAMPLE_PLANES = ['side', 'top', 'front', 'rear'] as const;
const VIEWS: { key: ViewKey; label: string; axis: string }[] = [
  { key: 'iso', label: '입체', axis: '3D' },
  ...PLANE_KEYS.map(key => ({ key, label: PLANE_LABELS[key].name, axis: PLANE_LABELS[key].axis })),
];
const SHAPE_FIELDS: { key: keyof SampleShape; label: string }[] = [
  { key: 'length', label: '신발 길이' },
  { key: 'ballWidthDelta', label: '발볼 폭 변화' },
  { key: 'heelWidthDelta', label: '뒤꿈치 폭 변화' },
  { key: 'toeHeightDelta', label: '앞코 높이 변화' },
  { key: 'instepHeightDelta', label: '발등 높이 변화' },
];
type ModalKind = 'grade' | 'calibrate' | 'share' | 'help' | 'references' | 'dimensions' | 'capture' | 'versions' | 'reset' | null; // Changed
type Notice = { message: string; type: 'success' | 'error' };
type InspectorTab = 'view' | 'transform' | 'section' | 'shape'; // Changed

// Changed: the same focusable control remains available when its panel is collapsed.
function PanelVisibilityButton({ side, expanded, controls, className, onClick }: {
  side: 'left' | 'right'; expanded: boolean; controls: string; className: string; onClick: () => void;
}) {
  const Icon = side === 'left' ? (expanded ? PanelLeftClose : PanelLeftOpen) : (expanded ? PanelRightClose : PanelRightOpen);
  const label = `${side === 'left' ? 'Workspace' : 'Inspector'} ${expanded ? '접기' : '펼치기'}`;
  return <button type="button" className={`icon-button panel-visibility-toggle ${className}`} title={label}
    aria-label={label} aria-expanded={expanded} aria-controls={controls} onClick={onClick}><Icon size={18} aria-hidden="true" /></button>;
}

function NumberField({ label, value, onChange, min = -10000, max = 10000, step = 1, suffix }: {
  label: string; value: number; onChange: (value: number) => void;
  min?: number; max?: number; step?: number; suffix?: string;
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(Math.round(value * 1000) / 1000)), [value]);
  const commit = () => {
    const n = Number(text);
    if (text.trim() && Number.isFinite(n)) {
      const next = Math.min(max, Math.max(min, n)); onChange(next); setText(String(next));
    } else setText(String(value));
  };
  return <label className="number-field" htmlFor={id}><span>{label}</span><div>
    <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step}
      value={text} onChange={e => setText(e.target.value)} onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    {suffix && <small>{suffix}</small>}</div></label>;
}

function VectorFields({ label, value, onChange, unit, min, max, step = 1 }: {
  label: string; value: Vec3; onChange: (value: Vec3) => void;
  unit: string; min?: number; max?: number; step?: number;
}) {
  return <div className="vector-fields">{['X', 'Y', 'Z'].map((axis, index) =>
    <NumberField key={axis} label={`${axis} ${label}`} value={value[index]} suffix={unit}
      min={min} max={max} step={step} onChange={n => {
        const next = [...value] as Vec3; next[index] = n; onChange(next);
      }} />,
  )}</div>;
}

function RangeField({ label, value, min = 0, max = 100, step = 1, unit = '', onChange }: {
  label: string; value: number; min?: number; max?: number; step?: number;
  unit?: string; onChange: (value: number) => void;
}) {
  const id = useId();
  return <label className="range-field" htmlFor={id}>
    <span>{label}<output>{Math.round(value * 10) / 10}<small>{unit}</small></output></span>
    <input id={id} type="range" min={min} max={max} step={step} value={value}
      style={{ '--range-progress': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
      onChange={e => onChange(Number(e.target.value))} />
  </label>;
}

function Toggle({ label, checked, onChange }: {
  label: string; checked: boolean; onChange: (checked: boolean) => void;
}) {
  return <label className="toggle-row"><span>{label}</span><input type="checkbox" checked={checked}
    onChange={e => onChange(e.target.checked)} /><span className="toggle-track" aria-hidden="true" /></label>;
}

function Dialog({ open, title, onClose, children, wide = false }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open && ref.current?.open) ref.current?.close();
  }, [open]);
  return <dialog ref={ref} className={`dialog ${wide ? 'dialog-wide' : ''}`} aria-labelledby={titleId}
    onCancel={e => { e.preventDefault(); onClose(); }}
    onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="dialog-content"><div className="dialog-heading"><h2 id={titleId}>{title}</h2>
      <button className="icon-button" onClick={onClose} aria-label="닫기"><X size={20} /></button></div>{children}</div>
  </dialog>;
}

function PlaneThumbnail({ plane, project }: { plane: PlaneKey; project: LastProject }) {
  const image = project.planes[plane].image;
  if (image) return <img src={image.dataUrl} alt={`${PLANE_LABELS[plane].name} 참조 이미지`}
    style={{ transform: project.planes[plane].flip ? 'scaleX(-1)' : undefined }} />;
  const paths: Record<typeof EXAMPLE_PLANES[number], string> = {
    side: 'M12 43 C12 35 28 32 40 27 L51 9 Q59 6 69 11 L75 41 Q50 50 12 43Z',
    top: 'M12 25 C12 12 33 10 47 16 C60 23 65 15 74 19 C80 22 80 33 74 36 C64 40 59 31 47 38 C30 45 12 39 12 25Z',
    front: 'M25 44 C17 41 20 32 28 24 L34 13 Q45 9 56 13 L62 24 C70 32 73 41 65 44Z',
    rear: 'M29 43 L31 13 Q45 7 59 13 L61 43 Q45 48 29 43Z',
  };
  return <svg viewBox="0 0 90 55" role="img" aria-label={`${PLANE_LABELS[plane].name} 샘플 윤곽 아이콘`}>
    <path d="M8 27.5H82M45 5V50" stroke="currentColor" strokeOpacity=".16" strokeDasharray="2 3" />
    <path d={paths[plane === 'medial' ? 'side' : plane === 'bottom' ? 'top' : plane]} fill="currentColor" fillOpacity=".06" stroke="currentColor" strokeWidth="1.2" />
  </svg>;
}

export default function Home() {
  const [project, setProject] = useState<LastProject>(createDefaultProject);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [modal, setModal] = useState<ModalKind>(null);
  const [inspector, setInspector] = useState<InspectorTab>('view');
  const [sectionResult, setSectionResult] = useState<SectionResult | null>(null);
  const [footbedFit, setFootbedFit] = useState<{
    shoe: LastProject['model'];
    last: LastLayer;
    position: Vec3;
    rotation: Vec3;
    section: SceneSettings['section'];
  } | null>(null);
  const [activeModel, setActiveModel] = useState<'shoe' | 'last'>('shoe'); // Changed: independent model controls.
  const [mobilePanel, setMobilePanel] = useState<'sources' | 'settings' | null>(null);
  const [collapsedPanels, setCollapsedPanels] = useState({ sources: false, settings: false }); // Changed: layout preferences are independent of model data and mobile drawers.
  const [selectedPlane, setSelectedPlane] = useState<PlaneKey>('side');
  const [modelInfo, setModelInfo] = useState<ModelInfo>({ dimensions: [253, 105.31, 79.4], triangles: 0, sample: true });
  const [lastInfo, setLastInfo] = useState<ModelInfo | null>(null);
  const [lastLoading, setLastLoading] = useState(false);
  const [comparison, setComparison] = useState<VersionComparison | null>(null);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [renderMode, setRenderMode] = useState<'webgl' | 'software'>('webgl');
  const [measure, setMeasure] = useState(false);
  const [distance, setDistance] = useState<number | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const [screenshotToken, setScreenshotToken] = useState(0);
  const [captureAvailable, setCaptureAvailable] = useState(false); // Changed
  const [stlAvailable, setStlAvailable] = useState(false);
  const [stlPending, setStlPending] = useState(false);
  const [draftStatus, setDraftStatus] = useState<'saving' | 'saved' | 'unavailable'>('saving');
  const [shareUrl, setShareUrl] = useState('');
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const modelInput = useRef<HTMLInputElement>(null);
  const lastInput = useRef<HTMLInputElement>(null);
  const projectInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const captureRef = useRef<ReferenceCaptureFunction | null>(null); // Changed
  const stlRef = useRef<(() => Promise<Blob>) | null>(null);
  const uploadPlane = useRef<PlaneKey>('side');
  const dragCount = useRef(0);
  const mounted = useRef(true);
  const currentProject = useRef(project);
  currentProject.current = project;
  const previousModel = useRef<{ model: LastProject['model']; settings: SceneSettings } | null>(null);
  const previousLast = useRef<LastLayer | null>(null);

  // Changed: inspector shortcuts also reveal the panel that contains their result.
  function openInspector(tab: InspectorTab) {
    setInspector(tab);
    setCollapsedPanels(previous => previous.settings ? { ...previous, settings: false } : previous);
    if (window.matchMedia('(max-width: 980px)').matches) setMobilePanel('settings');
  }

  function togglePanel(panel: keyof typeof collapsedPanels) {
    setCollapsedPanels(previous => ({ ...previous, [panel]: !previous[panel] }));
  }

  const notify = useCallback((message: string, type: Notice['type'] = 'success') => setNotice({ message, type }), []);
  const reportError = useCallback((message: string) => {
    if (previousModel.current) {
      const previous = previousModel.current; previousModel.current = null;
      setProject(current => ({ ...current, ...previous }));
    }
    notify(message, 'error');
  }, [notify]);
  const modelChanged = useCallback((info: ModelInfo) => setModelInfo(info), []);
  const modelLoaded = useCallback(() => { previousModel.current = null; }, []);
  const lastLoaded = useCallback(() => { previousLast.current = null; }, []);
  const reportLastError = useCallback((message: string) => {
    const fallback = previousLast.current ?? createDefaultLastLayer();
    previousLast.current = null;
    setProject(current => ({ ...current, last: fallback }));
    notify(message, 'error');
  }, [notify]);
  const reportComparisonError = useCallback((message: string) => {
    setComparison(null); notify(message, 'error');
  }, [notify]);
  const measurementChanged = useCallback((n: number | null) => setDistance(n), []);
  // Changed: keep the renderer API stable while the export dialog owns its previews.
  const captureReady = useCallback((capture: ReferenceCaptureFunction | null) => {
    captureRef.current = capture; setCaptureAvailable(capture !== null);
  }, []);
  const captureReferences = useCallback<ReferenceCaptureFunction>(async options => {
    if (!captureRef.current) throw new Error('3D 모델을 준비하는 중입니다. 잠시 후 다시 캡처해 주세요.');
    return captureRef.current(options);
  }, []);
  const stlReady = useCallback((exporter: (() => Promise<Blob>) | null) => {
    stlRef.current = exporter; setStlAvailable(exporter !== null);
  }, []);

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    async function initialize() {
      const id = new URL(window.location.href).searchParams.get('project');
      try {
        if (id) {
          setBusy('공유 프로젝트를 불러오는 중');
          const saved = await loadProjectSnapshot(id);
          if (!cancelled) {
            if (saved.model) previousModel.current = { model: null, settings: { ...saved.settings, modelUnits: 'mm', modelUp: 'z', modelScale: 1, modelPosition: [0, 0, 0], modelRotation: [0, 0, 0] } };
            setProject(saved); notify('저장된 공유 프로젝트를 불러왔습니다.');
          }
        } else {
          let draft: LastProject | null = null;
          try { draft = await loadDraft(); } catch { if (!cancelled) setDraftStatus('unavailable'); }
          if (draft && !draft.model && !draft.last.enabled && draft.title === createDefaultProject().title) {
            const legacyExample = await createReferenceProject().catch(() => null);
            if (legacyExample && compareProjects(legacyExample, draft).length === 0) draft = null;
          }
          if (!draft && !cancelled) setBusy('슈로프트 샘플을 불러오는 중');
          const initial = draft ?? await createShoeloftSampleProject();
          if (!cancelled) {
            if (initial.model) previousModel.current = { model: null, settings: { ...initial.settings, modelUnits: 'mm', modelUp: 'z', modelScale: 1, modelPosition: [0, 0, 0], modelRotation: [0, 0, 0] } };
            setProject(initial);
          }
        }
      } catch (error) {
        if (!cancelled) {
          if (id) notify(error instanceof Error ? error.message : '프로젝트를 불러오지 못했습니다.', 'error');
          else notify('슈로프트 샘플을 불러오지 못했습니다. 새 샘플 프로젝트로 다시 열어 주세요.', 'error');
        }
      } finally { if (!cancelled) { setBusy(''); setReady(true); } }
    }
    void initialize();
    return () => { cancelled = true; mounted.current = false; };
  }, [notify]);

  useEffect(() => {
    if (!ready) return;
    setShareUrl(''); setCopied(false); setDraftStatus('saving');
    let active = true;
    const timer = setTimeout(() => {
      void saveDraft(project).then(() => { if (active) setDraftStatus('saved'); })
        .catch(() => { if (active) setDraftStatus('unavailable'); });
    }, 650);
    return () => { active = false; clearTimeout(timer); };
  }, [project, ready]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.type === 'error' ? 8500 : 4200);
    return () => clearTimeout(timer);
  }, [notice]);

  const updateSettings = useCallback((patch: Partial<SceneSettings>) => {
    setProject(previous => ({ ...previous, settings: { ...previous.settings, ...patch } }));
  }, []);

  const updateLast = useCallback((patch: Partial<LastLayer>) => {
    setProject(previous => ({ ...previous, last: { ...previous.last, ...patch } }));
  }, []);

  // Changed: the same inspector edits only the selected model.
  function updateTarget(patch: Partial<LastLayer>) {
    if (activeModel === 'last' && project.last.enabled) { updateLast(patch); return; }
    const settingsPatch: Partial<SceneSettings> = {};
    if (patch.position) settingsPatch.modelPosition = patch.position;
    if (patch.rotation) settingsPatch.modelRotation = patch.rotation;
    if (patch.scale !== undefined) settingsPatch.modelScale = patch.scale;
    if (patch.units) settingsPatch.modelUnits = patch.units;
    if (patch.up) settingsPatch.modelUp = patch.up;
    if (patch.opacity !== undefined) settingsPatch.lastOpacity = patch.opacity;
    if (patch.wireframe !== undefined) settingsPatch.wireframe = patch.wireframe;
    updateSettings(settingsPatch);
  }

  function updatePlane(key: PlaneKey, patch: Partial<LastProject['planes'][PlaneKey]>) {
    setProject(previous => ({ ...previous, planes: { ...previous.planes, [key]: { ...previous.planes[key], ...patch } } }));
  }

  async function runTask(label: string, task: () => Promise<void>) {
    setBusy(label);
    try { await task(); }
    catch (error) { notify(error instanceof Error ? error.message : '작업을 완료하지 못했습니다.', 'error'); }
    finally { if (mounted.current) setBusy(''); }
  }

  async function importModel(file?: File) {
    await runTask('신발 모델을 불러오는 중', async () => {
      if (!file && !SHOE_SAMPLE_PATH) throw new Error('신발 모델 파일을 선택해 주세요.');
      const model = file ? await readModelFile(file) : await loadBuiltInModel(SHOE_SAMPLE_PATH!, SHOE_SAMPLE_NAME);
      const current = currentProject.current;
      const next: LastProject = { ...current, model, settings: {
        ...current.settings, modelPosition: [0, 0, 0], modelRotation: [0, 0, 0], modelScale: 1,
        modelUp: model.format === 'glb' || model.format === 'obj' ? 'y' : 'z',
        modelUnits: model.format === 'glb' ? 'm' : 'mm', showLast: true,
      } };
      checkProjectCapacity(next);
      previousModel.current = { model: current.model, settings: current.settings };
      setProject(next);
      setActiveModel('shoe'); setInspector('transform'); setResetToken(n => n + 1);
      notify('신발 모델을 읽었습니다. 원본 단위와 축 방향을 확인하세요.');
    });
  }

  async function importLast(file?: File) {
    await runTask('라스트 모델을 불러오는 중', async () => {
      const model = file ? await readModelFile(file) : LAST_SAMPLE_PATH ? await loadBuiltInModel(LAST_SAMPLE_PATH, LAST_SAMPLE_NAME) : null;
      if (!model) throw new Error('라스트 파일을 선택해 주세요.');
      const current = currentProject.current;
      const next: LastProject = { ...current, last: { ...createDefaultLastLayer(), enabled: true, side: file ? 'unknown' : 'right', model, position: [0, 0, 0],
        up: model.format === 'glb' || model.format === 'obj' ? 'y' : 'z',
        units: model.format === 'glb' ? 'm' : 'mm' } };
      checkProjectCapacity(next);
      previousLast.current = current.last;
      setProject(next);
      setActiveModel('last'); setInspector('transform'); setResetToken(n => n + 1);
      notify('라스트를 추가했습니다. 신발과 독립적으로 정렬할 수 있습니다.');
    });
  }

  async function importProject(file: File) {
    await runTask('프로젝트를 여는 중', async () => {
      const next = await readProjectFile(file);
      previousModel.current = next.model || project.model || next.settings.sampleKind !== project.settings.sampleKind ? { model: project.model, settings: project.settings } : null;
      setProject(next); setMeasure(false);
      setResetToken(n => n + 1);
      window.history.replaceState(null, '', window.location.pathname);
      notify('이미지와 모델을 포함한 프로젝트를 열었습니다.');
    });
  }

  async function importImage(file: File, key: PlaneKey) {
    await runTask('참조 이미지를 불러오는 중', async () => {
      const image = await readImageFile(file);
      const current = currentProject.current;
      const next = { ...current, planes: { ...current.planes, [key]: { ...current.planes[key], image, imageOffsetMm: undefined, imageWidthMm: undefined, visible: true } } };
      checkProjectCapacity(next); setProject(next);
      setSelectedPlane(key); openInspector('view'); notify(`${PLANE_LABELS[key].name} 이미지를 적용했습니다.`);
    });
  }

  // Changed: reject combined assets before replacing a recoverable workspace.
  function checkProjectCapacity(next: LastProject) {
    if (estimateProjectBytes(next) > MAX_PROJECT_BYTES) throw new Error('두 모델과 참조 이미지를 합친 프로젝트가 30 MB를 초과합니다. 더 작은 파일을 사용하세요. 현재 작업은 유지했습니다.');
  }

  async function applyCaptureImages(images: ReferenceCaptureImage[]) {
    const snapshot = currentProject.current;
    const next = await applyCapturedReferences(snapshot, images, modelName);
    if (currentProject.current !== snapshot) throw new Error('작업이 변경되었습니다. 현재 모델을 다시 캡처한 후 적용해 주세요.');
    checkProjectCapacity(next);
    setProject(next); setModal(null); setInspector('view'); setResetToken(n => n + 1);
    notify('4면 참조 이미지의 크기와 중심 위치를 캡처에 맞춰 적용했습니다.');
  }

  async function exportCurrentShoe() {
    if (!stlRef.current || stlPending) return;
    setStlPending(true);
    try {
      const blob = await stlRef.current();
      if (!mounted.current) return;
      downloadBlob(blob, `${sampleDefinition.id}-current.stl`);
      notify('편집과 정렬을 반영한 현재 신발 STL 저장을 요청했습니다.');
    } catch (error) { if (mounted.current) notify(error instanceof Error ? error.message : '현재 신발을 내보내지 못했습니다.', 'error'); }
    finally { if (mounted.current) setStlPending(false); }
  }

  // Changed: restoration is reversible even when the version list is full.
  async function restoreDesign(next: LastProject, label: string, isActive: () => boolean) {
    const snapshot = currentProject.current;
    await saveRestoreBackup(snapshot);
    if (!mounted.current || !isActive()) return;
    if (currentProject.current !== snapshot) throw new Error('백업 중 현재 작업이 변경되어 복원을 취소했습니다. 다시 불러와 주세요.');
    const modelChanges = next.model !== snapshot.model || (!next.model && (next.settings.sampleKind !== snapshot.settings.sampleKind || SHAPE_FIELDS.some(({ key }) => next.settings.sampleShape[key] !== snapshot.settings.sampleShape[key])));
    previousModel.current = modelChanges ? { model: snapshot.model, settings: snapshot.settings } : null;
    previousLast.current = next.last.enabled && (!snapshot.last.enabled || next.last.model !== snapshot.last.model) ? snapshot.last : null;
    setProject(next); setComparison(null); setMeasure(false); setDistance(null); setResetToken(value => value + 1); setModal(null);
    window.history.replaceState(null, '', window.location.pathname);
    notify(`‘${label}’을 불러왔습니다. 이전 작업은 ‘버전 → 복원 전 작업 복구’에 보관했습니다.`);
  }

  function compareVersion(next: VersionComparison) {
    setComparison(next); setModal(null); setInspector('view'); setMobilePanel(null);
    notify(`‘${next.version.name}’을 보라색으로 겹쳐 표시합니다. 불투명도를 조절해 비교하세요.`);
  }

  function selectImage(key: PlaneKey) { uploadPlane.current = key; imageInput.current?.click(); }

  function toggleReferences() {
    setProject(previous => {
      const show = !PLANE_KEYS.some(key => previous.planes[key].visible);
      return { ...previous, planes: Object.fromEntries(PLANE_KEYS.map(key => [key, { ...previous.planes[key], visible: show }])) as LastProject['planes'] };
    });
  }

  async function acceptFile(e: ChangeEvent<HTMLInputElement>, type: 'model' | 'last' | 'project' | 'image') {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    if (type === 'model') await importModel(file);
    else if (type === 'last') await importLast(file);
    else if (type === 'project') await importProject(file);
    else await importImage(file, uploadPlane.current);
  }

  async function handleDrop(file: File) {
    if (/\.(stl|obj|glb)$/i.test(file.name)) await (activeModel === 'last' ? importLast(file) : importModel(file));
    else if (/\.json$/i.test(file.name)) await importProject(file);
    else if (/\.(png|jpe?g|webp)$/i.test(file.name)) await importImage(file, selectedPlane);
    else notify('STL·OBJ·GLB, PNG·JPG·WebP 또는 프로젝트 JSON 파일을 사용하세요.', 'error');
  }

  function exportFile() {
    try { downloadProject(project); notify('이미지와 모델이 포함된 프로젝트 파일을 저장했습니다.'); }
    catch (error) { reportError(error instanceof Error ? error.message : '파일을 저장하지 못했습니다.'); }
  }

  async function createShare() {
    const snapshot = project;
    setSharing(true);
    try {
      const saved = await saveProjectSnapshot(snapshot);
      if (!mounted.current) return;
      if (currentProject.current !== snapshot) {
        notify('저장 중 프로젝트가 변경되었습니다. 현재 상태로 링크를 다시 만들어 주세요.');
        return;
      }
      const url = new URL(window.location.pathname, window.location.origin);
      url.searchParams.set('project', saved.id); setShareUrl(url.href);
      notify('현재 형상과 이미지가 함께 저장되었습니다.');
    } catch (error) { reportError(error instanceof Error ? error.message : '공유 프로젝트를 저장하지 못했습니다.'); }
    finally { if (mounted.current) setSharing(false); }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl); setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { reportError('링크를 길게 누르거나 선택해 직접 복사하세요.'); }
  }

  async function resetSample() {
    setModal(null);
    await runTask('슈로프트 샘플을 불러오는 중', async () => {
      const next = await createShoeloftSampleProject();
      setProject(next); setComparison(null); setMeasure(false); setDistance(null); setResetToken(n => n + 1);
      window.history.replaceState(null, '', window.location.pathname);
      notify('슈로프트 오른발 신발과 라스트를 열었습니다.');
    });
  }

  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (stageRef.current?.requestFullscreen) await stageRef.current.requestFullscreen();
      else notify('이 브라우저는 전체 화면을 지원하지 않습니다.', 'error');
    } catch { reportError('전체 화면을 열지 못했습니다.'); }
  }

  const settings = project.settings;
  const sampleDefinition = SHOE_SAMPLES.find(sample => sample.id === (settings.sampleKind ?? DEFAULT_SAMPLE_KIND))!;
  const modelName = project.model?.name ?? `${sampleDefinition.name} · 샘플`;
  const editingLast = activeModel === 'last' && project.last.enabled;
  const target = editingLast ? project.last : { position: settings.modelPosition, rotation: settings.modelRotation, scale: settings.modelScale, units: settings.modelUnits, up: settings.modelUp, opacity: settings.lastOpacity, wireframe: settings.wireframe };
  const targetInfo = editingLast ? lastInfo : modelInfo;
  const lastName = project.last.model?.name ?? '데모 라스트';
  const referencesVisible = PLANE_KEYS.some(key => project.planes[key].visible);
  const selected = project.planes[selectedPlane];
  const importedCount = PLANE_KEYS.filter(key => project.planes[key].image).length;
  const fit = footbedFit && footbedFit.shoe === project.model && footbedFit.last === project.last ? footbedFit : null;
  const canUseFitPreset = project.model?.name === SHOE_SAMPLE_NAME && lastName === LAST_SAMPLE_NAME
    && settings.modelUnits === 'mm' && settings.modelUp === 'z' && settings.modelScale === 1
    && project.last.units === 'mm' && project.last.up === 'z' && project.last.scale === 1
    && [...settings.modelPosition, ...settings.modelRotation].every(value => value === 0);
  const [probing,setProbing]=useState(false);
  const pointMode=probing && project.last.enabled && !fit;
  const pointReadout=useRef<HTMLDivElement>(null);
  const [matrix,setMatrix]=useState<number[]>([]);
  const probe=useMemo<Probe>(()=>({
    hover:pos=>{
      if(pointReadout.current)pointReadout.current.textContent=pos?pos.map((v,i)=>'XYZ'[i]+' '+v.toFixed(3)).join('   ')+' mm':'라스트 표면을 선택하세요';
    },
    matrix:m=>setMatrix(old=>old.every((v,i)=>v===m[i])&&old.length===16?old:m),
    save:anchor=>{
      if((currentProject.current.last.points?.length??0)>=500){notify('기준점은 최대 500개입니다.','error');return;}
      setProject(prev=>{
        const points=prev.last.points??[];
        let n=points.length+1;
        while(points.some(p=>p.id==='P'+String(n).padStart(2,'0')))n++;
        const id='P'+String(n).padStart(2,'0');
        return {...prev,last:{...prev.last,points:[...points,{...anchor,id,name:id}]}};
      });
    }
  }),[notify]);
  useEffect(()=>{if(!project.last.enabled||fit)setProbing(false)},[project.last.enabled,fit]);
  function toggleProbe(){
    if(!pointMode){
      setMatrix([]);
      setMeasure(false); setComparison(null); setInspector('view');setMobilePanel(null);
      setCollapsedPanels(old=>({...old,settings:false}));
    }
    setProbing(!pointMode);
  }
  const viewportProject = useMemo(() => pointMode ? {
    ...project,settings:{...project.settings,showLast:false,imageOpacity:0},
    last:{...project.last,visible:true,opacity:1,wireframe:false},
    planes:Object.fromEntries(PLANE_KEYS.map(k=>[k,{...project.planes[k],visible:false}])) as LastProject['planes']
  } : fit ? {
    ...project,
    settings: { ...project.settings, showLast: true, lastOpacity: 0.42, section: fit.section },
    last: { ...project.last, visible: true, position: fit.position, rotation: fit.rotation },
  } : project, [fit, project, pointMode]);

  function startFootbedFit() {
    setFootbedFit({
      shoe: project.model,
      last: project.last,
      position: canUseFitPreset ? SAMPLE_FIT_POSITION : project.last.position,
      rotation: canUseFitPreset ? SAMPLE_FIT_ROTATION : project.last.rotation,
      section: { enabled: true, axis: 'y', percent: 50 },
    });
    openInspector('section');
  }

  function applyFootbedFit() {
    if (!fit) return;
    previousLast.current = project.last;
    setProject(current => ({
      ...current,
      last: { ...current.last, position: fit.position, rotation: fit.rotation },
    }));
    setFootbedFit(null);
    notify('라스트 배치를 적용했습니다.');
  }

  const comparisonChanges = useMemo(() => comparison ? compareProjects(comparison.project, project) : [], [comparison, project]);

  return <div className="studio-app">
    <input ref={modelInput} type="file" accept=".stl,.obj,.glb" className="hidden-input" onChange={e => void acceptFile(e, 'model')} />
    <input ref={lastInput} type="file" accept=".stl,.obj,.glb" className="hidden-input" onChange={e => void acceptFile(e, 'last')} />
    <input ref={projectInput} type="file" accept=".json,.laststudio.json" className="hidden-input" onChange={e => void acceptFile(e, 'project')} />
    <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden-input" onChange={e => void acceptFile(e, 'image')} />
    <header className="app-header">
      <a className="brand" href="/" aria-label={`${APP_NAME} 홈`}><span className="brand-mark"><Box size={22} strokeWidth={1.5} /></span>
        <span>{APP_NAME}<small>{STUDIO_NAME}</small></span></a>
      <nav className="header-actions" aria-label="프로젝트 작업">
        <button className="button button-quiet" aria-label="버전" onClick={() => setModal('versions')} disabled={!ready || !!busy}><History size={16} /><span>버전</span></button>
        <button className="button button-quiet" aria-label="열기" onClick={() => projectInput.current?.click()} disabled={!!busy}><FolderOpen size={16} /><span>열기</span></button>
        <button className="button button-outline save-button" aria-label="파일 저장" onClick={exportFile} disabled={!ready || !!busy}><Download size={16} /><span>파일 저장</span></button>
        <button className="button button-primary" aria-label="공유" onClick={() => setModal('share')} disabled={!ready || !!busy}><Share2 size={16} /><span>공유</span></button>
      </nav>
    </header>
    <div className={`workspace-shell ${collapsedPanels.sources ? 'sources-collapsed' : ''} ${collapsedPanels.settings ? 'inspector-collapsed' : ''}`}>
      <aside id="workspace-panel" className={`sources-panel ${mobilePanel === 'sources' ? 'mobile-open' : ''}`} aria-label="모델과 참조 이미지">
        <div className="panel-top"><span className="eyebrow">설계 자료</span>
          <div className="panel-heading-actions"><button className="icon-button new-project-button" onClick={() => setModal('reset')} aria-label="새 샘플 프로젝트"><Plus size={17} /></button>
            <PanelVisibilityButton side="left" expanded={!collapsedPanels.sources} controls="workspace-panel-content" className="desktop-only" onClick={() => togglePanel('sources')} />
            <PanelVisibilityButton side="left" expanded={mobilePanel === 'sources'} controls="workspace-panel-content" className="mobile-only" onClick={() => setMobilePanel(null)} /></div>
        </div>
        <div id="workspace-panel-content" className="panel-body">
        <div className="section-label"><span>라스트</span></div>
        <div className="model-card last-model-card">
          {project.last.enabled ? <>
            <div className="model-card-head"><div><button className="model-select" title={lastName} aria-pressed={inspector === "transform" && activeModel === "last"} onClick={() => { setActiveModel("last"); openInspector("transform"); }}>{lastName}</button></div>
              <button className="icon-button" onClick={() => updateLast({ visible: !project.last.visible })} aria-label={project.last.visible ? '라스트 숨기기' : '라스트 표시'} aria-pressed={project.last.visible}>{project.last.visible ? <Eye size={16} /> : <EyeOff size={16} />}</button></div>
            <div className="model-dimensions">{lastInfo ? lastInfo.dimensions.map(n => n.toFixed(1)).join(' × ') : '모델 준비 중'} <span>{lastInfo && 'mm'}</span></div>
          </> : null}
          {project.last.enabled && <button className="button button-outline" disabled={!!fit||lastLoading||!!busy} onClick={toggleProbe}><Crosshair size={14}/>{pointMode?'좌표 탐색 종료':'표면 좌표 탐색'}</button>}
          <div className="model-actions">
            {LAST_SAMPLE_PATH && <button className="button button-outline" onClick={() => void importLast()} disabled={!!busy} title="슈로프트 LAST 01-R 불러오기">기본 라스트</button>}
            <button className="button button-outline" onClick={() => lastInput.current?.click()} disabled={!!busy} title="라스트 파일 불러오기 · STL, OBJ, GLB · 최대 15 MB">파일 열기</button>
            {project.last.enabled && <button className="button button-quiet" onClick={() => { updateLast({ enabled: false }); setActiveModel('shoe'); }} aria-label="라스트 제거">제거</button>}
          </div>
        </div>
        <div className="section-label"><span>6면뷰 디자인</span><span className="count-badge">{importedCount}/{PLANE_KEYS.length}</span></div>
        <div className="plane-list">{PLANE_KEYS.map(key => <div key={key} className={`plane-row ${selectedPlane === key ? 'selected' : ''}`}>
          <button className="plane-select" onClick={() => { setSelectedPlane(key); openInspector('view'); }} aria-pressed={selectedPlane === key}>
            <span className="plane-thumb"><PlaneThumbnail plane={key} project={project} /></span>
            <span className="plane-text"><strong>{PLANE_LABELS[key].name}</strong><span>{project.planes[key].image ? '등록됨' : '미등록'}</span></span>
          </button>
          <button className="icon-button" onClick={() => selectImage(key)} disabled={!!busy} title={PLANE_LABELS[key].name + ' 이미지 등록 또는 교체'} aria-label={PLANE_LABELS[key].name + ' 이미지 등록 또는 교체'}><Plus size={15} /></button>
          <button className="icon-button plane-eye" onClick={() => updatePlane(key, { visible: !project.planes[key].visible })}
            aria-label={`${PLANE_LABELS[key].name} ${project.planes[key].visible ? '숨기기' : '표시'}`} aria-pressed={project.planes[key].visible}>
            {project.planes[key].visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
        </div>)}</div>
        <details className="comparison-tools">
          <summary>3D 비교</summary>
          <div className="model-card">
          <div className="model-card-head">
            <div><button className="model-select" title={modelName} aria-pressed={inspector === "transform" && activeModel === "shoe"} onClick={() => { setActiveModel("shoe"); openInspector("transform"); }}>{modelName}</button></div>
            <button className={`icon-button ${settings.showLast ? 'is-visible' : ''}`} onClick={() => updateSettings({ showLast: !settings.showLast })}
              aria-label={settings.showLast ? '신발 숨기기' : '신발 표시'} aria-pressed={settings.showLast}>{settings.showLast ? <Eye size={16} /> : <EyeOff size={16} />}</button>
          </div>
          <div className="model-dimensions">{modelInfo.dimensions.map(n => n.toFixed(1)).join(' × ')} <span>mm</span></div>
          <div className="model-actions">
            {SHOE_SAMPLE_PATH && <button className="button button-outline" onClick={() => void importModel()} disabled={!!busy} title="슈로프트 01-R 풀프린팅 완제품">01-R 샘플</button>}
            <button className="button button-outline" onClick={() => modelInput.current?.click()} disabled={!!busy} title="신발 파일 불러오기 · STL, OBJ, GLB · 최대 15 MB">파일 열기</button>
            {project.last.enabled && project.model && <button className="button button-outline" onClick={startFootbedFit} disabled={!ready || !!busy || lastLoading || !!fit} title="풋베드 맞춤 미리보기"><Slice size={15} />풋베드 맞춤</button>}
          </div>
          </div>
        </details>
        <div className="sidebar-bottom"><button onClick={() => setModal('help')}><CircleHelp size={16} />사용 가이드</button>
          <div className="coordinate-note"><span className="axis-dot axis-x" />X 길이<span className="axis-dot axis-y" />Y 폭<span className="axis-dot axis-z" />Z 높이</div>
        </div>
        </div>
      </aside>
      <main className="main-workspace">
        <div className="project-bar">
          <input className="project-title" aria-label="프로젝트 이름" value={project.title} maxLength={100}
            onChange={e => setProject(previous => ({ ...previous, title: e.target.value }))}
            onBlur={() => { if (!project.title.trim()) setProject(previous => ({ ...previous, title: '이름 없는 프로젝트' })); }} />
          <span className={'save-status ' + draftStatus} role="status"><span />{draftStatus === 'saved' ? '브라우저에 자동 저장됨' : draftStatus === 'saving' ? '저장 중' : '자동 저장 불가'}</span>
        </div>
        <div className="mobile-panel-buttons"><button className="button button-outline" aria-label="Workspace 펼치기" aria-expanded={mobilePanel === 'sources'} aria-controls="workspace-panel" onClick={() => setMobilePanel('sources')}><PanelLeftOpen size={16} aria-hidden="true" />모델·이미지</button>
          <button className="button button-outline" aria-label="Inspector 펼치기" aria-expanded={mobilePanel === 'settings'} aria-controls="inspector-panel" onClick={() => setMobilePanel('settings')}><PanelRightOpen size={16} aria-hidden="true" />보기·정렬</button></div>
        {fit && <section className="footbed-fit-panel" aria-label="풋베드 맞춤 미리보기">
          <div className="footbed-fit-heading">
            <div><strong>풋베드 맞춤 미리보기</strong><p>{canUseFitPreset ? '오른발 조합 시험값으로 시작했습니다. 중앙과 좌우 단면을 확인하세요.' : '중앙과 좌우 단면을 보면서 위치와 기울기를 조정하세요.'}</p></div>
            <button className="button button-outline" onClick={() => setFootbedFit(null)}>취소</button>
            <button className="button button-primary" onClick={applyFootbedFit}>배치 적용</button>
          </div>
          <div className="footbed-fit-fields">
            {(['앞뒤 X', '좌우 Y', '높이 Z'] as const).map((label, index) =>
              <NumberField key={label} label={label} value={fit.position[index]} step={0.1} suffix="mm" onChange={value => {
                const position: Vec3 = [...fit.position];
                position[index] = value;
                setFootbedFit({ ...fit, position });
              }} />)}
            <NumberField label="앞뒤 기울기" value={fit.rotation[1]} min={-180} max={180} step={0.1} suffix="°"
              onChange={value => setFootbedFit({ ...fit, rotation: [fit.rotation[0], value, fit.rotation[2]] })} />
          </div>
          <div className="section-presets" role="group" aria-label="길이 방향 단면 선택">
            {([['Y− 쪽', 39], ['중앙', 50], ['Y+ 쪽', 61]] as const).map(([label, percent]) =>
              <button key={percent} aria-pressed={fit.section.enabled && fit.section.axis === 'y' && fit.section.percent === percent}
                onClick={() => { setFootbedFit({ ...fit, section: { enabled: true, axis: 'y', percent } }); openInspector('section'); }}>{label}</button>)}
          </div>
        </section>}
        {comparison && <div className="comparison-banner" role="status"><span className="comparison-dot" /><div><strong>{comparison.version.name}<span> ↔ 현재 설계</span></strong><p>{comparisonLoading ? '저장본 모델을 준비하고 있습니다…' : `변경된 설정 ${comparisonChanges.length}개 · 단면·PNG·STL은 현재 설계 기준`}</p></div><button className="text-button" onClick={() => setModal('versions')}>변경값 보기</button><button className="icon-button" aria-label="버전 비교 종료" onClick={() => setComparison(null)}><X size={16} /></button></div>}
        <div className="viewport-shell" ref={stageRef}
          onDragEnter={e => { e.preventDefault(); if (e.dataTransfer.types.includes('Files')) { dragCount.current++; setIsDragging(true); } }}
          onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
          onDragLeave={e => { e.preventDefault(); dragCount.current--; if (dragCount.current <= 0) setIsDragging(false); }}
          onDrop={e => { e.preventDefault(); dragCount.current = 0; setIsDragging(false); const file = e.dataTransfer.files[0]; if (file && !busy) void handleDrop(file); }}>
          <div className="viewport-toolbar"><div className="view-tabs" role="group" aria-label="시점 선택">{VIEWS.map(view =>
            <button key={view.key} className={settings.view === view.key ? 'active' : ''} aria-pressed={settings.view === view.key}
              onClick={() => updateSettings({ view: view.key })}>{view.key === 'iso' && <Box size={14} />}{view.label}</button>)}</div>
            <div className="viewport-tools"><button className={`icon-button ${settings.orthographic || settings.view !== 'iso' ? 'active' : ''}`} aria-label="정사영 전환" aria-pressed={settings.orthographic || settings.view !== 'iso'}
              disabled={settings.view !== 'iso'} title={settings.view !== 'iso' ? '다측면 뷰는 정사영입니다' : '정사영 전환'} onClick={() => updateSettings({ orthographic: !settings.orthographic })}><Grid3X3 size={17} /></button>
              <button className="icon-button" aria-label="화면에 맞추기" title="화면에 맞추기" onClick={() => setResetToken(n => n + 1)}><RotateCcw size={17} /></button>
              <button className="icon-button fullscreen-button" aria-label="전체 화면" title="전체 화면" onClick={() => void fullscreen()}><Maximize2 size={17} /></button></div>
          </div>
          <div className="viewport-canvas-area">
            {ready && <LastViewport project={viewportProject} onModelInfo={modelChanged} onError={reportError}
              probe={pointMode?probe:undefined} measure={measure} onMeasure={measurementChanged} resetToken={resetToken} screenshotToken={screenshotToken} onModelLoaded={modelLoaded} onRenderMode={setRenderMode} onCaptureReady={captureReady}
              onLastInfo={setLastInfo} onLastError={reportLastError} onLastLoaded={lastLoaded} onLastLoading={setLastLoading} onSection={setSectionResult} onStlReady={stlReady}
              comparisonProject={comparison?.project ?? null} onComparisonLoading={setComparisonLoading} onComparisonError={reportComparisonError} />}
            <div className="viewport-top-label"><span className="view-dot" /><span>{VIEWS.find(v => v.key === settings.view)?.axis}</span><span className="label-divider" />{settings.orthographic || settings.view !== 'iso' ? '정사영' : '원근 뷰'}{renderMode === 'software' && <span title="이 브라우저에서는 3D 형상을 호환 모드로 표시합니다"> · 호환 렌더링</span>}</div>
            {!pointMode && (project.last.enabled || comparison) && <div className="model-comparison-legend"><span className="shoe-legend-dot" />현재 신발{project.last.enabled && <><span className="last-legend-dot" />{lastName}</>}{comparison && <><span className="comparison-dot" />저장본</>}</div>}
            {(!ready || busy) && <div className="loading-overlay"><Loader2 className="spin" size={24} /><span>{busy || '작업 공간을 준비하는 중'}</span></div>}
            {isDragging && <div className="drop-overlay"><Upload size={34} /><strong>여기에 파일을 놓으세요</strong><span>3D 모델 · 프로젝트 · {PLANE_LABELS[selectedPlane].name} 참조 이미지</span></div>}
            {pointMode && <div className="measure-readout point-value" ref={pointReadout}>라스트 표면을 선택하세요</div>}
            <div className="canvas-actionbar"><button className={pointMode?'active':''} aria-pressed={pointMode} aria-label="라스트 좌표" disabled={!project.last.enabled||!!fit||lastLoading||!!busy} onClick={toggleProbe}><Crosshair size={17}/><span>좌표</span></button><button className={referencesVisible ? 'active' : ''} disabled={pointMode} onClick={toggleReferences} aria-pressed={referencesVisible} aria-label="참조 이미지"><Layers size={17} /><span>참조 이미지</span></button><span className="toolbar-separator" /><button className={measure ? 'active' : ''} onClick={() => {setProbing(false);setMeasure(v => !v)}} aria-pressed={measure} aria-label="거리 측정"><Ruler size={17} /><span>거리 측정</span></button>
              <span className="toolbar-separator" /><button className={settings.section.enabled ? 'active' : ''} aria-label="단면 검사" aria-pressed={settings.section.enabled} onClick={() => { updateSettings({ section: { ...settings.section, enabled: !settings.section.enabled } }); openInspector('section'); }}><Slice size={17} /><span>단면 검사</span></button>
              <span className="toolbar-separator" /><button aria-label="PNG 저장" onClick={() => setModal('capture')} disabled={!ready || !!busy || !captureAvailable}><Camera size={17} /><span>PNG 저장</span></button></div>
            {measure && <div className="measure-readout" role="status"><Ruler size={15} />{distance === null ? '신발 표면에서 두 점을 선택하세요' : <><strong>{distance.toFixed(2)}</strong> mm<span>다시 선택하면 새로 측정합니다</span></>}</div>}
          </div>
          <div className="viewport-footer"><span className="mouse-hint"><Move size={13} />드래그: 회전<span>·</span>휠: 확대<span>·</span>우클릭: 이동</span>
            <span className="touch-hint">한 손가락: 회전 · 두 손가락: 확대·이동</span><span className="unit-indicator">단위 <b>mm</b></span></div>
        </div>
        <details className="bottom-strip reference-preview">
          <summary>참조 이미지 미리보기</summary>
          <div className="reference-tiles">{PLANE_KEYS.map(key => <figure key={key} className="reference-tile">
            <span className="tile-image"><PlaneThumbnail plane={key} project={project} /></span>
            <figcaption className="tile-name">{PLANE_LABELS[key].name}<small>{PLANE_LABELS[key].axis}</small></figcaption>
          </figure>)}</div>
        </details>
      </main>
      <aside id="inspector-panel" className={`inspector-panel ${mobilePanel === 'settings' ? 'mobile-open' : ''}`} aria-label="보기 및 정렬 설정">
        <div className="panel-top">
          <PanelVisibilityButton side="right" expanded={!collapsedPanels.settings} controls="inspector-panel-content" className="desktop-only" onClick={() => togglePanel('settings')} />
          <PanelVisibilityButton side="right" expanded={mobilePanel === 'settings'} controls="inspector-panel-content" className="mobile-only" onClick={() => setMobilePanel(null)} />
          <span className="eyebrow">설정</span></div>
        <div id="inspector-panel-content" className="panel-body">
        <div className="inspector-tabs" role="group" aria-label="설정 종류"><button aria-label="보기 설정" className={inspector === 'view' ? 'active' : ''} onClick={() => setInspector('view')}>보기</button>
          <button aria-label="모델 정렬" className={inspector === 'transform' ? 'active' : ''} onClick={() => setInspector('transform')}>정렬</button>
          <button className={inspector === 'section' ? 'active' : ''} onClick={() => { setInspector('section'); updateSettings({ section: { ...settings.section, enabled: true } }); }}>단면</button>
          <button aria-label="치수 편집" className={inspector === 'shape' ? 'active' : ''} onClick={() => setInspector('shape')}>치수</button></div>
        {pointMode && <PointPanel last={project.last} matrix={lastLoading?[]:matrix} notify={notify} update={updateLast} close={()=>setProbing(false)}/>}
        {inspector === 'view' && <p className="inspector-target">선택한 이미지 · {PLANE_LABELS[selectedPlane].name}</p>}
        {inspector === 'transform' && <p className="inspector-target">선택한 모델 · {activeModel === 'last' ? lastName : modelName}</p>}
        {inspector === 'view' && selected.image && <div className="cal-tools">
          <button className="button button-primary" onClick={() => setModal('grade')}>2D 비율 · 그레이딩</button>
          <button className="button button-outline" onClick={() => setModal('calibrate')}><Ruler size={15}/>{selected.imageWidthMm ? '실측 다시 보정' : '이미지 실측 보정'}</button>
          {selected.imageWidthMm && <button className="button button-outline" onClick={() => {
            updatePlane(selectedPlane, {imageOffsetMm: undefined, imageWidthMm: undefined}); notify('기준 프레임에 맞췄습니다.');
          }}>자동 크기로 복원</button>}
        </div>}
        {inspector === 'view' ? <>
          <section className="inspector-section"><h2>평면 배치<span className="subtle-icon"><Layers size={15} /></span></h2>
            <RangeField label="면 간격" value={settings.gap} max={120} unit="mm" onChange={gap => updateSettings({ gap })} />
            <RangeField label="이미지 불투명도" value={settings.imageOpacity * 100} unit="%" onChange={v => updateSettings({ imageOpacity: v / 100 })} />
            <RangeField label="신발 불투명도" value={settings.lastOpacity * 100} min={5} unit="%" onChange={v => updateSettings({ lastOpacity: v / 100 })} />
            {project.last.enabled && <RangeField label="라스트 불투명도" value={project.last.opacity * 100} min={5} unit="%" onChange={v => updateLast({ opacity: v / 100 })} />}
          </section>
          <section className="inspector-section"><h2>기준 프레임<span className="unit-label">mm</span></h2>
            <p className="section-description">이미지가 배치되는 공간의 실제 크기</p>
            <VectorFields label="크기" unit="" value={settings.dimensions} min={1} max={10000} onChange={dimensions => updateSettings({ dimensions })} />
            <button className="text-button fit-frame" onClick={() => { updateSettings({ dimensions: modelInfo.dimensions.map(n => Math.max(1, Math.round(n * 10) / 10)) as Vec3 }); notify('기준 프레임을 모델 크기에 맞췄습니다.'); }}><Box size={13} />모델 크기에 맞추기</button>
            <div className="frame-center-fields"><p className="section-description">프레임 중심 / mm{settings.referenceCenter ? ' · 위치 등록됨' : ' · 기본 원점 기준'}</p>
              <VectorFields label="프레임 중심" unit="" value={settings.referenceCenter ?? [0, 0, settings.dimensions[2] / 2]} onChange={referenceCenter => updateSettings({ referenceCenter })} />
              {settings.referenceCenter && <button className="text-button fit-frame" onClick={() => updateSettings({ referenceCenter: null })}><RotateCcw size={13} />기본 원점으로</button>}</div>
          </section>
          <section className="inspector-section"><h2>{PLANE_LABELS[selectedPlane].name} 이미지<span className="axis-pill">{PLANE_LABELS[selectedPlane].axis}</span></h2>
            <button className="selected-image" onClick={() => selectImage(selectedPlane)} disabled={!!busy}><span className="selected-image-preview"><PlaneThumbnail plane={selectedPlane} project={project} /></span>
              <span>{selected.image ? '이미지 교체' : '이미지 불러오기'}<small>{selected.image?.name ?? 'PNG · JPG · WebP'}</small></span><Upload size={15} /></button>
            <div className="image-actions"><button className={selected.flip ? 'selected' : ''} aria-pressed={selected.flip} onClick={() => updatePlane(selectedPlane, { flip: !selected.flip })}><FlipHorizontal2 size={14} />좌우 반전</button>
              {selected.image && <button onClick={() => updatePlane(selectedPlane, { image: null, imageOffsetMm: undefined, imageWidthMm: undefined })}><X size={14} />제거</button>}</div>
          </section>
          <section className="inspector-section"><h2>화면 표시</h2><Toggle label="바닥 그리드" checked={settings.grid} onChange={grid => updateSettings({ grid })} />
            <Toggle label="XYZ 좌표축" checked={settings.axes} onChange={axes => updateSettings({ axes })} />
            <Toggle label="기준 프레임" checked={settings.bounds} onChange={bounds => updateSettings({ bounds })} />
            <Toggle label="신발 와이어프레임" checked={settings.wireframe} onChange={wireframe => updateSettings({ wireframe })} />
            {project.last.enabled && <Toggle label="라스트 와이어프레임" checked={project.last.wireframe} onChange={wireframe => updateLast({ wireframe })} />}
          </section>
        </> : inspector === 'transform' ? <>
          <section className="inspector-section"><h2>정렬할 모델</h2><div className="model-target-tabs" role="group" aria-label="정렬 대상">
            <button className={!editingLast ? 'active' : ''} aria-pressed={!editingLast} onClick={() => setActiveModel('shoe')}>신발</button><button className={editingLast ? 'active' : ''} aria-pressed={editingLast} disabled={!project.last.enabled} onClick={() => setActiveModel('last')}>라스트</button></div>
            <p className="section-description">{editingLast ? lastName : modelName}</p></section>
          <PhysicalSize key={JSON.stringify([editingLast, editingLast ? lastName : modelName, target.units, target.up, target.rotation, target.scale])}
            dimensions={targetInfo?.dimensions} scale={target.scale}
            disabled={!ready || !!busy || !!fit || (editingLast && lastLoading)}
            apply={scale => { updateTarget({ scale }); notify((editingLast ? '라스트' : '신발') + ' 실측 사이즈를 적용했습니다.'); }} />
          <section className="inspector-section"><h2>원본 좌표계<span className="subtle-icon"><Box size={15} /></span></h2>
            <div className="select-row"><label>파일 단위<select value={target.units} onChange={e => updateTarget({ units: e.target.value as SceneSettings['modelUnits'] })}>
              <option value="mm">밀리미터 (mm)</option><option value="cm">센티미터 (cm)</option><option value="m">미터 (m)</option><option value="in">인치 (in)</option></select></label></div>
            <div className="select-row"><label>원본의 위쪽 방향<select value={target.up} onChange={e => updateTarget({ up: e.target.value as 'z' | 'y' })}>
              <option value="z">Z축 위쪽</option><option value="y">Y축 위쪽</option></select></label></div>
            <p className="section-description">불러온 형상은 XY 중심과 바닥 Z=0에 정렬됩니다. STL·OBJ의 단위를 확인하세요.</p>
          </section>
          <section className="inspector-section"><h2>위치<span className="subtle-icon"><Move size={15} /></span></h2>
            <VectorFields label="위치" unit="" value={target.position} onChange={position => updateTarget({ position })} />
            <p className="section-description">X 길이 · Y 폭 · Z 높이 / mm</p>
          </section>
          <section className="inspector-section"><h2>회전<span className="unit-label">°</span></h2>
            <VectorFields label="회전" unit="" value={target.rotation} min={-360} max={360} onChange={rotation => updateTarget({ rotation })} />
            <div className="rotate-buttons">{['X', 'Y', 'Z'].map((axis, index) => <button key={axis} onClick={() => {
              const next = [...target.rotation] as Vec3; next[index] = (next[index] + 90) % 360; updateTarget({ rotation: next });
            }}><RotateCw size={12} />{axis} 90°</button>)}</div>
          </section>
          <section className="inspector-section"><h2>균일 배율</h2><NumberField label="전체 배율" value={target.scale} min={0.001} max={1000} step={0.01} suffix="×" onChange={scale => updateTarget({ scale })} />
            <p className="section-description">가로·세로·높이의 비율을 유지합니다.</p></section>
          <section className="inspector-section"><h2>현재 {editingLast ? '라스트' : '신발'} 크기</h2><div className="size-readout">{['길이 X', '폭 Y', '높이 Z'].map((label, i) => <div key={label}><span>{label}</span><strong>{targetInfo?.dimensions[i].toFixed(2) ?? '—'}<small>mm</small></strong></div>)}</div>
            {!!targetInfo?.triangles && <p className="section-description">{targetInfo.triangles.toLocaleString('ko-KR')} triangles</p>}
            <button className="button button-outline reset-transform" onClick={() => updateTarget({ position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 })}><RotateCcw size={14} />정렬값 초기화</button>
          </section>
        </> : inspector === 'section' ? <SectionPanel settings={viewportProject.settings.section} result={sectionResult} hasLast={project.last.enabled} onChange={patch => fit ? setFootbedFit({ ...fit, section: { ...fit.section, ...patch } }) : updateSettings({ section: { ...settings.section, ...patch } })} /> : <>
          <section className="inspector-section"><h2>신발 샘플 치수<span className="unit-label">mm</span></h2>
            {project.model ? <><p className="section-description">가져온 파일은 ‘정렬’에서 이동·회전·균일 배율을 조절하세요.</p></> : <>
              <p className="section-description">{sampleDefinition.name}의 길이와 부위별 변화를 조절합니다. 샘플 종류를 바꿔도 조절값은 유지됩니다.</p>
              <div className="shape-fields">{SHAPE_FIELDS.map(field => <NumberField key={field.key} label={field.label} suffix="mm" value={settings.sampleShape[field.key]} min={SAMPLE_SHAPE_LIMITS[field.key][0]} max={SAMPLE_SHAPE_LIMITS[field.key][1]} step={1} onChange={value => updateSettings({ sampleShape: { ...settings.sampleShape, [field.key]: value } })} />)}</div>
              <p className="shape-field-note">길이는 목표값, 폭·높이는 기본 샘플 대비 부위별 최대 변화량입니다. +는 확대, −는 축소이며 주변으로 부드럽게 이어집니다. ‘정렬’의 배율은 추가 적용됩니다. 최종 단면 치수는 단면 검사에서 확인하세요.</p>
              <button className="button button-outline reset-transform" onClick={() => updateSettings({ sampleShape: createDefaultSampleShape() })}><RotateCcw size={14} />기본 치수로 초기화</button>
            </>}
          </section>
          {!project.model && <section className="inspector-section"><h2>편집된 모델 외곽 크기</h2><div className="size-readout">{['길이 X', '폭 Y', '높이 Z'].map((label, i) => <div key={label}><span>{label}</span><strong>{modelInfo.dimensions[i].toFixed(2)}<small>mm</small></strong></div>)}</div>
            <p className="section-description">현재 정렬·배율을 포함한 월드 축 기준 크기입니다. 라스트와 참조 이미지는 독립적으로 유지됩니다.</p>
            <button className="button button-primary full-width" disabled={!stlAvailable || stlPending} onClick={() => void exportCurrentShoe()}>{stlPending ? <Loader2 className="spin" size={14} /> : <Download size={14} />}현재 신발 STL 저장</button>
            <p className="section-description">mm 단위 · 현재 정렬 포함 · 색상 제외. 컬렉션의 다운로드는 편집 전 기본 샘플입니다.</p>
          </section>}
        </>}
        <div className="inspector-note"><span className="note-symbol">i</span><p>이미지 윤곽과 라스트를 비교하는 도구입니다. 실제 설계에는 치수와 여유 공간을 함께 검토하세요.</p></div>
        </div>
      </aside>
    </div>
    {mobilePanel && <button className="mobile-scrim" aria-label="패널 닫기" onClick={() => setMobilePanel(null)} />}
    {notice && <div className={`toast ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.type === 'success' ? <Check size={17} /> : <CircleHelp size={17} />}<span>{notice.message}</span><button aria-label="알림 닫기" onClick={() => setNotice(null)}><X size={15} /></button></div>}
    {modal === 'grade' && selected.image && <Dialog open wide title={PLANE_LABELS[selectedPlane].name + ' · 2D 비율 및 그레이딩'} onClose={() => setModal(null)}>
      <ImageGrading plane={selected} axis={PLANE_LABELS[selectedPlane].axis} dimensions={settings.dimensions} apply={(imageWidthMm,imageOffsetMm) => {
        updatePlane(selectedPlane,{imageWidthMm,imageOffsetMm,visible:true}); setModal(null);
        notify(PLANE_LABELS[selectedPlane].name + ' 이미지 크기를 변경했습니다.');
      }}/>
    </Dialog>}
    {modal === 'calibrate' && selected.image && <Dialog open wide title={PLANE_LABELS[selectedPlane].name + ' 이미지 실측 보정'} onClose={() => setModal(null)}>
      <ImageCalibration plane={selected} axis={PLANE_LABELS[selectedPlane].axis} dimensions={settings.dimensions} apply={imageWidthMm => {
        updatePlane(selectedPlane, {imageWidthMm, visible: true}); setModal(null);
        notify(PLANE_LABELS[selectedPlane].name + ' 이미지의 실측 크기를 적용했습니다.');
      }}/>
    </Dialog>}
    <Dialog open={modal === 'share'} title="같은 형상을, 함께 검토하세요" onClose={() => setModal(null)}>
      <p className="dialog-description">참조 이미지, 신발과 라스트 모델, 각각의 정렬값을 하나의 프로젝트로 저장합니다.</p>
      <div className="share-preview"><span className="share-icon"><Box size={28} strokeWidth={1.3} /></span><div><strong>{project.title}</strong><p>{modelName}<span>참조 이미지 {importedCount}개</span></p></div></div>
      <div className="share-section"><h3><Link2 size={17} />저장된 프로젝트 링크</h3><p>현재 상태를 서버에 저장합니다. 이후 수정한 내용은 새 링크로 공유하세요.</p>
        {shareUrl ? <div className="share-link-row"><input aria-label="공유 링크" readOnly value={shareUrl} onFocus={e => e.target.select()} /><button className="button button-primary" onClick={() => void copyLink()}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? '복사됨' : '복사'}</button></div> :
          <button className="button button-primary full-width" onClick={() => void createShare()} disabled={sharing}>{sharing ? <Loader2 className="spin" size={16} /> : <Share2 size={16} />}{sharing ? '프로젝트를 저장하는 중' : '프로젝트 저장 · 링크 만들기'}</button>}
        <p className="sharing-access-note">프로젝트 링크의 접근 범위는 사이트의 공유 설정을 따릅니다. 공유 전에 사이트 공개 범위를 확인하세요.</p>
      </div>
      <div className="share-section file-share"><div><h3><FileJson size={17} />프로젝트 파일</h3><p>이미지와 모델을 포함한 파일을 전달할 수도 있습니다.</p></div><button className="button button-outline" onClick={exportFile}><Download size={16} />파일 저장</button></div>
    </Dialog>
    <Dialog open={modal === 'help'} title={`${APP_NAME} 사용 가이드 · v${APP_VERSION}`} onClose={() => setModal(null)}>
      <p className="dialog-description">여섯 방향의 이미지, 신발, 라스트를 같은 좌표계에서 검토합니다.</p>
      <div className="guide-resource-links">
        <button className="button button-outline" onClick={() => setModal('dimensions')}>예제 기준 치수표</button>
        <button className="button button-outline" onClick={() => setModal('references')}>예제 참고 화면</button>
      </div>
      <ol className="guide-steps"><li><span>01</span><div><h3>신발과 라스트를 함께 배치합니다</h3><p>신발 파일을 불러온 뒤, ‘라스트 불러오기’로 신골을 별도로 추가하세요. 오른쪽 ‘정렬’에서 두 모델의 위치·회전·배율을 각각 맞추고 ‘보기’에서 불투명도를 조절합니다. 실제 파일의 단위와 위쪽 축도 확인하세요.</p></div></li>
        <li><span>02</span><div><h3>참조 이미지를 등록합니다</h3><p>‘PNG 저장’에서 외측·윗면·정면·후면을 생성하고 ‘4면 참조로 적용’을 누르면 캡처 위치와 크기에 맞춰 네 면이 배치됩니다. 개별 PNG와 ZIP으로 저장하거나 내측과 바닥면을 포함한 여섯 방향의 정사영 이미지는 왼쪽 참조 이미지에서 직접 등록할 수 있습니다.</p></div></li>
        <li><span>03</span><div><h3>단면과 두 모델 사이 간격을 봅니다</h3><p>오른쪽 ‘단면’에서 X·Y·Z 방향과 절단 위치를 선택하세요. 신발과 라스트의 단면 윤곽, 단면 안의 최소 경계 간격을 확인할 수 있습니다. 이 값은 전체 표면 간격이나 착화 적합성을 뜻하지 않습니다.</p></div></li>
        <li><span>04</span><div><h3>샘플의 국부 치수를 조절합니다</h3><p>오른쪽 ‘치수’에서 길이·발볼 폭·뒤꿈치 폭·앞코 높이·발등 높이를 편집하세요. 개념 샘플에 적용되며, 수정한 현재 모델은 STL로 내보낼 수 있습니다. 불러온 파일과 라스트는 이 편집의 대상이 아닙니다.</p></div></li>
        <li><span>05</span><div><h3>설계안을 저장하고 비교·공유합니다</h3><p>상단 ‘버전’에서 이름을 붙여 저장한 뒤 ‘겹쳐 비교’로 보라색 저장본과 현재 설계를 비교하세요. 버전을 불러오기 전 작업은 자동 백업됩니다. 버전 목록은 이 브라우저에 보관되며, 다른 사람에게는 ‘공유’ 링크나 프로젝트 파일로 현재 설계를 전달하세요.</p></div></li></ol>
      <div className="guide-note"><Ruler size={18} /><p>거리 측정은 모델 표면의 두 점 사이 직선거리입니다. 둘레·곡면 길이나 착화 적합성을 판정하지 않습니다.</p></div>
      <div className="guide-note"><ImageIcon size={18} /><p>기본 이미지는 제공된 치수표의 도면 영역입니다. 내장 신발은 개념 샘플이며, 참조 사진이나 실제 라스트를 복원한 형상이 아닙니다.</p></div>
    </Dialog>
    <Dialog open={modal === 'versions'} title="설계 버전 · 저장과 비교" onClose={() => setModal(null)} wide>
      {modal === 'versions' && <DesignVersionsPanel project={project} canSave={ready && !busy && captureAvailable && !lastLoading} comparison={comparison} onRestore={restoreDesign} onCompare={compareVersion} onStopComparison={() => setComparison(null)} />}
    </Dialog>
    {/* Changed: mount only while open, so captured PNG previews are released on close. */}
    <Dialog open={modal === 'capture'} title="모델 참조 이미지 · PNG" onClose={() => setModal(null)} wide>
      {modal === 'capture' ? <ReferenceCapturePanel modelName={project.model?.name ?? sampleDefinition.name} capture={captureReferences} onScreenshot={() => setScreenshotToken(n => n + 1)} onApply={applyCaptureImages} /> : null}
    </Dialog>
    <Dialog open={modal === 'dimensions'} title="SHOOB F240 · 기준 치수표" onClose={() => setModal(null)} wide>
      <ReferenceDimensions onApply={() => { updateSettings({ dimensions: [REFERENCE_DIMENSIONS.length, REFERENCE_DIMENSIONS.width, REFERENCE_DIMENSIONS.height], referenceCenter: null }); notify('기준 프레임에 제공하신 외곽 치수를 적용했습니다.'); }} />
    </Dialog>
    <Dialog open={modal === 'references'} title="요청 참고 화면" onClose={() => setModal(null)} wide>
      <p className="dialog-description">제공하신 원본 자료입니다. 치수표 이미지는 기준 프레임과 수치 조회에 반영했습니다. 실제 라스트 비교에는 3D 파일을 불러오세요.</p>
      <h3 className="source-section-title">네 방향 치수표</h3>
      <div className="reference-gallery">{EXAMPLE_PLANES.map(key => <figure key={key}><a href={`/references/dimensions-${key}.png`} target="_blank" rel="noreferrer"><img src={`/references/dimensions-${key}.png`} alt={`${PLANE_LABELS[key].name} 원본 치수표`} loading="lazy" /></a><figcaption>{PLANE_LABELS[key].name} · 원본 치수표</figcaption></figure>)}</div>
      <h3 className="source-section-title">다측면 배치와 라스트 참고</h3>
      <div className="reference-gallery">{[1, 2, 3, 4, 5].map(n => <figure key={n}><img src={`/references/reference-${n}.png`} alt={n <= 3 ? `제공된 다측면 뷰 참고 ${n}` : `제공된 라스트 참고 ${n - 3}`} loading="lazy" /><figcaption>{n <= 3 ? `다측면 뷰 0${n}` : `라스트 0${n - 3}`}</figcaption></figure>)}</div>
    </Dialog>
    <Dialog open={modal === 'reset'} title="샘플 프로젝트로 초기화할까요?" onClose={() => setModal(null)}>
      <p className="dialog-description">현재 작업 공간이 샘플로 바뀝니다. 현재 형상이 필요하면 먼저 프로젝트 파일을 저장하세요. 이미 만든 공유 링크는 유지됩니다.</p>
      <div className="dialog-actions"><button className="button button-outline" onClick={exportFile}><Download size={16} />현재 파일 저장</button><button className="button button-primary" onClick={() => void resetSample()}>샘플로 초기화</button></div>
    </Dialog>
  </div>;
}
