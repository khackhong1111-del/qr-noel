-- =============================================================================
-- SUPABASE SCHEMA: CÂY VOXEL QR 4 MÙA + NOEL.JS (1 CHỦ SỞ HỮU • TỐI ĐA 20 ẢNH)
-- =============================================================================
-- HƯỚNG DẪN CÀI ĐẶT (chỉ làm đúng 1 lần trên Supabase Free):
-- 1. Tạo dự án mới trên https://supabase.com (chọn gói Free, region Singapore).
-- 2. Vào SQL Editor -> New query -> dán toàn bộ file này -> bấm Run.
-- 3. Vào Authentication -> Providers -> Email:
--    - TẮT "Enable Email Signups" (hoặc tắt Sign-ups trong Auth Settings) để
--      người lạ không thể tự đăng ký tài khoản.
-- 4. Vào Authentication -> Users -> Add user -> Create new user:
--    - Nhập email & mật khẩu mạnh cho DUY NHẤT tài khoản chủ sở hữu.
--    - Tích "Auto Confirm User".
-- 5. Chạy câu lệnh SQL sau (thay đúng email của bạn) để khóa quyền chủ:
--      INSERT INTO public.app_owner (user_id, display_name)
--      SELECT id, 'Chủ sở hữu' FROM auth.users
--      WHERE email = 'your-owner@email.com';
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Bảng khóa duy nhất 1 tài khoản chủ sở hữu (ràng buộc singleton)
create table if not exists public.app_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null default 'Chủ sở hữu',
  created_at timestamptz not null default now()
);

-- Hàm kiểm tra người đang đăng nhập có phải tài khoản chủ hay không
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.app_owner
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_owner() from public;
grant execute on function public.is_owner() to anon, authenticated;

-- 2. Bảng lưu danh sách ảnh kỷ niệm dùng chung (tối đa 20 ảnh)
create table if not exists public.noel_photos (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  public_url text not null,
  caption text not null default '' check (char_length(caption) <= 60),
  sort_order integer not null default 0,
  uploaded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

-- Trigger khóa cứng tối đa 20 ảnh ngay trên database (chống race condition khi tải song song)
create or replace function public.enforce_max_20_noel_photos()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(904202520);
  if (select count(*) from public.noel_photos) >= 20 then
    raise exception 'PHOTO_LIMIT_REACHED: Maximum 20 photos allowed';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_noel_photos_max_20 on public.noel_photos;
create trigger trg_noel_photos_max_20
  before insert on public.noel_photos
  for each row
  execute function public.enforce_max_20_noel_photos();

-- 3. Bật Row Level Security (RLS)
alter table public.app_owner enable row level security;
alter table public.noel_photos enable row level security;

drop policy if exists "Owner can read own row" on public.app_owner;
create policy "Owner can read own row"
  on public.app_owner
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Public can view noel photos" on public.noel_photos;
create policy "Public can view noel photos"
  on public.noel_photos
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Owner can insert noel photos" on public.noel_photos;
create policy "Owner can insert noel photos"
  on public.noel_photos
  for insert
  to authenticated
  with check (public.is_owner() and uploaded_by = auth.uid());

drop policy if exists "Owner can update noel photos" on public.noel_photos;
create policy "Owner can update noel photos"
  on public.noel_photos
  for update
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "Owner can delete noel photos" on public.noel_photos;
create policy "Owner can delete noel photos"
  on public.noel_photos
  for delete
  to authenticated
  using (public.is_owner());

-- 4. Tạo public bucket noel-photos (tối đa 5MB/file, chỉ nhận ảnh JPG/PNG/WebP)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'noel-photos',
  'noel-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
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

drop policy if exists "Owner upload noel-photos bucket" on storage.objects;
create policy "Owner upload noel-photos bucket"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'noel-photos' and public.is_owner());

drop policy if exists "Owner update noel-photos bucket" on storage.objects;
create policy "Owner update noel-photos bucket"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'noel-photos' and public.is_owner())
  with check (bucket_id = 'noel-photos' and public.is_owner());

drop policy if exists "Owner delete noel-photos bucket" on storage.objects;
create policy "Owner delete noel-photos bucket"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'noel-photos' and public.is_owner());
