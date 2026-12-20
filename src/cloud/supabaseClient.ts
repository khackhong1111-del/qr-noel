import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const MAX_CLOUD_PHOTOS = 20;
const PHOTO_BUCKET = 'noel-photos';
const PHOTO_TABLE = 'noel_photos';
const OWNER_TABLE = 'app_owner';

export interface CloudPhoto {
  id: string;
  storage_path: string;
  public_url: string;
  caption: string;
  sort_order: number;
  created_at: string;
}

export interface OwnerSessionState {
  signedIn: boolean;
  email: string | null;
  userId: string | null;
  isOwner: boolean;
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

export async function fetchCloudPhotos(): Promise<CloudPhoto[]> {
  const client = getClient();
  if (!client) return [];
  try {
    const { data, error } = await client
      .from(PHOTO_TABLE)
      .select('id, storage_path, public_url, caption, sort_order, created_at')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(MAX_CLOUD_PHOTOS);
    if (error || !data) {
      return [];
    }
    return data as CloudPhoto[];
  } catch {
    return [];
  }
}

async function checkIsOwner(client: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await client
    .from(OWNER_TABLE)
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return false;
  return true;
}

export async function getCurrentOwnerSession(): Promise<OwnerSessionState> {
  const client = getClient();
  if (!client) {
    return { signedIn: false, email: null, userId: null, isOwner: false };
  }
  const { data, error } = await client.auth.getSession();
  const user = data.session?.user;
  if (error || !user) {
    return { signedIn: false, email: null, userId: null, isOwner: false };
  }
  const isOwner = await checkIsOwner(client, user.id);
  return {
    signedIn: true,
    email: user.email ?? null,
    userId: user.id,
    isOwner,
  };
}

export async function signInOwner(
  email: string,
  password: string,
): Promise<{ ok: true; email: string; isOwner: boolean } | { ok: false; error: string }> {
  const client = getClient();
  if (!client) {
    return { ok: false, error: 'Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY.' };
  }
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.user) {
    return { ok: false, error: error?.message || 'Đăng nhập thất bại. Kiểm tra email và mật khẩu.' };
  }
  const isOwner = await checkIsOwner(client, data.user.id);
  return {
    ok: true,
    email: data.user.email ?? email.trim(),
    isOwner,
  };
}

export async function signOutOwner(): Promise<void> {
  const client = getClient();
  if (!client) return;
  await client.auth.signOut();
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

export async function uploadCloudPhoto(file: File, caption = ''): Promise<CloudPhoto> {
  const client = getClient();
  if (!client) {
    throw new Error('Chưa cấu hình Supabase.');
  }
  const session = await getCurrentOwnerSession();
  if (!session.signedIn || !session.userId || !session.isOwner) {
    throw new Error('Chỉ tài khoản chủ sở hữu mới được tải ảnh lên.');
  }

  const existing = await fetchCloudPhotos();
  if (existing.length >= MAX_CLOUD_PHOTOS) {
    throw new Error(`Đã đạt giới hạn tối đa ${MAX_CLOUD_PHOTOS} ảnh.`);
  }

  const jpegBlob = await compressImageToSquareJpeg(file, 900, 0.86);
  const storagePath = `photos/${createSafeUuid()}.jpg`;

  const { error: uploadErr } = await client.storage
    .from(PHOTO_BUCKET)
    .upload(storagePath, jpegBlob, {
      contentType: 'image/jpeg',
      cacheControl: '3600',
      upsert: false,
    });
  if (uploadErr) {
    throw new Error(`Tải ảnh lên kho thất bại: ${uploadErr.message}`);
  }

  const { data: pubData } = client.storage.from(PHOTO_BUCKET).getPublicUrl(storagePath);
  const publicUrl = pubData.publicUrl;
  const cleanCaption = caption.trim().replace(/\s+/g, ' ').slice(0, 60);
  const nextOrder = existing.length > 0 ? Math.max(...existing.map((p) => p.sort_order)) + 1 : 0;

  const { data: inserted, error: dbErr } = await client
    .from(PHOTO_TABLE)
    .insert({
      storage_path: storagePath,
      public_url: publicUrl,
      caption: cleanCaption,
      sort_order: nextOrder,
      uploaded_by: session.userId,
    })
    .select('id, storage_path, public_url, caption, sort_order, created_at')
    .single();

  if (dbErr || !inserted) {
    // Clean up orphaned storage file if DB insert or 20-photo trigger rejected it
    await client.storage.from(PHOTO_BUCKET).remove([storagePath]);
    const msg = dbErr?.message ?? 'Không lưu được thông tin ảnh.';
    if (msg.includes('PHOTO_LIMIT_REACHED')) {
      throw new Error(`Đã đạt giới hạn tối đa ${MAX_CLOUD_PHOTOS} ảnh.`);
    }
    throw new Error(`Lưu metadata ảnh thất bại: ${msg}`);
  }

  return inserted as CloudPhoto;
}

export async function deleteCloudPhoto(photo: CloudPhoto): Promise<void> {
  const client = getClient();
  if (!client) {
    throw new Error('Chưa cấu hình Supabase.');
  }
  const { error: dbErr } = await client.from(PHOTO_TABLE).delete().eq('id', photo.id);
  if (dbErr) {
    throw new Error(`Không xóa được ảnh: ${dbErr.message}`);
  }
  await client.storage.from(PHOTO_BUCKET).remove([photo.storage_path]);
}
