import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const SPARK_COUNT = 280;
const BOX_SCALE = 0.88;

const SHAFT_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SHAFT_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uVisibility;
  uniform float uFocusDim;
  uniform vec3 uColorCore;
  uniform vec3 uColorEdge;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    float alphaBase = uIntensity * uVisibility * mix(1.0, 0.25, uFocusDim);
    if (alphaBase <= 0.002) discard;

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(abs(dot(normalize(vWorldNormal), viewDir)), 1.65);

    float bottomFade = smoothstep(0.0, 0.14, vUv.y);
    float topFade = pow(max(0.0, 1.0 - vUv.y), 1.9);
    float vertical = bottomFade * topFade;

    float rayA = 0.5 + 0.5 * sin(vUv.x * 37.6991 + uTime * 0.65);
    float rayB = 0.5 + 0.5 * sin(vUv.x * 62.8318 - uTime * 0.42);
    float rays = 0.64 + 0.36 * (rayA * 0.62 + rayB * 0.38);

    float alpha = fresnel * vertical * rays * alphaBase * 0.30;
    vec3 col = mix(uColorEdge, uColorCore, pow(1.0 - vUv.y, 1.35) * 0.72 + fresnel * 0.28);
    gl_FragColor = vec4(col, alpha);
  }
`;

const SEAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uIntensity;
  uniform float uVisibility;
  uniform float uFocusDim;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    float alphaScale = uIntensity * uVisibility * mix(1.0, 0.25, uFocusDim);
    if (alphaScale <= 0.002) discard;

    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    float radial = exp(-d * d * 2.8);
    float core = exp(-d * d * 7.5) * 0.55;
    vec2 boxD = abs(p);
    float rimEdge = smoothstep(0.95, 0.76, max(boxD.x, boxD.y)) * smoothstep(0.54, 0.78, max(boxD.x, boxD.y));
    float shape = clamp(radial * 0.65 + core + rimEdge * 0.48, 0.0, 1.0);
    gl_FragColor = vec4(uColor * (0.95 + 0.35 * core), shape * alphaScale * 0.44);
  }
`;

const FLOOR_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLOOR_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAura;
  uniform float uRippleProgress;
  uniform float uVisibility;
  uniform float uFocusDim;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    float vis = uVisibility * mix(1.0, 0.25, uFocusDim);
    if (vis <= 0.002) discard;

    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float breathe = 0.86 + 0.14 * sin(uTime * 1.45);
    float pool = exp(-r * r * 6.4) * uAura * breathe * 0.32;

    float ripple = 0.0;
    if (uRippleProgress > 0.005 && uRippleProgress < 0.995) {
      float ringR = mix(0.18, 0.94, uRippleProgress);
      float ringBand = exp(-pow((r - ringR) * 18.0, 2.0));
      float fade = (1.0 - uRippleProgress) * smoothstep(0.0, 0.14, uRippleProgress);
      ripple = ringBand * fade * 0.46;
    }

    float alpha = clamp(pool + ripple, 0.0, 0.62) * vis;
    gl_FragColor = vec4(uColor * (1.0 + ripple * 0.65), alpha);
  }
`;

const SPARK_VERTEX_SHADER = /* glsl */ `
  attribute float aPhase;
  attribute float aRadius;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aAngle;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uIntensity;
  uniform float uVisibility;
  uniform float uFocusDim;

  varying float vAlpha;
  varying float vHeat;

  void main() {
    float cycle = fract(aPhase + uTime * aSpeed);
    float y = 0.38 + cycle * 3.15;
    float swirl = aAngle + uTime * (0.55 + aSpeed * 1.8) + cycle * 4.2;
    float rad = aRadius * (0.55 + cycle * 1.35);

    vec3 pos = vec3(
      cos(swirl) * rad,
      y,
      sin(swirl) * rad
    );

    float lifeFade = smoothstep(0.0, 0.14, cycle) * pow(1.0 - cycle, 1.35);
    float twinkle = 0.76 + 0.24 * sin(uTime * 1.85 + aPhase * 19.0);
    vAlpha = lifeFade * twinkle * uIntensity * uVisibility * mix(1.0, 0.28, uFocusDim);
    vHeat = 1.0 - cycle;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp(
      aSize * uPixelRatio * (46.0 / max(5.0, -mvPos.z)),
      1.65 * uPixelRatio,
      5.2 * uPixelRatio
    );
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SPARK_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorHot;
  uniform vec3 uColorGold;
  varying float vAlpha;
  varying float vHeat;

  void main() {
    if (vAlpha <= 0.005) discard;
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d) * 2.0;
    if (r > 1.0) discard;
    float glow = exp(-r * r * 4.0);
    vec3 col = mix(uColorGold, uColorHot, vHeat * 0.68);
    gl_FragColor = vec4(col, glow * vAlpha * 0.85);
  }
`;

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeInOutQuint(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2;
}

/**
 * Pure geometry builder sweeping a smooth 6-vertex rounded-ribbon profile along
 * a centripetal CatmullRomCurve3 using stable parallel-transport frames.
 */
export function createSweptRibbonGeometry(
  points: THREE.Vector3[],
  width: number,
  thickness: number,
  segments = 32,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const hw = Math.max(0.001, width * 0.5);
  const ht = Math.max(0.0005, thickness * 0.5);
  const profile: Array<[number, number]> = [
    [-hw, 0],
    [-hw * 0.68, ht],
    [hw * 0.68, ht],
    [hw, 0],
    [hw * 0.68, -ht],
    [-hw * 0.68, -ht],
  ];
  const profLen = profile.length;
  const ringCount = segments + 1;

  const positions = new Float32Array(ringCount * profLen * 3);
  const uvs = new Float32Array(ringCount * profLen * 2);
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const prevTangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const side = new THREE.Vector3();
  const refUp = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion();
  const pt = new THREE.Vector3();

  for (let i = 0; i < ringCount; i += 1) {
    const u = i / segments;
    curve.getPointAt(u, pt);
    curve.getTangentAt(u, tangent).normalize();

    if (i === 0) {
      const up = Math.abs(tangent.dot(refUp)) > 0.9 ? altUp : refUp;
      side.crossVectors(up, tangent).normalize();
      normal.crossVectors(tangent, side).normalize();
    } else {
      q.setFromUnitVectors(prevTangent, tangent);
      side.applyQuaternion(q).normalize();
      normal.crossVectors(tangent, side).normalize();
    }
    prevTangent.copy(tangent);

    for (let j = 0; j < profLen; j += 1) {
      const [px, py] = profile[j];
      const vIdx = i * profLen + j;
      positions[vIdx * 3] = pt.x + side.x * px + normal.x * py;
      positions[vIdx * 3 + 1] = pt.y + side.y * px + normal.y * py;
      positions[vIdx * 3 + 2] = pt.z + side.z * px + normal.z * py;
      uvs[vIdx * 2] = u;
      uvs[vIdx * 2 + 1] = j / profLen;
    }
  }

  for (let i = 0; i < segments; i += 1) {
    const rowA = i * profLen;
    const rowB = (i + 1) * profLen;
    for (let j = 0; j < profLen; j += 1) {
      const jNext = (j + 1) % profLen;
      const a = rowA + j;
      const b = rowA + jNext;
      const c = rowB + jNext;
      const d = rowB + j;
      indices.push(a, d, b, b, d, c);
    }
  }

  // Cap start and end cross-sections
  for (let j = 1; j < profLen - 1; j += 1) {
    indices.push(0, j, j + 1);
    const base = segments * profLen;
    indices.push(base, base + j + 1, base + j);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createVelvetBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const rand = seededRand(44991);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const weave = 0.5 + 0.5 * Math.sin((x + y) * 0.45) * Math.cos((x - y) * 0.45);
      const grain = rand();
      const lum = Math.round(112 + weave * 38 + (grain - 0.5) * 44);
      const idx = (y * size + x) * 4;
      img.data[idx] = lum;
      img.data[idx + 1] = lum;
      img.data[idx + 2] = lum;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

function createWarmStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Dark warm studio ambient base
  const bg = ctx.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#2a1d12');
  bg.addColorStop(0.55, '#120b08');
  bg.addColorStop(1, '#090606');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);

  // 5 warm studio softboxes for crisp brushed-gold reflections
  const softboxes: Array<[number, number, number, string, string]> = [
    [64, 34, 42, 'rgba(255, 240, 200, 0.92)', 'rgba(255, 198, 108, 0)'],
    [192, 30, 38, 'rgba(255, 224, 152, 0.85)', 'rgba(235, 165, 72, 0)'],
    [128, 14, 32, 'rgba(255, 248, 226, 0.8)', 'rgba(255, 222, 160, 0)'],
    [32, 76, 30, 'rgba(240, 180, 92, 0.52)', 'rgba(180, 90, 42, 0)'],
    [224, 72, 30, 'rgba(220, 145, 95, 0.45)', 'rgba(120, 40, 45, 0)'],
  ];
  for (const [cx, cy, r, c0, c1] of softboxes) {
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const eqTex = new THREE.CanvasTexture(canvas);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const target = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();
  return target;
}

export class LuxuryGiftBox {
  public readonly group = new THREE.Group();

  private readonly baseY: number;
  private readonly lidPivot = new THREE.Group();
  private readonly lidInner = new THREE.Group();
  private readonly giftPointLight: THREE.PointLight;

  private readonly envTarget: THREE.WebGLRenderTarget | null;
  private readonly velvetBumpTex: THREE.CanvasTexture | null;

  private readonly velvetMat: THREE.MeshStandardMaterial;
  private readonly goldMat: THREE.MeshStandardMaterial;
  private readonly satinGoldMat: THREE.MeshStandardMaterial;
  private readonly liningMat: THREE.MeshStandardMaterial;
  private readonly cushionMat: THREE.MeshStandardMaterial;
  private readonly broochMat: THREE.MeshStandardMaterial;
  private readonly opaqueMats: THREE.MeshStandardMaterial[];

  private readonly shaftMat: THREE.ShaderMaterial;
  private readonly seamMat: THREE.ShaderMaterial;
  private readonly floorMat: THREE.ShaderMaterial;
  private readonly sparkMat: THREE.ShaderMaterial;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly shaftMesh: THREE.Mesh;
  private readonly seamMesh: THREE.Mesh;
  private readonly floorMesh: THREE.Mesh;
  private readonly sparkPoints: THREE.Points;

  private targetShaftIntensity = 0;
  private shaftIntensity = 0;
  private targetSeamIntensity = 0.08;
  private seamIntensity = 0.08;
  private targetSparkIntensity = 0.14;
  private sparkIntensity = 0.14;
  private targetAura = 0.65;
  private rippleProgress = 0;
  private targetPointIntensity = 1.35;

  constructor(
    renderer: THREE.WebGLRenderer,
    baseY: number,
    pixelRatio: number,
    isMobile = false,
  ) {
    this.baseY = baseY;
    this.group.position.set(0, baseY, 0);
    this.group.scale.setScalar(BOX_SCALE);

    this.envTarget = createWarmStudioEnvMap(renderer);
    this.velvetBumpTex = createVelvetBumpTexture();
    const envMap = this.envTarget ? this.envTarget.texture : null;

    // Mobile uses single-BRDF MeshStandardMaterial (keeping PMREM gold & velvet bumpMap) for locked 60 FPS
    this.velvetMat = isMobile
      ? new THREE.MeshStandardMaterial({
          color: 0x5c0e1b,
          emissive: new THREE.Color(0x26060b),
          emissiveIntensity: 0.28,
          roughness: 0.7,
          metalness: 0.05,
          bumpMap: this.velvetBumpTex,
          bumpScale: 0.012,
          envMap,
          envMapIntensity: 0.9,
          transparent: false,
          depthWrite: true,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x5c0e1b,
          emissive: new THREE.Color(0x26060b),
          emissiveIntensity: 0.25,
          roughness: 0.72,
          metalness: 0.04,
          sheen: 1.0,
          sheenRoughness: 0.42,
          sheenColor: new THREE.Color(0xc84b62),
          bumpMap: this.velvetBumpTex,
          bumpScale: 0.012,
          envMap,
          envMapIntensity: 0.9,
          transparent: false,
          depthWrite: true,
        });

    this.goldMat = isMobile
      ? new THREE.MeshStandardMaterial({
          color: 0xf1cd78,
          emissive: new THREE.Color(0x8f5b12),
          emissiveIntensity: 0.26,
          metalness: 0.92,
          roughness: 0.2,
          envMap,
          envMapIntensity: 1.35,
          transparent: false,
          depthWrite: true,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xf1cd78,
          emissive: new THREE.Color(0x8f5b12),
          emissiveIntensity: 0.26,
          metalness: 0.92,
          roughness: 0.18,
          clearcoat: 0.45,
          clearcoatRoughness: 0.15,
          envMap,
          envMapIntensity: 1.35,
          transparent: false,
          depthWrite: true,
        });

    this.satinGoldMat = isMobile
      ? new THREE.MeshStandardMaterial({
          color: 0xf4d68c,
          emissive: new THREE.Color(0x996416),
          emissiveIntensity: 0.22,
          metalness: 0.74,
          roughness: 0.25,
          envMap,
          envMapIntensity: 1.3,
          side: THREE.DoubleSide,
          transparent: false,
          depthWrite: true,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xf4d68c,
          emissive: new THREE.Color(0x996416),
          emissiveIntensity: 0.22,
          metalness: 0.72,
          roughness: 0.24,
          sheen: 0.85,
          sheenRoughness: 0.28,
          sheenColor: new THREE.Color(0xfff0c8),
          envMap,
          envMapIntensity: 1.3,
          side: THREE.DoubleSide,
          transparent: false,
          depthWrite: true,
        });

    this.liningMat = new THREE.MeshStandardMaterial({
      color: 0xf7e1a8,
      emissive: new THREE.Color(0xd99b38),
      emissiveIntensity: 0.48,
      metalness: 0.6,
      roughness: 0.3,
      envMap,
      envMapIntensity: 1.15,
      transparent: false,
      depthWrite: true,
    });

    this.cushionMat = new THREE.MeshStandardMaterial({
      color: 0xffe9b5,
      emissive: new THREE.Color(0xf5b94c),
      emissiveIntensity: 0.85,
      metalness: 0.3,
      roughness: 0.32,
      envMap,
      envMapIntensity: 0.9,
      transparent: false,
      depthWrite: true,
    });

    this.broochMat = isMobile
      ? new THREE.MeshStandardMaterial({
          color: 0xfff5db,
          emissive: new THREE.Color(0xe6b85c),
          emissiveIntensity: 0.45,
          metalness: 0.95,
          roughness: 0.06,
          envMap,
          envMapIntensity: 1.7,
          transparent: false,
          depthWrite: true,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xfff5db,
          emissive: new THREE.Color(0xe6b85c),
          emissiveIntensity: 0.45,
          metalness: 0.95,
          roughness: 0.05,
          clearcoat: 1.0,
          clearcoatRoughness: 0.02,
          envMap,
          envMapIntensity: 1.8,
          transparent: false,
          depthWrite: true,
        });

    this.opaqueMats = [
      this.velvetMat,
      this.goldMat,
      this.satinGoldMat,
      this.liningMat,
      this.cushionMat,
      this.broochMat,
    ];

    this.buildHollowBody();
    this.buildBeveledLidAndBow();

    this.giftPointLight = new THREE.PointLight(0xffd066, 1.35, 11, 1.7);
    this.giftPointLight.position.set(0, 0.96, 0);
    this.group.add(this.giftPointLight);

    // Volumetric golden light shaft emerging cleanly from the hollow opening
    const shaftGeom = this.trackGeom(new THREE.CylinderGeometry(0.92, 0.40, 3.05, 36, 1, true));
    this.shaftMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uVisibility: { value: 1 },
        uFocusDim: { value: 0 },
        uColorCore: { value: new THREE.Color('#fff2cc') },
        uColorEdge: { value: new THREE.Color('#f0b650') },
      },
      vertexShader: SHAFT_VERTEX_SHADER,
      fragmentShader: SHAFT_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.shaftMesh = new THREE.Mesh(shaftGeom, this.shaftMat);
    this.shaftMesh.position.set(0, 2.345, 0);
    this.shaftMesh.renderOrder = 3;
    this.group.add(this.shaftMesh);

    // Inner radiance & lid-rim seam glow plane
    const seamGeom = this.trackGeom(new THREE.PlaneGeometry(1.36, 1.36));
    this.seamMat = new THREE.ShaderMaterial({
      uniforms: {
        uIntensity: { value: 0.08 },
        uVisibility: { value: 1 },
        uFocusDim: { value: 0 },
        uColor: { value: new THREE.Color('#ffd880') },
      },
      vertexShader: SEAM_VERTEX_SHADER,
      fragmentShader: SEAM_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.seamMesh = new THREE.Mesh(seamGeom, this.seamMat);
    this.seamMesh.rotation.x = -Math.PI / 2;
    this.seamMesh.position.set(0, 0.84, 0);
    this.seamMesh.renderOrder = 2;
    this.group.add(this.seamMesh);

    // Breathing golden floor aura & expanding magic ring ripple
    const floorGeom = this.trackGeom(new THREE.PlaneGeometry(5.6, 5.6));
    this.floorMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAura: { value: 0.65 },
        uRippleProgress: { value: 0 },
        uVisibility: { value: 1 },
        uFocusDim: { value: 0 },
        uColor: { value: new THREE.Color('#f7c768') },
      },
      vertexShader: FLOOR_VERTEX_SHADER,
      fragmentShader: FLOOR_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.floorMesh = new THREE.Mesh(floorGeom, this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.set(0, 0.015, 0);
    this.floorMesh.renderOrder = 1;
    this.group.add(this.floorMesh);

    // Rising 24k gold micro-sparks spiraling out of the hollow chamber (140 mobile / 280 desktop)
    const sparkBundle = this.buildRisingSparks(pixelRatio, isMobile ? 140 : SPARK_COUNT);
    this.sparkPoints = sparkBundle.points;
    this.sparkMat = sparkBundle.material;
    this.group.add(this.sparkPoints);
  }

  private trackGeom<T extends THREE.BufferGeometry>(geom: T): T {
    this.geometries.push(geom);
    return geom;
  }

  private addMesh(
    parent: THREE.Object3D,
    geom: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
  ): THREE.Mesh {
    this.trackGeom(geom);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  private buildHollowBody(): void {
    // Stepped 18k gold base plinth
    this.addMesh(
      this.group,
      new RoundedBoxGeometry(1.24, 0.075, 1.24, 3, 0.022),
      this.goldMat,
      0,
      0.0375,
      0,
    );

    // Inner dark velvet floor & glowing satin-gold cushion core
    this.addMesh(this.group, new THREE.BoxGeometry(1.02, 0.06, 1.02), this.velvetMat, 0, 0.14, 0);
    this.addMesh(
      this.group,
      new RoundedBoxGeometry(0.94, 0.055, 0.94, 2, 0.02),
      this.cushionMat,
      0,
      0.22,
      0,
    );

    // 4 beveled velvet walls forming a true hollow chamber
    const fbWallGeom = new RoundedBoxGeometry(1.16, 0.78, 0.085, 3, 0.018);
    const lrWallGeom = new RoundedBoxGeometry(0.085, 0.78, 1.0, 3, 0.018);
    this.addMesh(this.group, fbWallGeom, this.velvetMat, 0, 0.465, 0.5375);
    const backWall = new THREE.Mesh(fbWallGeom, this.velvetMat);
    backWall.position.set(0, 0.465, -0.5375);
    this.group.add(backWall);

    this.addMesh(this.group, lrWallGeom, this.velvetMat, 0.5375, 0.465, 0);
    const leftWall = new THREE.Mesh(lrWallGeom, this.velvetMat);
    leftWall.position.set(-0.5375, 0.465, 0);
    this.group.add(leftWall);

    // 4 brushed-gold corner columns
    const cornerGeom = this.trackGeom(new RoundedBoxGeometry(0.052, 0.79, 0.052, 2, 0.014));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const col = new THREE.Mesh(cornerGeom, this.goldMat);
        col.position.set(sx * 0.568, 0.465, sz * 0.568);
        this.group.add(col);
      }
    }

    // 4 brushed-gold top opening bezel rails
    const fbRailGeom = this.trackGeom(new RoundedBoxGeometry(1.18, 0.034, 0.095, 2, 0.01));
    const lrRailGeom = this.trackGeom(new RoundedBoxGeometry(0.095, 0.034, 1.0, 2, 0.01));
    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(fbRailGeom, this.goldMat);
      rail.position.set(0, 0.858, sz * 0.5375);
      this.group.add(rail);
    }
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(lrRailGeom, this.goldMat);
      rail.position.set(sx * 0.5375, 0.858, 0);
      this.group.add(rail);
    }

    // Outer-wall-only satin ribbons with thin gold piping (never clipping the glowing top opening!)
    const fbRibGeom = this.trackGeom(new RoundedBoxGeometry(0.18, 0.765, 0.024, 2, 0.008));
    const fbPipeGeom = this.trackGeom(new THREE.BoxGeometry(0.018, 0.765, 0.028));
    for (const sz of [-1, 1]) {
      const rib = new THREE.Mesh(fbRibGeom, this.satinGoldMat);
      rib.position.set(0, 0.4575, sz * 0.586);
      this.group.add(rib);
      for (const px of [-0.098, 0.098]) {
        const pipe = new THREE.Mesh(fbPipeGeom, this.goldMat);
        pipe.position.set(px, 0.4575, sz * 0.586);
        this.group.add(pipe);
      }
    }

    const lrRibGeom = this.trackGeom(new RoundedBoxGeometry(0.024, 0.765, 0.18, 2, 0.008));
    const lrPipeGeom = this.trackGeom(new THREE.BoxGeometry(0.028, 0.765, 0.018));
    for (const sx of [-1, 1]) {
      const rib = new THREE.Mesh(lrRibGeom, this.satinGoldMat);
      rib.position.set(sx * 0.586, 0.4575, 0);
      this.group.add(rib);
      for (const pz of [-0.098, 0.098]) {
        const pipe = new THREE.Mesh(lrPipeGeom, this.goldMat);
        pipe.position.set(sx * 0.586, 0.4575, pz);
        this.group.add(pipe);
      }
    }
  }

  private buildBeveledLidAndBow(): void {
    this.lidPivot.position.set(0, 0.86, -0.61);
    this.lidPivot.add(this.lidInner);
    this.group.add(this.lidPivot);

    // Overhanging beveled velvet lid
    this.addMesh(
      this.lidInner,
      new RoundedBoxGeometry(1.26, 0.21, 1.26, 4, 0.035),
      this.velvetMat,
      0,
      0.105,
      0.61,
    );

    // Gold collar trim rails around lower rim of the lid
    const fbCollarGeom = this.trackGeom(new RoundedBoxGeometry(1.28, 0.035, 0.04, 2, 0.01));
    const lrCollarGeom = this.trackGeom(new RoundedBoxGeometry(0.04, 0.035, 1.22, 2, 0.01));
    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(fbCollarGeom, this.goldMat);
      rail.position.set(0, 0.018, 0.61 + sz * 0.62);
      this.lidInner.add(rail);
    }
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(lrCollarGeom, this.goldMat);
      rail.position.set(sx * 0.62, 0.018, 0.61);
      this.lidInner.add(rail);
    }

    // Luminous champagne-gold silk lining on the underside of the lid
    const lining = this.addMesh(
      this.lidInner,
      new THREE.PlaneGeometry(1.12, 1.12),
      this.liningMat,
      0,
      -0.002,
      0.61,
    );
    lining.rotation.x = Math.PI / 2;

    // Crossed beveled 18k gold ribbons across the lid
    this.addMesh(
      this.lidInner,
      new RoundedBoxGeometry(1.285, 0.226, 0.185, 3, 0.014),
      this.satinGoldMat,
      0,
      0.105,
      0.61,
    );
    this.addMesh(
      this.lidInner,
      new RoundedBoxGeometry(0.185, 0.226, 1.285, 3, 0.014),
      this.satinGoldMat,
      0,
      0.105,
      0.61,
    );

    // Sculpted couture satin bow
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 0.222, 0.61);
    this.lidInner.add(bowGroup);

    // 2 wide outer billowing butterfly loops
    const outerLoopPoints = [
      new THREE.Vector3(0.02, 0.02, 0.0),
      new THREE.Vector3(0.19, 0.21, 0.07),
      new THREE.Vector3(0.41, 0.23, 0.02),
      new THREE.Vector3(0.43, 0.08, -0.05),
      new THREE.Vector3(0.22, 0.02, -0.04),
      new THREE.Vector3(0.02, 0.02, 0.0),
    ];
    const outerLoopGeom = this.trackGeom(createSweptRibbonGeometry(outerLoopPoints, 0.14, 0.014, 34));
    const outerRight = new THREE.Mesh(outerLoopGeom, this.satinGoldMat);
    const outerLeft = new THREE.Mesh(outerLoopGeom, this.satinGoldMat);
    outerLeft.scale.x = -1;
    bowGroup.add(outerRight, outerLeft);

    // 2 taller inner sculpted petal loops rotated diagonally
    const innerLoopPoints = [
      new THREE.Vector3(0.01, 0.03, 0.0),
      new THREE.Vector3(0.12, 0.25, -0.06),
      new THREE.Vector3(0.26, 0.27, -0.01),
      new THREE.Vector3(0.27, 0.13, 0.05),
      new THREE.Vector3(0.11, 0.04, 0.03),
      new THREE.Vector3(0.01, 0.03, 0.0),
    ];
    const innerLoopGeom = this.trackGeom(createSweptRibbonGeometry(innerLoopPoints, 0.105, 0.012, 28));
    const innerA = new THREE.Mesh(innerLoopGeom, this.satinGoldMat);
    innerA.rotation.y = 0.56;
    const innerB = new THREE.Mesh(innerLoopGeom, this.satinGoldMat);
    innerB.scale.x = -1;
    innerB.rotation.y = 0.56;
    bowGroup.add(innerA, innerB);

    // 2 gracefully draped silk tails curving over the front edge of the lid
    const tailPoints = [
      new THREE.Vector3(0.03, 0.02, 0.04),
      new THREE.Vector3(0.13, 0.03, 0.24),
      new THREE.Vector3(0.20, 0.01, 0.44),
      new THREE.Vector3(0.23, -0.01, 0.58),
      new THREE.Vector3(0.24, -0.075, 0.67),
    ];
    const tailGeom = this.trackGeom(createSweptRibbonGeometry(tailPoints, 0.095, 0.01, 24));
    const tailR = new THREE.Mesh(tailGeom, this.satinGoldMat);
    const tailL = new THREE.Mesh(tailGeom, this.satinGoldMat);
    tailL.scale.x = -1;
    bowGroup.add(tailR, tailL);

    // Center satin knot pillow
    this.addMesh(
      bowGroup,
      new RoundedBoxGeometry(0.145, 0.105, 0.145, 3, 0.045),
      this.satinGoldMat,
      0,
      0.052,
      0,
    );

    // Faceted champagne-diamond jewel brooch
    const brooch = this.addMesh(
      bowGroup,
      new THREE.OctahedronGeometry(0.068, 0),
      this.broochMat,
      0,
      0.105,
      0.035,
    );
    brooch.scale.set(1, 0.85, 0.68);
    brooch.rotation.set(0.28, Math.PI * 0.25, 0);
  }

  private buildRisingSparks(
    pixelRatio: number,
    sparkCount = SPARK_COUNT,
  ): {
    points: THREE.Points;
    material: THREE.ShaderMaterial;
  } {
    const rand = seededRand(20261225);
    const positions = new Float32Array(sparkCount * 3);
    const phases = new Float32Array(sparkCount);
    const radii = new Float32Array(sparkCount);
    const speeds = new Float32Array(sparkCount);
    const sizes = new Float32Array(sparkCount);
    const angles = new Float32Array(sparkCount);

    for (let i = 0; i < sparkCount; i += 1) {
      positions[i * 3] = 0;
      positions[i * 3 + 1] = 0.5;
      positions[i * 3 + 2] = 0;
      phases[i] = rand();
      radii[i] = 0.16 + Math.pow(rand(), 0.72) * 0.52;
      speeds[i] = 0.16 + rand() * 0.22;
      sizes[i] = 0.75 + rand() * 1.15;
      angles[i] = rand() * Math.PI * 2;
    }

    const geom = this.trackGeom(new THREE.BufferGeometry());
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geom.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uIntensity: { value: 0.14 },
        uVisibility: { value: 1 },
        uFocusDim: { value: 0 },
        uColorHot: { value: new THREE.Color('#fff5d6') },
        uColorGold: { value: new THREE.Color('#f0bc52') },
      },
      vertexShader: SPARK_VERTEX_SHADER,
      fragmentShader: SPARK_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geom, material);
    points.frustumCulled = false;
    points.renderOrder = 4;
    return { points, material };
  }

  public setAccentLightColor(rgb: [number, number, number]): void {
    this.giftPointLight.color.setRGB(rgb[0], rgb[1], rgb[2]);
    // Gently blend shaft warmth while staying anchored in luminous champagne gold
    const edge = this.shaftMat.uniforms.uColorEdge.value as THREE.Color;
    edge.setRGB(0.68 + rgb[0] * 0.32, 0.50 + rgb[1] * 0.28, 0.20 + rgb[2] * 0.24);
  }

  public setPixelRatio(pr: number): void {
    this.sparkMat.uniforms.uPixelRatio.value = pr;
  }

  public applyTimeline(giftOpen: number, treeForm: number): void {
    const g = clamp01(giftOpen);
    const tForm = clamp01(treeForm);

    if (g <= 0.001) {
      this.lidPivot.rotation.x = 0;
      this.lidInner.position.y = 0;
      this.targetSeamIntensity = 0.08;
      this.targetShaftIntensity = 0.0;
      this.targetSparkIntensity = 0.14;
      this.targetAura = 0.65;
      this.rippleProgress = 0;
      this.targetPointIntensity = 1.35;
      return;
    }

    // Poised anticipation lift (0..0.25), then silky quintic royal hinge open (0.22..1.0)
    const liftPhase = easeInOutCubic(g / 0.25);
    const openPhase = easeInOutQuint((g - 0.22) / 0.78);

    this.lidInner.position.y = liftPhase * 0.04;
    this.lidPivot.rotation.x = -openPhase * 1.82;

    this.rippleProgress = clamp01((g - 0.12) / 0.88);
    this.targetAura = 0.68 + openPhase * 0.35 - tForm * 0.18;

    const seamPeak = g < 0.45 ? THREE.MathUtils.lerp(0.08, 0.92, easeInOutCubic(g / 0.45)) : 0.78;
    this.targetSeamIntensity = Math.max(0.45, seamPeak * (1 - tForm * 0.35));

    const openGlow = THREE.MathUtils.lerp(openPhase * 1.0, 0.42, tForm);
    this.targetShaftIntensity = openGlow;
    this.targetSparkIntensity = Math.max(0.24, THREE.MathUtils.lerp(0.14 + openPhase * 0.86, 0.56, tForm));
    this.targetPointIntensity = THREE.MathUtils.lerp(1.35 + openPhase * 2.85, 2.0, tForm);
  }

  public update(dt: number, elapsedSec: number, visibilityMix: number, focusDim: number): void {
    const vis = clamp01(visibilityMix);
    this.group.visible = vis > 0.01;
    if (!this.group.visible) return;

    const k = 1 - Math.exp(-6.0 * Math.max(0, dt));
    this.shaftIntensity = THREE.MathUtils.lerp(this.shaftIntensity, this.targetShaftIntensity, k);
    this.seamIntensity = THREE.MathUtils.lerp(this.seamIntensity, this.targetSeamIntensity, k);
    this.sparkIntensity = THREE.MathUtils.lerp(this.sparkIntensity, this.targetSparkIntensity, k);
    this.giftPointLight.intensity = THREE.MathUtils.lerp(
      this.giftPointLight.intensity,
      this.targetPointIntensity * vis,
      k,
    );

    // Keep solid PBR materials permanently opaque (zero shader recompiles!) and tuck cleanly into floor
    const easedVis = easeInOutCubic(vis);
    this.group.scale.setScalar(Math.max(0.001, BOX_SCALE * easedVis));
    this.group.position.y = this.baseY - (1 - easedVis) * 0.48;

    this.shaftMat.uniforms.uTime.value = elapsedSec;
    this.shaftMat.uniforms.uIntensity.value = this.shaftIntensity;
    this.shaftMat.uniforms.uVisibility.value = vis;
    this.shaftMat.uniforms.uFocusDim.value = focusDim;
    this.shaftMesh.visible = this.shaftIntensity > 0.004;

    this.seamMat.uniforms.uIntensity.value = this.seamIntensity;
    this.seamMat.uniforms.uVisibility.value = vis;
    this.seamMat.uniforms.uFocusDim.value = focusDim;

    this.floorMat.uniforms.uTime.value = elapsedSec;
    this.floorMat.uniforms.uAura.value = this.targetAura;
    this.floorMat.uniforms.uRippleProgress.value = this.rippleProgress;
    this.floorMat.uniforms.uVisibility.value = vis;
    this.floorMat.uniforms.uFocusDim.value = focusDim;

    this.sparkMat.uniforms.uTime.value = elapsedSec;
    this.sparkMat.uniforms.uIntensity.value = this.sparkIntensity;
    this.sparkMat.uniforms.uVisibility.value = vis;
    this.sparkMat.uniforms.uFocusDim.value = focusDim;
  }

  public dispose(): void {
    for (const g of this.geometries) {
      g.dispose();
    }
    this.geometries.length = 0;

    for (const mat of this.opaqueMats) {
      mat.dispose();
    }
    this.shaftMat.dispose();
    this.seamMat.dispose();
    this.floorMat.dispose();
    this.sparkMat.dispose();

    if (this.velvetBumpTex) {
      this.velvetBumpTex.dispose();
    }
    if (this.envTarget) {
      this.envTarget.dispose();
    }
  }
}
