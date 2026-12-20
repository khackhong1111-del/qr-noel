import * as THREE from 'three';
import type { SeasonId } from '../seasons/seasonConfigs.ts';

interface PathPoint {
  x: number;
  z: number;
}

// Closed normalized winding garden lanes routed cleanly around ALL 14 trees across
// all 4 seasonal groves (clear of trunks and strictly inside the grassy outer border).
const GROUND_LOOP_INNER: readonly PathPoint[] = [
  { x: 0.0, z: -0.36 },
  { x: 0.27, z: -0.23 },
  { x: 0.30, z: 0.06 },
  { x: 0.19, z: 0.31 },
  { x: -0.10, z: 0.29 },
  { x: -0.28, z: 0.10 },
  { x: -0.29, z: -0.19 },
  { x: -0.19, z: -0.35 },
];

const GROUND_LOOP_OUTER: readonly PathPoint[] = [
  { x: 0.0, z: -0.69 },
  { x: 0.69, z: -0.63 },
  { x: 0.73, z: -0.06 },
  { x: 0.74, z: 0.61 },
  { x: 0.23, z: 0.73 },
  { x: -0.27, z: 0.71 },
  { x: -0.73, z: 0.56 },
  { x: -0.75, z: -0.23 },
  { x: -0.56, z: -0.63 },
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleClosedLoop(
  pts: readonly PathPoint[],
  u: number,
  half: number,
): { x: number; z: number; vx: number; vz: number } {
  const n = pts.length;
  const wrapped = ((u % 1) + 1) % 1;
  const scaled = wrapped * n;
  const i1 = Math.floor(scaled) % n;
  const t = scaled - Math.floor(scaled);
  const p0 = pts[(i1 - 1 + n) % n];
  const p1 = pts[i1];
  const p2 = pts[(i1 + 1) % n];
  const p3 = pts[(i1 + 2) % n];

  const x = catmullRom(p0.x, p1.x, p2.x, p3.x, t) * half;
  const z = catmullRom(p0.z, p1.z, p2.z, p3.z, t) * half;

  const eps = 0.004;
  const uNext = wrapped + eps;
  const sNext = (uNext % 1) * n;
  const j1 = Math.floor(sNext) % n;
  const tn = sNext - Math.floor(sNext);
  const q0 = pts[(j1 - 1 + n) % n];
  const q1 = pts[j1];
  const q2 = pts[(j1 + 1) % n];
  const q3 = pts[(j1 + 2) % n];
  const nx = catmullRom(q0.x, q1.x, q2.x, q3.x, tn) * half;
  const nz = catmullRom(q0.z, q1.z, q2.z, q3.z, tn) * half;

  return { x, z, vx: nx - x, vz: nz - z };
}

export function getGrovePathSamples(qrSize: number, samplesPerLoop = 64): PathPoint[] {
  const half = (qrSize - 1) / 2;
  const out: PathPoint[] = [];
  for (let i = 0; i < samplesPerLoop; i += 1) {
    const u = i / samplesPerLoop;
    const a = sampleClosedLoop(GROUND_LOOP_INNER, u, half);
    const b = sampleClosedLoop(GROUND_LOOP_OUTER, u, half);
    out.push({ x: a.x, z: a.z }, { x: b.x, z: b.z });
  }
  return out;
}

export function sampleSantaFlight(u: number): {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
} {
  const ang = (((u % 1) + 1) % 1) * Math.PI * 2;
  const x = Math.cos(ang) * 23.0;
  const z = Math.sin(ang) * 21.0;
  const y = 30.0 + Math.sin(ang * 2.0) * 3.8;
  const vx = -Math.sin(ang) * 23.0 * Math.PI * 2;
  const vz = Math.cos(ang) * 21.0 * Math.PI * 2;
  const vy = Math.cos(ang * 2.0) * 3.8 * Math.PI * 4;
  return { x, y, z, vx, vy, vz };
}

export function getSantaFlightSamples(count = 64): Array<{ x: number; y: number; z: number }> {
  const out: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const s = sampleSantaFlight(i / count);
    out.push({ x: s.x, y: s.y, z: s.z });
  }
  return out;
}

interface WalkerEntry {
  root: THREE.Group;
  path: readonly PathPoint[];
  u: number;
  speed: number;
  dir: 1 | -1;
  phase: number;
  kind: 'bunny' | 'shiba' | 'deer' | 'sheep' | 'fox' | 'raccoon' | 'squirrel' | 'reindeer' | 'penguin' | 'polarbear';
  legs: THREE.Object3D[];
  tail?: THREE.Object3D;
  wings?: THREE.Object3D[];
}

interface FlyerEntry {
  root: THREE.Group;
  leftWing: THREE.Object3D;
  rightWing: THREE.Object3D;
  u: number;
  speed: number;
  radiusX: number;
  radiusZ: number;
  baseY: number;
  bobAmp: number;
  phase: number;
  flapSpeed: number;
}

export class AnimalSystem {
  public readonly group = new THREE.Group();

  private readonly unitBox = new THREE.BoxGeometry(1, 1, 1);
  private readonly materials: THREE.Material[] = [];
  private readonly matCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly squadGroups: Record<SeasonId, THREE.Group>;
  private readonly walkers: Record<SeasonId, WalkerEntry[]>;
  private readonly flyers: Record<SeasonId, FlyerEntry[]>;
  private readonly half: number;

  // Flying Santa Claus + 3-Reindeer Sleigh + 18-sparkle Golden Stardust Trail (Winter)
  private santaRoot!: THREE.Group;
  private santaWaveArm!: THREE.Group;
  private readonly santaReindeer: Array<{
    root: THREE.Group;
    legs: THREE.Object3D[];
    tail: THREE.Object3D;
    phase: number;
  }> = [];
  private santaU = 0.18;
  private santaTrailGeom!: THREE.OctahedronGeometry;
  private santaTrailMat!: THREE.MeshBasicMaterial;
  private santaTrailMesh!: THREE.InstancedMesh;
  private readonly _trailDummy = new THREE.Object3D();
  private readonly _trailColor = new THREE.Color();
  private readonly _trailColors = ['#ffd166', '#fff3b0', '#e0f2fe'].map((h) => new THREE.Color(h));

  constructor(qrSize: number) {
    this.half = (qrSize - 1) / 2;
    this.squadGroups = {
      spring: new THREE.Group(),
      summer: new THREE.Group(),
      autumn: new THREE.Group(),
      winter: new THREE.Group(),
    };
    this.walkers = { spring: [], summer: [], autumn: [], winter: [] };
    this.flyers = { spring: [], summer: [], autumn: [], winter: [] };

    this.buildSpringSquad();
    this.buildSummerSquad();
    this.buildAutumnSquad();
    this.buildWinterSquad();

    this.group.add(
      this.squadGroups.spring,
      this.squadGroups.summer,
      this.squadGroups.autumn,
      this.squadGroups.winter,
    );
  }

  private getMat(hex: string, emissiveHex?: string, emissiveIntensity = 0): THREE.MeshStandardMaterial {
    const key = `${hex}|${emissiveHex ?? ''}|${emissiveIntensity}`;
    const existing = this.matCache.get(key);
    if (existing) return existing;

    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.65,
      metalness: 0.04,
      transparent: true,
      opacity: 1,
      emissive: emissiveHex ? new THREE.Color(emissiveHex) : new THREE.Color(0x000000),
      emissiveIntensity,
    });
    this.matCache.set(key, mat);
    this.materials.push(mat);
    return mat;
  }

  private box(
    sx: number,
    sy: number,
    sz: number,
    x: number,
    y: number,
    z: number,
    hex: string,
    emissiveHex?: string,
    emissiveIntensity = 0,
  ): THREE.Mesh {
    const m = new THREE.Mesh(this.unitBox, this.getMat(hex, emissiveHex, emissiveIntensity));
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  private makeLegPivot(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    hex: string,
  ): THREE.Group {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    const leg = this.box(w, h, d, 0, -h * 0.5, 0, hex);
    p.add(leg);
    return p;
  }

  // High-contrast Chestnut/Caramel Bunny (pops vividly against pink/cream courtyard!)
  private createBunny(coatHex: string, scale: number): {
    root: THREE.Group;
    legs: THREE.Object3D[];
    tail: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    root.add(
      this.box(0.95, 0.72, 1.32, 0, 0.62, 0, coatHex),
      this.box(0.76, 0.66, 0.72, 0, 1.12, 0.58, coatHex),
      this.box(0.22, 0.16, 0.16, 0, 1.04, 0.96, '#ff4d88'),
      this.box(0.14, 0.14, 0.08, -0.22, 1.2, 0.93, '#18181b'),
      this.box(0.14, 0.14, 0.08, 0.22, 1.2, 0.93, '#18181b'),
      this.box(0.22, 0.82, 0.16, -0.22, 1.76, 0.45, coatHex),
      this.box(0.12, 0.56, 0.06, -0.22, 1.76, 0.54, '#ff8fab'),
      this.box(0.22, 0.82, 0.16, 0.22, 1.76, 0.45, coatHex),
      this.box(0.12, 0.56, 0.06, 0.22, 1.76, 0.54, '#ff8fab'),
    );
    const tail = this.box(0.46, 0.46, 0.46, 0, 0.66, -0.78, '#ffffff');
    root.add(tail);
    const legs: THREE.Object3D[] = [
      this.makeLegPivot(-0.32, 0.34, 0.42, 0.26, 0.34, 0.32, '#ffffff'),
      this.makeLegPivot(0.32, 0.34, 0.42, 0.26, 0.34, 0.32, '#ffffff'),
      this.makeLegPivot(-0.34, 0.38, -0.44, 0.3, 0.38, 0.46, '#fff5f8'),
      this.makeLegPivot(0.34, 0.38, -0.44, 0.3, 0.38, 0.46, '#fff5f8'),
    ];
    root.add(...legs);
    return { root, legs, tail };
  }

  // Iconic Golden Shiba Inu / Corgi Pup
  private createShiba(scale: number): {
    root: THREE.Group;
    legs: THREE.Object3D[];
    tail: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    root.add(
      this.box(0.96, 0.78, 1.62, 0, 0.94, 0, '#e08e36'),      // golden torso
      this.box(0.84, 0.32, 1.48, 0, 0.66, 0.04, '#fffaf0'),   // cream belly
      this.box(0.84, 0.72, 0.78, 0, 1.38, 0.88, '#e08e36'),   // head
      this.box(0.76, 0.38, 0.42, 0, 1.24, 1.26, '#fffaf0'),   // fluffy cheeks & snout
      this.box(0.18, 0.14, 0.14, 0, 1.32, 1.48, '#18181b'),   // nose
      this.box(0.14, 0.14, 0.08, -0.24, 1.5, 1.28, '#18181b'),// eye L
      this.box(0.14, 0.14, 0.08, 0.24, 1.5, 1.28, '#18181b'), // eye R
      // Upright pointed Shiba ears
      this.box(0.24, 0.36, 0.18, -0.28, 1.88, 0.78, '#c97422'),
      this.box(0.24, 0.36, 0.18, 0.28, 1.88, 0.78, '#c97422'),
    );
    // Curled wagging Shiba tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 1.28, -0.82);
    tailPivot.add(
      this.box(0.28, 0.56, 0.28, 0, 0.26, -0.14, '#e08e36'),
      this.box(0.26, 0.26, 0.34, 0, 0.52, 0.06, '#fffaf0'),
    );
    root.add(tailPivot);
    const legs: THREE.Object3D[] = [
      this.makeLegPivot(-0.3, 0.58, 0.54, 0.24, 0.58, 0.24, '#fffaf0'),
      this.makeLegPivot(0.3, 0.58, 0.54, 0.24, 0.58, 0.24, '#fffaf0'),
      this.makeLegPivot(-0.3, 0.58, -0.54, 0.24, 0.58, 0.24, '#fffaf0'),
      this.makeLegPivot(0.3, 0.58, -0.54, 0.24, 0.58, 0.24, '#fffaf0'),
    ];
    root.add(...legs);
    return { root, legs, tail: tailPivot };
  }

  private createDeer(isStag: boolean, scale: number): {
    root: THREE.Group;
    legs: THREE.Object3D[];
    tail: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    root.add(
      this.box(1.02, 0.92, 2.05, 0, 1.62, 0, '#b87333'),
      this.box(1.06, 0.22, 0.22, 0, 1.98, -0.35, '#fff3d6'),
      this.box(1.06, 0.2, 0.2, 0, 1.85, 0.25, '#fff3d6'),
      this.box(0.56, 1.02, 0.54, 0, 2.28, 0.85, '#b87333'),
      this.box(0.62, 0.56, 0.92, 0, 2.75, 1.16, '#c68642'),
      this.box(0.24, 0.18, 0.16, 0, 2.66, 1.64, '#2d1c10'),
      this.box(0.14, 0.14, 0.08, -0.32, 2.82, 1.24, '#18181b'),
      this.box(0.14, 0.14, 0.08, 0.32, 2.82, 1.24, '#18181b'),
    );
    if (isStag) {
      root.add(
        this.box(0.14, 0.85, 0.14, -0.28, 3.4, 0.96, '#5c361d'),
        this.box(0.45, 0.12, 0.12, -0.46, 3.55, 0.96, '#5c361d'),
        this.box(0.12, 0.36, 0.12, -0.62, 3.72, 0.96, '#5c361d'),
        this.box(0.14, 0.85, 0.14, 0.28, 3.4, 0.96, '#5c361d'),
        this.box(0.45, 0.12, 0.12, 0.46, 3.55, 0.96, '#5c361d'),
        this.box(0.12, 0.36, 0.12, 0.62, 3.72, 0.96, '#5c361d'),
      );
    } else {
      root.add(
        this.box(0.18, 0.28, 0.12, -0.26, 3.06, 0.92, '#b87333'),
        this.box(0.18, 0.28, 0.12, 0.26, 3.06, 0.92, '#b87333'),
      );
    }
    const tail = this.box(0.32, 0.36, 0.36, 0, 1.78, -1.12, '#fff8eb');
    root.add(tail);
    const legs: THREE.Object3D[] = [
      this.makeLegPivot(-0.32, 1.22, 0.72, 0.24, 1.22, 0.24, '#7a4620'),
      this.makeLegPivot(0.32, 1.22, 0.72, 0.24, 1.22, 0.24, '#7a4620'),
      this.makeLegPivot(-0.32, 1.22, -0.72, 0.24, 1.22, 0.24, '#7a4620'),
      this.makeLegPivot(0.32, 1.22, -0.72, 0.24, 1.22, 0.24, '#7a4620'),
    ];
    root.add(...legs);
    return { root, legs, tail };
  }

  // Iconic Fluffy White Black-Faced Sheep
  private createSheep(scale: number): {
    root: THREE.Group;
    legs: THREE.Object3D[];
    tail: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    root.add(
      // Puffy cloud-white wool torso
      this.box(1.24, 1.05, 1.56, 0, 1.12, 0, '#ffffff'),
      this.box(1.06, 0.32, 1.32, 0, 1.68, 0, '#f8fafc'),
      // High-contrast charcoal-black head & floppy ears
      this.box(0.68, 0.68, 0.74, 0, 1.36, 0.96, '#22252a'),
      this.box(0.14, 0.14, 0.08, -0.22, 1.48, 1.34, '#f8fafc'),
      this.box(0.14, 0.14, 0.08, 0.22, 1.48, 1.34, '#f8fafc'),
      this.box(0.28, 0.18, 0.24, -0.44, 1.5, 0.88, '#18181b'),
      this.box(0.28, 0.18, 0.24, 0.44, 1.5, 0.88, '#18181b'),
      this.box(0.62, 0.24, 0.56, 0, 1.76, 0.88, '#ffffff'), // fluffy wool tuft on forehead
    );
    const tail = this.box(0.38, 0.38, 0.34, 0, 1.14, -0.88, '#f1f5f9');
    root.add(tail);
    const legs: THREE.Object3D[] = [
      this.makeLegPivot(-0.36, 0.68, 0.5, 0.24, 0.68, 0.24, '#22252a'),
      this.makeLegPivot(0.36, 0.68, 0.5, 0.24, 0.68, 0.24, '#22252a'),
      this.makeLegPivot(-0.36, 0.68, -0.5, 0.24, 0.68, 0.24, '#22252a'),
      this.makeLegPivot(0.36, 0.68, -0.5, 0.24, 0.68, 0.24, '#22252a'),
    ];
    root.add(...legs);
    return { root, legs, tail };
  }

  private createFox(scale: number): {
    root: THREE.Group;
    legs: THREE.Object3D[];
    tail: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    root.add(
      this.box(0.92, 0.72, 1.65, 0, 0.92, 0, '#e8590c'),
      this.box(0.68, 0.54, 0.42, 0, 0.88, 0.72, '#fffaf0'),
      this.box(0.76, 0.62, 0.74, 0, 1.26, 0.92, '#e8590c'),
      this.box(0.38, 0.28, 0.44, 0, 1.14, 1.44, '#fffaf0'),
      this.box(0.18, 0.14, 0.12, 0, 1.2, 1.68, '#18181b'),
      this.box(0.14, 0.14, 0.08, -0.22, 1.36, 1.28, '#18181b'),
      this.box(0.14, 0.14, 0.08, 0.22, 1.36, 1.28, '#18181b'),
      this.box(0.24, 0.36, 0.18, -0.24, 1.72, 0.82, '#e8590c'),
      this.box(0.2, 0.16, 0.16, -0.24, 1.9, 0.82, '#18181b'),
      this.box(0.24, 0.36, 0.18, 0.24, 1.72, 0.82, '#e8590c'),
      this.box(0.2, 0.16, 0.16, 0.24, 1.9, 0.82, '#18181b'),
    );
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 1.0, -0.82);
    tailPivot.add(
      this.box(0.5, 0.5, 1.0, 0, 0.08, -0.48, '#e8590c'),
      this.box(0.46, 0.46, 0.46, 0, 0.1, -1.1, '#ffffff'),
    );
    root.add(tailPivot);
    const legs: THREE.Object3D[] = [
      this.makeLegPivot(-0.28, 0.62, 0.56, 0.24, 0.62, 0.24, '#18181b'),
      this.makeLegPivot(0.28, 0.62, 0.56, 0.24, 0.62, 0.24, '#18181b'),
      this.makeLegPivot(-0.28, 0.62, -0.56, 0.24, 0.62, 0.24, '#18181b'),
      this.makeLegPivot(0.28, 0.62, -0.56, 0.24, 0.62, 0.24, '#18181b'),
    ];
    root.add(...legs);
    return { root, legs, tail: tailPivot };
  }

  // Unmistakable Masked Raccoon (bandit eye mask + ringed striped tail!)
  private createRaccoon(scale: number): {
    root: THREE.Group;
    legs: THREE.Object3D[];
    tail: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    root.add(
      this.box(0.98, 0.78, 1.52, 0, 0.82, 0, '#7c8594'),       // silver-gray torso
      this.box(0.84, 0.66, 0.72, 0, 1.12, 0.88, '#94a3b8'),    // head
      this.box(0.88, 0.26, 0.22, 0, 1.16, 1.18, '#18181b'),    // iconic bandit mask!
      this.box(0.12, 0.12, 0.08, -0.24, 1.18, 1.3, '#ffffff'),
      this.box(0.12, 0.12, 0.08, 0.24, 1.18, 1.3, '#ffffff'),
      this.box(0.42, 0.26, 0.36, 0, 0.96, 1.32, '#f8fafc'),    // white snout
      this.box(0.16, 0.14, 0.12, 0, 1.0, 1.52, '#18181b'),     // nose
      this.box(0.22, 0.26, 0.14, -0.28, 1.54, 0.78, '#475569'),
      this.box(0.22, 0.26, 0.14, 0.28, 1.54, 0.78, '#475569'),
    );
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.88, -0.76);
    tailPivot.add(
      this.box(0.44, 0.4, 0.36, 0, 0.05, -0.2, '#18181b'),
      this.box(0.44, 0.4, 0.34, 0, 0.06, -0.54, '#94a3b8'),
      this.box(0.42, 0.38, 0.34, 0, 0.07, -0.86, '#18181b'),
      this.box(0.4, 0.36, 0.3, 0, 0.08, -1.16, '#94a3b8'),
    );
    root.add(tailPivot);
    const legs: THREE.Object3D[] = [
      this.makeLegPivot(-0.3, 0.5, 0.48, 0.24, 0.5, 0.24, '#18181b'),
      this.makeLegPivot(0.3, 0.5, 0.48, 0.24, 0.5, 0.24, '#18181b'),
      this.makeLegPivot(-0.3, 0.5, -0.48, 0.24, 0.5, 0.24, '#18181b'),
      this.makeLegPivot(0.3, 0.5, -0.48, 0.24, 0.5, 0.24, '#18181b'),
    ];
    root.add(...legs);
    return { root, legs, tail: tailPivot };
  }

  private createSquirrel(scale: number): {
    root: THREE.Group;
    legs: THREE.Object3D[];
    tail: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    root.add(
      this.box(0.64, 0.56, 0.94, 0, 0.56, 0, '#9c4f24'),
      this.box(0.54, 0.48, 0.54, 0, 0.92, 0.44, '#b85d28'),
      this.box(0.14, 0.2, 0.12, -0.18, 1.24, 0.38, '#9c4f24'),
      this.box(0.14, 0.2, 0.12, 0.18, 1.24, 0.38, '#9c4f24'),
    );
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.65, -0.45);
    tailPivot.add(
      this.box(0.42, 1.05, 0.46, 0, 0.46, -0.2, '#b85d28'),
      this.box(0.44, 0.46, 0.64, 0, 1.0, 0.08, '#e67e22'),
    );
    root.add(tailPivot);
    const legs: THREE.Object3D[] = [
      this.makeLegPivot(-0.2, 0.32, 0.28, 0.18, 0.32, 0.2, '#7a3b1a'),
      this.makeLegPivot(0.2, 0.32, 0.28, 0.18, 0.32, 0.2, '#7a3b1a'),
      this.makeLegPivot(-0.2, 0.34, -0.28, 0.2, 0.34, 0.28, '#7a3b1a'),
      this.makeLegPivot(0.2, 0.34, -0.28, 0.2, 0.34, 0.28, '#7a3b1a'),
    ];
    root.add(...legs);
    return { root, legs, tail: tailPivot };
  }

  private createReindeer(isRudolph: boolean, scale: number): {
    root: THREE.Group;
    legs: THREE.Object3D[];
    tail: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    root.add(
      this.box(1.12, 0.98, 2.15, 0, 1.72, 0, '#5c361d'),
      // Festive bright red Christmas saddle blanket!
      this.box(1.2, 0.68, 1.05, 0, 1.88, -0.1, '#d62828'),
      this.box(1.24, 0.14, 1.1, 0, 1.56, -0.1, '#ffd166'),
      this.box(0.92, 0.32, 1.65, 0, 1.32, 0, '#b58d6b'),
      this.box(0.6, 1.06, 0.62, 0, 2.38, 0.88, '#5c361d'),
      this.box(0.68, 0.6, 0.98, 0, 2.86, 1.24, '#7d4f2e'),
      isRudolph
        ? this.box(0.32, 0.3, 0.3, 0, 2.78, 1.76, '#ef233c', '#ff2a40', 1.35)
        : this.box(0.22, 0.18, 0.18, 0, 2.76, 1.75, '#18181b'),
      this.box(0.16, 0.95, 0.16, -0.32, 3.58, 1.04, '#e6be6c'),
      this.box(0.48, 0.14, 0.14, -0.5, 3.74, 1.04, '#e6be6c'),
      this.box(0.14, 0.4, 0.14, -0.66, 3.92, 1.04, '#ffd166'),
      this.box(0.16, 0.95, 0.16, 0.32, 3.58, 1.04, '#e6be6c'),
      this.box(0.48, 0.14, 0.14, 0.5, 3.74, 1.04, '#e6be6c'),
      this.box(0.14, 0.4, 0.14, 0.66, 3.92, 1.04, '#ffd166'),
      this.box(0.76, 0.26, 0.76, 0, 2.08, 0.88, '#d62828'),
    );
    const tail = this.box(0.34, 0.36, 0.34, 0, 1.9, -1.18, '#f8fafc');
    root.add(tail);
    const legs: THREE.Object3D[] = [
      this.makeLegPivot(-0.34, 1.28, 0.76, 0.25, 1.28, 0.25, '#3b2111'),
      this.makeLegPivot(0.34, 1.28, 0.76, 0.25, 1.28, 0.25, '#3b2111'),
      this.makeLegPivot(-0.34, 1.28, -0.76, 0.25, 1.28, 0.25, '#3b2111'),
      this.makeLegPivot(0.34, 1.28, -0.76, 0.25, 1.28, 0.25, '#3b2111'),
    ];
    root.add(...legs);
    return { root, legs, tail };
  }

  private createPenguin(scale: number): {
    root: THREE.Group;
    legs: THREE.Object3D[];
    wings: THREE.Object3D[];
  } {
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    root.add(
      this.box(0.95, 1.32, 0.85, 0, 0.92, 0, '#0f172a'),
      this.box(0.72, 1.04, 0.24, 0, 0.88, 0.36, '#f8fafc'),
      this.box(0.84, 0.72, 0.78, 0, 1.82, 0.04, '#0f172a'),
      this.box(0.32, 0.18, 0.32, 0, 1.72, 0.52, '#f97316'),
      this.box(0.92, 0.24, 0.9, 0, 1.48, 0.02, '#e63946'),
      this.box(0.3, 0.16, 0.44, -0.26, 0.08, 0.14, '#f97316'),
      this.box(0.3, 0.16, 0.44, 0.26, 0.08, 0.14, '#f97316'),
    );
    const wingL = new THREE.Group();
    wingL.position.set(-0.54, 1.24, 0);
    wingL.add(this.box(0.18, 0.82, 0.38, -0.06, -0.32, 0, '#0f172a'));
    const wingR = new THREE.Group();
    wingR.position.set(0.54, 1.24, 0);
    wingR.add(this.box(0.18, 0.82, 0.38, 0.06, -0.32, 0, '#0f172a'));
    root.add(wingL, wingR);
    return { root, legs: [], wings: [wingL, wingR] };
  }

  // Adorable Festive Polar Bear wearing a red scarf & Santa hat (pops crisply on snow!)
  private createPolarBear(scale: number): {
    root: THREE.Group;
    legs: THREE.Object3D[];
    tail: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    root.add(
      this.box(1.38, 1.18, 2.02, 0, 1.18, 0, '#ffffff'),
      this.box(1.06, 0.92, 0.98, 0, 1.62, 1.12, '#ffffff'),
      this.box(0.46, 0.34, 0.38, 0, 1.48, 1.64, '#f1f5f9'),
      this.box(0.24, 0.18, 0.14, 0, 1.54, 1.84, '#18181b'),     // black nose
      this.box(0.16, 0.16, 0.08, -0.28, 1.78, 1.6, '#18181b'), // eyes
      this.box(0.16, 0.16, 0.08, 0.28, 1.78, 1.6, '#18181b'),
      this.box(0.26, 0.26, 0.18, -0.44, 2.12, 0.98, '#ffffff'),// round ears
      this.box(0.26, 0.26, 0.18, 0.44, 2.12, 0.98, '#ffffff'),
      // Bright red Christmas scarf & Santa hat!
      this.box(1.16, 0.28, 0.98, 0, 1.18, 0.92, '#e63946'),
      this.box(0.28, 0.62, 0.2, 0.56, 0.92, 1.06, '#e63946'),
      this.box(0.84, 0.22, 0.78, 0, 2.16, 1.12, '#ffffff'),    // hat brim
      this.box(0.64, 0.46, 0.6, 0, 2.48, 1.08, '#e63946'),     // hat cone
      this.box(0.28, 0.28, 0.28, 0, 2.78, 0.96, '#ffffff'),    // pom-pom
    );
    const tail = this.box(0.36, 0.36, 0.32, 0, 1.24, -1.08, '#f1f5f9');
    root.add(tail);
    const legs: THREE.Object3D[] = [
      this.makeLegPivot(-0.46, 0.68, 0.66, 0.38, 0.68, 0.38, '#e2e8f0'),
      this.makeLegPivot(0.46, 0.68, 0.66, 0.38, 0.68, 0.38, '#e2e8f0'),
      this.makeLegPivot(-0.46, 0.68, -0.66, 0.38, 0.68, 0.38, '#e2e8f0'),
      this.makeLegPivot(0.46, 0.68, -0.66, 0.38, 0.68, 0.38, '#e2e8f0'),
    ];
    root.add(...legs);
    return { root, legs, tail };
  }

  private createFlyer(bodyHex: string, wingHex: string, tipHex: string, scale: number): {
    root: THREE.Group;
    leftWing: THREE.Object3D;
    rightWing: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    root.add(this.box(0.28, 0.24, 0.82, 0, 0, 0, bodyHex));

    const leftWing = new THREE.Group();
    leftWing.position.set(-0.14, 0.06, 0);
    leftWing.add(
      this.box(0.82, 0.1, 0.68, -0.42, 0, 0, wingHex),
      this.box(0.28, 0.1, 0.48, -0.92, 0, 0.04, tipHex),
    );
    const rightWing = new THREE.Group();
    rightWing.position.set(0.14, 0.06, 0);
    rightWing.add(
      this.box(0.82, 0.1, 0.68, 0.42, 0, 0, wingHex),
      this.box(0.28, 0.1, 0.48, 0.92, 0, 0.04, tipHex),
    );
    root.add(leftWing, rightWing);
    return { root, leftWing, rightWing };
  }

  private buildSpringSquad(): void {
    const grp = this.squadGroups.spring;
    // 3 High-contrast Chestnut/Caramel Bunnies
    const bConfigs: Array<[string, readonly PathPoint[], number, number, 1 | -1, number]> = [
      ['#b57242', GROUND_LOOP_INNER, 0.08, 0.036, 1, 1.55],
      ['#d9a477', GROUND_LOOP_INNER, 0.56, 0.032, 1, 1.45],
      ['#9c5c34', GROUND_LOOP_OUTER, 0.24, 0.025, -1, 1.6],
    ];
    for (let i = 0; i < bConfigs.length; i += 1) {
      const [coat, path, u, speed, dir, scale] = bConfigs[i];
      const b = this.createBunny(coat, scale);
      grp.add(b.root);
      this.walkers.spring.push({
        root: b.root, path, u, speed, dir, phase: i * 2.1, kind: 'bunny', legs: b.legs, tail: b.tail,
      });
    }
    // 2 Joyful Golden Shiba Inu / Corgi Pups
    for (let i = 0; i < 2; i += 1) {
      const s = this.createShiba(1.55);
      grp.add(s.root);
      this.walkers.spring.push({
        root: s.root,
        path: i === 0 ? GROUND_LOOP_OUTER : GROUND_LOOP_INNER,
        u: i === 0 ? 0.68 : 0.34,
        speed: i === 0 ? 0.03 : 0.034,
        dir: i === 0 ? 1 : -1,
        phase: i * 2.4,
        kind: 'shiba',
        legs: s.legs,
        tail: s.tail,
      });
    }
    // 5 Vivid Magenta & Sunshine Gold Butterflies
    const palettes: Array<[string, string]> = [
      ['#ff2e82', '#ffd43b'],
      ['#ffd43b', '#ff5c93'],
      ['#ff5c93', '#ffffff'],
      ['#f06595', '#2d1c10'],
      ['#ff2e82', '#ffe066'],
    ];
    for (let i = 0; i < 5; i += 1) {
      const f = this.createFlyer('#2d1c10', palettes[i][0], palettes[i][1], 1.55);
      grp.add(f.root);
      this.flyers.spring.push({
        root: f.root,
        leftWing: f.leftWing,
        rightWing: f.rightWing,
        u: i * 0.2,
        speed: 0.13 + (i % 2) * 0.035,
        radiusX: 11 + i * 2.1,
        radiusZ: 9 + (i % 2) * 4.2,
        baseY: 11 + (i % 3) * 3.0,
        bobAmp: 1.9,
        phase: i * 1.4,
        flapSpeed: 15,
      });
    }
  }

  private buildSummerSquad(): void {
    const grp = this.squadGroups.summer;
    // 1 Grand Stag + 2 Spotted Fawns
    const dConfigs: Array<[boolean, readonly PathPoint[], number, number, 1 | -1, number]> = [
      [true, GROUND_LOOP_OUTER, 0.35, 0.022, 1, 1.55],
      [false, GROUND_LOOP_INNER, 0.12, 0.026, 1, 1.38],
      [false, GROUND_LOOP_OUTER, 0.78, 0.021, -1, 1.35],
    ];
    for (let i = 0; i < dConfigs.length; i += 1) {
      const [isStag, path, u, speed, dir, scale] = dConfigs[i];
      const d = this.createDeer(isStag, scale);
      grp.add(d.root);
      this.walkers.summer.push({
        root: d.root, path, u, speed, dir, phase: i * 1.9, kind: 'deer', legs: d.legs, tail: d.tail,
      });
    }
    // 2 Iconic Fluffy White Black-Faced Sheep
    for (let i = 0; i < 2; i += 1) {
      const sh = this.createSheep(1.55);
      grp.add(sh.root);
      this.walkers.summer.push({
        root: sh.root,
        path: i === 0 ? GROUND_LOOP_INNER : GROUND_LOOP_OUTER,
        u: i === 0 ? 0.62 : 0.08,
        speed: 0.017,
        dir: i === 0 ? -1 : 1,
        phase: i * 2.2,
        kind: 'sheep',
        legs: sh.legs,
        tail: sh.tail,
      });
    }
    // 4 Vibrant Azure-and-Gold Bluebirds
    for (let i = 0; i < 4; i += 1) {
      const f = this.createFlyer('#1d4ed8', '#38bdf8', '#ffd43b', 1.45);
      grp.add(f.root);
      this.flyers.summer.push({
        root: f.root,
        leftWing: f.leftWing,
        rightWing: f.rightWing,
        u: i * 0.25,
        speed: 0.11 + (i % 2) * 0.02,
        radiusX: 13 + i * 2.0,
        radiusZ: 11 + (i % 2) * 3.5,
        baseY: 20 + (i % 3) * 2.8,
        bobAmp: 1.6,
        phase: i * 1.8,
        flapSpeed: 11,
      });
    }
  }

  private buildAutumnSquad(): void {
    const grp = this.squadGroups.autumn;
    // 3 Vivid Red Foxes
    const foxConfigs: Array<[readonly PathPoint[], number, number, 1 | -1, number]> = [
      [GROUND_LOOP_INNER, 0.2, 0.04, 1, 1.62],
      [GROUND_LOOP_OUTER, 0.06, 0.032, 1, 1.68],
      [GROUND_LOOP_OUTER, 0.62, 0.03, -1, 1.55],
    ];
    for (let i = 0; i < foxConfigs.length; i += 1) {
      const [path, u, speed, dir, scale] = foxConfigs[i];
      const f = this.createFox(scale);
      grp.add(f.root);
      this.walkers.autumn.push({
        root: f.root, path, u, speed, dir, phase: i * 1.7, kind: 'fox', legs: f.legs, tail: f.tail,
      });
    }
    // 2 Unmistakable Masked Raccoons
    for (let i = 0; i < 2; i += 1) {
      const r = this.createRaccoon(1.55);
      grp.add(r.root);
      this.walkers.autumn.push({
        root: r.root,
        path: i === 0 ? GROUND_LOOP_OUTER : GROUND_LOOP_INNER,
        u: i === 0 ? 0.34 : 0.78,
        speed: 0.026,
        dir: i === 0 ? -1 : 1,
        phase: i * 2.0,
        kind: 'raccoon',
        legs: r.legs,
        tail: r.tail,
      });
    }
    // 2 Playful Oversized Bushy-Tail Squirrels
    for (let i = 0; i < 2; i += 1) {
      const s = this.createSquirrel(1.45);
      grp.add(s.root);
      this.walkers.autumn.push({
        root: s.root,
        path: i === 0 ? GROUND_LOOP_INNER : GROUND_LOOP_OUTER,
        u: i === 0 ? 0.52 : 0.88,
        speed: 0.048,
        dir: i === 0 ? -1 : 1,
        phase: i * 2.6,
        kind: 'squirrel',
        legs: s.legs,
        tail: s.tail,
      });
    }
    // 3 Gliding Chestnut-and-Gold Autumn Owls/Birds
    for (let i = 0; i < 3; i += 1) {
      const f = this.createFlyer('#6c3e20', '#b56e35', '#ffd166', 1.45);
      grp.add(f.root);
      this.flyers.autumn.push({
        root: f.root,
        leftWing: f.leftWing,
        rightWing: f.rightWing,
        u: i * 0.33,
        speed: 0.1 + i * 0.018,
        radiusX: 12 + i * 2.4,
        radiusZ: 10 + (i % 2) * 3.8,
        baseY: 16 + i * 2.6,
        bobAmp: 1.5,
        phase: i * 1.9,
        flapSpeed: 9,
      });
    }
  }

  private buildWinterSquad(): void {
    const grp = this.squadGroups.winter;
    // 3 Grand Christmas Reindeer (red saddle blanket + Rudolph glowing nose)
    const deerConfigs: Array<[boolean, readonly PathPoint[], number, number, 1 | -1, number]> = [
      [true, GROUND_LOOP_OUTER, 0.14, 0.028, 1, 1.58],
      [false, GROUND_LOOP_OUTER, 0.06, 0.028, 1, 1.48],
      [false, GROUND_LOOP_INNER, 0.42, 0.025, -1, 1.5],
    ];
    for (let i = 0; i < deerConfigs.length; i += 1) {
      const [isRudolph, path, u, speed, dir, scale] = deerConfigs[i];
      const r = this.createReindeer(isRudolph, scale);
      grp.add(r.root);
      this.walkers.winter.push({
        root: r.root, path, u, speed, dir, phase: i * 1.5, kind: 'reindeer', legs: r.legs, tail: r.tail,
      });
    }
    // 3 Large Tuxedo Penguins
    for (let i = 0; i < 3; i += 1) {
      const p = this.createPenguin(1.55);
      grp.add(p.root);
      this.walkers.winter.push({
        root: p.root,
        path: GROUND_LOOP_INNER,
        u: 0.02 + i * 0.075,
        speed: 0.02,
        dir: 1,
        phase: i * 1.4,
        kind: 'penguin',
        legs: p.legs,
        wings: p.wings,
      });
    }
    // 1 Festive Polar Bear wearing red scarf & Santa hat
    const pb = this.createPolarBear(1.65);
    grp.add(pb.root);
    this.walkers.winter.push({
      root: pb.root,
      path: GROUND_LOOP_OUTER,
      u: 0.56,
      speed: 0.018,
      dir: -1,
      phase: 0.8,
      kind: 'polarbear',
      legs: pb.legs,
      tail: pb.tail,
    });

    // Flying Santa Claus riding his ornate crimson sleigh pulled by 3 flying reindeer!
    this.buildSantaSleigh(grp);
  }

  private addRein(parent: THREE.Group, a: THREE.Vector3, b: THREE.Vector3): void {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const rein = this.box(0.08, 0.08, len, mid.x, mid.y, mid.z, '#ffd166', '#ffae00', 0.65);
    rein.lookAt(b);
    parent.add(rein);
  }

  private buildSantaSleigh(grp: THREE.Group): void {
    const root = new THREE.Group();
    root.scale.setScalar(1.12);

    // 3 Flying Reindeer in V-Formation (lead Rudolph w/ glowing nose!)
    const team: Array<{ isRudolph: boolean; x: number; y: number; z: number; scale: number; phase: number }> = [
      { isRudolph: true, x: 0, y: 0.25, z: 7.6, scale: 1.05, phase: 0 },
      { isRudolph: false, x: -1.15, y: 0.05, z: 4.2, scale: 0.98, phase: 1.2 },
      { isRudolph: false, x: 1.15, y: 0.05, z: 4.2, scale: 0.98, phase: 2.3 },
    ];
    for (const cfg of team) {
      const r = this.createReindeer(cfg.isRudolph, cfg.scale);
      r.root.position.set(cfg.x, cfg.y, cfg.z);
      root.add(r.root);
      this.santaReindeer.push({ root: r.root, legs: r.legs, tail: r.tail, phase: cfg.phase });
    }

    // Golden reins linking sleigh front to all 3 reindeer harnesses
    this.addRein(root, new THREE.Vector3(-0.95, 1.35, 0.35), new THREE.Vector3(-1.15, 2.0, 4.2));
    this.addRein(root, new THREE.Vector3(0.95, 1.35, 0.35), new THREE.Vector3(1.15, 2.0, 4.2));
    this.addRein(root, new THREE.Vector3(-1.15, 2.0, 4.2), new THREE.Vector3(0, 2.28, 7.6));
    this.addRein(root, new THREE.Vector3(1.15, 2.0, 4.2), new THREE.Vector3(0, 2.28, 7.6));

    // Ornate Crimson & Gold Sleigh body (centered around z = -1.6)
    const sleigh = new THREE.Group();
    sleigh.add(
      // Twin golden curved runners
      this.box(0.18, 0.16, 4.5, -1.05, 0.08, -1.6, '#ffd166', '#ffae00', 0.45),
      this.box(0.18, 0.16, 4.5, 1.05, 0.08, -1.6, '#ffd166', '#ffae00', 0.45),
      // Curled front tips of runners
      this.box(0.18, 0.68, 0.18, -1.05, 0.38, 0.68, '#ffd166', '#ffae00', 0.45),
      this.box(0.18, 0.68, 0.18, 1.05, 0.38, 0.68, '#ffd166', '#ffae00', 0.45),
      // Runner struts
      this.box(0.14, 0.56, 0.16, -1.05, 0.38, -0.3, '#c9182b'),
      this.box(0.14, 0.56, 0.16, 1.05, 0.38, -0.3, '#c9182b'),
      this.box(0.14, 0.56, 0.16, -1.05, 0.38, -2.7, '#c9182b'),
      this.box(0.14, 0.56, 0.16, 1.05, 0.38, -2.7, '#c9182b'),
      // Floor, front dash, side walls & high curved backrest
      this.box(2.35, 0.38, 3.85, 0, 0.72, -1.55, '#c9182b'),
      this.box(2.35, 1.25, 0.28, 0, 1.25, 0.28, '#b01222'),
      this.box(0.24, 1.05, 3.85, -1.12, 1.22, -1.55, '#d62828'),
      this.box(0.24, 1.05, 3.85, 1.12, 1.22, -1.55, '#d62828'),
      this.box(2.35, 1.95, 0.34, 0, 1.62, -3.38, '#b01222'),
      // Gold trim rails
      this.box(2.48, 0.16, 0.34, 0, 1.9, 0.28, '#ffd166', '#ffae00', 0.4),
      this.box(0.28, 0.16, 3.92, -1.14, 1.76, -1.55, '#ffd166', '#ffae00', 0.4),
      this.box(0.28, 0.16, 3.92, 1.14, 1.76, -1.55, '#ffd166', '#ffae00', 0.4),
      this.box(2.48, 0.22, 0.4, 0, 2.62, -3.38, '#ffd166', '#ffae00', 0.4),
      // Overflowing toy sack & wrapped gift boxes piled behind Santa
      this.box(1.32, 1.38, 1.22, -0.32, 1.56, -2.55, '#a06a42'), // bulging brown sack
      this.box(0.84, 0.78, 0.84, 0.56, 1.28, -2.55, '#198754'), // emerald gift
      this.box(0.88, 0.16, 0.18, 0.56, 1.68, -2.55, '#ffd166'),
      this.box(0.18, 0.16, 0.88, 0.56, 1.68, -2.55, '#ffd166'),
      this.box(0.68, 0.64, 0.68, 0.36, 1.92, -2.42, '#2563eb'), // blue gift
      this.box(0.72, 0.14, 0.16, 0.36, 2.26, -2.42, '#f8fafc'),
      this.box(0.62, 0.6, 0.62, -0.52, 2.38, -2.65, '#f59e0b'), // gold gift on sack
      this.box(0.66, 0.14, 0.16, -0.52, 2.7, -2.65, '#e63946'),
    );
    root.add(sleigh);

    // Jolly Santa Claus sitting up front & waving cheerfully!
    const santa = new THREE.Group();
    santa.position.set(0, 0.92, -1.0);
    santa.add(
      // Red coat torso & fluffy white fur trim
      this.box(1.16, 1.18, 0.92, 0, 0.92, 0, '#d62828'),
      this.box(1.22, 0.24, 0.98, 0, 0.42, 0, '#ffffff'),
      this.box(0.28, 1.12, 0.96, 0, 0.92, 0.04, '#ffffff'),
      // Black belt with shiny gold buckle
      this.box(1.2, 0.22, 0.96, 0, 0.72, 0, '#18181b'),
      this.box(0.36, 0.28, 0.12, 0, 0.72, 0.5, '#ffd166', '#ffae00', 0.45),
      // Left arm resting on reins
      this.box(0.32, 0.76, 0.32, -0.72, 1.04, 0.24, '#d62828'),
      this.box(0.34, 0.2, 0.34, -0.72, 0.7, 0.32, '#18181b'),
      // Rosy head, beard, mustache & dark eyes
      this.box(0.84, 0.78, 0.82, 0, 1.88, 0.04, '#ffd0b3'),
      this.box(0.9, 0.62, 0.56, 0, 1.62, 0.26, '#ffffff'),
      this.box(0.68, 0.18, 0.2, 0, 1.82, 0.48, '#f8fafc'),
      this.box(0.14, 0.14, 0.08, -0.22, 1.98, 0.46, '#18181b'),
      this.box(0.14, 0.14, 0.08, 0.22, 1.98, 0.46, '#18181b'),
      // Santa hat with fluffy brim & pom-pom
      this.box(0.94, 0.24, 0.9, 0, 2.34, 0.02, '#ffffff'),
      this.box(0.76, 0.54, 0.72, 0, 2.7, -0.04, '#d62828'),
      this.box(0.46, 0.38, 0.46, 0, 2.94, -0.34, '#d62828'),
      this.box(0.3, 0.3, 0.3, 0, 2.86, -0.68, '#ffffff'),
    );

    // Animated waving right arm pivot
    this.santaWaveArm = new THREE.Group();
    this.santaWaveArm.position.set(0.68, 1.38, 0.04);
    this.santaWaveArm.add(
      this.box(0.32, 0.82, 0.32, 0.16, 0.34, 0, '#d62828'),
      this.box(0.34, 0.2, 0.34, 0.16, 0.72, 0, '#ffffff'),
      this.box(0.28, 0.28, 0.28, 0.16, 0.9, 0, '#18181b'),
    );
    santa.add(this.santaWaveArm);
    root.add(santa);

    this.santaRoot = root;
    grp.add(root);

    // 18 glowing golden & icy-white stardust sparkles trailing behind sleigh
    this.santaTrailGeom = new THREE.OctahedronGeometry(0.38, 0);
    this.santaTrailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.santaTrailMesh = new THREE.InstancedMesh(
      this.santaTrailGeom,
      this.santaTrailMat,
      18,
    );
    this.santaTrailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.santaTrailMesh.frustumCulled = false;
    grp.add(this.santaTrailMesh);
  }

  public update(
    dt: number,
    time: number,
    fromSeason: SeasonId,
    toSeason: SeasonId,
    envBlend: number,
    decorVisibility: number,
  ): void {
    for (let i = 0; i < this.materials.length; i += 1) {
      this.materials[i].opacity = decorVisibility;
    }

    const seasons: SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];
    for (const s of seasons) {
      const w = (toSeason === s ? envBlend : 0) + (fromSeason === s ? 1 - envBlend : 0);
      const grp = this.squadGroups[s];
      grp.visible = w > 0.01 && decorVisibility > 0.01;
      if (!grp.visible) continue;

      const wList = this.walkers[s];
      for (let i = 0; i < wList.length; i += 1) {
        const a = wList[i];
        a.u = (a.u + a.dir * a.speed * dt + 1) % 1;
        const pos = sampleClosedLoop(a.path, a.u, this.half);
        const dirVx = pos.vx * a.dir;
        const dirVz = pos.vz * a.dir;

        let bobY = 0;
        let pitchX = 0;
        let rollZ = 0;

        if (a.kind === 'bunny' || a.kind === 'squirrel') {
          const hopRate = a.kind === 'bunny' ? 6.6 : 9.0;
          const hopAmp = a.kind === 'bunny' ? 1.5 : 1.0;
          const hop = Math.abs(Math.sin(time * hopRate + a.phase));
          bobY = hop * hopAmp;
          pitchX = Math.cos(time * hopRate + a.phase) * 0.22;
          if (a.tail) a.tail.rotation.x = Math.sin(time * 8 + a.phase) * 0.24;
        } else if (a.kind === 'penguin') {
          rollZ = Math.sin(time * 7.2 + a.phase) * 0.24;
          bobY = Math.abs(Math.sin(time * 7.2 + a.phase)) * 0.28;
          if (a.wings) {
            const flap = Math.sin(time * 7.2 + a.phase) * 0.38;
            a.wings[0].rotation.z = -0.25 + flap;
            a.wings[1].rotation.z = 0.25 - flap;
          }
        } else {
          const gaitFreq = a.kind === 'fox' ? 10.2 : a.kind === 'polarbear' ? 5.0 : 7.0;
          const swingAmp = a.kind === 'fox' ? 0.52 : a.kind === 'polarbear' ? 0.3 : 0.42;
          const swing = Math.sin(time * gaitFreq + a.phase) * swingAmp;
          if (a.legs.length === 4) {
            a.legs[0].rotation.x = swing;
            a.legs[1].rotation.x = -swing;
            a.legs[2].rotation.x = -swing;
            a.legs[3].rotation.x = swing;
          }
          bobY = Math.abs(Math.sin(time * gaitFreq + a.phase)) * 0.22;
          if (a.tail) {
            a.tail.rotation.y = Math.sin(time * 6.5 + a.phase) * 0.38;
          }
        }

        a.root.position.set(pos.x, bobY, pos.z);
        a.root.rotation.set(pitchX, Math.atan2(dirVx, dirVz), rollZ);
        if (a.root.userData.baseScale === undefined) {
          a.root.userData.baseScale = a.root.scale.x;
        }
        const bs = a.root.userData.baseScale as number;
        a.root.scale.setScalar(Math.max(0.001, bs * w * decorVisibility));
      }

      const fList = this.flyers[s];
      for (let i = 0; i < fList.length; i += 1) {
        const f = fList[i];
        f.u = (f.u + f.speed * dt) % 1;
        const ang = f.u * Math.PI * 2;
        const x = Math.cos(ang) * f.radiusX;
        const z = Math.sin(ang * 2) * (f.radiusZ * 0.55);
        const vx = -Math.sin(ang) * f.radiusX;
        const vz = Math.cos(ang * 2) * f.radiusZ * 1.1;
        const y = f.baseY + Math.sin(time * 2.4 + f.phase) * f.bobAmp;

        const flap = Math.sin(time * f.flapSpeed + f.phase) * 0.8;
        f.leftWing.rotation.z = flap;
        f.rightWing.rotation.z = -flap;
        f.root.position.set(x, y, z);
        f.root.rotation.set(0, Math.atan2(vx, vz), 0);

        if (f.root.userData.baseScale === undefined) {
          f.root.userData.baseScale = f.root.scale.x;
        }
        const bs = f.root.userData.baseScale as number;
        f.root.scale.setScalar(Math.max(0.001, bs * w * decorVisibility));
      }

      // Flying Santa Claus + 3 reindeer + golden stardust trail in Winter!
      if (s === 'winter') {
        this.santaU = (this.santaU + 0.175 * dt) % 1;
        const sf = sampleSantaFlight(this.santaU);
        this.santaRoot.position.set(sf.x, sf.y, sf.z);

        const yaw = Math.atan2(sf.vx, sf.vz);
        const horiz = Math.hypot(sf.vx, sf.vz);
        const pitch = -Math.atan2(sf.vy, horiz) * 0.45;
        this.santaRoot.rotation.set(pitch, yaw, -0.15);
        this.santaRoot.scale.setScalar(Math.max(0.001, 1.12 * w * decorVisibility));

        // Cheerful waving Santa arm
        this.santaWaveArm.rotation.z = -0.35 + Math.sin(time * 6.5) * 0.42;
        this.santaWaveArm.rotation.x = Math.cos(time * 3.2) * 0.12;

        // Sky-galloping reindeer legs & wagging tails
        for (const r of this.santaReindeer) {
          const g = Math.sin(time * 10.5 + r.phase) * 0.58;
          if (r.legs.length === 4) {
            r.legs[0].rotation.x = g;
            r.legs[1].rotation.x = g * 0.85;
            r.legs[2].rotation.x = -g;
            r.legs[3].rotation.x = -g * 0.85;
          }
          r.tail.rotation.y = Math.sin(time * 7.5 + r.phase) * 0.35;
        }

        // Twinkling stardust trail streaming behind the sleigh runners
        this.santaTrailMat.opacity = 0.92 * w * decorVisibility;
        for (let k = 0; k < 18; k += 1) {
          const tu = this.santaU - (k + 1) * 0.012;
          const tp = sampleSantaFlight(tu);
          const taper = 1 - k / 18;
          const twinkle = 0.72 + 0.48 * Math.abs(Math.sin(time * 8.0 + k * 1.1));
          const ox = Math.sin(k * 2.3 + time * 4.0) * 0.85;
          const oy = Math.cos(k * 1.7 + time * 3.6) * 0.55 - 0.8;
          const oz = Math.cos(k * 2.9 + time * 4.2) * 0.85;
          this._trailDummy.position.set(tp.x + ox, tp.y + oy, tp.z + oz);
          this._trailDummy.rotation.set(time * 2.0 + k, time * 2.5 + k, 0);
          this._trailDummy.scale.setScalar(
            Math.max(0.001, (0.35 + taper * 0.95) * twinkle * w * decorVisibility),
          );
          this._trailDummy.updateMatrix();
          this.santaTrailMesh.setMatrixAt(k, this._trailDummy.matrix);
          this._trailColor.copy(this._trailColors[k % this._trailColors.length]);
          this.santaTrailMesh.setColorAt(k, this._trailColor);
        }
        this.santaTrailMesh.instanceMatrix.needsUpdate = true;
        if (this.santaTrailMesh.instanceColor) {
          this.santaTrailMesh.instanceColor.needsUpdate = true;
        }
      }
    }
  }

  public dispose(): void {
    this.unitBox.dispose();
    this.santaTrailGeom.dispose();
    this.santaTrailMat.dispose();
    this.santaTrailMesh.dispose();
    for (const m of this.materials) {
      m.dispose();
    }
  }
}
