import * as THREE from 'three';
import {
  SEASON_CONFIGS,
  SEASON_ORDER,
  type SeasonId,
} from '../seasons/seasonConfigs.ts';

const SPRIG_COUNT = 1400;
const MORPH_DURATION_SEC = 1.1;

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface BranchCurveDef {
  pts: Vec3[];
  rStart: number;
  rEnd: number;
  level: 0 | 1 | 2;
}

interface GroveTreeDef {
  id: string;
  x: number;
  z: number;
  scale: number;
  sprigShare: number;
  leanX: number;
  leanZ: number;
  seed: number;
  hasStar?: boolean;
}

interface BuiltTreeSkeleton {
  def: GroveTreeDef;
  branches: BranchCurveDef[];
  anchors: Vec3[];
  tips: Vec3[];
  maxCanopyR: number;
  maxCanopyY: number;
}

interface SprigPose {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  r: number;
  g: number;
  b: number;
}

export interface TreeBoundStat {
  id: string;
  x: number;
  z: number;
  maxCanopyR: number;
  maxCanopyY: number;
  maxTipDist: number;
  maxTipY: number;
  branchCount: number;
  tipCount: number;
}

export interface SeasonGroveStat {
  treeCount: number;
  totalBranches: number;
  maxY: number;
  trunks: Array<{ x: number; z: number }>;
  trees: TreeBoundStat[];
}

// 4 completely distinct multi-tree seasonal groves (14 unique sculpted trees total!)
const SEASON_GROVES: Record<SeasonId, readonly GroveTreeDef[]> = {
  spring: [
    { id: 'sakura-hero', x: -2.5, z: -2.5, scale: 1.0, sprigShare: 0.48, leanX: 1.4, leanZ: 0.5, seed: 101 },
    { id: 'sakura-east', x: 11.5, z: 9.5, scale: 0.68, sprigShare: 0.29, leanX: -1.1, leanZ: -0.4, seed: 102 },
    { id: 'sakura-back', x: 11.0, z: -9.0, scale: 0.56, sprigShare: 0.23, leanX: -0.8, leanZ: 0.5, seed: 103 },
  ],
  summer: [
    { id: 'oak-hero', x: 0.5, z: -1.5, scale: 1.0, sprigShare: 0.46, leanX: 0.2, leanZ: -0.1, seed: 201 },
    { id: 'oak-west', x: -12.5, z: 3.0, scale: 0.66, sprigShare: 0.25, leanX: 0.5, leanZ: 0.2, seed: 202 },
    { id: 'oak-east', x: 12.0, z: 10.5, scale: 0.72, sprigShare: 0.29, leanX: -0.4, leanZ: -0.2, seed: 203 },
  ],
  autumn: [
    { id: 'maple-hero', x: -1.0, z: -2.0, scale: 1.0, sprigShare: 0.38, leanX: 0.6, leanZ: 0.3, seed: 301 },
    { id: 'maple-se', x: 12.5, z: 8.5, scale: 0.68, sprigShare: 0.24, leanX: -0.5, leanZ: -0.3, seed: 302 },
    { id: 'maple-sw', x: -11.5, z: 8.0, scale: 0.62, sprigShare: 0.21, leanX: 0.6, leanZ: -0.2, seed: 303 },
    { id: 'maple-ne', x: 10.5, z: -10.5, scale: 0.54, sprigShare: 0.17, leanX: -0.4, leanZ: 0.4, seed: 304 },
  ],
  winter: [
    { id: 'pine-hero', x: 0.0, z: -2.0, scale: 1.0, sprigShare: 0.38, leanX: 0, leanZ: 0, seed: 401, hasStar: true },
    { id: 'pine-se', x: 12.5, z: 10.5, scale: 0.72, sprigShare: 0.25, leanX: 0, leanZ: 0, seed: 402, hasStar: true },
    { id: 'pine-west', x: -12.5, z: 1.5, scale: 0.64, sprigShare: 0.2, leanX: 0, leanZ: 0, seed: 403 },
    { id: 'pine-ne', x: 11.5, z: -9.5, scale: 0.56, sprigShare: 0.17, leanX: 0, leanZ: 0, seed: 404 },
  ],
};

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

function clampBranchEnd(x: number, y: number, z: number, def: GroveTreeDef, maxR: number, maxY: number): Vec3 {
  const dx = x - def.x;
  const dz = z - def.z;
  const d = Math.hypot(dx, dz);
  if (d > maxR) {
    const s = maxR / d;
    return { x: def.x + dx * s, y: Math.min(maxY, y), z: def.z + dz * s };
  }
  return { x, y: Math.min(maxY, y), z };
}

// 1. SPRING SAKURA: sweeping S-curve bonsai trunk, wide low-forking arched boughs & 3 sub-twigs each
function buildSakuraSkeleton(def: GroveTreeDef): BuiltTreeSkeleton {
  const rand = seededRand(def.seed);
  const sc = def.scale;
  const maxCanopyR = 16.5 * sc;
  const maxCanopyY = 36.5 * sc;
  const branches: BranchCurveDef[] = [];
  const anchors: Vec3[] = [];
  const tips: Vec3[] = [];

  const forkTop: Vec3 = {
    x: def.x + def.leanX * 1.15 * sc,
    y: 9.4 * sc,
    z: def.z + def.leanZ * 1.15 * sc,
  };
  branches.push({
    level: 0,
    rStart: 1.6 * sc,
    rEnd: 0.92 * sc,
    pts: [
      { x: def.x, y: 0, z: def.z },
      { x: def.x + def.leanX * 0.25 * sc, y: 3.4 * sc, z: def.z + def.leanZ * 0.2 * sc },
      { x: def.x + def.leanX * 0.85 * sc, y: 6.5 * sc, z: def.z + def.leanZ * 0.75 * sc },
      forkTop,
    ],
  });

  const boughCount = sc >= 0.85 ? 5 : 4;
  for (let i = 0; i < boughCount; i += 1) {
    const a = (i / boughCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const reach = (7.2 + rand() * 2.6) * sc;
    const endY = (19.0 + rand() * 6.8) * sc;
    const end = clampBranchEnd(
      forkTop.x + Math.cos(a) * reach,
      endY,
      forkTop.z + Math.sin(a) * reach,
      def,
      maxCanopyR * 0.78,
      maxCanopyY * 0.84,
    );
    const mid: Vec3 = {
      x: (forkTop.x + end.x) * 0.5,
      y: forkTop.y + (end.y - forkTop.y) * 0.62,
      z: (forkTop.z + end.z) * 0.5,
    };
    branches.push({ level: 1, rStart: 0.68 * sc, rEnd: 0.24 * sc, pts: [forkTop, mid, end] });
    anchors.push(mid, end);

    // 3 fine arching sub-twigs per bough for wider lush cherry blossom clouds
    for (let j = 0; j < 3; j += 1) {
      const sa = a + (j - 1) * 0.62;
      const tip = clampBranchEnd(
        end.x + Math.cos(sa) * (3.2 + rand() * 1.1) * sc,
        end.y + (1.8 + rand() * 2.8) * sc,
        end.z + Math.sin(sa) * (3.2 + rand() * 1.1) * sc,
        def,
        maxCanopyR * 0.85,
        maxCanopyY * 0.88,
      );
      branches.push({ level: 2, rStart: 0.24 * sc, rEnd: 0.08 * sc, pts: [end, tip] });
      anchors.push(tip);
      tips.push(tip);
    }
  }

  return { def, branches, anchors, tips, maxCanopyR, maxCanopyY };
}

// 2. SUMMER OAK: sturdy thick straight trunk, flared root buttress, wide cathedral limbs + forked twigs
function buildOakSkeleton(def: GroveTreeDef): BuiltTreeSkeleton {
  const rand = seededRand(def.seed);
  const sc = def.scale;
  const maxCanopyR = 16.2 * sc;
  const maxCanopyY = 38.8 * sc;
  const branches: BranchCurveDef[] = [];
  const anchors: Vec3[] = [];
  const tips: Vec3[] = [];

  const crownBase: Vec3 = {
    x: def.x + def.leanX * sc,
    y: 14.5 * sc,
    z: def.z + def.leanZ * sc,
  };
  branches.push({
    level: 0,
    rStart: 2.15 * sc,
    rEnd: 1.2 * sc,
    pts: [
      { x: def.x, y: 0, z: def.z },
      { x: def.x + def.leanX * 0.2 * sc, y: 5.0 * sc, z: def.z + def.leanZ * 0.2 * sc },
      { x: def.x + def.leanX * 0.6 * sc, y: 10.0 * sc, z: def.z + def.leanZ * 0.6 * sc },
      crownBase,
    ],
  });

  // 4 short thick flared buttress roots gripping the ground
  for (let r = 0; r < 4; r += 1) {
    const a = (r / 4) * Math.PI * 2 + 0.4;
    const end = { x: def.x + Math.cos(a) * 2.5 * sc, y: 0.05, z: def.z + Math.sin(a) * 2.5 * sc };
    branches.push({
      level: 2,
      rStart: 0.85 * sc,
      rEnd: 0.28 * sc,
      pts: [{ x: def.x + Math.cos(a) * 0.6 * sc, y: 2.8 * sc, z: def.z + Math.sin(a) * 0.6 * sc }, end],
    });
  }

  const limbCount = sc >= 0.85 ? 6 : 4;
  for (let i = 0; i < limbCount; i += 1) {
    const a = (i / limbCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const startY = (11.5 + (i % 2) * 2.2) * sc;
    const p0: Vec3 = { x: def.x + def.leanX * 0.8 * sc, y: startY, z: def.z + def.leanZ * 0.8 * sc };
    const reach = (6.8 + rand() * 2.2) * sc;
    const end = clampBranchEnd(
      p0.x + Math.cos(a) * reach,
      startY + (9.6 + rand() * 4.2) * sc,
      p0.z + Math.sin(a) * reach,
      def,
      maxCanopyR * 0.74,
      maxCanopyY * 0.82,
    );
    const mid: Vec3 = {
      x: (p0.x + end.x) * 0.5 + (rand() - 0.5) * 0.6 * sc,
      y: (p0.y + end.y) * 0.5,
      z: (p0.z + end.z) * 0.5 + (rand() - 0.5) * 0.6 * sc,
    };
    branches.push({ level: 1, rStart: 0.85 * sc, rEnd: 0.34 * sc, pts: [p0, mid, end] });
    anchors.push(mid, end);

    // 2 forked secondary twigs per cathedral limb
    for (let j = 0; j < 2; j += 1) {
      const tip = clampBranchEnd(
        end.x + Math.cos(a + (j === 0 ? -0.55 : 0.55)) * (3.1 + rand() * 0.8) * sc,
        end.y + (2.6 + rand() * 2.4) * sc,
        end.z + Math.sin(a + (j === 0 ? -0.55 : 0.55)) * (3.1 + rand() * 0.8) * sc,
        def,
        maxCanopyR * 0.84,
        maxCanopyY * 0.86,
      );
      branches.push({ level: 2, rStart: 0.32 * sc, rEnd: 0.12 * sc, pts: [end, tip] });
      anchors.push(tip);
      tips.push(tip);
    }
  }

  // Central leader crown branch
  const peakTip = clampBranchEnd(crownBase.x, 31.2 * sc, crownBase.z, def, maxCanopyR * 0.4, maxCanopyY * 0.85);
  branches.push({ level: 1, rStart: 0.88 * sc, rEnd: 0.28 * sc, pts: [crownBase, peakTip] });
  anchors.push({ x: crownBase.x, y: 23.6 * sc, z: crownBase.z }, peakTip);
  tips.push(peakTip);

  return { def, branches, anchors, tips, maxCanopyR, maxCanopyY };
}

// 3. AUTUMN JAPANESE MAPLE (MOMIJI): slender twin V-shaped multi-stemmed trunk + 4 horizontal shelves per stem
function buildMapleSkeleton(def: GroveTreeDef): BuiltTreeSkeleton {
  const rand = seededRand(def.seed);
  const sc = def.scale;
  const maxCanopyR = 15.4 * sc;
  const maxCanopyY = 36.0 * sc;
  const branches: BranchCurveDef[] = [];
  const anchors: Vec3[] = [];
  const tips: Vec3[] = [];

  const splitNode: Vec3 = { x: def.x, y: 2.6 * sc, z: def.z };
  branches.push({
    level: 0,
    rStart: 1.25 * sc,
    rEnd: 0.9 * sc,
    pts: [{ x: def.x, y: 0, z: def.z }, splitNode],
  });

  // Authentic twin V-shaped slender stems diverging right above ground
  const stems = [
    { angle: 0.35 + rand() * 0.4, spread: 4.5 * sc, h: 19.5 * sc },
    { angle: 3.5 + rand() * 0.4, spread: 4.0 * sc, h: 16.8 * sc },
  ];
  for (let s = 0; s < stems.length; s += 1) {
    const st = stems[s];
    const stemEnd = clampBranchEnd(
      splitNode.x + Math.cos(st.angle) * st.spread,
      splitNode.y + st.h,
      splitNode.z + Math.sin(st.angle) * st.spread,
      def,
      maxCanopyR * 0.56,
      maxCanopyY * 0.74,
    );
    const mid: Vec3 = {
      x: (splitNode.x + stemEnd.x) * 0.5 + (rand() - 0.5) * 0.7 * sc,
      y: splitNode.y + st.h * 0.52,
      z: (splitNode.z + stemEnd.z) * 0.5 + (rand() - 0.5) * 0.7 * sc,
    };
    branches.push({ level: 1, rStart: 0.72 * sc, rEnd: 0.28 * sc, pts: [splitNode, mid, stemEnd] });
    anchors.push(stemEnd);

    // 4 wide tiered horizontal shelf limbs spreading gently outward
    for (let k = 0; k < 4; k += 1) {
      const a = st.angle + (k - 1.5) * 0.85 + (rand() - 0.5) * 0.28;
      const tierY = splitNode.y + st.h * (0.48 + k * 0.16);
      const p0: Vec3 = {
        x: THREE.MathUtils.lerp(splitNode.x, stemEnd.x, 0.46 + k * 0.16),
        y: tierY,
        z: THREE.MathUtils.lerp(splitNode.z, stemEnd.z, 0.46 + k * 0.16),
      };
      const tip = clampBranchEnd(
        p0.x + Math.cos(a) * (5.0 + rand() * 1.8) * sc,
        tierY + (2.0 + rand() * 1.8) * sc,
        p0.z + Math.sin(a) * (5.0 + rand() * 1.8) * sc,
        def,
        maxCanopyR * 0.82,
        maxCanopyY * 0.86,
      );
      branches.push({ level: 2, rStart: 0.26 * sc, rEnd: 0.08 * sc, pts: [p0, tip] });
      anchors.push(tip);
      tips.push(tip);
    }
  }

  return { def, branches, anchors, tips, maxCanopyR, maxCanopyY };
}

// 4. WINTER ALPINE CHRISTMAS PINE: straight tapering spruce pole + 6 radial drooping whorl branches per tier
function buildPineSkeleton(def: GroveTreeDef): BuiltTreeSkeleton {
  const sc = def.scale;
  const maxCanopyR = 14.2 * sc;
  const maxCanopyY = 40.5 * sc;
  const branches: BranchCurveDef[] = [];
  const anchors: Vec3[] = [];
  const tips: Vec3[] = [];

  const poleTop = 35.0 * sc;
  branches.push({
    level: 0,
    rStart: 1.45 * sc,
    rEnd: 0.14 * sc,
    pts: [
      { x: def.x, y: 0, z: def.z },
      { x: def.x, y: poleTop * 0.5, z: def.z },
      { x: def.x, y: poleTop, z: def.z },
    ],
  });

  // 6 short radial drooping whorl branches deeply nested inside thick pine needles (zero bare pokes!)
  const whorls = sc >= 0.85 ? 5 : 4;
  for (let w = 0; w < whorls; w += 1) {
    const f = w / whorls;
    const wy = (9.6 + f * 21.0) * sc;
    const reach = ((1 - f) * 4.6 + 0.7) * sc;
    const count = 6;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + w * 0.52;
      const p0: Vec3 = { x: def.x, y: wy, z: def.z };
      const tip = clampBranchEnd(
        def.x + Math.cos(a) * reach,
        wy - 0.8 * sc,
        def.z + Math.sin(a) * reach,
        def,
        maxCanopyR * 0.48,
        maxCanopyY * 0.86,
      );
      branches.push({
        level: 1,
        rStart: (0.28 - f * 0.12) * sc,
        rEnd: 0.07 * sc,
        pts: [p0, tip],
      });
      anchors.push(tip);
      tips.push(tip);
    }
  }

  return { def, branches, anchors, tips, maxCanopyR, maxCanopyY };
}

function buildAllGroveSkeletons(): Record<SeasonId, BuiltTreeSkeleton[]> {
  return {
    spring: SEASON_GROVES.spring.map(buildSakuraSkeleton),
    summer: SEASON_GROVES.summer.map(buildOakSkeleton),
    autumn: SEASON_GROVES.autumn.map(buildMapleSkeleton),
    winter: SEASON_GROVES.winter.map(buildPineSkeleton),
  };
}

const GROVE_SKELETONS = buildAllGroveSkeletons();
const _color = new THREE.Color();

function parseHexList(hexList: string[]): Array<[number, number, number]> {
  return hexList.map((hex) => {
    _color.set(hex);
    return [_color.r, _color.g, _color.b];
  });
}

function buildSeasonSprigPoses(seasonId: SeasonId): SprigPose[] {
  const cfg = SEASON_CONFIGS[seasonId];
  const pal = parseHexList(cfg.foliagePalette);
  const accents = cfg.foliageAccents ? parseHexList(cfg.foliageAccents) : null;
  const skeletons = GROVE_SKELETONS[seasonId];
  const treeBuckets: SprigPose[][] = skeletons.map(() => []);

  let remaining = SPRIG_COUNT;
  for (let ti = 0; ti < skeletons.length; ti += 1) {
    const sk = skeletons[ti];
    const def = sk.def;
    const sc = def.scale;
    const count =
      ti === skeletons.length - 1
        ? remaining
        : Math.round(SPRIG_COUNT * def.sprigShare);
    remaining -= count;

    const rand = seededRand(def.seed * 31 + 7);
    const anchors = sk.anchors;
    const bucket = treeBuckets[ti];

    for (let i = 0; i < count; i += 1) {
      let x = def.x;
      let y = 18 * sc;
      let z = def.z;
      let scale = 2.4 * sc;
      let rgb = pal[0];

      if (seasonId === 'winter') {
        // Layered conical Alpine pine strictly centered on each pine trunk (fuller lower skirt!)
        const hFrac = Math.pow(rand(), 0.76);
        const tierCount = sc >= 0.85 ? 6 : 4;
        const tierPos = hFrac * tierCount;
        const tierIdx = Math.min(tierCount - 1, Math.floor(tierPos));
        const tierLocal = tierPos - tierIdx;

        y = (5.8 + hFrac * 33.4) * sc + (rand() - 0.5) * 0.9 * sc;
        const baseEnv = (1 - hFrac) * 12.6 * sc + 0.8 * sc;
        const tierFlare = (1 - tierLocal) * 2.5 * sc * (1 - hFrac * 0.6);
        const maxR = Math.min(sk.maxCanopyR, baseEnv + tierFlare);
        const angle = rand() * Math.PI * 2;
        const flute = 1 + 0.1 * Math.cos(8 * angle + tierIdx * 0.5);
        const rad = Math.pow(rand(), 0.45) * maxR * flute;

        x = def.x + Math.cos(angle) * rad;
        z = def.z + Math.sin(angle) * rad;
        scale = (2.5 + rand() * 1.55) * sc * (1 - hFrac * 0.28);

        const isOuter = rad > maxR * 0.7;
        const spiral = angle + hFrac * Math.PI * 6;
        const isGarland = accents && isOuter && hFrac < 0.84 && Math.abs(Math.sin(spiral * 0.5)) < 0.15;
        const isOrnament = accents && isOuter && hFrac < 0.82 && rand() > 0.89;

        if (hFrac > 0.88) rgb = rand() > 0.25 ? pal[0] : pal[1];
        else if (isGarland && accents) rgb = accents[1];
        else if (isOrnament && accents) rgb = rand() > 0.38 ? accents[0] : accents[1];
        else if (isOuter && rand() > 0.34) rgb = rand() > 0.4 ? pal[0] : pal[1];
        else rgb = hFrac > 0.5 ? pal[2] : rand() > 0.42 ? pal[3] : pal[4];
      } else {
        // Cluster organically around THIS tree's own unique branch anchors
        const anchor = anchors[i % anchors.length];
        const theta = rand() * Math.PI * 2;
        const phi = Math.acos(2 * rand() - 1);
        const spreadX = (seasonId === 'autumn' ? 5.6 : seasonId === 'spring' ? 5.4 : 5.2) * sc;
        const spreadY = (seasonId === 'autumn' ? 2.2 : seasonId === 'spring' ? 3.4 : 3.5) * sc;
        const radMul = Math.pow(rand(), 0.54);

        x = anchor.x + Math.sin(phi) * Math.cos(theta) * spreadX * radMul;
        y = anchor.y + Math.cos(phi) * spreadY * radMul + 1.0 * sc;
        z = anchor.z + Math.sin(phi) * Math.sin(theta) * spreadX * radMul;

        const dx = x - def.x;
        const dz = z - def.z;
        const r = Math.hypot(dx, dz);
        if (r > sk.maxCanopyR) {
          const s = sk.maxCanopyR / r;
          x = def.x + dx * s;
          z = def.z + dz * s;
        }
        // Delicate weeping sakura blossom tendrils along outer rim
        if (seasonId === 'spring' && r > sk.maxCanopyR * 0.65 && rand() > 0.78) {
          y -= (1.8 + rand() * 2.6) * sc;
        }
        y = Math.max((seasonId === 'spring' ? 7.6 : 9.0) * sc, Math.min(sk.maxCanopyY, y));
        scale = (2.35 + rand() * 1.75) * (0.54 + sc * 0.6);

        const hNorm = (y - 8.5 * sc) / Math.max(1, sk.maxCanopyY - 8.5 * sc);
        const sun = hNorm + (-dx * 0.03 + dz * 0.015) / sc + (rand() - 0.5) * 0.3;
        if (seasonId === 'spring') {
          if (accents && rand() > 0.86) {
            rgb = rand() > 0.45 ? accents[0] : accents[1]; // bright white petal tips & deep cherry buds
          } else if (sun > 0.72) {
            rgb = pal[0];
          } else if (sun > 0.52) {
            rgb = pal[1];
          } else if (sun > 0.34) {
            rgb = pal[2];
          } else if (sun > 0.18) {
            rgb = pal[3];
          } else {
            rgb = pal[4];
          }
        } else if (seasonId === 'summer') {
          if (sun > 0.78) rgb = pal[0];
          else if (sun > 0.58) rgb = pal[1];
          else if (sun > 0.4) rgb = pal[2];
          else if (sun > 0.22) rgb = pal[3];
          else rgb = pal[4];
        } else {
          if (sun > 0.78) rgb = pal[0];
          else if (sun > 0.58) rgb = pal[1];
          else if (sun > 0.38) rgb = pal[2];
          else if (sun > 0.2) rgb = pal[3];
          else rgb = pal[4];
        }
      }

      bucket.push({
        x,
        y,
        z,
        scale,
        rotX: (rand() - 0.5) * 0.7,
        rotY: rand() * Math.PI * 2,
        rotZ: (rand() - 0.5) * 0.7,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
      });
    }
  }

  // Round-robin interleave across trees so EVERY tree in the grove receives foliage immediately
  const poses: SprigPose[] = [];
  const cursors = treeBuckets.map(() => 0);
  while (poses.length < SPRIG_COUNT) {
    let pushedAny = false;
    for (let ti = 0; ti < treeBuckets.length; ti += 1) {
      const idx = cursors[ti];
      if (idx < treeBuckets[ti].length) {
        poses.push(treeBuckets[ti][idx]);
        cursors[ti] = idx + 1;
        pushedAny = true;
      }
    }
    if (!pushedAny) break;
  }

  return poses;
}

const PRECOMPUTED_POSES: Record<SeasonId, SprigPose[]> = {
  spring: buildSeasonSprigPoses('spring'),
  summer: buildSeasonSprigPoses('summer'),
  autumn: buildSeasonSprigPoses('autumn'),
  winter: buildSeasonSprigPoses('winter'),
};

// Pure headless verification helper (zero DOM/canvas dependency)
export function getSeasonalGroveStats(): Record<SeasonId, SeasonGroveStat> {
  const result = {} as Record<SeasonId, SeasonGroveStat>;
  for (const s of SEASON_ORDER) {
    const skeletons = GROVE_SKELETONS[s];
    const poses = PRECOMPUTED_POSES[s];
    const maxY = Math.max(...poses.map((p) => p.y));
    let totalBranches = 0;

    const trees: TreeBoundStat[] = skeletons.map((sk) => {
      totalBranches += sk.branches.length;
      let maxTipDist = 0;
      let maxTipY = 0;
      for (const tip of sk.tips) {
        maxTipDist = Math.max(maxTipDist, Math.hypot(tip.x - sk.def.x, tip.z - sk.def.z));
        maxTipY = Math.max(maxTipY, tip.y);
      }
      return {
        id: sk.def.id,
        x: sk.def.x,
        z: sk.def.z,
        maxCanopyR: sk.maxCanopyR,
        maxCanopyY: sk.maxCanopyY,
        maxTipDist,
        maxTipY,
        branchCount: sk.branches.length,
        tipCount: sk.tips.length,
      };
    });

    result[s] = {
      treeCount: skeletons.length,
      totalBranches,
      maxY,
      trunks: skeletons.map((sk) => ({ x: sk.def.x, z: sk.def.z })),
      trees,
    };
  }
  return result;
}

function buildTaperedBranchGeometry(def: BranchCurveDef): THREE.TubeGeometry {
  const vectors = def.pts.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const curve = new THREE.CatmullRomCurve3(vectors);
  const tubularSegs = def.level === 0 ? 14 : def.level === 1 ? 10 : 6;
  const radialSegs = def.level === 0 ? 9 : def.level === 1 ? 7 : 5;

  const geom = new THREE.TubeGeometry(curve, tubularSegs, 1.0, radialSegs, false);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let ti = 0; ti <= tubularSegs; ti += 1) {
    const t = ti / tubularSegs;
    const radius = THREE.MathUtils.lerp(def.rStart, def.rEnd, t);
    curve.getPointAt(t, center);
    for (let ri = 0; ri <= radialSegs; ri += 1) {
      const idx = ti * (radialSegs + 1) + ri;
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(radius).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

function buildCrossedCardGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const planes = [
    { rotY: 0, tiltX: 0.16 },
    { rotY: Math.PI / 3, tiltX: -0.14 },
    { rotY: (Math.PI * 2) / 3, tiltX: 0.18 },
  ];
  const baseCorners = [
    [-0.5, -0.5, 0],
    [0.5, -0.5, 0],
    [0.5, 0.5, 0],
    [-0.5, 0.5, 0],
  ];
  const baseUvs = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];

  const m = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const vec = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  for (let p = 0; p < planes.length; p += 1) {
    const offset = p * 4;
    euler.set(planes[p].tiltX, planes[p].rotY, 0);
    m.makeRotationFromEuler(euler);
    nrm.set(0, 0.55, 0.83).applyMatrix4(m).normalize();
    for (let c = 0; c < 4; c += 1) {
      vec.set(baseCorners[c][0], baseCorners[c][1], baseCorners[c][2]).applyMatrix4(m);
      positions.push(vec.x, vec.y, vec.z);
      normals.push(nrm.x * 0.3 + vec.x * 0.5, 0.72 + vec.y * 0.25, nrm.z * 0.3 + vec.z * 0.5);
      uvs.push(baseUvs[c][0], baseUvs[c][1]);
    }
    indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

function createBarkTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(556677);

  ctx.fillStyle = '#ebd8c5';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i += 1) {
    const x = rand() * size;
    const w = 1 + rand() * 3.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(90, 52, 28, 0.14)' : 'rgba(245, 224, 200, 0.12)';
    ctx.fillRect(x, 0, w, size);
  }

  for (let y = 6; y < size; y += 8 + Math.floor(rand() * 12)) {
    const alpha = 0.28 + rand() * 0.28;
    const h = 1.6 + rand() * 2.4;
    ctx.strokeStyle = `rgba(62, 34, 18, ${alpha.toFixed(2)})`;
    ctx.lineWidth = h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    const wave = (rand() - 0.5) * 4;
    ctx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 238, 218, 0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, y + h);
    ctx.lineTo(size, y + h);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLeafSprigTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(998811);
  ctx.clearRect(0, 0, size, size);
  ctx.scale(size / 512, size / 512);

  const cx = 256;
  const cy = 256;

  // 18 layered overlapping pointed leaves / blossom petals (cleaner edges, less shimmer on mobile)
  for (let i = 0; i < 18; i += 1) {
    const angle = (i / 18) * Math.PI * 2 + (rand() - 0.5) * 0.32;
    const dist = i < 5 ? rand() * 44 : 52 + rand() * 92;
    const lx = cx + Math.cos(angle) * dist;
    const ly = cy + Math.sin(angle) * dist;
    const leafLen = 68 + rand() * 48;
    const leafWid = 38 + rand() * 26;
    const tone = i < 5 ? Math.floor(178 + rand() * 34) : Math.floor(216 + rand() * 39);

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle + (rand() - 0.5) * 0.48);

    ctx.fillStyle = `rgb(${tone}, ${tone}, ${tone})`;
    ctx.beginPath();
    ctx.moveTo(-leafLen * 0.38, 0);
    ctx.quadraticCurveTo(0, -leafWid, leafLen * 0.68, 0);
    ctx.quadraticCurveTo(0, leafWid, -leafLen * 0.38, 0);
    ctx.closePath();
    ctx.fill();

    // Soft darkened edge contour for clean botanical separation
    ctx.strokeStyle = 'rgba(130, 120, 125, 0.14)';
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.restore();
  }

  // Soft painter filler cluster near center so fewer cards stay lush & full
  for (let i = 0; i < 10; i += 1) {
    const a = rand() * Math.PI * 2;
    const d = rand() * 62;
    const tone = Math.floor(224 + rand() * 31);
    ctx.fillStyle = `rgb(${tone}, ${tone}, ${tone})`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 38 + rand() * 26, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface StarEntry {
  group: THREE.Group;
  halo: THREE.Mesh;
  light?: THREE.PointLight;
  baseScale: number;
}

export class BotanicalTree {
  public readonly group = new THREE.Group();

  private readonly barkTex: THREE.CanvasTexture;
  private readonly trunkGroups: Record<SeasonId, THREE.Group>;
  private readonly barkMats: Record<SeasonId, THREE.MeshStandardMaterial>;
  private readonly branchGeoms: THREE.TubeGeometry[] = [];

  private readonly leafTex: THREE.CanvasTexture;
  private readonly leafGeom: THREE.BufferGeometry;
  private readonly leafMat: THREE.MeshStandardMaterial;
  private readonly leafMesh: THREE.InstancedMesh;

  private readonly stars: StarEntry[] = [];
  private readonly starMat: THREE.MeshStandardMaterial;
  private readonly starHaloMat: THREE.MeshBasicMaterial;
  private readonly starGeom: THREE.ExtrudeGeometry;
  private readonly starHaloGeom: THREE.TorusGeometry;

  private readonly startPoses: SprigPose[];
  private readonly currentPoses: SprigPose[];
  private readonly activeSprigCount: number;
  private readonly leafScaleBoost: number;
  private fromSeason: SeasonId;
  private toSeason: SeasonId;
  private morphElapsed = MORPH_DURATION_SEC;
  private morphProgress = 1;

  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();

  constructor(initialSeason: SeasonId, isMobile = false) {
    this.fromSeason = initialSeason;
    this.toSeason = initialSeason;
    this.activeSprigCount = isMobile ? 850 : SPRIG_COUNT;
    this.leafScaleBoost = isMobile ? 1.38 : 1.24;

    this.barkTex = createBarkTexture();
    this.trunkGroups = {
      spring: new THREE.Group(),
      summer: new THREE.Group(),
      autumn: new THREE.Group(),
      winter: new THREE.Group(),
    };
    this.barkMats = {
      spring: this.makeBarkMat('spring'),
      summer: this.makeBarkMat('summer'),
      autumn: this.makeBarkMat('autumn'),
      winter: this.makeBarkMat('winter'),
    };

    for (const s of SEASON_ORDER) {
      const grp = this.trunkGroups[s];
      const mat = this.barkMats[s];
      for (const sk of GROVE_SKELETONS[s]) {
        for (const br of sk.branches) {
          const geom = buildTaperedBranchGeometry(br);
          this.branchGeoms.push(geom);
          const mesh = new THREE.Mesh(geom, mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          grp.add(mesh);
        }
      }
      grp.visible = s === initialSeason;
      this.group.add(grp);
    }

    // 2,100-instance crossed-card painterly foliage shared seamlessly across seasonal morphs
    this.leafTex = createLeafSprigTexture();
    this.leafGeom = buildCrossedCardGeometry();
    this.leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.leafTex,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.0,
      transparent: true,
      opacity: 1,
    });
    this.leafMesh = new THREE.InstancedMesh(this.leafGeom, this.leafMat, SPRIG_COUNT);
    this.leafMesh.count = this.activeSprigCount;
    this.leafMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.leafMesh.castShadow = true;
    this.leafMesh.receiveShadow = true;
    this.leafMesh.frustumCulled = false;
    this.group.add(this.leafMesh);

    // Golden Christmas stars atop the 2 taller Winter pines (Hero + SE Companion)
    this.starGeom = this.buildStarGeometry();
    this.starHaloGeom = new THREE.TorusGeometry(2.8, 0.14, 8, 32);
    this.starMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: new THREE.Color(0xffb703),
      emissiveIntensity: 1.0,
      roughness: 0.22,
      metalness: 0.7,
      transparent: true,
      opacity: 1,
    });
    this.starHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    for (const def of SEASON_GROVES.winter) {
      if (!def.hasStar) continue;
      const sg = new THREE.Group();
      sg.position.set(def.x, 40.4 * def.scale + 1.1, def.z);
      const starMesh = new THREE.Mesh(this.starGeom, this.starMat);
      const haloMesh = new THREE.Mesh(this.starHaloGeom, this.starHaloMat);
      sg.add(starMesh, haloMesh);
      let light: THREE.PointLight | undefined;
      if (def.scale >= 0.95) {
        light = new THREE.PointLight(0xffd166, 0, 26);
        sg.add(light);
      }
      sg.scale.setScalar(0);
      this.group.add(sg);
      this.stars.push({ group: sg, halo: haloMesh, light, baseScale: def.scale });
    }

    this.startPoses = PRECOMPUTED_POSES[initialSeason].map((p) => ({ ...p }));
    this.currentPoses = PRECOMPUTED_POSES[initialSeason].map((p) => ({ ...p }));
  }

  private makeBarkMat(seasonId: SeasonId): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color: SEASON_CONFIGS[seasonId].barkColor,
      map: this.barkTex,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 1,
    });
  }

  private buildStarGeometry(): THREE.ExtrudeGeometry {
    const shape = new THREE.Shape();
    const spikes = 5;
    const outerRadius = 2.15;
    const innerRadius = 0.94;
    for (let i = 0; i < spikes * 2; i += 1) {
      const r = i % 2 === 0 ? outerRadius : innerRadius;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = -Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.56,
      bevelEnabled: true,
      bevelThickness: 0.2,
      bevelSize: 0.14,
      bevelSegments: 2,
    });
    geom.center();
    return geom;
  }

  public setSeason(target: SeasonId, instant = false): void {
    if (instant) {
      this.fromSeason = target;
      this.toSeason = target;
      this.morphElapsed = MORPH_DURATION_SEC;
      this.morphProgress = 1;
      const poses = PRECOMPUTED_POSES[target];
      for (let i = 0; i < SPRIG_COUNT; i += 1) {
        Object.assign(this.startPoses[i], poses[i]);
        Object.assign(this.currentPoses[i], poses[i]);
      }
      return;
    }

    if (target === this.toSeason && this.morphProgress >= 1) return;
    for (let i = 0; i < SPRIG_COUNT; i += 1) {
      Object.assign(this.startPoses[i], this.currentPoses[i]);
    }
    this.fromSeason = this.toSeason;
    this.toSeason = target;
    this.morphElapsed = 0;
    this.morphProgress = 0;
  }

  public update(dt: number, time: number, decorVisibility: number): void {
    if (this.morphProgress < 1) {
      this.morphElapsed += dt;
      this.morphProgress = Math.min(1, this.morphElapsed / MORPH_DURATION_SEC);
    }
    const envBlend = easeInOutCubic(this.morphProgress);

    // Cross-fade distinct per-season trunk & branch groups cleanly
    for (const s of SEASON_ORDER) {
      const w = (this.toSeason === s ? envBlend : 0) + (this.fromSeason === s ? 1 - envBlend : 0);
      const grp = this.trunkGroups[s];
      grp.visible = w > 0.008 && decorVisibility > 0.005;
      if (grp.visible) {
        const sc = w * decorVisibility;
        grp.scale.set(0.88 + 0.12 * sc, Math.max(0.001, sc), 0.88 + 0.12 * sc);
        this.barkMats[s].opacity = sc;
      }
    }

    // Morph airy painterly foliage sprigs across seasonal groves with gentle wind sway
    this.leafMat.opacity = decorVisibility;
    const targetPoses = PRECOMPUTED_POSES[this.toSeason];
    for (let i = 0; i < this.activeSprigCount; i += 1) {
      const sp = this.startPoses[i];
      const tp = targetPoses[i];
      const cp = this.currentPoses[i];

      const stagger = (i % 23) / 23;
      const localRaw = THREE.MathUtils.clamp(this.morphProgress * 1.24 - stagger * 0.24, 0, 1);
      const t = easeInOutCubic(localRaw);

      cp.x = sp.x + (tp.x - sp.x) * t;
      cp.y = sp.y + (tp.y - sp.y) * t;
      cp.z = sp.z + (tp.z - sp.z) * t;
      cp.scale = sp.scale + (tp.scale - sp.scale) * t;
      cp.rotX = sp.rotX + (tp.rotX - sp.rotX) * t;
      cp.rotY = sp.rotY + (tp.rotY - sp.rotY) * t;
      cp.rotZ = sp.rotZ + (tp.rotZ - sp.rotZ) * t;
      cp.r = sp.r + (tp.r - sp.r) * t;
      cp.g = sp.g + (tp.g - sp.g) * t;
      cp.b = sp.b + (tp.b - sp.b) * t;

      const swayAmp = (cp.y / 38) * 0.36 * decorVisibility;
      const windX = Math.sin(time * 1.85 + cp.x * 0.16 + cp.y * 0.1) * swayAmp;
      const windZ = Math.cos(time * 1.48 + cp.z * 0.18 + cp.y * 0.08) * swayAmp * 0.72;
      const flutter = Math.sin(time * 2.5 + i * 0.7) * 0.06;

      this._dummy.position.set(cp.x + windX, cp.y * decorVisibility, cp.z + windZ);
      this._dummy.rotation.set(cp.rotX + flutter, cp.rotY, cp.rotZ + flutter * 0.8);
      this._dummy.scale.setScalar(Math.max(0.001, cp.scale * this.leafScaleBoost * decorVisibility));
      this._dummy.updateMatrix();
      this.leafMesh.setMatrixAt(i, this._dummy.matrix);

      this._color.setRGB(cp.r, cp.g, cp.b);
      this.leafMesh.setColorAt(i, this._color);
    }
    this.leafMesh.instanceMatrix.needsUpdate = true;
    if (this.leafMesh.instanceColor) {
      this.leafMesh.instanceColor.needsUpdate = true;
    }

    // Golden Christmas stars strictly visible during Winter
    const winterWeight =
      (this.toSeason === 'winter' ? envBlend : 0) +
      (this.fromSeason === 'winter' ? 1 - envBlend : 0);
    const starVis = winterWeight * decorVisibility;
    this.starMat.opacity = starVis;
    this.starHaloMat.opacity = 0.5 * starVis;
    const pulse = 1 + Math.sin(time * 3.0) * 0.06;
    for (const st of this.stars) {
      const visible = starVis > 0.01;
      st.group.visible = visible;
      if (visible) {
        st.group.scale.setScalar(st.baseScale * starVis * pulse);
        st.group.rotation.y = time * 0.85;
        st.halo.rotation.z = -time * 0.6;
        if (st.light) st.light.intensity = 4.0 * starVis;
      } else if (st.light) {
        st.light.intensity = 0;
      }
    }
  }

  public dispose(): void {
    this.barkTex.dispose();
    for (const s of SEASON_ORDER) this.barkMats[s].dispose();
    for (const g of this.branchGeoms) g.dispose();
    this.leafTex.dispose();
    this.leafGeom.dispose();
    this.leafMat.dispose();
    this.leafMesh.dispose();
    this.starGeom.dispose();
    this.starHaloGeom.dispose();
    this.starMat.dispose();
    this.starHaloMat.dispose();
  }
}
