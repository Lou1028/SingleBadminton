# Sổ điểm cầu lông

Web app ghi điểm cho nhóm bạn: HTML/CSS/JS thuần, dữ liệu trên Supabase, chạy bằng GitHub Pages.

## Tiến độ
- [x] Bước 1: nhập trận, tự tạo buổi theo ngày, đăng nhập, RLS
- [ ] Bước 2: quản lý thành viên (thêm, sửa, ẩn)
- [ ] Bước 3: sửa / xóa trận
- [ ] Bước 4: bảng xếp hạng (buổi, tháng, tất cả; đơn và đội)
- [ ] Bước 5: tự cập nhật (Realtime)

## Chạy thử (chưa cần Supabase)
Mở `index.html` bằng trình duyệt. Có sẵn 8 tên mẫu, dữ liệu chỉ lưu trên máy đó.

## 1. Tạo Supabase
1. Vào https://supabase.com, tạo project mới.
2. **SQL Editor** → dán nội dung `supabase/schema.sql` → **Run**.
3. Thêm thành viên thật: sửa dòng `insert` ở cuối file SQL, bỏ `--` rồi chạy riêng dòng đó.

## 2. Tài khoản đăng nhập (quan trọng)
1. **Authentication** → phần cài đặt đăng ký → **tắt "Allow new users to sign up"**.
   Nếu để bật, bất kỳ ai cũng tự đăng ký rồi thêm/sửa/xóa được.
2. Giữ **Anonymous sign-ins** ở trạng thái tắt.
3. **Authentication → Users → Add user**: tạo email + mật khẩu cho người được ghi điểm
   (chọn tự xác nhận email, "Auto Confirm User").

## 3. Cấu hình app
Lấy **Project URL** và **publishable key** (hoặc anon key) trong phần API Keys, dán vào `config.js`.

Key này được phép công khai vì quyền ghi do RLS kiểm soát.
**Không** dùng secret key / service_role key.

## 4. Deploy lên GitHub Pages
1. Tạo repository mới trên GitHub.
2. **Add file → Upload files**: kéo toàn bộ file trong thư mục này lên (`index.html` phải ở ngoài cùng), bấm **Commit**.
3. **Settings → Pages** → Source: **Deploy from a branch**, chọn `main` và `/ (root)` → **Save**.
4. Đợi 1–2 phút, mở `https://<tên-github>.github.io/<tên-repo>/` trên điện thoại.
5. Chọn "Thêm vào màn hình chính" để mở nhanh như app.

## Cách nhập một trận
Chọn Đơn/Đôi → chạm người (người đầu vào đội A, sau đó đội B) → chọn đội thắng →
chạm điểm đội thua → **Lưu trận**. Tỉ số khác (ví dụ ván 15 điểm) thì gõ thẳng vào ô điểm.

