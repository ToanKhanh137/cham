# Bảo mật

Phần này trình bày cách hệ thống xác thực và phân quyền, các biện pháp chống tấn công thường gặp, rồi đến kết quả tự rà soát theo bài 9 của môn học (XSS, CSRF, IDOR, rate limit) và những lỗi đã sửa sau khi rà.

## 1. Xác thực

### Ba loại danh tính

| Loại | Cách có | Lưu ở đâu | Sống bao lâu |
|---|---|---|---|
| Khách | Nhập biệt danh | Token trong `localStorage`, id khách trong cookie httpOnly `cham_gid` | Token 12 giờ, id khách 1 năm |
| Người chơi | Đăng ký / đăng nhập | Access token trong bộ nhớ JS, refresh token trong cookie httpOnly `cham_rt` | Access 15 phút, refresh 14 ngày |
| Admin | Như người chơi, `role = admin` | Như người chơi | Như người chơi |

Khách chỉ có biệt danh, không có gì quý để mất, nên token khách để trong `localStorage` cho tiện: đóng trình duyệt mở lại vẫn chơi tiếp được. Tài khoản thì khác, nên token được giữ kỹ hơn như mô tả ở dưới.

### Mật khẩu

- Băm bằng **bcrypt** với cost 10, mỗi mật khẩu có salt riêng. Database không giữ mật khẩu gốc.
- Trường `passwordHash` đặt `select: false` trong Mongoose, nên không truy vấn nào vô tình trả nó ra API.
- Mật khẩu dài 8–72 ký tự. Giới hạn 72 là vì bcrypt chỉ dùng 72 byte đầu, cho dài hơn thì người dùng tưởng phần đuôi có tác dụng.
- Đăng nhập sai chỉ báo "Sai tên đăng nhập hoặc mật khẩu", không nói sai phần nào, để không dò ra được tên đăng nhập nào đã tồn tại.

### Access token và refresh token

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant S as Server
  participant D as MongoDB
  B->>S: POST /auth/login {username, password}
  S->>D: tìm user, bcrypt.compare
  S->>D: lưu Session {hash(refresh), hết hạn sau 14 ngày}
  S-->>B: {accessToken} + Set-Cookie cham_rt (httpOnly, SameSite=Strict)
  Note over B: access token chỉ giữ trong biến JS
  B->>S: GET /api/... Authorization: Bearer access
  Note over B: 12 phút sau, hoặc F5 làm mất biến
  B->>S: POST /auth/refresh (cookie tự gửi kèm)
  S->>D: tìm Session theo hash, đánh dấu đã đổi, tạo Session mới
  S-->>B: {accessToken mới} + cookie refresh mới
```

- **Access token** là JWT ký HS256, sống 15 phút, chứa id, tên và vai trò. Token chỉ nằm trong một biến JavaScript, không ghi vào `localStorage`, nên một đoạn script lạ (nếu có lỗi XSS) không đọc lại được sau khi tải lại trang. Server chỉ chấp nhận thuật toán HS256, nên token giả kiểu `alg: none` bị từ chối.
- **Refresh token** là 32 byte ngẫu nhiên, không phải JWT. Token nằm trong cookie:
  - `httpOnly`: JavaScript không đọc được.
  - `SameSite=Strict`: trang web khác không gửi kèm được (chống CSRF).
  - `Secure` khi chạy thật: chỉ gửi qua HTTPS.
  - `path=/api/auth`: chỉ gửi tới các route đăng nhập, không gửi kèm mọi request.
- **Database chỉ lưu SHA-256 của refresh token.** Lộ database cũng không có token để dùng.
- **Mỗi lần refresh đổi token mới (rotation).** Token cũ còn dùng được thêm 20 giây rồi hết hạn. 20 giây này để hai tab cùng refresh một lúc không đá nhau ra.
- **Đăng xuất** xóa Session trong database, nên cookie bị lộ sau đó cũng vô dụng.

### Khách

Token khách cũng là JWT, có thêm `guest: true`, không có refresh token. Id khách nằm trong cookie httpOnly `cham_gid`. Khi khách xin biệt danh mới trên cùng trình duyệt, server dùng lại id cũ. Vì vậy chủ phòng mời một khách ra thì khách đó đổi biệt danh cũng không vào lại được (xem mục 5, lỗi S2).

## 2. Phân quyền

Quyền luôn được kiểm tra ở server. Client ẩn nút chỉ để giao diện gọn, không phải để bảo vệ.

| Lớp | Kiểm tra ở đâu | Cách kiểm tra |
|---|---|---|
| Cần đăng nhập | middleware `requireAuth` | Có token hợp lệ (kể cả khách) |
| Cần tài khoản | middleware `requireUser` | Token không phải của khách |
| Admin | middleware `requireAdmin` | **Hỏi lại database** mỗi request: tài khoản còn `role = admin` và chưa bị khóa |
| Chủ phòng (REST) | trong controller | `room.owner` trùng id người gọi, hoặc là admin |
| Chủ phòng (socket) | hàm `manage()` bọc các sự kiện điều khiển | Như trên, kiểm tra ở từng sự kiện |
| Xem trận phòng riêng | `canView()` trong match controller | Là người đã chơi trận đó, chủ phòng hoặc admin |

Quyền admin không tin vào vai trò ghi trong token mà hỏi lại database. Lý do: token cũ còn sống tới 15 phút, nên một admin vừa bị hạ quyền hay bị khóa vẫn mất quyền ngay chứ không phải chờ token hết hạn.

## 3. Chống tấn công

| Kiểu tấn công | Biện pháp |
|---|---|
| XSS | React tự escape mọi chuỗi khi hiển thị, code không dùng `dangerouslySetInnerHTML`. Nginx gửi header CSP chỉ cho chạy script cùng nguồn. Access token không nằm trong `localStorage` |
| CSRF | API nhận token qua header `Authorization`, trang khác không tự gắn được header này. Cookie refresh đặt `SameSite=Strict` |
| Clickjacking | `X-Frame-Options: DENY` và `frame-ancestors 'none'`: trang không bị nhúng vào iframe của trang khác |
| IDOR (đoán id để xem đồ của người khác) | Mọi route nhận id đều kiểm tra quyền sở hữu. Mã phòng sinh bằng `crypto.randomInt`, id khách 72 bit ngẫu nhiên |
| NoSQL injection | Ép kiểu chuỗi trước khi truy vấn (`String(req.body.username)`). Id phải đúng định dạng ObjectId. Chuỗi tìm kiếm của admin được escape trước khi đưa vào regex |
| Gán thừa trường (mass assignment) | Controller chỉ lấy đúng các trường cần, không đưa thẳng `req.body` vào model |
| Dò mật khẩu | Đăng nhập và đăng ký chung giới hạn 30 lần / 15 phút / IP. bcrypt làm mỗi lần thử chậm |
| Spam qua HTTP | Body tối đa 64 KB. Xin token khách tối đa 600 lần / 15 phút / IP (để rộng vì cả lớp dùng chung một IP Wi-Fi) |
| Spam qua socket | Gói tối đa 4 KB. Quá 40 tin / giây thì ngắt kết nối. Thời gian chờ đặt ô do server tính |
| Dữ liệu socket sai | Mọi sự kiện kiểm tra kiểu và phạm vi trước khi dùng (số nguyên, trong tranh, màu có trong bảng) |
| Lộ thông tin lỗi | Lỗi không lường trước chỉ trả "Máy chủ gặp lỗi", chi tiết ghi vào log server. Tắt header `X-Powered-By` |
| Header HTTP | API dùng `helmet`. Trang web có CSP, `nosniff`, `Referrer-Policy` do Nginx gửi. HTTPS có HSTS |
| Bí mật | `JWT_SECRET` và mật khẩu admin lấy từ biến môi trường. Chạy production mà thiếu `JWT_SECRET` thì server không khởi động |

## 4. Kết quả rà soát (Sprint 1)

Các bài thử chạy bằng script gửi request và gói socket trực tiếp tới server, cộng với thử bằng tay trên trình duyệt. Server chạy bản dev với MongoDB thật.

| # | Nhóm | Thử gì | Kết quả mong muốn | Kết quả |
|---|---|---|---|---|
| 1 | XSS | Biệt danh `<svg onload=alert()>`, vào phòng, xem bảng người đặt nhiều nhất | Hiện nguyên văn, không chạy | Đạt |
| 2 | XSS | Tên phòng `<script>alert(1)</script>`, mở trang mời và màn chơi | Hiện nguyên văn | Đạt |
| 3 | XSS | Biệt danh có ký tự điều khiển (`\u0000`, `\u0007`) | Bị lọc bỏ | Đạt |
| 4 | XSS | Trang web có header CSP / chống iframe không | Có | **Không đạt** → sửa S1 |
| 5 | CSRF | Gọi API chỉ có cookie, không có header `Authorization` | 401, vì API không đọc cookie | Đạt |
| 6 | CSRF | Cookie refresh có `httpOnly`, `SameSite=Strict` | Có | Đạt |
| 7 | IDOR | Người thường đóng phòng của người khác | 403 | Đạt |
| 8 | IDOR | Người không chơi xem trận phòng riêng khi biết id (`/matches/:id` và `/replay`) | 403 | Đạt |
| 9 | IDOR | Người thường gọi `/api/admin/*`, tạo tranh mẫu | 403 | Đạt |
| 10 | IDOR | Khách gửi lệnh chủ phòng qua socket (`room:start`, `room:kick`, `room:clear`) | Bị từ chối | Đạt |
| 11 | IDOR | Khách bị mời ra xin biệt danh mới rồi vào lại | Không vào được | **Không đạt** → sửa S2 |
| 12 | Xác thực | Token `alg: none`, token sửa chữ ký, token rác | 401 | Đạt |
| 13 | Xác thực | Socket không có token | Từ chối lúc bắt tay | Đạt |
| 14 | Xác thực | Dùng refresh token sau khi đăng xuất | 401 | Đạt |
| 15 | Xác thực | Tài khoản bị khóa: đăng nhập, refresh | 403, 401 | Đạt |
| 16 | Injection | Đăng nhập với `{"username": {"$ne": null}}` | 401 | Đạt |
| 17 | Injection | Đăng ký kèm `"role": "admin"` | Tạo ra `role = user` | Đạt |
| 18 | Injection | `room:join` với `code` là object | Báo mã không hợp lệ | Đạt |
| 19 | Gói sai | Đặt ô với `"abc"`, `-1`, `1.5`, `2^40`, `null`, object | Mã 3 (INVALID) | Đạt |
| 20 | Gói sai | `pixel:who` với `"constructor"` | `null` | Đạt |
| 21 | Gói sai | Chủ phòng gửi `room:kick` với slot `"__proto__"` | Báo lỗi, không ghi gì | **Không đạt** → sửa S3 |
| 22 | Gói sai | `room:clear` vùng 10⁹ × 10⁹ | Chỉ dọn trong tranh, không treo server | Đạt |
| 23 | Rate limit | Gửi đăng nhập sai liên tục | Quá 30 lần trong 15 phút thì bị chặn 429, đăng ký cũng bị chặn theo | Đạt |
| 24 | Rate limit | Gửi một gói socket 10 KB | Ngắt kết nối | Đạt |
| 25 | Rate limit | Gửi 100 tin socket cùng lúc | Ngắt kết nối | Đạt |
| 26 | Rate limit | Body JSON 70 KB, JSON hỏng | 400, không lộ lỗi | Đạt |

Các trường hợp về IDOR, token sai, đăng xuất, khóa tài khoản và mời ra đã có trong test tự động (`server/test/api.test.js` và `npm run smoke`), nên mỗi lần push CI đều chạy lại.

## 5. Lỗi đã sửa (Sprint 2)

| Mã | Lỗi | Ảnh hưởng | Cách sửa |
|---|---|---|---|
| S1 | Trang web (do Nginx trả) không có CSP, không chống nhúng iframe. `helmet` chỉ áp cho API | Nếu sau này có lỗi XSS thì không có lớp chặn thứ hai. Trang có thể bị nhúng vào iframe để lừa bấm | Thêm `nginx/security-headers.conf`: CSP chỉ cho script / kết nối cùng nguồn, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`. Đã thử bản build dưới CSP: vào phòng, đặt ô, QR, canvas đều chạy, console không báo vi phạm |
| S2 | Khách bị mời ra chỉ bị chặn theo id trong token. Xin biệt danh mới là có token với id mới, vào lại được | Chủ phòng không đuổi được người phá rối | Id khách giữ trong cookie httpOnly `cham_gid`. Xin biệt danh mới trên cùng trình duyệt thì vẫn giữ id cũ, nên vẫn bị chặn. Có test trong smoke |
| S3 | `room:kick` không kiểm tra slot là số. Gửi `"__proto__"` thì đọc nhầm `Array.prototype` và ghi `undefined` vào danh sách chặn | Chỉ chủ phòng gửi được, không lộ dữ liệu, nhưng là đường đi sai | Kiểm tra `Number.isInteger(slot)` trước khi tìm người |

## 6. Hạn chế còn lại

- **Khách vẫn lách được lệnh mời ra** nếu xóa cookie, mở tab ẩn danh hoặc đổi trình duyệt. Khách không có tài khoản thì không có cách chặn chắc chắn. Chặn theo IP thì cả lớp dùng chung Wi-Fi sẽ bị chặn theo. Phòng cần chặn chắc thì nên để riêng tư và chỉ đưa mã cho người quen.
- **Danh sách chặn của phòng nằm trong RAM.** Server khởi động lại thì danh sách này mất.
- **Tài khoản bị khóa còn dùng được tới 15 phút** ở những chức năng không phải admin (đặt ô, tạo phòng), cho tới khi access token hết hạn. Muốn chặn ngay thì phải hỏi database ở mọi request hoặc giữ danh sách token bị thu hồi.
- **Số kết nối socket chưa bị giới hạn theo IP.** Mỗi kết nối bị giới hạn 40 tin / giây, nhưng một người vẫn mở được nhiều kết nối. Có thể thêm `limit_conn` ở Nginx, nhưng phải để mức cao vì cả lớp chung một IP.
- **CSP vẫn cho `style-src 'unsafe-inline'`** để không phải rà lại mọi thuộc tính `style` của React. Rủi ro thấp vì script vẫn bị chặn.
