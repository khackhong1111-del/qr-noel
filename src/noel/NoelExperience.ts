import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { NoelTheme } from '../router.ts';
import type { TimelineSnapshot } from './CinematicTimeline.ts';
import {
  MOOD_DURATION_SEC,
  sampleChristmasPalette,
  type RgbTuple,
} from './christmasPalettes.ts';
import { LuxuryGiftBox } from './LuxuryGiftBox.ts';
import { PhotoGalaxy, type GalaxyMode, type PhotoItem } from './PhotoGalaxy.ts';

const DESKTOP_HERO_COUNT = 14000;
const MOBILE_HERO_COUNT = 5200;
const DESKTOP_STAR_COUNT = 1400;
const MOBILE_STAR_COUNT = 450;
const DESKTOP_SNOW_COUNT = 360;
const MOBILE_SNOW_COUNT = 120;
const DESKTOP_BOKEH_COUNT = 36;
const MOBILE_BOKEH_COUNT = 18;
const BLOOM_SCALE = 0.35;
const GIFT_BASE_Y = -3.85;
const TREE_BASE_Y = -3.2;
const TREE_HEIGHT = 7.85;
const HEART_CENTER_Y = 5.2;

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSkyHorizon;
  varying vec3 vWorldDir;

  void main() {
    float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
    float horizonBand = exp(-pow((h - 0.34) * 3.0, 2.0));
    float sideFade = pow(clamp(1.0 - abs(vWorldDir.x) * 0.56, 0.0, 1.0), 1.35);

    vec3 zenith = vec3(0.008, 0.012, 0.016);
    vec3 deepMid = vec3(0.016, 0.019, 0.024);
    vec3 base = mix(deepMid, zenith, smoothstep(0.28, 0.92, h));
    vec3 finalCol = mix(base, uSkyHorizon * 2.35, horizonBand * (0.48 + 0.52 * sideFade));
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aTint;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying vec3 vTint;

  void main() {
    float twinkle = 0.62 + 0.38 * (0.5 + 0.5 * sin(uTime * 0.95 + aPhase));
    vAlpha = twinkle;
    vTint = aTint;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(
      aSize * uPixelRatio * (68.0 / max(10.0, -mvPos.z)),
      1.6 * uPixelRatio,
      4.6 * uPixelRatio
    );
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAGMENT_SHADER = /* glsl */ `
  varying float vAlpha;
  varying vec3 vTint;

  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d) * 2.0;
    if (r > 1.0) discard;
    float glow = exp(-r * r * 4.2);
    vec3 col = mix(vTint, vec3(1.0, 0.98, 1.0), glow * 0.45);
    gl_FragColor = vec4(col * (0.52 + 0.48 * vAlpha), glow * vAlpha * 0.92);
  }
`;

const SNOW_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aDrift;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uFocusDim;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float rangeY = 19.0;
    float wrappedY = mod(pos.y - uTime * aSpeed + 8.5, rangeY) - 8.5;
    pos.y = wrappedY;
    pos.x += sin(uTime * 0.52 + aPhase) * aDrift;
    pos.z += cos(uTime * 0.41 + aPhase * 1.3) * (aDrift * 0.65);

    float edgeFade = smoothstep(-8.5, -6.2, pos.y) * smoothstep(10.5, 8.2, pos.y);
    float twinkle = 0.76 + 0.24 * sin(uTime * 1.05 + aPhase * 1.7);
    vAlpha = edgeFade * twinkle * mix(1.0, 0.3, uFocusDim);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp(
      aSize * uPixelRatio * (34.0 / max(6.0, -mvPos.z)),
      1.6 * uPixelRatio,
      5.4 * uPixelRatio
    );
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SNOW_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSnowTint;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.005) discard;
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d) * 2.0;
    if (r > 1.0) discard;
    float glow = exp(-r * r * 3.6);
    gl_FragColor = vec4(uSnowTint * 0.9, glow * vAlpha * 0.72);
  }
`;

const BOKEH_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uFocusDim;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    pos.y += sin(uTime * 0.28 + aPhase) * 0.42;
    pos.x += cos(uTime * 0.21 + aPhase * 1.3) * 0.28;
    float pulse = 0.78 + 0.22 * sin(uTime * 0.85 + aPhase * 2.1);
    vColor = aColor;
    vAlpha = aAlpha * pulse * mix(1.0, 0.28, uFocusDim);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp(
      aSize * uPixelRatio * (300.0 / max(10.0, -mvPos.z)),
      10.0 * uPixelRatio,
      54.0 * uPixelRatio
    );
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BOKEH_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d) * 2.0;
    if (r > 1.0) discard;
    float soft = exp(-r * r * 3.2);
    float core = exp(-r * r * 8.5) * 0.35;
    float shape = clamp(soft * 0.85 + core, 0.0, 1.0);
    gl_FragColor = vec4(vColor, shape * vAlpha);
  }
`;

const HERO_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aGiftPos;
  attribute vec3 aBurstPos;
  attribute vec3 aTreePos;
  attribute vec3 aGalaxyPos;
  attribute float aColorSlot; // 0..4 index into live seasonal warm Christmas uniforms
  attribute float aSize;
  attribute float aPhase;
  attribute float aOrder;
  attribute float aDim;
  attribute float aRole; // 0 = pine canopy, 1 = spiral ribbon, 2 = apex heart, 3 = ground stardust pool

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uGiftOpen;
  uniform float uSpiral;
  uniform float uScatter;
  uniform float uGather;
  uniform float uTreeForm;
  uniform float uRibbon;
  uniform float uHeartForm;
  uniform float uGalaxyMix;
  uniform float uFocusDim;

  uniform vec3 uCol0;
  uniform vec3 uCol1;
  uniform vec3 uCol2;
  uniform vec3 uCol3;
  uniform vec3 uCol4;
  uniform vec3 uRibbonCol0;
  uniform vec3 uRibbonCol1;
  uniform vec3 uHeartCol0;
  uniform vec3 uHeartCol1;

  varying vec3 vColor;
  varying float vAlpha;

  vec3 rotateY(vec3 p, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
  }

  vec3 pickSlotColor(float slot) {
    if (slot < 0.5) return uCol0;
    if (slot < 1.5) return uCol1;
    if (slot < 2.5) return uCol2;
    if (slot < 3.5) return uCol3;
    return uCol4;
  }

  void main() {
    vec3 pos = aGiftPos;
    float alpha = 0.0;
    float boost = 1.0;
    vec3 baseCol = uCol0;

    if (aRole < 0.5) {
      float spiralStart = aOrder * 0.42;
      float spiralLocal = clamp((uSpiral - spiralStart) / 0.58, 0.0, 1.0);
      float spiralAngle = spiralLocal * 13.5 + aPhase;
      float spiralRadius = mix(0.22, 2.35, spiralLocal) * (0.72 + 0.28 * sin(aPhase * 3.0));
      vec3 spiralPos = vec3(
        cos(spiralAngle) * spiralRadius,
        ${GIFT_BASE_Y.toFixed(2)} + 0.5 + spiralLocal * 7.85,
        sin(spiralAngle) * spiralRadius
      );

      vec3 p = mix(aGiftPos, spiralPos, spiralLocal);
      p = mix(p, aBurstPos, uScatter);

      float vortexAngle = (1.0 - uTreeForm) * uGather * 3.0 * (0.5 + 0.5 * sin(aPhase));
      vec3 gatherPos = rotateY(mix(aBurstPos, aTreePos, uGather * 0.72), vortexAngle);
      p = mix(p, gatherPos, uGather);

      vec3 treeAlive = aTreePos + vec3(
        sin(uTime * 0.9 + aPhase) * 0.022,
        cos(uTime * 0.72 + aPhase * 1.3) * 0.022,
        sin(uTime * 0.8 + aPhase * 1.7) * 0.022
      );
      p = mix(p, treeAlive, uTreeForm);

      vec3 galAlive = rotateY(aGalaxyPos, uTime * 0.14);
      galAlive.y += sin(uTime * 0.65 + aPhase) * 0.18;
      pos = mix(p, galAlive, uGalaxyMix);

      // Gentle vertical breathing candlelight shimmer wave across the pine
      float candleWave = 0.5 + 0.5 * sin(pos.y * 0.35 - uTime * 0.45 + aPhase * 0.2);
      baseCol = mix(pickSlotColor(aColorSlot), uCol2, candleWave * 0.22);

      float twinkle = 0.78 + 0.22 * sin(uTime * 1.15 + aPhase * 2.1);
      float emerge = clamp(max(uGiftOpen * 0.68, spiralLocal) + uTreeForm * 0.24, 0.0, 1.0);
      float baseAlpha = mix(0.34, 0.72, aDim);
      alpha = emerge * baseAlpha * twinkle;
      float tipBoost = smoothstep(0.9, 1.0, aDim) * 0.17;
      boost = mix(0.95 + tipBoost + candleWave * 0.08, 0.85, uGalaxyMix);
    } else if (aRole < 1.5) {
      float visible = smoothstep(aOrder - 0.03, aOrder + 0.012, uRibbon);
      float headDist = abs(aOrder - uRibbon);
      float isHead = smoothstep(0.07, 0.0, headDist) * step(0.01, uRibbon) * step(uRibbon, 0.995);

      vec3 ribbonAlive = rotateY(aTreePos, sin(uTime * 0.35) * 0.022);
      vec3 galStream = rotateY(aGalaxyPos, uTime * 0.2);
      pos = mix(ribbonAlive, galStream, uGalaxyMix);

      baseCol = mix(uRibbonCol0, uRibbonCol1, 0.5 + 0.5 * sin(aPhase + uTime * 0.9));
      float ribTwinkle = 0.85 + 0.15 * sin(uTime * 1.55 + aPhase);
      alpha = visible * mix(0.55, 0.78, ribTwinkle);
      alpha = max(alpha, uGalaxyMix * 0.55);
      boost = 1.18 + isHead * 0.65;
    } else if (aRole < 2.5) {
      vec3 p = mix(aBurstPos, aTreePos, uHeartForm);
      p.y += sin(uTime * 1.45) * 0.06 * uHeartForm;
      p = rotateY(p - vec3(0.0, ${HEART_CENTER_Y.toFixed(2)}, 0.0), sin(uTime * 0.52) * 0.22)
        + vec3(0.0, ${HEART_CENTER_Y.toFixed(2)}, 0.0);

      vec3 galHeart = rotateY(aGalaxyPos, -uTime * 0.16);
      pos = mix(p, galHeart, uGalaxyMix);

      baseCol = mix(uHeartCol0, uHeartCol1, 0.5 + 0.5 * sin(aOrder * 6.2831 + uTime * 1.1));
      float hTwinkle = 0.86 + 0.14 * sin(uTime * 1.35 + aPhase);
      alpha = uHeartForm * mix(0.60, 0.82, hTwinkle);
      alpha = max(alpha, uGalaxyMix * 0.48);
      boost = 1.25;
    } else {
      vec3 groundAlive = aTreePos + vec3(
        sin(uTime * 0.45 + aPhase) * 0.04,
        sin(uTime * 0.7 + aPhase * 1.4) * 0.025,
        cos(uTime * 0.42 + aPhase * 1.1) * 0.04
      );
      vec3 galPool = rotateY(aGalaxyPos, uTime * 0.12);
      pos = mix(groundAlive, galPool, uGalaxyMix);

      float candleWave = 0.5 + 0.5 * sin(length(aTreePos.xz) * 0.65 - uTime * 0.65 + aPhase * 0.25);
      baseCol = mix(pickSlotColor(aColorSlot), uCol2, candleWave * 0.26);

      float twinkle = 0.82 + 0.18 * sin(uTime * 1.1 + aPhase * 1.9);
      alpha = mix(0.32, 0.72, max(uTreeForm, uGalaxyMix)) * aDim * twinkle;
      boost = mix(0.95 + candleWave * 0.14, 0.85, uGalaxyMix);
    }

    vColor = baseCol * boost;
    vAlpha = alpha * mix(1.0, 0.26, uFocusDim);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float focusBokeh = mix(1.0, 1.32, uFocusDim);
    gl_PointSize = clamp(
      aSize * focusBokeh * uPixelRatio * (52.0 / max(6.0, -mvPos.z)),
      1.85 * uPixelRatio,
      6.2 * uPixelRatio
    );
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HERO_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d) * 2.0;
    if (r > 1.0) discard;
    float halo = exp(-r * r * 2.6);
    float core = exp(-r * r * 4.8);
    vec3 col = vColor * (0.62 + 0.58 * core);
    gl_FragColor = vec4(col, (halo * 0.52 + core * 0.58) * vAlpha);
  }
`;

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function setColorUniform(u: THREE.Color, rgb: RgbTuple): void {
  u.setRGB(rgb[0], rgb[1], rgb[2]);
}

export class NoelExperience {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer | null;
  private readonly bloomPass: UnrealBloomPass | null;

  // Sky dome, multi-layer stars, warm bokeh fairy lights & drifting snowfall
  private readonly skyDome: THREE.Mesh;
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly starPoints: THREE.Points;
  private readonly starMat: THREE.ShaderMaterial;
  private readonly bokehPoints: THREE.Points;
  private readonly bokehMat: THREE.ShaderMaterial;
  private readonly snowPoints: THREE.Points;
  private readonly snowMat: THREE.ShaderMaterial;

  // Single GPU-driven hero particle system
  private readonly heroPoints: THREE.Points;
  private readonly heroMat: THREE.ShaderMaterial;

  // Luxury velvet & 18k gold couture gift box + spiral orb light
  private readonly giftBox: LuxuryGiftBox;
  private readonly spiralOrb: THREE.Mesh;
  private readonly spiralOrbMat: THREE.MeshBasicMaterial;
  private readonly rimLight: THREE.DirectionalLight;

  // Golden-framed memory photo galaxy (up to 20 photos)
  private readonly photoGalaxy = new PhotoGalaxy();

  // Continuous warm Christmas color cycle
  private colorCyclePos = 0; // 0 = Warm Hearth Gold & Candlelight
  private targetBoostJump = 0;
  private autoColorCycle = true;
  private currentMoodLabel = 'Ấm Áp Ánh Nến';
  private paletteAccumSec = 0;
  private readonly isMobile: boolean;

  // Interaction state
  private interactiveMode: GalaxyMode = 'tree';
  private introCompleted = false;
  private galaxyMix = 0;
  private targetGalaxyMix = 0;
  private focusDim = 0;
  private targetFocusDim = 0;

  // Camera orbit control
  private orbitAzimuth = 0;
  private orbitPolar = 1.44;
  private orbitRadius = 15.2;
  private targetAzimuth = 0;
  private targetPolar = 1.44;
  private targetRadius = 15.2;
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };
  private handOrbitActive = false;
  private handTargetAzimuth = 0;
  private handTargetPolar = 1.44;
  private orbitSlowdown = false;
  private dualPointActive = false;
  private pointAimNdcX = 0;
  private pointAimNdcY = 0;
  private pointGraceSec = 0;
  private dwellCardIndex = -1;
  private dwellElapsedSec = 0;
  private readonly dwellSelectSec = 0.45;
  private onAutoFocusCb: (() => void) | null = null;
  private galaxyTime = 0;
  private elapsedSec = 0;

  // Event bindings
  private readonly boundResize: () => void;
  private readonly boundPointerDown: (e: PointerEvent) => void;
  private readonly boundPointerMove: (e: PointerEvent) => void;
  private readonly boundPointerUp: () => void;
  private readonly boundWheel: (e: WheelEvent) => void;

  constructor(canvas: HTMLCanvasElement, initialTheme: NoelTheme) {
    this.canvas = canvas;
    // Start on Warm Hearth Gold & Candlelight (0) so warm cozy Christmas hues lead every session
    void initialTheme;
    this.colorCyclePos = 0;

    const isMobile =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    this.isMobile = isMobile;
    const lowCore =
      typeof navigator !== 'undefined' &&
      navigator.hardwareConcurrency > 0 &&
      navigator.hardwareConcurrency <= 4;
    const useLite = isMobile || lowCore;
    const heroCount = isMobile ? MOBILE_HERO_COUNT : DESKTOP_HERO_COUNT;
    const starCount = isMobile ? MOBILE_STAR_COUNT : DESKTOP_STAR_COUNT;
    const snowCount = isMobile ? MOBILE_SNOW_COUNT : DESKTOP_SNOW_COUNT;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, isMobile ? 1.0 : 1.25);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setClearColor(0x030308, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = isMobile ? 1.16 : 1.04;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030308);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 240);
    this.camera.position.set(0, 1.8, this.orbitRadius);

    this.scene.add(new THREE.AmbientLight(0xf6ebd8, 0.56));
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.2);
    keyLight.position.set(6, 10, 9);
    this.scene.add(keyLight);
    this.rimLight = new THREE.DirectionalLight(0xf0b94b, 0.65);
    this.rimLight.position.set(-7, 4, -8);
    this.scene.add(this.rimLight);

    // Bypass multi-pass UnrealBloomPass on mobile (saves 11+ full-screen passes per frame for 50-60 FPS)
    if (isMobile) {
      this.composer = null;
      this.bloomPass = null;
    } else {
      const w = canvas.parentElement?.clientWidth || window.innerWidth;
      const h = canvas.parentElement?.clientHeight || window.innerHeight;
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(1, Math.floor(w * BLOOM_SCALE)),
          Math.max(1, Math.floor(h * BLOOM_SCALE)),
        ),
        0.40,
        0.48,
        0.62,
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    const skyBundle = this.buildSkyDome();
    this.skyDome = skyBundle.mesh;
    this.skyMat = skyBundle.material;
    this.scene.add(this.skyDome);

    const starBundle = this.buildStarfield(pixelRatio, starCount);
    this.starPoints = starBundle.points;
    this.starMat = starBundle.material;
    this.scene.add(this.starPoints);

    const bokehBundle = this.buildBokehLights(pixelRatio, isMobile ? MOBILE_BOKEH_COUNT : DESKTOP_BOKEH_COUNT);
    this.bokehPoints = bokehBundle.points;
    this.bokehMat = bokehBundle.material;
    this.scene.add(this.bokehPoints);

    const snowBundle = this.buildSnowfall(pixelRatio, snowCount);
    this.snowPoints = snowBundle.points;
    this.snowMat = snowBundle.material;
    this.scene.add(this.snowPoints);

    const heroBundle = this.buildHeroParticles(heroCount, pixelRatio);
    this.heroPoints = heroBundle.points;
    this.heroMat = heroBundle.material;
    this.scene.add(this.heroPoints);

    this.giftBox = new LuxuryGiftBox(this.renderer, GIFT_BASE_Y, pixelRatio, useLite);
    this.scene.add(this.giftBox.group);

    this.spiralOrbMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.4, 1.18, 0.82),
      transparent: true,
      opacity: 0,
    });
    this.spiralOrb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 14), this.spiralOrbMat);
    this.spiralOrb.visible = false;
    this.scene.add(this.spiralOrb);

    this.scene.add(this.photoGalaxy.group);

    this.applySampledPalette(this.colorCyclePos);

    this.boundResize = () => this.resize();
    this.boundPointerDown = (e: PointerEvent) => {
      if (!this.introCompleted) return;
      this.dragging = true;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
    };
    this.boundPointerMove = (e: PointerEvent) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
      this.targetAzimuth -= dx * 0.0068;
      this.targetPolar = THREE.MathUtils.clamp(this.targetPolar - dy * 0.0052, 0.52, 2.15);
    };
    this.boundPointerUp = () => {
      this.dragging = false;
    };
    this.boundWheel = (e: WheelEvent) => {
      if (!this.introCompleted) return;
      this.targetRadius = THREE.MathUtils.clamp(this.targetRadius + e.deltaY * 0.008, 9.2, 22.0);
    };

    window.addEventListener('resize', this.boundResize);
    canvas.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    canvas.addEventListener('wheel', this.boundWheel, { passive: true });

    this.resize();
  }

  public async loadPhotos(items: Array<string | PhotoItem>): Promise<void> {
    await this.photoGalaxy.loadInitialPhotos(items);
  }

  public async addUserPhotos(files: FileList): Promise<number> {
    const added = await this.photoGalaxy.addUserPhotos(files);
    if (added > 0 && this.introCompleted) {
      this.setInteractiveMode('galaxy');
    }
    return added;
  }

  private applySampledPalette(cyclePos: number): void {
    const pal = sampleChristmasPalette(cyclePos);
    this.currentMoodLabel = pal.label;

    const u = this.heroMat.uniforms;
    setColorUniform(u.uCol0.value as THREE.Color, pal.col0);
    setColorUniform(u.uCol1.value as THREE.Color, pal.col1);
    setColorUniform(u.uCol2.value as THREE.Color, pal.col2);
    setColorUniform(u.uCol3.value as THREE.Color, pal.col3);
    setColorUniform(u.uCol4.value as THREE.Color, pal.col4);
    setColorUniform(u.uRibbonCol0.value as THREE.Color, pal.ribbon0);
    setColorUniform(u.uRibbonCol1.value as THREE.Color, pal.ribbon1);
    setColorUniform(u.uHeartCol0.value as THREE.Color, pal.heart0);
    setColorUniform(u.uHeartCol1.value as THREE.Color, pal.heart1);

    setColorUniform(this.skyMat.uniforms.uSkyHorizon.value as THREE.Color, pal.skyHorizon);
    setColorUniform(this.snowMat.uniforms.uSnowTint.value as THREE.Color, pal.snowTint);

    this.giftBox.setAccentLightColor(pal.heart0);
    setColorUniform(this.rimLight.color, pal.col0);
  }

  private buildSkyDome(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
    const geom = new THREE.SphereGeometry(115, 24, 16);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uSkyHorizon: { value: new THREE.Color('#1b1209') },
      },
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
    });
    return { mesh: new THREE.Mesh(geom, material), material };
  }

  private buildStarfield(
    pixelRatio: number,
    starCount: number,
  ): {
    points: THREE.Points;
    material: THREE.ShaderMaterial;
  } {
    const rand = seededRand(20261224);
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    const tints = new Float32Array(starCount * 3);

    const tintPalette = [
      new THREE.Color('#fff2d2'),
      new THREE.Color('#ffe0c2'),
      new THREE.Color('#d2e4ff'),
    ];

    for (let i = 0; i < starCount; i += 1) {
      const r = 16 + rand() * 56;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      sizes[i] = rand() < 0.1 ? 1.55 + rand() * 1.15 : 0.65 + rand() * 1.05;
      phases[i] = rand() * Math.PI * 2;

      const c = tintPalette[Math.floor(rand() * tintPalette.length)];
      tints[i * 3] = c.r;
      tints[i * 3 + 1] = c.g;
      tints[i * 3 + 2] = c.b;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aTint', new THREE.BufferAttribute(tints, 3));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: STAR_VERTEX_SHADER,
      fragmentShader: STAR_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { points: new THREE.Points(geom, material), material };
  }

  private buildBokehLights(
    pixelRatio: number,
    bokehCount: number,
  ): {
    points: THREE.Points;
    material: THREE.ShaderMaterial;
  } {
    const rand = seededRand(25122026);
    const positions = new Float32Array(bokehCount * 3);
    const sizes = new Float32Array(bokehCount);
    const phases = new Float32Array(bokehCount);
    const alphas = new Float32Array(bokehCount);
    const colors = new Float32Array(bokehCount * 3);

    const amber = new THREE.Color('#ffcf70');
    const cream = new THREE.Color('#ffe9b8');
    const crimson = new THREE.Color('#ff5c64');
    const emerald = new THREE.Color('#39b87a');

    for (let i = 0; i < bokehCount; i += 1) {
      const r = 15 + rand() * 17;
      const angle = rand() * Math.PI * 2;
      positions[i * 3] = Math.cos(angle) * r;
      positions[i * 3 + 1] = -4.8 + rand() * 13.6;
      positions[i * 3 + 2] = Math.sin(angle) * r;

      sizes[i] = 1.2 + rand() * 2.0;
      phases[i] = rand() * Math.PI * 2;
      alphas[i] = 0.06 + rand() * 0.06;

      const roll = rand();
      const c = roll < 0.55 ? amber : roll < 0.75 ? cream : roll < 0.9 ? crimson : emerald;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uFocusDim: { value: 0 },
      },
      vertexShader: BOKEH_VERTEX_SHADER,
      fragmentShader: BOKEH_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geom, material);
    points.frustumCulled = false;
    return { points, material };
  }

  private buildSnowfall(
    pixelRatio: number,
    snowCount: number,
  ): {
    points: THREE.Points;
    material: THREE.ShaderMaterial;
  } {
    const rand = seededRand(8801225);
    const positions = new Float32Array(snowCount * 3);
    const sizes = new Float32Array(snowCount);
    const phases = new Float32Array(snowCount);
    const speeds = new Float32Array(snowCount);
    const drifts = new Float32Array(snowCount);

    for (let i = 0; i < snowCount; i += 1) {
      positions[i * 3] = (rand() - 0.5) * 36.0;
      positions[i * 3 + 1] = -8.5 + rand() * 19.0;
      positions[i * 3 + 2] = -10.0 + rand() * 18.0;
      sizes[i] = 0.7 + rand() * 1.65;
      phases[i] = rand() * Math.PI * 2;
      speeds[i] = 0.42 + rand() * 0.72;
      drifts[i] = 0.35 + rand() * 0.7;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geom.setAttribute('aDrift', new THREE.BufferAttribute(drifts, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uSnowTint: { value: new THREE.Color('#fff5de') },
        uFocusDim: { value: 0 },
      },
      vertexShader: SNOW_VERTEX_SHADER,
      fragmentShader: SNOW_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geom, material);
    points.frustumCulled = false;
    return { points, material };
  }

  private buildHeroParticles(
    count: number,
    pixelRatio: number,
  ): { points: THREE.Points; material: THREE.ShaderMaterial } {
    const rand = seededRand(12252026);
    const canopyCount = Math.floor(count * 0.74);
    const groundCount = Math.floor(count * 0.07);
    const ribbonCount = Math.floor(count * 0.12);
    const heartCount = count - canopyCount - groundCount - ribbonCount;

    const positions = new Float32Array(count * 3);
    const giftPos = new Float32Array(count * 3);
    const burstPos = new Float32Array(count * 3);
    const treePos = new Float32Array(count * 3);
    const galaxyPos = new Float32Array(count * 3);
    const colorSlots = new Float32Array(count);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const orders = new Float32Array(count);
    const dims = new Float32Array(count);
    const roles = new Float32Array(count);

    const writeVec3 = (arr: Float32Array, i: number, x: number, y: number, z: number): void => {
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    };

    const tierCount = 12;
    let cursor = 0;

    // 1a. Full-bodied 12-tier lush weeping pine tree (74%)
    for (let i = 0; i < canopyCount; i += 1) {
      const idx = cursor++;
      const subRoll = rand();
      const tierIdx = Math.floor(rand() * tierCount);
      const tierFrac = tierIdx / (tierCount - 1);
      const tierBaseY = TREE_BASE_Y + 0.1 + tierFrac * (TREE_HEIGHT - 0.5);
      const tierMaxR = Math.pow(1 - tierFrac, 1.05) * 3.45 + 0.18;
      const angle = rand() * Math.PI * 2;
      const lobeCount = 7 + (tierIdx % 4);
      const lobeWave = 0.5 + 0.5 * Math.sin(angle * lobeCount + tierIdx * 1.25);
      const lobeMod = 0.72 + 0.28 * Math.pow(lobeWave, 1.25);

      let tx = 0;
      let ty = 0;
      let tz = 0;
      let dimVal = 0.5;
      let sizeVal = 0.9;
      let slot = 0;

      if (subRoll < 0.65) {
        const u = 0.35 + 0.65 * Math.pow(rand(), 0.55);
        const r = u * tierMaxR * lobeMod;
        const droop = -Math.pow(u, 1.48) * (0.68 - tierFrac * 0.34);
        const jitterY = (rand() - 0.5) * (0.42 - tierFrac * 0.16);
        tx = Math.cos(angle) * r;
        ty = tierBaseY + (1 - u) * 0.44 + droop + jitterY;
        tz = Math.sin(angle) * r;
        dimVal = 0.42 + rand() * 0.44;
        sizeVal = 0.8 + rand() * 1.05;
        const sr = rand();
        slot = sr < 0.55 ? 0 : sr < 0.82 ? 1 : 2;
      } else if (subRoll < 0.88) {
        const hFrac = Math.pow(rand(), 0.88);
        const bodyMaxR = Math.pow(1 - hFrac, 1.05) * 3.45 + 0.18;
        const u = Math.pow(rand(), 0.65) * 0.68;
        const r = u * bodyMaxR;
        tx = Math.cos(angle) * r;
        ty = TREE_BASE_Y + hFrac * TREE_HEIGHT + (rand() - 0.5) * 0.28;
        tz = Math.sin(angle) * r;
        dimVal = 0.25 + rand() * 0.32;
        sizeVal = 0.85 + rand() * 0.95;
        slot = rand() < 0.72 ? 1 : 0;
      } else {
        const u = 0.88 + rand() * 0.14;
        const r = u * tierMaxR * lobeMod;
        const droop = -Math.pow(u, 1.48) * (0.68 - tierFrac * 0.34);
        tx = Math.cos(angle) * r;
        ty = tierBaseY + (1 - u) * 0.44 + droop + (rand() - 0.5) * 0.2;
        tz = Math.sin(angle) * r;
        dimVal = 0.92 + rand() * 0.08;
        sizeVal = 1.05 + rand() * 0.95;
        const tr = rand();
        slot = tr < 0.42 ? 2 : tr < 0.72 ? 3 : 4;
      }

      writeVec3(
        giftPos,
        idx,
        (rand() - 0.5) * 0.72,
        GIFT_BASE_Y + 0.18 + rand() * 0.46,
        (rand() - 0.5) * 0.72,
      );

      const br = 2.8 + Math.pow(rand(), 0.72) * 6.2;
      const bTheta = rand() * Math.PI * 2;
      const bPhi = Math.acos(2 * rand() - 1);
      writeVec3(
        burstPos,
        idx,
        br * Math.sin(bPhi) * Math.cos(bTheta),
        0.5 + br * Math.cos(bPhi) * 0.78,
        br * Math.sin(bPhi) * Math.sin(bTheta),
      );

      writeVec3(treePos, idx, tx, ty, tz);
      writeVec3(positions, idx, tx, ty, tz);

      const gr = 4.2 + Math.pow(rand(), 0.65) * 8.6;
      const gTheta = rand() * Math.PI * 2;
      const gPhi = Math.acos(2 * rand() - 1);
      writeVec3(
        galaxyPos,
        idx,
        gr * Math.sin(gPhi) * Math.cos(gTheta),
        gr * Math.cos(gPhi) * 0.7,
        gr * Math.sin(gPhi) * Math.sin(gTheta),
      );

      colorSlots[idx] = slot;
      sizes[idx] = sizeVal;
      phases[idx] = rand() * Math.PI * 2;
      orders[idx] = THREE.MathUtils.clamp((ty - TREE_BASE_Y) / TREE_HEIGHT, 0, 1);
      dims[idx] = dimVal;
      roles[idx] = 0;
    }

    // 1b. Wide shimmering stardust ground reflection pool (7%)
    for (let i = 0; i < groundCount; i += 1) {
      const idx = cursor++;
      const a = rand() * Math.PI * 2;
      const r = 0.7 + Math.pow(rand(), 0.68) * 6.5;
      const tx = Math.cos(a) * r;
      const ty = GIFT_BASE_Y + 0.04 + (rand() - 0.5) * 0.06;
      const tz = Math.sin(a) * r;

      const radialDim =
        r < 3.5
          ? THREE.MathUtils.lerp(0.55, 0.78, (r - 0.7) / 2.8)
          : THREE.MathUtils.lerp(0.62, 0.08, (r - 3.5) / 3.7);

      writeVec3(giftPos, idx, 0, GIFT_BASE_Y + 0.2, 0);
      writeVec3(burstPos, idx, tx * 1.15, 0.2, tz * 1.15);
      writeVec3(treePos, idx, tx, ty, tz);
      writeVec3(positions, idx, tx, ty, tz);
      writeVec3(
        galaxyPos,
        idx,
        Math.cos(a) * (r + 2.8),
        -2.6 + (rand() - 0.5) * 1.0,
        Math.sin(a) * (r + 2.8),
      );

      colorSlots[idx] = rand() < 0.45 ? 0 : 1;
      sizes[idx] = 0.68 + rand() * 0.85;
      phases[idx] = rand() * Math.PI * 2;
      orders[idx] = 0.04;
      dims[idx] = THREE.MathUtils.clamp(radialDim * (0.65 + rand() * 0.35), 0.05, 0.82);
      roles[idx] = 3;
    }

    // 2. Tightly fitted slender spiral neon ribbon (12%, 4.8 turns)
    const ribbonTurns = 4.8;
    for (let i = 0; i < ribbonCount; i += 1) {
      const idx = cursor++;
      const frac = i / Math.max(1, ribbonCount - 1);
      const angle = frac * ribbonTurns * Math.PI * 2;
      const rBase = Math.pow(1 - frac, 1.05) * 3.55 + 0.24;
      const spread = (rand() - 0.5) * 0.09;
      const tx = Math.cos(angle) * (rBase + spread);
      const ty = TREE_BASE_Y + 0.1 + frac * (TREE_HEIGHT - 0.12) + (rand() - 0.5) * 0.08;
      const tz = Math.sin(angle) * (rBase + spread);

      writeVec3(giftPos, idx, 0, GIFT_BASE_Y + 0.35, 0);
      writeVec3(burstPos, idx, tx * 1.4, ty, tz * 1.4);
      writeVec3(treePos, idx, tx, ty, tz);
      writeVec3(positions, idx, tx, ty, tz);

      const gA = frac * Math.PI * 4.0;
      const gR = 6.1 + Math.sin(frac * Math.PI * 3.0) * 1.05 + (rand() - 0.5) * 0.25;
      writeVec3(
        galaxyPos,
        idx,
        Math.cos(gA) * gR,
        (frac - 0.5) * 4.5 + Math.sin(gA * 2.0) * 0.5,
        Math.sin(gA) * gR,
      );

      colorSlots[idx] = 2;
      sizes[idx] = 0.92 + rand() * 0.88;
      phases[idx] = rand() * Math.PI * 2;
      orders[idx] = frac;
      dims[idx] = 0.85;
      roles[idx] = 1;
    }

    // 3. Crisp slender 3D outlined heart sweeping in from two symmetric upper wing arcs (7%)
    for (let i = 0; i < heartCount; i += 1) {
      const idx = cursor++;
      const t = (i / Math.max(1, heartCount)) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const scale = 0.045;
      const radialJitter = 0.96 + rand() * 0.08;
      const tx = hx * scale * radialJitter;
      const ty = HEART_CENTER_Y + hy * scale * radialJitter;
      const tz = (rand() - 0.5) * 0.14;

      const side = Math.sin(t) >= 0 ? 1 : -1;
      const absSin = Math.abs(Math.sin(t));
      const wingX = side * (1.8 + 1.2 * absSin) + (rand() - 0.5) * 0.18;
      const wingY = HEART_CENTER_Y + 0.8 + (1.0 - Math.abs(Math.cos(t))) * 0.5 + (rand() - 0.5) * 0.15;
      const wingZ = (rand() - 0.5) * 0.4;

      writeVec3(giftPos, idx, 0, GIFT_BASE_Y + 0.35, 0);
      writeVec3(burstPos, idx, wingX, wingY, wingZ);
      writeVec3(treePos, idx, tx, ty, tz);
      writeVec3(positions, idx, tx, ty, tz);

      const gr = 2.6 + rand() * 1.9;
      const ga = rand() * Math.PI * 2;
      writeVec3(
        galaxyPos,
        idx,
        Math.cos(ga) * gr + hx * 0.025,
        3.0 + hy * 0.025 + (rand() - 0.5) * 0.5,
        Math.sin(ga) * gr,
      );

      colorSlots[idx] = 0;
      sizes[idx] = 0.92 + rand() * 0.78;
      phases[idx] = rand() * Math.PI * 2;
      orders[idx] = i / Math.max(1, heartCount);
      dims[idx] = 0.9;
      roles[idx] = 2;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aGiftPos', new THREE.BufferAttribute(giftPos, 3));
    geom.setAttribute('aBurstPos', new THREE.BufferAttribute(burstPos, 3));
    geom.setAttribute('aTreePos', new THREE.BufferAttribute(treePos, 3));
    geom.setAttribute('aGalaxyPos', new THREE.BufferAttribute(galaxyPos, 3));
    geom.setAttribute('aColorSlot', new THREE.BufferAttribute(colorSlots, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aOrder', new THREE.BufferAttribute(orders, 1));
    geom.setAttribute('aDim', new THREE.BufferAttribute(dims, 1));
    geom.setAttribute('aRole', new THREE.BufferAttribute(roles, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uGiftOpen: { value: 0 },
        uSpiral: { value: 0 },
        uScatter: { value: 0 },
        uGather: { value: 0 },
        uTreeForm: { value: 0 },
        uRibbon: { value: 0 },
        uHeartForm: { value: 0 },
        uGalaxyMix: { value: 0 },
        uFocusDim: { value: 0 },
        uCol0: { value: new THREE.Color('#f0b94b') },
        uCol1: { value: new THREE.Color('#c2761d') },
        uCol2: { value: new THREE.Color('#ffe4a8') },
        uCol3: { value: new THREE.Color('#e84848') },
        uCol4: { value: new THREE.Color('#2ea868') },
        uRibbonCol0: { value: new THREE.Color('#ffe296') },
        uRibbonCol1: { value: new THREE.Color('#fff8de') },
        uHeartCol0: { value: new THREE.Color('#ffd066') },
        uHeartCol1: { value: new THREE.Color('#ff8260') },
      },
      vertexShader: HERO_VERTEX_SHADER,
      fragmentShader: HERO_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geom, material);
    points.frustumCulled = false;
    return { points, material };
  }

  public applyTimeline(snap: TimelineSnapshot): void {
    this.introCompleted = snap.completed;
    const u = this.heroMat.uniforms;
    u.uGiftOpen.value = snap.giftOpen;
    u.uSpiral.value = snap.spiralProgress;
    u.uScatter.value = snap.scatterProgress;
    u.uGather.value = snap.gatherProgress;
    u.uTreeForm.value = snap.treeForm;
    u.uRibbon.value = snap.ribbonProgress;
    u.uHeartForm.value = snap.heartForm;

    this.giftBox.applyTimeline(snap.giftOpen, snap.treeForm);

    if (snap.spiralProgress > 0.01 && snap.spiralProgress < 0.99 && !snap.completed) {
      const a = snap.spiralProgress * 13.5;
      const r = THREE.MathUtils.lerp(0.22, 2.35, snap.spiralProgress);
      this.spiralOrb.position.set(
        Math.cos(a) * r,
        GIFT_BASE_Y + 0.5 + snap.spiralProgress * 7.85,
        Math.sin(a) * r,
      );
      this.spiralOrb.visible = true;
      this.spiralOrbMat.opacity = 1.0 - Math.max(0, snap.spiralProgress - 0.85) * 6.0;
    } else {
      this.spiralOrb.visible = false;
    }
  }

  public setInteractiveMode(mode: GalaxyMode): void {
    this.interactiveMode = mode;
    this.photoGalaxy.setMode(mode);
    if (mode !== 'galaxy') {
      this.clearDualPointAim();
    }
    if (mode === 'tree') {
      this.targetGalaxyMix = 0;
      this.targetFocusDim = 0;
      this.targetRadius = 15.2;
    } else if (mode === 'galaxy') {
      this.targetGalaxyMix = 1;
      this.targetFocusDim = 0;
      this.targetRadius = 16.4;
    } else {
      this.targetGalaxyMix = 1;
      this.targetFocusDim = 1;
      this.targetRadius = 16.4;
    }
  }

  public getInteractiveMode(): GalaxyMode {
    return this.interactiveMode;
  }

  public focusNextPhoto(): number {
    this.interactiveMode = 'focus';
    this.targetGalaxyMix = 1;
    this.targetFocusDim = 1;
    return this.photoGalaxy.focusNext();
  }

  public focusNearestPhoto(): number {
    this.interactiveMode = 'focus';
    this.targetGalaxyMix = 1;
    this.targetFocusDim = 1;
    return this.photoGalaxy.focusNearest(this.camera);
  }

  public toggleWishUnlock(): boolean {
    const unlocked = this.photoGalaxy.toggleWishUnlock(this.camera);
    if (this.photoGalaxy.getMode() === 'focus') {
      this.interactiveMode = 'focus';
      this.targetGalaxyMix = 1;
      this.targetFocusDim = 1;
    }
    return unlocked;
  }

  public isWishUnlocked(): boolean {
    return this.photoGalaxy.isWishUnlocked();
  }

  public getPhotoCount(): number {
    return this.photoGalaxy.getPhotoCount();
  }

  public getFocusedPhotoIndex(): number {
    return this.photoGalaxy.getFocusedIndex();
  }

  public isAutoColorCycle(): boolean {
    return this.autoColorCycle;
  }

  public toggleAutoColorCycle(): boolean {
    this.autoColorCycle = !this.autoColorCycle;
    return this.autoColorCycle;
  }

  public nextChristmasMood(): string {
    this.targetBoostJump = 1.0;
    const nextIdx = (Math.floor(this.colorCyclePos) + 1) % 4;
    return sampleChristmasPalette(nextIdx).label;
  }

  public getCurrentMoodLabel(): string {
    return this.currentMoodLabel;
  }

  public setHandOrbit(smoothX: number, smoothY: number, active: boolean): void {
    this.handOrbitActive = active;
    if (active) {
      this.handTargetAzimuth = (smoothX - 0.5) * Math.PI * 2.1;
      this.handTargetPolar = THREE.MathUtils.clamp(0.75 + smoothY * 1.15, 0.55, 2.05);
    }
  }

  public setOrbitSlowdown(active: boolean): void {
    this.orbitSlowdown = active;
  }

  public setOnAutoFocus(cb: (() => void) | null): void {
    this.onAutoFocusCb = cb;
  }

  public setDualPointAim(aimX: number, aimY: number, active: boolean): void {
    if (active) {
      this.dualPointActive = true;
      this.pointGraceSec = 0.18;
      this.pointAimNdcX = aimX * 2 - 1;
      this.pointAimNdcY = -(aimY * 2 - 1);
    } else {
      this.dualPointActive = false;
    }
  }

  public clearDualPointAim(): void {
    this.dualPointActive = false;
    this.pointGraceSec = 0;
    this.dwellCardIndex = -1;
    this.dwellElapsedSec = 0;
    this.photoGalaxy.setDwellProgress(0);
  }

  public selectAimedPhoto(): number {
    this.interactiveMode = 'focus';
    this.targetGalaxyMix = 1;
    this.targetFocusDim = 1;
    return this.photoGalaxy.focusAimedOrNearest(this.camera);
  }

  public focusPhotoAtClientPoint(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const idx = this.photoGalaxy.pickCardAtNdc(ndcX, ndcY, this.camera, 0.16);
    if (idx < 0) return false;
    this.interactiveMode = 'focus';
    this.targetGalaxyMix = 1;
    this.targetFocusDim = 1;
    this.photoGalaxy.focusByIndex(idx);
    return true;
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    if (width <= 0 || height <= 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    if (this.composer && this.bloomPass) {
      this.composer.setSize(width, height);
      this.bloomPass.setSize(
        Math.max(1, Math.floor(width * BLOOM_SCALE)),
        Math.max(1, Math.floor(height * BLOOM_SCALE)),
      );
    }

    const pr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.0 : 1.25);
    this.renderer.setPixelRatio(pr);
    this.heroMat.uniforms.uPixelRatio.value = pr;
    this.starMat.uniforms.uPixelRatio.value = pr;
    this.bokehMat.uniforms.uPixelRatio.value = pr;
    this.snowMat.uniforms.uPixelRatio.value = pr;
    this.giftBox.setPixelRatio(pr);
  }

  public update(dtSec: number): void {
    const dt = Math.min(Math.max(dtSec, 0), 0.05);
    this.elapsedSec += dt;
    if (!this.dualPointActive && this.pointGraceSec > 0) {
      this.pointGraceSec = Math.max(0, this.pointGraceSec - dt);
    }
    const aimingNow =
      this.interactiveMode === 'galaxy' && (this.dualPointActive || this.pointGraceSec > 0);
    this.galaxyTime +=
      dt * (aimingNow ? 0.15 : this.interactiveMode === 'galaxy' && this.orbitSlowdown ? 0.2 : 1.0);

    // Continuous smooth warm Christmas color transitions (throttled ~12Hz to avoid redundant uniform uploads)
    let shouldApplyPalette = false;
    if (this.autoColorCycle) {
      this.colorCyclePos = (this.colorCyclePos + dt / MOOD_DURATION_SEC) % 4.0;
      this.paletteAccumSec += dt;
      if (this.paletteAccumSec >= 0.08) {
        this.paletteAccumSec = 0;
        shouldApplyPalette = true;
      }
    }
    if (this.targetBoostJump > 0.001) {
      const step = Math.min(this.targetBoostJump, dt * 1.65);
      this.colorCyclePos = (this.colorCyclePos + step) % 4.0;
      this.targetBoostJump -= step;
      shouldApplyPalette = true;
    }
    if (shouldApplyPalette) {
      this.applySampledPalette(this.colorCyclePos);
    }

    this.heroMat.uniforms.uTime.value = this.elapsedSec;
    this.starMat.uniforms.uTime.value = this.elapsedSec;
    this.bokehMat.uniforms.uTime.value = this.elapsedSec;
    this.snowMat.uniforms.uTime.value = this.elapsedSec;

    const kState = 1 - Math.exp(-4.2 * dt);
    this.galaxyMix = THREE.MathUtils.lerp(this.galaxyMix, this.targetGalaxyMix, kState);
    this.focusDim = THREE.MathUtils.lerp(this.focusDim, this.targetFocusDim, kState);
    this.heroMat.uniforms.uGalaxyMix.value = this.galaxyMix;
    this.heroMat.uniforms.uFocusDim.value = this.focusDim;
    this.bokehMat.uniforms.uFocusDim.value = this.focusDim;
    this.snowMat.uniforms.uFocusDim.value = this.focusDim;

    const giftOpacity = Math.max(0, 1 - this.galaxyMix * 1.15);
    this.giftBox.update(dt, this.elapsedSec, giftOpacity, this.focusDim);

    if (!this.introCompleted) {
      this.targetAzimuth = Math.sin(this.elapsedSec * 0.24) * 0.24;
      this.targetPolar = 1.44;
      this.targetRadius = 15.2;
    } else if (this.handOrbitActive && this.interactiveMode === 'galaxy') {
      this.targetAzimuth = this.handTargetAzimuth;
      this.targetPolar = this.handTargetPolar;
    } else if (
      !this.dragging &&
      this.interactiveMode !== 'focus' &&
      !aimingNow &&
      !(this.interactiveMode === 'galaxy' && this.orbitSlowdown)
    ) {
      this.targetAzimuth += dt * 0.12;
    }

    const camRate = aimingNow ? 2.6 : this.handOrbitActive ? 3.4 : 5.0;
    const kCam = 1 - Math.exp(-camRate * dt);
    this.orbitAzimuth = THREE.MathUtils.lerp(this.orbitAzimuth, this.targetAzimuth, kCam);
    this.orbitPolar = THREE.MathUtils.lerp(this.orbitPolar, this.targetPolar, kCam);
    this.orbitRadius = THREE.MathUtils.lerp(this.orbitRadius, this.targetRadius, kCam);

    const lookY = THREE.MathUtils.lerp(0.82, 0.0, this.galaxyMix);
    const sx = Math.sin(this.orbitPolar);
    this.camera.position.set(
      this.orbitRadius * sx * Math.sin(this.orbitAzimuth),
      lookY + this.orbitRadius * Math.cos(this.orbitPolar),
      this.orbitRadius * sx * Math.cos(this.orbitAzimuth),
    );
    this.camera.lookAt(0, lookY, 0);

    if (this.interactiveMode === 'galaxy') {
      const spotlightIdx = this.photoGalaxy.updateSpotlight(
        this.camera,
        aimingNow,
        this.pointAimNdcX,
        this.pointAimNdcY,
      );
      if (aimingNow && spotlightIdx >= 0) {
        if (spotlightIdx === this.dwellCardIndex) {
          this.dwellElapsedSec += dt;
        } else {
          this.dwellCardIndex = spotlightIdx;
          this.dwellElapsedSec = 0;
        }
        this.photoGalaxy.setDwellProgress(Math.min(1, this.dwellElapsedSec / this.dwellSelectSec));
        if (this.dwellElapsedSec >= this.dwellSelectSec) {
          this.dualPointActive = false;
          this.pointGraceSec = 0;
          this.dwellCardIndex = -1;
          this.dwellElapsedSec = 0;
          this.photoGalaxy.setDwellProgress(0);
          this.interactiveMode = 'focus';
          this.targetGalaxyMix = 1;
          this.targetFocusDim = 1;
          this.photoGalaxy.focusByIndex(spotlightIdx);
          this.onAutoFocusCb?.();
        }
      } else {
        this.dwellCardIndex = -1;
        this.dwellElapsedSec = 0;
        this.photoGalaxy.setDwellProgress(0);
      }
    } else {
      this.dwellCardIndex = -1;
      this.dwellElapsedSec = 0;
      this.pointGraceSec = 0;
      this.photoGalaxy.setDwellProgress(0);
    }

    this.photoGalaxy.update(dt, this.galaxyTime, this.camera);

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    window.removeEventListener('resize', this.boundResize);
    this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    this.canvas.removeEventListener('wheel', this.boundWheel);

    this.photoGalaxy.dispose();
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    this.starPoints.geometry.dispose();
    this.starMat.dispose();
    this.bokehPoints.geometry.dispose();
    this.bokehMat.dispose();
    this.snowPoints.geometry.dispose();
    this.snowMat.dispose();
    this.heroPoints.geometry.dispose();
    this.heroMat.dispose();
    this.giftBox.dispose();
    this.spiralOrb.geometry.dispose();
    this.spiralOrbMat.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
