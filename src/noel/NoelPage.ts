import { fetchPublicGallery } from '../cloud/supabaseClient.ts';
import type { MountedPage } from '../home/HomePage.ts';
import { navigateTo, type NoelRouteParams } from '../router.ts';
import { AudioController } from './AudioController.ts';
import { CinematicTimeline, type VisibleCodeLine } from './CinematicTimeline.ts';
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

function gestureLabel(g: HandGesture, handDetected: boolean): string {
  if (!handDetected) return 'Chưa thấy tay';
  switch (g) {
    case 'FIST':
      return '✊ Cây thông';
    case 'OPEN_PALM':
      return '🖐️ Thiên hà';
    case 'PINCH':
      return '🤏 Xem ảnh';
    case 'PEACE':
      return '✌️ Đổi tông màu';
    default:
      return '✋ Đang theo dõi...';
  }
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
    <div class="noel-page theme-gold">
      <canvas class="noel-canvas" aria-label="Cây thông 3D hạt sáng và thiên hà ảnh kỷ niệm"></canvas>

      <!-- Entry Overlay (always triggers auto-camera + Web Audio unlock on click) -->
      <div class="noel-entry" role="dialog" aria-modal="true" aria-label="Mở hộp quà Giáng Sinh">
        <div class="noel-entry-kicker">✦ noel.js${activeSlug ? ` • @${escapeHtml(activeSlug)}` : ' • Warm Christmas Gift'}</div>
        <h1 class="noel-entry-title">${escapeHtml(activeMsg)}</h1>
        <p class="noel-entry-sub">To: ${escapeHtml(activeTo)}</p>
        <button id="noel-open-gift-btn" class="noel-entry-btn" type="button">
          Chạm để mở hộp quà 🎁
        </button>
        <p class="noel-entry-hint">
          📷 Tự động bật Camera điều khiển bằng tay (có hỗ trợ chuột/cảm ứng)
        </p>
        <button id="noel-entry-back-btn" class="noel-entry-back" type="button">
          ← Về Cây QR 4 Mùa
        </button>
      </div>

      <!-- Top Utility Bars -->
      <div class="noel-top-left">
        <button id="noel-back-btn" class="noel-pill-btn" type="button">← Cây QR</button>
        <button id="noel-toggle-overlays-btn" class="noel-pill-btn" type="button" hidden>
          ✦ Code / Lời chúc
        </button>
      </div>

      <div class="noel-top-right">
        <button id="noel-admin-btn" class="noel-pill-btn" type="button">🔐 Quản lý 20 ảnh</button>
        <button id="noel-music-btn" class="noel-pill-btn" type="button">🔊 Nhạc</button>
        <button id="noel-skip-btn" class="noel-pill-btn" type="button" hidden>Bỏ qua Intro →</button>
        <button id="noel-cam-btn" class="noel-pill-btn" type="button" hidden>📷 Camera Tay</button>
        <button id="noel-upload-btn" class="noel-pill-btn" type="button" hidden>
          📸 Thử ảnh tạm
        </button>
        <input id="noel-photo-input" type="file" accept="image/*" multiple hidden />
      </div>

      <!-- Left Live Code Overlay -->
      <aside id="noel-code-panel" class="noel-code-panel collapsed" aria-label="Mã nguồn noel.js">
        <div class="noel-code-head">
          <span>✦ noel.js</span>
          <span>async</span>
        </div>
        <div id="noel-code-body" class="noel-code-body"></div>
      </aside>

      <!-- Right Calligraphy Greeting Overlay -->
      <aside id="noel-greeting-panel" class="noel-greeting-panel" style="opacity:0">
        <h2 id="noel-msg-text" class="noel-greeting-title">${escapeHtml(activeMsg)}</h2>
        <div class="noel-greeting-divider" aria-hidden="true"></div>
        <p id="noel-to-text" class="noel-greeting-to" style="opacity:0">
          To: ${escapeHtml(activeTo)}
        </p>
      </aside>

      <!-- Phase 2 Mouse/Touch Fallback & Action Dock -->
      <nav id="noel-bottom-dock" class="noel-bottom-dock hidden" aria-label="Điều khiển tương tác 3D">
        <button id="noel-tree-btn" class="noel-pill-btn active" type="button">🎄 Tụ Cây Thông</button>
        <button id="noel-galaxy-btn" class="noel-pill-btn" type="button">🌌 Bung Thiên Hà</button>
        <button id="noel-next-photo-btn" class="noel-pill-btn" type="button">📸 Phóng To Ảnh Tiếp</button>
        <button id="noel-palette-btn" class="noel-pill-btn" type="button">🎨 Đổi Tông Noel</button>
        <button id="noel-replay-btn" class="noel-pill-btn" type="button">✨ Phát lại noel.js</button>
      </nav>

      <!-- Corner PiP Webcam Skeleton Preview -->
      <div id="noel-pip" class="noel-pip" hidden>
        <canvas id="noel-pip-canvas" class="noel-pip-canvas" width="164" height="123"></canvas>
        <div id="noel-gesture-badge" class="noel-gesture-badge">Đang khởi tạo camera...</div>
      </div>

      <div id="noel-toast" class="noel-toast" role="status" aria-live="polite"></div>
    </div>
  `;

  const canvas = requireChild<HTMLCanvasElement>(container, '.noel-canvas');
  const entryEl = requireChild<HTMLDivElement>(container, '.noel-entry');
  const entryTitle = requireChild<HTMLHeadingElement>(container, '.noel-entry-title');
  const entrySub = requireChild<HTMLParagraphElement>(container, '.noel-entry-sub');
  const openGiftBtn = requireChild<HTMLButtonElement>(container, '#noel-open-gift-btn');
  const entryBackBtn = requireChild<HTMLButtonElement>(container, '#noel-entry-back-btn');

  const backBtn = requireChild<HTMLButtonElement>(container, '#noel-back-btn');
  const adminBtn = requireChild<HTMLButtonElement>(container, '#noel-admin-btn');
  const toggleOverlaysBtn = requireChild<HTMLButtonElement>(container, '#noel-toggle-overlays-btn');
  const musicBtn = requireChild<HTMLButtonElement>(container, '#noel-music-btn');
  const skipBtn = requireChild<HTMLButtonElement>(container, '#noel-skip-btn');
  const camBtn = requireChild<HTMLButtonElement>(container, '#noel-cam-btn');
  const uploadBtn = requireChild<HTMLButtonElement>(container, '#noel-upload-btn');
  const photoInput = requireChild<HTMLInputElement>(container, '#noel-photo-input');

  const codePanel = requireChild<HTMLElement>(container, '#noel-code-panel');
  const codeBody = requireChild<HTMLDivElement>(container, '#noel-code-body');
  const greetingPanel = requireChild<HTMLElement>(container, '#noel-greeting-panel');
  const msgText = requireChild<HTMLHeadingElement>(container, '#noel-msg-text');
  const toText = requireChild<HTMLParagraphElement>(container, '#noel-to-text');

  const bottomDock = requireChild<HTMLElement>(container, '#noel-bottom-dock');
  const treeBtn = requireChild<HTMLButtonElement>(container, '#noel-tree-btn');
  const galaxyBtn = requireChild<HTMLButtonElement>(container, '#noel-galaxy-btn');
  const nextPhotoBtn = requireChild<HTMLButtonElement>(container, '#noel-next-photo-btn');
  const paletteBtn = requireChild<HTMLButtonElement>(container, '#noel-palette-btn');
  const replayBtn = requireChild<HTMLButtonElement>(container, '#noel-replay-btn');

  const pipEl = requireChild<HTMLDivElement>(container, '#noel-pip');
  const pipCanvas = requireChild<HTMLCanvasElement>(container, '#noel-pip-canvas');
  const gestureBadge = requireChild<HTMLDivElement>(container, '#noel-gesture-badge');
  const toastEl = requireChild<HTMLDivElement>(container, '#noel-toast');

  const experience = new NoelExperience(canvas, params.theme);
  const audio = new AudioController();
  let introStarted = false;
  let phase2Active = false;
  let overlaysVisibleInPhase2 = false;
  let lastCodeKey = '';
  let lastMoodLabel = '';
  let lastStableGesture: HandGesture = 'NONE';
  let toastTimer: number | null = null;
  let disposed = false;

  const showToast = (msg: string): void => {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastTimer = null;
      toastEl.classList.remove('show');
    }, 3600);
  };

  const syncPaletteUi = (): void => {
    const label = experience.getCurrentMoodLabel();
    if (label === lastMoodLabel) return;
    lastMoodLabel = label;
    paletteBtn.textContent = `🎨 ${label}`;
  };

  const syncModeButtons = (): void => {
    const mode = experience.getInteractiveMode();
    treeBtn.classList.toggle('active', mode === 'tree');
    galaxyBtn.classList.toggle('active', mode === 'galaxy');
    nextPhotoBtn.classList.toggle('active', mode === 'focus');
  };

  const enterPhase2 = (): void => {
    phase2Active = true;
    overlaysVisibleInPhase2 = false;
    skipBtn.hidden = true;
    toggleOverlaysBtn.hidden = false;
    camBtn.hidden = false;
    uploadBtn.hidden = false;
    bottomDock.classList.remove('hidden');
    codePanel.classList.add('collapsed');
    greetingPanel.classList.add('collapsed');
    syncModeButtons();
    syncPaletteUi();
    showToast('Chế độ tương tác: đưa tay trước camera, kéo xoay hoặc dùng nút bên dưới');
  };

  const makeTimeline = (): CinematicTimeline =>
    new CinematicTimeline({
      to: activeTo,
      msg: activeMsg,
      onComplete: () => {
        if (!disposed) {
          enterPhase2();
        }
      },
    });

  let timeline = makeTimeline();

  const handTracker = new HandTracker(pipCanvas, (upd) => {
    if (disposed) return;
    gestureBadge.textContent = gestureLabel(upd.gesture, upd.handDetected);

    if (!phase2Active) {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, false);
      lastStableGesture = upd.gesture;
      return;
    }

    if (upd.peaceTriggered) {
      const nextLabel = experience.nextChristmasMood();
      showToast(`Chuyển tông Giáng Sinh: ${nextLabel}`);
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
        syncModeButtons();
      }
    } else if (upd.gesture === 'OPEN_PALM') {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, true);
      if (experience.getInteractiveMode() !== 'galaxy') {
        experience.setInteractiveMode('galaxy');
        syncModeButtons();
      }
    } else if (upd.gesture === 'PINCH') {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, false);
      if (lastStableGesture !== 'PINCH') {
        const idx = experience.focusNextPhoto();
        syncModeButtons();
        showToast(`Ảnh kỷ niệm ${idx + 1}/${experience.getPhotoCount()}`);
      }
    } else {
      experience.setHandOrbit(upd.smoothX, upd.smoothY, false);
    }

    lastStableGesture = upd.gesture;
  });

  const renderCodeLines = (lines: VisibleCodeLine[]): void => {
    const key = lines.map((l) => `${l.typedChars}:${l.active ? 1 : 0}`).join('|');
    if (key === lastCodeKey) return;
    lastCodeKey = key;

    const html = lines
      .map((line) => {
        if (line.typedChars === 0 && !line.active) return '';
        const shown = line.text.slice(0, line.typedChars);
        const cursor = line.active ? '<span class="noel-cursor" aria-hidden="true"></span>' : '';
        const activeClass = line.active ? ' is-active' : '';
        return `<div class="noel-code-line${activeClass}"><span class="noel-line-num">${line.lineNumber}</span><span>${highlightJsLine(shown)}${cursor}</span></div>`;
      })
      .join('');
    codeBody.innerHTML = html;
  };

  const startCamera = async (): Promise<void> => {
    if (handTracker.isActive()) {
      handTracker.stop();
      experience.setHandOrbit(0.5, 0.5, false);
      pipEl.hidden = true;
      camBtn.classList.remove('active');
      camBtn.textContent = '📷 Camera Tay';
      return;
    }

    camBtn.textContent = '⏳ Đang mở cam...';
    pipEl.hidden = false;
    gestureBadge.textContent = 'Đang mở webcam & nạp AI...';

    const result = await handTracker.start();
    if (disposed) return;

    if (result.ok) {
      camBtn.classList.add('active');
      camBtn.textContent = '✋ Tắt Camera';
      gestureBadge.textContent = 'Đưa tay vào khung hình';
      const camSuffix = result.cameraLabel ? ` • ${result.cameraLabel}` : '';
      showToast(`Đã bật nhận diện tay (${result.delegate}${camSuffix})`);
    } else {
      pipEl.hidden = true;
      camBtn.classList.remove('active');
      camBtn.textContent = '📷 Camera Tay';
      const detailSuffix = result.detail ? ` (${result.detail})` : '';
      if (result.reason === 'insecure_context') {
        showToast(
          `Camera cần HTTPS hoặc localhost${detailSuffix}. Dùng chuột/cảm ứng trên mạng LAN HTTP.`,
        );
      } else if (result.reason === 'no_camera') {
        showToast(`Không tìm thấy webcam trên thiết bị${detailSuffix}.`);
      } else if (result.reason === 'camera_busy') {
        showToast(
          `Webcam bị khóa hoặc đang bận${detailSuffix}. Mở edge://settings/content/camera chọn "HD Webcam" (tránh OBS Virtual Camera) hoặc bấm Fn+F6 trên laptop MSI rồi thử lại.`,
        );
      } else if (result.reason === 'permission_denied') {
        showToast(`Chưa cấp quyền Camera${detailSuffix}. Bật quyền Camera ở biểu tượng ổ khóa trên thanh địa chỉ.`);
      } else {
        showToast(`Không khởi tạo được MediaPipe${detailSuffix}. Bạn vẫn điều khiển đầy đủ bằng chuột.`);
      }
    }
  };

  const beginIntro = (): void => {
    introStarted = true;
    phase2Active = false;
    overlaysVisibleInPhase2 = false;
    entryEl.classList.add('hidden');
    codePanel.classList.remove('collapsed');
    greetingPanel.classList.remove('collapsed');
    bottomDock.classList.add('hidden');
    skipBtn.hidden = false;
    toggleOverlaysBtn.hidden = true;
    camBtn.hidden = false;
    uploadBtn.hidden = true;
    experience.setInteractiveMode('tree');
    experience.applyTimeline(timeline.start());
    void audio.unlockAndPlay();
    void startCamera();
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
        toText.textContent = `To: ${activeTo}`;
        greetingChanged = true;
      }
      if (!params.hasExplicitMsg && gallery.profile.default_msg) {
        activeMsg = gallery.profile.default_msg;
        entryTitle.textContent = activeMsg;
        msgText.textContent = activeMsg;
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
  entryBackBtn.addEventListener('click', () =>
    navigateTo('home', { u: activeSlug || undefined, to: activeTo }),
  );
  backBtn.addEventListener('click', () =>
    navigateTo('home', { u: activeSlug || undefined, to: activeTo }),
  );
  adminBtn.addEventListener('click', () => navigateTo('admin'));

  toggleOverlaysBtn.addEventListener('click', () => {
    overlaysVisibleInPhase2 = !overlaysVisibleInPhase2;
    codePanel.classList.toggle('collapsed', !overlaysVisibleInPhase2);
    greetingPanel.classList.toggle('collapsed', !overlaysVisibleInPhase2);
  });

  musicBtn.addEventListener('click', () => {
    const isMuted = audio.toggleMute();
    musicBtn.textContent = isMuted ? '🔇 Tắt nhạc' : '🔊 Nhạc';
  });

  skipBtn.addEventListener('click', () => {
    const snap = timeline.skip();
    renderCodeLines(snap.visibleLines);
    greetingPanel.style.opacity = String(snap.greetingOpacity);
    toText.style.opacity = String(snap.recipientOpacity);
    experience.applyTimeline(snap);
  });

  camBtn.addEventListener('click', () => {
    void startCamera();
  });

  uploadBtn.addEventListener('click', () => {
    photoInput.click();
  });

  photoInput.addEventListener('change', () => {
    if (!photoInput.files || photoInput.files.length === 0) return;
    void experience.addUserPhotos(photoInput.files).then((added) => {
      if (disposed) return;
      if (added > 0) {
        syncModeButtons();
        showToast(`Đã xem tạm ${added} ảnh trên trình duyệt (vào Quản lý 20 ảnh để lưu riêng)`);
      } else {
        showToast('Không đọc được file ảnh vừa chọn.');
      }
      photoInput.value = '';
    });
  });

  treeBtn.addEventListener('click', () => {
    experience.setHandOrbit(0.5, 0.5, false);
    experience.setInteractiveMode('tree');
    syncModeButtons();
  });

  galaxyBtn.addEventListener('click', () => {
    experience.setInteractiveMode('galaxy');
    syncModeButtons();
  });

  nextPhotoBtn.addEventListener('click', () => {
    const idx = experience.focusNextPhoto();
    syncModeButtons();
    showToast(`Ảnh kỷ niệm ${idx + 1}/${experience.getPhotoCount()}`);
  });

  paletteBtn.addEventListener('click', () => {
    const nextLabel = experience.nextChristmasMood();
    showToast(`Đang chuyển mượt sang tông: ${nextLabel}`);
  });

  replayBtn.addEventListener('click', () => {
    phase2Active = false;
    overlaysVisibleInPhase2 = false;
    lastCodeKey = '';
    skipBtn.hidden = false;
    toggleOverlaysBtn.hidden = true;
    camBtn.hidden = false;
    uploadBtn.hidden = true;
    bottomDock.classList.add('hidden');
    codePanel.classList.remove('collapsed');
    greetingPanel.classList.remove('collapsed');
    experience.setHandOrbit(0.5, 0.5, false);
    experience.setInteractiveMode('tree');
    const snap = timeline.replay();
    renderCodeLines(snap.visibleLines);
    greetingPanel.style.opacity = '0';
    toText.style.opacity = '0';
    experience.applyTimeline(snap);
    if (!handTracker.isActive()) {
      void startCamera();
    }
  });

  syncPaletteUi();

  let rafId = 0;
  let lastNow = performance.now();
  const animate = (now: number): void => {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const dtSec = Math.min(Math.max(0, (now - lastNow) / 1000), 0.1);
    lastNow = now;

    if (introStarted && !phase2Active) {
      const snap = timeline.update(dtSec);
      renderCodeLines(snap.visibleLines);
      greetingPanel.style.opacity = String(snap.greetingOpacity);
      toText.style.opacity = String(snap.recipientOpacity);
      experience.applyTimeline(snap);
    }

    experience.update(dtSec);
    syncPaletteUi();
  };
  rafId = requestAnimationFrame(animate);

  return {
    dispose(): void {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (toastTimer !== null) {
        window.clearTimeout(toastTimer);
      }
      handTracker.dispose();
      audio.dispose();
      experience.dispose();
      container.innerHTML = '';
    },
  };
}
