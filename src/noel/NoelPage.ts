import { fetchPublicGallery } from '../cloud/supabaseClient.ts';
import type { MountedPage } from '../home/HomePage.ts';
import type { NoelRouteParams } from '../router.ts';
import { AudioController } from './AudioController.ts';
import { CinematicTimeline, type VisibleCodeLine } from './CinematicTimeline.ts';
import { HandTracker } from './HandTracker.ts';
import { NoelExperience } from './NoelExperience.ts';
import { fetchPhotoManifest } from './PhotoGalaxy.ts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function highlightJsLine(text: string): string {
  if (!text) return ' ';
  const trimmed = text.trimStart();
  if (trimmed.startsWith('//')) {
    return `<span class="tok-comment">${escapeHtml(text)}</span>`;
  }
  const escaped = escapeHtml(text);
  return escaped.replace(
    /(&quot;[^&]*&quot;)|\b(const|await|new|let)\b|\b(Pine|open|spiral|scatter|gather|formFrom|trace|heart|write|send)\b/g,
    (match, strMatch: string | undefined, kwMatch: string | undefined) => {
      if (strMatch) return `<span class="tok-str">${match}</span>`;
      if (kwMatch) return `<span class="tok-kw">${match}</span>`;
      return `<span class="tok-fn">${match}</span>`;
    },
  );
}

function requireChild<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const el = root.querySelector(selector);
  if (!el) throw new Error(`Missing DOM element: ${selector}`);
  return el as T;
}

export function mountNoelPage(container: HTMLElement, params: NoelRouteParams): MountedPage {
  let activeTo = params.to;
  const activeMsg = params.msg;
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
          <h1 class="noel-entry-title">Merry Christmas</h1>
          <p class="noel-entry-wish">Warmest Wishes</p>
          <p id="noel-entry-to" class="noel-entry-sub">${escapeHtml(activeTo)}</p>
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

      <aside id="noel-code-panel" class="noel-code-panel" aria-label="noel.js" hidden>
        <div class="noel-code-head">✦ noel.js</div>
        <div id="noel-code-body" class="noel-code-body"></div>
      </aside>

      <aside id="noel-greeting-panel" class="noel-greeting-panel" aria-label="Merry Christmas My Love" hidden>
        <div class="noel-greeting-ornament" aria-hidden="true">
          <span class="noel-orn-line"></span>
          <svg class="noel-orn-star" viewBox="0 0 24 24" width="14" height="14" fill="none">
            <path d="M12 1.5L13.85 9.15L21.5 11L13.85 12.85L12 20.5L10.15 12.85L2.5 11L10.15 9.15L12 1.5Z" fill="currentColor" />
          </svg>
          <span class="noel-orn-line"></span>
        </div>
        <h2 class="noel-greeting-title">Merry Christmas</h2>
        <div class="noel-greeting-divider" aria-hidden="true"></div>
        <p class="noel-greeting-wish">Warmest Wishes</p>
        <p id="noel-greeting-to" class="noel-greeting-to">${escapeHtml(activeTo)}</p>
      </aside>
    </div>
  `;

  const canvas = requireChild<HTMLCanvasElement>(container, '.noel-canvas');
  const entryEl = requireChild<HTMLDivElement>(container, '.noel-entry');
  const openGiftBtn = requireChild<HTMLButtonElement>(container, '#noel-open-gift-btn');
  const codePanel = requireChild<HTMLElement>(container, '#noel-code-panel');
  const codeBody = requireChild<HTMLDivElement>(container, '#noel-code-body');
  const greetingPanel = requireChild<HTMLElement>(container, '#noel-greeting-panel');
  const entryToEl = requireChild<HTMLParagraphElement>(container, '#noel-entry-to');
  const greetingToEl = requireChild<HTMLParagraphElement>(container, '#noel-greeting-to');

  const experience = new NoelExperience(canvas, params.theme);
  experience.setOnAutoFocus(() => syncLockedPanels());
  const audio = new AudioController();
  let introStarted = false;
  let phase2Active = false;
  let lastCodeKey = '';
  let disposed = false;

  // Touch/mouse tap & long-press fallback state (zero visible UI)
  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerDownMs = 0;
  let lastTapMs = 0;
  let singleTapTimer: number | null = null;
  let longPressTimer: number | null = null;
  let longPressFired = false;
  let autoAudioAttached = false;

  const onFirstAudioPointerDown = (e: PointerEvent): void => {
    if (disposed || audio.isPlaying()) {
      detachAutoAudio();
      return;
    }
    const target = e.target;
    if (target instanceof Node && openGiftBtn.contains(target)) {
      detachAutoAudio();
      return;
    }
    detachAutoAudio();
    void audio.unlockAndPlay();
  };

  const onFirstAudioKeyDown = (e: KeyboardEvent): void => {
    if (disposed || audio.isPlaying()) {
      detachAutoAudio();
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      detachAutoAudio();
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }
    detachAutoAudio();
    void audio.unlockAndPlay();
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      detachAutoAudio();
      audio.toggleMute();
    } else if ((e.key === ' ' || e.key === 'Enter') && phase2Active) {
      e.preventDefault();
      const unlocked = experience.toggleWishUnlock();
      syncLockedPanels();
      if (unlocked) {
        audio.playWishUnlockChime();
      }
    }
  };

  function detachAutoAudio(): void {
    if (!autoAudioAttached) return;
    autoAudioAttached = false;
    window.removeEventListener('pointerdown', onFirstAudioPointerDown, true);
    window.removeEventListener('keydown', onFirstAudioKeyDown, true);
  }

  autoAudioAttached = true;
  window.addEventListener('pointerdown', onFirstAudioPointerDown, true);
  window.addEventListener('keydown', onFirstAudioKeyDown, true);
  window.addEventListener('keydown', onKeyDown);
  void audio.tryAutoPlay();

  const syncLockedPanels = (): void => {
    const show = introStarted && experience.getInteractiveMode() === 'tree';
    codePanel.hidden = !show;
    greetingPanel.hidden = !show;
  };

  const renderCodeLines = (lines: VisibleCodeLine[]): void => {
    const key = lines.map((l) => `${l.typedChars}:${l.active ? 1 : 0}`).join('|');
    if (key === lastCodeKey) return;
    lastCodeKey = key;

    const html = lines
      .map((line) => {
        if (line.typedChars === 0 && !line.active) return '';
        const shown = line.text.slice(0, line.typedChars);
        const activeClass = line.active ? ' is-active' : '';
        return `<div class="noel-code-line${activeClass}"><span class="noel-line-num">${line.lineNumber}</span><span>${highlightJsLine(shown)}</span></div>`;
      })
      .join('');
    codeBody.innerHTML = html;
  };

  const makeTimeline = (): CinematicTimeline =>
    new CinematicTimeline({
      to: activeTo,
      msg: activeMsg,
      onComplete: () => {
        if (!disposed) {
          phase2Active = true;
          handTracker.setPaused(false);
          syncLockedPanels();
        }
      },
    });

  let timeline = makeTimeline();
  let wishSelectLockUntilMs = 0;

  // Headless background hand tracking (zero camera UI, zero 2D preview rendering overhead)
  const handTracker = new HandTracker(null, (upd) => {
    if (disposed) return;

    if (!phase2Active) {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, false);
      experience.setOrbitSlowdown(false);
      experience.clearDualPointAim();
      return;
    }

    experience.setOrbitSlowdown(upd.pointerActive);
    experience.setDualPointAim(upd.pointerX, upd.pointerY, upd.dualPointActive);
    experience.setHandOrbit(upd.smoothX, upd.smoothY, upd.orbitActive);

    if (upd.peaceTriggered) {
      experience.nextChristmasMood();
    }

    if (upd.binocularsTriggered) {
      wishSelectLockUntilMs = performance.now() + 2000;
      const unlocked = experience.toggleWishUnlock();
      syncLockedPanels();
      if (unlocked) {
        audio.playWishUnlockChime();
      }
      return;
    }

    if (!upd.handDetected) {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, false);
      experience.setOrbitSlowdown(false);
      experience.setDualPointAim(0.5, 0.5, false);
      return;
    }

    if (upd.selectTriggered) {
      if (
        performance.now() < wishSelectLockUntilMs ||
        upd.gesture === 'BINOCULARS' ||
        upd.rawGesture === 'BINOCULARS'
      ) {
        return;
      }
      experience.focusNextPhoto();
      syncLockedPanels();
      return;
    }

    if (upd.gesture === 'FIST') {
      if (experience.getInteractiveMode() !== 'tree') {
        experience.setInteractiveMode('tree');
        syncLockedPanels();
      }
    } else if (upd.gesture === 'OPEN_PALM') {
      if (experience.getInteractiveMode() !== 'galaxy') {
        experience.setInteractiveMode('galaxy');
        syncLockedPanels();
      }
    }
  });

  const clearLongPress = (): void => {
    if (longPressTimer !== null) {
      window.clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };

  const onCanvasPointerDown = (e: PointerEvent): void => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    pointerDownMs = performance.now();
    longPressFired = false;
    clearLongPress();

    if (phase2Active && !disposed) {
      longPressTimer = window.setTimeout(() => {
        longPressTimer = null;
        if (disposed || !phase2Active) return;
        longPressFired = true;
        const unlocked = experience.toggleWishUnlock();
        syncLockedPanels();
        if (unlocked) {
          audio.playWishUnlockChime();
        }
      }, 450);
    }
  };

  const onCanvasPointerMove = (e: PointerEvent): void => {
    if (longPressTimer !== null && Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) >= 10) {
      clearLongPress();
    }
  };

  const onCanvasPointerUp = (e: PointerEvent): void => {
    clearLongPress();
    if (longPressFired) {
      longPressFired = false;
      return;
    }
    if (!phase2Active || disposed) return;
    const now = performance.now();
    const duration = now - pointerDownMs;
    const drift = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (duration >= 260 || drift >= 10) return;

    const mode = experience.getInteractiveMode();
    if (mode === 'galaxy' && experience.focusPhotoAtClientPoint(e.clientX, e.clientY)) {
      lastTapMs = 0;
      syncLockedPanels();
      return;
    }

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
      syncLockedPanels();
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
          syncLockedPanels();
        }
      }, 320);
    }
  };

  const beginIntro = (): void => {
    if (introStarted) return;
    introStarted = true;
    phase2Active = false;
    lastCodeKey = '';
    entryEl.hidden = true;
    detachAutoAudio();
    experience.setInteractiveMode('tree');
    syncLockedPanels();
    const snap = timeline.start();
    renderCodeLines(snap.visibleLines);
    experience.applyTimeline(snap);
    void audio.unlockAndPlay().then(() => {
      if (!disposed) {
        audio.playGiftOpenChime();
      }
    });
    audio.unlockFromUserGestureSync();
    handTracker.setPaused(true);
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

    if (gallery.profile && !params.hasExplicitTo && gallery.profile.default_to && !introStarted) {
      activeTo = gallery.profile.default_to;
      entryToEl.textContent = activeTo;
      greetingToEl.textContent = activeTo;
      timeline = makeTimeline();
    }

    if (gallery.photos.length > 0) {
      await experience.loadPhotos(
        gallery.photos.map((p) => ({
          url: p.public_url,
          title: p.caption || undefined,
          wish: p.wish || p.caption || undefined,
        })),
      );
    } else {
      await experience.loadPhotos(manifest.photos);
    }
  })();

  openGiftBtn.addEventListener('click', beginIntro);
  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('pointermove', onCanvasPointerMove);
  canvas.addEventListener('pointerup', onCanvasPointerUp);

  let rafId = 0;
  let lastNow = performance.now();
  const animate = (now: number): void => {
    if (disposed || document.hidden) return;
    rafId = requestAnimationFrame(animate);
    const dtSec = Math.min(Math.max(0, (now - lastNow) / 1000), 0.1);
    lastNow = now;

    if (introStarted && !phase2Active) {
      const snap = timeline.update(dtSec);
      renderCodeLines(snap.visibleLines);
      experience.applyTimeline(snap);
    }

    experience.update(dtSec);
  };

  const onVisibilityChange = (): void => {
    if (disposed) return;
    if (document.hidden) {
      cancelAnimationFrame(rafId);
      rafId = 0;
      handTracker.setPaused(true);
    } else {
      lastNow = performance.now();
      if (phase2Active) handTracker.setPaused(false);
      if (!rafId) rafId = requestAnimationFrame(animate);
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  rafId = requestAnimationFrame(animate);

  return {
    dispose(): void {
      disposed = true;
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (singleTapTimer !== null) {
        window.clearTimeout(singleTapTimer);
        singleTapTimer = null;
      }
      clearLongPress();
      openGiftBtn.removeEventListener('click', beginIntro);
      canvas.removeEventListener('pointerdown', onCanvasPointerDown);
      canvas.removeEventListener('pointermove', onCanvasPointerMove);
      canvas.removeEventListener('pointerup', onCanvasPointerUp);
      detachAutoAudio();
      window.removeEventListener('keydown', onKeyDown);
      handTracker.dispose();
      audio.dispose();
      experience.setOnAutoFocus(null);
      experience.dispose();
      container.innerHTML = '';
    },
  };
}
