import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { QrMatrixData } from '../qr/qrGenerator.ts';
import {
  SEASON_CONFIGS,
  computeSeasonPoses,
  type SeasonId,
  type VoxelPose,
} from '../seasons/seasonConfigs.ts';
import { AnimalSystem } from './AnimalSystem.ts';
import { BotanicalTree } from './BotanicalTree.ts';
import { FloraSystem } from './FloraSystem.ts';

export type ViewMode = '3d' | 'qr';

export interface SceneFrameState {
  viewMode: ViewMode;
  qrRevealFactor: number;
  isDragging: boolean;
  season: SeasonId;
}

export interface SceneCallbacks {
  onStateChange?: (state: SceneFrameState) => void;
}

interface CameraAnimState {
  active: boolean;
  elapsed: number;
  duration: number;
  startPolar: number;
  targetPolar: number;
  startAzimuth: number;
  targetAzimuth: number;
  startZoom: number;
  targetZoom: number;
  startTargetY: number;
  targetTargetY: number;
}

interface FallenDetail {
  x: number;
  z: number;
  scaleX: number;
  scaleZ: number;
  yaw: number;
  colorIdx: 0 | 1 | 2;
}

const FALLEN_DETAIL_COLORS: Record<SeasonId, [string, string, string]> = {
  spring: ['#ffb3cc', '#ffe3ee', '#ff7aa8'],
  summer: ['#9bd458', '#f5d742', '#d7eb9a'],
  autumn: ['#c93824', '#e36722', '#ffd15c'],
  winter: ['#ffffff', '#dbeafe', '#e2e8f0'],
};

const PARTICLE_COUNT = 200;
const MORPH_DURATION_SEC = 1.1;
const CAMERA_RADIUS = 160;
const ISO_POLAR = THREE.MathUtils.degToRad(54);
const ISO_AZIMUTH = THREE.MathUtils.degToRad(45);
const QR_POLAR = 0.0002;
const QR_AZIMUTH = 0;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function shortestAngleDelta(from: number, to: number): number {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function lerpColorHex(
  out: THREE.Color,
  aHex: string,
  bHex: string,
  t: number,
  tmp: THREE.Color,
): THREE.Color {
  out.set(aHex);
  tmp.set(bHex);
  return out.lerp(tmp, t);
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class VoxelTreeScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: SceneCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly controls: OrbitControls;

  // Lights
  private readonly ambientLight: THREE.AmbientLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly dirLight: THREE.DirectionalLight;

  // Courtyard floor (Quiet Zone — stays visible for QR scanning)
  private readonly groundMesh: THREE.Mesh;
  private readonly groundMat: THREE.MeshStandardMaterial;

  // Real QR mosaic tiles (embossed subtle stone/moss in 3D → seasonal high-contrast QR ink in top-down)
  private readonly tileGeom: THREE.BoxGeometry;
  private readonly voxelMat: THREE.MeshStandardMaterial;
  private readonly voxelMesh: THREE.InstancedMesh;

  // Non-QR decorations (smoothly fade to 0 when polarAngle < 18 deg)
  private readonly decorGroup: THREE.Group;
  private readonly plinthMesh: THREE.Mesh;
  private readonly plinthMat: THREE.MeshStandardMaterial;
  private readonly borderApronMesh: THREE.Mesh;
  private readonly borderApronMat: THREE.MeshStandardMaterial;
  private readonly shadowPlateMesh: THREE.Mesh;
  private readonly shadowPlateMat: THREE.MeshBasicMaterial;

  // Painterly organic botanical hero tree
  private readonly botanicalTree: BotanicalTree;

  // Rich multi-species courtyard & perimeter flora (shrubs, ferns, 3D flowers, mushrooms, pebbles, grass)
  private readonly floraSystem: FloraSystem;

  // Delicate fallen petals / clover blossoms / autumn leaves / frost crystals on courtyard floor
  private readonly fallenData: FallenDetail[];
  private readonly fallenGeom: THREE.BoxGeometry;
  private readonly fallenMat: THREE.MeshStandardMaterial;
  private readonly fallenMesh: THREE.InstancedMesh;

  // Animated seasonal voxel animals strolling across the open courtyard
  private readonly animalSystem: AnimalSystem;

  // Weather particles (200 instances inside decorGroup)
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particleMat: THREE.MeshBasicMaterial;
  private readonly particleX: Float32Array;
  private readonly particleY: Float32Array;
  private readonly particleZ: Float32Array;
  private readonly particlePhase: Float32Array;
  private readonly particleSpeedMul: Float32Array;
  private readonly particleColorIdx: Uint8Array;
  private readonly particleScaleMul: Float32Array;

  // QR & Season morph state
  private qrData: QrMatrixData;
  private posesBySeason: Record<SeasonId, VoxelPose[]>;
  private startPoses: VoxelPose[];
  private currentPoses: VoxelPose[];
  private fromSeason: SeasonId;
  private toSeason: SeasonId;
  private morphProgress = 1;
  private morphElapsed = MORPH_DURATION_SEC;

  // Interaction & Camera state
  private viewMode: ViewMode = '3d';
  private isDragging = false;
  private qrRevealFactor = 0;
  private decorVisibility = 1;
  private lastVoxelQrFactor = -1;
  private lastFallenDv = -1;
  private voxelDirty = true;
  private fallenDirty = true;
  private idleTime = 0;
  private lastBgCss = '';
  private currentBgTop = new THREE.Color();
  private currentBgMid = new THREE.Color();
  private currentBgBottom = new THREE.Color();
  private currentQrBg = new THREE.Color();
  private pointerDownPos: { x: number; y: number; time: number } | null = null;
  private cameraAnim: CameraAnimState = {
    active: false,
    elapsed: 0,
    duration: 0.95,
    startPolar: ISO_POLAR,
    targetPolar: ISO_POLAR,
    startAzimuth: ISO_AZIMUTH,
    targetAzimuth: ISO_AZIMUTH,
    startZoom: 1,
    targetZoom: 1,
    startTargetY: 0,
    targetTargetY: 0,
  };
  private readonly frustumHalf: number;
  private readonly baseTargetY = 16.0;

  // Scratch objects (zero per-frame allocations)
  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();
  private readonly _color2 = new THREE.Color();
  private readonly _color3 = new THREE.Color();
  private readonly _spherical = new THREE.Spherical();
  private readonly _offset = new THREE.Vector3();

  // Bound event listeners
  private readonly boundResize: () => void;
  private readonly boundPointerDown: (e: PointerEvent) => void;
  private readonly boundPointerUp: (e: PointerEvent) => void;
  private readonly boundControlsStart: () => void;
  private readonly boundControlsEnd: () => void;

  private lastReportedViewMode: ViewMode = '3d';
  private lastReportedDragging = false;
  private lastReportedQrActive = false;

  constructor(
    canvas: HTMLCanvasElement,
    initialQr: QrMatrixData,
    initialSeason: SeasonId,
    callbacks: SceneCallbacks = {},
  ) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.qrData = initialQr;
    this.fromSeason = initialSeason;
    this.toSeason = initialSeason;

    const groundSize = initialQr.size + initialQr.quietZone * 2;
    this.frustumHalf = groundSize * 0.72;

    const isMobile =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;

    this.scene = new THREE.Scene();

    // Strict OrthographicCamera eliminates perspective distortion so top-down view aligns perfectly
    this.camera = new THREE.OrthographicCamera(-40, 40, 40, -40, 0.5, 500);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.enablePan = false;
    this.controls.minPolarAngle = QR_POLAR;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.1;
    this.controls.minZoom = 0.65;
    this.controls.maxZoom = 2.6;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.9;

    // Soft gallery daylight rig
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.56);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xfff8fb, 0xd8cfb8, 1.25);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff8f2, 1.65);
    this.dirLight.position.set(-42, 76, 48);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.03;
    const shadowHalf = groundSize * 0.85;
    this.dirLight.shadow.camera.left = -shadowHalf;
    this.dirLight.shadow.camera.right = shadowHalf;
    this.dirLight.shadow.camera.top = shadowHalf * 1.15;
    this.dirLight.shadow.camera.bottom = -shadowHalf;
    this.dirLight.shadow.camera.near = 5;
    this.dirLight.shadow.camera.far = 220;
    this.scene.add(this.dirLight);

    // Courtyard ground plane (also serves as QR Quiet Zone)
    this.groundMat = new THREE.MeshStandardMaterial({
      color: 0xf6f1ea,
      roughness: 0.95,
      metalness: 0.0,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0,
    });
    this.groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), this.groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = 0;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // Real QR mosaic tiles (flat embossed stones in 3D → sharp high-contrast seasonal QR in top-down)
    this.tileGeom = new THREE.BoxGeometry(1, 1, 1);
    this.voxelMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
    });
    // Pre-allocate full QR grid capacity so live recipient URL updates swap in place without rebuild
    this.voxelMesh = new THREE.InstancedMesh(
      this.tileGeom,
      this.voxelMat,
      initialQr.size * initialQr.size,
    );
    this.voxelMesh.count = initialQr.modules.length;
    this.voxelMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.voxelMesh.receiveShadow = true;
    this.voxelMesh.frustumCulled = false;
    this.scene.add(this.voxelMesh);

    // Non-QR decor group (smoothly fades to 0 as polarAngle approaches < 18 deg)
    this.decorGroup = new THREE.Group();
    this.scene.add(this.decorGroup);

    // Slim refined light-gray architectural plinth slab (exact Image 1 & Image 2 edge!)
    this.plinthMat = new THREE.MeshStandardMaterial({
      color: 0xcbc6be,
      roughness: 0.88,
      metalness: 0.02,
      transparent: true,
      opacity: 1,
    });
    this.plinthMesh = new THREE.Mesh(
      new THREE.BoxGeometry(groundSize + 0.5, 1.1, groundSize + 0.5),
      this.plinthMat,
    );
    this.plinthMesh.position.y = -0.56;
    this.plinthMesh.receiveShadow = true;
    this.decorGroup.add(this.plinthMesh);

    // Continuous grassy border strip frame beneath the outer Quiet Zone grass right to the plinth rim
    this.borderApronMat = new THREE.MeshStandardMaterial({
      color: SEASON_CONFIGS[initialSeason].borderTile3dColor,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 1,
    });
    this.borderApronMesh = new THREE.Mesh(
      this.buildBorderApronGeometry(groundSize, initialQr.size - 3.2),
      this.borderApronMat,
    );
    this.borderApronMesh.position.y = 0.025;
    this.borderApronMesh.receiveShadow = true;
    this.decorGroup.add(this.borderApronMesh);

    // Very soft ambient drop plate beneath plinth
    this.shadowPlateMat = new THREE.MeshBasicMaterial({
      color: 0x3b352f,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
    });
    const plateGeom = new THREE.PlaneGeometry(groundSize + 8, groundSize + 8);
    plateGeom.rotateX(-Math.PI / 2);
    this.shadowPlateMesh = new THREE.Mesh(plateGeom, this.shadowPlateMat);
    this.shadowPlateMesh.position.y = -1.6;
    this.decorGroup.add(this.shadowPlateMesh);

    // Painterly organic botanical hero tree (lighter & crisper on mobile)
    this.botanicalTree = new BotanicalTree(initialSeason, isMobile);
    this.decorGroup.add(this.botanicalTree.group);

    // Balanced multi-species flora covering inner pockets & border rim
    this.floraSystem = new FloraSystem(initialQr, initialSeason, isMobile);
    this.decorGroup.add(this.floraSystem.group);

    // Delicate fallen petals / blossoms / leaves / frost crystals on courtyard floor
    this.fallenData = this.generateFallenDetails(initialQr.size);
    this.fallenGeom = new THREE.BoxGeometry(1, 0.05, 1);
    this.fallenMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 1,
    });
    this.fallenMesh = new THREE.InstancedMesh(
      this.fallenGeom,
      this.fallenMat,
      this.fallenData.length,
    );
    this.fallenMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fallenMesh.receiveShadow = true;
    this.fallenMesh.frustumCulled = false;
    this.decorGroup.add(this.fallenMesh);

    // Animated seasonal voxel animals walking/flying through the open courtyard
    this.animalSystem = new AnimalSystem(initialQr.size);
    this.decorGroup.add(this.animalSystem.group);

    // Weather particles (200 instances inside decorGroup)
    this.particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const pGeom = new THREE.OctahedronGeometry(0.55, 0);
    this.particleMesh = new THREE.InstancedMesh(pGeom, this.particleMat, PARTICLE_COUNT);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    this.particleX = new Float32Array(PARTICLE_COUNT);
    this.particleY = new Float32Array(PARTICLE_COUNT);
    this.particleZ = new Float32Array(PARTICLE_COUNT);
    this.particlePhase = new Float32Array(PARTICLE_COUNT);
    this.particleSpeedMul = new Float32Array(PARTICLE_COUNT);
    this.particleColorIdx = new Uint8Array(PARTICLE_COUNT);
    this.particleScaleMul = new Float32Array(PARTICLE_COUNT);
    this.seedParticles(groundSize);
    this.decorGroup.add(this.particleMesh);

    // Precompute courtyard mosaic poses for all 4 seasons
    this.posesBySeason = {
      spring: computeSeasonPoses('spring', initialQr),
      summer: computeSeasonPoses('summer', initialQr),
      autumn: computeSeasonPoses('autumn', initialQr),
      winter: computeSeasonPoses('winter', initialQr),
    };
    this.startPoses = this.posesBySeason[initialSeason].map((p) => ({ ...p }));
    this.currentPoses = this.posesBySeason[initialSeason].map((p) => ({ ...p }));
    this.setSeason(initialSeason, true);

    // Position camera cleanly in gallery 3D Isometric view
    this.controls.target.set(0, this.baseTargetY, 0);
    this._spherical.set(CAMERA_RADIUS, ISO_POLAR, ISO_AZIMUTH);
    this._offset.setFromSpherical(this._spherical);
    this.camera.position.copy(this.controls.target).add(this._offset);
    this.camera.lookAt(this.controls.target);
    this.controls.update();

    // Event bindings
    this.boundResize = () => this.resize();
    this.boundPointerDown = (e: PointerEvent) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
    };
    this.boundPointerUp = (e: PointerEvent) => {
      if (!this.pointerDownPos) return;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      const elapsed = performance.now() - this.pointerDownPos.time;
      this.pointerDownPos = null;
      if (dist < 6 && elapsed < 350) {
        this.toggleViewMode();
      }
    };
    this.boundControlsStart = () => {
      this.isDragging = true;
      this.cameraAnim.active = false;
      this.emitStateIfChanged();
    };
    this.boundControlsEnd = () => {
      this.isDragging = false;
      this._offset.copy(this.camera.position).sub(this.controls.target);
      this._spherical.setFromVector3(this._offset);
      const polarDeg = THREE.MathUtils.radToDeg(this._spherical.phi);
      if (polarDeg < 14) {
        this.viewMode = 'qr';
      } else if (polarDeg > 24) {
        this.viewMode = '3d';
      }
      this.emitStateIfChanged();
    };

    window.addEventListener('resize', this.boundResize);
    canvas.addEventListener('pointerdown', this.boundPointerDown);
    canvas.addEventListener('pointerup', this.boundPointerUp);
    this.controls.addEventListener('start', this.boundControlsStart);
    this.controls.addEventListener('end', this.boundControlsEnd);

    this.resize();
    this.update(0);
  }

  private buildBorderApronGeometry(outerSize: number, innerSize: number): THREE.ShapeGeometry {
    const ho = outerSize / 2;
    const hi = innerSize / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-ho, -ho);
    shape.lineTo(ho, -ho);
    shape.lineTo(ho, ho);
    shape.lineTo(-ho, ho);
    shape.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-hi, -hi);
    hole.lineTo(-hi, hi);
    hole.lineTo(hi, hi);
    hole.lineTo(hi, -hi);
    hole.closePath();
    shape.holes.push(hole);

    const geom = new THREE.ShapeGeometry(shape);
    geom.rotateX(-Math.PI / 2);
    return geom;
  }

  private generateFallenDetails(qrSize: number): FallenDetail[] {
    const rand = seededRand(772299);
    const list: FallenDetail[] = [];
    const maxR = (qrSize - 1) * 0.42;
    for (let i = 0; i < 64; i += 1) {
      const a = rand() * Math.PI * 2;
      const d = Math.pow(rand(), 0.7) * maxR;
      const roll = rand();
      const colorIdx: 0 | 1 | 2 = roll < 0.38 ? 0 : roll < 0.74 ? 1 : 2;
      list.push({
        x: Math.cos(a) * d,
        z: Math.sin(a) * d,
        scaleX: 0.38 + rand() * 0.44,
        scaleZ: 0.26 + rand() * 0.32,
        yaw: rand() * Math.PI * 2,
        colorIdx,
      });
    }
    return list;
  }

  private seedParticles(groundSize: number): void {
    const span = groundSize * 0.94;
    const maxY = 44;
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      this.particleX[i] = (Math.random() - 0.5) * span;
      this.particleY[i] = Math.random() * maxY + 2.0;
      this.particleZ[i] = (Math.random() - 0.5) * span;
      this.particlePhase[i] = Math.random() * Math.PI * 2;
      this.particleSpeedMul[i] = 0.65 + Math.random() * 0.78;
      this.particleColorIdx[i] = i % 4;
      this.particleScaleMul[i] = 0.7 + Math.random() * 0.68;
    }
  }

  public setSeason(target: SeasonId, instant = false): void {
    this.botanicalTree.setSeason(target, instant);
    this.floraSystem.setSeason(target, instant);

    if (instant) {
      this.fromSeason = target;
      this.toSeason = target;
      this.morphElapsed = MORPH_DURATION_SEC;
      this.morphProgress = 1;
      const poses = this.posesBySeason[target];
      for (let i = 0; i < poses.length; i += 1) {
        Object.assign(this.startPoses[i], poses[i]);
        Object.assign(this.currentPoses[i], poses[i]);
      }
      this.voxelDirty = true;
      this.fallenDirty = true;
      this.emitStateIfChanged();
      return;
    }

    if (target === this.toSeason && this.morphProgress >= 1) return;

    for (let i = 0; i < this.currentPoses.length; i += 1) {
      Object.assign(this.startPoses[i], this.currentPoses[i]);
    }
    this.fromSeason = this.toSeason;
    this.toSeason = target;
    this.morphElapsed = 0;
    this.morphProgress = 0;
    this.voxelDirty = true;
    this.fallenDirty = true;
    this.emitStateIfChanged();
  }

  public updateQr(newQr: QrMatrixData): void {
    if (newQr.size !== this.qrData.size) {
      return;
    }
    this.qrData = newQr;
    this.posesBySeason = {
      spring: computeSeasonPoses('spring', newQr),
      summer: computeSeasonPoses('summer', newQr),
      autumn: computeSeasonPoses('autumn', newQr),
      winter: computeSeasonPoses('winter', newQr),
    };
    this.voxelMesh.count = newQr.modules.length;
    const activePoses = this.posesBySeason[this.toSeason];
    this.startPoses = activePoses.map((p) => ({ ...p }));
    this.currentPoses = activePoses.map((p) => ({ ...p }));
    this.morphProgress = 1;
    this.morphElapsed = MORPH_DURATION_SEC;
    this.voxelDirty = true;
    this.voxelMesh.instanceMatrix.needsUpdate = true;
    if (this.voxelMesh.instanceColor) {
      this.voxelMesh.instanceColor.needsUpdate = true;
    }
  }

  public setViewMode(mode: ViewMode): void {
    this.viewMode = mode;
    this._offset.copy(this.camera.position).sub(this.controls.target);
    this._spherical.setFromVector3(this._offset);
    const currentPolar = this._spherical.phi;
    const currentAzimuth = this._spherical.theta;

    if (mode === 'qr') {
      this.cameraAnim = {
        active: true,
        elapsed: 0,
        duration: 0.9,
        startPolar: currentPolar,
        targetPolar: QR_POLAR,
        startAzimuth: currentAzimuth,
        targetAzimuth: currentAzimuth + shortestAngleDelta(currentAzimuth, QR_AZIMUTH),
        startZoom: this.camera.zoom,
        targetZoom: 1.18,
        startTargetY: this.controls.target.y,
        targetTargetY: 0,
      };
    } else {
      this.cameraAnim = {
        active: true,
        elapsed: 0,
        duration: 0.95,
        startPolar: currentPolar,
        targetPolar: ISO_POLAR,
        startAzimuth: currentAzimuth,
        targetAzimuth: currentAzimuth + shortestAngleDelta(currentAzimuth, ISO_AZIMUTH),
        startZoom: this.camera.zoom,
        targetZoom: 1.0,
        startTargetY: this.controls.target.y,
        targetTargetY: this.baseTargetY,
      };
    }
    this.emitStateIfChanged();
  }

  public toggleViewMode(): void {
    this.setViewMode(this.viewMode === '3d' ? 'qr' : '3d');
  }

  public getState(): SceneFrameState {
    return {
      viewMode: this.viewMode,
      qrRevealFactor: this.qrRevealFactor,
      isDragging: this.isDragging,
      season: this.toSeason,
    };
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    if (width <= 0 || height <= 0) return;

    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    const halfH = aspect >= 1 ? this.frustumHalf : this.frustumHalf / aspect;
    const halfW = halfH * aspect;

    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  public exportPng(): void {
    this.renderer.render(this.scene, this.camera);

    const w = this.canvas.width;
    const h = this.canvas.height;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, w * 0.45, h);
    grad.addColorStop(0, `#${this.currentBgTop.getHexString()}`);
    grad.addColorStop(0.5, `#${this.currentBgMid.getHexString()}`);
    grad.addColorStop(1, `#${this.currentBgBottom.getHexString()}`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const glowAlpha = 1 - this.qrRevealFactor;
    if (glowAlpha > 0.02) {
      const cfg = SEASON_CONFIGS[this.toSeason];
      ctx.save();
      ctx.globalAlpha = glowAlpha;
      const gA = ctx.createRadialGradient(w * 0.2, h * 0.22, 0, w * 0.2, h * 0.22, Math.max(w, h) * 0.45);
      gA.addColorStop(0, cfg.backdrop.glowA);
      gA.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gA;
      ctx.fillRect(0, 0, w, h);

      const gB = ctx.createRadialGradient(w * 0.82, h * 0.78, 0, w * 0.82, h * 0.78, Math.max(w, h) * 0.42);
      gB.addColorStop(0, cfg.backdrop.glowB);
      gB.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gB;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    ctx.drawImage(this.canvas, 0, 0, w, h);

    const link = document.createElement('a');
    link.download = `voxel-qr-tree-${this.toSeason}-${this.viewMode}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
  }

  private emitStateIfChanged(): void {
    const qrActive = this.qrRevealFactor > 0.05;
    if (
      this.viewMode !== this.lastReportedViewMode ||
      this.isDragging !== this.lastReportedDragging ||
      qrActive !== this.lastReportedQrActive
    ) {
      this.lastReportedViewMode = this.viewMode;
      this.lastReportedDragging = this.isDragging;
      this.lastReportedQrActive = qrActive;
      this.callbacks.onStateChange?.(this.getState());
    }
  }

  public update(dtSec: number): void {
    const dt = Math.min(dtSec, 0.05);
    this.idleTime += dt;

    // 1. Update season morph timer
    if (this.morphProgress < 1) {
      this.morphElapsed += dt;
      this.morphProgress = Math.min(1, this.morphElapsed / MORPH_DURATION_SEC);
    }
    const envBlend = easeInOutCubic(this.morphProgress);
    const fromCfg = SEASON_CONFIGS[this.fromSeason];
    const toCfg = SEASON_CONFIGS[this.toSeason];

    // 2. Camera animation or subtle idle sway
    if (this.cameraAnim.active) {
      this.cameraAnim.elapsed += dt;
      const rawT = Math.min(1, this.cameraAnim.elapsed / this.cameraAnim.duration);
      const t = easeInOutCubic(rawT);

      const polar = THREE.MathUtils.lerp(this.cameraAnim.startPolar, this.cameraAnim.targetPolar, t);
      const azimuth = THREE.MathUtils.lerp(
        this.cameraAnim.startAzimuth,
        this.cameraAnim.targetAzimuth,
        t,
      );
      const zoom = THREE.MathUtils.lerp(this.cameraAnim.startZoom, this.cameraAnim.targetZoom, t);
      const targetY = THREE.MathUtils.lerp(
        this.cameraAnim.startTargetY,
        this.cameraAnim.targetTargetY,
        t,
      );

      this.controls.target.set(0, targetY, 0);
      this._spherical.set(CAMERA_RADIUS, polar, azimuth);
      this._offset.setFromSpherical(this._spherical);
      this.camera.position.copy(this.controls.target).add(this._offset);
      this.camera.zoom = zoom;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.controls.target);

      if (rawT >= 1) {
        this.cameraAnim.active = false;
        const prevDamping = this.controls.enableDamping;
        this.controls.enableDamping = false;
        this.controls.update();
        this.controls.enableDamping = prevDamping;
      }
    } else {
      this.controls.update();
      if (!this.isDragging && this.viewMode === '3d' && this.qrRevealFactor < 0.05) {
        const polar = this.controls.getPolarAngle();
        const azimuth = this.controls.getAzimuthalAngle() + Math.sin(this.idleTime * 0.32) * dt * 0.075;
        this._spherical.set(CAMERA_RADIUS, polar, azimuth);
        this._offset.setFromSpherical(this._spherical);
        this.camera.position.copy(this.controls.target).add(this._offset);
        this.camera.lookAt(this.controls.target);
      }
    }

    // 3. Compute normalized QR reveal factor & decor fade from live camera polar angle
    this._offset.copy(this.camera.position).sub(this.controls.target);
    this._spherical.setFromVector3(this._offset);
    const polarDeg = THREE.MathUtils.radToDeg(this._spherical.phi);
    this.qrRevealFactor = THREE.MathUtils.smoothstep(22 - polarDeg, 0, 18);
    this.decorVisibility = THREE.MathUtils.smoothstep(polarDeg, 6, 18);
    this.emitStateIfChanged();

    // 4. Blend seasonal QR background, backdrop gradients & PBR lighting
    lerpColorHex(this.currentQrBg, fromCfg.qrBgColor, toCfg.qrBgColor, envBlend, this._color2);
    lerpColorHex(this.currentBgTop, fromCfg.backdrop.top, toCfg.backdrop.top, envBlend, this._color2);
    lerpColorHex(this.currentBgMid, fromCfg.backdrop.mid, toCfg.backdrop.mid, envBlend, this._color2);
    lerpColorHex(
      this.currentBgBottom,
      fromCfg.backdrop.bottom,
      toCfg.backdrop.bottom,
      envBlend,
      this._color2,
    );
    this.currentBgTop.lerp(this.currentQrBg, this.qrRevealFactor);
    this.currentBgMid.lerp(this.currentQrBg, this.qrRevealFactor);
    this.currentBgBottom.lerp(this.currentQrBg, this.qrRevealFactor);

    const glowOpacity = (1 - this.qrRevealFactor).toFixed(3);
    const bgCss = `#${this.currentBgTop.getHexString()}|#${this.currentBgMid.getHexString()}|#${this.currentBgBottom.getHexString()}|${toCfg.id}|${glowOpacity}`;
    if (bgCss !== this.lastBgCss) {
      this.lastBgCss = bgCss;
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--bg-top', `#${this.currentBgTop.getHexString()}`);
      rootStyle.setProperty('--bg-mid', `#${this.currentBgMid.getHexString()}`);
      rootStyle.setProperty('--bg-bottom', `#${this.currentBgBottom.getHexString()}`);
      rootStyle.setProperty('--glow-a', toCfg.backdrop.glowA);
      rootStyle.setProperty('--glow-b', toCfg.backdrop.glowB);
      rootStyle.setProperty('--glow-opacity', glowOpacity);
    }

    lerpColorHex(this._color, fromCfg.lighting.sunColor, toCfg.lighting.sunColor, envBlend, this._color2);
    this.dirLight.color.copy(this._color);
    const sunInt = THREE.MathUtils.lerp(
      fromCfg.lighting.sunIntensity,
      toCfg.lighting.sunIntensity,
      envBlend,
    );
    this.dirLight.intensity = sunInt * (1 - this.qrRevealFactor);
    this.dirLight.position.set(
      THREE.MathUtils.lerp(fromCfg.lighting.sunPos[0], toCfg.lighting.sunPos[0], envBlend),
      THREE.MathUtils.lerp(fromCfg.lighting.sunPos[1], toCfg.lighting.sunPos[1], envBlend),
      THREE.MathUtils.lerp(fromCfg.lighting.sunPos[2], toCfg.lighting.sunPos[2], envBlend),
    );

    lerpColorHex(this._color, fromCfg.lighting.hemiSky, toCfg.lighting.hemiSky, envBlend, this._color2);
    this.hemiLight.color.copy(this._color);
    lerpColorHex(
      this._color,
      fromCfg.lighting.hemiGround,
      toCfg.lighting.hemiGround,
      envBlend,
      this._color2,
    );
    this.hemiLight.groundColor.copy(this._color);
    this.hemiLight.intensity =
      THREE.MathUtils.lerp(fromCfg.lighting.hemiIntensity, toCfg.lighting.hemiIntensity, envBlend) *
      (1 - this.qrRevealFactor);

    // Lift saturated tree-matched QR ink colors brightly & cleanly against ACES tone mapping
    this.ambientLight.intensity = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(
        fromCfg.lighting.ambientIntensity,
        toCfg.lighting.ambientIntensity,
        envBlend,
      ),
      Math.PI * 1.15,
      this.qrRevealFactor,
    );

    lerpColorHex(this._color, fromCfg.groundColor, toCfg.groundColor, envBlend, this._color2);
    this.groundMat.color.copy(this._color).lerp(this.currentQrBg, this.qrRevealFactor);
    this.groundMat.emissive.copy(this.currentQrBg);
    this.groundMat.emissiveIntensity = this.qrRevealFactor * 2.8;

    // 5. Update courtyard mosaic / QR tiles (only when morphing, QR blending, or dirty)
    this.voxelMat.roughness = THREE.MathUtils.lerp(0.9, 1.0, this.qrRevealFactor);
    const modules = this.qrData.modules;
    const targetPoses = this.posesBySeason[this.toSeason];
    const qrFactor = this.qrRevealFactor;
    const needVoxelUpdate =
      this.voxelDirty || this.morphProgress < 1 || Math.abs(qrFactor - this.lastVoxelQrFactor) > 0.001;

    if (needVoxelUpdate) {
      this.voxelDirty = false;
      this.lastVoxelQrFactor = qrFactor;
      for (let i = 0; i < modules.length; i += 1) {
        const mod = modules[i];
        const sp = this.startPoses[i];
        const tp = targetPoses[i];
        const cp = this.currentPoses[i];

        const localRaw = THREE.MathUtils.clamp(
          this.morphProgress * 1.22 - (mod.radiusNorm / 1.415) * 0.22,
          0,
          1,
        );
        const localT = easeInOutCubic(localRaw);

        cp.y = sp.y + (tp.y - sp.y) * localT;
        cp.scaleY = sp.scaleY + (tp.scaleY - sp.scaleY) * localT;
        cp.scaleXZ = sp.scaleXZ + (tp.scaleXZ - sp.scaleXZ) * localT;
        cp.r = sp.r + (tp.r - sp.r) * localT;
        cp.g = sp.g + (tp.g - sp.g) * localT;
        cp.b = sp.b + (tp.b - sp.b) * localT;
        cp.qrR = sp.qrR + (tp.qrR - sp.qrR) * localT;
        cp.qrG = sp.qrG + (tp.qrG - sp.qrG) * localT;
        cp.qrB = sp.qrB + (tp.qrB - sp.qrB) * localT;

        const finalScaleXZ = THREE.MathUtils.lerp(cp.scaleXZ, 1.006, qrFactor);
        this._dummy.position.set(mod.x, cp.y, mod.z);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(finalScaleXZ, cp.scaleY, finalScaleXZ);
        this._dummy.updateMatrix();
        this.voxelMesh.setMatrixAt(i, this._dummy.matrix);

        this._color.setRGB(cp.r, cp.g, cp.b);
        this._color2.setRGB(cp.qrR, cp.qrG, cp.qrB);
        this._color.lerp(this._color2, qrFactor);
        this.voxelMesh.setColorAt(i, this._color);
      }
      this.voxelMesh.instanceMatrix.needsUpdate = true;
      if (this.voxelMesh.instanceColor) {
        this.voxelMesh.instanceColor.needsUpdate = true;
      }
    }

    // 6. Update decorGroup (fades cleanly to 0 for polarAngle < 18 deg)
    const dv = this.decorVisibility;
    this.decorGroup.visible = dv > 0.005;
    if (this.decorGroup.visible) {
      // Slim architectural plinth & continuous grassy border apron
      lerpColorHex(this._color, fromCfg.plinthColor, toCfg.plinthColor, envBlend, this._color2);
      this.plinthMat.color.copy(this._color);
      this.plinthMat.opacity = dv;
      lerpColorHex(
        this._color,
        fromCfg.borderTile3dColor,
        toCfg.borderTile3dColor,
        envBlend,
        this._color2,
      );
      this.borderApronMat.color.copy(this._color);
      this.borderApronMat.opacity = dv;
      this.shadowPlateMat.opacity = 0.07 * dv;

      // Painterly hero botanical tree (striped bark + inner branches + 1,550 crossed leaf cards + winter star)
      this.botanicalTree.update(dt, this.idleTime, dv);

      // Multi-species flora (flowering shrubs, ferns, 3D flowers, mushrooms, pebbles, swaying grass)
      this.floraSystem.update(dt, this.idleTime, dv);

      // Delicate fallen petals / leaves / frost sparkles (only when morphing or fading)
      this.fallenMat.opacity = 0.92 * dv;
      const needFallenUpdate =
        this.fallenDirty || this.morphProgress < 1 || Math.abs(dv - this.lastFallenDv) > 0.001;
      if (needFallenUpdate) {
        this.fallenDirty = false;
        this.lastFallenDv = dv;
        const fromFall = FALLEN_DETAIL_COLORS[this.fromSeason];
        const toFall = FALLEN_DETAIL_COLORS[this.toSeason];
        for (let i = 0; i < this.fallenData.length; i += 1) {
          const fd = this.fallenData[i];
          this._dummy.position.set(fd.x, 0.12, fd.z);
          this._dummy.rotation.set(0, fd.yaw, 0);
          this._dummy.scale.set(fd.scaleX * dv, dv, fd.scaleZ * dv);
          this._dummy.updateMatrix();
          this.fallenMesh.setMatrixAt(i, this._dummy.matrix);
          lerpColorHex(this._color, fromFall[fd.colorIdx], toFall[fd.colorIdx], envBlend, this._color2);
          this.fallenMesh.setColorAt(i, this._color);
        }
        this.fallenMesh.instanceMatrix.needsUpdate = true;
        if (this.fallenMesh.instanceColor) {
          this.fallenMesh.instanceColor.needsUpdate = true;
        }
      }

      // Animated seasonal voxel animals strolling across the open courtyard
      this.animalSystem.update(dt, this.idleTime, this.fromSeason, this.toSeason, envBlend, dv);

      // Weather particles
      this.updateParticles(dt, fromCfg, toCfg, envBlend, dv);
    }

    this.renderer.render(this.scene, this.camera);
  }

  private updateParticles(
    dt: number,
    fromCfg: (typeof SEASON_CONFIGS)[SeasonId],
    toCfg: (typeof SEASON_CONFIGS)[SeasonId],
    envBlend: number,
    dv: number,
  ): void {
    const pFrom = fromCfg.particles;
    const pTo = toCfg.particles;

    const fallDirFrom = pFrom.riseUp ? -1 : 1;
    const fallDirTo = pTo.riseUp ? -1 : 1;
    const signedSpeed = THREE.MathUtils.lerp(
      pFrom.fallSpeed * fallDirFrom,
      pTo.fallSpeed * fallDirTo,
      envBlend,
    );
    const swayAmp = THREE.MathUtils.lerp(pFrom.swayAmp, pTo.swayAmp, envBlend);
    const swayFreq = THREE.MathUtils.lerp(pFrom.swayFreq, pTo.swayFreq, envBlend);
    const spiralAmp = THREE.MathUtils.lerp(pFrom.spiralAmp, pTo.spiralAmp, envBlend);
    const spinSpeed = THREE.MathUtils.lerp(pFrom.spinSpeed, pTo.spinSpeed, envBlend);
    const sx = THREE.MathUtils.lerp(pFrom.scaleXYZ[0], pTo.scaleXYZ[0], envBlend);
    const sy = THREE.MathUtils.lerp(pFrom.scaleXYZ[1], pTo.scaleXYZ[1], envBlend);
    const sz = THREE.MathUtils.lerp(pFrom.scaleXYZ[2], pTo.scaleXYZ[2], envBlend);

    this.particleMat.opacity = 0.88 * dv;

    const groundSpan = (this.qrData.size + this.qrData.quietZone * 2) * 0.94;
    const maxY = 44;

    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const phase = this.particlePhase[i];
      const sm = this.particleSpeedMul[i];

      this.particleY[i] -= signedSpeed * sm * dt;
      if (this.particleY[i] < 1.2) {
        this.particleY[i] = maxY;
      } else if (this.particleY[i] > maxY + 0.8) {
        this.particleY[i] = 1.6;
      }

      const t = this.idleTime * swayFreq + phase;
      const dx = Math.sin(t) * swayAmp + Math.cos(t * 1.35) * spiralAmp;
      const dz = Math.cos(t * 0.85) * swayAmp + Math.sin(t * 1.35) * spiralAmp;

      let px = this.particleX[i] + dx;
      let pz = this.particleZ[i] + dz;
      const limit = groundSpan * 0.54;
      if (px > limit) px -= groundSpan;
      if (px < -limit) px += groundSpan;
      if (pz > limit) pz -= groundSpan;
      if (pz < -limit) pz += groundSpan;

      const scaleMul = this.particleScaleMul[i] * dv;
      this._dummy.position.set(px, this.particleY[i], pz);
      this._dummy.rotation.set(
        this.idleTime * spinSpeed * sm + phase,
        this.idleTime * spinSpeed * 0.7 + phase,
        phase * 0.5,
      );
      this._dummy.scale.set(sx * scaleMul, sy * scaleMul, sz * scaleMul);
      this._dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._dummy.matrix);

      const cIdx = this.particleColorIdx[i];
      lerpColorHex(
        this._color,
        pFrom.colors[cIdx % pFrom.colors.length],
        pTo.colors[cIdx % pTo.colors.length],
        envBlend,
        this._color3,
      );
      this.particleMesh.setColorAt(i, this._color);
    }

    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    window.removeEventListener('resize', this.boundResize);
    this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
    this.canvas.removeEventListener('pointerup', this.boundPointerUp);
    this.controls.removeEventListener('start', this.boundControlsStart);
    this.controls.removeEventListener('end', this.boundControlsEnd);

    this.controls.dispose();
    this.tileGeom.dispose();
    this.voxelMat.dispose();
    this.voxelMesh.dispose();
    this.groundMesh.geometry.dispose();
    this.groundMat.dispose();
    this.plinthMesh.geometry.dispose();
    this.plinthMat.dispose();
    this.borderApronMesh.geometry.dispose();
    this.borderApronMat.dispose();
    this.shadowPlateMesh.geometry.dispose();
    this.shadowPlateMat.dispose();
    this.botanicalTree.dispose();
    this.floraSystem.dispose();
    this.fallenGeom.dispose();
    this.fallenMat.dispose();
    this.fallenMesh.dispose();
    this.animalSystem.dispose();
    this.particleMesh.geometry.dispose();
    this.particleMat.dispose();
    this.particleMesh.dispose();
    this.renderer.dispose();
  }
}
