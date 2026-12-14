# Kiến trúc và đồng bộ thời gian thực

Phần này mô tả cách hệ thống được tổ chức và cách nhiều người cùng vẽ trên một bức tranh mà ai cũng thấy giống nhau. Các hình vẽ bằng Mermaid, xem trực tiếp trên GitHub được; khi đưa vào báo cáo Word thì chụp lại.

## 1. Tổng quan

```mermaid
flowchart LR
  B["Trình duyệt<br/>React + Canvas"] -- HTTPS --> N["Nginx<br/>file tĩnh, chuyển tiếp"]
  N -- "/api (REST)" --> S["Node.js<br/>Express + Socket.IO<br/>lõi game"]
  N -- "/socket.io (WebSocket)" --> S
  S --> M[("MongoDB")]
```

Ba thành phần Nginx, Node.js và MongoDB chạy trong ba container Docker trên cùng một máy ảo. Trình duyệt chỉ làm việc với một địa chỉ duy nhất: Nginx trả về giao diện React đã build sẵn, còn đường dẫn `/api` và `/socket.io` được chuyển tiếp sang server Node. Vì cùng một địa chỉ nên server không cần bật CORS, cookie đăng nhập cũng gửi đi bình thường.

Giữa trình duyệt và server có hai kênh:

| Kênh | Dùng cho |
|---|---|
| REST qua HTTP | Tài khoản, tạo và liệt kê phòng, lịch sử trận, bảng xếp hạng, tranh mẫu, quản trị. Cả bức tranh lúc mới vào phòng cũng tải qua HTTP vì nó lớn và nén gzip được |
| WebSocket (Socket.IO) | Đặt ô, phát các ô mới cho cả phòng, bảng điểm, danh sách người trong sảnh chờ, lệnh của chủ phòng |

## 2. Giữ bức tranh trong bộ nhớ

Mỗi lần đặt ô server phải kiểm tra nhiều thứ: người đó đã hết thời gian chờ chưa, ô có hợp lệ không, và theo luật của chế độ thì có được đặt không (ví dụ Chiếm đất phải xem 4 ô xung quanh). Nếu mỗi lần như vậy đều đọc và ghi MongoDB thì với 1000 người, mỗi người 5 giây đặt một ô, database phải chịu khoảng 200 lượt đọc ghi mỗi giây chỉ cho một phòng.

Vì vậy bức tranh của các phòng đang mở được giữ trong bộ nhớ của tiến trình Node: mỗi ô là 1 byte chỉ số màu (bảng màu 24 màu), lưu trong một `Uint8Array`, kèm một `Uint16Array` ghi ai đã đặt ô đó. Tranh 250×250 chỉ tốn khoảng 190 KB. Mọi kiểm tra đều làm trên mảng này nên gần như tức thì. MongoDB chỉ nhận dữ liệu theo lô, được trình bày ở mục 6.

Đánh đổi của cách này là hệ thống chỉ chạy được một tiến trình server. Với mục tiêu 1000 người thì một tiến trình là đủ (xem kết quả tải thử ở mục 7).

## 3. Lõi game và các chế độ chơi

Toàn bộ luật chơi nằm trong `server/src/game` và không gọi thẳng tới Socket.IO hay MongoDB. Lớp `GameRoom` (một phòng đang mở) nhận vào hai thứ từ bên ngoài: hàm `broadcast` để phát tin cho cả phòng và đối tượng `store` để ghi xuống database. Nhờ vậy khi viết test chỉ cần truyền vào hàm giả, chạy được hàng chục test luật chơi mà không cần dựng server.

Mỗi chế độ chơi là một file luật, cài đặt cùng một bộ hàm:

| Hàm | Ý nghĩa |
|---|---|
| `setup(game)` | Chuẩn bị lúc bắt đầu ván, ví dụ Chiếm đất tô sẵn ô nhà của các đội |
| `check(game, member, index, color)` | Người này có được đặt màu này vào ô này không, trả về mã lỗi |
| `applied(game, member, index, oldColor, newColor)` | Cập nhật điểm sau khi đặt |
| `recount(game)` | Đếm lại điểm từ đầu dựa trên tranh (dùng khi khôi phục phòng) |
| `isOver(game)`, `winner(game)` | Ván đã kết thúc chưa, đội nào thắng |

Ba chế độ hiện có:

- **Tự do**: `check` luôn cho phép, không có đội, không kết thúc.
- **Chiếm đất**: chỉ cho đặt ô kề cạnh ô cùng màu đội mình, ô nhà không ai đè được. Điểm của đội là số ô đang giữ, cập nhật cộng một trừ một mỗi lần đặt chứ không đếm lại cả tranh.
- **Chép tranh**: mỗi đội chỉ tô trong vùng của mình. Điểm bằng số ô tô đúng mẫu trừ số ô tô lem ra chỗ mẫu để trống, để tránh trường hợp tô kín cả vùng bằng một màu cũng được điểm. Đội nào khớp 100% trước thì thắng ngay.

Muốn thêm chế độ mới chỉ cần viết thêm một file theo đúng bộ hàm trên, phần lõi và giao diện vẽ không phải sửa.

## 4. Luồng đặt một ô

```mermaid
sequenceDiagram
  participant A as Người chơi A
  participant S as Server
  participant P as Cả phòng
  participant D as MongoDB
  A->>A: kiểm tra trước (luật, thời gian chờ), vẽ tạm ô lên tranh
  A->>S: sự kiện "p" (1 số 32 bit)
  S->>S: kiểm tra thời gian chờ và luật chế độ, ghi vào tranh, tính điểm
  S-->>A: mã kết quả (0 là thành công)
  Note over S: mỗi 100 ms
  S-->>P: gói "b": [seq][các ô mới]
  Note over S: mỗi 1 giây
  S->>D: lịch sử đặt ô của giây vừa qua
  Note over S: mỗi 15 giây
  S->>D: lưu cả bức tranh
```

Trình duyệt vẽ ô ngay khi người chơi bấm để có cảm giác tức thì, rồi mới gửi lên server. Server mới là nơi quyết định: thời gian chờ được tính ở server nên sửa code phía trình duyệt cũng không đặt nhanh hơn được. Nếu server từ chối, trình duyệt trả ô về màu cũ và hiện lý do.

Server không phát ngay từng ô cho cả phòng mà gom lại, cứ 100 ms phát một gói. Với 1000 người, mỗi người 5 giây một ô, có khoảng 200 ô mỗi giây. Nếu phát từng ô cho 1000 người thì là 200.000 tin nhắn mỗi giây. Gom theo nhịp 100 ms thì mỗi người chỉ nhận tối đa 10 gói mỗi giây, tổng 10.000 tin nhắn mỗi giây, và con số này không tăng dù mọi người đặt nhanh hơn. Đổi lại mỗi ô đến chậm thêm trung bình 50 ms, người chơi không nhận ra.

## 5. Gói tin nhị phân

Một lần đặt ô chỉ là một số nguyên 32 bit: 24 bit cao là vị trí ô (`y * width + x`), 8 bit thấp là màu. 24 bit đủ cho tranh tới 16,7 triệu ô. Cùng thông tin đó viết bằng JSON như `{"x":123,"y":45,"color":8}` tốn khoảng 27 byte, gấp gần 7 lần.

| Dữ liệu | Định dạng (little endian) |
|---|---|
| Gói phát cho cả phòng (sự kiện `b`) | `[seq: u32][ô: u32][ô: u32]...` |
| Cả bức tranh (`GET /api/rooms/:code/board`) | `[seq: u32][width: u16][height: u16][mỗi ô 1 byte màu]` |
| Lịch sử để tua lại | mỗi ô 6 byte: `[ô: u32][người đặt: u16]` |

Trong lần tải thử 1000 bot, tổng dữ liệu tranh cả 1000 bot nhận về chỉ khoảng 5,3 Mbit/s.

## 6. Đồng bộ và lưu trữ

### Vào phòng

Khó khăn khi vào phòng là trong lúc đang tải cả bức tranh thì người khác vẫn tiếp tục vẽ. Cách làm:

1. Trình duyệt vào phòng qua socket trước, từ lúc đó bắt đầu nhận các gói `b`. Mỗi gói có số thứ tự `seq` tăng dần.
2. Sau đó tải cả tranh qua HTTP. Bản tranh có ghi kèm `seq` tại thời điểm chụp.
3. Các gói đến trong lúc đang tải được xếp hàng. Tải xong thì chỉ áp những gói có `seq` lớn hơn của bản tranh.

Bản tranh được server nén gzip sẵn và giữ lại cho tới khi có ô mới, nên lúc cả lớp quét mã QR vào cùng lúc thì hàng trăm yêu cầu dùng chung một bản nén.

### Rớt mạng

Điện thoại tắt màn hình hay chuyển ứng dụng là mất kết nối. Khi nối lại, trình duyệt gửi `seq` cuối cùng đã nhận. Server giữ 300 gói gần nhất của mỗi phòng (khoảng 30 giây khi phòng đông) nên gửi bù được những gói đã lỡ. Nếu rớt lâu hơn, hoặc trình duyệt thấy `seq` bị nhảy cóc, thì tải lại cả tranh. Mỗi ván có một mã `epoch` riêng; sang ván mới hay server khởi động lại thì `epoch` đổi, trình duyệt biết `seq` cũ không còn ý nghĩa và tải lại từ đầu.

### Ghi xuống MongoDB

Game không chờ database: các lệnh ghi chạy nền, lỗi thì ghi log chứ ván chơi vẫn tiếp tục. Các lệnh ghi của cùng một phòng được xếp vào một hàng đợi riêng để giữ đúng thứ tự (tạo trận, lưu tranh, kết thúc trận).

- Mỗi giây: các ô đặt trong giây đó ghi thành một bản ghi `PixelBatch`. Ghi từng ô một thì 1000 người sẽ thành vài trăm lệnh insert mỗi giây.
- Mỗi 15 giây: lưu cả bức tranh, danh sách người chơi và điểm vào `Match`.
- Hết ván: lưu kết quả, ảnh thu nhỏ, cộng thống kê cho tài khoản.

Trang xem lại tải toàn bộ `PixelBatch` của trận và vẽ lại theo thời gian. Phòng Tự do có thể mở nhiều ngày nên lịch sử cũ hơn 6 giờ được gộp thành một tấm tranh nền, khi tua sẽ bắt đầu từ tấm nền đó.

### Khôi phục khi server khởi động lại

Phòng không có trong bộ nhớ (server vừa khởi động lại, hoặc phòng bị dọn vì bỏ trống quá 10 phút) sẽ được nạp lại từ MongoDB khi có người vào. Server lấy bản tranh lưu gần nhất rồi đắp thêm các ô trong lịch sử được ghi sau thời điểm đó, nên nếu server sập giữa ván thì chỉ mất tối đa khoảng 1 giây vẽ. Khi tắt bình thường (deploy bản mới, Ctrl+C) server lưu tranh của các phòng đang chơi và chờ ghi xong mới thoát. Các trường hợp này đều có test chạy với MongoDB thật.

## 7. Kết quả tải thử

Script tải thử tạo các bot làm đúng những việc trình duyệt làm: xin token khách, mở socket, vào phòng, tải tranh, rồi cứ hết thời gian chờ là đặt một ô ngẫu nhiên. Độ trễ được đo từ lúc bot gửi ô tới lúc chính bot đó nhận lại ô đó trong gói phát cho cả phòng, tức là đúng thứ người chơi cảm nhận được.

Đo ngày 14/12 trên laptop i7-8750H, 8 GB RAM, server và bot chạy chung máy; tranh 250×250, mỗi bot chờ 5 giây giữa hai lần đặt:

| Số bot | Vào được | Ô/giây | Trễ p50 / p95 / p99 (ms) | Event loop p99 (ms) | RAM server (MB) |
|---|---|---|---|---|---|
| 200 | 200/200 | 37 | 74 / 125 / 133 | 56 | 106 |
| 500 | 500/500 | 89 | 82 / 134 / 143 | 59 | 149 |
| 1000 | 1000/1000 | 166 | 100 / 150 / 163 | 98 | 220 |

Với 1000 bot, không bot nào rớt kết nối, 95% số ô hiện lại trong vòng 150 ms, trong đó khoảng 50 ms là do nhịp gom gói 100 ms. Server chỉ dùng 220 MB RAM. Độ trễ event loop đo được có phần nền khoảng 30 ms do bộ hẹn giờ trên Windows. Do bot và server chạy chung một máy nên kết quả này còn bất lợi cho server; lần đo trên máy chủ thật với bot chạy từ máy khác sẽ bổ sung sau.

## 8. Hạn chế và hướng phát triển

- Tranh nằm trong bộ nhớ của một tiến trình nên chưa chạy nhiều server song song được. Muốn mở rộng phải chia phòng ra nhiều tiến trình và dùng Redis để các tiến trình nói chuyện với nhau.
- Khách không có tài khoản nên bị chủ phòng mời ra vẫn có thể vào lại nếu xóa cookie hoặc mở tab ẩn danh (đổi biệt danh trên cùng trình duyệt thì vẫn bị chặn, xem báo cáo bảo mật).
- Số đo tải thử mới làm trên một máy, chưa đo trong điều kiện mạng thật với nhiều thiết bị.
