import * as THREE from 'three';
import type { QrMatrixData } from '../qr/qrGenerator.ts';
import { SEASON_CONFIGS, type SeasonId } from '../seasons/seasonConfigs.ts';

interface FloraPlacement {
  x: number;
  z: number;
  scale: number;
  heightMul: number;
  yaw: number;
  tiltX: number;
  tiltZ: number;
  phase: number;
  colorIdx: 0 | 1 | 2;
  isInner: boolean;
}

interface GrassBlade {
  x: number;
  z: number;
  phase: number;
  heightFrac: number;
  widthScale: number;
  baseTiltX: number;
  baseTiltZ: number;
  yaw: number;
  colorIdx: 0 | 1 | 2 | 3;
  isInner: boolean;
}

interface FloraPaletteSet {
  shrubs: [string, string, string];
  ferns: [string, string, string];
  flowerPetals: [string, string, string];
  flowerCenter: string;
  mushroomStem: string;
  mushroomCap: [string, string, string];
  pebbles: [string, string, string];
}

const FLORA_PALETTES: Record<SeasonId, FloraPaletteSet> = {
  spring: {
    shrubs: ['#ff8fb8', '#ffb3cf', '#e05c8e'],
    ferns: ['#f08cb0', '#f7b2ca', '#db6e98'],
    flowerPetals: ['#ff5c93', '#ffa6c9', '#ffffff'],
    flowerCenter: '#ffd43b',
    mushroomStem: '#fff0f5',
    mushroomCap: ['#f06595', '#ff8fab', '#e64980'],
    pebbles: ['#d6c5cc', '#c4b1b9', '#e8dce0'],
  },
  summer: {
    shrubs: ['#3b9c33', '#59ba47', '#277526'],
    ferns: ['#45ad32', '#70cc4b', '#318a22'],
    flowerPetals: ['#ffd43b', '#ffffff', '#60a5fa'],
    flowerCenter: '#d97706',
    mushroomStem: '#f5efe6',
    mushroomCap: ['#e03131', '#f08c00', '#c92a2a'],
    pebbles: ['#b9b3a6', '#a39d90', '#d0cabd'],
  },
  autumn: {
    shrubs: ['#d95820', '#f09a29', '#b02d1c'],
    ferns: ['#cf7c2b', '#e6a947', '#b05a1e'],
    flowerPetals: ['#ff922b', '#fcc419', '#e03131'],
    flowerCenter: '#92400e',
    mushroomStem: '#f2e2ce',
    mushroomCap: ['#c92a2a', '#d9480f', '#e67700'],
    pebbles: ['#b89f87', '#9e856e', '#cbb49c'],
  },
  winter: {
    shrubs: ['#1c663e', '#e6f0fa', '#ffffff'],
    ferns: ['#cce0f2', '#2a784d', '#e8f2fc'],
    flowerPetals: ['#e63946', '#ffffff', '#ffd166'],
    flowerCenter: '#ffd166',
    mushroomStem: '#eef4fa',
    mushroomCap: ['#e63946', '#c92a2a', '#dbeafe'],
    pebbles: ['#cbd5e1', '#94a3b8', '#e2e8f0'],
  },
};

// Scenic inner courtyard garden anchor pockets (around tree roots & quiet pockets)
const INNER_POCKETS: ReadonlyArray<{ x: number; z: number; r: number }> = [
  { x: 0.0, z: -1.8, r: 4.8 },
  { x: -2.2, z: -2.4, r: 4.0 },
  { x: 11.8, z: 9.8, r: 4.8 },
  { x: -12.0, z: 2.2, r: 4.4 },
  { x: 11.2, z: -9.5, r: 4.4 },
  { x: -11.5, z: 8.2, r: 3.8 },
  { x: 4.8, z: 12.6, r: 3.6 },
  { x: -6.5, z: -13.2, r: 3.6 },
  { x: 1.5, z: -11.8, r: 3.0 },
  { x: -13.8, z: -4.2, r: 3.2 },
];

export interface FloraStats {
  shrubs: number;
  ferns: number;
  flowers: number;
  mushrooms: number;
  pebbles: number;
  borderGrass: number;
  innerGrass: number;
  innerFloraTotal: number;
}

interface BuiltFloraData {
  shrubs: FloraPlacement[];
  ferns: FloraPlacement[];
  flowers: FloraPlacement[];
  mushrooms: FloraPlacement[];
  pebbles: FloraPlacement[];
  grass: GrassBlade[];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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

function isBorderOrFinder(x: number, z: number, qrHalf: number): boolean {
  const inBorder = Math.abs(x) >= qrHalf - 1.5 || Math.abs(z) >= qrHalf - 1.5;
  const inTL = x <= -qrHalf + 6.5 && z <= -qrHalf + 6.5;
  const inTR = x >= qrHalf - 6.5 && z <= -qrHalf + 6.5;
  const inBL = x <= -qrHalf + 6.5 && z >= qrHalf - 6.5;
  return inBorder || inTL || inTR || inBL;
}

function buildFloraLayout(qr: QrMatrixData, isMobile = false): BuiltFloraData {
  const rand = seededRand(20260719);
  const qrHalf = (qr.size - 1) / 2;
  const groundHalf = qr.size / 2 + qr.quietZone;

  const shrubs: FloraPlacement[] = [];
  const ferns: FloraPlacement[] = [];
  const flowers: FloraPlacement[] = [];
  const mushrooms: FloraPlacement[] = [];
  const pebbles: FloraPlacement[] = [];
  const grass: GrassBlade[] = [];

  const pickColor3 = (): 0 | 1 | 2 => {
    const r = rand();
    return r < 0.36 ? 0 : r < 0.72 ? 1 : 2;
  };

  // 1. Clean airy perimeter grass (dramatically trimmed to avoid jagged clutter on mobile)
  const step = isMobile ? 3.2 : 2.35;
  const bladesPerCell = isMobile ? 1 : 2;
  for (let gx = -groundHalf + 0.9; gx <= groundHalf - 0.9; gx += step) {
    for (let gz = -groundHalf + 0.9; gz <= groundHalf - 0.9; gz += step) {
      if (!isBorderOrFinder(gx, gz, qrHalf)) continue;
      for (let k = 0; k < bladesPerCell; k += 1) {
        const angle = (k / bladesPerCell) * Math.PI * 2 + rand() * 1.1;
        const spread = 0.14 + rand() * 0.24;
        const roll = rand();
        const colorIdx: 0 | 1 | 2 | 3 = roll < 0.3 ? 0 : roll < 0.62 ? 1 : roll < 0.85 ? 2 : 3;
        grass.push({
          x: gx + (rand() - 0.5) * 1.1,
          z: gz + (rand() - 0.5) * 1.1,
          phase: rand() * Math.PI * 2,
          heightFrac: 0.22 + rand() * 0.58,
          widthScale: 1.05 + rand() * 0.55,
          baseTiltX: Math.sin(angle) * spread,
          baseTiltZ: Math.cos(angle) * spread,
          yaw: angle,
          colorIdx,
          isInner: false,
        });
      }
    }
  }

  // 2. Sparse inner courtyard grass tufts near tree roots
  const innerGrassCount = isMobile ? 32 : 72;
  for (let i = 0; i < innerGrassCount; i += 1) {
    const p = INNER_POCKETS[i % INNER_POCKETS.length];
    const a = rand() * Math.PI * 2;
    const d = (0.32 + Math.pow(rand(), 0.7) * 0.85) * p.r;
    const x = p.x + Math.cos(a) * d;
    const z = p.z + Math.sin(a) * d;
    if (Math.abs(x) > qrHalf - 1.5 || Math.abs(z) > qrHalf - 1.5) continue;
    const angle = rand() * Math.PI * 2;
    const spread = 0.12 + rand() * 0.22;
    const roll = rand();
    const colorIdx: 0 | 1 | 2 | 3 = roll < 0.28 ? 0 : roll < 0.58 ? 1 : roll < 0.82 ? 2 : 3;
    grass.push({
      x,
      z,
      phase: rand() * Math.PI * 2,
      heightFrac: 0.22 + rand() * 0.52,
      widthScale: 1.0 + rand() * 0.45,
      baseTiltX: Math.sin(angle) * spread,
      baseTiltZ: Math.cos(angle) * spread,
      yaw: angle,
      colorIdx,
      isInner: true,
    });
  }

  // 3. Flowering organic shrubs (border + inner tree-root pockets)
  const borderShrubCount = isMobile ? 20 : 36;
  for (let i = 0; i < borderShrubCount; i += 1) {
    const side = i % 4;
    const along = (rand() - 0.5) * (groundHalf * 1.86);
    const out = qrHalf - 0.7 + rand() * 3.8;
    const x = side === 1 ? out : side === 3 ? -out : along;
    const z = side === 2 ? out : side === 0 ? -out : along;
    shrubs.push({
      x,
      z,
      scale: 0.74 + rand() * 0.72,
      heightMul: 0.58 + rand() * 0.38,
      yaw: rand() * Math.PI * 2,
      tiltX: 0,
      tiltZ: 0,
      phase: rand() * Math.PI * 2,
      colorIdx: pickColor3(),
      isInner: false,
    });
  }
  const innerShrubCount = isMobile ? 14 : 24;
  for (let i = 0; i < innerShrubCount; i += 1) {
    const p = INNER_POCKETS[i % INNER_POCKETS.length];
    const a = rand() * Math.PI * 2;
    const d = (0.4 + rand() * 0.7) * p.r;
    shrubs.push({
      x: p.x + Math.cos(a) * d,
      z: p.z + Math.sin(a) * d,
      scale: 0.68 + rand() * 0.6,
      heightMul: 0.55 + rand() * 0.36,
      yaw: rand() * Math.PI * 2,
      tiltX: 0,
      tiltZ: 0,
      phase: rand() * Math.PI * 2,
      colorIdx: pickColor3(),
      isInner: true,
    });
  }

  // 4. Arching 5-frond botanical ferns
  const borderFernCount = isMobile ? 16 : 32;
  for (let i = 0; i < borderFernCount; i += 1) {
    const side = i % 4;
    const along = (rand() - 0.5) * (groundHalf * 1.84);
    const out = qrHalf - 1.1 + rand() * 3.9;
    const x = side === 1 ? out : side === 3 ? -out : along;
    const z = side === 2 ? out : side === 0 ? -out : along;
    ferns.push({
      x,
      z,
      scale: 0.9 + rand() * 0.75,
      heightMul: 0.78 + rand() * 0.5,
      yaw: rand() * Math.PI * 2,
      tiltX: 0,
      tiltZ: 0,
      phase: rand() * Math.PI * 2,
      colorIdx: pickColor3(),
      isInner: false,
    });
  }
  const innerFernCount = isMobile ? 12 : 24;
  for (let i = 0; i < innerFernCount; i += 1) {
    const p = INNER_POCKETS[i % INNER_POCKETS.length];
    const a = rand() * Math.PI * 2;
    const d = (0.35 + rand() * 0.78) * p.r;
    ferns.push({
      x: p.x + Math.cos(a) * d,
      z: p.z + Math.sin(a) * d,
      scale: 0.85 + rand() * 0.7,
      heightMul: 0.75 + rand() * 0.45,
      yaw: rand() * Math.PI * 2,
      tiltX: 0,
      tiltZ: 0,
      phase: rand() * Math.PI * 2,
      colorIdx: pickColor3(),
      isInner: true,
    });
  }

  // 5. Real 3D 5-petal blooming flowers
  const borderFlowerCount = isMobile ? 20 : 44;
  for (let i = 0; i < borderFlowerCount; i += 1) {
    const side = i % 4;
    const along = (rand() - 0.5) * (groundHalf * 1.84);
    const out = qrHalf - 1.3 + rand() * 4.0;
    const x = side === 1 ? out : side === 3 ? -out : along;
    const z = side === 2 ? out : side === 0 ? -out : along;
    flowers.push({
      x,
      z,
      scale: 0.95 + rand() * 0.6,
      heightMul: 1.05 + rand() * 1.05,
      yaw: rand() * Math.PI * 2,
      tiltX: (rand() - 0.5) * 0.2,
      tiltZ: (rand() - 0.5) * 0.2,
      phase: rand() * Math.PI * 2,
      colorIdx: pickColor3(),
      isInner: false,
    });
  }
  const innerFlowerCount = isMobile ? 18 : 40;
  for (let i = 0; i < innerFlowerCount; i += 1) {
    const p = INNER_POCKETS[i % INNER_POCKETS.length];
    const a = rand() * Math.PI * 2;
    const d = (0.35 + rand() * 0.85) * p.r;
    flowers.push({
      x: p.x + Math.cos(a) * d,
      z: p.z + Math.sin(a) * d,
      scale: 0.92 + rand() * 0.6,
      heightMul: 1.0 + rand() * 0.95,
      yaw: rand() * Math.PI * 2,
      tiltX: (rand() - 0.5) * 0.22,
      tiltZ: (rand() - 0.5) * 0.22,
      phase: rand() * Math.PI * 2,
      colorIdx: pickColor3(),
      isInner: true,
    });
  }

  // 6. Woodland toadstool mushrooms tucked under inner tree roots & shaded corners
  const mushroomCount = isMobile ? 12 : 24;
  for (let i = 0; i < mushroomCount; i += 1) {
    const isInner = i < Math.ceil(mushroomCount * 0.7);
    let x = 0;
    let z = 0;
    if (isInner) {
      const p = INNER_POCKETS[i % 6];
      const a = rand() * Math.PI * 2;
      const d = (0.42 + rand() * 0.55) * p.r;
      x = p.x + Math.cos(a) * d;
      z = p.z + Math.sin(a) * d;
    } else {
      const corner = i % 3;
      const cx = corner === 1 ? qrHalf - 3.6 : -qrHalf + 3.6;
      const cz = corner === 2 ? qrHalf - 3.6 : -qrHalf + 3.6;
      x = cx + (rand() - 0.5) * 4.8;
      z = cz + (rand() - 0.5) * 4.8;
    }
    mushrooms.push({
      x,
      z,
      scale: 0.7 + rand() * 0.65,
      heightMul: 0.85 + rand() * 0.5,
      yaw: rand() * Math.PI * 2,
      tiltX: (rand() - 0.5) * 0.14,
      tiltZ: (rand() - 0.5) * 0.14,
      phase: rand() * Math.PI * 2,
      colorIdx: pickColor3(),
      isInner,
    });
  }

  // 7. Smooth flat garden pebbles framing inner pockets & stepping stones
  const pebbleCount = isMobile ? 18 : 36;
  for (let i = 0; i < pebbleCount; i += 1) {
    const p = INNER_POCKETS[i % INNER_POCKETS.length];
    const a = rand() * Math.PI * 2;
    const d = (0.55 + rand() * 0.75) * p.r;
    pebbles.push({
      x: p.x + Math.cos(a) * d,
      z: p.z + Math.sin(a) * d,
      scale: 0.62 + rand() * 0.72,
      heightMul: 0.28 + rand() * 0.22,
      yaw: rand() * Math.PI * 2,
      tiltX: 0,
      tiltZ: 0,
      phase: 0,
      colorIdx: pickColor3(),
      isInner: true,
    });
  }

  return { shrubs, ferns, flowers, mushrooms, pebbles, grass };
}

export function getFloraStats(qr: QrMatrixData): FloraStats {
  const layout = buildFloraLayout(qr);
  const borderGrass = layout.grass.filter((g) => !g.isInner).length;
  const innerGrass = layout.grass.filter((g) => g.isInner).length;
  const innerFloraTotal =
    innerGrass +
    layout.shrubs.filter((s) => s.isInner).length +
    layout.ferns.filter((f) => f.isInner).length +
    layout.flowers.filter((f) => f.isInner).length +
    layout.mushrooms.filter((m) => m.isInner).length +
    layout.pebbles.length;

  return {
    shrubs: layout.shrubs.length,
    ferns: layout.ferns.length,
    flowers: layout.flowers.length,
    mushrooms: layout.mushrooms.length,
    pebbles: layout.pebbles.length,
    borderGrass,
    innerGrass,
    innerFloraTotal,
  };
}

// Custom 5-frond arching woodland fern geometry radiating from soil (y = 0)
function buildFernGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const frondCount = 5;

  for (let f = 0; f < frondCount; f += 1) {
    const angle = (f / frondCount) * Math.PI * 2;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const px = -sa;
    const pz = ca;
    const base = f * 7;

    // Tapered arching ribbon vertices: root -> mid L/R -> upper L/R -> arching tip L/R -> tip
    const pts: Array<[number, number, number]> = [
      [0, 0.0, 0],
      [ca * 0.48 + px * 0.24, 0.56, sa * 0.48 + pz * 0.24],
      [ca * 0.48 - px * 0.24, 0.56, sa * 0.48 - pz * 0.24],
      [ca * 0.96 + px * 0.18, 0.86, sa * 0.96 + pz * 0.18],
      [ca * 0.96 - px * 0.18, 0.86, sa * 0.96 - pz * 0.18],
      [ca * 1.28, 0.72, sa * 1.28],
      [ca * 1.05, 0.66, sa * 1.05],
    ];
    for (const [x, y, z] of pts) {
      positions.push(x, y, z);
      normals.push(ca * 0.2, 0.92, sa * 0.2);
    }
    indices.push(
      base, base + 1, base + 2,
      base + 1, base + 3, base + 2,
      base + 2, base + 3, base + 4,
      base + 3, base + 5, base + 4,
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setIndex(indices);
  return geom;
}

// Custom 5-petal 3D rosette flower head geometry
function buildFlowerHeadGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const petals = 5;

  for (let p = 0; p < petals; p += 1) {
    const a = (p / petals) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = -sa;
    const pz = ca;
    const base = p * 4;

    const verts: Array<[number, number, number]> = [
      [0, 0.0, 0],
      [ca * 0.26 + px * 0.16, 0.09, sa * 0.26 + pz * 0.16],
      [ca * 0.48, 0.04, sa * 0.48],
      [ca * 0.26 - px * 0.16, 0.09, sa * 0.26 - pz * 0.16],
    ];
    for (const [x, y, z] of verts) {
      positions.push(x, y, z);
      normals.push(0, 1, 0);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setIndex(indices);
  return geom;
}

export class FloraSystem {
  public readonly group = new THREE.Group();

  private readonly data: BuiltFloraData;
  private readonly shrubGeom: THREE.IcosahedronGeometry;
  private readonly shrubMat: THREE.MeshStandardMaterial;
  private readonly shrubMesh: THREE.InstancedMesh;

  private readonly fernGeom: THREE.BufferGeometry;
  private readonly fernMat: THREE.MeshStandardMaterial;
  private readonly fernMesh: THREE.InstancedMesh;

  private readonly stemGeom: THREE.CylinderGeometry;
  private readonly stemMat: THREE.MeshStandardMaterial;
  private readonly stemMesh: THREE.InstancedMesh;

  private readonly headGeom: THREE.BufferGeometry;
  private readonly headMat: THREE.MeshStandardMaterial;
  private readonly headMesh: THREE.InstancedMesh;

  private readonly centerGeom: THREE.SphereGeometry;
  private readonly centerMat: THREE.MeshStandardMaterial;
  private readonly centerMesh: THREE.InstancedMesh;

  private readonly mushStemGeom: THREE.CylinderGeometry;
  private readonly mushStemMat: THREE.MeshStandardMaterial;
  private readonly mushStemMesh: THREE.InstancedMesh;

  private readonly mushCapGeom: THREE.SphereGeometry;
  private readonly mushCapMat: THREE.MeshStandardMaterial;
  private readonly mushCapMesh: THREE.InstancedMesh;

  private readonly pebbleGeom: THREE.IcosahedronGeometry;
  private readonly pebbleMat: THREE.MeshStandardMaterial;
  private readonly pebbleMesh: THREE.InstancedMesh;

  private readonly grassGeom: THREE.ConeGeometry;
  private readonly grassMat: THREE.MeshStandardMaterial;
  private readonly grassMesh: THREE.InstancedMesh;

  private fromSeason: SeasonId;
  private toSeason: SeasonId;
  private morphElapsed = 1.1;
  private morphProgress = 1;
  private lastStaticDv = -1;
  private staticDirty = true;

  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();
  private readonly _color2 = new THREE.Color();

  constructor(qr: QrMatrixData, initialSeason: SeasonId, isMobile = false) {
    this.fromSeason = initialSeason;
    this.toSeason = initialSeason;
    this.data = buildFloraLayout(qr, isMobile);

    // A. Sculpted organic flowering shrubs
    this.shrubGeom = new THREE.IcosahedronGeometry(0.75, 1);
    this.shrubGeom.translate(0, 0.45, 0);
    this.shrubMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.0,
      transparent: true,
      opacity: 1,
    });
    this.shrubMesh = new THREE.InstancedMesh(this.shrubGeom, this.shrubMat, this.data.shrubs.length);
    this.shrubMesh.castShadow = true;
    this.shrubMesh.receiveShadow = true;
    this.shrubMesh.frustumCulled = false;

    // B. Arching 5-frond botanical ferns
    this.fernGeom = buildFernGeometry();
    this.fernMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      roughness: 0.8,
      metalness: 0.0,
      transparent: true,
      opacity: 1,
    });
    this.fernMesh = new THREE.InstancedMesh(this.fernGeom, this.fernMat, this.data.ferns.length);
    this.fernMesh.receiveShadow = true;
    this.fernMesh.frustumCulled = false;

    // C. Real 3D 5-petal blooming flowers
    this.stemGeom = new THREE.CylinderGeometry(0.055, 0.075, 1.0, 5);
    this.stemGeom.translate(0, 0.5, 0);
    this.stemMat = new THREE.MeshStandardMaterial({
      color: '#5fa835',
      roughness: 0.85,
      transparent: true,
      opacity: 1,
    });
    this.stemMesh = new THREE.InstancedMesh(this.stemGeom, this.stemMat, this.data.flowers.length);
    this.stemMesh.frustumCulled = false;

    this.headGeom = buildFlowerHeadGeometry();
    this.headMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      roughness: 0.65,
      transparent: true,
      opacity: 1,
    });
    this.headMesh = new THREE.InstancedMesh(this.headGeom, this.headMat, this.data.flowers.length);
    this.headMesh.frustumCulled = false;

    this.centerGeom = new THREE.SphereGeometry(0.14, 6, 5);
    this.centerMat = new THREE.MeshStandardMaterial({
      color: '#ffd43b',
      roughness: 0.55,
      transparent: true,
      opacity: 1,
    });
    this.centerMesh = new THREE.InstancedMesh(this.centerGeom, this.centerMat, this.data.flowers.length);
    this.centerMesh.frustumCulled = false;

    // D. Woodland toadstool mushrooms & smooth garden pebbles
    this.mushStemGeom = new THREE.CylinderGeometry(0.13, 0.17, 0.58, 6);
    this.mushStemGeom.translate(0, 0.29, 0);
    this.mushStemMat = new THREE.MeshStandardMaterial({
      color: '#fff0f5',
      roughness: 0.88,
      transparent: true,
      opacity: 1,
    });
    this.mushStemMesh = new THREE.InstancedMesh(
      this.mushStemGeom,
      this.mushStemMat,
      this.data.mushrooms.length,
    );
    this.mushStemMesh.frustumCulled = false;

    this.mushCapGeom = new THREE.SphereGeometry(0.42, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
    this.mushCapGeom.translate(0, 0.52, 0);
    this.mushCapMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.68,
      transparent: true,
      opacity: 1,
    });
    this.mushCapMesh = new THREE.InstancedMesh(
      this.mushCapGeom,
      this.mushCapMat,
      this.data.mushrooms.length,
    );
    this.mushCapMesh.castShadow = true;
    this.mushCapMesh.frustumCulled = false;

    this.pebbleGeom = new THREE.IcosahedronGeometry(0.55, 0);
    this.pebbleGeom.translate(0, 0.18, 0);
    this.pebbleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      transparent: true,
      opacity: 1,
    });
    this.pebbleMesh = new THREE.InstancedMesh(this.pebbleGeom, this.pebbleMat, this.data.pebbles.length);
    this.pebbleMesh.receiveShadow = true;
    this.pebbleMesh.frustumCulled = false;

    // E. Soft stylized perimeter & inner meadow swaying grass (wider cone = crisp, non-jagged)
    this.grassGeom = new THREE.ConeGeometry(0.24, 0.92, 4);
    this.grassGeom.translate(0, 0.5, 0);
    this.grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      transparent: true,
      opacity: 1,
    });
    this.grassMesh = new THREE.InstancedMesh(this.grassGeom, this.grassMat, this.data.grass.length);
    this.grassMesh.receiveShadow = true;
    this.grassMesh.frustumCulled = false;

    this.group.add(
      this.shrubMesh,
      this.fernMesh,
      this.stemMesh,
      this.headMesh,
      this.centerMesh,
      this.mushStemMesh,
      this.mushCapMesh,
      this.pebbleMesh,
      this.grassMesh,
    );
  }

  public setSeason(target: SeasonId, instant = false): void {
    if (instant) {
      this.fromSeason = target;
      this.toSeason = target;
      this.morphElapsed = 1.1;
      this.morphProgress = 1;
      this.staticDirty = true;
      return;
    }
    if (target === this.toSeason && this.morphProgress >= 1) return;
    this.fromSeason = this.toSeason;
    this.toSeason = target;
    this.morphElapsed = 0;
    this.morphProgress = 0;
    this.staticDirty = true;
  }

  public update(dt: number, time: number, dv: number): void {
    if (this.morphProgress < 1) {
      this.morphElapsed += dt;
      this.morphProgress = Math.min(1, this.morphElapsed / 1.1);
    }
    const envBlend = easeInOutCubic(this.morphProgress);
    const fromCfg = SEASON_CONFIGS[this.fromSeason];
    const toCfg = SEASON_CONFIGS[this.toSeason];
    const fromPal = FLORA_PALETTES[this.fromSeason];
    const toPal = FLORA_PALETTES[this.toSeason];

    const gHMin = THREE.MathUtils.lerp(fromCfg.grass.heightMin, toCfg.grass.heightMin, envBlend);
    const gHMax = THREE.MathUtils.lerp(fromCfg.grass.heightMax, toCfg.grass.heightMax, envBlend);
    const gSway =
      THREE.MathUtils.lerp(fromCfg.grass.swayStrength, toCfg.grass.swayStrength, envBlend) * dv;

    // Opacity sync for clean QR fade
    this.shrubMat.opacity = dv;
    this.fernMat.opacity = dv;
    this.stemMat.opacity = dv;
    this.headMat.opacity = dv;
    this.centerMat.opacity = dv;
    this.mushStemMat.opacity = dv;
    this.mushCapMat.opacity = dv;
    this.pebbleMat.opacity = dv;
    this.grassMat.opacity = dv;

    // Shared seasonal tint colors
    lerpColorHex(this.stemMat.color, fromCfg.grass.colors[1], toCfg.grass.colors[1], envBlend, this._color2);
    lerpColorHex(this.centerMat.color, fromPal.flowerCenter, toPal.flowerCenter, envBlend, this._color2);
    lerpColorHex(this.mushStemMat.color, fromPal.mushroomStem, toPal.mushroomStem, envBlend, this._color2);

    // 1. Flowering organic shrubs
    for (let i = 0; i < this.data.shrubs.length; i += 1) {
      const s = this.data.shrubs[i];
      const breathe = 1 + Math.sin(time * 1.9 + s.phase) * 0.04;
      this._dummy.position.set(s.x, 0, s.z);
      this._dummy.rotation.set(0, s.yaw, Math.sin(time * 1.6 + s.phase) * 0.04);
      this._dummy.scale.set(
        s.scale * breathe * dv,
        Math.max(0.001, s.scale * s.heightMul * dv),
        s.scale * breathe * dv,
      );
      this._dummy.updateMatrix();
      this.shrubMesh.setMatrixAt(i, this._dummy.matrix);
      lerpColorHex(this._color, fromPal.shrubs[s.colorIdx], toPal.shrubs[s.colorIdx], envBlend, this._color2);
      this.shrubMesh.setColorAt(i, this._color);
    }
    this.shrubMesh.instanceMatrix.needsUpdate = true;
    if (this.shrubMesh.instanceColor) this.shrubMesh.instanceColor.needsUpdate = true;

    // 2. Arching 5-frond botanical ferns
    for (let i = 0; i < this.data.ferns.length; i += 1) {
      const f = this.data.ferns[i];
      const wind = Math.sin(time * 2.1 + f.x * 0.16 + f.phase) * 0.12;
      this._dummy.position.set(f.x, 0, f.z);
      this._dummy.rotation.set(wind, f.yaw, wind * 0.6);
      this._dummy.scale.set(f.scale * dv, Math.max(0.001, f.scale * f.heightMul * dv), f.scale * dv);
      this._dummy.updateMatrix();
      this.fernMesh.setMatrixAt(i, this._dummy.matrix);
      lerpColorHex(this._color, fromPal.ferns[f.colorIdx], toPal.ferns[f.colorIdx], envBlend, this._color2);
      this.fernMesh.setColorAt(i, this._color);
    }
    this.fernMesh.instanceMatrix.needsUpdate = true;
    if (this.fernMesh.instanceColor) this.fernMesh.instanceColor.needsUpdate = true;

    // 3. Real 3D 5-petal blooming flowers
    for (let i = 0; i < this.data.flowers.length; i += 1) {
      const fl = this.data.flowers[i];
      const sway = Math.sin(time * 2.3 + fl.x * 0.18 + fl.phase) * 0.14 * dv;
      const stemH = Math.max(0.001, fl.heightMul * dv);

      this._dummy.position.set(fl.x, 0, fl.z);
      this._dummy.rotation.set(fl.tiltX + sway, fl.yaw, fl.tiltZ + sway * 0.5);
      this._dummy.scale.set(dv, stemH, dv);
      this._dummy.updateMatrix();
      this.stemMesh.setMatrixAt(i, this._dummy.matrix);

      // Compute head position matching stem tip tilt
      const tipX = fl.x + Math.sin(fl.tiltZ + sway * 0.5) * stemH;
      const tipZ = fl.z + Math.sin(fl.tiltX + sway) * stemH;
      this._dummy.position.set(tipX, stemH, tipZ);
      this._dummy.rotation.set(fl.tiltX + sway * 1.2, fl.yaw, fl.tiltZ + sway * 0.6);
      this._dummy.scale.setScalar(Math.max(0.001, fl.scale * dv));
      this._dummy.updateMatrix();
      this.headMesh.setMatrixAt(i, this._dummy.matrix);
      this.centerMesh.setMatrixAt(i, this._dummy.matrix);

      lerpColorHex(
        this._color,
        fromPal.flowerPetals[fl.colorIdx],
        toPal.flowerPetals[fl.colorIdx],
        envBlend,
        this._color2,
      );
      this.headMesh.setColorAt(i, this._color);
    }
    this.stemMesh.instanceMatrix.needsUpdate = true;
    this.headMesh.instanceMatrix.needsUpdate = true;
    this.centerMesh.instanceMatrix.needsUpdate = true;
    if (this.headMesh.instanceColor) this.headMesh.instanceColor.needsUpdate = true;

    // 4. Static woodland toadstool mushrooms & garden pebbles (upload only when morphing/fading)
    if (this.staticDirty || this.morphProgress < 1 || Math.abs(dv - this.lastStaticDv) > 0.002) {
      this.staticDirty = false;
      this.lastStaticDv = dv;
      for (let i = 0; i < this.data.mushrooms.length; i += 1) {
        const m = this.data.mushrooms[i];
        this._dummy.position.set(m.x, 0, m.z);
        this._dummy.rotation.set(m.tiltX, m.yaw, m.tiltZ);
        this._dummy.scale.set(m.scale * dv, Math.max(0.001, m.scale * m.heightMul * dv), m.scale * dv);
        this._dummy.updateMatrix();
        this.mushStemMesh.setMatrixAt(i, this._dummy.matrix);
        this.mushCapMesh.setMatrixAt(i, this._dummy.matrix);
        lerpColorHex(
          this._color,
          fromPal.mushroomCap[m.colorIdx],
          toPal.mushroomCap[m.colorIdx],
          envBlend,
          this._color2,
        );
        this.mushCapMesh.setColorAt(i, this._color);
      }
      this.mushStemMesh.instanceMatrix.needsUpdate = true;
      this.mushCapMesh.instanceMatrix.needsUpdate = true;
      if (this.mushCapMesh.instanceColor) this.mushCapMesh.instanceColor.needsUpdate = true;

      for (let i = 0; i < this.data.pebbles.length; i += 1) {
        const p = this.data.pebbles[i];
        this._dummy.position.set(p.x, 0, p.z);
        this._dummy.rotation.set(0, p.yaw, 0);
        this._dummy.scale.set(p.scale * dv, Math.max(0.001, p.heightMul * dv), p.scale * 0.82 * dv);
        this._dummy.updateMatrix();
        this.pebbleMesh.setMatrixAt(i, this._dummy.matrix);
        lerpColorHex(this._color, fromPal.pebbles[p.colorIdx], toPal.pebbles[p.colorIdx], envBlend, this._color2);
        this.pebbleMesh.setColorAt(i, this._color);
      }
      this.pebbleMesh.instanceMatrix.needsUpdate = true;
      if (this.pebbleMesh.instanceColor) this.pebbleMesh.instanceColor.needsUpdate = true;
    }

    // 5. Multi-zone swaying grass (uniform perimeter + inner meadow pockets)
    for (let i = 0; i < this.data.grass.length; i += 1) {
      const b = this.data.grass[i];
      const gh = (gHMin + (gHMax - gHMin) * b.heightFrac) * dv;
      const wind =
        Math.sin(time * 2.2 + b.x * 0.16 + b.z * 0.14 + b.phase * 0.25) +
        0.35 * Math.sin(time * 3.5 - b.x * 0.22);

      this._dummy.position.set(b.x, 0, b.z);
      this._dummy.rotation.set(b.baseTiltX + wind * gSway, b.yaw, b.baseTiltZ + wind * gSway * 0.55);
      this._dummy.scale.set(b.widthScale * dv, Math.max(0.001, gh), b.widthScale * dv);
      this._dummy.updateMatrix();
      this.grassMesh.setMatrixAt(i, this._dummy.matrix);

      if (b.colorIdx === 0 || b.colorIdx === 1 || b.colorIdx === 2) {
        lerpColorHex(
          this._color,
          fromCfg.grass.colors[b.colorIdx],
          toCfg.grass.colors[b.colorIdx],
          envBlend,
          this._color2,
        );
      } else {
        lerpColorHex(
          this._color,
          fromCfg.grass.accentColor,
          toCfg.grass.accentColor,
          envBlend,
          this._color2,
        );
      }
      this.grassMesh.setColorAt(i, this._color);
    }
    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;
  }

  public dispose(): void {
    this.shrubGeom.dispose();
    this.shrubMat.dispose();
    this.shrubMesh.dispose();
    this.fernGeom.dispose();
    this.fernMat.dispose();
    this.fernMesh.dispose();
    this.stemGeom.dispose();
    this.stemMat.dispose();
    this.stemMesh.dispose();
    this.headGeom.dispose();
    this.headMat.dispose();
    this.headMesh.dispose();
    this.centerGeom.dispose();
    this.centerMat.dispose();
    this.centerMesh.dispose();
    this.mushStemGeom.dispose();
    this.mushStemMat.dispose();
    this.mushStemMesh.dispose();
    this.mushCapGeom.dispose();
    this.mushCapMat.dispose();
    this.mushCapMesh.dispose();
    this.pebbleGeom.dispose();
    this.pebbleMat.dispose();
    this.pebbleMesh.dispose();
    this.grassGeom.dispose();
    this.grassMat.dispose();
    this.grassMesh.dispose();
  }
}
