export type RgbTuple = [number, number, number];

export interface ChristmasMoodDef {
  id: 'candle_gold' | 'peaceful_spruce' | 'velvet_crimson' | 'candle_rose';
  label: string;
  col0: string;
  col1: string;
  col2: string;
  col3: string;
  col4: string;
  ribbon0: string;
  ribbon1: string;
  heart0: string;
  heart1: string;
  skyHorizon: string;
  snowTint: string;
}

export interface SampledChristmasPalette {
  moodIndex: number;
  label: string;
  col0: RgbTuple;
  col1: RgbTuple;
  col2: RgbTuple;
  col3: RgbTuple;
  col4: RgbTuple;
  ribbon0: RgbTuple;
  ribbon1: RgbTuple;
  heart0: RgbTuple;
  heart1: RgbTuple;
  skyHorizon: RgbTuple;
  snowTint: RgbTuple;
}

export const MOOD_DURATION_SEC = 9.0;

// 4 warm, peaceful Christmas moods cycling seamlessly across the entire tree, ribbon, heart & sky
export const CHRISTMAS_MOODS: ChristmasMoodDef[] = [
  {
    id: 'candle_gold',
    label: 'Ấm Áp Ánh Nến',
    col0: '#f0b94b',
    col1: '#c2761d',
    col2: '#ffe4a8',
    col3: '#e84848',
    col4: '#2ea868',
    ribbon0: '#ffe296',
    ribbon1: '#fff8de',
    heart0: '#ffd066',
    heart1: '#ff8260',
    skyHorizon: '#1b1209',
    snowTint: '#fff5de',
  },
  {
    id: 'peaceful_spruce',
    label: 'An Lành Rừng Thông',
    col0: '#34ad6d',
    col1: '#1d6f49',
    col2: '#e4f7ec',
    col3: '#f5c156',
    col4: '#e54b54',
    ribbon0: '#ffe394',
    ribbon1: '#fff8e1',
    heart0: '#ffd873',
    heart1: '#fff6da',
    skyHorizon: '#0c1a14',
    snowTint: '#ecfbf2',
  },
  {
    id: 'velvet_crimson',
    label: 'Đỏ Nhung & Vàng Kim',
    col0: '#e34e5b',
    col1: '#9e2a3b',
    col2: '#ffd699',
    col3: '#f5c35b',
    col4: '#35ad6d',
    ribbon0: '#ffe5ad',
    ribbon1: '#fff7e6',
    heart0: '#ff7a88',
    heart1: '#fff2f4',
    skyHorizon: '#1d0c12',
    snowTint: '#ffefe8',
  },
  {
    id: 'candle_rose',
    label: 'Tuyết Hồng Bình Yên',
    col0: '#f295b7',
    col1: '#bf5985',
    col2: '#ffccd9',
    col3: '#ffffff',
    col4: '#f7cf86',
    ribbon0: '#ffe0ee',
    ribbon1: '#fff8fb',
    heart0: '#ff9bc2',
    heart1: '#ffffff',
    skyHorizon: '#170c1c',
    snowTint: '#fff0f6',
  },
];

function hexToRgbLinear(hex: string): RgbTuple {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  // Convert sRGB [0,1] -> linear RGB [0,1] so Three.js ShaderMaterial colors stay rich under ACESFilmicToneMapping
  const srgbToLin = (c: number): number =>
    c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return [srgbToLin(r), srgbToLin(g), srgbToLin(b)];
}

interface CompiledMood {
  label: string;
  col0: RgbTuple;
  col1: RgbTuple;
  col2: RgbTuple;
  col3: RgbTuple;
  col4: RgbTuple;
  ribbon0: RgbTuple;
  ribbon1: RgbTuple;
  heart0: RgbTuple;
  heart1: RgbTuple;
  skyHorizon: RgbTuple;
  snowTint: RgbTuple;
}

const COMPILED_MOODS: CompiledMood[] = CHRISTMAS_MOODS.map((m) => ({
  label: m.label,
  col0: hexToRgbLinear(m.col0),
  col1: hexToRgbLinear(m.col1),
  col2: hexToRgbLinear(m.col2),
  col3: hexToRgbLinear(m.col3),
  col4: hexToRgbLinear(m.col4),
  ribbon0: hexToRgbLinear(m.ribbon0),
  ribbon1: hexToRgbLinear(m.ribbon1),
  heart0: hexToRgbLinear(m.heart0),
  heart1: hexToRgbLinear(m.heart1),
  skyHorizon: hexToRgbLinear(m.skyHorizon),
  snowTint: hexToRgbLinear(m.snowTint),
}));

function lerpTuple(a: RgbTuple, b: RgbTuple, t: number): RgbTuple {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

export function sampleChristmasPalette(cyclePos: number): SampledChristmasPalette {
  const n = COMPILED_MOODS.length;
  const wrapped = ((cyclePos % n) + n) % n;
  const idxA = Math.floor(wrapped) % n;
  const idxB = (idxA + 1) % n;
  const frac = wrapped - Math.floor(wrapped);
  // Smooth cosine easing for effortless candlelit color drift
  const t = 0.5 - 0.5 * Math.cos(frac * Math.PI);

  const a = COMPILED_MOODS[idxA];
  const b = COMPILED_MOODS[idxB];
  const labelIdx = frac < 0.5 ? idxA : idxB;

  return {
    moodIndex: labelIdx,
    label: COMPILED_MOODS[labelIdx].label,
    col0: lerpTuple(a.col0, b.col0, t),
    col1: lerpTuple(a.col1, b.col1, t),
    col2: lerpTuple(a.col2, b.col2, t),
    col3: lerpTuple(a.col3, b.col3, t),
    col4: lerpTuple(a.col4, b.col4, t),
    ribbon0: lerpTuple(a.ribbon0, b.ribbon0, t),
    ribbon1: lerpTuple(a.ribbon1, b.ribbon1, t),
    heart0: lerpTuple(a.heart0, b.heart0, t),
    heart1: lerpTuple(a.heart1, b.heart1, t),
    skyHorizon: lerpTuple(a.skyHorizon, b.skyHorizon, t),
    snowTint: lerpTuple(a.snowTint, b.snowTint, t),
  };
}
