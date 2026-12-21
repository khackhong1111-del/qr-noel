# Hướng dẫn chuyển & chạy dự án trên `PC-MAIN` (`DESKTOP-D1JJCNV`)

Dự án **Cây Voxel QR 4 Mùa + Trang quà tặng `/noel` + Quản trị `/admin`** (Vite + Vanilla TypeScript + Three.js + MediaPipe Hands + Supabase).

- **GitHub Repo:** <https://github.com/khackhong1111-del/qr-noel>
- **Live GitHub Pages:**
  - Trang Cây QR 4 Mùa (`/`): <https://khackhong1111-del.github.io/qr-noel/>
  - Trang quà tặng 3D (`#/noel`): <https://khackhong1111-del.github.io/qr-noel/#/noel>
  - Trang đăng nhập / quản lý ảnh (`#/admin`): <https://khackhong1111-del.github.io/qr-noel/#/admin>

---

## Cách 1 — Dùng gói ZIP di động (khuyến nghị, có sẵn `.env.local` & `.git`)

1. Chép file `handoff_pc\QR_Code_Noel_PC-MAIN_v16.zip` sang `PC-MAIN` (USB, Google Drive, Tailscale, hoặc chia sẻ LAN).
2. Kiểm tra mã băm SHA-256 (tùy chọn) đối chiếu với `handoff_pc\SHA256SUMS.txt`.
3. Giải nén ra bất kỳ thư mục nào trên `PC-MAIN` (ví dụ `D:\Projects\QR code noel` hoặc `%USERPROFILE%\Desktop\QR code noel`).
   - Gói đã bao gồm mã nguồn đầy đủ, `public/mediapipe/` (chạy AI nhận diện tay offline không cần tải lại), `.git/` (giữ nguyên lịch sử commit + remote `origin`), và `.env.local` (kết nối Supabase local sẵn sàng).
   - Không kèm `node_modules/`, `dist/`, `backups/` để file nhẹ.
4. Nhấp đúp **`Setup-PC-MAIN.bat`** để tự động:
   - Kiểm tra Node.js LTS & `npm.cmd`
   - Xác nhận `.env.local`
   - Cài đặt `node_modules` (`npm.cmd ci`)
   - Chạy `npm.cmd run build` (`tsc --noEmit && vite build`) kiểm tra lỗi
   - Tạo shortcut **`Mo-Cay-QR-4-Mua`** ngoài Desktop của `PC-MAIN`
   - Hỏi khởi động server ngay (`Y/N`)

---

## Cách 2 — Clone trực tiếp từ GitHub

```powershell
git clone https://github.com/khackhong1111-del/qr-noel.git "QR code noel"
cd "QR code noel"
.\Setup-PC-MAIN.bat
```

> Lưu ý: Bản `git clone` không chứa `.env.local` (vì repo GitHub là public). Web vẫn chạy bình thường với **8 thẻ ảnh & lời chúc mặc định**. Nếu cần kết nối Supabase ở local, sao chép `.env.example` thành `.env.local` rồi điền `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`.

---

## Cách sử dụng hằng ngày trên `PC-MAIN`

- **Mở nhanh server LAN + mã QR cho iPhone/iPad:** nhấp đúp shortcut **`Mo-Cay-QR-4-Mua`** trên Desktop (hoặc chạy `Mo-Cay-QR-4-Mua.bat` trong thư mục dự án).
  - Local Trang chủ: `http://localhost:5173/`
  - Local Noel: `http://localhost:5173/#/noel`
  - Local Admin: `http://localhost:5173/#/admin`
- **Build kiểm tra:** `npm.cmd run build`
- **Cập nhật & deploy GitHub Pages:** `git push origin main` (GitHub Actions tự build bằng GitHub Secrets `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`, sau đó deploy tự động).

---

## Điều khiển cử chỉ tay mới nhất trên `/noel` (v16 — không cần con trỏ 3D)

- **`🖐️` (1 tay xòe):** Bung thiên hà ảnh và xoay mượt theo tay; ảnh ở gần tâm tự sáng vàng.
- **`🖐️` + tay kia trỏ `☝️` / `👈` / `👉`:** Hướng ngón trỏ về phía nào sẽ tự chiếu sáng vàng và làm chậm trôi thiên hà; giữ ổn định **`0.45s`** sẽ tự khóa & phóng to đúng bức ảnh phía đó.
- **Hạ tay trỏ (chỉ giữ `🖐️`):** Tự thu ảnh về thiên hà để xoay chọn ảnh khác.
- **`🤏` (chụm ngón):** Chọn/phóng to ngay bức ảnh đang sáng vàng.
- **`👀` (2 tay làm ống nhòm):** Lật thẻ **180°** mở khóa lời chúc riêng kèm chuông nhạc.
- **`✊` (nắm tay):** Thu về cây thông Giáng Sinh.
- **`✌️` (2 ngón):** Chuyển tông màu Giáng Sinh ấm áp.
- **Fallback không camera:** Kéo chuột/chạm để xoay, chạm ảnh để phóng to, nhấn giữ `450ms` hoặc bấm `Space`/`Enter` để lật lời chúc, bấm `M` để bật/tắt nhạc.

---

## Bảo mật & Lưu ý Git

- Tuyệt đối **không** commit `.env.local` hoặc thư mục `handoff_pc/` lên GitHub (đã được chặn trong `.gitignore`).
- GitHub Pages lấy thông tin Supabase an toàn từ **Repository Settings → Secrets and variables → Actions** (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- Chi tiết cài đặt đa tài khoản Supabase (5–10 thành viên + 1 Chủ Tổng): xem [`DEPLOY_GUIDE.md`](DEPLOY_GUIDE.md).
