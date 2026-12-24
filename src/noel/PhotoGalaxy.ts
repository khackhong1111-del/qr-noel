import * as THREE from 'three';
import { isVideoMediaUrl } from '../cloud/supabaseClient.ts';
import { resolvePublicAsset } from '../router.ts';

export const MAX_GALAXY_PHOTOS = 20;
const GOLDEN_ANGLE_RAD = 2.399963229728653;

export type GalaxyMode = 'tree' | 'galaxy' | 'focus';

export interface PhotoItem {
  url: string;
  title?: string;
  wish?: string;
  type?: 'image' | 'video';
}

export interface ManifestData {
  photos: Array<string | PhotoItem>;
  music: string | null;
  homeMusic?: string | null;
}

interface PhotoCard {
  group: THREE.Group;
  frameMat: THREE.MeshBasicMaterial;
  photoMat: THREE.MeshBasicMaterial;
  backMat: THREE.MeshBasicMaterial;
  videoEl: HTMLVideoElement | null;
  title: string;
  wish: string;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  baseY: number;
  bobPhase: number;
  bobAmp: number;
  currentScale: number;
  flipAngle: number;
}

const CARD_OUTER = 1.82;
const CARD_INNER = 1.62;
const CARD_DEPTH = 0.08;
// Keep photo/wish plane albedo below UnrealBloomPass threshold (0.62) so cards stay warm & crisp with zero glare
const PHOTO_CRISP_TINT = 0.56;
const WISH_CRISP_TINT = 0.54;

const DEFAULT_FALLBACK_WISHES: readonly string[] = [
  'Chúc em một mùa Giáng Sinh an lành, ấm áp và ngập tràn nụ cười bên những điều dịu dàng nhất.',
  'Mong mọi ước nguyện trong đêm tuyết rơi này đều lặng lẽ tìm về và nở hoa thật đẹp với em.',
  'Cảm ơn em vì đã khiến những ngày bình thường trở nên rực rỡ như ánh đèn mùa đông.',
  'Giữa trời đêm Giáng Sinh se lạnh, chúc em luôn bình yên, hạnh phúc và được yêu thương trọn vẹn.',
  'Mỗi bức ảnh là một khoảnh khắc quý giá — mong hành trình phía trước của chúng mình luôn rạng ngời.',
  'Chúc trái tim em luôn ấm nóng như ly cacao mùa đông và nhẹ nhàng như bông tuyết đầu mùa.',
  'Gửi đến em thật nhiều may mắn, sức khỏe và niềm vui trong đêm Noel diệu kỳ này.',
  'Merry Christmas, My Love — mãi giữ ánh sáng dịu dàng và rạng rỡ này trong tim nhé.',
];

const FALLBACK_CARDS: Array<{
  title: string;
  subtitle: string;
  wish: string;
  skyTop: string;
  skyBottom: string;
  accent: string;
  art: 'cabin' | 'pines' | 'lanterns' | 'cocoa' | 'moon' | 'wreath' | 'lamp' | 'gift';
}> = [
  {
    title: 'Đêm Sao Tuyết Trắng',
    subtitle: 'Christmas Eve',
    wish: 'Dưới bầu trời đầy sao đêm Giáng Sinh, chúc em một năm mới an lành, bình yên và ngập tràn yêu thương.',
    skyTop: '#0b1026',
    skyBottom: '#2d1c3d',
    accent: '#ffd89b',
    art: 'cabin',
  },
  {
    title: 'Lối Rừng Thông Noel',
    subtitle: 'Under the Pines',
    wish: 'Như rừng thông xanh mãi qua mùa đông lạnh giá, mong niềm vui và sự mạnh mẽ luôn ở cạnh em.',
    skyTop: '#091f26',
    skyBottom: '#1c4445',
    accent: '#ffcf6e',
    art: 'pines',
  },
  {
    title: 'Ánh Đèn Ấm Áp',
    subtitle: 'Golden Glow',
    wish: 'Chúc những ánh đèn vàng ấm áp đêm nay soi sáng từng giấc mơ đẹp và mang thật nhiều hạnh phúc đến em.',
    skyTop: '#1e1021',
    skyBottom: '#5a2835',
    accent: '#ffb36b',
    art: 'lanterns',
  },
  {
    title: 'Cacao Mùa Đông',
    subtitle: 'Warm & Cozy',
    wish: 'Mong mọi ngày đông của em đều ngọt ngào, ấm áp và thư thái như tách cacao nóng giữa đêm tuyết.',
    skyTop: '#241418',
    skyBottom: '#6a3234',
    accent: '#ffe0b5',
    art: 'cocoa',
  },
  {
    title: 'Trăng Khuyết Bạc',
    subtitle: 'Silent Night',
    wish: 'Trong đêm thánh vô cùng yên ả, cầu chúc tâm hồn em luôn nhẹ nhàng và mọi điều tốt lành sẽ tìm đến.',
    skyTop: '#0a0f2c',
    skyBottom: '#26305c',
    accent: '#f5e9ff',
    art: 'moon',
  },
  {
    title: 'Vòng Nguyệt Quế',
    subtitle: 'Joy & Peace',
    wish: 'Gửi tặng em vòng nguyệt quế tròn đầy bình an, sức khỏe dồi dào và những tiếng cười giòn tan mỗi ngày.',
    skyTop: '#0d2219',
    skyBottom: '#254f3c',
    accent: '#ff6470',
    art: 'wreath',
  },
  {
    title: 'Đèn Đường Tuyết Rơi',
    subtitle: 'Winter Walk',
    wish: 'Dù đường đời đôi lúc có gió lạnh, mong em luôn giữ bước chân vững vàng và ánh mắt lấp lánh niềm tin.',
    skyTop: '#101428',
    skyBottom: '#39325c',
    accent: '#ffd285',
    art: 'lamp',
  },
  {
    title: 'Hộp Quà Yêu Thương',
    subtitle: 'Just For You',
    wish: 'Món quà lớn nhất mùa Giáng Sinh này là được gửi những lời chúc chân thành nhất đến em — My Love.',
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
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(size / 640, size / 640);
  const drawSize = 640;

  // Gradient sky backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, drawSize);
  grad.addColorStop(0, cfg.skyTop);
  grad.addColorStop(1, cfg.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, drawSize, drawSize);

  // Twinkling stars & snowflakes
  let s = (seed + 1) * 9301 + 49297;
  const rand = (): number => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = 0; i < 65; i += 1) {
    const x = rand() * drawSize;
    const y = rand() * (drawSize * 0.72);
    const r = 1 + rand() * 2.8;
    ctx.fillStyle = `rgba(255, 250, 240, ${0.35 + rand() * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft center halo
  const halo = ctx.createRadialGradient(drawSize / 2, drawSize * 0.44, 10, drawSize / 2, drawSize * 0.44, 240);
  halo.addColorStop(0, `${cfg.accent}55`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, drawSize, drawSize);

  // Illustration motif
  ctx.save();
  if (cfg.art === 'cabin') {
    ctx.fillStyle = '#e7edf7';
    ctx.beginPath();
    ctx.ellipse(drawSize / 2, 470, 360, 120, 0, 0, Math.PI * 2);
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
    ctx.fillRect(0, 420, drawSize, 220);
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
    ctx.quadraticCurveTo(540, 415, drawSize, 455);
    ctx.lineTo(drawSize, drawSize);
    ctx.lineTo(0, drawSize);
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
    ctx.fillRect(0, 470, drawSize, 170);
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
  const footerGrad = ctx.createLinearGradient(0, 445, 0, drawSize);
  footerGrad.addColorStop(0, 'rgba(6, 6, 16, 0)');
  footerGrad.addColorStop(0.55, 'rgba(6, 6, 16, 0.72)');
  footerGrad.addColorStop(1, 'rgba(6, 6, 16, 0.92)');
  ctx.fillStyle = footerGrad;
  ctx.fillRect(0, 445, drawSize, drawSize - 445);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff5e6';
  ctx.font = '600 32px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(cfg.title, drawSize / 2, 548);
  ctx.fillStyle = cfg.accent;
  ctx.font = 'italic 28px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(cfg.subtitle, drawSize / 2, 590);

  return canvas;
}

function cropImageToSquareCanvas(img: HTMLImageElement, targetSize = 512): HTMLCanvasElement {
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

function applyCardTextureSettings(tex: THREE.Texture): void {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 1;
}

function loadVideoTexture(src: string): Promise<{ texture: THREE.VideoTexture; videoEl: HTMLVideoElement }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');

    let settled = false;
    const cleanupListeners = (): void => {
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('canplay', onReady);
      video.removeEventListener('error', onError);
      window.clearTimeout(timer);
    };

    const finishWithTexture = (): void => {
      if (settled) return;
      settled = true;
      cleanupListeners();

      const tex = new THREE.VideoTexture(video);
      applyCardTextureSettings(tex);

      // Center-crop video frame to square card via UV cover mapping
      const vw = video.videoWidth || 1;
      const vh = video.videoHeight || 1;
      if (vw > vh) {
        const rx = vh / vw;
        tex.repeat.set(rx, 1);
        tex.offset.set((1 - rx) * 0.5, 0);
      } else if (vh > vw) {
        const ry = vw / vh;
        tex.repeat.set(1, ry);
        tex.offset.set(0, (1 - ry) * 0.5);
      }
      tex.needsUpdate = true;

      // Stay paused by default; only play when card is focused & unflipped
      video.pause();
      resolve({ texture: tex, videoEl: video });
    };

    const onReady = (): void => finishWithTexture();
    const onError = (): void => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      video.pause();
      video.removeAttribute('src');
      video.load();
      reject(new Error(`Failed to load video: ${src}`));
    };

    const timer = window.setTimeout(() => {
      if (video.readyState >= 2) {
        finishWithTexture();
      } else {
        onError();
      }
    }, 6500);

    video.addEventListener('loadeddata', onReady);
    video.addEventListener('canplay', onReady);
    video.addEventListener('error', onError);
    video.src = src;
    video.load();
  });
}

export function wrapVietnameseText(
  ctx: { measureText(text: string): { width: number } },
  text: string,
  maxWidth: number,
  maxLines = 6,
): string[] {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length >= maxLines) {
        const lastIdx = lines.length - 1;
        let tail = lines[lastIdx];
        while (tail.length > 3 && ctx.measureText(`${tail}...`).width > maxWidth) {
          tail = tail.slice(0, -1).trimEnd();
        }
        lines[lastIdx] = `${tail}...`;
        return lines;
      }
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawWishCardCanvas(title: string, wish: string, cardNumber: number): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(size / 768, size / 768);
  const drawSize = 768;

  // Deep royal burgundy-midnight velvet gradient
  const bg = ctx.createLinearGradient(0, 0, 0, drawSize);
  bg.addColorStop(0, '#1b0a12');
  bg.addColorStop(0.55, '#13080e');
  bg.addColorStop(1, '#0d070c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, drawSize, drawSize);

  // Subtle warm radial center halo
  const halo = ctx.createRadialGradient(drawSize / 2, drawSize * 0.48, 24, drawSize / 2, drawSize * 0.48, 340);
  halo.addColorStop(0, 'rgba(230, 195, 115, 0.16)');
  halo.addColorStop(1, 'rgba(13, 7, 12, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, drawSize, drawSize);

  // Double hairline champagne-gold inset border
  ctx.strokeStyle = 'rgba(230, 195, 115, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(30, 30, drawSize - 60, drawSize - 60);
  ctx.strokeStyle = 'rgba(230, 195, 115, 0.42)';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(46, 46, drawSize - 92, drawSize - 92);

  // Corner diamond accents
  ctx.fillStyle = '#e6c373';
  const corners: Array<[number, number]> = [
    [46, 46],
    [drawSize - 46, 46],
    [46, drawSize - 46],
    [drawSize - 46, drawSize - 46],
  ];
  for (const [cx, cy] of corners) {
    drawFourPointStar(ctx, cx, cy, 8, 2.5);
  }

  // Top Bethlehem star divider
  ctx.strokeStyle = 'rgba(230, 195, 115, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(drawSize / 2 - 140, 116);
  ctx.lineTo(drawSize / 2 - 26, 116);
  ctx.moveTo(drawSize / 2 + 26, 116);
  ctx.lineTo(drawSize / 2 + 140, 116);
  ctx.stroke();
  ctx.fillStyle = '#f2d38a';
  drawFourPointStar(ctx, drawSize / 2, 116, 14, 4.2);

  // Card index
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(230, 195, 115, 0.72)';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText(String(cardNumber).padStart(2, '0'), drawSize / 2, 166);

  // Photo title (auto-scaled to fit cleanly inside the gold frame without clipping)
  const safeTitle = (title || 'Lời Chúc Giáng Sinh').trim().slice(0, 60);
  ctx.fillStyle = '#f6dca0';
  let titleFontSize = 32;
  ctx.font = `600 ${titleFontSize}px "Cormorant Garamond", "Be Vietnam Pro", Georgia, serif`;
  const maxTitleWidth = drawSize - 140;
  while (titleFontSize > 18 && ctx.measureText(safeTitle).width > maxTitleWidth) {
    titleFontSize -= 2;
    ctx.font = `600 ${titleFontSize}px "Cormorant Garamond", "Be Vietnam Pro", Georgia, serif`;
  }
  ctx.fillText(safeTitle, drawSize / 2, 224);

  // Thin hairline separator
  ctx.strokeStyle = 'rgba(230, 195, 115, 0.5)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(drawSize / 2 - 86, 250);
  ctx.lineTo(drawSize / 2 + 86, 250);
  ctx.stroke();

  // Wrapped personalized wish centered vertically inside body zone
  const safeWish = (wish || DEFAULT_FALLBACK_WISHES[(cardNumber - 1) % DEFAULT_FALLBACK_WISHES.length]).trim();
  ctx.fillStyle = '#fff7e8';
  ctx.font = '500 30px "Be Vietnam Pro", system-ui, sans-serif';
  const lines = wrapVietnameseText(ctx, safeWish, drawSize - 156, 6);
  const lineHeight = 44;
  const totalHeight = lines.length * lineHeight;
  const startY = 444 - totalHeight * 0.5 + lineHeight * 0.72;
  for (let i = 0; i < lines.length; i += 1) {
    ctx.fillText(lines[i], drawSize / 2, startY + i * lineHeight);
  }

  // Bottom formal flourish
  ctx.strokeStyle = 'rgba(230, 195, 115, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(drawSize / 2 - 150, 648);
  ctx.lineTo(drawSize / 2 + 150, 648);
  ctx.stroke();
  ctx.fillStyle = '#ebd08f';
  ctx.font = 'italic 500 24px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('✦  Merry Christmas • My Love  ✦', drawSize / 2, 690);

  return canvas;
}

function normalizePhotoItem(entry: string | PhotoItem): PhotoItem | null {
  if (typeof entry === 'string') {
    const clean = entry.trim();
    return clean ? { url: clean, type: isVideoMediaUrl(clean) ? 'video' : 'image' } : null;
  }
  if (entry && typeof entry === 'object' && typeof entry.url === 'string') {
    const clean = entry.url.trim();
    if (!clean) return null;
    const isVideo = entry.type === 'video' || isVideoMediaUrl(clean);
    return {
      url: clean,
      type: isVideo ? 'video' : 'image',
      title: typeof entry.title === 'string' && entry.title.trim() ? entry.title.trim() : undefined,
      wish: typeof entry.wish === 'string' && entry.wish.trim() ? entry.wish.trim() : undefined,
    };
  }
  return null;
}

export async function fetchPhotoManifest(): Promise<ManifestData> {
  try {
    const resp = await fetch(resolvePublicAsset('photos/manifest.json'), { cache: 'no-store' });
    if (!resp.ok) return { photos: [], music: null, homeMusic: null };
    const data: unknown = await resp.json();
    if (Array.isArray(data)) {
      const photos = data
        .map((x) => normalizePhotoItem(x as string | PhotoItem))
        .filter((x): x is PhotoItem => x !== null);
      return { photos, music: null, homeMusic: null };
    }
    if (data && typeof data === 'object') {
      const rec = data as { photos?: unknown; music?: unknown; homeMusic?: unknown };
      const photos = Array.isArray(rec.photos)
        ? rec.photos
            .map((x) => normalizePhotoItem(x as string | PhotoItem))
            .filter((x): x is PhotoItem => x !== null)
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

interface PreparedCardData {
  frontTexture: THREE.Texture;
  backTexture: THREE.Texture;
  videoEl: HTMLVideoElement | null;
  title: string;
  wish: string;
}

export class PhotoGalaxy {
  public readonly group = new THREE.Group();

  private readonly frameGeom = new THREE.BoxGeometry(CARD_OUTER, CARD_OUTER, CARD_DEPTH);
  private readonly photoGeom = new THREE.PlaneGeometry(CARD_INNER, CARD_INNER);
  private readonly backGeom = new THREE.PlaneGeometry(CARD_INNER, CARD_INNER);

  private cards: PhotoCard[] = [];
  private frameMeshes: THREE.Mesh[] = [];
  private textures: THREE.Texture[] = [];
  private backTextures: THREE.Texture[] = [];
  private objectUrls: string[] = [];
  private mode: GalaxyMode = 'tree';
  private focusedIndex = 0;
  private hoveredIndex = -1;
  private dwellProgress = 0;
  private wishUnlocked = false;
  private disposed = false;

  // Scratch vectors, quaternions & raycaster (zero per-frame allocations)
  private readonly _targetPos = new THREE.Vector3();
  private readonly _forward = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _targetQuat = new THREE.Quaternion();
  private readonly _flipQuat = new THREE.Quaternion();
  private readonly _upAxis = new THREE.Vector3(0, 1, 0);
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _ndc = new THREE.Vector2();
  private readonly _proj = new THREE.Vector3();

  public async loadInitialPhotos(items: Array<string | PhotoItem>): Promise<void> {
    if (this.disposed) return;

    const prepared: PreparedCardData[] = [];
    const normalized = items
      .map((item) => normalizePhotoItem(item))
      .filter((x): x is PhotoItem => x !== null)
      .slice(0, MAX_GALAXY_PHOTOS);

    if (normalized.length > 0) {
      const results = await Promise.allSettled(
        normalized.map(async (item, idx) => {
          const safeUrl =
            /^https?:\/\//i.test(item.url) || item.url.startsWith('data:')
              ? item.url
              : resolvePublicAsset(item.url.startsWith('/') ? item.url.slice(1) : `photos/${item.url}`);
          const isVideo = item.type === 'video' || isVideoMediaUrl(safeUrl);
          let frontTexture: THREE.Texture;
          let videoEl: HTMLVideoElement | null = null;

          if (isVideo) {
            const loaded = await loadVideoTexture(safeUrl);
            frontTexture = loaded.texture;
            videoEl = loaded.videoEl;
          } else {
            const img = await loadImageElement(safeUrl);
            const sq = cropImageToSquareCanvas(img, 512);
            frontTexture = new THREE.CanvasTexture(sq);
            applyCardTextureSettings(frontTexture);
          }

          const title = item.title || `Kỷ Niệm #${idx + 1}`;
          const wish = item.wish || DEFAULT_FALLBACK_WISHES[idx % DEFAULT_FALLBACK_WISHES.length];
          const backTexture = new THREE.CanvasTexture(drawWishCardCanvas(title, wish, idx + 1));
          applyCardTextureSettings(backTexture);

          return { frontTexture, backTexture, videoEl, title, wish };
        }),
      );
      for (const r of results) {
        if (r.status === 'fulfilled') {
          prepared.push(r.value);
        }
      }
    }

    if (this.disposed) {
      prepared.forEach((p) => {
        if (p.videoEl) {
          p.videoEl.pause();
          p.videoEl.removeAttribute('src');
          p.videoEl.load();
        }
        p.frontTexture.dispose();
        p.backTexture.dispose();
      });
      return;
    }

    if (prepared.length === 0) {
      for (let i = 0; i < FALLBACK_CARDS.length; i += 1) {
        const cfg = FALLBACK_CARDS[i];
        const frontTexture = new THREE.CanvasTexture(drawProceduralCardCanvas(cfg, i));
        applyCardTextureSettings(frontTexture);

        const backTexture = new THREE.CanvasTexture(drawWishCardCanvas(cfg.title, cfg.wish, i + 1));
        applyCardTextureSettings(backTexture);

        prepared.push({ frontTexture, backTexture, videoEl: null, title: cfg.title, wish: cfg.wish });
      }
    }

    this.rebuildCards(prepared);
  }

  public async addUserPhotos(files: FileList): Promise<number> {
    const mediaFiles = Array.from(files)
      .filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'))
      .slice(0, MAX_GALAXY_PHOTOS);
    if (mediaFiles.length === 0) return 0;

    const newUrls: string[] = [];
    const prepared: PreparedCardData[] = [];

    for (let i = 0; i < mediaFiles.length; i += 1) {
      const file = mediaFiles[i];
      const objUrl = URL.createObjectURL(file);
      newUrls.push(objUrl);
      try {
        let frontTexture: THREE.Texture;
        let videoEl: HTMLVideoElement | null = null;

        if (file.type.startsWith('video/')) {
          const loaded = await loadVideoTexture(objUrl);
          frontTexture = loaded.texture;
          videoEl = loaded.videoEl;
        } else {
          const img = await loadImageElement(objUrl);
          const sq = cropImageToSquareCanvas(img, 512);
          frontTexture = new THREE.CanvasTexture(sq);
          applyCardTextureSettings(frontTexture);
        }

        const title = file.name.replace(/\.[^.]+$/, '').slice(0, 32) || `Kỷ Niệm #${i + 1}`;
        const wish = DEFAULT_FALLBACK_WISHES[i % DEFAULT_FALLBACK_WISHES.length];
        const backTexture = new THREE.CanvasTexture(drawWishCardCanvas(title, wish, i + 1));
        applyCardTextureSettings(backTexture);

        prepared.push({ frontTexture, backTexture, videoEl, title, wish });
      } catch {
        // Skip unreadable media file
      }
    }

    if (this.disposed || prepared.length === 0) {
      newUrls.forEach((u) => URL.revokeObjectURL(u));
      prepared.forEach((p) => {
        if (p.videoEl) {
          p.videoEl.pause();
          p.videoEl.removeAttribute('src');
          p.videoEl.load();
        }
        p.frontTexture.dispose();
        p.backTexture.dispose();
      });
      return 0;
    }

    this.revokeObjectUrls();
    this.objectUrls = newUrls;
    this.rebuildCards(prepared);
    this.focusedIndex = 0;
    this.wishUnlocked = false;
    return prepared.length;
  }

  private revokeObjectUrls(): void {
    for (const u of this.objectUrls) {
      URL.revokeObjectURL(u);
    }
    this.objectUrls = [];
  }

  private clearCards(): void {
    for (const card of this.cards) {
      if (card.videoEl) {
        card.videoEl.pause();
        card.videoEl.removeAttribute('src');
        card.videoEl.load();
        card.videoEl = null;
      }
      this.group.remove(card.group);
      card.frameMat.dispose();
      card.photoMat.dispose();
      card.backMat.dispose();
    }
    for (const tex of this.textures) {
      tex.dispose();
    }
    for (const tex of this.backTextures) {
      tex.dispose();
    }
    this.cards = [];
    this.frameMeshes = [];
    this.textures = [];
    this.backTextures = [];
    this.hoveredIndex = -1;
  }

  private rebuildCards(prepared: PreparedCardData[]): void {
    this.clearCards();
    this.textures = prepared.map((p) => p.frontTexture);
    this.backTextures = prepared.map((p) => p.backTexture);
    const count = prepared.length;

    for (let i = 0; i < count; i += 1) {
      const item = prepared[i];
      const group = new THREE.Group();

      const frameMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(0.40, 0.27, 0.10),
        transparent: true,
        opacity: 1,
      });
      const frameMesh = new THREE.Mesh(this.frameGeom, frameMat);
      frameMesh.userData.cardIndex = i;
      group.add(frameMesh);
      this.frameMeshes.push(frameMesh);

      const photoMat = new THREE.MeshBasicMaterial({
        map: item.frontTexture,
        color: new THREE.Color(PHOTO_CRISP_TINT, PHOTO_CRISP_TINT, PHOTO_CRISP_TINT),
        transparent: true,
        opacity: 1,
      });
      const photoMesh = new THREE.Mesh(this.photoGeom, photoMat);
      photoMesh.position.z = CARD_DEPTH * 0.5 + 0.004;
      group.add(photoMesh);

      const backMat = new THREE.MeshBasicMaterial({
        map: item.backTexture,
        color: new THREE.Color().setRGB(WISH_CRISP_TINT, WISH_CRISP_TINT * 0.92, WISH_CRISP_TINT * 0.82),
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
        videoEl: item.videoEl,
        title: item.title,
        wish: item.wish,
        orbitRadius: Math.min(8.8, orbitRadius),
        orbitAngle,
        orbitSpeed: 0.045 + (i % 3) * 0.012,
        baseY,
        bobPhase: i * 1.17,
        bobAmp: 0.28 + (i % 3) * 0.1,
        currentScale: 0,
        flipAngle: 0,
      });
    }
  }

  private syncVideoPlayback(): void {
    for (let i = 0; i < this.cards.length; i += 1) {
      const video = this.cards[i].videoEl;
      if (!video) continue;
      const shouldPlay = this.mode === 'focus' && i === this.focusedIndex && !this.wishUnlocked;
      if (shouldPlay) {
        if (video.paused) {
          void video.play().catch(() => {
            // Autoplay fallback: keep crisp paused frame if browser blocks
          });
        }
      } else if (!video.paused) {
        video.pause();
      }
    }
  }

  public setMode(mode: GalaxyMode): void {
    this.mode = mode;
    if (mode !== 'focus') {
      this.wishUnlocked = false;
    }
    if (mode !== 'galaxy') {
      this.hoveredIndex = -1;
      this.dwellProgress = 0;
    }
    this.syncVideoPlayback();
  }

  public setDwellProgress(progress: number): void {
    this.dwellProgress = THREE.MathUtils.clamp(progress, 0, 1);
  }

  public getMode(): GalaxyMode {
    return this.mode;
  }

  public pickCardAtNdc(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
    magnetRadius = 0.28,
  ): number {
    if (this.cards.length === 0 || this.frameMeshes.length === 0) return -1;

    this._raycaster.setFromCamera(this._ndc.set(ndcX, ndcY), camera);
    const hits = this._raycaster.intersectObjects(this.frameMeshes, false);
    for (const hit of hits) {
      const idx = hit.object.userData.cardIndex as number | undefined;
      if (idx !== undefined && this.cards[idx]?.group.visible) {
        return idx;
      }
    }

    let bestIdx = -1;
    let bestScore = magnetRadius;
    for (let i = 0; i < this.cards.length; i += 1) {
      const card = this.cards[i];
      if (!card.group.visible) continue;
      this._proj.copy(card.group.position).project(camera);
      if (this._proj.z < -1 || this._proj.z > 1) continue;
      const dist = Math.hypot(this._proj.x - ndcX, this._proj.y - ndcY);
      const score = dist + (this._proj.z + 1) * 0.04;
      if (dist <= magnetRadius && score < bestScore + 0.04) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  public updateSpotlight(
    camera: THREE.Camera,
    aimActive = false,
    aimNdcX = 0,
    aimNdcY = 0,
  ): number {
    if (this.mode !== 'galaxy' || this.cards.length === 0) {
      this.hoveredIndex = -1;
      return -1;
    }

    const targetX = aimActive ? aimNdcX : 0;
    const targetY = aimActive ? aimNdcY : 0;
    const maxDist = aimActive ? 1.45 : 0.72;
    const depthWeight = aimActive ? 0.10 : 0.14;

    let bestIdx = -1;
    let bestScore = Infinity;
    for (let i = 0; i < this.cards.length; i += 1) {
      const card = this.cards[i];
      if (!card.group.visible) continue;
      this._proj.copy(card.group.position).project(camera);
      if (this._proj.z < -1 || this._proj.z > 1) continue;
      const rawDist = Math.hypot(this._proj.x - targetX, this._proj.y - targetY);
      if (rawDist > maxDist) continue;
      const score =
        rawDist +
        (this._proj.z + 1) * depthWeight -
        (i === this.hoveredIndex ? 0.09 : 0);
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    this.hoveredIndex = bestIdx;
    return bestIdx;
  }

  public updateCenterSpotlight(camera: THREE.Camera): number {
    return this.updateSpotlight(camera, false, 0, 0);
  }

  public getHoveredIndex(): number {
    return this.hoveredIndex;
  }

  public focusByIndex(index: number): number {
    if (this.cards.length === 0) return 0;
    const clamped = Math.max(0, Math.min(this.cards.length - 1, index));
    this.focusedIndex = clamped;
    this.mode = 'focus';
    this.hoveredIndex = -1;
    this.dwellProgress = 0;
    this.wishUnlocked = false;
    this.syncVideoPlayback();
    return this.focusedIndex;
  }

  public focusAimedOrNearest(camera: THREE.Camera): number {
    if (this.cards.length === 0) return 0;
    const chosen =
      this.hoveredIndex >= 0
        ? this.hoveredIndex
        : this.updateCenterSpotlight(camera);
    if (chosen < 0) {
      return this.focusNearest(camera);
    }
    return this.focusByIndex(chosen);
  }

  public focusNext(): number {
    if (this.cards.length === 0) return 0;
    this.focusedIndex = (this.focusedIndex + 1) % this.cards.length;
    this.mode = 'focus';
    this.hoveredIndex = -1;
    this.dwellProgress = 0;
    this.wishUnlocked = false;
    this.syncVideoPlayback();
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
    return this.focusByIndex(bestIdx);
  }

  public toggleWishUnlock(camera?: THREE.Camera): boolean {
    if (this.cards.length === 0) return false;
    if (this.mode !== 'focus') {
      if (camera) {
        this.focusNearest(camera);
      } else {
        this.mode = 'focus';
      }
      this.wishUnlocked = true;
      this.syncVideoPlayback();
      return true;
    }
    this.wishUnlocked = !this.wishUnlocked;
    this.syncVideoPlayback();
    return this.wishUnlocked;
  }

  public isWishUnlocked(): boolean {
    return this.wishUnlocked;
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
    const kFlip = 1 - Math.exp(-6.5 * dt);

    camera.getWorldDirection(this._forward).normalize();
    this._right.crossVectors(this._forward, camera.up).normalize();

    for (let i = 0; i < this.cards.length; i += 1) {
      const card = this.cards[i];
      const isFocused = this.mode === 'focus' && i === this.focusedIndex;
      const targetFlip = isFocused && this.wishUnlocked ? Math.PI : 0;

      let targetScale = 0;
      let targetFrameGlow = 0.36;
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
        // Warm matte antique-gold when flipped so zero bloom glare washes over the wish text
        targetFrameGlow = this.wishUnlocked ? 0.34 : 0.44;
        targetOpacity = 1;
        targetTint = 0.58;
      } else {
        const a = card.orbitAngle + time * card.orbitSpeed;
        const r = this.mode === 'focus' ? card.orbitRadius * 1.18 : card.orbitRadius;
        const y = card.baseY + Math.sin(time * 0.9 + card.bobPhase) * card.bobAmp;
        this._targetPos.set(Math.cos(a) * r, y, Math.sin(a) * r);
        const isHovered = this.mode === 'galaxy' && i === this.hoveredIndex;
        const dwell = isHovered ? this.dwellProgress : 0;
        targetScale = this.mode === 'focus' ? 0.65 : isHovered ? 1.22 + dwell * 0.14 : 0.96;
        targetFrameGlow = this.mode === 'focus' ? 0.18 : isHovered ? 0.58 + dwell * 0.14 : 0.38;
        targetOpacity = this.mode === 'focus' ? 0.38 : 0.96;
        targetTint = this.mode === 'focus' ? 0.32 : isHovered ? 0.62 + dwell * 0.03 : 0.45;
      }

      card.group.position.lerp(this._targetPos, isFocused ? kPos * 1.35 : kPos);
      card.currentScale = THREE.MathUtils.lerp(card.currentScale, targetScale, kScale);
      const isVisible = card.currentScale > 0.015;
      card.group.visible = isVisible;
      if (!isVisible) continue;
      card.group.scale.setScalar(card.currentScale);

      card.flipAngle = THREE.MathUtils.lerp(card.flipAngle, targetFlip, kFlip);
      this._flipQuat.setFromAxisAngle(this._upAxis, card.flipAngle);
      this._targetQuat.copy(camera.quaternion).multiply(this._flipQuat);
      card.group.quaternion.slerp(this._targetQuat, isFocused ? kPos * 1.6 : kPos * 0.9);

      // Soft warm candlelight gold (linear RGB kept below bloom threshold when reading the wish)
      card.frameMat.color.setRGB(
        THREE.MathUtils.lerp(card.frameMat.color.r, targetFrameGlow, kScale),
        THREE.MathUtils.lerp(card.frameMat.color.g, targetFrameGlow * 0.66, kScale),
        THREE.MathUtils.lerp(card.frameMat.color.b, targetFrameGlow * 0.24, kScale),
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
