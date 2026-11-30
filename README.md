# Làng Rêu Xanh

Game xây làng ấm cúng 3D chạy trên trình duyệt (Three.js + Vite). Mọi mô hình, âm thanh và nhạc đều tạo bằng code, không dùng tài nguyên ngoài.

- Chơi ngay trên trình duyệt (GitHub Pages): https://khoishpy123.github.io/cozy-village/
- Bản đăng trên Claude (riêng tư cho tới khi bạn chia sẻ): https://claude.ai/artifact/GaW8BBRE5YCwvZiinvr3YD
- Chạy trên máy:

```powershell
git clone https://github.com/khoishpy123/cozy-village.git
cd cozy-village
npm install
npm run dev
```

Rồi mở http://localhost:5173. Thêm `?test` (http://localhost:5173/?test) để chơi thử với bản lưu riêng, hoặc `#creative` để vào chế độ sáng tạo.

## Bắt đầu nhanh

1. Mở **Xây dựng** (phím B), đặt **Lán Tiều Phu** gần rừng. Thợ xây (mũ cam) sẽ dựng nó.
2. Mở **Dân làng** (phím V), giao việc cho người rảnh rỗi: Tiều phu, Nông dân, Thợ đá…
3. Giữ lương thực luôn dương: Ruộng Rau, Chuồng Gà, Chòi Câu Cá, Vườn Cây Ăn Trái.
4. Xây **Nhà Gỗ** để có chỗ ở. Dân mới tự chuyển đến khi đủ chỗ và đủ lương thực.
5. Nâng cấp **Nhà Chung** để mở khóa công trình mới và mở rộng làng.
6. Làm theo **Nhiệm vụ** bên trái để nhận xu.

## Điều khiển

| Việc | Chuột | Điện thoại |
|---|---|---|
| Di chuyển bản đồ | Kéo chuột trái | Kéo một ngón |
| Xoay / phóng to | Chuột phải / cuộn chuột | Hai ngón |
| Xây | Bấm để đặt (Shift đặt tiếp, chuột phải hủy) | Chạm để đặt thử, chạm lần nữa để xây |
| Chọn | Bấm vào nhà, dân làng, thú cưng, cáo, xe hàng | Chạm |

Phím tắt: **T** Chỉnh thời gian (tester) · **B** Xây dựng · **D** Trang trí · **V** Dân làng · **K** Kho hàng · **A** Thành tựu · **J** Nhật ký · **1/2/3** Tốc độ · **N** Bỏ qua đêm · **P** Chụp ảnh · **H** Trợ giúp · **Esc** Đóng/hủy.

## Công trình

- **Nhà Chung** (3 cấp): trung tâm làng, mở khóa công trình mới, mở rộng làng.
- **Nhà Gỗ**: chỗ ở (đổi màu mái, trang trí hiên). **Nhà Kho**: thêm sức chứa.
- **Lán Tiều Phu**, **Lán Thợ Đá**, **Ruộng Rau**, **Cối Xay Gió**, **Cối Xay Nước** (sát sông).
- **Chuồng Gà**, **Chuồng Bò**, **Chòi Câu Cá** (gần nước), **Vườn Cây Ăn Trái**.
- **Sạp Chợ** (mua bán, giá đổi mỗi ngày, chợ phiên mỗi 7 ngày), **Tiệm Bánh**, **Bến Thuyền** (thuyền hàng mua hàng dư).
- **Trường Học** (tay nghề ★1–★5), **Tháp Canh** (báo trước sự kiện), **Cầu Gỗ** (đặt trên sông).
- Trang trí: Bồn Hoa, Đèn Lồng, Ghế Gỗ, Giếng Nước, Lối đá, Vườn hoa, Chó và Mèo.

## Dân làng

Nghề: Tiều phu, Thợ đá, Nông dân, Thợ xây, Thợ bánh, Ngư dân, Người đưa cơm. Mỗi người có tuổi, nhà ở, sức lực, tâm trạng, tay nghề, bạn bè. Họ kết bạn, cưới nhau, có em bé; tới 60 tuổi thì nghỉ hưu. Bấm vào họ để đổi nghề, đổi tên, đổi trang phục.

## Thời gian và thời tiết

Một ngày dài 6 phút, mỗi mùa 3 ngày, một năm 12 ngày (có bảng tổng kết cuối năm). Ban đêm dân làng về nhà ngủ. Có mưa, giông bão, tuyết, lá bay, hoa anh đào, sương mù buổi sáng và cầu vồng. Mùa đông ao đóng băng để trượt băng.

## Sự kiện

Thương nhân, du khách chấm điểm, cáo rình chuồng gà (bấm để đuổi), giông bão, quà từ làng bên, lễ hội theo mùa (đèn lồng thả sông, đèn trời).

## Xóm láng giềng (NPC)

Trong rừng quanh làng có 4 khoảng đất trống. Dân NPC sẽ tự đến lập xóm theo thời gian: Xóm Đông (ngày 1), Xóm Nam (ngày 2), Xóm Tây (ngày 4), Xóm Bắc bên kia sông (ngày 6). Mỗi xóm có trưởng xóm, màu mái riêng, tự xây dần khoảng 20 công trình (nhà, ruộng, chợ, cối xay, trường học…) và đông dần tới 10 người. Có đường nối về làng chính; thỉnh thoảng người trong xóm ghé thăm làng bạn. Các xóm cũng có điểm làng đẹp thật và đứng chung bảng xếp hạng với bạn (mục Thành tựu). Bấm vào nhà hoặc người trong xóm để xem thông tin.

## Lưu game

Game tự lưu mỗi 15 giây và khi đóng trang. Trong **Kho hàng**: Tải file lưu, Sao chép mã lưu, Nhập file lưu, Dán mã lưu, Làng mới, Chế độ sáng tạo (bản lưu riêng).

## Cài đặt

Nút 🔊: âm lượng nhạc và tiếng động, chất lượng đồ họa (Tự động/Cao/Thấp). Ở chế độ Tự động, game tự giảm đồ họa nếu máy chạy chậm.

## Đăng lại lên mạng

```powershell
npm run build
```

Rồi đăng lại thư mục `dist` (index.html và thư mục assets).

## Cấu trúc mã

- `src/main.js`: cảnh, camera, ánh sáng, ngày đêm, đặt công trình, chuột/chạm, vòng lặp
- `src/game.js`: kinh tế, công trình, dân làng, sự kiện, lưu/tải
- `src/models.js`: mô hình 3D dựng từ khối cơ bản
- `src/world.js`: địa hình, rừng, sông, ao, cầu, mở rộng làng
- `src/nav.js`: tìm đường A*
- `src/ambient.js`: cừu, chim, vịt, bướm, đom đóm, mèo, đèn lồng, khói
- `src/weather.js`: mưa, tuyết, lá, hoa anh đào
- `src/sound.js`: âm thanh và nhạc nền tạo bằng Web Audio
- `src/minimap.js`: bản đồ nhỏ
- `src/ui.js`, `src/style.css`, `index.html`: giao diện
