import qrcode from 'qrcode-generator';

const utf8Encoder = new TextEncoder();

// Ensure UTF-8 byte encoding so Vietnamese text and Unicode URLs encode cleanly.
qrcode.stringToBytes = (text: string): number[] => Array.from(utf8Encoder.encode(text));

export interface QrModule {
  index: number;
  row: number;
  col: number;
  x: number;           // col - (size - 1) / 2
  z: number;           // row - (size - 1) / 2
  nx: number;          // normalized [-1, 1]
  nz: number;          // normalized [-1, 1]
  radiusNorm: number;  // Math.hypot(nx, nz)
  angle: number;       // Math.atan2(nz, nx)
  isFinder: boolean;   // inside any of the 3 7x7 corner finder squares
  isFinderCore: boolean; // inner 3x3 center of finder
  isFinderRing: boolean; // outer border of 7x7 finder
  hash: number;        // deterministic [0, 1) from (row, col)
  hash2: number;       // independent deterministic [0, 1)
}

export interface QrMatrixData {
  text: string;
  size: number;              // N (49 for Version 8)
  quietZone: number;         // 4 modules
  modules: QrModule[];       // all dark modules (drive real scannable QR voxels)
  lightModules: QrModule[];  // all light modules (drive canopy fillers & swaying grass in 3D view)
}

function hash2D(row: number, col: number, seed: number): number {
  let h = Math.imul(row + 374761393, 668265263) ^ Math.imul(col + 1274126177, 2246822519) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

export function generateQrMatrix(text: string): QrMatrixData {
  const byteLength = utf8Encoder.encode(text).length;
  // Version 8 (49x49 modules) with ECC M (15% recovery) holds up to 152 bytes,
  // keeping dynamic multi-account URLs (?u=<slug>&to=<name>) at a fixed 49x49 grid.
  const typeNumber = byteLength <= 152 ? 8 : 0;

  const qr = qrcode(typeNumber, 'M');
  qr.addData(text);
  qr.make();

  const size = qr.getModuleCount();
  const center = (size - 1) / 2;
  const invHalf = center > 0 ? 1 / center : 1;
  const quietZone = 4;
  const modules: QrModule[] = [];
  const lightModules: QrModule[] = [];

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      let isFinder = false;
      let localRow = -1;
      let localCol = -1;

      if (row < 7 && col < 7) {
        isFinder = true;
        localRow = row;
        localCol = col;
      } else if (row < 7 && col >= size - 7) {
        isFinder = true;
        localRow = row;
        localCol = col - (size - 7);
      } else if (row >= size - 7 && col < 7) {
        isFinder = true;
        localRow = row - (size - 7);
        localCol = col;
      }

      const isFinderCore =
        isFinder && localRow >= 2 && localRow <= 4 && localCol >= 2 && localCol <= 4;
      const isFinderRing =
        isFinder && (localRow === 0 || localRow === 6 || localCol === 0 || localCol === 6);

      // Keep exact screen-upright orientation: +X right (col), +Z down (row)
      const x = col - center;
      const z = row - center;
      const nx = x * invHalf;
      const nz = z * invHalf;
      const isDark = qr.isDark(row, col);

      const entry: QrModule = {
        index: isDark ? modules.length : lightModules.length,
        row,
        col,
        x,
        z,
        nx,
        nz,
        radiusNorm: Math.hypot(nx, nz),
        angle: Math.atan2(nz, nx),
        isFinder,
        isFinderCore,
        isFinderRing,
        hash: hash2D(row, col, 0x9e3779b9),
        hash2: hash2D(row, col, 0x85ebca6b),
      };

      if (isDark) {
        modules.push(entry);
      } else {
        lightModules.push(entry);
      }
    }
  }

  return {
    text,
    size,
    quietZone,
    modules,
    lightModules,
  };
}
