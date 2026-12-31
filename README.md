# Sổ cầu lông

Web app ghi điểm, xếp hạng, chia tiền và xem lại video cho nhóm bạn đánh cầu lông. Làm cho điện thoại, giao diện tiếng Việt.

**Dùng thử:** https://lou1028.github.io/SingleBadminton/

Đây là dự án cá nhân, mã nguồn mở theo giấy phép [MIT](LICENSE). Bạn có thể sao chép về dùng cho nhóm của mình.

## Chức năng

| Tab | Làm được gì |
|---|---|
| **Tổng quan** | Bốn người trên một sân cầu với Elo, thắng thua, phong độ. Bảng xếp hạng cá nhân và đội, bảng đối đầu, biểu đồ Elo, lịch sử trận. Lọc theo tất cả / tháng / buổi và đơn / đôi. Chạm vào một người để mở hồ sơ. |
| **Nhập điểm** | Chọn người, điểm chạm (11, 15, 21, 31 hoặc số khác), đội thắng, điểm đội thua rồi lưu. Bỏ trống ngày thì tính là hôm nay. Sửa và xóa được trận nhập sai. Nhập nhiều trận một lần bằng cách dán chữ hoặc chọn file `.txt`. |
| **Chi phí** | Tiền sân, tiền cầu, chia đều hoặc theo số trận, sao chép gửi Zalo, xem lại từng ngày. |
| **Video** | Tự đọc playlist YouTube, buổi mới nhất hiện lớn ở trên kèm kết quả ngày đó. Gắn thêm link theo ngày được. |

Ai có đường link đều xem được. Chỉ người đã đăng nhập mới thêm, sửa, xóa. Máy khác tự cập nhật khi có thay đổi.

### Nhập nhiều trận một lần

Tab **Nhập điểm → Nhập nhiều trận từ chữ hoặc file**. Ngày ghi một dòng riêng, dưới đó mỗi dòng một trận theo đúng thứ tự đã đánh:

```
23/12/2026
Khoa 10-12 Lương
Lương Khoa 21-19 Huy Quân

26/12
Huy+Quân 21-15 Khoa+Lương
```

Tên gõ không dấu cũng được, nhưng người chơi phải có sẵn trong danh sách thành viên. Trận đã có (cùng ngày, người và tỉ số) được bỏ qua, nên gửi lại cùng một file không bị trùng.

## Công nghệ

- HTML, CSS, JavaScript thuần, không cần build
- [Supabase](https://supabase.com): Postgres, đăng nhập, Row Level Security, Realtime
- YouTube IFrame Player API, không cần API key
- GitHub Pages

## Tự cài cho nhóm của bạn

### 1. Supabase
1. Tạo project mới tại https://supabase.com.
2. **SQL Editor**: dán toàn bộ [`supabase/schema.sql`](supabase/schema.sql) rồi bấm **Run**.
3. **Authentication → Sign In / Providers**: **tắt "Allow new users to sign up"** và giữ Anonymous sign-ins ở trạng thái tắt. Nếu để bật, người lạ có thể tự đăng ký rồi sửa dữ liệu.
4. **Authentication → Users → Add user**: tạo email và mật khẩu cho người ghi điểm, chọn **Auto Confirm User**.

### 2. Cấu hình
Sửa `config.js`:

```js
window.APP_CONFIG = {
  DATA_SOURCE: "supabase",
  SUPABASE_URL: "https://xxxx.supabase.co",
  SUPABASE_KEY: "sb_publishable_xxxx",
  YOUTUBE_PLAYLIST: "PLxxxx",
};
```

Publishable key được phép công khai vì quyền ghi do Row Level Security kiểm soát. **Không bao giờ** đưa `sb_secret_...` hoặc `service_role` key vào repo.

Đặt `DATA_SOURCE: "demo"` thì app chạy thử với dữ liệu mẫu, lưu ngay trên máy.

### 3. GitHub Pages
1. Đưa toàn bộ file lên repo, `index.html` nằm ngoài cùng.
2. **Settings → Pages**: Source chọn **Deploy from a branch**, nhánh `main`, thư mục `/ (root)`.
3. Mở `https://<tên-github>.github.io/<tên-repo>/`, đăng nhập, rồi thêm thành viên ở cuối tab Tổng quan.

### Nâng cấp từ bản cũ
Chạy lại `supabase/schema.sql`. File này chạy nhiều lần được và không xóa dữ liệu.

## Chạy trên VPS bằng Docker (không cần Supabase)

Thư mục `vps/` có API Node nhỏ kèm Postgres, phục vụ luôn giao diện web. `docker-compose.yml` dùng Traefik có sẵn của Coolify (mạng `coolify`) để cấp HTTPS.

```bash
# .env: DOMAIN=ten-mien-cua-ban  và  DB_PASSWORD=chuỗi-ngẫu-nhiên
docker compose up -d --build                                   # chạy hoặc cập nhật
docker compose exec app node set-password.js ban@example.com   # tạo tài khoản / đổi mật khẩu
docker compose exec -T app node import.js < export.json        # nhập dữ liệu xuất từ Supabase
docker compose exec -T badminton-db pg_dump -U caulong caulong > backup.sql   # sao lưu
```

Playlist YouTube của bản VPS nằm ở `vps/config.js`.

### Hai trang, một database

Trang GitHub Pages và trang VPS cùng đọc và ghi vào nguồn ghi ở `DATA_SOURCE`. Khi nguồn là `"vps"`, `VPS_API` trong `config.js` là địa chỉ API trên VPS, và tên miền GitHub Pages phải có trong `ALLOWED_ORIGINS` (`.env`, cách nhau bằng dấu phẩy).

**Chuyển từ VPS về Supabase:**

1. Tạm ngừng nhập điểm, rồi chạy `docker compose exec -T app node export-supabase.js > supabase-import.sql`.
2. Dán nội dung file vào Supabase → **SQL Editor** → **Run**. Lệnh này thay toàn bộ dữ liệu cũ trên Supabase bằng dữ liệu của VPS.
3. Đổi `DATA_SOURCE` thành `"supabase"` ở cả `config.js` (rồi push lên `main`) và `vps/config.js` (rồi chạy `docker compose up -d --build`).

Tài khoản đăng nhập của hai bên là riêng, không được chép theo.

## Playlist YouTube

- Playlist và video để ở chế độ **Công khai** hoặc **Không công khai (unlisted)**. Video riêng tư sẽ không hiện.
- Đặt tiêu đề có ngày, ví dụ `ngày 27 tháng 11, 2026` hoặc `27/11/2026`. App dựa vào ngày này để xếp video mới nhất lên đầu và ghép với kết quả trận.
- Thêm video vào playlist là app tự có, không cần sửa code. Trình phát đọc được tối đa khoảng 200 video.

## Cách tính

- **Elo:** mỗi người bắt đầu từ 1.000, hệ số K = 32. Trận đôi lấy Elo trung bình của đội, hai người cùng cộng hoặc trừ như nhau. Tỉ số chênh lệch không ảnh hưởng.
- **Xếp hạng:** "Tất cả" xếp theo Elo hiện tại; "Tháng" và "Buổi" xếp theo số Elo kiếm được trong khoảng đó. Bảng đội xếp theo tỉ lệ thắng.
- **Chia tiền:** phần mỗi người được làm tròn lên 1.000đ.

Mọi thống kê được tính lại từ danh sách trận, không lưu riêng, nên sửa hay xóa một trận là số liệu tự đúng lại.

## Cấu trúc mã nguồn

| File | Vai trò |
|---|---|
| `index.html`, `style.css` | Khung trang và giao diện |
| `app.js` | Khởi động, chuyển tab, đăng nhập |
| `store.js` | Đọc và ghi dữ liệu (VPS, Supabase hoặc chạy thử) |
| `stats.js` | Elo, xếp hạng, đối đầu, chia tiền |
| `charts.js` | Biểu đồ SVG |
| `dashboard.js`, `profile.js`, `entry.js`, `bulk.js`, `money.js`, `videos.js` | Từng màn hình |
| `util.js` | Hàm dùng chung |
| `supabase/schema.sql` | Bảng, ràng buộc, quyền truy cập |

Muốn chạy trên máy: mở terminal trong thư mục dự án, chạy `python -m http.server` rồi vào http://localhost:8000. Mở thẳng `index.html` cũng xem được, trừ phần video.

## Đóng góp

Báo lỗi hoặc góp ý ở mục **Issues**. Pull request luôn được hoan nghênh.
