# Emptee Studio

Emptee Studio là website âm nhạc tương tác được xây dựng cho niên luận chuyên ngành. Dự án tập trung vào trải nghiệm nghe nhạc, Rhythm Game D/F/J/K, Piano Studio và bảng xếp hạng.

## Chức năng đã hoàn thiện

- Thư viện nhạc: tìm kiếm, lọc thể loại, hàng đợi và trình phát toàn cục.
- Trang quản lý bài hát: thêm, xem, sửa, xóa và tìm kiếm dữ liệu trong MySQL.
- Phân quyền `admin`: chỉ quản trị viên thấy và truy cập trang CRUD; API ghi dữ liệu cũng kiểm tra quyền.
- Thư viện tự cập nhật bằng Socket.IO khi admin thêm, sửa hoặc xóa bài hát.
- Spotify Embed trong thư viện; nội dung Spotify được tách khỏi nguồn dùng cho Rhythm Game.
- Rhythm Game: chọn bài, Easy/Normal/Hard, chấm Perfect/Good/Miss, combo, accuracy và grade.
- Lưu thành tích vào MySQL và hiển thị leaderboard có bộ lọc độ khó.
- Đăng ký/đăng nhập bảo mật bằng access token ngắn hạn và refresh token HttpOnly xoay vòng.
- Khóa tài khoản tạm thời khi đăng nhập sai nhiều lần, rate limit và security headers.
- Socket.IO real-time cho số người online và cập nhật leaderboard tức thời.
- Piano Studio: 13 phím, nhiều waveform, octave, volume, sustain, release và metronome.
- Ghi, phát lại, lưu và khôi phục phần trình diễn Piano bằng trình duyệt.
- Giao diện responsive cho máy tính và thiết bị nhỏ.

Phạm vi cuối không bao gồm phân tích tệp âm thanh và Beatmap Editor.

## Công nghệ

- Frontend: Vue 3, Vite, Pinia, Vue Router, Web Audio API.
- Backend: Node.js, Express, REST API.
- Database: MySQL/MariaDB.

## Cài đặt

Yêu cầu Node.js 20 trở lên và MySQL hoặc MariaDB.

```powershell
cd E:\NienLuanChuyenNganh\emptee-studio
npm run setup
Copy-Item backend\.env.example backend\.env
```

Điều chỉnh thông tin MySQL trong `backend/.env`, sau đó khởi tạo cơ sở dữ liệu:

Tạo một `JWT_SECRET` ngẫu nhiên tối thiểu 32 byte và điền vào `backend/.env`:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Khi triển khai thật, bắt buộc dùng HTTPS và đặt `COOKIE_SECURE=true`.

```powershell
npm run db:init
```

Sau khi đăng ký tài khoản quản trị, cấp quyền bằng email rồi đăng xuất và đăng nhập lại:

```powershell
npm run admin:promote -- admin@example.com
```

Lệnh này tự tạo database, bảng, 5 bài hát demo, 2 bài Spotify và 3 beatmap cho mỗi bài có thể chơi. Bài Spotify không được sinh beatmap. Bảng xếp hạng bắt đầu trống và chỉ nhận thành tích thật sau khi người dùng hoàn thành trò chơi. Dữ liệu hiện hữu không bị ghi đè.

## Chạy dự án

Mở hai cửa sổ PowerShell tại thư mục dự án.

Cửa sổ thứ nhất:

```powershell
npm run dev:backend
```

Cửa sổ thứ hai:

```powershell
npm run dev:frontend
```

Mở địa chỉ Vite hiển thị trong terminal, mặc định là `http://127.0.0.1:5173`.

## Kiểm tra trước khi nộp

Khi backend đang chạy:

```powershell
npm run verify
```

Quy trình kiểm tra gồm unit test sinh beatmap, build production và smoke test kết nối MySQL/API.

## Cấu trúc chính

```text
emptee-studio/
├── backend/
│   ├── database/       # schema và dữ liệu demo
│   ├── scripts/        # khởi tạo DB và smoke test
│   ├── db.js           # kết nối và seed MySQL
│   └── server.js       # Express REST API
└── frontend/
    └── src/
        ├── components/ # trình phát toàn cục
        ├── stores/     # Pinia player store
        ├── utils/      # âm thanh và beatmap
        └── views/      # Library, Game, Piano, Leaderboard
```

## REST API chính

- `GET /api/health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/songs`
- `POST /api/songs` (chỉ admin)
- `PUT /api/songs/:id` (chỉ admin)
- `DELETE /api/songs/:id` (chỉ admin)
- `GET /api/songs/:songId/beatmaps`
- `GET /api/beatmaps/:id`
- `POST /api/scores`
- `GET /api/leaderboard`

`POST /api/scores` yêu cầu Bearer access token. Backend tự kiểm tra giới hạn điểm/combo và tự tính grade trước khi lưu.
