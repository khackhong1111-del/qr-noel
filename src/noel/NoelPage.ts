import { fetchPublicGallery } from '../cloud/supabaseClient.ts';
import type { MountedPage } from '../home/HomePage.ts';
import type { NoelRouteParams } from '../router.ts';
import { AudioController } from './AudioController.ts';
import { CinematicTimeline } from './CinematicTimeline.ts';
import { HandTracker, type HandGesture } from './HandTracker.ts';
import { NoelExperience } from './NoelExperience.ts';
import { fetchPhotoManifest } from './PhotoGalaxy.ts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function requireChild<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const el = root.querySelector(selector);
  if (!el) throw new Error(`Missing DOM element: ${selector}`);
  return el as T;
}

export function mountNoelPage(container: HTMLElement, params: NoelRouteParams): MountedPage {
  let activeTo = params.to;
  let activeMsg = params.msg;
  const activeSlug = params.u;

  container.innerHTML = `
    <div class="noel-page">
      <canvas class="noel-canvas" aria-label="Cây thông Giáng Sinh 3D"></canvas>

      <div class="noel-entry" role="dialog" aria-modal="true" aria-label="Mở hộp quà Giáng Sinh">
        <div class="noel-entry-card">
          <div class="noel-entry-ornament" aria-hidden="true">
            <span class="noel-orn-line"></span>
            <svg class="noel-orn-star" viewBox="0 0 24 24" width="16" height="16" fill="none">
              <path d="M12 1.5L13.85 9.15L21.5 11L13.85 12.85L12 20.5L10.15 12.85L2.5 11L10.15 9.15L12 1.5Z" fill="currentColor" />
            </svg>
            <span class="noel-orn-line"></span>
          </div>
          <h1 class="noel-entry-title">${escapeHtml(activeMsg)}</h1>
          <p class="noel-entry-sub">To: ${escapeHtml(activeTo)}</p>
          <button id="noel-open-gift-btn" class="noel-entry-btn" type="button">
            <svg class="noel-btn-spark" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
              <path d="M8 0.5L9.4 6.6L15.5 8L9.4 9.4L8 15.5L6.6 9.4L0.5 8L6.6 6.6L8 0.5Z" fill="currentColor" />
            </svg>
            <span class="noel-entry-btn-label">Chạm để mở hộp quà</span>
            <svg class="noel-btn-spark" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
              <path d="M8 0.5L9.4 6.6L15.5 8L9.4 9.4L8 15.5L6.6 9.4L0.5 8L6.6 6.6L8 0.5Z" fill="currentColor" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  `;

  const canvas = requireChild<HTMLCanvasElement>(container, '.noel-canvas');
  const entryEl = requireChild<HTMLDivElement>(container, '.noel-entry');
  const entryTitle = requireChild<HTMLHeadingElement>(container, '.noel-entry-title');
  const entrySub = requireChild<HTMLParagraphElement>(container, '.noel-entry-sub');
  const openGiftBtn = requireChild<HTMLButtonElement>(container, '#noel-open-gift-btn');

  const experience = new NoelExperience(canvas, params.theme);
  const audio = new AudioController();
  let introStarted = false;
  let phase2Active = false;
  let lastStableGesture: HandGesture = 'NONE';
  let disposed = false;

  // Touch/mouse tap fallback state (zero visible UI)
  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerDownMs = 0;
  let lastTapMs = 0;
  let singleTapTimer: number | null = null;

  const makeTimeline = (): CinematicTimeline =>
    new CinematicTimeline({
      to: activeTo,
      msg: activeMsg,
      onComplete: () => {
        if (!disposed) {
          phase2Active = true;
        }
      },
    });

  let timeline = makeTimeline();

  // Headless background hand tracking (zero camera UI, zero 2D preview rendering overhead)
  const handTracker = new HandTracker(null, (upd) => {
    if (disposed) return;

    if (!phase2Active) {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, false);
      lastStableGesture = upd.gesture;
      return;
    }

    if (upd.peaceTriggered) {
      experience.nextChristmasMood();
    }

    if (!upd.handDetected) {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, false);
      lastStableGesture = 'NONE';
      return;
    }

    if (upd.gesture === 'FIST') {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, false);
      if (experience.getInteractiveMode() !== 'tree') {
        experience.setInteractiveMode('tree');
      }
    } else if (upd.gesture === 'OPEN_PALM') {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, true);
      if (experience.getInteractiveMode() !== 'galaxy') {
        experience.setInteractiveMode('galaxy');
      }
    } else if (upd.gesture === 'PINCH') {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, false);
      if (lastStableGesture !== 'PINCH') {
        experience.focusNextPhoto();
      }
    } else {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, false);
    }

    lastStableGesture = upd.gesture;
  });

  const onCanvasPointerDown = (e: PointerEvent): void => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    pointerDownMs = performance.now();
  };

  const onCanvasPointerUp = (e: PointerEvent): void => {
    if (!phase2Active || disposed) return;
    const now = performance.now();
    const duration = now - pointerDownMs;
    const drift = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (duration >= 260 || drift >= 10) return;

    const mode = experience.getInteractiveMode();
    if (lastTapMs > 0 && now - lastTapMs < 320) {
      if (singleTapTimer !== null) {
        window.clearTimeout(singleTapTimer);
        singleTapTimer = null;
      }
      lastTapMs = 0;

      if (mode === 'tree') {
        experience.setInteractiveMode('galaxy');
      } else if (mode === 'galaxy') {
        experience.focusNextPhoto();
      } else {
        experience.setHandOrbit(0.5, 0.5, false);
        experience.setInteractiveMode('tree');
      }
      return;
    }

    lastTapMs = now;
    if (mode === 'focus') {
      if (singleTapTimer !== null) {
        window.clearTimeout(singleTapTimer);
      }
      singleTapTimer = window.setTimeout(() => {
        singleTapTimer = null;
        if (!disposed && phase2Active && experience.getInteractiveMode() === 'focus') {
          experience.focusNextPhoto();
        }
      }, 320);
    }
  };

  const beginIntro = (): void => {
    if (introStarted) return;
    introStarted = true;
    phase2Active = false;
    entryEl.hidden = true;
    experience.setInteractiveMode('tree');
    experience.applyTimeline(timeline.start());
    void audio.unlockAndPlay();
    void handTracker.start().catch(() => {
      // Silently stay on touch/mouse fallback when camera is unavailable
    });
  };

  // Load this specific user's public gallery (?u=<slug>, or Master Owner if omitted)
  void (async () => {
    const manifest = await fetchPhotoManifest();
    if (disposed) return;
    audio.setCustomMusicUrl(manifest.music);

    const gallery = await fetchPublicGallery(activeSlug);
    if (disposed) return;

    if (gallery.profile) {
      let greetingChanged = false;
      if (!params.hasExplicitTo && gallery.profile.default_to) {
        activeTo = gallery.profile.default_to;
        entrySub.textContent = `To: ${activeTo}`;
        greetingChanged = true;
      }
      if (!params.hasExplicitMsg && gallery.profile.default_msg) {
        activeMsg = gallery.profile.default_msg;
        entryTitle.textContent = activeMsg;
        greetingChanged = true;
      }
      if (greetingChanged && !introStarted) {
        timeline = makeTimeline();
      }
    }

    if (gallery.photos.length > 0) {
      await experience.loadPhotos(gallery.photos.map((p) => p.public_url));
    } else {
      await experience.loadPhotos(manifest.photos);
    }
  })();

  openGiftBtn.addEventListener('click', beginIntro);
  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('pointerup', onCanvasPointerUp);

  let rafId = 0;
  let lastNow = performance.now();
  const animate = (now: number): void => {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const dtSec = Math.min(Math.max(0, (now - lastNow) / 1000), 0.1);
    lastNow = now;

    if (introStarted && !phase2Active) {
      const snap = timeline.update(dtSec);
      experience.applyTimeline(snap);
    }

    experience.update(dtSec);
  };
  rafId = requestAnimationFrame(animate);

  return {
    dispose(): void {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (singleTapTimer !== null) {
        window.clearTimeout(singleTapTimer);
        singleTapTimer = null;
      }
      openGiftBtn.removeEventListener('click', beginIntro);
      canvas.removeEventListener('pointerdown', onCanvasPointerDown);
      canvas.removeEventListener('pointerup', onCanvasPointerUp);
      handTracker.dispose();
      audio.dispose();
      experience.dispose();
      container.innerHTML = '';
    },
  };
}
