# Thiết kế API và sự kiện socket

Trình duyệt nói chuyện với server qua hai đường. Những việc hỏi-đáp một lần (đăng nhập, tạo phòng, xem trận) đi qua REST ở `/api`. Những việc diễn ra liên tục trong phòng (đặt ô, nhận ô của người khác, đổi trạng thái ván) đi qua Socket.IO ở `/socket.io`. Cả hai đều xác thực bằng cùng một access token JWT.

## 1. Quy ước chung

- Dữ liệu gửi lên và trả về là JSON, trừ hai đường dẫn trả nhị phân (tải tranh, tua lại) ghi rõ ở dưới.
- Gửi token bằng header `Authorization: Bearer <access token>`. Riêng các route `/api/auth/*` không đọc header này, vì lúc gọi refresh thì token cũ thường đã hết hạn.
- Lỗi trả về dạng `{ "message": "..." }` với câu tiếng Việt hiển thị thẳng cho người dùng được.

| Mã | Khi nào |
|---|---|
| 400 | Dữ liệu sai (thiếu trường, sai kiểu, ngoài giới hạn, JSON hỏng, body quá 64 KB) |
| 401 | Chưa gửi token, token sai chữ ký hoặc đã hết hạn |
| 403 | Có token nhưng không đủ quyền (khách gọi chức năng cần tài khoản, người thường gọi API admin, không phải chủ phòng) |
| 404 | Không có phòng / trận / tài khoản, hoặc id sai định dạng |
| 429 | Gọi quá giới hạn (đăng nhập, đăng ký, xin token khách) |

Cột **Quyền** ở các bảng dưới:

- **Ai cũng được:** không cần token.
- **Khách:** có token bất kỳ, kể cả token khách.
- **Tài khoản:** đã đăng nhập bằng tài khoản, khách bị 403.
- **Admin:** tài khoản có `role = admin`. Quyền này được hỏi lại database ở mỗi request.

## 2. REST API

### Tài khoản

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| POST | `/api/auth/register` | Ai cũng được | Đăng ký `{ username, displayName, password }`. Trả `{ accessToken, user }` và đặt cookie refresh. Giới hạn 30 lần / 15 phút / IP |
| POST | `/api/auth/login` | Ai cũng được | Đăng nhập `{ username, password }`. Trả như đăng ký. Dùng chung giới hạn với đăng ký |
| POST | `/api/auth/refresh` | Cookie `cham_rt` | Đổi refresh token lấy access token mới. Refresh token cũng được đổi mới |
| POST | `/api/auth/logout` | Cookie `cham_rt` | Xóa phiên trong database và xóa cookie. Trả 204 |
| POST | `/api/auth/guest` | Ai cũng được | Vào làm khách `{ name }`. Trả `{ accessToken, name }`, token sống 12 giờ. Giới hạn 600 lần / 15 phút / IP |
| GET | `/api/auth/me` | Khách | Thông tin người đang đăng nhập |

### Phòng

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/rooms` | Ai cũng được | Tối đa 30 phòng công khai đang mở, phòng đông người xếp trước |
| POST | `/api/rooms` | Tài khoản | Tạo phòng `{ name, mode, isPublic, width, height, cooldownMs, durationSec, teamCount, templateId }`. Mỗi chế độ có giới hạn riêng. Mỗi người tối đa 5 phòng chưa đóng. Trả `{ code }` |
| GET | `/api/rooms/mine` | Tài khoản | 50 phòng gần nhất mình tạo |
| GET | `/api/rooms/:code` | Ai cũng được | Thông tin tóm tắt của phòng (để hiện trước khi vào) |
| GET | `/api/rooms/:code/board` | Ai cũng được | Cả bức tranh hiện tại, **nhị phân**, có nén gzip |
| DELETE | `/api/rooms/:code` | Chủ phòng hoặc admin | Đóng phòng. Ai đang ở trong phòng cũng thấy phòng đóng ngay. Trả 204 |

Mã phòng gồm 6 ký tự lấy từ `A–Z` và `2–9`, đã bỏ những ký tự dễ đọc nhầm `0 O 1 I L`. Biết mã phòng là vào được, nên phòng riêng chỉ cần giữ kín mã.

### Trận và bảng xếp hạng

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/matches` | Tài khoản | 30 trận gần nhất mình đã chơi, kèm số ô mình đặt và ảnh thu nhỏ |
| GET | `/api/matches/:id` | Xem điều kiện bên dưới | Kết quả trận: đội thắng, điểm, 20 người đặt nhiều nhất |
| GET | `/api/matches/:id/replay` | Như trên | Toàn bộ lịch sử đặt ô để tua lại, **nhị phân** |
| GET | `/api/leaderboard` | Ai cũng được | 20 người thắng nhiều nhất và 20 người đặt nhiều ô nhất |

Ai xem được một trận:

- Trận của phòng công khai: ai cũng xem được.
- Trận của phòng riêng: chỉ người đã chơi trận đó (cả khách), chủ phòng và admin. Người khác chỉ biết id trận thì nhận 403.

### Tranh mẫu và quản trị

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/templates` | Ai cũng được | Danh sách tranh mẫu cho chế độ Chép tranh |
| POST | `/api/templates` | Admin | Thêm tranh `{ name, width, height, cells }`. `cells` là base64, mỗi ô 1 byte màu. Tranh 4–40 ô mỗi chiều, có ít nhất 4 ô màu |
| DELETE | `/api/templates/:id` | Admin | Xóa tranh mẫu. Phòng đã tạo từ tranh này vẫn chơi được vì phòng giữ bản sao |
| GET | `/api/admin/overview` | Admin | Số tài khoản, phòng đang mở, trận đã xong, phòng trong RAM, số socket, RAM, thời gian chạy |
| GET | `/api/admin/users?q=` | Admin | Tìm tài khoản theo tên đăng nhập hoặc tên hiển thị, tối đa 50 |
| PATCH | `/api/admin/users/:id` | Admin | Khóa / mở khóa `{ banned: true/false }`. Không khóa được admin hay chính mình. Khóa thì xóa luôn mọi phiên của người đó |
| GET | `/api/admin/rooms` | Admin | 60 phòng gần nhất, kể cả phòng riêng, kèm số người online |
| GET | `/api/health` | Ai cũng được | Tình trạng server (số phòng, socket, RAM, độ trễ event loop). Script tải thử đọc số liệu ở đây |

## 3. Sự kiện Socket.IO

Khi mở kết nối, client gửi token trong `auth: { token }`. Token sai thì server từ chối ngay lúc bắt tay, chưa vào được sự kiện nào. Mỗi kết nối gửi quá 40 tin trong 1 giây hoặc gửi gói lớn hơn 4 KB thì bị ngắt.

Các sự kiện client gửi lên đều có callback (ack): server trả kết quả qua callback thay vì phát một sự kiện riêng.

### Client gửi lên

| Sự kiện | Dữ liệu | Ai được gửi | Trả về |
|---|---|---|---|
| `room:join` | `{ code, lastSeq?, epoch? }` | Mọi người | `{ state, you, resync }` hoặc `{ error }`. Nếu gửi kèm `lastSeq` / `epoch` của lần trước thì được gửi bù các gói đã lỡ |
| `room:leave` | | Mọi người | |
| `p` | số 32 bit (vị trí + màu) | Người trong phòng | Mã kết quả: 0 là được, khác 0 là lý do bị từ chối (bảng ở mục 4) |
| `team:pick` | số thứ tự đội | Người trong phòng, lúc ở sảnh chờ | `{ ok }` |
| `pixel:who` | vị trí ô | Người trong phòng | `{ name, team }` của người đặt ô đó, hoặc `null` |
| `room:start` | | Chủ phòng / admin | Bắt đầu ván. Chế độ có đội thì mỗi đội phải có ít nhất 1 người |
| `room:shuffle` | | Chủ phòng / admin | Chia lại đội ngẫu nhiên |
| `room:again` | | Chủ phòng / admin | Về sảnh chờ để chơi ván mới |
| `room:end` | | Chủ phòng / admin | Kết thúc ván ngay (phòng Tự do: chốt tranh) |
| `room:members` | | Chủ phòng / admin | Danh sách người đang online, tối đa 300 |
| `room:kick` | slot của người cần mời ra | Chủ phòng / admin | Mời ra và chặn vào lại. Không mời được chủ phòng |
| `room:clear` | `{ x, y, w, h }` | Chủ phòng / admin | Xóa trắng một vùng, chỉ dùng ở phòng Tự do |

Bốn sự kiện đầu bảng ai trong phòng cũng gửi được. Các sự kiện còn lại chỉ dành cho chủ phòng hoặc admin. Quyền được kiểm tra ở server cho từng sự kiện, nên dù client tự gửi lệnh thì người không có quyền vẫn chỉ nhận về `{ error: 'Chỉ chủ phòng mới làm được việc này' }`.

### Server gửi xuống

| Sự kiện | Gửi cho | Khi nào | Nội dung |
|---|---|---|---|
| `b` | Cả phòng | 100 ms một lần, nếu có ô mới | Gói nhị phân các ô vừa đặt (mục 4) |
| `room:state` | Cả phòng | Bắt đầu, kết thúc, về sảnh, đóng phòng | Toàn bộ trạng thái phòng: chế độ, cấu hình, đội, điểm, giờ kết thúc, kết quả |
| `score` | Cả phòng | Mỗi giây khi đang chơi | Điểm các đội và người đặt nhiều nhất |
| `lobby` | Cả phòng | Mỗi giây khi có người vào / ra / đổi đội | `{ upsert, remove, online }`, chỉ gửi phần thay đổi |
| `members` | Cả phòng | Sau khi chia đội ngẫu nhiên | Danh sách người và đội mới |
| `kicked` | Người bị mời ra | Khi chủ phòng mời ra | Client hiện thông báo và ngắt kết nối |

## 4. Định dạng gói nhị phân

Ô màu được gửi dưới dạng nhị phân chứ không phải JSON để gói nhỏ và giải mã nhanh. Mọi số đều little endian. Định nghĩa nằm ở `server/src/game/protocol.js`, phía client có bản tương ứng ở `client/src/lib/protocol.js`.

**Một ô** là một số 32 bit không dấu:

```
 31                         8 7        0
+----------------------------+----------+
|   vị trí = y * width + x   |   màu    |
|          (24 bit)          |  (8 bit) |
+----------------------------+----------+
```

Vị trí 24 bit đủ cho tranh tới khoảng 16,7 triệu ô (tranh lớn nhất là 1000 × 1000). Màu là chỉ số trong bảng màu.

**Gói `b`** (server phát cho cả phòng mỗi 100 ms):

```
[seq: u32][ô: u32][ô: u32]...
```

`seq` tăng 1 sau mỗi gói. Client so `seq` để biết có lỡ gói nào không. Một gói 100 ô chỉ nặng 404 byte.

**Tải cả tranh** (`GET /api/rooms/:code/board`):

```
[seq: u32][width: u16][height: u16][width * height byte, mỗi byte là màu một ô]
```

Tranh 250 × 250 là 62,5 KB trước khi nén. Sau khi nén gzip, tranh nhiều ô trống chỉ còn vài KB. Client tải tranh xong thì bỏ qua những gói `b` có `seq` nhỏ hơn hoặc bằng `seq` của tranh.

**Lịch sử để tua lại** (`GET /api/matches/:id/replay`) gồm nhiều khối nối tiếp nhau, mỗi khối là các ô đặt trong 1 giây:

```
[t: u32 (ms tính từ lúc bắt đầu ván)][số ô n: u32][n mục, mỗi mục 6 byte: ô u32 + slot người đặt u16]
```

**Mã kết quả khi đặt ô** (callback của `p`):

| Mã | Tên | Ý nghĩa |
|---|---|---|
| 0 | OK | Đặt được |
| 1 | NOT_PLAYING | Ván chưa bắt đầu hoặc đã kết thúc |
| 2 | COOLDOWN | Chưa hết thời gian chờ |
| 3 | INVALID | Gói sai (không phải số nguyên, vị trí ngoài tranh, màu không có trong bảng) |
| 4 | RULE | Sai luật chế độ (ví dụ Chiếm đất: ô không kề đất đội mình) |
| 5 | LOCKED | Ô nhà của đội, không ai sửa được |
| 6 | NO_TEAM | Chưa có đội |
| 7 | SAME | Ô đã đúng màu đó rồi |

Thời gian chờ được tính ở server. Client chỉ hiển thị đồng hồ đếm ngược cho người chơi nhìn, nên sửa code phía client để đặt nhanh hơn cũng sẽ nhận mã 2.
