# Hướng dẫn đưa web lên Internet 24/7 (GitHub Pages HTTPS + Supabase Free)

Toàn bộ dự án chạy **24/7 bằng HTTPS** (tắt laptop vẫn xem được từ mọi điện thoại/mạng 4G, **bật được Camera tay trên cả iPhone/iPad/Android**), kèm **1 tài khoản chủ sở hữu duy nhất** để đăng nhập & quản lý **tối đa 20 ảnh kỷ niệm**.

---

## Bước 1 — Tạo kho ảnh & tài khoản chủ trên Supabase Free (2 phút)
1. Vào <https://supabase.com>, đăng nhập và tạo 1 project mới (chọn gói **Free**, region **Singapore**).
2. Vào **SQL Editor → New query**, mở file [`supabase/schema.sql`](supabase/schema.sql), dán toàn bộ vào rồi bấm **Run**.
   - Script này tự khóa bảng `app_owner` duy nhất **1 dòng** (1 chủ), tạo bucket `noel-photos`, bật bảo mật RLS và đặt trigger **chặn cứng tối đa 20 ảnh**.
3. Vào **Authentication → Sign In / Providers → Email** (hoặc Auth Settings) và **TẮT tính năng cho phép người lạ tự đăng ký (Allow new users to sign up)**.
4. Vào **Authentication → Users → Add user → Create new user**: tạo **1 tài khoản chủ** (Email + mật khẩu mạnh, tích **Auto Confirm User**).
5. Quay lại **SQL Editor**, chạy lệnh gắn quyền chủ (thay bằng email vừa tạo):
   ```sql
   INSERT INTO public.app_owner (user_id, display_name)
   SELECT id, 'Chủ sở hữu' FROM auth.users
   WHERE email = 'your-owner@email.com';
   ```
6. Vào **Project Settings → API**, sao chép:
   - `Project URL` → dùng cho **`VITE_SUPABASE_URL`**
   - `anon / publishable key` → dùng cho **`VITE_SUPABASE_ANON_KEY`** (an toàn khi đặt ở frontend vì RLS đã khóa quyền ghi/xóa chỉ cho tài khoản chủ).

---

## Bước 2 — Đưa code lên GitHub Pages (1 phút)
1. Đăng nhập GitHub CLI trên laptop:
   ```powershell
   gh auth login
   ```
2. Khởi tạo Git và tạo repo public mới trên GitHub (ví dụ `qr-noel`):
   ```powershell
   cd "C:\Users\V\Desktop\QR code noel"
   git init -b main
   git add .
   git commit -m "Deploy 4-season QR tree + noel.js + Supabase 20 photos"
   gh repo create qr-noel --public --source=. --remote=origin --push
   ```
3. Mở repo trên GitHub → **Settings → Secrets and variables → Actions → New repository secret**, thêm 2 secret:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Vào **Settings → Pages → Source**, chọn **`GitHub Actions`**.
5. Vào tab **Actions → Deploy to GitHub Pages → Run workflow** để build và phát hành lần đầu.

---

## Bước 3 — Sử dụng link HTTPS công khai
Sau ~1 phút, GitHub cấp link cố định dạng:
- **Trang Cây QR 4 Mùa:** `https://<ten-github>.github.io/<ten-repo>/`
- **Trang quà tặng `noel.js` (Camera tay tự bật):** `https://<ten-github>.github.io/<ten-repo>/#/noel`
- **Trang đăng nhập chủ quản lý 20 ảnh:** `https://<ten-github>.github.io/<ten-repo>/#/admin`

Mã QR trên cây 4 mùa **tự động trỏ sang link `https://.../#/noel`** nên bất kỳ máy nào quét (không cần chung Wi-Fi hay Tailscale) đều xem được ngay!

---

## Kiểm thử kết nối Supabase ở máy local (tùy chọn)
Sao chép `.env.example` thành `.env.local`, điền 2 biến Supabase rồi chạy lại `Mo-Cay-QR-4-Mua.bat`.
