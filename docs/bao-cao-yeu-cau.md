# Phân tích yêu cầu, use case và mô hình dữ liệu

Các hình vẽ bằng Mermaid, xem trực tiếp trên GitHub được. Khi đưa vào báo cáo Word thì chụp lại.

## 1. Bài toán

Một lớp học hay câu lạc bộ muốn cùng chơi một trò chơi ngắn trên màn chiếu: ai cũng vào được ngay bằng điện thoại, không phải cài gì, không phải đăng ký. Chấm cho mỗi người đặt một ô màu lên một bức tranh chung. Đặt xong thì phải chờ vài giây mới được đặt tiếp, nên không ai một mình vẽ được cả tranh. Ô vừa đặt hiện ngay trên máy mọi người.

Khác với một bức tranh chung cho cả thế giới, ở Chấm mỗi nhóm mở một phòng riêng, có luật chơi, có thắng thua và có kết thúc. Nhờ vậy một ván gói gọn trong vài phút trên lớp.

## 2. Tác nhân

| Tác nhân | Là ai | Làm được gì |
|---|---|---|
| Khách | Người mở link / quét QR, chỉ nhập biệt danh | Vào phòng, chọn đội, đặt ô, xem kết quả và tua lại trận mình chơi |
| Người chơi | Người có tài khoản và đã đăng nhập | Mọi việc của khách, thêm: lưu lịch sử trận, có thành tích trên bảng xếp hạng |
| Chủ phòng | Người chơi đã tạo ra phòng đó | Mọi việc của người chơi, thêm: bắt đầu / kết thúc ván, chia đội, mời người ra, dọn vùng tranh, đóng phòng |
| Admin | Tài khoản có quyền quản trị | Có quyền chủ phòng ở mọi phòng, thêm: xem tổng quan hệ thống, khóa tài khoản, đóng phòng bất kỳ, quản lý tranh mẫu |

Bốn tác nhân xếp theo bậc: tác nhân sau làm được mọi việc của tác nhân trước. Chủ phòng không phải một loại tài khoản riêng, mà là quan hệ giữa một người chơi và một phòng cụ thể.

## 3. Yêu cầu chức năng

**Tài khoản**

- F1. Vào chơi làm khách chỉ bằng biệt danh 2–20 ký tự.
- F2. Đăng ký bằng tên đăng nhập, tên hiển thị và mật khẩu. Đăng nhập, đăng xuất.
- F3. Giữ đăng nhập qua nhiều lần mở trang. Phiên tự gia hạn, không bắt nhập lại mật khẩu trong 14 ngày.

**Phòng**

- F4. Người chơi tạo phòng: đặt tên, chọn chế độ, kích thước tranh, thời gian chờ, thời lượng, số đội, công khai hay riêng tư.
- F5. Mời người vào bằng mã 6 ký tự, link hoặc mã QR. Phòng công khai hiện ở trang chủ.
- F6. Ba chế độ chơi:
  - **Tự do:** vẽ chung, không thắng thua.
  - **Chiếm đất:** 2–4 đội chỉ được đặt ô kề đất đội mình, hết giờ đội nhiều ô nhất thắng.
  - **Chép tranh:** các đội chép một tranh mẫu, khớp 100% trước thì thắng.
- F7. Chủ phòng điều khiển ván: chia đội ngẫu nhiên, bắt đầu, kết thúc sớm, chơi ván mới, đóng phòng.
- F8. Chủ phòng xem danh sách người trong phòng và mời người phá rối ra. Người bị mời ra không vào lại được.
- F9. Chủ phòng Tự do dọn trắng một vùng bị vẽ bậy.

**Chơi**

- F10. Đặt một ô rồi chờ hết thời gian chờ mới đặt tiếp. Ô sai luật bị từ chối kèm lý do.
- F11. Thấy ô người khác đặt gần như ngay lập tức. Xem được ai đặt một ô.
- F12. Xem bảng điểm các đội, đồng hồ đếm ngược, số người online.
- F13. Rớt mạng rồi vào lại thì tranh tự đồng bộ đúng, không phải tải lại trang.

**Sau ván**

- F14. Màn kết quả: đội thắng, điểm, người đặt nhiều nhất.
- F15. Tua lại quá trình vẽ của một trận. Tải tranh về dạng PNG.
- F16. Người chơi xem lại các trận mình đã chơi. Bảng xếp hạng theo số trận thắng và số ô đã đặt.

**Quản trị**

- F17. Xem số liệu tổng quan: số tài khoản, phòng đang mở, số kết nối, RAM server.
- F18. Tìm tài khoản, khóa / mở khóa.
- F19. Xem mọi phòng (kể cả riêng tư) và đóng phòng.
- F20. Thêm / xóa tranh mẫu cho chế độ Chép tranh.

## 4. Yêu cầu phi chức năng

| Mã | Yêu cầu | Cách đáp ứng |
|---|---|---|
| N1 | Một phòng chịu được khoảng 1000 người cùng lúc | Tranh giữ trong RAM, gói nhị phân, gom gói 100 ms. Đã tải thử 1000 bot, xem báo cáo kiến trúc |
| N2 | Ô hiện trên máy người khác dưới 200 ms (mạng tốt) | Đo được p95 khoảng 150 ms với 1000 bot |
| N3 | Server khởi động lại không mất tranh | Lưu tranh 15 giây một lần, lịch sử từng giây, bật lại thì nạp và đắp lịch sử |
| N4 | Dùng tốt trên điện thoại | Giao diện co giãn, chạm để đặt ô, chụm hai ngón để phóng to |
| N5 | An toàn | Băm mật khẩu bằng bcrypt, JWT ngắn hạn + refresh token trong cookie httpOnly, kiểm tra quyền ở server, giới hạn tần suất. Xem báo cáo bảo mật |
| N6 | Dễ thêm chế độ chơi mới | Mỗi chế độ là một file luật, lõi game không phải sửa |

## 5. Use case

```mermaid
flowchart LR
  K(["Khách"])
  P(["Người chơi"])
  C(["Chủ phòng"])
  A(["Admin"])

  P -. kế thừa .-> K
  C -. kế thừa .-> P
  A -. kế thừa .-> C

  subgraph Chấm
    UC1["Vào làm khách"]
    UC2["Vào phòng bằng mã / link / QR"]
    UC3["Chọn đội"]
    UC4["Đặt ô"]
    UC5["Xem kết quả, tua lại"]
    UC6["Đăng ký / đăng nhập"]
    UC7["Xem lịch sử trận, bảng xếp hạng"]
    UC8["Tạo phòng"]
    UC9["Điều khiển ván"]
    UC10["Mời người ra"]
    UC11["Dọn vùng tranh"]
    UC12["Đóng phòng"]
    UC13["Xem tổng quan hệ thống"]
    UC14["Khóa tài khoản"]
    UC15["Quản lý tranh mẫu"]
  end

  K --- UC1 & UC2 & UC3 & UC4 & UC5
  P --- UC6 & UC7 & UC8
  C --- UC9 & UC10 & UC11 & UC12
  A --- UC13 & UC14 & UC15
```

### Đặc tả một số use case chính

**UC2. Vào phòng**

- Tác nhân: Khách (và mọi tác nhân kế thừa).
- Điều kiện trước: có mã phòng, link hoặc QR.
- Luồng chính:
  1. Người dùng mở link `/p/<mã>`.
  2. Hệ thống hiện tên và chế độ của phòng.
  3. Nếu chưa đăng nhập, người dùng nhập biệt danh (UC1).
  4. Hệ thống mở kết nối socket, xếp người dùng vào đội ít người nhất, gửi trạng thái phòng.
  5. Client tải cả tranh rồi hiện sảnh chờ hoặc màn chơi.
- Luồng phụ:
  - Mã không tồn tại: báo không tìm thấy phòng.
  - Phòng đã đóng: báo phòng đã đóng.
  - Người này đã bị mời ra khỏi phòng: báo không vào được.

**UC4. Đặt ô**

- Tác nhân: người đang ở trong phòng khi ván đang chơi.
- Luồng chính:
  1. Người chơi chọn màu, chạm vào một ô.
  2. Client kiểm tra sơ bộ (hết thời gian chờ chưa, có đúng luật không) rồi gửi gói `p`.
  3. Server kiểm tra lại toàn bộ: ván đang chơi, hết thời gian chờ, đúng luật chế độ.
  4. Server ghi ô vào tranh, trả mã 0. Trong vòng 100 ms, ô được phát cho cả phòng.
  5. Client bắt đầu đếm thời gian chờ.
- Luồng phụ: server từ chối thì trả mã lỗi, client hiện lý do (chưa hết giờ chờ, ô không kề đất đội mình, ô nhà...).
- Điều kiện sau: ô được lưu vào lịch sử để tua lại. Với chế độ có thắng thua, nếu ô này làm ván kết thúc (chép khớp 100%) thì hệ thống kết thúc ván.

**UC8. Tạo phòng**

- Tác nhân: Người chơi.
- Luồng chính:
  1. Người chơi chọn chế độ, nhập tên phòng, chỉnh các thông số (hoặc để mặc định).
  2. Hệ thống kiểm tra thông số nằm trong giới hạn của chế độ.
  3. Hệ thống sinh mã phòng và đưa người chơi vào phòng với vai trò chủ phòng.
- Luồng phụ:
  - Khách bấm Tạo phòng: được đưa sang trang đăng nhập.
  - Đã có 5 phòng chưa đóng: yêu cầu đóng bớt.

**UC10. Mời người ra**

- Tác nhân: Chủ phòng hoặc Admin.
- Luồng chính:
  1. Chủ phòng mở danh sách người trong phòng, bấm Mời ra ở một người.
  2. Server kiểm tra quyền, ghi người đó vào danh sách chặn của phòng, ngắt mọi tab của người đó khỏi phòng.
  3. Máy người bị mời ra hiện thông báo.
- Ràng buộc:
  - Không mời được chính chủ phòng.
  - Khách bị mời ra xin biệt danh mới trên cùng trình duyệt vẫn bị chặn, vì danh tính khách được giữ trong cookie.

**UC14. Khóa tài khoản**

- Tác nhân: Admin.
- Luồng chính:
  1. Admin tìm tài khoản theo tên, bấm Khóa.
  2. Hệ thống đánh dấu tài khoản bị khóa và xóa mọi phiên đăng nhập của tài khoản đó.
  3. Từ đó tài khoản không đăng nhập được, không gia hạn phiên được, không hiện trên bảng xếp hạng.
- Ràng buộc: không khóa được tài khoản admin hay chính mình.

## 6. Mô hình dữ liệu

Dữ liệu lưu trong MongoDB. Có 6 collection, mỗi collection ứng với một file trong `server/src/models`.

```mermaid
erDiagram
  USER ||--o{ SESSION : "có"
  USER ||--o{ ROOM : "tạo (owner)"
  USER ||--o{ TEMPLATE : "thêm (admin)"
  ROOM ||--o{ MATCH : "mỗi ván là 1 trận"
  MATCH ||--o{ PIXELBATCH : "lịch sử từng giây"
  USER |o--o{ MATCH : "chơi (players.user)"

  USER {
    ObjectId _id
    string username "duy nhất, chữ thường"
    string displayName
    string passwordHash "bcrypt, không trả ra API"
    string role "user | admin"
    bool banned
    object stats "matches, wins, pixels"
  }
  SESSION {
    ObjectId user
    string tokenHash "SHA-256 của refresh token"
    date expiresAt "TTL index, tự xóa khi hết hạn"
    bool rotated
  }
  ROOM {
    string code "6 ký tự, duy nhất"
    string name
    string mode "free | territory | copy"
    ObjectId owner
    bool isPublic
    string status "lobby | playing | ended | closed"
    number round
    object config "width, height, cooldownMs, durationSec, teamCount, template"
  }
  MATCH {
    ObjectId room
    string mode
    number round
    string status "playing | ended"
    date startedAt
    date endedAt
    number winner
    array teams "name, color, score"
    array players "slot, uid, user, name, team, placed"
    Buffer board "tranh lần lưu gần nhất"
    Buffer owners "slot người đặt từng ô"
    Buffer thumb "ảnh thu nhỏ"
  }
  PIXELBATCH {
    ObjectId match
    number t "ms từ lúc bắt đầu ván"
    Buffer data "các ô đặt trong 1 giây, 6 byte mỗi ô"
  }
  TEMPLATE {
    string name
    number width
    number height
    Buffer cells "1 byte màu mỗi ô"
    ObjectId createdBy
  }
```

Một số lựa chọn khi thiết kế:

- **Người chơi nằm luôn trong Match, không tách collection riêng.** Một trận có thể có vài trăm người. Đọc kết quả trận thì cần cả danh sách, nên nhúng vào cho một lần đọc là đủ. Khách không có tài khoản nên `user` để `null`, phân biệt bằng `uid` dạng `g:<id khách>`.
- **Đội nằm trong Match.** Số đội cố định trong một ván (2–4), không bao giờ truy vấn đội riêng lẻ.
- **Tranh lưu dạng Buffer**, mỗi ô 1 byte. Tranh 250 × 250 chỉ 62,5 KB. Nếu lưu mỗi ô một document thì một tranh đã thành 62.500 document.
- **Lịch sử gom theo giây (PixelBatch).** Mỗi giây ghi 1 document chứa mọi ô đặt trong giây đó, thay vì vài trăm lần ghi mỗi giây. Tua lại thì đọc tuần tự theo chỉ mục `{ match, t }`.
- **Room giữ bản sao tranh mẫu.** Admin xóa tranh mẫu gốc thì phòng đang chơi không bị ảnh hưởng.
- **Session chỉ lưu hash của refresh token.** Lộ database cũng không dùng được token. Chỉ mục TTL trên `expiresAt` để MongoDB tự dọn phiên hết hạn.
- **Chỉ mục** thêm cho các truy vấn hay dùng:
  - `stats.wins`, `stats.pixels`: bảng xếp hạng.
  - `{ isPublic, status, updatedAt }`: danh sách phòng công khai.
  - `{ players.user, endedAt }`: lịch sử trận của một người.
