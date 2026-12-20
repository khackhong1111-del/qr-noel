import { Color } from 'three';
import type { QrMatrixData } from '../qr/qrGenerator.ts';

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export const SEASON_ORDER: readonly SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];

export interface VoxelPose {
  y: number;
  scaleY: number;
  scaleXZ: number;
  r: number;
  g: number;
  b: number;
  qrR: number;
  qrG: number;
  qrB: number;
}

export interface SeasonConfig {
  id: SeasonId;
  label: string;
  icon: string;
  speciesName: string;
  accentColor: string;
  qrColor: string;
  qrFinderColor: string;
  qrPalette: string[];
  qrFinderRingColor: string;
  qrFinderCoreColor: string;
  qrBgColor: string;
  backdrop: {
    top: string;
    mid: string;
    bottom: string;
    glowA: string;
    glowB: string;
  };
  groundColor: string;
  tile3dColor: string;
  borderTile3dColor: string;
  plinthColor: string;
  barkColor: string;
  foliagePalette: [string, string, string, string, string];
  foliageAccents?: [string, string];
  grass: {
    colors: [string, string, string];
    accentColor: string;
    heightMin: number;
    heightMax: number;
    swayStrength: number;
  };
  lighting: {
    sunColor: string;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    ambientIntensity: number;
  };
  particles: {
    colors: string[];
    fallSpeed: number;
    swayAmp: number;
    swayFreq: number;
    spiralAmp: number;
    spinSpeed: number;
    scaleXYZ: [number, number, number];
    riseUp?: boolean;
  };
}

export const SEASON_CONFIGS: Record<SeasonId, SeasonConfig> = {
  spring: {
    id: 'spring',
    label: 'Xuân',
    icon: '🌸',
    speciesName: 'Rừng Hoa Anh Đào & Thỏ Trắng',
    accentColor: '#d94878',
    qrColor: '#c9366b',
    qrFinderColor: '#a82055',
    qrPalette: ['#a82055', '#c9366b', '#d44076', '#8c4738'],
    qrFinderRingColor: '#a82055',
    qrFinderCoreColor: '#d44076',
    qrBgColor: '#fffafd',
    backdrop: {
      top: '#fdf1f5',
      mid: '#fae2eb',
      bottom: '#f3e5f0',
      glowA: 'rgba(255, 148, 188, 0.36)',
      glowB: 'rgba(255, 214, 230, 0.45)',
    },
    groundColor: '#f9f2f4',
    tile3dColor: '#eadbe1',
    borderTile3dColor: '#e89bb4',
    plinthColor: '#cfc2c6',
    barkColor: '#8c5838',
    // Vibrant multi-tone Japanese Sakura Pink + white/deep-bud accents
    foliagePalette: ['#ffe3ee', '#ffb3cc', '#ff8db3', '#eb6896', '#c44774'],
    foliageAccents: ['#ffffff', '#ff5c93'],
    grass: {
      colors: ['#f598b6', '#e8749c', '#ffc2d6'],
      accentColor: '#fff0f6',
      heightMin: 1.5,
      heightMax: 3.3,
      swayStrength: 0.23,
    },
    lighting: {
      sunColor: '#fff8f2',
      sunIntensity: 1.65,
      sunPos: [-42, 76, 48],
      hemiSky: '#fff8fb',
      hemiGround: '#d8cfb8',
      hemiIntensity: 1.25,
      ambientIntensity: 0.56,
    },
    particles: {
      colors: ['#ffffff', '#ffe3ec', '#ffb7c5', '#ff9bb4'],
      fallSpeed: 2.8,
      swayAmp: 2.5,
      swayFreq: 1.3,
      spiralAmp: 0.85,
      spinSpeed: 2.4,
      scaleXYZ: [0.58, 0.1, 0.38],
    },
  },
  summer: {
    id: 'summer',
    label: 'Hạ',
    icon: '🌳',
    speciesName: 'Rừng Sồi Xanh Mát & Hươu Sao',
    accentColor: '#2c8a28',
    qrColor: '#247a27',
    qrFinderColor: '#1a5e20',
    qrPalette: ['#1a5e20', '#247a27', '#318f2b', '#1d65b8'],
    qrFinderRingColor: '#1a5e20',
    qrFinderCoreColor: '#318f2b',
    qrBgColor: '#f9fdfa',
    backdrop: {
      top: '#f6f2e8',
      mid: '#eef3e8',
      bottom: '#e8f1eb',
      glowA: 'rgba(155, 212, 88, 0.24)',
      glowB: 'rgba(255, 236, 179, 0.34)',
    },
    groundColor: '#f5f1e8',
    tile3dColor: '#dfd9cc',
    borderTile3dColor: '#5fa832',
    plinthColor: '#c7c3b8',
    barkColor: '#7d4d2c',
    // Lush sunlit botanical greens matching Image 2
    foliagePalette: ['#9bd458', '#7ac242', '#5da832', '#478e25', '#326e1a'],
    grass: {
      colors: ['#5cb82e', '#439620', '#84d448'],
      accentColor: '#f5d742',
      heightMin: 1.6,
      heightMax: 3.4,
      swayStrength: 0.25,
    },
    lighting: {
      sunColor: '#fff5d6',
      sunIntensity: 1.85,
      sunPos: [-38, 84, 42],
      hemiSky: '#f2faec',
      hemiGround: '#c9cfa8',
      hemiIntensity: 1.15,
      ambientIntensity: 0.5,
    },
    particles: {
      colors: ['#f5d742', '#ffe885', '#f8f9fa', '#b7e887'],
      fallSpeed: 1.65,
      swayAmp: 1.9,
      swayFreq: 1.5,
      spiralAmp: 0.85,
      spinSpeed: 1.4,
      scaleXYZ: [0.28, 0.28, 0.28],
      riseUp: true,
    },
  },
  autumn: {
    id: 'autumn',
    label: 'Thu',
    icon: '🍁',
    speciesName: 'Rừng Phong Đỏ Kyoto & Cáo Đỏ',
    accentColor: '#c93824',
    qrColor: '#bf2c1b',
    qrFinderColor: '#8c1d18',
    qrPalette: ['#8c1d18', '#bf2c1b', '#cc4c14', '#ad6400'],
    qrFinderRingColor: '#8c1d18',
    qrFinderCoreColor: '#cc4c14',
    qrBgColor: '#fffbf7',
    backdrop: {
      top: '#f9f0e6',
      mid: '#f5e2cf',
      bottom: '#efd4bc',
      glowA: 'rgba(245, 158, 40, 0.26)',
      glowB: 'rgba(227, 103, 34, 0.22)',
    },
    groundColor: '#f7f0e6',
    tile3dColor: '#e2d4c2',
    borderTile3dColor: '#c4853b',
    plinthColor: '#c7b8a8',
    barkColor: '#663d28',
    // Fiery Kyoto maple painterly palette
    foliagePalette: ['#ffd15c', '#f59e28', '#e36722', '#c93824', '#8e2218'],
    grass: {
      colors: ['#d49b46', '#b8762c', '#e6b865'],
      accentColor: '#c93824',
      heightMin: 1.35,
      heightMax: 2.85,
      swayStrength: 0.24,
    },
    lighting: {
      sunColor: '#ffdfb8',
      sunIntensity: 1.85,
      sunPos: [-52, 66, 42],
      hemiSky: '#fff0dd',
      hemiGround: '#d4b28e',
      hemiIntensity: 1.12,
      ambientIntensity: 0.5,
    },
    particles: {
      colors: ['#c93824', '#e36722', '#f59e28', '#ffd15c'],
      fallSpeed: 3.3,
      swayAmp: 1.8,
      swayFreq: 1.65,
      spiralAmp: 2.2,
      spinSpeed: 3.1,
      scaleXYZ: [0.62, 0.1, 0.46],
    },
  },
  winter: {
    id: 'winter',
    label: 'Đông',
    icon: '🎄',
    speciesName: 'Rừng Thông Noel • Ông Già Noel Cưỡi Tuần Lộc',
    accentColor: '#145a78',
    qrColor: '#0f5432',
    qrFinderColor: '#0f5432',
    qrPalette: ['#0f5432', '#1a7346', '#18578a', '#c41e33', '#9e6b00'],
    qrFinderRingColor: '#0f5432',
    qrFinderCoreColor: '#c41e33',
    qrBgColor: '#f9fcff',
    backdrop: {
      top: '#eff4fa',
      mid: '#e3edf8',
      bottom: '#d6e4f5',
      glowA: 'rgba(173, 210, 250, 0.34)',
      glowB: 'rgba(232, 243, 255, 0.45)',
    },
    groundColor: '#f3f7fc',
    tile3dColor: '#d9e4f0',
    borderTile3dColor: '#9ec0d9',
    plinthColor: '#bcc9d6',
    barkColor: '#5c3b28',
    // Snow-frosted Alpine Christmas Pine + festive red & gold ornament sprigs
    foliagePalette: ['#ffffff', '#eef5fc', '#2b8252', '#1c633c', '#0f4528'],
    foliageAccents: ['#e63946', '#ffd166'],
    grass: {
      colors: ['#dce8f5', '#bdd2e8', '#f5f9ff'],
      accentColor: '#3d8c63',
      heightMin: 0.9,
      heightMax: 1.9,
      swayStrength: 0.12,
    },
    lighting: {
      sunColor: '#edf4ff',
      sunIntensity: 1.75,
      sunPos: [-40, 74, 48],
      hemiSky: '#e8f2fc',
      hemiGround: '#c4d3e3',
      hemiIntensity: 1.25,
      ambientIntensity: 0.54,
    },
    particles: {
      colors: ['#ffffff', '#f1f5f9', '#e2e8f0', '#dbeafe'],
      fallSpeed: 2.9,
      swayAmp: 2.1,
      swayFreq: 0.9,
      spiralAmp: 0.55,
      spinSpeed: 1.9,
      scaleXYZ: [0.34, 0.34, 0.34],
    },
  },
};

const _c = new Color();

function hexToRgb(hex: string): [number, number, number] {
  _c.set(hex);
  return [_c.r, _c.g, _c.b];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function isBorderOrFinderCell(row: number, col: number, size: number, isFinder: boolean): boolean {
  return isFinder || row < 3 || row >= size - 3 || col < 3 || col >= size - 3;
}

// Flat, subtly embossed courtyard mosaic tiles in 3D view morphing smoothly to
// an artful multi-color seasonal QR palette pulled directly from each season's colors.
export function computeSeasonPoses(seasonId: SeasonId, qr: QrMatrixData): VoxelPose[] {
  const cfg = SEASON_CONFIGS[seasonId];
  const tileRgb = hexToRgb(cfg.tile3dColor);
  const borderRgb = hexToRgb(cfg.borderTile3dColor);
  const palRgb = cfg.qrPalette.map(hexToRgb);
  const finderRingRgb = hexToRgb(cfg.qrFinderRingColor);
  const finderCoreRgb = hexToRgb(cfg.qrFinderCoreColor);

  return qr.modules.map((mod) => {
    const isEdge = isBorderOrFinderCell(mod.row, mod.col, qr.size, mod.isFinder);
    const baseRgb = isEdge ? borderRgb : tileRgb;
    const delta = (mod.hash - 0.5) * 0.04;
    const sy = isEdge ? 0.14 : 0.08;

    let qrRgb: [number, number, number];
    if (mod.isFinder) {
      qrRgb = mod.isFinderCore ? finderCoreRgb : finderRingRgb;
    } else if (palRgb.length >= 5 && mod.hash2 > 0.94) {
      qrRgb = palRgb[4]; // festive gold accent (Winter)
    } else if (palRgb.length >= 4 && mod.hash2 > 0.89) {
      qrRgb = palRgb[3]; // seasonal accent (bark / bluebird / amber / Santa red)
    } else {
      // Smooth organic spatial gradient across the season's 3 primary shades
      const wave = clamp01(
        0.5 + 0.35 * (mod.nx * 0.65 + mod.nz * 0.55) + 0.18 * Math.sin(mod.nx * 3.2 - mod.nz * 2.6),
      );
      if (wave < 0.5) {
        const t = wave * 2;
        qrRgb = [
          palRgb[0][0] + (palRgb[1][0] - palRgb[0][0]) * t,
          palRgb[0][1] + (palRgb[1][1] - palRgb[0][1]) * t,
          palRgb[0][2] + (palRgb[1][2] - palRgb[0][2]) * t,
        ];
      } else {
        const t = (wave - 0.5) * 2;
        qrRgb = [
          palRgb[1][0] + (palRgb[2][0] - palRgb[1][0]) * t,
          palRgb[1][1] + (palRgb[2][1] - palRgb[1][1]) * t,
          palRgb[1][2] + (palRgb[2][2] - palRgb[1][2]) * t,
        ];
      }
    }

    return {
      y: sy * 0.5,
      scaleY: sy,
      scaleXZ: 0.96,
      r: clamp01(baseRgb[0] + delta),
      g: clamp01(baseRgb[1] + delta),
      b: clamp01(baseRgb[2] + delta),
      qrR: clamp01(qrRgb[0]),
      qrG: clamp01(qrRgb[1]),
      qrB: clamp01(qrRgb[2]),
    };
  });
}
