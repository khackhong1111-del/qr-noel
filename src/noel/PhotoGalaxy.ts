import * as THREE from 'three';
import { resolvePublicAsset } from '../router.ts';

export const MAX_GALAXY_PHOTOS = 20;
const GOLDEN_ANGLE_RAD = 2.399963229728653;

export type GalaxyMode = 'tree' | 'galaxy' | 'focus';

export interface ManifestData {
  photos: string[];
  music: string | null;
  homeMusic?: string | null;
}

interface PhotoCard {
  group: THREE.Group;
  frameMat: THREE.MeshStandardMaterial;
  photoMat: THREE.MeshBasicMaterial;
  backMat: THREE.MeshBasicMaterial;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  baseY: number;
  bobPhase: number;
  bobAmp: number;
  currentScale: number;
}

const CARD_OUTER = 1.82;
const CARD_INNER = 1.62;
const CARD_DEPTH = 0.08;
// Keep photo plane albedo below UnrealBloomPass threshold (0.62) so photos stay crisp with zero washout
const PHOTO_CRISP_TINT = 0.56;

const FALLBACK_CARDS: Array<{
  title: string;
  subtitle: string;
  skyTop: string;
  skyBottom: string;
  accent: string;
  art: 'cabin' | 'pines' | 'lanterns' | 'cocoa' | 'moon' | 'wreath' | 'lamp' | 'gift';
}> = [
  {
    title: 'Đêm Sao Tuyết Trắng',
    subtitle: 'Christmas Eve',
    skyTop: '#0b1026',
    skyBottom: '#2d1c3d',
    accent: '#ffd89b',
    art: 'cabin',
  },
  {
    title: 'Lối Rừng Thông Noel',
    subtitle: 'Under the Pines',
    skyTop: '#091f26',
    skyBottom: '#1c4445',
    accent: '#ffcf6e',
    art: 'pines',
  },
  {
    title: 'Ánh Đèn Ấm Áp',
    subtitle: 'Golden Glow',
    skyTop: '#1e1021',
    skyBottom: '#5a2835',
    accent: '#ffb36b',
    art: 'lanterns',
  },
  {
    title: 'Cacao Mùa Đông',
    subtitle: 'Warm & Cozy',
    skyTop: '#241418',
    skyBottom: '#6a3234',
    accent: '#ffe0b5',
    art: 'cocoa',
  },
  {
    title: 'Trăng Khuyết Bạc',
    subtitle: 'Silent Night',
    skyTop: '#0a0f2c',
    skyBottom: '#26305c',
    accent: '#f5e9ff',
    art: 'moon',
  },
  {
    title: 'Vòng Nguyệt Quế',
    subtitle: 'Joy & Peace',
    skyTop: '#0d2219',
    skyBottom: '#254f3c',
    accent: '#ff6470',
    art: 'wreath',
  },
  {
    title: 'Đèn Đường Tuyết Rơi',
    subtitle: 'Winter Walk',
    skyTop: '#101428',
    skyBottom: '#39325c',
    accent: '#ffd285',
    art: 'lamp',
  },
  {
    title: 'Hộp Quà Yêu Thương',
    subtitle: 'Just For You',
    skyTop: '#290f24',
    skyBottom: '#6f264b',
    accent: '#ff9ec7',
    art: 'gift',
  },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawProceduralCardCanvas(cfg: (typeof FALLBACK_CARDS)[number], seed: number): HTMLCanvasElement {
  const size = 640;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Gradient sky backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, cfg.skyTop);
  grad.addColorStop(1, cfg.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Twinkling stars & snowflakes
  let s = (seed + 1) * 9301 + 49297;
  const rand = (): number => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = 0; i < 65; i += 1) {
    const x = rand() * size;
    const y = rand() * (size * 0.72);
    const r = 1 + rand() * 2.8;
    ctx.fillStyle = `rgba(255, 250, 240, ${0.35 + rand() * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft center halo
  const halo = ctx.createRadialGradient(size / 2, size * 0.44, 10, size / 2, size * 0.44, 240);
  halo.addColorStop(0, `${cfg.accent}55`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Illustration motif
  ctx.save();
  if (cfg.art === 'cabin') {
    ctx.fillStyle = '#e7edf7';
    ctx.beginPath();
    ctx.ellipse(size / 2, 470, 360, 120, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2421';
    ctx.fillRect(225, 290, 190, 145);
    ctx.fillStyle = '#1f1314';
    ctx.beginPath();
    ctx.moveTo(200, 300);
    ctx.lineTo(320, 200);
    ctx.lineTo(440, 300);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(196, 302);
    ctx.lineTo(320, 196);
    ctx.lineTo(444, 302);
    ctx.lineTo(426, 308);
    ctx.lineTo(320, 218);
    ctx.lineTo(214, 308);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd67a';
    ctx.fillRect(258, 336, 48, 48);
    ctx.fillRect(334, 336, 48, 48);
  } else if (cfg.art === 'pines') {
    ctx.fillStyle = '#e5f0f2';
    ctx.fillRect(0, 420, size, 220);
    const trees = [
      { x: 170, y: 425, h: 170 },
      { x: 320, y: 440, h: 255 },
      { x: 470, y: 425, h: 190 },
    ];
    for (const tr of trees) {
      ctx.fillStyle = '#14382c';
      for (let tier = 0; tier < 3; tier += 1) {
        const w = (3 - tier) * 44;
        const base = tr.y - tier * (tr.h * 0.25);
        ctx.beginPath();
        ctx.moveTo(tr.x - w, base);
        ctx.lineTo(tr.x, base - tr.h * 0.42);
        ctx.lineTo(tr.x + w, base);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#ffcf6e';
      ctx.beginPath();
      ctx.arc(tr.x, tr.y - tr.h * 0.92, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (cfg.art === 'lanterns') {
    const xs = [190, 320, 450];
    const ys = [260, 200, 280];
    for (let i = 0; i < 3; i += 1) {
      ctx.strokeStyle = 'rgba(255,220,170,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(xs[i], 0);
      ctx.lineTo(xs[i], ys[i]);
      ctx.stroke();
      const lg = ctx.createRadialGradient(xs[i], ys[i] + 45, 6, xs[i], ys[i] + 45, 90);
      lg.addColorStop(0, 'rgba(255, 224, 140, 0.9)');
      lg.addColorStop(1, 'rgba(255, 130, 60, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(xs[i], ys[i] + 45, 90, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffcf7a';
      drawRoundedRect(ctx, xs[i] - 26, ys[i], 52, 84, 14);
      ctx.fill();
    }
  } else if (cfg.art === 'cocoa') {
    ctx.fillStyle = '#fff0e2';
    drawRoundedRect(ctx, 215, 255, 200, 175, 32);
    ctx.fill();
    ctx.strokeStyle = '#fff0e2';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(425, 340, 42, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.fillStyle = '#733827';
    ctx.fillRect(233, 272, 164, 30);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(262, 260, 32, 24);
    ctx.fillRect(306, 256, 30, 24);
    ctx.fillRect(346, 262, 32, 22);
    ctx.strokeStyle = 'rgba(255,245,235,0.55)';
    ctx.lineWidth = 6;
    for (const sx of [275, 320, 362]) {
      ctx.beginPath();
      ctx.moveTo(sx, 232);
      ctx.quadraticCurveTo(sx - 18, 195, sx + 10, 152);
      ctx.stroke();
    }
  } else if (cfg.art === 'moon') {
    ctx.fillStyle = '#fff4d6';
    ctx.beginPath();
    ctx.arc(320, 260, 108, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#151c40';
    ctx.beginPath();
    ctx.arc(365, 240, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e7edf7';
    ctx.beginPath();
    ctx.moveTo(0, 460);
    ctx.quadraticCurveTo(220, 380, 420, 445);
    ctx.quadraticCurveTo(540, 415, size, 455);
    ctx.lineTo(size, size);
    ctx.lineTo(0, size);
    ctx.closePath();
    ctx.fill();
  } else if (cfg.art === 'wreath') {
    ctx.strokeStyle = '#25704a';
    ctx.lineWidth = 62;
    ctx.beginPath();
    ctx.arc(320, 290, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#3c9966';
    ctx.lineWidth = 22;
    ctx.setLineDash([28, 22]);
    ctx.beginPath();
    ctx.arc(320, 290, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const berries = [0, 1.2, 2.4, 3.6, 4.8];
    ctx.fillStyle = '#ff4d5a';
    for (const a of berries) {
      ctx.beginPath();
      ctx.arc(320 + Math.cos(a) * 118, 290 + Math.sin(a) * 118, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e63946';
    drawRoundedRect(ctx, 275, 160, 90, 38, 16);
    ctx.fill();
  } else if (cfg.art === 'lamp') {
    ctx.fillStyle = '#1c1a2e';
    ctx.fillRect(306, 220, 22, 250);
    ctx.fillRect(268, 455, 98, 18);
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(286, 220);
    ctx.lineTo(348, 220);
    ctx.lineTo(362, 162);
    ctx.lineTo(272, 162);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1c1a2e';
    ctx.beginPath();
    ctx.moveTo(260, 164);
    ctx.lineTo(317, 132);
    ctx.lineTo(374, 164);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#dfe6f5';
    ctx.fillRect(0, 470, size, 170);
  } else {
    ctx.fillStyle = '#ff85b3';
    drawRoundedRect(ctx, 210, 240, 220, 195, 18);
    ctx.fill();
    ctx.fillStyle = '#fff5f8';
    ctx.fillRect(302, 240, 36, 195);
    ctx.fillRect(210, 320, 220, 36);
    ctx.fillStyle = '#ffc1da';
    ctx.beginPath();
    ctx.ellipse(292, 222, 42, 24, -0.35, 0, Math.PI * 2);
    ctx.ellipse(348, 222, 42, 24, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Elegant Polaroid-inspired dark-gold lower caption ribbon
  const footerGrad = ctx.createLinearGradient(0, 445, 0, size);
  footerGrad.addColorStop(0, 'rgba(6, 6, 16, 0)');
  footerGrad.addColorStop(0.55, 'rgba(6, 6, 16, 0.72)');
  footerGrad.addColorStop(1, 'rgba(6, 6, 16, 0.92)');
  ctx.fillStyle = footerGrad;
  ctx.fillRect(0, 445, size, size - 445);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff5e6';
  ctx.font = '600 32px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(cfg.title, size / 2, 548);
  ctx.fillStyle = cfg.accent;
  ctx.font = 'italic 28px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(cfg.subtitle, size / 2, 590);

  return canvas;
}

function cropImageToSquareCanvas(img: HTMLImageElement, targetSize = 768): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  const side = Math.min(sw, sh);
  const sx = (sw - side) * 0.5;
  const sy = (sh - side) * 0.5;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
  return canvas;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

export async function fetchPhotoManifest(): Promise<ManifestData> {
  try {
    const resp = await fetch(resolvePublicAsset('photos/manifest.json'), { cache: 'no-store' });
    if (!resp.ok) return { photos: [], music: null, homeMusic: null };
    const data: unknown = await resp.json();
    if (Array.isArray(data)) {
      const photos = data.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
      return { photos, music: null, homeMusic: null };
    }
    if (data && typeof data === 'object') {
      const rec = data as { photos?: unknown; music?: unknown; homeMusic?: unknown };
      const photos = Array.isArray(rec.photos)
        ? rec.photos.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : [];
      const music = typeof rec.music === 'string' && rec.music.trim().length > 0 ? rec.music.trim() : null;
      const homeMusic =
        typeof rec.homeMusic === 'string' && rec.homeMusic.trim().length > 0
          ? rec.homeMusic.trim()
          : null;
      return { photos, music, homeMusic };
    }
    return { photos: [], music: null, homeMusic: null };
  } catch {
    return { photos: [], music: null, homeMusic: null };
  }
}

export class PhotoGalaxy {
  public readonly group = new THREE.Group();

  private readonly frameGeom = new THREE.BoxGeometry(CARD_OUTER, CARD_OUTER, CARD_DEPTH);
  private readonly photoGeom = new THREE.PlaneGeometry(CARD_INNER, CARD_INNER);
  private readonly backGeom = new THREE.PlaneGeometry(CARD_INNER, CARD_INNER);

  private cards: PhotoCard[] = [];
  private textures: THREE.Texture[] = [];
  private objectUrls: string[] = [];
  private mode: GalaxyMode = 'tree';
  private focusedIndex = 0;
  private disposed = false;

  // Scratch vectors
  private readonly _targetPos = new THREE.Vector3();
  private readonly _forward = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();

  public async loadInitialPhotos(photoUrlsOrFilenames: string[]): Promise<void> {
    if (this.disposed) return;

    const loadedTextures: THREE.Texture[] = [];
    if (photoUrlsOrFilenames.length > 0) {
      const limited = photoUrlsOrFilenames.slice(0, MAX_GALAXY_PHOTOS);
      const results = await Promise.allSettled(
        limited.map(async (name) => {
          const safeUrl =
            /^https?:\/\//i.test(name) || name.startsWith('data:')
              ? name
              : resolvePublicAsset(name.startsWith('/') ? name.slice(1) : `photos/${name}`);
          const img = await loadImageElement(safeUrl);
          const sq = cropImageToSquareCanvas(img, 768);
          const tex = new THREE.CanvasTexture(sq);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          return tex;
        }),
      );
      for (const r of results) {
        if (r.status === 'fulfilled') {
          loadedTextures.push(r.value);
        }
      }
    }

    if (this.disposed) {
      loadedTextures.forEach((t) => t.dispose());
      return;
    }

    if (loadedTextures.length === 0) {
      for (let i = 0; i < FALLBACK_CARDS.length; i += 1) {
        const tex = new THREE.CanvasTexture(drawProceduralCardCanvas(FALLBACK_CARDS[i], i));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        loadedTextures.push(tex);
      }
    }

    this.rebuildCards(loadedTextures);
  }

  public async addUserPhotos(files: FileList): Promise<number> {
    const imageFiles = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, MAX_GALAXY_PHOTOS);
    if (imageFiles.length === 0) return 0;

    const newUrls: string[] = [];
    const newTextures: THREE.Texture[] = [];

    for (const file of imageFiles) {
      const objUrl = URL.createObjectURL(file);
      newUrls.push(objUrl);
      try {
        const img = await loadImageElement(objUrl);
        const sq = cropImageToSquareCanvas(img, 768);
        const tex = new THREE.CanvasTexture(sq);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        newTextures.push(tex);
      } catch {
        // Skip unreadable image file
      }
    }

    if (this.disposed || newTextures.length === 0) {
      newUrls.forEach((u) => URL.revokeObjectURL(u));
      newTextures.forEach((t) => t.dispose());
      return 0;
    }

    this.revokeObjectUrls();
    this.objectUrls = newUrls;
    this.rebuildCards(newTextures);
    this.focusedIndex = 0;
    return newTextures.length;
  }

  private revokeObjectUrls(): void {
    for (const u of this.objectUrls) {
      URL.revokeObjectURL(u);
    }
    this.objectUrls = [];
  }

  private clearCards(): void {
    for (const card of this.cards) {
      this.group.remove(card.group);
      card.frameMat.dispose();
      card.photoMat.dispose();
      card.backMat.dispose();
    }
    for (const tex of this.textures) {
      tex.dispose();
    }
    this.cards = [];
    this.textures = [];
  }

  private rebuildCards(textures: THREE.Texture[]): void {
    this.clearCards();
    this.textures = textures;
    const count = textures.length;

    for (let i = 0; i < count; i += 1) {
      const group = new THREE.Group();

      const frameMat = new THREE.MeshStandardMaterial({
        color: 0xffcc33,
        emissive: new THREE.Color(0xff9d1c),
        emissiveIntensity: 0.85,
        metalness: 0.72,
        roughness: 0.24,
        transparent: true,
        opacity: 1,
      });
      const frameMesh = new THREE.Mesh(this.frameGeom, frameMat);
      group.add(frameMesh);

      const photoMat = new THREE.MeshBasicMaterial({
        map: textures[i],
        color: new THREE.Color(PHOTO_CRISP_TINT, PHOTO_CRISP_TINT, PHOTO_CRISP_TINT),
        transparent: true,
        opacity: 1,
      });
      const photoMesh = new THREE.Mesh(this.photoGeom, photoMat);
      photoMesh.position.z = CARD_DEPTH * 0.5 + 0.004;
      group.add(photoMesh);

      const backMat = new THREE.MeshBasicMaterial({
        color: 0x221911,
        transparent: true,
        opacity: 1,
      });
      const backMesh = new THREE.Mesh(this.backGeom, backMat);
      backMesh.position.z = -(CARD_DEPTH * 0.5 + 0.004);
      backMesh.rotation.y = Math.PI;
      group.add(backMesh);

      // Golden-angle Fibonacci 3D orbital distribution so up to 20 cards never overlap
      const tNorm = count > 1 ? i / (count - 1) : 0.5;
      const orbitRadius = 4.6 + Math.sqrt(Math.sin(tNorm * Math.PI) * 0.6 + 0.4) * (i % 2 === 0 ? 1.8 : 4.2);
      const orbitAngle = i * GOLDEN_ANGLE_RAD;
      const baseY = -2.8 + tNorm * 6.2;

      group.scale.setScalar(0.001);
      group.visible = false;
      this.group.add(group);

      this.cards.push({
        group,
        frameMat,
        photoMat,
        backMat,
        orbitRadius: Math.min(8.8, orbitRadius),
        orbitAngle,
        orbitSpeed: 0.11 + (i % 3) * 0.025,
        baseY,
        bobPhase: i * 1.17,
        bobAmp: 0.28 + (i % 3) * 0.1,
        currentScale: 0,
      });
    }
  }

  public setMode(mode: GalaxyMode): void {
    this.mode = mode;
  }

  public getMode(): GalaxyMode {
    return this.mode;
  }

  public focusNext(): number {
    if (this.cards.length === 0) return 0;
    this.focusedIndex = (this.focusedIndex + 1) % this.cards.length;
    this.mode = 'focus';
    return this.focusedIndex;
  }

  public focusNearest(camera: THREE.Camera): number {
    if (this.cards.length === 0) return 0;
    let bestIdx = this.focusedIndex;
    let bestDist = Infinity;
    for (let i = 0; i < this.cards.length; i += 1) {
      const d = this.cards[i].group.position.distanceToSquared(camera.position);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    this.focusedIndex = bestIdx;
    this.mode = 'focus';
    return bestIdx;
  }

  public getFocusedIndex(): number {
    return this.focusedIndex;
  }

  public getPhotoCount(): number {
    return this.cards.length;
  }

  public update(dt: number, time: number, camera: THREE.PerspectiveCamera): void {
    const kPos = 1 - Math.exp(-5.0 * dt);
    const kScale = 1 - Math.exp(-6.2 * dt);

    camera.getWorldDirection(this._forward).normalize();
    this._right.crossVectors(this._forward, camera.up).normalize();

    for (let i = 0; i < this.cards.length; i += 1) {
      const card = this.cards[i];
      const isFocused = this.mode === 'focus' && i === this.focusedIndex;

      let targetScale = 0;
      let targetFrameEmissive = 0.85;
      let targetOpacity = 1;
      let targetTint = PHOTO_CRISP_TINT;

      if (this.mode === 'tree') {
        this._targetPos.set(0, -0.4 + (i - this.cards.length / 2) * 0.16, 0);
        targetScale = 0;
        targetOpacity = 0;
      } else if (isFocused) {
        const focusDist = 4.9;
        this._targetPos.copy(camera.position).addScaledVector(this._forward, focusDist);
        const visH = 2 * focusDist * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
        const visW = visH * camera.aspect;
        const maxFitScale = (Math.min(visW, visH) * 0.82) / CARD_OUTER;
        targetScale = Math.min(1.62, Math.max(0.72, maxFitScale));
        targetFrameEmissive = 1.05;
        targetOpacity = 1;
        targetTint = 0.6;
      } else {
        const a = card.orbitAngle + time * card.orbitSpeed;
        const r = this.mode === 'focus' ? card.orbitRadius * 1.18 : card.orbitRadius;
        const y = card.baseY + Math.sin(time * 0.9 + card.bobPhase) * card.bobAmp;
        this._targetPos.set(Math.cos(a) * r, y, Math.sin(a) * r);
        targetScale = this.mode === 'focus' ? 0.65 : 1.0;
        targetFrameEmissive = this.mode === 'focus' ? 0.3 : 0.85;
        targetOpacity = this.mode === 'focus' ? 0.38 : 0.96;
        targetTint = this.mode === 'focus' ? 0.32 : PHOTO_CRISP_TINT;
      }

      card.group.position.lerp(this._targetPos, isFocused ? kPos * 1.35 : kPos);
      card.currentScale = THREE.MathUtils.lerp(card.currentScale, targetScale, kScale);
      card.group.scale.setScalar(Math.max(0.001, card.currentScale));
      card.group.visible = card.currentScale > 0.015;

      // Smoothly orient face toward camera
      card.group.quaternion.slerp(camera.quaternion, isFocused ? kPos * 1.6 : kPos * 0.9);

      card.frameMat.emissiveIntensity = THREE.MathUtils.lerp(
        card.frameMat.emissiveIntensity,
        targetFrameEmissive,
        kScale,
      );
      card.frameMat.opacity = THREE.MathUtils.lerp(card.frameMat.opacity, targetOpacity, kScale);
      card.photoMat.opacity = THREE.MathUtils.lerp(card.photoMat.opacity, targetOpacity, kScale);
      card.backMat.opacity = THREE.MathUtils.lerp(card.backMat.opacity, targetOpacity, kScale);
      const nextTint = THREE.MathUtils.lerp(card.photoMat.color.r, targetTint, kScale);
      card.photoMat.color.setRGB(nextTint, nextTint, nextTint);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearCards();
    this.revokeObjectUrls();
    this.frameGeom.dispose();
    this.photoGeom.dispose();
    this.backGeom.dispose();
  }
}
