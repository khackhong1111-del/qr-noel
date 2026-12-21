-- =============================================================================
-- SUPABASE SCHEMA: ĐA NGƯỜI DÙ (5–10 TÀI KHOẢN) + 1 CHỦ TỔNG • 20 ẢNH / NGƯỜI
-- =============================================================================
-- Mỗi tài khoản có:
--   - Email + mật khẩu riêng trên Supabase Auth
--   - Mã định danh @slug riêng (vd: lan-anh, minh) -> mã QR 4 mùa riêng (#/?u=slug)
--     và trang đích noel.js riêng (#/noel?u=slug)
--   - Kho tối đa 20 ảnh riêng biệt (cô lập bằng RLS + folder users/<uuid>/...)
--   - 1 tài khoản Chủ Tổng (role = 'owner') quản trị toàn bộ danh sách người dùng
--
-- HƯỚNG DẪN CÀI ĐẶT (trên Supabase Free mới):
-- 1. Vào SQL Editor -> New query -> dán toàn bộ file này -> Run.
-- 2. Vào Authentication -> Providers -> Email (hoặc Auth Settings):
--    - TẮT "Enable Email Signups" để người lạ không tự đăng ký tài khoản.
-- 3. Vào Authentication -> Users -> Add user -> Create new user:
--    - Tạo 1 tài khoản Chủ Tổng + 5–10 tài khoản Thành Viên (tích Auto Confirm User).
-- 4. Chạy câu SQL gắn quyền Chủ Tổng cho DUY NHẤT email của bạn:
--      INSERT INTO public.user_profiles (user_id, slug, display_name, default_to, default_msg, role, max_photos)
--      SELECT id, 'admin', 'Chủ sở hữu', 'My Love', 'Merry Christmas', 'owner', 20
--      FROM auth.users WHERE email = 'your-owner@email.com';
-- 5. Các thành viên còn lại chỉ cần đăng nhập /#/admin lần đầu để tự chọn @slug
--    và tải tối đa 20 ảnh của riêng mình!
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Bảng hồ sơ người dùng (khóa duy nhất 1 tài khoản Chủ Tổng role = 'owner')
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,23}$'),
  display_name text not null default '' check (char_length(display_name) <= 40),
  default_to text not null default 'My Love' check (char_length(default_to) <= 28),
  default_msg text not null default 'Merry Christmas' check (char_length(default_msg) <= 48),
  role text not null default 'member' check (role in ('owner', 'member')),
  max_photos integer not null default 20 check (max_photos between 1 and 20),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Đảm bảo toàn hệ thống chỉ có DUY NHẤT 1 tài khoản chủ tổng
create unique index if not exists idx_user_profiles_single_owner
  on public.user_profiles (role)
  where role = 'owner';

-- Hàm kiểm tra tài khoản hiện tại có phải Chủ Tổng đang hoạt động không
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_profiles
    where user_id = auth.uid()
      and role = 'owner'
      and is_active = true
  );
$$;

revoke all on function public.is_owner() from public;
grant execute on function public.is_owner() to anon, authenticated;

-- Ngăn thành viên thường tự nâng quyền role / max_photos / is_active
create or replace function public.guard_user_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_owner() then
    if new.role is distinct from old.role
       or new.max_photos is distinct from old.max_photos
       or new.is_active is distinct from old.is_active then
      raise exception 'FORBIDDEN_PROFILE_FIELD: Only owner can change role, max_photos, or is_active';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_user_profile_update on public.user_profiles;
create trigger trg_guard_user_profile_update
  before update on public.user_profiles
  for each row
  execute function public.guard_user_profile_update();

-- 2. Bảng ảnh kỷ niệm tách biệt theo từng người dùng
create table if not exists public.noel_photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.user_profiles(user_id) on delete cascade,
  owner_slug text not null,
  storage_path text not null unique,
  public_url text not null,
  caption text not null default '' check (char_length(caption) <= 60),
  wish text not null default '' check (char_length(wish) <= 240),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Nâng cấp an toàn cho database đã tạo trước đó (thêm cột lời chúc riêng cho từng ảnh)
alter table public.noel_photos
  add column if not exists wish text not null default '' check (char_length(wish) <= 240);

create index if not exists idx_noel_photos_owner_slug
  on public.noel_photos (owner_slug, sort_order, created_at);

create index if not exists idx_noel_photos_owner_id
  on public.noel_photos (owner_id);

-- Trigger khóa cứng tối đa 20 ảnh / MỖI NGƯỜI DÙNG & chống giả mạo owner_slug
create or replace function public.enforce_per_user_photo_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_slug text;
  v_max_photos integer;
  v_is_active boolean;
begin
  perform pg_advisory_xact_lock(hashtext(new.owner_id::text));

  select slug, max_photos, is_active
    into v_slug, v_max_photos, v_is_active
  from public.user_profiles
  where user_id = new.owner_id;

  if not found then
    raise exception 'PROFILE_NOT_FOUND: Please create your profile slug first';
  end if;

  if not v_is_active then
    raise exception 'ACCOUNT_DISABLED: This account has been disabled by owner';
  end if;

  new.owner_slug := v_slug;

  if (select count(*) from public.noel_photos where owner_id = new.owner_id) >= v_max_photos then
    raise exception 'PHOTO_LIMIT_REACHED: Maximum 20 photos per user';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_per_user_photo_limit on public.noel_photos;
create trigger trg_enforce_per_user_photo_limit
  before insert on public.noel_photos
  for each row
  execute function public.enforce_per_user_photo_limit();

-- Tự đồng bộ owner_slug trong noel_photos khi người dùng đổi @slug
create or replace function public.sync_photo_owner_slug()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.slug is distinct from old.slug then
    update public.noel_photos
      set owner_slug = new.slug
    where owner_id = new.user_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_photo_owner_slug on public.user_profiles;
create trigger trg_sync_photo_owner_slug
  after update of slug on public.user_profiles
  for each row
  execute function public.sync_photo_owner_slug();

-- 3. Bật Row Level Security (RLS)
alter table public.user_profiles enable row level security;
alter table public.noel_photos enable row level security;

-- user_profiles policies (không chứa email/mật khẩu nên công khai đọc slug & lời chúc mặc định)
drop policy if exists "Public can view user profiles" on public.user_profiles;
create policy "Public can view user profiles"
  on public.user_profiles
  for select
  to anon, authenticated
  using (true);

drop policy if exists "User creates own member profile" on public.user_profiles;
create policy "User creates own member profile"
  on public.user_profiles
  for insert
  to authenticated
  with check ((user_id = auth.uid() and role = 'member') or public.is_owner());

drop policy if exists "User updates own profile or owner" on public.user_profiles;
create policy "User updates own profile or owner"
  on public.user_profiles
  for update
  to authenticated
  using (user_id = auth.uid() or public.is_owner())
  with check (user_id = auth.uid() or public.is_owner());

drop policy if exists "Owner can delete profiles" on public.user_profiles;
create policy "Owner can delete profiles"
  on public.user_profiles
  for delete
  to authenticated
  using (public.is_owner());

-- noel_photos policies (công khai đọc theo slug để mọi máy quét QR đều xem được)
drop policy if exists "Public can view noel photos" on public.noel_photos;
create policy "Public can view noel photos"
  on public.noel_photos
  for select
  to anon, authenticated
  using (true);

drop policy if exists "User inserts own photos or owner" on public.noel_photos;
create policy "User inserts own photos or owner"
  on public.noel_photos
  for insert
  to authenticated
  with check (owner_id = auth.uid() or public.is_owner());

drop policy if exists "User updates own photos or owner" on public.noel_photos;
create policy "User updates own photos or owner"
  on public.noel_photos
  for update
  to authenticated
  using (owner_id = auth.uid() or public.is_owner())
  with check (owner_id = auth.uid() or public.is_owner());

drop policy if exists "User deletes own photos or owner" on public.noel_photos;
create policy "User deletes own photos or owner"
  on public.noel_photos
  for delete
  to authenticated
  using (owner_id = auth.uid() or public.is_owner());

-- 4. Tạo public bucket noel-photos (tối đa 15MB/file, nhận ảnh JPG/PNG/WebP và video MP4/WebM/MOV)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'noel-photos',
  'noel-photos',
  true,
  15728640,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read noel-photos bucket" on storage.objects;
create policy "Public read noel-photos bucket"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'noel-photos');

-- Cô lập thư mục theo từng user: users/<auth.uid()>/<file>.jpg (Chủ Tổng toàn quyền)
drop policy if exists "User upload own folder or owner" on storage.objects;
create policy "User upload own folder or owner"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'noel-photos'
    and (
      ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text)
      or public.is_owner()
    )
  );

drop policy if exists "User update own folder or owner" on storage.objects;
create policy "User update own folder or owner"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'noel-photos'
    and (
      ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text)
      or public.is_owner()
    )
  )
  with check (
    bucket_id = 'noel-photos'
    and (
      ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text)
      or public.is_owner()
    )
  );

drop policy if exists "User delete own folder or owner" on storage.objects;
create policy "User delete own folder or owner"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'noel-photos'
    and (
      ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text)
      or public.is_owner()
    )
  );
