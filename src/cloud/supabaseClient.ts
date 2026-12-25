import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { sanitizeUserSlug } from '../router.ts';

export const MAX_PHOTOS_PER_USER = 20;
export const MAX_CLOUD_PHOTOS = MAX_PHOTOS_PER_USER;
export const MAX_VIDEO_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv)(?:[?#].*)?$/i;

export function isVideoMediaUrl(url: string): boolean {
  return VIDEO_EXT_RE.test(url.trim());
}

export function isSupportedVideoFile(file: File): boolean {
  if (file.type === 'video/mp4' || file.type === 'video/webm' || file.type === 'video/quicktime') {
    return true;
  }
  return /\.(mp4|webm|mov)$/i.test(file.name);
}

export function isSupportedImageFile(file: File): boolean {
  return file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp';
}

export function isSupportedMediaFile(file: File): boolean {
  return isSupportedImageFile(file) || isSupportedVideoFile(file);
}

function getVideoUploadMeta(file: File): { ext: string; contentType: string } {
  const lowerName = file.name.toLowerCase();
  if (file.type === 'video/webm' || lowerName.endsWith('.webm')) {
    return { ext: 'webm', contentType: 'video/webm' };
  }
  if (file.type === 'video/quicktime' || lowerName.endsWith('.mov')) {
    return { ext: 'mov', contentType: 'video/quicktime' };
  }
  return { ext: 'mp4', contentType: 'video/mp4' };
}

const PHOTO_BUCKET = 'noel-photos';
const PHOTO_TABLE = 'noel_photos';
const PROFILE_TABLE = 'user_profiles';

export type UserRole = 'owner' | 'member';

export interface UserProfile {
  user_id: string;
  slug: string;
  display_name: string;
  default_to: string;
  default_msg: string;
  role: UserRole;
  max_photos: number;
  is_active: boolean;
  created_at: string;
}

export interface CloudPhoto {
  id: string;
  owner_id: string;
  owner_slug: string;
  storage_path: string;
  public_url: string;
  caption: string;
  wish: string;
  sort_order: number;
  created_at: string;
}

export interface PublicGalleryResult {
  profile: UserProfile | null;
  photos: CloudPhoto[];
}

export interface UserSessionState {
  signedIn: boolean;
  email: string | null;
  userId: string | null;
  profile: UserProfile | null;
}

export interface OwnerUserSummary {
  profile: UserProfile;
  photoCount: number;
}

export interface ProfileInput {
  slug: string;
  display_name: string;
  default_to: string;
  default_msg: string;
}

let cachedClient: SupabaseClient | null = null;

function readEnv(key: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY'): string {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  return (env?.[key] ?? '').trim();
}

export function isCloudConfigured(): boolean {
  const url = readEnv('VITE_SUPABASE_URL');
  const key = readEnv('VITE_SUPABASE_ANON_KEY');
  return Boolean(url && key && /^https?:\/\//i.test(url));
}

function getClient(): SupabaseClient | null {
  if (!isCloudConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(readEnv('VITE_SUPABASE_URL'), readEnv('VITE_SUPABASE_ANON_KEY'), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return cachedClient;
}

const PROFILE_SELECT =
  'user_id, slug, display_name, default_to, default_msg, role, max_photos, is_active, created_at';
const PHOTO_SELECT =
  'id, owner_id, owner_slug, storage_path, public_url, caption, wish, sort_order, created_at';
const PHOTO_SELECT_LEGACY =
  'id, owner_id, owner_slug, storage_path, public_url, caption, sort_order, created_at';

function isMissingWishColumnError(error: { message?: string } | null): boolean {
  const msg = error?.message ?? '';
  return /\bwish\b/i.test(msg) && /(column|schema cache|does not exist)/i.test(msg);
}

function normalizePhotoRow(row: Partial<CloudPhoto>): CloudPhoto {
  return {
    id: String(row.id ?? ''),
    owner_id: String(row.owner_id ?? ''),
    owner_slug: String(row.owner_slug ?? ''),
    storage_path: String(row.storage_path ?? ''),
    public_url: String(row.public_url ?? ''),
    caption: typeof row.caption === 'string' ? row.caption : '',
    wish: typeof row.wish === 'string' ? row.wish : '',
    sort_order: typeof row.sort_order === 'number' ? row.sort_order : 0,
    created_at: String(row.created_at ?? ''),
  };
}

export async function fetchActivePublicSlugs(): Promise<UserProfile[]> {
  const client = getClient();
  if (!client) return [];
  try {
    const { data, error } = await client
      .from(PROFILE_TABLE)
      .select(PROFILE_SELECT)
      .eq('is_active', true)
      .order('role', { ascending: false })
      .order('created_at', { ascending: true });
    if (error || !data) return [];
    return data as UserProfile[];
  } catch {
    return [];
  }
}

export async function fetchPublicGallery(slug?: string): Promise<PublicGalleryResult> {
  const client = getClient();
  if (!client) return { profile: null, photos: [] };

  try {
    const cleanSlug = sanitizeUserSlug(slug);
    let profileQuery = client.from(PROFILE_TABLE).select(PROFILE_SELECT).eq('is_active', true);

    if (cleanSlug) {
      profileQuery = profileQuery.eq('slug', cleanSlug);
    } else {
      profileQuery = profileQuery.eq('role', 'owner');
    }

    const { data: profileData, error: profErr } = await profileQuery.maybeSingle();
    if (profErr || !profileData) {
      return { profile: null, photos: [] };
    }

    const profile = profileData as UserProfile;
    const limit = profile.max_photos || MAX_PHOTOS_PER_USER;
    let { data: photoData, error: photoErr } = await client
      .from(PHOTO_TABLE)
      .select(PHOTO_SELECT)
      .eq('owner_slug', profile.slug)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(limit);

    if (isMissingWishColumnError(photoErr)) {
      const legacy = await client
        .from(PHOTO_TABLE)
        .select(PHOTO_SELECT_LEGACY)
        .eq('owner_slug', profile.slug)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(limit);
      photoData = legacy.data as typeof photoData;
      photoErr = legacy.error;
    }

    if (photoErr || !photoData) {
      return { profile, photos: [] };
    }
    return {
      profile,
      photos: (photoData as Array<Partial<CloudPhoto>>).map(normalizePhotoRow),
    };
  } catch {
    return { profile: null, photos: [] };
  }
}

export async function fetchMyPhotos(userId: string): Promise<CloudPhoto[]> {
  const client = getClient();
  if (!client || !userId) return [];
  let { data, error } = await client
    .from(PHOTO_TABLE)
    .select(PHOTO_SELECT)
    .eq('owner_id', userId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(MAX_PHOTOS_PER_USER);
  if (isMissingWishColumnError(error)) {
    const legacy = await client
      .from(PHOTO_TABLE)
      .select(PHOTO_SELECT_LEGACY)
      .eq('owner_id', userId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(MAX_PHOTOS_PER_USER);
    data = legacy.data as typeof data;
    error = legacy.error;
  }
  if (error || !data) return [];
  return (data as Array<Partial<CloudPhoto>>).map(normalizePhotoRow);
}

export async function fetchPhotosByOwnerId(ownerId: string): Promise<CloudPhoto[]> {
  return fetchMyPhotos(ownerId);
}

async function fetchProfileByUserId(
  client: SupabaseClient,
  userId: string,
): Promise<UserProfile | null> {
  const { data, error } = await client
    .from(PROFILE_TABLE)
    .select(PROFILE_SELECT)
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as UserProfile;
}

export async function getCurrentUserSession(): Promise<UserSessionState> {
  const client = getClient();
  if (!client) {
    return { signedIn: false, email: null, userId: null, profile: null };
  }
  const { data, error } = await client.auth.getSession();
  const user = data.session?.user;
  if (error || !user) {
    return { signedIn: false, email: null, userId: null, profile: null };
  }
  const profile = await fetchProfileByUserId(client, user.id);
  return {
    signedIn: true,
    email: user.email ?? null,
    userId: user.id,
    profile,
  };
}

export async function signInUser(
  email: string,
  password: string,
): Promise<{ ok: true; state: UserSessionState } | { ok: false; error: string }> {
  const client = getClient();
  if (!client) {
    return { ok: false, error: 'Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY.' };
  }
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.user) {
    return {
      ok: false,
      error: error?.message || 'Đăng nhập thất bại. Kiểm tra lại email và mật khẩu.',
    };
  }
  const profile = await fetchProfileByUserId(client, data.user.id);
  return {
    ok: true,
    state: {
      signedIn: true,
      email: data.user.email ?? email.trim(),
      userId: data.user.id,
      profile,
    },
  };
}

export async function signOutUser(): Promise<void> {
  const client = getClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function createMyProfile(input: ProfileInput): Promise<UserProfile> {
  const client = getClient();
  if (!client) throw new Error('Chưa cấu hình Supabase.');

  const session = await getCurrentUserSession();
  if (!session.signedIn || !session.userId) {
    throw new Error('Vui lòng đăng nhập lại.');
  }

  const slug = sanitizeUserSlug(input.slug);
  if (!slug) {
    throw new Error('Mã @slug phải từ 2–24 ký tự (chỉ gồm chữ thường a-z, số 0-9 và dấu -).');
  }

  const { data, error } = await client
    .from(PROFILE_TABLE)
    .insert({
      user_id: session.userId,
      slug,
      display_name: input.display_name.trim().slice(0, 40) || slug,
      default_to: input.default_to.trim().slice(0, 28) || 'My Love',
      default_msg: input.default_msg.trim().slice(0, 48) || 'Merry Christmas',
      role: 'member',
      max_photos: MAX_PHOTOS_PER_USER,
      is_active: true,
    })
    .select(PROFILE_SELECT)
    .single();

  if (error || !data) {
    const msg = error?.message ?? 'Không tạo được hồ sơ.';
    if (msg.toLowerCase().includes('duplicate') || msg.includes('23505')) {
      throw new Error(`Mã @${slug} đã có người dùng. Hãy chọn tên khác!`);
    }
    throw new Error(msg);
  }
  return data as UserProfile;
}

export async function updateMyProfile(input: ProfileInput): Promise<UserProfile> {
  const client = getClient();
  if (!client) throw new Error('Chưa cấu hình Supabase.');

  const session = await getCurrentUserSession();
  if (!session.signedIn || !session.userId) {
    throw new Error('Vui lòng đăng nhập lại.');
  }

  const slug = sanitizeUserSlug(input.slug);
  if (!slug) {
    throw new Error('Mã @slug phải từ 2–24 ký tự (chỉ gồm chữ thường a-z, số 0-9 và dấu -).');
  }

  const { data, error } = await client
    .from(PROFILE_TABLE)
    .update({
      slug,
      display_name: input.display_name.trim().slice(0, 40) || slug,
      default_to: input.default_to.trim().slice(0, 28) || 'My Love',
      default_msg: input.default_msg.trim().slice(0, 48) || 'Merry Christmas',
    })
    .eq('user_id', session.userId)
    .select(PROFILE_SELECT)
    .single();

  if (error || !data) {
    const msg = error?.message ?? 'Không lưu được cài đặt.';
    if (msg.toLowerCase().includes('duplicate') || msg.includes('23505')) {
      throw new Error(`Mã @${slug} đã được dùng bởi tài khoản khác.`);
    }
    throw new Error(msg);
  }
  return data as UserProfile;
}

function compressImageToSquareJpeg(file: File, targetSize = 900, quality = 0.86): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objUrl);
          reject(new Error('Không tạo được canvas xử lý ảnh.'));
          return;
        }
        const sw = img.naturalWidth || img.width;
        const sh = img.naturalHeight || img.height;
        const side = Math.min(sw, sh);
        const sx = (sw - side) * 0.5;
        const sy = (sh - side) * 0.5;
        ctx.fillStyle = '#0c0a14';
        ctx.fillRect(0, 0, targetSize, targetSize);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objUrl);
            if (!blob) {
              reject(new Error('Không thể nén ảnh JPEG.'));
              return;
            }
            resolve(blob);
          },
          'image/jpeg',
          quality,
        );
      } catch (err) {
        URL.revokeObjectURL(objUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error(`Không đọc được file ảnh: ${file.name}`));
    };
    img.src = objUrl;
  });
}

function createSafeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function prepareMediaPayload(
  file: File,
): Promise<{ blob: Blob; ext: string; contentType: string }> {
  if (isSupportedVideoFile(file)) {
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      throw new Error(
        `Video "${file.name}" vượt quá giới hạn 15 MB (${(file.size / 1024 / 1024).toFixed(1)} MB). Hãy nén ngắn 5–15 giây (720p MP4).`,
      );
    }
    const { ext, contentType } = getVideoUploadMeta(file);
    return { blob: file, ext, contentType };
  }
  if (!isSupportedImageFile(file)) {
    throw new Error(`Định dạng không hỗ trợ: ${file.name}. Chỉ nhận JPG, PNG, WebP, MP4, WebM, MOV.`);
  }
  const jpegBlob = await compressImageToSquareJpeg(file, 720, 0.82);
  return { blob: jpegBlob, ext: 'jpg', contentType: 'image/jpeg' };
}

export async function uploadMyPhoto(file: File, caption = '', wish = ''): Promise<CloudPhoto> {
  const client = getClient();
  if (!client) throw new Error('Chưa cấu hình Supabase.');

  const session = await getCurrentUserSession();
  if (!session.signedIn || !session.userId || !session.profile) {
    throw new Error('Vui lòng đăng nhập và tạo mã @slug trước khi tải ảnh/video.');
  }
  if (!session.profile.is_active) {
    throw new Error('Tài khoản đang tạm khóa bởi Chủ Tổng.');
  }

  const maxLimit = session.profile.max_photos || MAX_PHOTOS_PER_USER;
  const existing = await fetchMyPhotos(session.userId);
  if (existing.length >= maxLimit) {
    throw new Error(`Bạn đã đạt giới hạn tối đa ${maxLimit} ảnh/video.`);
  }

  const payload = await prepareMediaPayload(file);
  // Strictly isolate every user's uploads inside users/<auth.uid()>/<uuid>.<ext>
  const storagePath = `users/${session.userId}/${createSafeUuid()}.${payload.ext}`;

  const { error: uploadErr } = await client.storage
    .from(PHOTO_BUCKET)
    .upload(storagePath, payload.blob, {
      contentType: payload.contentType,
      cacheControl: '3600',
      upsert: false,
    });
  if (uploadErr) {
    throw new Error(`Tải lên kho thất bại: ${uploadErr.message}`);
  }

  const { data: pubData } = client.storage.from(PHOTO_BUCKET).getPublicUrl(storagePath);
  const publicUrl = pubData.publicUrl;
  const cleanCaption = caption.trim().replace(/\s+/g, ' ').slice(0, 60);
  const cleanWish = wish.trim().replace(/\s+/g, ' ').slice(0, 240);
  const nextOrder = existing.length > 0 ? Math.max(...existing.map((p) => p.sort_order)) + 1 : 0;

  let { data: inserted, error: dbErr } = await client
    .from(PHOTO_TABLE)
    .insert({
      owner_id: session.userId,
      owner_slug: session.profile.slug,
      storage_path: storagePath,
      public_url: publicUrl,
      caption: cleanCaption,
      wish: cleanWish,
      sort_order: nextOrder,
    })
    .select(PHOTO_SELECT)
    .single();

  if (isMissingWishColumnError(dbErr)) {
    const legacy = await client
      .from(PHOTO_TABLE)
      .insert({
        owner_id: session.userId,
        owner_slug: session.profile.slug,
        storage_path: storagePath,
        public_url: publicUrl,
        caption: cleanCaption,
        sort_order: nextOrder,
      })
      .select(PHOTO_SELECT_LEGACY)
      .single();
    inserted = legacy.data as typeof inserted;
    dbErr = legacy.error;
  }

  if (dbErr || !inserted) {
    await client.storage.from(PHOTO_BUCKET).remove([storagePath]);
    const msg = dbErr?.message ?? 'Không lưu được thông tin ảnh/video.';
    if (msg.includes('PHOTO_LIMIT_REACHED')) {
      throw new Error(`Bạn đã đạt giới hạn tối đa ${maxLimit} ảnh/video.`);
    }
    if (msg.includes('ACCOUNT_DISABLED')) {
      throw new Error('Tài khoản đang tạm khóa.');
    }
    throw new Error(`Lưu metadata thất bại: ${msg}`);
  }

  return normalizePhotoRow(inserted as Partial<CloudPhoto>);
}

export async function replaceMyPhotoMedia(existing: CloudPhoto, file: File): Promise<CloudPhoto> {
  const client = getClient();
  if (!client) throw new Error('Chưa cấu hình Supabase.');

  const session = await getCurrentUserSession();
  if (!session.signedIn || !session.userId || !session.profile) {
    throw new Error('Vui lòng đăng nhập lại trước khi thay ảnh/video.');
  }
  if (!session.profile.is_active) {
    throw new Error('Tài khoản đang tạm khóa bởi Chủ Tổng.');
  }

  const payload = await prepareMediaPayload(file);
  const newPath = `users/${session.userId}/${createSafeUuid()}.${payload.ext}`;

  const { error: uploadErr } = await client.storage
    .from(PHOTO_BUCKET)
    .upload(newPath, payload.blob, {
      contentType: payload.contentType,
      cacheControl: '3600',
      upsert: false,
    });
  if (uploadErr) {
    throw new Error(`Tải file thay thế thất bại: ${uploadErr.message}`);
  }

  const { data: pubData } = client.storage.from(PHOTO_BUCKET).getPublicUrl(newPath);
  const newUrl = pubData.publicUrl;

  let { data: updated, error: dbErr } = await client
    .from(PHOTO_TABLE)
    .update({ storage_path: newPath, public_url: newUrl })
    .eq('id', existing.id)
    .select(PHOTO_SELECT)
    .single();

  if (isMissingWishColumnError(dbErr)) {
    const legacy = await client
      .from(PHOTO_TABLE)
      .update({ storage_path: newPath, public_url: newUrl })
      .eq('id', existing.id)
      .select(PHOTO_SELECT_LEGACY)
      .single();
    updated = legacy.data as typeof updated;
    dbErr = legacy.error;
  }

  if (dbErr || !updated) {
    await client.storage.from(PHOTO_BUCKET).remove([newPath]);
    throw new Error(`Không cập nhật được mục này: ${dbErr?.message ?? 'Lỗi không xác định.'}`);
  }

  if (existing.storage_path && existing.storage_path !== newPath) {
    await client.storage.from(PHOTO_BUCKET).remove([existing.storage_path]);
  }
  return normalizePhotoRow(updated as Partial<CloudPhoto>);
}

export async function updateCloudPhotoWish(
  photoId: string,
  caption: string,
  wish: string,
): Promise<CloudPhoto> {
  const client = getClient();
  if (!client) throw new Error('Chưa cấu hình Supabase.');

  const cleanCaption = caption.trim().replace(/\s+/g, ' ').slice(0, 60);
  const cleanWish = wish.trim().replace(/\s+/g, ' ').slice(0, 240);

  const { data, error } = await client
    .from(PHOTO_TABLE)
    .update({ caption: cleanCaption, wish: cleanWish })
    .eq('id', photoId)
    .select(PHOTO_SELECT)
    .single();

  if (isMissingWishColumnError(error)) {
    throw new Error(
      'Cơ sở dữ liệu Supabase chưa có cột wish. Hãy chạy: alter table public.noel_photos add column if not exists wish text not null default \'\' check (char_length(wish) <= 240);',
    );
  }
  if (error || !data) {
    throw new Error(`Không lưu được lời chúc: ${error?.message ?? 'Lỗi không xác định.'}`);
  }
  return normalizePhotoRow(data as Partial<CloudPhoto>);
}

export async function deleteCloudPhoto(photo: CloudPhoto): Promise<void> {
  const client = getClient();
  if (!client) throw new Error('Chưa cấu hình Supabase.');

  const { error: dbErr } = await client.from(PHOTO_TABLE).delete().eq('id', photo.id);
  if (dbErr) {
    throw new Error(`Không xóa được ảnh: ${dbErr.message}`);
  }
  await client.storage.from(PHOTO_BUCKET).remove([photo.storage_path]);
}

// =============================================================================
// MASTER OWNER MODERATION APIs (RLS enforces public.is_owner())
// =============================================================================
export async function fetchAllUsersForOwner(): Promise<OwnerUserSummary[]> {
  const client = getClient();
  if (!client) return [];

  const { data: profilesData, error: profErr } = await client
    .from(PROFILE_TABLE)
    .select(PROFILE_SELECT)
    .order('role', { ascending: false }) // 'owner' first
    .order('created_at', { ascending: true });

  if (profErr || !profilesData) {
    throw new Error(profErr?.message || 'Không tải được danh sách người dùng.');
  }

  const { data: countRows } = await client.from(PHOTO_TABLE).select('owner_id');
  const counts = new Map<string, number>();
  if (Array.isArray(countRows)) {
    for (const row of countRows as Array<{ owner_id: string }>) {
      counts.set(row.owner_id, (counts.get(row.owner_id) ?? 0) + 1);
    }
  }

  return (profilesData as UserProfile[]).map((profile) => ({
    profile,
    photoCount: counts.get(profile.user_id) ?? 0,
  }));
}

export async function setUserActiveStatus(userId: string, isActive: boolean): Promise<void> {
  const client = getClient();
  if (!client) throw new Error('Chưa cấu hình Supabase.');

  const { error } = await client
    .from(PROFILE_TABLE)
    .update({ is_active: isActive })
    .eq('user_id', userId);
  if (error) {
    throw new Error(`Không cập nhật được trạng thái tài khoản: ${error.message}`);
  }
}
