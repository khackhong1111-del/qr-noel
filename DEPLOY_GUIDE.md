# Hướng dẫn hệ thống đa người dùng (5–10 tài khoản • 1 Chủ Tổng • 20 ảnh & QR riêng mỗi người)

Website đang chạy 24/7 trên **GitHub Pages (HTTPS)**:
- **Trang Cây QR 4 Mùa mặc định:** `https://khackhong1111-del.github.io/qr-noel/`
- **Trang quà tặng `noel.js`:** `https://khackhong1111-del.github.io/qr-noel/#/noel`
- **Trang đăng nhập / quản lý 20 ảnh:** `https://khackhong1111-del.github.io/qr-noel/#/admin`

Mỗi người dùng có:
- 1 tài khoản Email + Mật khẩu riêng
- 1 mã `@slug` duy nhất (vd: `lan-anh`, `minh`)
- 1 **link Cây QR 4 Mùa riêng** (`#/?u=lan-anh`) cho ra **mã QR hoàn toàn khác nhau**
- 1 **link `noel.js` riêng** (`#/noel?u=lan-anh`) với hiệu ứng 3D, chuyển màu Giáng Sinh ấm áp và tự bật Camera tay giống hệt nhau
- Kho **tối đa 20 ảnh** tách biệt hoàn toàn (thành viên chỉ sửa/xóa được ảnh của chính mình; **Chủ Tổng** xem/duyệt/khóa được tất cả tài khoản)

---

## Bước 1 — Cài đặt Supabase Free (chỉ làm 1 lần, ~3 phút)
1. Vào <https://supabase.com> → tạo 1 project mới (**Free**, region **Singapore**).
2. Vào **SQL Editor → New query**, dán toàn bộ file [`supabase/schema.sql`](supabase/schema.sql) → bấm **Run**.
3. Vào **Authentication → Sign In / Providers → Email** (hoặc Auth Settings) → **TẮT "Enable Email Signups"** để người lạ không thể tự đăng ký.
4. Vào **Authentication → Users → Add user → Create new user**:
   - Tạo **1 tài khoản Chủ Tổng** (email của bạn) — tích **Auto Confirm User**.
   - Tạo **5–10 tài khoản thành viên** (mỗi người 1 email + mật khẩu riêng) — tích **Auto Confirm User**.
5. Quay lại **SQL Editor**, chạy lệnh gắn quyền Chủ Tổng cho DUY NHẤT email của bạn:
   ```sql
   INSERT INTO public.user_profiles (user_id, slug, display_name, default_to, default_msg, role, max_photos)
   SELECT id, 'admin', 'Chủ sở hữu', 'My Love', 'Merry Christmas', 'owner', 20
   FROM auth.users
   WHERE email = 'your-owner@email.com';
   ```
6. Vào **Project Settings → API**, lấy 2 giá trị gửi lên GitHub Secrets (hoặc gửi cho mình gắn tự động):
   - **`VITE_SUPABASE_URL`** (`Project URL`)
   - **`VITE_SUPABASE_ANON_KEY`** (`anon` / `publishable` key — tuyệt đối **không** dùng `service_role` key!)

---

## Bước 2 — Cách từng thành viên sử dụng (5–10 người)
1. Thành viên mở `https://khackhong1111-del.github.io/qr-noel/#/admin` và đăng nhập bằng email + mật khẩu bạn cấp.
2. Lần đầu đăng nhập: tự chọn mã **`@slug`** riêng (vd `minh`, `lan-anh`), tên hiển thị và lời chúc mặc định.
3. Tải tối đa **20 ảnh kỷ niệm** của riêng mình (ảnh tự nén vuông `900×900` JPG).
4. Bấm **Copy link Cây QR** (`#/?u=lan-anh`) hoặc **Copy link `/noel`** (`#/noel?u=lan-anh`) để gửi cho người thương!
5. Khi Chủ Tổng đăng nhập `/#/admin`, sẽ thấy thêm **Bảng Quản Trị Chủ Tổng** liệt kê toàn bộ thành viên, số lượng ảnh (`X/20`), nút mở QR riêng từng người, duyệt/gỡ ảnh và khóa/mở khóa tài khoản.
