import {
  createMyProfile,
  deleteCloudPhoto,
  fetchAllUsersForOwner,
  fetchMyPhotos,
  fetchPhotosByOwnerId,
  getCurrentUserSession,
  isCloudConfigured,
  isSupportedMediaFile,
  isVideoMediaUrl,
  MAX_PHOTOS_PER_USER,
  replaceMyPhotoMedia,
  setUserActiveStatus,
  signInUser,
  signOutUser,
  updateCloudPhotoWish,
  updateMyProfile,
  uploadMyPhoto,
  type CloudPhoto,
  type OwnerUserSummary,
  type UserSessionState,
} from '../cloud/supabaseClient.ts';
import type { MountedPage } from '../home/HomePage.ts';
import {
  buildHomeAbsoluteUrl,
  buildNoelAbsoluteUrl,
  navigateTo,
  sanitizeUserSlug,
} from '../router.ts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function suggestSlugFromEmail(email: string | null): string {
  if (!email) return 'ban-noel';
  const prefix = email.split('@')[0] || 'ban-noel';
  return sanitizeUserSlug(prefix) || 'ban-noel';
}

export function mountAdminPage(container: HTMLElement): MountedPage {
  let disposed = false;
  let busy = false;
  let myPhotos: CloudPhoto[] = [];
  let allUsers: OwnerUserSummary[] = [];
  let moderatingUser: OwnerUserSummary | null = null;
  let moderatingPhotos: CloudPhoto[] = [];
  let editingPhotoId: string | null = null;
  let replacingPhotoId: string | null = null;
  let session: UserSessionState = {
    signedIn: false,
    email: null,
    userId: null,
    profile: null,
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

  const copyText = (text: string, label: string): void => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(
        () => setStatus(`Đã sao chép ${label}!`),
        () => setStatus(`Copy thủ công link: ${text}`),
      );
    } else {
      setStatus(`Copy thủ công link: ${text}`);
    }
  };

  const refreshOwnerUsers = async (): Promise<void> => {
    if (session.profile?.role !== 'owner') return;
    try {
      allUsers = await fetchAllUsersForOwner();
      if (moderatingUser) {
        moderatingUser =
          allUsers.find((u) => u.profile.user_id === moderatingUser?.profile.user_id) ?? null;
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Không tải được danh sách người dùng.', true);
    }
  };

  const renderTopbar = (): string => {
    const slug = session.profile?.slug;
    return `
      <header class="admin-topbar">
        <div class="admin-nav-group">
          <button id="admin-home-btn" class="admin-btn" type="button">← Về Cây QR</button>
          <button id="admin-noel-btn" class="admin-btn admin-btn-gold" type="button">
            🎄 Xem /noel${slug ? ` (@${escapeHtml(slug)})` : ''}
          </button>
        </div>
        ${
          session.signedIn
            ? `<button id="admin-logout-btn" class="admin-btn" type="button">Đăng xuất</button>`
            : ''
        }
      </header>
    `;
  };

  const bindTopbar = (): void => {
    const slug = session.profile?.slug;
    container
      .querySelector('#admin-home-btn')
      ?.addEventListener('click', () => navigateTo('home', slug ? { u: slug } : undefined));
    container
      .querySelector('#admin-noel-btn')
      ?.addEventListener('click', () => navigateTo('noel', slug ? { u: slug } : undefined));
    container.querySelector('#admin-logout-btn')?.addEventListener('click', () => {
      void signOutUser().then(() => {
        if (disposed) return;
        session = { signedIn: false, email: null, userId: null, profile: null };
        myPhotos = [];
        allUsers = [];
        moderatingUser = null;
        moderatingPhotos = [];
        setStatus('Đã đăng xuất.');
        render();
      });
    });
  };

  const handleBatchUpload = async (fileList: FileList | File[]): Promise<void> => {
    if (busy || !session.profile || !session.profile.is_active) return;
    const mediaFiles = Array.from(fileList).filter((f) => isSupportedMediaFile(f));
    if (mediaFiles.length === 0) {
      setStatus('Vui lòng chọn ảnh (JPG, PNG, WebP) hoặc video (MP4, WebM, MOV ≤ 15 MB).', true);
      return;
    }

    const maxLimit = session.profile.max_photos || MAX_PHOTOS_PER_USER;
    const remaining = Math.max(0, maxLimit - myPhotos.length);
    if (remaining === 0) {
      setStatus(`Đã đủ ${maxLimit}/${maxLimit} mục. Xóa bớt hoặc bấm "Thay" để đổi sang video/ảnh mới.`, true);
      return;
    }

    const captionInput = container.querySelector<HTMLInputElement>('#admin-caption-input');
    const wishInput = container.querySelector<HTMLTextAreaElement>('#admin-wish-input');
    const baseCaption = captionInput?.value.trim().slice(0, 60) ?? '';
    const baseWish = wishInput?.value.trim().slice(0, 240) ?? '';
    const batch = mediaFiles.slice(0, remaining);
    const skipped = mediaFiles.length - batch.length;

    busy = true;
    render();
    let uploadedCount = 0;

    for (let i = 0; i < batch.length; i += 1) {
      if (disposed) return;
      setStatus(`Đang xử lý & tải ${i + 1}/${batch.length}...`);
      try {
        const created = await uploadMyPhoto(batch[i], baseCaption, baseWish);
        myPhotos.push(created);
        uploadedCount += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi tải file.';
        busy = false;
        await refreshOwnerUsers();
        setStatus(`Đã tải ${uploadedCount}/${batch.length} mục — lỗi: ${msg}`, true);
        render();
        return;
      }
    }

    busy = false;
    await refreshOwnerUsers();
    const extraNote = skipped > 0 ? ` (bỏ qua ${skipped} mục vì chạm trần ${maxLimit})` : '';
    setStatus(`Đã tải thành công ${uploadedCount} ảnh/video${extraNote}!`);
    render();
  };

  const renderPhotoGrid = (photos: CloudPhoto[], attrName: string, allowReplace = false): string => {
    if (photos.length === 0) {
      return `<div class="admin-empty">Chưa có ảnh hoặc video nào trong bộ này.</div>`;
    }
    return `<div class="admin-grid">${photos
      .map((p, idx) => {
        const isEditing = editingPhotoId === p.id;
        const isVideo = isVideoMediaUrl(p.public_url);
        const mediaHtml = isVideo
          ? `<video src="${escapeHtml(p.public_url)}" muted loop playsinline preload="metadata"></video><span class="admin-media-badge">VIDEO</span>`
          : `<img src="${escapeHtml(p.public_url)}" alt="${escapeHtml(p.caption || `Ảnh ${idx + 1}`)}" loading="lazy" />`;
        return `
        <article class="admin-photo-tile">
          <div class="admin-photo-thumb">
            ${mediaHtml}
            <span class="admin-photo-index">#${idx + 1}</span>
          </div>
          ${
            isEditing
              ? `
            <form class="admin-photo-edit-form" data-edit-form="${escapeHtml(p.id)}">
              <input
                class="admin-input admin-input-sm"
                type="text"
                name="caption"
                maxlength="60"
                value="${escapeHtml(p.caption)}"
                placeholder="Tiêu đề ngắn"
                ${busy ? 'disabled' : ''}
              />
              <textarea
                class="admin-input admin-textarea"
                name="wish"
                maxlength="240"
                placeholder="Lời chúc mở khóa khi tạo ống nhòm..."
                ${busy ? 'disabled' : ''}
              >${escapeHtml(p.wish)}</textarea>
              <div class="admin-photo-actions">
                <button class="admin-btn admin-btn-gold admin-btn-sm" type="submit" ${busy ? 'disabled' : ''}>Lưu</button>
                <button class="admin-btn admin-btn-sm" type="button" data-edit-cancel="1" ${busy ? 'disabled' : ''}>Hủy</button>
              </div>
            </form>
          `
              : `
            <div class="admin-photo-caption" title="${escapeHtml(p.caption)}">
              ${escapeHtml(p.caption || 'Kỷ niệm Giáng Sinh')}
            </div>
            <div class="admin-photo-wish${p.wish ? '' : ' empty'}" title="${escapeHtml(p.wish)}">
              ${escapeHtml(p.wish || 'Chưa có lời chúc riêng')}
            </div>
            <div class="admin-photo-actions">
              <button class="admin-btn admin-btn-sm" type="button" data-edit-id="${escapeHtml(p.id)}" ${busy ? 'disabled' : ''}>
                ✏️ Tiêu đề &amp; lời chúc
              </button>
              ${
                allowReplace
                  ? `<button class="admin-btn admin-btn-sm" type="button" data-replace-id="${escapeHtml(p.id)}" ${busy ? 'disabled' : ''}>🔄 Thay</button>`
                  : ''
              }
              <button class="admin-btn admin-btn-danger admin-btn-sm" type="button" ${attrName}="${escapeHtml(p.id)}" ${busy ? 'disabled' : ''}>
                Xóa
              </button>
            </div>
          `
          }
        </article>
      `;
      })
      .join('')}</div>`;
  };

  const renderOwnerSection = (): string => {
    if (session.profile?.role !== 'owner') return '';

    const rows = allUsers
      .map((u) => {
        const isSelf = u.profile.user_id === session.userId;
        const roleBadge =
          u.profile.role === 'owner'
            ? `<span class="admin-role-badge owner">Chủ tổng</span>`
            : `<span class="admin-role-badge">Thành viên</span>`;
        const lockBadge = u.profile.is_active
          ? ''
          : `<span class="admin-role-badge locked">Đã khóa</span>`;
        return `
          <div class="admin-user-row${u.profile.is_active ? '' : ' inactive'}">
            <div class="admin-user-meta">
              <strong>@${escapeHtml(u.profile.slug)}</strong>
              <span>${escapeHtml(u.profile.display_name || '')}</span>
              ${roleBadge}${lockBadge}
              <span class="admin-quota" style="padding:3px 10px; font-size:11.5px">${u.photoCount}/${u.profile.max_photos} ảnh</span>
            </div>
            <div class="admin-link-actions">
              <button class="admin-btn admin-btn-sm" type="button" data-owner-qr="${escapeHtml(u.profile.slug)}">QR 4 mùa</button>
              <button class="admin-btn admin-btn-sm" type="button" data-owner-noel="${escapeHtml(u.profile.slug)}">Mở /noel</button>
              <button class="admin-btn admin-btn-sm admin-btn-gold" type="button" data-owner-mod="${escapeHtml(u.profile.user_id)}">Xem &amp; duyệt ảnh</button>
              ${
                isSelf
                  ? ''
                  : `<button class="admin-btn admin-btn-sm ${u.profile.is_active ? 'admin-btn-danger' : ''}" type="button" data-owner-toggle="${escapeHtml(u.profile.user_id)}" ${busy ? 'disabled' : ''}>${u.profile.is_active ? 'Khóa' : 'Mở khóa'}</button>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    const modHtml = moderatingUser
      ? `
        <div class="admin-mod-box">
          <div class="admin-header-row" style="margin-bottom:8px">
            <h3 class="admin-title" style="font-size:17px; margin:0">
              Duyệt ảnh của @${escapeHtml(moderatingUser.profile.slug)} (${moderatingPhotos.length}/${moderatingUser.profile.max_photos})
            </h3>
            <button id="admin-mod-close-btn" class="admin-btn admin-btn-sm" type="button">Đóng</button>
          </div>
          ${renderPhotoGrid(moderatingPhotos, 'data-mod-delete-id')}
        </div>
      `
      : '';

    return `
      <section class="admin-card">
        <div class="admin-header-row" style="margin-bottom:6px">
          <div>
            <h2 class="admin-title" style="font-size:20px">👑 Bảng Quản Trị Chủ Tổng (${allUsers.length} tài khoản)</h2>
            <p class="admin-subtitle" style="margin-bottom:0">
              Theo dõi toàn bộ thành viên, mở mã QR riêng từng người, duyệt ảnh hoặc khóa/mở khóa tài khoản.
            </p>
          </div>
          <button id="admin-refresh-users-btn" class="admin-btn admin-btn-sm" type="button">↻ Làm mới</button>
        </div>
        <div class="admin-users-list">${rows || `<div class="admin-empty">Chưa có thành viên nào tạo @slug.</div>`}</div>
        ${modHtml}
      </section>
    `;
  };

  const render = (): void => {
    if (disposed) return;

    if (!isCloudConfigured()) {
      container.innerHTML = `
        <div class="admin-page">
          <div class="admin-shell">
            ${renderTopbar()}
            <section class="admin-card">
              <h1 class="admin-title">🔐 Hệ thống đa người dùng (5–10 tài khoản • 20 ảnh/người)</h1>
              <p class="admin-subtitle">
                Chưa phát hiện biến môi trường <code>VITE_SUPABASE_URL</code> và <code>VITE_SUPABASE_ANON_KEY</code>.
                Hiện tại trang <code>/noel</code> vẫn chạy bình thường với 8 ảnh minh họa Giáng Sinh.
              </p>
              <ol class="admin-steps">
                <li>Tạo 1 dự án miễn phí tại <code>https://supabase.com</code> (region Singapore).</li>
                <li>Mở <strong>SQL Editor</strong>, dán toàn bộ file <code>supabase/schema.sql</code> rồi bấm <strong>Run</strong>.</li>
                <li>Tắt tự đăng ký công khai và tạo <strong>1 tài khoản Chủ Tổng + 5–10 tài khoản thành viên</strong> trong <strong>Authentication → Users</strong>.</li>
                <li>Chạy lệnh <code>INSERT INTO public.user_profiles ... 'owner'</code> (ghi sẵn trong <code>schema.sql</code>) cho email Chủ Tổng.</li>
                <li>Gắn <code>VITE_SUPABASE_URL</code> &amp; <code>VITE_SUPABASE_ANON_KEY</code> vào GitHub Secrets rồi chạy lại deploy!</li>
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
              <h1 class="admin-title">🔐 Đăng nhập tài khoản</h1>
              <p class="admin-subtitle">
                Mỗi người dùng có 1 mã <strong>QR 4 mùa riêng</strong>, 1 link <code>/noel</code> riêng và kho tối đa <strong>${MAX_PHOTOS_PER_USER} ảnh</strong> riêng biệt. Hiệu ứng 3D và Camera tay giống nhau trên mọi thiết bị.
              </p>
              <form id="admin-login-form" class="admin-form">
                <label class="admin-field">
                  <span>Email</span>
                  <input id="admin-email" class="admin-input" type="email" required autocomplete="username" placeholder="ten@email.com" />
                </label>
                <label class="admin-field">
                  <span>Mật khẩu</span>
                  <input id="admin-password" class="admin-input" type="password" required autocomplete="current-password" placeholder="••••••••" />
                </label>
                <button class="admin-btn admin-btn-gold" type="submit" ${busy ? 'disabled' : ''}>
                  ${busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
                </button>
                <div id="admin-status" class="admin-status${statusIsError ? ' error' : ''}">${escapeHtml(statusMsg)}</div>
              </form>
            </section>
          </div>
        </div>
      `;
      bindTopbar();
      container.querySelector<HTMLFormElement>('#admin-login-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (busy) return;
        const email = container.querySelector<HTMLInputElement>('#admin-email')?.value ?? '';
        const password = container.querySelector<HTMLInputElement>('#admin-password')?.value ?? '';
        busy = true;
        setStatus('Đang xác thực...');
        void signInUser(email, password).then(async (res) => {
          if (disposed) return;
          if (!res.ok) {
            busy = false;
            setStatus(res.error, true);
            render();
            return;
          }
          session = res.state;
          if (session.profile && session.userId) {
            myPhotos = await fetchMyPhotos(session.userId);
            await refreshOwnerUsers();
            setStatus(`Xin chào @${session.profile.slug}!`);
          } else {
            setStatus('Hãy chọn mã @slug riêng để tạo link QR & kho 20 ảnh của bạn.');
          }
          busy = false;
          render();
        });
      });
      return;
    }

    if (!session.profile) {
      const suggested = suggestSlugFromEmail(session.email);
      container.innerHTML = `
        <div class="admin-page">
          <div class="admin-shell">
            ${renderTopbar()}
            <section class="admin-card">
              <h1 class="admin-title">✨ Khởi tạo mã QR &amp; kho 20 ảnh riêng</h1>
              <p class="admin-subtitle">
                Tài khoản <strong>${escapeHtml(session.email ?? '')}</strong> đăng nhập lần đầu. Chọn một mã định danh <code>@slug</code> duy nhất (ví dụ: <code>lan-anh</code>, <code>minh</code>) để tạo mã QR 4 mùa riêng cho bạn.
              </p>
              <form id="admin-onboard-form" class="admin-form">
                <label class="admin-field">
                  <span>Mã @slug riêng (chữ thường không dấu, số, dấu -)</span>
                  <input id="onb-slug" class="admin-input" type="text" required maxlength="24" value="${escapeHtml(suggested)}" placeholder="lan-anh" />
                </label>
                <label class="admin-field">
                  <span>Tên hiển thị</span>
                  <input id="onb-name" class="admin-input" type="text" maxlength="40" placeholder="Ví dụ: Lan Anh" />
                </label>
                <label class="admin-field">
                  <span>Người nhận mặc định (To:)</span>
                  <input id="onb-to" class="admin-input" type="text" maxlength="28" value="My Love" />
                </label>
                <label class="admin-field">
                  <span>Lời chúc mặc định</span>
                  <input id="onb-msg" class="admin-input" type="text" maxlength="48" value="Merry Christmas" />
                </label>
                <button class="admin-btn admin-btn-gold" type="submit" ${busy ? 'disabled' : ''}>
                  ${busy ? 'Đang khởi tạo...' : 'Tạo không gian riêng của tôi'}
                </button>
                <div id="admin-status" class="admin-status${statusIsError ? ' error' : ''}">${escapeHtml(statusMsg)}</div>
              </form>
            </section>
          </div>
        </div>
      `;
      bindTopbar();
      container.querySelector<HTMLFormElement>('#admin-onboard-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (busy) return;
        const slugRaw = container.querySelector<HTMLInputElement>('#onb-slug')?.value ?? '';
        const name = container.querySelector<HTMLInputElement>('#onb-name')?.value ?? '';
        const defaultTo = container.querySelector<HTMLInputElement>('#onb-to')?.value ?? 'My Love';
        const defaultMsg = container.querySelector<HTMLInputElement>('#onb-msg')?.value ?? 'Merry Christmas';
        busy = true;
        setStatus('Đang tạo mã @slug riêng...');
        void createMyProfile({
          slug: slugRaw,
          display_name: name,
          default_to: defaultTo,
          default_msg: defaultMsg,
        })
          .then(async (prof) => {
            if (disposed) return;
            session.profile = prof;
            myPhotos = [];
            busy = false;
            setStatus(`Đã tạo không gian @${prof.slug}!`);
            render();
          })
          .catch((err) => {
            if (disposed) return;
            busy = false;
            setStatus(err instanceof Error ? err.message : 'Không tạo được hồ sơ.', true);
            render();
          });
      });
      return;
    }

    const prof = session.profile;
    if (!prof.is_active) {
      container.innerHTML = `
        <div class="admin-page">
          <div class="admin-shell">
            ${renderTopbar()}
            <section class="admin-card">
              <h1 class="admin-title">⛔ Tài khoản đang tạm khóa</h1>
              <p class="admin-subtitle">
                Tài khoản <strong>@${escapeHtml(prof.slug)}</strong> hiện đang bị Chủ Tổng tạm khóa. Liên hệ chủ server để mở lại.
              </p>
            </section>
          </div>
        </div>
      `;
      bindTopbar();
      return;
    }

    const maxLimit = prof.max_photos || MAX_PHOTOS_PER_USER;
    const isFull = myPhotos.length >= maxLimit;
    const qrHomeUrl = buildHomeAbsoluteUrl(prof.slug);
    const noelUrl = buildNoelAbsoluteUrl({ u: prof.slug });

    container.innerHTML = `
      <div class="admin-page">
        <div class="admin-shell">
          ${renderTopbar()}

          <!-- Personal Unique QR & Share Card -->
          <section class="admin-card">
            <div class="admin-header-row" style="margin-bottom:12px">
              <div>
                <h1 class="admin-title">🎄 Không gian của @${escapeHtml(prof.slug)}</h1>
                <p class="admin-subtitle" style="margin-bottom:0">
                  ${escapeHtml(session.email ?? '')} •
                  <strong>${prof.role === 'owner' ? 'Chủ tổng' : 'Thành viên'}</strong> •
                  Hiệu ứng &amp; Camera tay đồng nhất, mã QR &amp; bộ ảnh hoàn toàn riêng.
                </p>
              </div>
              <span class="admin-quota${isFull ? ' full' : ''}">
                ${myPhotos.length} / ${maxLimit} ảnh
              </span>
            </div>

            <div class="admin-links-grid">
              <div class="admin-link-box">
                <span class="admin-link-label">🌳 Link Cây QR 4 Mùa riêng của bạn</span>
                <div class="admin-link-url">${escapeHtml(qrHomeUrl)}</div>
                <div class="admin-link-actions">
                  <button id="copy-qr-btn" class="admin-btn admin-btn-sm" type="button">📋 Copy link Cây QR</button>
                  <button id="open-qr-btn" class="admin-btn admin-btn-sm admin-btn-gold" type="button">Mở Cây QR</button>
                </div>
              </div>
              <div class="admin-link-box">
                <span class="admin-link-label">🎁 Link đích noel.js riêng của bạn</span>
                <div class="admin-link-url">${escapeHtml(noelUrl)}</div>
                <div class="admin-link-actions">
                  <button id="copy-noel-btn" class="admin-btn admin-btn-sm" type="button">📋 Copy link /noel</button>
                  <button id="open-noel-btn" class="admin-btn admin-btn-sm admin-btn-gold" type="button">Mở /noel</button>
                </div>
              </div>
            </div>
          </section>

          <!-- Personal Profile Settings -->
          <section class="admin-card">
            <h2 class="admin-title" style="font-size:19px">⚙️ Cài đặt cá nhân hóa</h2>
            <form id="admin-profile-form">
              <div class="admin-profile-grid">
                <label class="admin-field">
                  <span>Mã @slug</span>
                  <input id="prof-slug" class="admin-input" type="text" required maxlength="24" value="${escapeHtml(prof.slug)}" />
                </label>
                <label class="admin-field">
                  <span>Tên hiển thị</span>
                  <input id="prof-name" class="admin-input" type="text" maxlength="40" value="${escapeHtml(prof.display_name)}" />
                </label>
                <label class="admin-field">
                  <span>Người nhận mặc định (To:)</span>
                  <input id="prof-to" class="admin-input" type="text" maxlength="28" value="${escapeHtml(prof.default_to)}" />
                </label>
                <label class="admin-field">
                  <span>Lời chúc mặc định</span>
                  <input id="prof-msg" class="admin-input" type="text" maxlength="48" value="${escapeHtml(prof.default_msg)}" />
                </label>
              </div>
              <button class="admin-btn admin-btn-gold admin-btn-sm" type="submit" ${busy ? 'disabled' : ''}>
                💾 Lưu cài đặt
              </button>
            </form>
          </section>

          <!-- Personal 20-Photo / Video Gallery -->
          <section class="admin-card">
            <div class="admin-header-row" style="margin-bottom:10px">
              <h2 class="admin-title" style="font-size:19px; margin:0">📸🎬 Bộ ảnh &amp; video của tôi (${myPhotos.length}/${maxLimit})</h2>
            </div>

            <div class="admin-upload-row">
              <input
                id="admin-caption-input"
                class="admin-input"
                type="text"
                maxlength="60"
                style="flex:1; min-width:200px"
                placeholder="Tiêu đề ngắn (tùy chọn, tối đa 60 ký tự)"
                ${isFull || busy ? 'disabled' : ''}
              />
              <button id="admin-pick-btn" class="admin-btn admin-btn-gold" type="button" ${isFull || busy ? 'disabled' : ''}>
                ${isFull ? `Đã đủ ${maxLimit}/${maxLimit} mục` : '＋ Tải ảnh / video'}
              </button>
              <input id="admin-file-input" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" multiple hidden />
              <input id="admin-replace-input" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" hidden />
            </div>
            <textarea
              id="admin-wish-input"
              class="admin-input admin-textarea"
              maxlength="240"
              style="margin-top:10px; width:100%"
              placeholder="Lời chúc riêng (mở khóa bằng cử chỉ tay ống nhòm, tối đa 240 ký tự)"
              ${isFull || busy ? 'disabled' : ''}
            ></textarea>

            <div id="admin-dropzone" class="admin-dropzone${isFull || busy ? ' disabled' : ''}">
              ${
                isFull
                  ? `Đã đạt trần ${maxLimit} ảnh/video. Bấm "🔄 Thay" trên từng thẻ để đổi sang video/ảnh mới, hoặc xóa bớt.`
                  : `Kéo thả ảnh/video vào đây hoặc bấm "＋ Tải ảnh / video" (còn ${maxLimit - myPhotos.length} chỗ • ảnh tự nén 720×720 JPG • video MP4/WebM/MOV ≤ 15 MB)`
              }
            </div>

            <div id="admin-status" class="admin-status${statusIsError ? ' error' : ''}" style="margin-top:12px">
              ${escapeHtml(statusMsg)}
            </div>

            ${renderPhotoGrid(myPhotos, 'data-delete-id', true)}
          </section>

          ${renderOwnerSection()}
        </div>
      </div>
    `;
    bindTopbar();

    container.querySelector('#copy-qr-btn')?.addEventListener('click', () => copyText(qrHomeUrl, 'link Cây QR'));
    container.querySelector('#open-qr-btn')?.addEventListener('click', () => navigateTo('home', { u: prof.slug }));
    container.querySelector('#copy-noel-btn')?.addEventListener('click', () => copyText(noelUrl, 'link /noel'));
    container.querySelector('#open-noel-btn')?.addEventListener('click', () => navigateTo('noel', { u: prof.slug }));

    container.querySelector<HTMLFormElement>('#admin-profile-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (busy) return;
      const slugVal = container.querySelector<HTMLInputElement>('#prof-slug')?.value ?? '';
      const nameVal = container.querySelector<HTMLInputElement>('#prof-name')?.value ?? '';
      const toVal = container.querySelector<HTMLInputElement>('#prof-to')?.value ?? 'My Love';
      const msgVal = container.querySelector<HTMLInputElement>('#prof-msg')?.value ?? 'Merry Christmas';
      busy = true;
      setStatus('Đang lưu cài đặt...');
      void updateMyProfile({
        slug: slugVal,
        display_name: nameVal,
        default_to: toVal,
        default_msg: msgVal,
      })
        .then(async (updated) => {
          if (disposed) return;
          session.profile = updated;
          if (session.userId) myPhotos = await fetchMyPhotos(session.userId);
          await refreshOwnerUsers();
          busy = false;
          setStatus(`Đã lưu! Mã QR mới trỏ tới @${updated.slug}.`);
          render();
        })
        .catch((err) => {
          if (disposed) return;
          busy = false;
          setStatus(err instanceof Error ? err.message : 'Lưu cài đặt thất bại.', true);
          render();
        });
    });

    const pickBtn = container.querySelector<HTMLButtonElement>('#admin-pick-btn');
    const fileInput = container.querySelector<HTMLInputElement>('#admin-file-input');
    const replaceInput = container.querySelector<HTMLInputElement>('#admin-replace-input');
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
    replaceInput?.addEventListener('change', () => {
      const file = replaceInput.files?.[0];
      const targetId = replacingPhotoId;
      replaceInput.value = '';
      replacingPhotoId = null;
      if (!file || !targetId || busy) return;
      const target = myPhotos.find((p) => p.id === targetId);
      if (!target) return;
      busy = true;
      setStatus(`Đang thay bằng "${file.name}"...`);
      render();
      void replaceMyPhotoMedia(target, file)
        .then((updated) => {
          if (disposed) return;
          myPhotos = myPhotos.map((p) => (p.id === updated.id ? updated : p));
          busy = false;
          setStatus(`Đã thay mục thành ${isVideoMediaUrl(updated.public_url) ? 'video' : 'ảnh'} mới!`);
          render();
        })
        .catch((err) => {
          if (disposed) return;
          busy = false;
          setStatus(err instanceof Error ? err.message : 'Thay file thất bại.', true);
          render();
        });
    });
    container.querySelectorAll<HTMLButtonElement>('button[data-replace-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (busy) return;
        replacingPhotoId = btn.dataset.replaceId ?? null;
        replaceInput?.click();
      });
    });
    if (dropzone && !isFull && !busy) {
      dropzone.addEventListener('click', () => fileInput?.click());
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
          void handleBatchUpload(e.dataTransfer.files);
        }
      });
    }

    container.querySelectorAll<HTMLButtonElement>('button[data-edit-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (busy) return;
        editingPhotoId = btn.dataset.editId ?? null;
        render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('button[data-edit-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingPhotoId = null;
        render();
      });
    });

    container.querySelectorAll<HTMLFormElement>('form[data-edit-form]').forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (busy) return;
        const photoId = form.dataset.editForm ?? '';
        const capVal = form.querySelector<HTMLInputElement>('input[name="caption"]')?.value ?? '';
        const wishVal = form.querySelector<HTMLTextAreaElement>('textarea[name="wish"]')?.value ?? '';
        busy = true;
        setStatus('Đang lưu tiêu đề & lời chúc...');
        void updateCloudPhotoWish(photoId, capVal, wishVal)
          .then((updated) => {
            if (disposed) return;
            myPhotos = myPhotos.map((p) => (p.id === updated.id ? updated : p));
            moderatingPhotos = moderatingPhotos.map((p) => (p.id === updated.id ? updated : p));
            editingPhotoId = null;
            busy = false;
            setStatus('Đã lưu tiêu đề & lời chúc cho ảnh!');
            render();
          })
          .catch((err) => {
            if (disposed) return;
            busy = false;
            setStatus(err instanceof Error ? err.message : 'Lưu tiêu đề & lời chúc thất bại.', true);
            render();
          });
      });
    });

    container.querySelectorAll<HTMLButtonElement>('button[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = myPhotos.find((p) => p.id === btn.dataset.deleteId);
        if (!target || busy) return;
        if (!window.confirm('Xóa ảnh này khỏi bộ ảnh của bạn?')) return;
        busy = true;
        setStatus('Đang xóa ảnh...');
        void deleteCloudPhoto(target)
          .then(async () => {
            if (disposed) return;
            myPhotos = myPhotos.filter((p) => p.id !== target.id);
            await refreshOwnerUsers();
            busy = false;
            setStatus(`Đã xóa ảnh (còn ${myPhotos.length}/${maxLimit} ảnh).`);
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

    // Master Owner Panel bindings
    container.querySelector('#admin-refresh-users-btn')?.addEventListener('click', () => {
      void refreshOwnerUsers().then(() => {
        setStatus('Đã làm mới danh sách thành viên.');
        render();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('button[data-owner-qr]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo('home', { u: btn.dataset.ownerQr ?? '' }));
    });
    container.querySelectorAll<HTMLButtonElement>('button[data-owner-noel]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo('noel', { u: btn.dataset.ownerNoel ?? '' }));
    });
    container.querySelectorAll<HTMLButtonElement>('button[data-owner-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = allUsers.find((u) => u.profile.user_id === btn.dataset.ownerMod);
        if (!target) return;
        moderatingUser = target;
        void fetchPhotosByOwnerId(target.profile.user_id).then((list) => {
          if (disposed) return;
          moderatingPhotos = list;
          render();
        });
      });
    });
    container.querySelector('#admin-mod-close-btn')?.addEventListener('click', () => {
      moderatingUser = null;
      moderatingPhotos = [];
      render();
    });
    container.querySelectorAll<HTMLButtonElement>('button[data-owner-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = allUsers.find((u) => u.profile.user_id === btn.dataset.ownerToggle);
        if (!target || busy) return;
        const nextActive = !target.profile.is_active;
        busy = true;
        void setUserActiveStatus(target.profile.user_id, nextActive)
          .then(async () => {
            if (disposed) return;
            await refreshOwnerUsers();
            busy = false;
            setStatus(
              nextActive
                ? `Đã mở khóa @${target.profile.slug}.`
                : `Đã khóa tạm thời @${target.profile.slug}.`,
            );
            render();
          })
          .catch((err) => {
            if (disposed) return;
            busy = false;
            setStatus(err instanceof Error ? err.message : 'Cập nhật thất bại.', true);
            render();
          });
      });
    });
    container.querySelectorAll<HTMLButtonElement>('button[data-mod-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = moderatingPhotos.find((p) => p.id === btn.dataset.modDeleteId);
        if (!target || busy) return;
        if (!window.confirm(`Xóa ảnh này khỏi bộ ảnh của @${target.owner_slug}?`)) return;
        busy = true;
        void deleteCloudPhoto(target)
          .then(async () => {
            if (disposed) return;
            moderatingPhotos = moderatingPhotos.filter((p) => p.id !== target.id);
            myPhotos = myPhotos.filter((p) => p.id !== target.id);
            await refreshOwnerUsers();
            busy = false;
            setStatus(`Đã gỡ ảnh khỏi @${target.owner_slug}.`);
            render();
          })
          .catch((err) => {
            if (disposed) return;
            busy = false;
            setStatus(err instanceof Error ? err.message : 'Gỡ ảnh thất bại.', true);
            render();
          });
      });
    });
  };

  container.innerHTML = `<div class="admin-page"><div class="admin-shell"><div class="admin-card"><p class="admin-subtitle" style="margin:0">Đang kiểm tra phiên đăng nhập...</p></div></div></div>`;
  void (async () => {
    if (!isCloudConfigured()) {
      render();
      return;
    }
    try {
      session = await getCurrentUserSession();
      if (session.profile && session.userId) {
        myPhotos = await fetchMyPhotos(session.userId);
        await refreshOwnerUsers();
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
