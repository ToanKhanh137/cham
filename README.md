# Chấm

Tranh pixel cộng tác thời gian thực, có minigame nhiều người chơi.
BTL môn Công nghệ Web và dịch vụ trực tuyến (IT4409), kỳ 2026.1, nhóm 29.

Mỗi người đặt một ô màu rồi chờ vài giây mới được đặt tiếp, cả phòng thấy ngay. Ai cũng mở được phòng riêng, mời người khác vào bằng mã / link / QR rồi chơi:

- **Tự do**: vẽ chung, không thắng thua.
- **Chiếm đất**: 2–4 đội xuất phát từ các góc, chỉ đặt được ô kề ô đội mình. Hết giờ đội giữ nhiều ô nhất thắng.
- **Chép tranh**: các đội chép cùng một tranh mẫu, khớp 100% trước thì thắng, tô lem bị trừ điểm.

Ý tưởng tranh chung lấy cảm hứng từ r/place.

## Thành viên

| Họ tên               | MSSV     |
| -------------------- | -------- |
| Nguyễn Khánh Toàn    | 20235847 |
| Đào Nhật Hưng        | 20235737 |
| Trần Việt Gia Khánh  | 20235756 |
| Trịnh Ngọc Hoàng Nam | 20235793 |

## Công nghệ

React + Vite + Canvas, Socket.IO, Node.js + Express, MongoDB + Mongoose, JWT + bcrypt, Docker + Nginx, GitHub Actions.

## Chạy ở máy

Cần Node.js 22 trở lên.

```bash
# cửa sổ 1
cd server
npm install
npm run dev:mem

# cửa sổ 2
cd client
npm install
npm run dev
```

Mở http://localhost:5173. `dev:mem` tự dựng MongoDB nên không cần cài Mongo, lần đầu chạy hơi lâu vì phải tải về. Tài khoản admin để thử: `admin` / `chamadmin123`.

Máy có sẵn MongoDB thì chép `server/.env.example` thành `server/.env`, sửa `MONGO_URI`, rồi `npm run seed` và `npm run dev`.

## Thư mục

```
client/src
  components/   PixelBoard (vùng vẽ) và mấy component dùng chung
  room/         màn phòng chơi: sảnh chờ, màn chơi, kết quả, useRoom (đồng bộ tranh)
  pages/        các trang còn lại
  lib/          bảng màu, giải mã gói nhị phân, kiểm tra luật phía client
server/src
  game/         lõi game, không phụ thuộc Express/Socket.IO
    modes/      mỗi chế độ một file luật
  sockets/      sự kiện Socket.IO
  controllers/, routes/, models/, middlewares/, utils/
server/scripts  seed, dev-mem, smoke, loadtest
server/test     test luật chơi
```

Thêm chế độ mới: viết một file trong `server/src/game/modes/` cùng dạng với 3 file đang có, khai báo ở `modes/index.js`, thêm mô tả ở `client/src/lib/modes.js`.

## Test

```bash
cd server
npm test          # test luật chơi, API và khôi phục phòng (tự dựng MongoDB, lần đầu tải hơi lâu)
npm run smoke     # chạy thử các luồng chính trên server đang chạy ở cổng 4000
```

Tải thử (server phải chạy với `GUEST_RATE_LIMIT=5000`):

```bash
npm run loadtest -- --clients 1000 --seconds 60
```

Kết quả đo ngày 14/12 trên laptop i7-8750H, 8 GB RAM, Windows 10. Server và bot chạy chung một máy (qua localhost), tranh 250×250, mỗi bot chờ 5 giây giữa hai lần đặt.

| Số bot | Thời gian | Vào được  | Ô/giây | Trễ p50 / p95 / p99 (ms) | Event loop p99 (ms) | RAM server (MB) |
| ------ | --------- | --------- | ------ | ------------------------ | ------------------- | --------------- |
| 200    | 45 s      | 200/200   | 37     | 74 / 125 / 133           | 56                  | 106             |
| 500    | 60 s      | 500/500   | 89     | 82 / 134 / 143           | 59                  | 149             |
| 1000   | 60 s      | 1000/1000 | 166    | 100 / 150 / 163          | 98                  | 220             |

- Không bot nào rớt kết nối giữa chừng. Vài ô bị từ chối là do đặt trùng màu ô đang có, không phải lỗi.
- Trễ được tính từ lúc bot gửi ô tới lúc chính nó nhận lại ô đó trong gói phát cho cả phòng. Server gộp gói 100 ms một lần nên trung bình đã có sẵn khoảng 50 ms chờ.
- Trên Windows bộ hẹn giờ có độ phân giải khoảng 15 ms nên event loop lúc không tải cũng đã đo ra khoảng 30 ms.
- Bot chiếm CPU chung với server nên số đo này hơi bất lợi cho server. Đo trên máy chủ thật với bot chạy từ máy khác: issue #23.

| Môi trường | Bot vào phòng | Rớt giữa chừng | Ô/giây | Trễ đặt ô → thấy ô, p50 / p95 / p99 | Event loop p99 cao nhất | RAM server cao nhất |
| Local | 1.000/1.000 | 0 | 166 | 100 / 150 / 163 ms | 98 ms | 220 MB |
| Azure East Asia qua HTTPS | 1.000/1.000 | 0 | 157 | 206 / 403 / 729 ms | 157,3 ms | 200 MB |
Nhận xét: Azure xử lý trung bình 157 ô/giây, thấp hơn local khoảng 5,4%. Khác biệt rõ nhất ở các thao tác chậm: p95 tăng từ 150 lên 403 ms, p99 từ 163 lên 729 ms. Đây là độ trễ từ lúc bot gửi ô đến khi thấy ô được phát lại, bao gồm cả đường truyền từ laptop đến Azure. Trong lượt Azure, bot đặt thành công 12.594 ô và có 49 lượt đặt bị từ chối; số kết nối bị rớt vẫn là 0.

## Deploy

Máy ảo Linux có Docker:

```bash
git clone <repo> ~/cham && cd ~/cham
cp .env.example .env        # điền JWT_SECRET, ADMIN_PASSWORD
docker compose up -d --build
docker compose exec server node scripts/seed.js
```

HTTPS: trỏ tên miền về máy ảo, lấy chứng chỉ bằng `certbot certonly --standalone -d <ten-mien>`, điền `DOMAIN` vào `.env` rồi chạy

```bash
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build
```

GitHub Actions: `ci.yml` chạy test, smoke test, lint và build mỗi lần push. `deploy.yml` tự deploy sau khi CI trên `main` qua, cần đặt biến `DEPLOY_HOST`, `DEPLOY_USER` và secret `DEPLOY_SSH_KEY` trong Settings của repo.

Khi có push vào main, GitHub Actions chạy CI. Nếu CI thành công, workflow Deploy kết nối VM qua Tailscale và SSH, cập nhật đúng commit, chạy Docker Compose với cấu hình HTTPS rồi kiểm tra /api/health. Các biến và khóa triển khai được quản lý trong GitHub Actions Variables/Secrets.
