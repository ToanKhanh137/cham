# Kịch bản demo

Tổng khoảng 12 phút, chừa 5 phút hỏi đáp. Thứ tự nói theo bảng dưới, ai phụ trách phần nào thì cầm máy phần đó.

| Phút | Ai | Nội dung |
|---|---|---|
| 0–1 | Toàn | Giới thiệu đề tài, khác r/place ở chỗ nào (phòng riêng, có luật thắng thua) |
| 1–5 | Hưng | Demo chơi: tạo phòng Chiếm đất, cả lớp quét QR vào, chơi 2–3 phút, màn kết quả, tua lại |
| 5–7 | Khánh | Tài khoản và bảo mật: khách vào bằng biệt danh, đăng nhập, phân quyền chủ phòng / admin, trang Quản trị |
| 7–9 | Toàn | Kiến trúc: tranh giữ trong bộ nhớ, gói nhị phân, gộp gói 100 ms, rớt mạng thì gửi bù (mở slide kiến trúc) |
| 9–11 | Nam | Triển khai và kiểm thử: Docker, Nginx, HTTPS, tab Actions trên GitHub, kết quả tải thử |
| 11–12 | Toàn | Tổng kết, hạn chế, hướng phát triển |

## Chuẩn bị trước buổi demo

- Tối hôm trước: mở web trên máy chủ, đăng nhập thử, tạo một phòng Chiếm đất (64×40, chờ 1 giây, 3 phút, 2 đội) và một phòng Tự do để sẵn. Ghi mã phòng ra giấy.
- Có sẵn một trận đã chơi xong để tua lại, phòng khi trận demo ít người quá trông không đẹp.
- Laptop trình chiếu đăng nhập sẵn tài khoản admin trong một tab ẩn danh khác, để chuyển sang trang Quản trị cho nhanh.
- Sạc đầy điện thoại phát 4G.

## Lúc demo chơi (Hưng)

1. Mở trang chủ trên máy chiếu, bấm Tạo phòng, chọn Chiếm đất. Không cần chỉnh gì, để mặc định.
2. Sảnh chờ hiện QR to, nhờ cả lớp quét. Vừa chờ vừa nói: không cần đăng ký, nhập biệt danh là vào.
3. Đủ người thì bấm Chia đội ngẫu nhiên rồi Bắt đầu ván.
4. Trong lúc chơi chỉ vào bảng điểm và số người online ở góc trên. Thử bấm một ô không kề đội mình cho mọi người thấy báo lỗi.
5. Hết giờ thì màn kết quả tự hiện. Bấm Xem lại quá trình vẽ, kéo thanh tua cho thấy tranh hiện dần.

## Nếu có sự cố

| Chuyện gì | Làm gì |
|---|---|
| Wi-Fi lớp yếu, nhiều người không vào được | Bảo mọi người dùng 4G. Laptop chuyển sang phát hotspot từ điện thoại |
| Máy chủ Azure không vào được | Chạy ở laptop: `npm run dev:mem` trong `server`, `npm run dev` trong `client`, cho mọi người cùng mạng vào bằng địa chỉ Network mà Vite in ra |
| Không ai chơi cùng được | Mở 2 trình duyệt (một cái ẩn danh) tự chơi hai đội, rồi chiếu trận có sẵn để tua lại |
| Mọi thứ hỏng | Chiếu video demo quay sẵn (issue #32) |

## Mấy câu chắc chắn bị hỏi

Chi tiết ở issue #35, đây chỉ là ý chính để ai đứng gần thì trả lời.

- Khác gì r/place? r/place là một bức tranh cho cả thế giới, không thắng thua. Chấm cho mỗi lớp / nhóm mở phòng riêng, có luật chơi và kết thúc. Mỗi chế độ là một file luật, thêm chế độ không phải sửa lõi.
- 1000 người đo thế nào? Script tải thử tạo bot làm đúng như trình duyệt (xin token, mở socket, tải tranh, đặt ô liên tục), đo độ trễ từ lúc gửi ô tới lúc thấy ô đó quay về. Số liệu trong README.
- Sao không dùng Redis? Một tiến trình Node đã đủ cho mục tiêu 1000 người. Muốn chạy nhiều máy chủ mới cần Redis để chia sẻ trạng thái phòng.
- Server sập thì sao? Tranh lưu xuống MongoDB 15 giây một lần, lịch sử từng giây. Bật lại thì nạp tranh rồi đắp phần lịch sử sau đó, mất tối đa khoảng 1 giây vẽ.
- Chống gian lận đặt ô nhanh? Thời gian chờ do server kiểm tra, client chỉ hiển thị. Mỗi socket gửi quá 40 tin một giây là bị ngắt.
