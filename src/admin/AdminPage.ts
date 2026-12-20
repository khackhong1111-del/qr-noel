import {
  deleteCloudPhoto,
  fetchCloudPhotos,
  getCurrentOwnerSession,
  isCloudConfigured,
  MAX_CLOUD_PHOTOS,
  signInOwner,
  signOutOwner,
  uploadCloudPhoto,
  type CloudPhoto,
  type OwnerSessionState,
} from '../cloud/supabaseClient.ts';
import type { MountedPage } from '../home/HomePage.ts';
import { navigateTo } from '../router.ts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function mountAdminPage(container: HTMLElement): MountedPage {
  let disposed = false;
  let busy = false;
  let photos: CloudPhoto[] = [];
  let session: OwnerSessionState = {
    signedIn: false,
    email: null,
    userId: null,
    isOwner: false,
  };
  let statusMsg = '';
  let statusIsError = false;

  const setStatus = (msg: string, isError = false): void => {
    statusMsg = msg;
    statusIsError = isError;
    const el = container.querySelector<HTMLDivElement>('#admin-status');
    if (el) {
      el.textContent = msg;
      el.classList.toggle('error', isError);
    }
  };

  const renderTopbar = (): string => `
    <header class="admin-topbar">
      <div class="admin-nav-group">
        <button id="admin-home-btn" class="admin-btn" type="button">← Về Cây QR 4 Mùa</button>
        <button id="admin-noel-btn" class="admin-btn admin-btn-gold" type="button">🎄 Xem /noel</button>
      </div>
      ${
        session.signedIn
          ? `<button id="admin-logout-btn" class="admin-btn" type="button">Đăng xuất</button>`
          : ''
      }
    </header>
  `;

  const bindTopbar = (): void => {
    container.querySelector('#admin-home-btn')?.addEventListener('click', () => navigateTo('home'));
    container.querySelector('#admin-noel-btn')?.addEventListener('click', () => navigateTo('noel'));
    container.querySelector('#admin-logout-btn')?.addEventListener('click', () => {
      void signOutOwner().then(() => {
        if (disposed) return;
        session = { signedIn: false, email: null, userId: null, isOwner: false };
        setStatus('Đã đăng xuất.');
        render();
      });
    });
  };

  const handleBatchUpload = async (fileList: FileList | File[]): Promise<void> => {
    if (busy || !session.isOwner) return;
    const images = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) {
      setStatus('Vui lòng chọn file ảnh (JPG, PNG, WebP).', true);
      return;
    }

    const remaining = Math.max(0, MAX_CLOUD_PHOTOS - photos.length);
    if (remaining === 0) {
      setStatus(`Đã đủ ${MAX_CLOUD_PHOTOS}/${MAX_CLOUD_PHOTOS} ảnh. Hãy xóa bớt trước khi tải thêm.`, true);
      return;
    }

    const captionInput = container.querySelector<HTMLInputElement>('#admin-caption-input');
    const baseCaption = captionInput?.value.trim().slice(0, 60) ?? '';
    const batch = images.slice(0, remaining);
    const skipped = images.length - batch.length;

    busy = true;
    render();
    let uploadedCount = 0;

    for (let i = 0; i < batch.length; i += 1) {
      if (disposed) return;
      setStatus(`Đang nén & tải ảnh ${i + 1}/${batch.length}...`);
      try {
        const created = await uploadCloudPhoto(batch[i], baseCaption);
        photos.push(created);
        uploadedCount += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi tải ảnh.';
        busy = false;
        setStatus(`Đã tải ${uploadedCount}/${batch.length} ảnh — lỗi: ${msg}`, true);
        render();
        return;
      }
    }

    busy = false;
    const extraNote = skipped > 0 ? ` (bỏ qua ${skipped} ảnh vì chạm trần 20 ảnh)` : '';
    setStatus(`Đã tải lên thành công ${uploadedCount} ảnh${extraNote}!`);
    if (captionInput) captionInput.value = '';
    render();
  };

  const render = (): void => {
    if (disposed) return;

    if (!isCloudConfigured()) {
      container.innerHTML = `
        <div class="admin-page">
          <div class="admin-shell">
            ${renderTopbar()}
            <section class="admin-card">
              <h1 class="admin-title">🔐 Quản lý 20 ảnh Giáng Sinh (Supabase Free)</h1>
              <p class="admin-subtitle">
                Chưa phát hiện biến môi trường <code>VITE_SUPABASE_URL</code> và <code>VITE_SUPABASE_ANON_KEY</code>.
                Hiện tại trang <code>/noel</code> vẫn chạy bình thường với 8 ảnh minh họa Giáng Sinh.
              </p>
              <ol class="admin-steps">
                <li>Tạo 1 dự án miễn phí tại <code>https://supabase.com</code> (region Singapore).</li>
                <li>Mở <strong>SQL Editor</strong>, dán toàn bộ file <code>supabase/schema.sql</code> rồi bấm <strong>Run</strong>.</li>
                <li>Tắt tự đăng ký công khai và tạo duy nhất <strong>1 tài khoản chủ</strong> trong <strong>Authentication → Users</strong>, rồi chạy lệnh <code>INSERT INTO public.app_owner</code> trong schema.</li>
                <li>Thêm <code>VITE_SUPABASE_URL</code> &amp; <code>VITE_SUPABASE_ANON_KEY</code> vào file <code>.env.local</code> (chạy máy nhà) và vào <strong>GitHub Secrets</strong> (chạy 24/7 trên GitHub Pages).</li>
              </ol>
            </section>
          </div>
        </div>
      `;
      bindTopbar();
      return;
    }

    if (!session.signedIn) {
      container.innerHTML = `
        <div class="admin-page">
          <div class="admin-shell">
            ${renderTopbar()}
            <section class="admin-card">
              <h1 class="admin-title">🔐 Đăng nhập tài khoản chủ</h1>
              <p class="admin-subtitle">
                Chỉ duy nhất 1 tài khoản chủ sở hữu được phép thêm hoặc xóa tối đa ${MAX_CLOUD_PHOTOS} ảnh kỷ niệm hiển thị chung trên trang <code>/noel</code>.
              </p>
              <form id="admin-login-form" class="admin-form">
                <label class="admin-field">
                  <span>Email chủ sở hữu</span>
                  <input id="admin-email" class="admin-input" type="email" required autocomplete="username" placeholder="owner@example.com" />
                </label>
                <label class="admin-field">
                  <span>Mật khẩu</span>
                  <input id="admin-password" class="admin-input" type="password" required autocomplete="current-password" placeholder="••••••••" />
                </label>
                <button class="admin-btn admin-btn-gold" type="submit" ${busy ? 'disabled' : ''}>
                  ${busy ? 'Đang đăng nhập...' : 'Đăng nhập tài khoản chủ'}
                </button>
                <div id="admin-status" class="admin-status${statusIsError ? ' error' : ''}">${escapeHtml(statusMsg)}</div>
              </form>
            </section>
          </div>
        </div>
      `;
      bindTopbar();

      const form = container.querySelector<HTMLFormElement>('#admin-login-form');
      form?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (busy) return;
        const email = container.querySelector<HTMLInputElement>('#admin-email')?.value ?? '';
        const password = container.querySelector<HTMLInputElement>('#admin-password')?.value ?? '';
        busy = true;
        setStatus('Đang xác thực...');
        void signInOwner(email, password).then(async (res) => {
          if (disposed) return;
          if (!res.ok) {
            busy = false;
            setStatus(res.error, true);
            render();
            return;
          }
          session = {
            signedIn: true,
            email: res.email,
            userId: null,
            isOwner: res.isOwner,
          };
          if (res.isOwner) {
            photos = await fetchCloudPhotos();
            setStatus(`Xin chào ${res.email}!`);
          } else {
            setStatus('Tài khoản này chưa được cấp quyền chủ sở hữu trong bảng app_owner.', true);
          }
          busy = false;
          render();
        });
      });
      return;
    }

    if (!session.isOwner) {
      container.innerHTML = `
        <div class="admin-page">
          <div class="admin-shell">
            ${renderTopbar()}
            <section class="admin-card">
              <h1 class="admin-title">⛔ Không có quyền quản trị</h1>
              <p class="admin-subtitle">
                Tài khoản <strong>${escapeHtml(session.email ?? '')}</strong> đã đăng nhập nhưng không phải chủ sở hữu duy nhất được đăng ký trong <code>public.app_owner</code>.
              </p>
              <button id="admin-switch-btn" class="admin-btn admin-btn-gold" type="button">Đăng xuất &amp; đổi tài khoản</button>
            </section>
          </div>
        </div>
      `;
      bindTopbar();
      container.querySelector('#admin-switch-btn')?.addEventListener('click', () => {
        void signOutOwner().then(() => {
          if (disposed) return;
          session = { signedIn: false, email: null, userId: null, isOwner: false };
          setStatus('');
          render();
        });
      });
      return;
    }

    const isFull = photos.length >= MAX_CLOUD_PHOTOS;
    const gridHtml =
      photos.length === 0
        ? `<div class="admin-empty">Chưa có ảnh nào trên Cloud. Tải tối đa ${MAX_CLOUD_PHOTOS} ảnh để tất cả thiết bị xem chung trên <code>/noel</code>!</div>`
        : `<div class="admin-grid">${photos
            .map(
              (p, idx) => `
              <article class="admin-photo-tile">
                <div class="admin-photo-thumb">
                  <img src="${escapeHtml(p.public_url)}" alt="${escapeHtml(p.caption || `Ảnh ${idx + 1}`)}" loading="lazy" />
                  <span class="admin-photo-index">#${idx + 1}</span>
                </div>
                <div class="admin-photo-caption" title="${escapeHtml(p.caption)}">
                  ${escapeHtml(p.caption || 'Kỷ niệm Giáng Sinh')}
                </div>
                <button class="admin-btn admin-btn-danger" type="button" data-delete-id="${escapeHtml(p.id)}" ${busy ? 'disabled' : ''}>
                  Xóa ảnh
                </button>
              </article>
            `,
            )
            .join('')}</div>`;

    container.innerHTML = `
      <div class="admin-page">
        <div class="admin-shell">
          ${renderTopbar()}
          <section class="admin-card">
            <div class="admin-header-row">
              <div>
                <h1 class="admin-title">📸 Kho ảnh Giáng Sinh dùng chung</h1>
                <p class="admin-subtitle" style="margin-bottom:0">
                  Chủ sở hữu: <strong>${escapeHtml(session.email ?? '')}</strong> • Tự động đồng bộ tới mọi máy mở <code>/noel</code>.
                </p>
              </div>
              <span class="admin-quota${isFull ? ' full' : ''}">
                ${photos.length} / ${MAX_CLOUD_PHOTOS} ảnh
              </span>
            </div>

            <div class="admin-upload-row">
              <input
                id="admin-caption-input"
                class="admin-input"
                type="text"
                maxlength="60"
                style="flex:1; min-width:200px"
                placeholder="Chú thích ngắn (tùy chọn, tối đa 60 ký tự)"
                ${isFull || busy ? 'disabled' : ''}
              />
              <button id="admin-pick-btn" class="admin-btn admin-btn-gold" type="button" ${isFull || busy ? 'disabled' : ''}>
                ${isFull ? 'Đã đủ 20/20 ảnh' : '＋ Tải ảnh lên'}
              </button>
              <input id="admin-file-input" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden />
            </div>

            <div id="admin-dropzone" class="admin-dropzone${isFull || busy ? ' disabled' : ''}">
              ${
                isFull
                  ? `Đã đạt trần tối đa ${MAX_CLOUD_PHOTOS} ảnh. Xóa bớt ảnh cũ bên dưới để tải ảnh mới.`
                  : `Kéo thả ảnh vào đây hoặc bấm "＋ Tải ảnh lên" (còn ${MAX_CLOUD_PHOTOS - photos.length} chỗ trống • tự nén vuông 900×900 JPG)`
              }
            </div>

            <div id="admin-status" class="admin-status${statusIsError ? ' error' : ''}" style="margin-top:12px">
              ${escapeHtml(statusMsg)}
            </div>

            ${gridHtml}
          </section>
        </div>
      </div>
    `;
    bindTopbar();

    const pickBtn = container.querySelector<HTMLButtonElement>('#admin-pick-btn');
    const fileInput = container.querySelector<HTMLInputElement>('#admin-file-input');
    const dropzone = container.querySelector<HTMLDivElement>('#admin-dropzone');

    pickBtn?.addEventListener('click', () => {
      if (!isFull && !busy) fileInput?.click();
    });

    fileInput?.addEventListener('change', () => {
      if (fileInput.files && fileInput.files.length > 0) {
        void handleBatchUpload(fileInput.files);
      }
      fileInput.value = '';
    });

    if (dropzone && !isFull && !busy) {
      dropzone.addEventListener('click', () => fileInput?.click());
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      });
      dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('dragover');
      });
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
          void handleBatchUpload(e.dataTransfer.files);
        }
      });
    }

    container.querySelectorAll<HTMLButtonElement>('button[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.deleteId;
        const target = photos.find((p) => p.id === id);
        if (!target || busy) return;
        if (!window.confirm('Xóa ảnh này khỏi kho dùng chung trên /noel?')) return;
        busy = true;
        setStatus('Đang xóa ảnh...');
        void deleteCloudPhoto(target)
          .then(() => {
            if (disposed) return;
            photos = photos.filter((p) => p.id !== target.id);
            busy = false;
            setStatus(`Đã xóa ảnh (còn ${photos.length}/${MAX_CLOUD_PHOTOS} ảnh).`);
            render();
          })
          .catch((err) => {
            if (disposed) return;
            busy = false;
            setStatus(err instanceof Error ? err.message : 'Xóa ảnh thất bại.', true);
            render();
          });
      });
    });
  };

  // Initial load
  container.innerHTML = `<div class="admin-page"><div class="admin-shell"><div class="admin-card"><p class="admin-subtitle" style="margin:0">Đang kiểm tra trạng thái đăng nhập...</p></div></div></div>`;
  void (async () => {
    if (!isCloudConfigured()) {
      render();
      return;
    }
    try {
      session = await getCurrentOwnerSession();
      if (session.isOwner) {
        photos = await fetchCloudPhotos();
      }
    } catch {
      setStatus('Không kết nối được tới Supabase.', true);
    }
    render();
  })();

  return {
    dispose(): void {
      disposed = true;
      container.innerHTML = '';
    },
  };
}
