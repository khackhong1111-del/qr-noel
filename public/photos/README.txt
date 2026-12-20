Hướng dẫn thêm ảnh kỷ niệm cố định cho trang /noel:

1. Chép các file ảnh (.jpg, .png, .webp) vào thư mục này (public/photos/).
   Ví dụ: photo1.jpg, photo2.jpg, ...
2. Mở file manifest.json và liệt kê tên file, ví dụ:
   [
     "photo1.jpg",
     "photo2.jpg"
   ]
   Hoặc dạng đối tượng nếu muốn gắn nhạc nền riêng (public/music.mp3):
   {
     "photos": ["photo1.jpg", "photo2.jpg"],
     "music": "/music.mp3"
   }

Nếu manifest.json để trống [], trang /noel sẽ tự tạo 8 thẻ ảnh minh họa mùa Giáng Sinh lung linh và cho phép thêm ảnh tạm thời ngay trên trình duyệt bằng nút "Thêm ảnh của bạn".
