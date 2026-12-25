import { SeasonalMusicController, type MusicStatus } from '../audio/SeasonalMusicController.ts';
import {
  fetchActivePublicSlugs,
  fetchPublicGallery,
  getCurrentUserSession,
  type UserProfile,
} from '../cloud/supabaseClient.ts';
import { fetchPhotoManifest } from '../noel/PhotoGalaxy.ts';
import { generateQrMatrix } from '../qr/qrGenerator.ts';
import {
  buildHomeAbsoluteUrl,
  buildNoelAbsoluteUrl,
  DEFAULT_NOEL_TO,
  navigateTo,
  type NoelRouteParams,
} from '../router.ts';
import { SEASON_CONFIGS, SEASON_ORDER, type SeasonId } from '../seasons/seasonConfigs.ts';
import { VoxelTreeScene } from '../scene/VoxelTreeScene.ts';

const CYCLE_DURATION_MS = 5000;

function requireChild<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const el = root.querySelector(selector);
  if (!el) {
    throw new Error(`Missing required DOM element: ${selector}`);
  }
  return el as T;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export interface MountedPage {
  dispose(): void;
}

export function mountHomePage(container: HTMLElement, routeParams: NoelRouteParams): MountedPage {
  let activeSlug = routeParams.u;
  const cleanInitial =
    routeParams.hasExplicitTo && routeParams.to !== DEFAULT_NOEL_TO
      ? routeParams.to.slice(0, 28)
      : '';

  container.innerHTML = `
    <div id="app">
      <div class="bg-orb bg-orb-a" aria-hidden="true"></div>
      <div class="bg-orb bg-orb-b" aria-hidden="true"></div>

      <canvas id="scene-canvas" aria-label="Mô hình cây Voxel 3D biến đổi thành mã QR theo mùa"></canvas>

      <header class="ui-chrome top-dock" aria-label="4 mùa tự động chuyển đổi">
        <div class="glass-dock season-bar">
          <div class="season-pills" role="tablist" aria-label="4 mùa trong năm">
            <button class="season-pill active" type="button" role="tab" aria-selected="true" data-season="spring">
              <span class="pill-label">🌸 Xuân</span>
              <span class="pill-progress" aria-hidden="true"></span>
            </button>
            <button class="season-pill" type="button" role="tab" aria-selected="false" data-season="summer">
              <span class="pill-label">🌳 Hạ</span>
              <span class="pill-progress" aria-hidden="true"></span>
            </button>
            <button class="season-pill" type="button" role="tab" aria-selected="false" data-season="autumn">
              <span class="pill-label">🍁 Thu</span>
              <span class="pill-progress" aria-hidden="true"></span>
            </button>
            <button class="season-pill" type="button" role="tab" aria-selected="false" data-season="winter">
              <span class="pill-label">🎄 Đông</span>
              <span class="pill-progress" aria-hidden="true"></span>
            </button>
          </div>
        </div>

        <div id="status-caption" class="status-caption" aria-live="polite">
          Hoa Anh Đào Cổ Thụ • Tự động chuyển mùa 5s • Chạm cây để quét QR
        </div>
      </header>

      <footer class="ui-chrome bottom-dock" aria-label="Thao tác xem QR và xuất ảnh">
        <div class="glass-dock control-bar">
          <select
            id="account-select"
            class="account-select"
            aria-label="Chọn tài khoản cho mã QR"
            hidden
          ></select>
          <input
            id="recipient-input"
            class="recipient-input"
            type="text"
            maxlength="28"
            placeholder="Tên người nhận (vd: My Love)"
            aria-label="Tên người nhận trên trang /noel"
            value="${escapeAttr(cleanInitial)}"
          />
          <button id="open-noel-btn" class="btn btn-festive" type="button">
            🎁 Mở trang đích /noel
          </button>
          <button id="open-admin-btn" class="btn btn-secondary" type="button">
            🔐 Quản lý ảnh
          </button>
          <button id="toggle-view-btn" class="btn btn-primary" type="button">
            Xem QR
          </button>
          <button
            id="music-toggle-btn"
            class="btn btn-secondary btn-music"
            type="button"
            title="Bật/tắt nhạc nền 4 mùa (Phím tắt: M)"
            aria-pressed="false"
          >
            🎵 Bật nhạc
          </button>
          <button id="export-png-btn" class="btn btn-secondary" type="button">
            Tải ảnh PNG
          </button>
          <button id="hide-ui-btn" class="btn btn-ghost" type="button" title="Phím tắt: H">
            Ẩn UI
          </button>
        </div>
      </footer>

      <button
        id="restore-ui-btn"
        class="restore-ui-btn"
        type="button"
        aria-label="Hiện lại giao diện"
        title="Hiện UI (H / Esc)"
        hidden
      >
        Hiện UI
      </button>
    </div>
  `;

  const appEl = requireChild<HTMLDivElement>(container, '#app');
  const canvas = requireChild<HTMLCanvasElement>(container, '#scene-canvas');
  const statusCaption = requireChild<HTMLDivElement>(container, '#status-caption');
  const accountSelect = requireChild<HTMLSelectElement>(container, '#account-select');
  const recipientInput = requireChild<HTMLInputElement>(container, '#recipient-input');
  const openNoelBtn = requireChild<HTMLButtonElement>(container, '#open-noel-btn');
  const openAdminBtn = requireChild<HTMLButtonElement>(container, '#open-admin-btn');
  const toggleViewBtn = requireChild<HTMLButtonElement>(container, '#toggle-view-btn');
  const musicBtn = requireChild<HTMLButtonElement>(container, '#music-toggle-btn');
  const exportPngBtn = requireChild<HTMLButtonElement>(container, '#export-png-btn');
  const hideUiBtn = requireChild<HTMLButtonElement>(container, '#hide-ui-btn');
  const restoreUiBtn = requireChild<HTMLButtonElement>(container, '#restore-ui-btn');

  const seasonButtons = Array.from(
    container.querySelectorAll<HTMLButtonElement>('.season-pill[data-season]'),
  );
  const progressBars = new Map<SeasonId, HTMLSpanElement>();
  for (const btn of seasonButtons) {
    const season = btn.dataset.season as SeasonId;
    const bar = btn.querySelector<HTMLSpanElement>('.pill-progress');
    if (bar) {
      progressBars.set(season, bar);
    }
  }

  let activeSeason: SeasonId = 'spring';
  let cycleElapsedMs = 0;
  let uiHidden = true;
  let currentRecipient = cleanInitial;
  let publicProfiles: UserProfile[] = [];
  let debounceTimer: number | null = null;
  let disposed = false;

  const syncMusicButton = (status: MusicStatus): void => {
    if (status === 'playing') {
      musicBtn.textContent = '🔊 Nhạc 4 Mùa';
      musicBtn.classList.add('is-playing');
      musicBtn.setAttribute('aria-pressed', 'true');
    } else if (status === 'muted') {
      musicBtn.textContent = '🔇 Tắt nhạc';
      musicBtn.classList.remove('is-playing');
      musicBtn.setAttribute('aria-pressed', 'false');
    } else {
      musicBtn.textContent = '🎵 Bật nhạc';
      musicBtn.classList.remove('is-playing');
      musicBtn.setAttribute('aria-pressed', 'false');
    }
  };

  const music = new SeasonalMusicController(activeSeason, syncMusicButton);
  let autoUnlockAttached = false;

  const onFirstGesturePointerDown = (e: PointerEvent): void => {
    if (disposed || music.getStatus() !== 'idle') {
      detachAutoUnlock();
      return;
    }
    const target = e.target;
    if (target instanceof Node && musicBtn.contains(target)) {
      detachAutoUnlock();
      return;
    }
    detachAutoUnlock();
    void music.unlockAndPlay();
  };

  const onFirstGestureKeyDown = (e: KeyboardEvent): void => {
    if (disposed || music.getStatus() !== 'idle') {
      detachAutoUnlock();
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      detachAutoUnlock();
      return;
    }
    detachAutoUnlock();
    void music.unlockAndPlay();
  };

  function detachAutoUnlock(): void {
    if (!autoUnlockAttached) return;
    autoUnlockAttached = false;
    window.removeEventListener('pointerdown', onFirstGesturePointerDown, true);
    window.removeEventListener('keydown', onFirstGestureKeyDown, true);
  }

  autoUnlockAttached = true;
  window.addEventListener('pointerdown', onFirstGesturePointerDown, true);
  window.addEventListener('keydown', onFirstGestureKeyDown, true);

  void fetchPhotoManifest().then((manifest) => {
    if (disposed || !manifest.homeMusic) return;
    music.setCustomMusicUrl(manifest.homeMusic);
  });

  void music.tryAutoPlay();

  const buildCurrentQrUrl = (): string =>
    buildNoelAbsoluteUrl({
      u: activeSlug || undefined,
      to: currentRecipient || undefined,
    });

  const initialQr = generateQrMatrix(buildCurrentQrUrl());
  const scene = new VoxelTreeScene(canvas, initialQr, activeSeason, {
    onStateChange: () => {
      syncUiState();
    },
  });

  function setUiHidden(hidden: boolean): void {
    uiHidden = hidden;
    appEl.classList.toggle('ui-hidden', hidden);
    restoreUiBtn.hidden = !hidden;
  }

  function selectSeason(season: SeasonId, resetTimer = true): void {
    activeSeason = season;
    scene.setSeason(season);
    music.setSeason(season);
    if (resetTimer) {
      cycleElapsedMs = 0;
    }
    syncUiState();
  }

  function advanceSeason(): void {
    const idx = SEASON_ORDER.indexOf(activeSeason);
    const next = SEASON_ORDER[(idx + 1) % SEASON_ORDER.length];
    selectSeason(next, true);
  }

  function syncUiState(): void {
    const state = scene.getState();
    const cfg = SEASON_CONFIGS[activeSeason];
    document.documentElement.style.setProperty('--accent', cfg.accentColor);

    for (const btn of seasonButtons) {
      const s = btn.dataset.season as SeasonId;
      const isActive = s === activeSeason;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    }

    toggleViewBtn.textContent = state.viewMode === 'qr' ? 'Xem Cây 3D' : 'Xem QR';

    const userBadge = activeSlug ? ` • Bộ ảnh @${activeSlug}` : '';
    if (state.viewMode === 'qr' || state.qrRevealFactor > 0.35) {
      statusCaption.textContent = `Mã QR Mùa ${cfg.label}${userBadge} • Quét mở trang quà tặng /noel`;
    } else {
      statusCaption.textContent = `${cfg.speciesName}${userBadge} • Tự động chuyển mùa 5s • Chạm cây để quét QR`;
    }
  }

  function updateProgressBars(): void {
    const progress = Math.max(0, Math.min(1, cycleElapsedMs / CYCLE_DURATION_MS));
    for (const season of SEASON_ORDER) {
      const bar = progressBars.get(season);
      if (!bar) continue;
      bar.style.transform = `scaleX(${season === activeSeason ? progress : 0})`;
    }
  }

  function syncRecipientPlaceholder(): void {
    const matched = activeSlug
      ? publicProfiles.find((p) => p.slug === activeSlug)
      : publicProfiles.find((p) => p.role === 'owner');
    const hint = matched?.default_to?.trim();
    recipientInput.placeholder = hint
      ? `Tên người nhận (vd: ${hint})`
      : 'Tên người nhận (vd: My Love)';
  }

  function applyActiveSlug(nextSlug: string, syncUrl = true): void {
    activeSlug = nextSlug;
    document.title = activeSlug
      ? `Cây Voxel QR 4 Mùa — @${activeSlug}`
      : 'Cây Voxel QR 4 Mùa — 3D Orthographic Illusion';
    scene.updateQr(generateQrMatrix(buildCurrentQrUrl()));
    syncRecipientPlaceholder();
    syncUiState();
    if (syncUrl) {
      try {
        window.history.replaceState(null, '', buildHomeAbsoluteUrl(activeSlug || undefined));
      } catch {
        // Ignore History API errors on restricted origins
      }
    }
  }

  // Load active public accounts for dynamic multi-account QR selection
  void (async () => {
    const [profiles, session] = await Promise.all([
      fetchActivePublicSlugs(),
      activeSlug ? Promise.resolve(null) : getCurrentUserSession(),
    ]);
    if (disposed) return;

    publicProfiles = profiles;
    if (profiles.length > 0) {
      accountSelect.innerHTML = profiles
        .map((p) => {
          const suffix = p.display_name ? ` — ${p.display_name}` : '';
          const roleTag = p.role === 'owner' ? ' (Chủ)' : '';
          return `<option value="${escapeAttr(p.slug)}">@${escapeAttr(p.slug)}${escapeAttr(suffix)}${roleTag}</option>`;
        })
        .join('');
      accountSelect.hidden = false;

      if (!activeSlug && session?.signedIn && session.profile?.slug) {
        const hasMatch = profiles.some((p) => p.slug === session.profile!.slug);
        if (hasMatch) {
          accountSelect.value = session.profile.slug;
        }
        applyActiveSlug(session.profile.slug, true);
      } else if (activeSlug && profiles.some((p) => p.slug === activeSlug)) {
        accountSelect.value = activeSlug;
        syncRecipientPlaceholder();
      } else {
        accountSelect.value = profiles[0].slug;
        syncRecipientPlaceholder();
      }
    } else if (activeSlug && !currentRecipient) {
      const gallery = await fetchPublicGallery(activeSlug);
      if (disposed || !gallery.profile?.default_to) return;
      recipientInput.placeholder = `Tên người nhận (vd: ${gallery.profile.default_to})`;
    }
  })();

  accountSelect.addEventListener('change', () => {
    applyActiveSlug(accountSelect.value, true);
  });

  for (const btn of seasonButtons) {
    btn.addEventListener('click', () => {
      const s = btn.dataset.season as SeasonId | undefined;
      if (s) {
        selectSeason(s, true);
      }
    });
  }

  recipientInput.addEventListener('input', () => {
    currentRecipient = recipientInput.value.trim().slice(0, 28);
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      if (disposed) return;
      scene.updateQr(generateQrMatrix(buildCurrentQrUrl()));
    }, 220);
  });

  openNoelBtn.addEventListener('click', () => {
    navigateTo('noel', {
      u: activeSlug || undefined,
      to: currentRecipient || undefined,
    });
  });

  openAdminBtn.addEventListener('click', () => {
    navigateTo('admin');
  });

  toggleViewBtn.addEventListener('click', () => {
    scene.toggleViewMode();
  });

  musicBtn.addEventListener('click', () => {
    detachAutoUnlock();
    void music.toggle();
  });

  exportPngBtn.addEventListener('click', () => {
    scene.exportPng();
  });

  hideUiBtn.addEventListener('click', () => {
    setUiHidden(true);
  });
  restoreUiBtn.addEventListener('click', () => {
    setUiHidden(false);
  });

  const onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }
    if (e.key === 'h' || e.key === 'H') {
      setUiHidden(!uiHidden);
    } else if (e.key === 'm' || e.key === 'M') {
      detachAutoUnlock();
      void music.toggle();
    } else if (e.key === 'Escape' && uiHidden) {
      setUiHidden(false);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  syncUiState();
  setUiHidden(true);
  updateProgressBars();

  let rafId = 0;
  let lastNow = performance.now();
  const animate = (now: number): void => {
    if (disposed || document.hidden) return;
    rafId = requestAnimationFrame(animate);
    const dtMs = Math.min(Math.max(0, now - lastNow), 100);
    lastNow = now;

    scene.update(dtMs / 1000);

    cycleElapsedMs += dtMs;
    if (cycleElapsedMs >= CYCLE_DURATION_MS) {
      cycleElapsedMs -= CYCLE_DURATION_MS;
      advanceSeason();
    }

    updateProgressBars();
  };

  const onVisibilityChange = (): void => {
    if (disposed) return;
    if (document.hidden) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else {
      lastNow = performance.now();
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
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      detachAutoUnlock();
      music.dispose();
      window.removeEventListener('keydown', onKeyDown);
      scene.dispose();
      container.innerHTML = '';
    },
  };
}
