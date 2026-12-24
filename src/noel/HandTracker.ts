import { resolvePublicAsset } from '../router.ts';

export type HandGesture = 'NONE' | 'FIST' | 'OPEN_PALM' | 'POINT' | 'PINCH' | 'PEACE' | 'BINOCULARS';

export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

export interface MultiHandFrame {
  gesture: HandGesture;
  handDetected: boolean;
  handCount: number;
  orbitActive: boolean;
  orbitX: number;
  orbitY: number;
  pointerActive: boolean;
  dualPointActive: boolean;
  pointerX: number;
  pointerY: number;
  selectRaw: boolean;
}

export interface HandTrackingUpdate {
  rawGesture: HandGesture;
  gesture: HandGesture;
  handDetected: boolean;
  handCount: number;
  smoothX: number;
  smoothY: number;
  orbitActive: boolean;
  pointerActive: boolean;
  dualPointActive: boolean;
  pointerX: number;
  pointerY: number;
  peaceTriggered: boolean;
  binocularsTriggered: boolean;
  selectTriggered: boolean;
}

export type HandStartResult =
  | { ok: true; delegate: 'GPU' | 'CPU'; cameraLabel?: string }
  | {
      ok: false;
      reason: 'insecure_context' | 'permission_denied' | 'no_camera' | 'camera_busy' | 'load_error';
      detail?: string;
    };

export const VIRTUAL_CAMERA_RE =
  /obs|virtual|snap|manycam|droidcam|iriun|splitcam|youcam|xsplit|ndi|e2esoft|ivcam/i;

export function sortVideoInputsPhysicalFirst<T extends { label: string }>(devices: T[]): T[] {
  const physical: T[] = [];
  const virtual: T[] = [];
  for (const dev of devices) {
    if (VIRTUAL_CAMERA_RE.test(dev.label)) {
      virtual.push(dev);
    } else {
      physical.push(dev);
    }
  }
  return [...physical, ...virtual];
}

const LOCAL_MEDIAPIPE_WASM_URL = resolvePublicAsset('mediapipe/wasm');
const CDN_MEDIAPIPE_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const LOCAL_HAND_MODEL_URL = resolvePublicAsset('mediapipe/hand_landmarker.task');
const CDN_HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function classifyHandLandmarks(landmarks: NormalizedLandmark[]): HandGesture {
  if (landmarks.length < 21) return 'NONE';

  const wrist = landmarks[0];
  const indexMcp = landmarks[5];
  const middleMcp = landmarks[9];
  const pinkyMcp = landmarks[17];
  const palmSize = Math.max(0.05, dist2D(wrist, middleMcp));

  const thumbTip = landmarks[4];
  const thumbIp = landmarks[3];
  const indexTip = landmarks[8];
  const indexPip = landmarks[6];
  const middleTip = landmarks[12];
  const middlePip = landmarks[10];
  const ringTip = landmarks[16];
  const ringPip = landmarks[14];
  const pinkyTip = landmarks[20];
  const pinkyPip = landmarks[18];

  const pinchRatio = dist2D(thumbTip, indexTip) / palmSize;
  if (pinchRatio < 0.34) {
    return 'PINCH';
  }

  const indexExt = dist2D(indexTip, wrist) > dist2D(indexPip, wrist) * 1.15;
  const middleExt = dist2D(middleTip, wrist) > dist2D(middlePip, wrist) * 1.15;
  const ringExt = dist2D(ringTip, wrist) > dist2D(ringPip, wrist) * 1.15;
  const pinkyExt = dist2D(pinkyTip, wrist) > dist2D(pinkyPip, wrist) * 1.15;
  const thumbExt = dist2D(thumbTip, pinkyMcp) > dist2D(thumbIp, pinkyMcp) * 1.12;

  if (indexExt && middleExt && !ringExt && !pinkyExt) {
    return 'PEACE';
  }

  if (indexExt && !middleExt && !ringExt && !pinkyExt) {
    return 'POINT';
  }

  const extCount = Number(indexExt) + Number(middleExt) + Number(ringExt) + Number(pinkyExt);
  if (extCount >= 4 || (extCount >= 3 && thumbExt)) {
    return 'OPEN_PALM';
  }

  const palmCenter: NormalizedLandmark = {
    x: (wrist.x + indexMcp.x + middleMcp.x + pinkyMcp.x) * 0.25,
    y: (wrist.y + indexMcp.y + middleMcp.y + pinkyMcp.y) * 0.25,
    z: 0,
  };
  const avgTipDist =
    (dist2D(indexTip, palmCenter) +
      dist2D(middleTip, palmCenter) +
      dist2D(ringTip, palmCenter) +
      dist2D(pinkyTip, palmCenter)) /
    4;
  if (extCount === 0 && avgTipDist < palmSize * 1.25) {
    return 'FIST';
  }

  return 'NONE';
}

export function isBinocularLensHand(landmarks: NormalizedLandmark[]): boolean {
  if (landmarks.length < 21) return false;

  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const palmSize = Math.max(0.05, dist2D(wrist, middleMcp));

  const thumbTip = landmarks[4];
  const indexDip = landmarks[7];
  const indexTip = landmarks[8];
  const indexPip = landmarks[6];
  const middleTip = landmarks[12];
  const middlePip = landmarks[10];
  const ringTip = landmarks[16];
  const ringPip = landmarks[14];
  const pinkyTip = landmarks[20];
  const pinkyPip = landmarks[18];

  // Style B: OK-ring lens (thumb tip touching index tip)
  const ringRatio = dist2D(thumbTip, indexTip) / palmSize;
  if (ringRatio < 0.52) {
    return true;
  }

  // Style A: Hollow C/O binocular barrel (fingers curled into tube)
  const indexExt = dist2D(indexTip, wrist) > dist2D(indexPip, wrist) * 1.15;
  const middleExt = dist2D(middleTip, wrist) > dist2D(middlePip, wrist) * 1.15;
  const ringExt = dist2D(ringTip, wrist) > dist2D(ringPip, wrist) * 1.15;
  const pinkyExt = dist2D(pinkyTip, wrist) > dist2D(pinkyPip, wrist) * 1.15;
  const extCount = Number(indexExt) + Number(middleExt) + Number(ringExt) + Number(pinkyExt);
  const barrelGap =
    Math.min(dist2D(thumbTip, indexDip), dist2D(thumbTip, middleTip)) / palmSize;

  return extCount <= 1 && barrelGap < 0.85;
}

function isOpenishPalm(landmarks: NormalizedLandmark[]): boolean {
  if (landmarks.length < 21) return false;

  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const palmSize = Math.max(0.05, dist2D(wrist, middleMcp));
  const pinchRatio = dist2D(landmarks[4], landmarks[8]) / palmSize;
  if (pinchRatio < 0.34) return false;

  const indexExt = dist2D(landmarks[8], wrist) > dist2D(landmarks[6], wrist) * 1.15;
  const middleExt = dist2D(landmarks[12], wrist) > dist2D(landmarks[10], wrist) * 1.15;
  const ringExt = dist2D(landmarks[16], wrist) > dist2D(landmarks[14], wrist) * 1.15;
  const pinkyExt = dist2D(landmarks[20], wrist) > dist2D(landmarks[18], wrist) * 1.15;
  const extCount = Number(indexExt) + Number(middleExt) + Number(ringExt) + Number(pinkyExt);
  return extCount >= 3;
}

function mirroredPalmCenter(hand: NormalizedLandmark[]): [number, number] {
  return [1 - (hand[0].x + hand[9].x) * 0.5, (hand[0].y + hand[9].y) * 0.5];
}

function mirroredPointerTip(hand: NormalizedLandmark[], gesture: HandGesture): [number, number] {
  if (gesture === 'PINCH') {
    return [1 - (hand[4].x + hand[8].x) * 0.5, (hand[4].y + hand[8].y) * 0.5];
  }
  return [1 - hand[8].x, hand[8].y];
}

function clampAim(value: number): number {
  return Math.min(0.98, Math.max(0.02, value));
}

function mirroredPointAim(hand: NormalizedLandmark[]): [number, number] {
  const palmSize = Math.max(0.05, dist2D(hand[0], hand[9]));
  const tipX = 1 - hand[8].x;
  const tipY = hand[8].y;
  const remappedX = (tipX - 0.16) / 0.68;
  const remappedY = (tipY - 0.16) / 0.68;
  const dirX = ((1 - hand[8].x) - (1 - hand[5].x)) / palmSize;
  const rawDirY = (hand[8].y - hand[5].y) / palmSize;
  const dirY = rawDirY > 0.15 ? rawDirY : rawDirY < -1.15 ? (rawDirY + 1.15) * 0.5 : 0;
  return [clampAim(remappedX + dirX * 0.40), clampAim(remappedY + dirY * 0.16)];
}

export function analyzeMultiHandLandmarks(hands: NormalizedLandmark[][]): MultiHandFrame {
  const valid = hands.filter((h) => h.length >= 21);
  if (valid.length === 0) {
    return {
      gesture: 'NONE',
      handDetected: false,
      handCount: 0,
      orbitActive: false,
      orbitX: 0.5,
      orbitY: 0.5,
      pointerActive: false,
      dualPointActive: false,
      pointerX: 0.5,
      pointerY: 0.5,
      selectRaw: false,
    };
  }

  // Priority 1: Two-hand binoculars unlocks/flips the wish card
  if (valid.length >= 2) {
    const h0 = valid[0];
    const h1 = valid[1];
    if (isBinocularLensHand(h0) && isBinocularLensHand(h1)) {
      const cx0 = (h0[0].x + h0[9].x) * 0.5;
      const cy0 = (h0[0].y + h0[9].y) * 0.5;
      const cx1 = (h1[0].x + h1[9].x) * 0.5;
      const cy1 = (h1[0].y + h1[9].y) * 0.5;
      const dx = Math.abs(cx0 - cx1);
      const dy = Math.abs(cy0 - cy1);
      if (dx >= 0.08 && dx <= 0.78 && dy <= 0.30) {
        return {
          gesture: 'BINOCULARS',
          handDetected: true,
          handCount: valid.length,
          orbitActive: false,
          orbitX: 1 - (cx0 + cx1) * 0.5,
          orbitY: (cy0 + cy1) * 0.5,
          pointerActive: false,
          dualPointActive: false,
          pointerX: 0.5,
          pointerY: 0.5,
          selectRaw: false,
        };
      }
    }

    // Priority 2: Dual-hand split roles (order/handedness agnostic)
    const g0 = classifyHandLandmarks(h0);
    const g1 = classifyHandLandmarks(h1);

    const orbitIdx = g0 === 'OPEN_PALM' ? 0 : g1 === 'OPEN_PALM' ? 1 : -1;
    const pinchIdx = g0 === 'PINCH' ? 0 : g1 === 'PINCH' ? 1 : -1;
    const pointIdx = g0 === 'POINT' ? 0 : g1 === 'POINT' ? 1 : -1;

    if (orbitIdx >= 0 && pinchIdx >= 0 && pinchIdx !== orbitIdx) {
      const [ox, oy] = mirroredPalmCenter(valid[orbitIdx]);
      const [px, py] = mirroredPointerTip(valid[pinchIdx], 'PINCH');
      return {
        gesture: 'PINCH',
        handDetected: true,
        handCount: valid.length,
        orbitActive: false, // steady camera during pinch selection
        orbitX: ox,
        orbitY: oy,
        pointerActive: true,
        dualPointActive: false,
        pointerX: px,
        pointerY: py,
        selectRaw: true,
      };
    }

    if (pointIdx >= 0) {
      const otherIdx = 1 - pointIdx;
      const gOther = otherIdx === 0 ? g0 : g1;
      if (gOther === 'OPEN_PALM' || isOpenishPalm(valid[otherIdx])) {
        const [ox, oy] = mirroredPalmCenter(valid[otherIdx]);
        const [px, py] = mirroredPointAim(valid[pointIdx]);
        return {
          gesture: 'OPEN_PALM',
          handDetected: true,
          handCount: valid.length,
          orbitActive: true,
          orbitX: ox,
          orbitY: oy,
          pointerActive: true,
          dualPointActive: true,
          pointerX: px,
          pointerY: py,
          selectRaw: false,
        };
      }
    }

    if (pinchIdx >= 0) {
      const [px, py] = mirroredPointerTip(valid[pinchIdx], 'PINCH');
      return {
        gesture: 'PINCH',
        handDetected: true,
        handCount: valid.length,
        orbitActive: false,
        orbitX: px,
        orbitY: py,
        pointerActive: true,
        dualPointActive: false,
        pointerX: px,
        pointerY: py,
        selectRaw: true,
      };
    }

    if (pointIdx >= 0) {
      const [px, py] = mirroredPointerTip(valid[pointIdx], 'POINT');
      return {
        gesture: 'POINT',
        handDetected: true,
        handCount: valid.length,
        orbitActive: false,
        orbitX: px,
        orbitY: py,
        pointerActive: true,
        dualPointActive: false,
        pointerX: px,
        pointerY: py,
        selectRaw: false,
      };
    }

    if (orbitIdx >= 0) {
      const [ox, oy] = mirroredPalmCenter(valid[orbitIdx]);
      return {
        gesture: 'OPEN_PALM',
        handDetected: true,
        handCount: valid.length,
        orbitActive: true,
        orbitX: ox,
        orbitY: oy,
        pointerActive: false,
        dualPointActive: false,
        pointerX: 0.5,
        pointerY: 0.5,
        selectRaw: false,
      };
    }

    const [cx, cy] = mirroredPalmCenter(h0);
    return {
      gesture: g0,
      handDetected: true,
      handCount: valid.length,
      orbitActive: false,
      orbitX: cx,
      orbitY: cy,
      pointerActive: false,
      dualPointActive: false,
      pointerX: 0.5,
      pointerY: 0.5,
      selectRaw: false,
    };
  }

  // Priority 3: Single hand
  const h0 = valid[0];
  const g0 = classifyHandLandmarks(h0);
  const [ox, oy] = mirroredPalmCenter(h0);
  if (g0 === 'OPEN_PALM') {
    return {
      gesture: 'OPEN_PALM',
      handDetected: true,
      handCount: 1,
      orbitActive: true,
      orbitX: ox,
      orbitY: oy,
      pointerActive: false,
      dualPointActive: false,
      pointerX: 0.5,
      pointerY: 0.5,
      selectRaw: false,
    };
  }
  if (g0 === 'POINT') {
    const [px, py] = mirroredPointerTip(h0, 'POINT');
    return {
      gesture: 'POINT',
      handDetected: true,
      handCount: 1,
      orbitActive: false,
      orbitX: ox,
      orbitY: oy,
      pointerActive: true,
      dualPointActive: false,
      pointerX: px,
      pointerY: py,
      selectRaw: false,
    };
  }
  if (g0 === 'PINCH') {
    const [px, py] = mirroredPointerTip(h0, 'PINCH');
    return {
      gesture: 'PINCH',
      handDetected: true,
      handCount: 1,
      orbitActive: false,
      orbitX: ox,
      orbitY: oy,
      pointerActive: true,
      dualPointActive: false,
      pointerX: px,
      pointerY: py,
      selectRaw: true,
    };
  }
  return {
    gesture: g0,
    handDetected: true,
    handCount: 1,
    orbitActive: false,
    orbitX: ox,
    orbitY: oy,
    pointerActive: false,
    dualPointActive: false,
    pointerX: 0.5,
    pointerY: 0.5,
    selectRaw: false,
  };
}

export function classifyMultiHandLandmarks(hands: NormalizedLandmark[][]): HandGesture {
  return analyzeMultiHandLandmarks(hands).gesture;
}

export class GestureDebouncer {
  private readonly alpha: number;
  private readonly pointerAlpha = 0.28;
  private readonly debounceMs: number;
  private readonly peaceCooldownMs: number;
  private readonly binocularsCooldownMs: number;
  private readonly selectDebounceMs = 220;
  private readonly selectCooldownMs = 900;

  private smoothX = 0.5;
  private smoothY = 0.5;
  private initialized = false;
  private smoothPtrX = 0.5;
  private smoothPtrY = 0.5;
  private ptrInitialized = false;

  private candidateGesture: HandGesture = 'NONE';
  private candidateSinceMs = 0;
  private stableGesture: HandGesture = 'NONE';
  private lastPeaceTriggerMs = -Infinity;
  private lastBinocularsTriggerMs = -Infinity;

  private selectCandidateSinceMs = -1;
  private selectStable = false;
  private lastSelectTriggerMs = -Infinity;

  constructor(
    alpha = 0.22,
    debounceMs = 200,
    peaceCooldownMs = 1200,
    binocularsCooldownMs = 1400,
  ) {
    this.alpha = alpha;
    this.debounceMs = debounceMs;
    this.peaceCooldownMs = peaceCooldownMs;
    this.binocularsCooldownMs = binocularsCooldownMs;
  }

  public reset(): void {
    this.initialized = false;
    this.ptrInitialized = false;
    this.candidateGesture = 'NONE';
    this.candidateSinceMs = 0;
    this.stableGesture = 'NONE';
    this.selectCandidateSinceMs = -1;
    this.selectStable = false;
  }

  public updateFrame(frame: MultiHandFrame, nowMs: number): HandTrackingUpdate {
    if (frame.handDetected) {
      if (!this.initialized) {
        this.smoothX = frame.orbitX;
        this.smoothY = frame.orbitY;
        this.initialized = true;
      } else {
        const dx = frame.orbitX - this.smoothX;
        const dy = frame.orbitY - this.smoothY;
        if (Math.abs(dx) >= 0.004 || Math.abs(dy) >= 0.004) {
          this.smoothX += dx * this.alpha;
          this.smoothY += dy * this.alpha;
        }
      }
    }

    if (frame.pointerActive) {
      if (!this.ptrInitialized) {
        this.smoothPtrX = frame.pointerX;
        this.smoothPtrY = frame.pointerY;
        this.ptrInitialized = true;
      } else {
        const pdx = frame.pointerX - this.smoothPtrX;
        const pdy = frame.pointerY - this.smoothPtrY;
        if (Math.abs(pdx) >= 0.005 || Math.abs(pdy) >= 0.005) {
          this.smoothPtrX += pdx * this.pointerAlpha;
          this.smoothPtrY += pdy * this.pointerAlpha;
        }
      }
    } else {
      this.ptrInitialized = false;
    }

    if (frame.gesture !== this.candidateGesture) {
      this.candidateGesture = frame.gesture;
      this.candidateSinceMs = nowMs;
    }

    const prevStable = this.stableGesture;
    if (
      frame.gesture !== this.stableGesture &&
      nowMs - this.candidateSinceMs >= this.debounceMs
    ) {
      this.stableGesture = frame.gesture;
    }

    let peaceTriggered = false;
    if (
      this.stableGesture === 'PEACE' &&
      prevStable !== 'PEACE' &&
      nowMs - this.lastPeaceTriggerMs >= this.peaceCooldownMs
    ) {
      peaceTriggered = true;
      this.lastPeaceTriggerMs = nowMs;
    }

    let binocularsTriggered = false;
    if (
      this.stableGesture === 'BINOCULARS' &&
      prevStable !== 'BINOCULARS' &&
      nowMs - this.lastBinocularsTriggerMs >= this.binocularsCooldownMs
    ) {
      binocularsTriggered = true;
      this.lastBinocularsTriggerMs = nowMs;
    }

    // Independent crisp debouncer for PINCH selection (never fires during BINOCULARS)
    let selectTriggered = false;
    if (frame.gesture === 'BINOCULARS') {
      this.selectCandidateSinceMs = -1;
      this.selectStable = false;
    } else if (frame.selectRaw) {
      if (this.selectCandidateSinceMs < 0) {
        this.selectCandidateSinceMs = nowMs;
      }
      if (!this.selectStable && nowMs - this.selectCandidateSinceMs >= this.selectDebounceMs) {
        this.selectStable = true;
        if (nowMs - this.lastSelectTriggerMs >= this.selectCooldownMs) {
          selectTriggered = true;
          this.lastSelectTriggerMs = nowMs;
        }
      }
    } else {
      this.selectCandidateSinceMs = -1;
      this.selectStable = false;
    }

    return {
      rawGesture: frame.gesture,
      gesture: this.stableGesture,
      handDetected: frame.handDetected,
      handCount: frame.handCount,
      smoothX: this.smoothX,
      smoothY: this.smoothY,
      orbitActive: frame.orbitActive,
      pointerActive: frame.pointerActive,
      dualPointActive: frame.dualPointActive,
      pointerX: this.smoothPtrX,
      pointerY: this.smoothPtrY,
      peaceTriggered,
      binocularsTriggered,
      selectTriggered,
    };
  }

  public update(
    rawGesture: HandGesture,
    rawX: number,
    rawY: number,
    handDetected: boolean,
    nowMs: number,
  ): HandTrackingUpdate {
    return this.updateFrame(
      {
        gesture: rawGesture,
        handDetected,
        handCount: handDetected ? 1 : 0,
        orbitActive: rawGesture === 'OPEN_PALM',
        orbitX: rawX,
        orbitY: rawY,
        pointerActive: rawGesture === 'POINT' || rawGesture === 'PINCH',
        dualPointActive: false,
        pointerX: rawX,
        pointerY: rawY,
        selectRaw: rawGesture === 'PINCH',
      },
      nowMs,
    );
  }
}

interface LandmarkerLike {
  detectForVideo(
    video: HTMLVideoElement,
    timestampMs: number,
  ): { landmarks: NormalizedLandmark[][] };
  close(): void;
}

function describeCameraError(err: unknown): {
  reason: 'permission_denied' | 'no_camera' | 'camera_busy';
  detail: string;
} {
  const name = err instanceof Error ? err.name : 'CameraError';
  const message = err instanceof Error ? err.message : String(err);
  const detail = `${name}: ${message}`;
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return { reason: 'no_camera', detail };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return { reason: 'camera_busy', detail };
  }
  return { reason: 'permission_denied', detail };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function waitForVideoMetadata(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 1) return Promise.resolve();
  return new Promise((resolve) => {
    const done = (): void => {
      video.removeEventListener('loadedmetadata', done);
      video.removeEventListener('error', done);
      resolve();
    };
    video.addEventListener('loadedmetadata', done);
    video.addEventListener('error', done);
    window.setTimeout(done, 2500);
  });
}

async function createLandmarkerWithFallback(): Promise<{
  landmarker: LandmarkerLike;
  delegate: 'GPU' | 'CPU';
}> {
  const visionMod = await import('@mediapipe/tasks-vision');

  const wasmCandidates = [LOCAL_MEDIAPIPE_WASM_URL, CDN_MEDIAPIPE_WASM_URL];
  const modelCandidates = [LOCAL_HAND_MODEL_URL, CDN_HAND_MODEL_URL];
  const delegates: Array<'GPU' | 'CPU'> = ['GPU', 'CPU'];

  let lastErr: unknown = null;
  for (const wasmUrl of wasmCandidates) {
    let vision: Awaited<ReturnType<typeof visionMod.FilesetResolver.forVisionTasks>>;
    try {
      vision = await visionMod.FilesetResolver.forVisionTasks(wasmUrl);
    } catch (err) {
      lastErr = err;
      console.warn('[HandTracker] Failed to load MediaPipe WASM from', wasmUrl, err);
      continue;
    }

    for (const modelUrl of modelCandidates) {
      for (const delegate of delegates) {
        try {
          const landmarker = await visionMod.HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: modelUrl, delegate },
            runningMode: 'VIDEO',
            numHands: 2,
          });
          return { landmarker, delegate };
        } catch (err) {
          lastErr = err;
          console.warn(
            `[HandTracker] HandLandmarker init failed (${modelUrl}, ${delegate}):`,
            err,
          );
        }
      }
    }
  }

  throw lastErr ?? new Error('Failed to initialize HandLandmarker');
}

export class HandTracker {
  private readonly previewCanvas: HTMLCanvasElement | null;
  private readonly previewCtx: CanvasRenderingContext2D | null;
  private readonly onUpdate: (update: HandTrackingUpdate) => void;
  private readonly debouncer = new GestureDebouncer(0.16, 340, 1200, 1400);
  private readonly detectIntervalMs: number;

  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private landmarker: LandmarkerLike | null = null;
  private rafId = 0;
  private lastVideoTime = -1;
  private lastTimestampMs = 0;
  private lastDetectMs = 0;
  private paused = false;
  private starting = false;
  private active = false;
  private disposed = false;

  constructor(
    previewCanvas: HTMLCanvasElement | null,
    onUpdate: (update: HandTrackingUpdate) => void,
  ) {
    this.previewCanvas = previewCanvas;
    this.previewCtx = previewCanvas ? previewCanvas.getContext('2d') : null;
    this.onUpdate = onUpdate;
    const isCoarseOrSmall =
      typeof window !== 'undefined' &&
      (Boolean(window.matchMedia?.('(pointer: coarse)').matches) || window.innerWidth < 768);
    this.detectIntervalMs = isCoarseOrSmall ? 220 : 110;
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.debouncer.reset();
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public async start(): Promise<HandStartResult> {
    if (this.disposed) return { ok: false, reason: 'load_error', detail: 'Disposed' };
    if (this.active) return { ok: true, delegate: 'GPU' };
    if (this.starting) {
      return { ok: false, reason: 'camera_busy', detail: 'Camera startup already in progress' };
    }

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      return {
        ok: false,
        reason: 'insecure_context',
        detail: `${window.location.protocol}//${window.location.host}`,
      };
    }

    this.starting = true;
    try {
      // 1. Acquire webcam with Windows FrameServer-friendly sequence & deviceId fallback
      const streamResult = await this.acquireCameraStream();
      if (!streamResult.ok) {
        return streamResult;
      }
      const stream = streamResult.stream;
      const cameraLabel = stream.getVideoTracks()[0]?.label || undefined;

      if (this.disposed) {
        stream.getTracks().forEach((t) => t.stop());
        return { ok: false, reason: 'load_error', detail: 'Disposed' };
      }

      // 2. Mount hidden <video> into DOM and play IMMEDIATELY so live preview starts before MediaPipe loads
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('muted', '');
      video.style.position = 'fixed';
      video.style.width = '1px';
      video.style.height = '1px';
      video.style.opacity = '0.001';
      video.style.pointerEvents = 'none';
      video.style.left = '-9999px';
      video.style.top = '-9999px';
      document.body.appendChild(video);

      await waitForVideoMetadata(video);
      try {
        await video.play();
      } catch (playErr) {
        const classified = describeCameraError(playErr);
        console.warn('[HandTracker] video.play() failed:', classified.detail);
        video.remove();
        stream.getTracks().forEach((t) => t.stop());
        return { ok: false, reason: classified.reason, detail: classified.detail };
      }

      this.stream = stream;
      this.video = video;
      this.lastVideoTime = -1;
      this.lastTimestampMs = 0;
      this.lastDetectMs = 0;
      this.debouncer.reset();
      this.active = true;
      this.loop();

      // 3. Load MediaPipe locally (/mediapipe/wasm + /mediapipe/hand_landmarker.task) with CDN fallback
      try {
        const { landmarker, delegate } = await createLandmarkerWithFallback();
        if (this.disposed || !this.active) {
          landmarker.close();
          return { ok: false, reason: 'load_error', detail: 'Stopped during init' };
        }
        this.landmarker = landmarker;
        return { ok: true, delegate, cameraLabel };
      } catch (err) {
        const detail = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
        console.warn('[HandTracker] MediaPipe load failed:', detail);
        this.stop();
        return { ok: false, reason: 'load_error', detail };
      }
    } finally {
      this.starting = false;
    }
  }

  private async openDeviceById(deviceId: string): Promise<MediaStream> {
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: { exact: deviceId },
          width: { ideal: 240 },
          height: { ideal: 180 },
          frameRate: { ideal: 15, max: 15 },
        },
        audio: false,
      });
    } catch {
      return navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: deviceId } },
        audio: false,
      });
    }
  }

  private async listSortedVideoInputs(): Promise<MediaDeviceInfo[]> {
    if (typeof navigator.mediaDevices.enumerateDevices !== 'function') {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return sortVideoInputsPhysicalFirst(devices.filter((d) => d.kind === 'videoinput'));
    } catch (enumErr) {
      console.warn('[HandTracker] enumerateDevices failed:', enumErr);
      return [];
    }
  }

  private async acquireCameraStream(): Promise<
    | { ok: true; stream: MediaStream }
    | {
        ok: false;
        reason: 'permission_denied' | 'no_camera' | 'camera_busy';
        detail: string;
      }
  > {
    let lastErr: unknown = null;
    const initialInputs = await this.listSortedVideoInputs();
    const knownLabels = new Set<string>();
    for (const d of initialInputs) {
      if (d.label) knownLabels.add(d.label);
    }

    // Step 1: If a physical (non-virtual) webcam is already visible with permission, open it FIRST
    for (const dev of initialInputs) {
      if (!dev.deviceId || !dev.label || VIRTUAL_CAMERA_RE.test(dev.label)) continue;
      try {
        const stream = await this.openDeviceById(dev.deviceId);
        return { ok: true, stream };
      } catch (err) {
        lastErr = err;
        console.warn(`[HandTracker] Physical device ${dev.label} failed:`, err);
      }
    }

    // Step 2: Acquire lightweight 240x180@15fps webcam stream for low-CPU MediaPipe inference
    let acquired: MediaStream | null = null;
    try {
      acquired = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 240 },
          height: { ideal: 180 },
          frameRate: { ideal: 15, max: 15 },
        },
        audio: false,
      });
    } catch (err) {
      lastErr = err;
      console.warn('[HandTracker] 240x180 constraint failed, waiting 350ms for FrameServer:', err);
      await delay(350);
      if (this.disposed) {
        return { ok: false, reason: 'camera_busy', detail: 'Disposed' };
      }
      try {
        acquired = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } catch (err2) {
        lastErr = err2;
        console.warn('[HandTracker] Plain { video: true } failed, trying enumerated devices:', err2);
      }
    }

    // Step 3: If Edge handed us a virtual camera (e.g. OBS Virtual Camera), swap to a real physical webcam!
    if (acquired) {
      const trackLabel = acquired.getVideoTracks()[0]?.label ?? '';
      if (VIRTUAL_CAMERA_RE.test(trackLabel)) {
        const refreshed = await this.listSortedVideoInputs();
        for (const d of refreshed) {
          if (d.label) knownLabels.add(d.label);
        }
        const physicalCam = refreshed.find(
          (d) => d.deviceId && !VIRTUAL_CAMERA_RE.test(d.label),
        );
        if (physicalCam) {
          console.warn(
            `[HandTracker] Skipping virtual camera "${trackLabel}", switching to "${physicalCam.label}".`,
          );
          acquired.getTracks().forEach((t) => t.stop());
          await delay(200);
          if (this.disposed) {
            return { ok: false, reason: 'camera_busy', detail: 'Disposed' };
          }
          try {
            const realStream = await this.openDeviceById(physicalCam.deviceId);
            return { ok: true, stream: realStream };
          } catch (swapErr) {
            console.warn(
              `[HandTracker] Failed to open physical camera "${physicalCam.label}", falling back to default:`,
              swapErr,
            );
            try {
              const fallbackStream = await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: false,
              });
              return { ok: true, stream: fallbackStream };
            } catch (fbErr) {
              lastErr = fbErr;
              acquired = null;
            }
          }
        }
      }
      if (acquired) {
        return { ok: true, stream: acquired };
      }
    }

    // Step 4: Default failed (e.g. OBS Virtual Camera threw NotReadableError) -> try each device physical-first
    const refreshedInputs = await this.listSortedVideoInputs();
    for (const d of refreshedInputs) {
      if (d.label) knownLabels.add(d.label);
    }
    for (const dev of refreshedInputs) {
      if (!dev.deviceId) continue;
      await delay(250);
      if (this.disposed) {
        return { ok: false, reason: 'camera_busy', detail: 'Disposed' };
      }
      try {
        const stream = await this.openDeviceById(dev.deviceId);
        return { ok: true, stream };
      } catch (err) {
        lastErr = err;
        console.warn(`[HandTracker] Device ${dev.label || dev.deviceId} failed:`, err);
      }
    }

    const classified = describeCameraError(lastErr);
    const labelList = Array.from(knownLabels);
    const labelSuffix = labelList.length > 0 ? ` | Cams: ${labelList.join(', ')}` : '';
    const detail = `${classified.detail}${labelSuffix}`;
    console.warn('[HandTracker] All camera attempts failed:', detail);
    return { ok: false, reason: classified.reason, detail };
  }

  private loop = (): void => {
    if (!this.active || this.disposed || !this.video) return;
    this.rafId = requestAnimationFrame(this.loop);

    const video = this.video;
    if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
      return;
    }

    let handLandmarks: NormalizedLandmark[] | null = null;
    if (!this.paused && this.landmarker && video.currentTime !== this.lastVideoTime) {
      const nowMs = Math.max(this.lastTimestampMs + 1, Math.round(performance.now()));
      if (nowMs - this.lastDetectMs >= this.detectIntervalMs) {
        this.lastDetectMs = nowMs;
        this.lastVideoTime = video.currentTime;
        this.lastTimestampMs = nowMs;
        let validHands: NormalizedLandmark[][] = [];
        try {
          const result = this.landmarker.detectForVideo(video, nowMs);
          validHands = result.landmarks.filter((h) => h.length >= 21);
          if (validHands.length > 0) {
            handLandmarks = validHands[0];
          }
        } catch (err) {
          console.warn('[HandTracker] detectForVideo error:', err);
        }

        const frame = analyzeMultiHandLandmarks(validHands);
        this.onUpdate(this.debouncer.updateFrame(frame, nowMs));
      }
    }

    if (this.previewCtx && this.previewCanvas) {
      this.drawPreview(video, handLandmarks);
    }
  };

  private drawPreview(video: HTMLVideoElement, landmarks: NormalizedLandmark[] | null): void {
    const ctx = this.previewCtx;
    if (!ctx || !this.previewCanvas) return;
    const w = this.previewCanvas.width;
    const h = this.previewCanvas.height;

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);

    if (landmarks) {
      ctx.strokeStyle = 'rgba(255, 182, 214, 0.92)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = landmarks[a];
        const pb = landmarks[b];
        ctx.moveTo(pa.x * w, pa.y * h);
        ctx.lineTo(pb.x * w, pb.y * h);
      }
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      for (const pt of landmarks) {
        ctx.beginPath();
        ctx.arc(pt.x * w, pt.y * h, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  public stop(): void {
    this.active = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video.remove();
      this.video = null;
    }
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    this.lastVideoTime = -1;
    this.lastTimestampMs = 0;
    this.lastDetectMs = 0;
    this.debouncer.reset();
    if (this.previewCtx && this.previewCanvas) {
      this.previewCtx.clearRect(0, 0, this.previewCanvas.width, this.previewCanvas.height);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stop();
  }
}
