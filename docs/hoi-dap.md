# Câu hỏi có thể gặp khi bảo vệ

Chia theo phần mỗi người trình bày trong buổi demo. Câu nào thuộc phần ai thì người đó trả lời, người khác chỉ bổ sung khi được mời. Số liệu lấy từ README và các file báo cáo trong `docs/`.

| Người | Phụ trách trả lời |
|---|---|
| Toàn | Đề tài, kiến trúc, đồng bộ thời gian thực, lõi game |
| Hưng | Giao diện, canvas, trải nghiệm trên điện thoại, luật chơi |
| Khánh | Tài khoản, bảo mật, phân quyền, API, mô hình dữ liệu |
| Nam | Triển khai, Docker / Nginx / HTTPS, CI/CD, kiểm thử, tải thử |

## Đề tài (Toàn)

**Khác gì r/place?**
r/place là một bức tranh cho cả thế giới, không có thắng thua. Chấm cho mỗi lớp hay nhóm mở phòng riêng, có luật chơi và có kết thúc: Chiếm đất, Chép tranh, hoặc Tự do. Ván ngắn vài phút, vào bằng QR không cần tài khoản, nên hợp để chơi trên lớp.

**Sao lại chọn đề tài này?**
Đề tài bắt buộc phải giải được bài toán thời gian thực thật sự: nhiều người cùng sửa một dữ liệu chung và ai cũng phải thấy giống nhau. Luật chơi lại đơn giản, demo được ngay với cả lớp.

**Thêm một chế độ chơi mới thì sửa những gì?**
Viết một file luật trong `server/src/game/modes/`. File này khai báo: kiểm tra một ô có hợp lệ không, cập nhật điểm sau khi đặt, khi nào ván kết thúc, đội nào thắng. Sau đó khai báo file ở `modes/index.js` và thêm mô tả ở client. Lõi game (đặt ô, gom gói, lưu trữ, tua lại) không phải sửa.

## Kiến trúc và thời gian thực (Toàn)

**Sao không dùng Redis?**
Một tiến trình Node đã đủ cho mục tiêu 1000 người một phòng, và tranh giữ trong RAM nên không cần kho dữ liệu ngoài để đọc ghi nhanh. Chỉ khi chạy nhiều tiến trình server song song mới cần Redis để chia sẻ trạng thái phòng và phát tin giữa các tiến trình. Việc này đã ghi trong phần hạn chế.

**Sao giữ tranh trong RAM mà không ghi thẳng vào MongoDB mỗi ô?**
1000 người, mỗi người vài giây một ô là vài trăm lần ghi mỗi giây vào cùng một document, MongoDB sẽ thành nút cổ chai. Giữ trong RAM thì kiểm tra và đặt một ô chỉ là phép gán trên mảng byte. Việc ghi xuống database chạy nền: lịch sử gom theo từng giây, tranh lưu lại 15 giây một lần.

**Server sập thì mất gì?**
Bật lại thì server nạp tranh lần lưu gần nhất rồi đắp lịch sử từng giây sau đó lên, nên mất tối đa khoảng 1 giây vẽ. Người chơi tự nối lại và nhận tranh mới.

**Hai người đặt cùng một ô cùng lúc thì sao?**
Node.js xử lý từng sự kiện một trên một luồng, nên không có chuyện hai lệnh chạy chen nhau. Lệnh nào tới server trước thì được xử lý trước, lệnh sau đè lên. Cả phòng nhận các ô theo đúng thứ tự server xử lý, nên cuối cùng ai cũng thấy cùng một màu.

**Sao gửi nhị phân mà không gửi JSON?**
Một ô gói gọn trong 4 byte (24 bit vị trí, 8 bit màu). Gửi bằng JSON thì riêng tên trường đã dài hơn thế. Server gom các ô mới 100 ms một lần thành một gói gửi cho cả phòng: 100 ô chỉ 404 byte. Với 1000 người, cách này giảm rất nhiều băng thông và thời gian giải mã.

**Rớt mạng rồi vào lại thì đồng bộ thế nào?**
Mỗi gói có số thứ tự `seq`. Khi nối lại, client gửi số `seq` cuối cùng nó có. Nếu server còn giữ các gói sau số đó thì gửi bù. Không còn giữ thì client tải lại cả tranh (vài KB sau khi nén).

**Sao dùng Socket.IO mà không dùng WebSocket thuần?**
Socket.IO có sẵn tự nối lại, chia phòng (`io.to(code)`), callback trả kết quả cho từng lệnh, và tự chuyển sang long-polling khi mạng chặn WebSocket. Viết lại mấy thứ đó trên WebSocket thuần mất công mà không được thêm gì.

## Giao diện (Hưng)

**Vẽ tranh 500 × 500 trên điện thoại có lag không?**
Tranh vẽ bằng Canvas chứ không phải mỗi ô một thẻ HTML. Cả tranh được ghi vào một canvas ẩn, mỗi ô 1 pixel. Tranh 500 × 500 là 250.000 pixel, ghi một lượt qua `Uint32Array` nên rất nhanh. Sau đó chỉ một lệnh `drawImage` phóng canvas ẩn ra màn hình theo mức zoom hiện tại. Nhiều gói tới liên tiếp thì được gộp vẽ một lần mỗi khung hình (`requestAnimationFrame`).

**Sao client biết đặt ô có hợp lệ không mà báo ngay?**
Client có bản kiểm tra luật giống server để báo lỗi ngay, khỏi phải chờ phản hồi. Nhưng client chỉ để hiển thị cho nhanh: server luôn kiểm tra lại, client sai cũng không đặt được.

**Đồng hồ đếm ngược có lệch không nếu giờ máy người chơi sai?**
Mỗi lần gửi trạng thái, server gửi kèm giờ của server. Client tính độ lệch giữa giờ server và giờ máy mình, rồi đếm ngược theo giờ server. Thời gian chờ thật thì vẫn do server tính.

## Tài khoản và bảo mật (Khánh)

**Bảo mật ra sao?**
- Mật khẩu băm bằng bcrypt.
- Access token JWT sống 15 phút, chỉ giữ trong bộ nhớ trình duyệt.
- Refresh token nằm trong cookie httpOnly + SameSite=Strict, database chỉ lưu hash, mỗi lần refresh đổi token mới.
- Mọi quyền đều kiểm tra ở server. Quyền admin hỏi lại database mỗi request.
- Có giới hạn tần suất cho đăng nhập, cho tin nhắn socket và cho kích thước gói.

Chi tiết và bảng rà soát 26 trường hợp ở `docs/bao-cao-bao-mat.md`.

**Sao không lưu token trong localStorage?**
Nếu trang có lỗi XSS thì script lạ đọc được localStorage. Access token để trong biến JS sẽ mất khi tải lại trang. Refresh token để trong cookie httpOnly thì JavaScript không đọc được. Riêng token khách vẫn để localStorage vì nó chỉ chứa biệt danh, lộ cũng không mất gì.

**Chống CSRF thế nào khi có dùng cookie?**
Cookie chỉ dùng cho route refresh, có `SameSite=Strict` nên trang khác gọi sang thì trình duyệt không gửi kèm. Các API còn lại đọc token từ header `Authorization`, trang khác không tự gắn được.

**Khách không có tài khoản thì chặn người phá rối kiểu gì?**
Chủ phòng bấm Mời ra. Danh tính khách được giữ trong cookie httpOnly, nên khách đổi biệt danh trên cùng trình duyệt vẫn bị chặn. Muốn lách thì phải xóa cookie hoặc mở tab ẩn danh. Không chặn theo IP được vì cả lớp dùng chung một Wi-Fi. Phòng cần chặn chắc thì để riêng tư.

**Admin bị khóa thì token cũ còn dùng được không?**
API quản trị hỏi lại database ở mỗi request, nên bị khóa hay bị hạ quyền là mất quyền admin ngay. Các chức năng thường (đặt ô, tạo phòng) thì token cũ còn dùng được tối đa 15 phút, sau đó không refresh được nữa.

**Biết id trận của phòng riêng thì có xem được không?**
Không. Server kiểm tra người xem có chơi trận đó không, có phải chủ phòng hay admin không. Không phải thì trả 403. Có test tự động cho trường hợp này.

**Dữ liệu được lưu thế nào?**
MongoDB có 6 collection. Tranh lưu dạng mảng byte, mỗi ô 1 byte. Lịch sử gom theo giây để giảm số lần ghi. Người chơi của một trận nhúng thẳng vào document trận. ERD ở `docs/bao-cao-yeu-cau.md`.

## Triển khai và kiểm thử (Nam)

**1000 người đo thế nào?**
Script tải thử tạo bot làm đúng như trình duyệt: xin token khách, mở socket, vào phòng, tải tranh, rồi cứ hết thời gian chờ là đặt một ô. Độ trễ đo từ lúc bot gửi ô tới lúc chính bot đó nhận lại ô đó trong gói phát cho cả phòng. Với 1000 bot, p95 là 150 ms và server dùng 220 MB RAM. Số liệu ở README.

**Bot và server chạy chung một máy thì số đo có đáng tin không?**
Bot chiếm CPU chung với server nên số đo này còn bất lợi cho server, tức là chạy thật có thể tốt hơn. Phần còn thiếu là độ trễ mạng thật. Đo với bot chạy từ máy khác vào máy chủ thật là issue #23.

**Triển khai thế nào?**
Máy ảo Linux chạy Docker Compose với 3 container: Nginx, Node.js, MongoDB.

- Nginx trả giao diện React đã build, chuyển `/api` và `/socket.io` sang Node.
- HTTPS lấy chứng chỉ từ Let's Encrypt bằng certbot.
- Mỗi lần push lên `main` mà CI qua thì GitHub Actions SSH vào máy ảo và chạy lại.

**CI kiểm tra những gì?**
- Test luật chơi.
- Test có MongoDB: khôi phục phòng, API phòng và trận, quyền xem trận.
- Smoke test chạy toàn bộ luồng chính trên server thật: đăng ký, đăng nhập, chơi một ván, mời ra, admin khóa tài khoản.
- Lint và build client.

**Sao cả lớp dùng chung một IP mà không bị giới hạn tần suất chặn?**
Giới hạn xin token khách để rộng (600 lần / 15 phút / IP), vừa đủ cho một lớp vào cùng lúc. Nginx chuyển IP thật của người dùng sang server, và server bật `trust proxy` để đọc đúng IP đó.

## Câu chung, ai đứng gần thì trả lời

**Hạn chế lớn nhất là gì?**
Chưa chạy nhiều tiến trình server được, vì tranh nằm trong RAM của một tiến trình. Muốn mở rộng phải chia phòng ra nhiều tiến trình và dùng Redis.

**Nếu làm tiếp thì làm gì?**
- Chế độ Săn kho báu.
- Chạy nhiều tiến trình server với Redis.
- Đo tải trên mạng thật.
- Cho chủ phòng chọn "chỉ cho người có tài khoản vào", để chặn phá rối chắc hơn.
