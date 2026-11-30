# Làng Rêu Xanh (cozy-village): quy tắc bắt buộc khi sửa code

Game xây làng 3D chạy trên trình duyệt (Vite + Three.js, JavaScript ES modules). Mọi lần chỉnh sửa đều phải tuân theo các quy tắc dưới đây.

## 1. Ngôn ngữ
- Mọi chữ người chơi nhìn thấy phải là tiếng Việt tự nhiên, có dấu đầy đủ. Áp dụng cho: giao diện, thông báo (toast), tên công trình, vật phẩm, cây trồng, nghề, nhiệm vụ, thành tựu, lời thoại, trợ giúp và nhật ký.
- Không để lọt chữ tiếng Anh hay câu dịch máy cứng nhắc vào UI.
- Chú thích trong code cũng viết bằng tiếng Việt, như phần code hiện có.

## 2. Đồ họa 3D
- Chỉ dùng Three.js theo phong cách 3D Low-Poly / Stylized ấm áp, đồng bộ với nhà mái đỏ, rừng thông và dân làng sẵn có:
  - Khối đa giác tối giản, vật liệu `MeshStandardMaterial` nhám với `flatShading: true`.
  - Vật thể đổ bóng thật: bật `castShadow`/`receiveShadow` theo nguồn sáng chung của bản đồ.
- **Không** dùng sprite 2D phẳng, ảnh billboard hay viền đen kiểu 2D cho cây trồng, công trình, trang trí hoặc dân làng.
- Giữ đúng tỉ lệ so với dân làng (cao ~1,35):
  - Hàng rào ngang hông (~0,6 lần dân làng).
  - Cột đèn ~1,8 lần dân làng.
  - Cây trồng nằm gọn trong ô luống, không tràn sang ô bên cạnh.
  - Công trình tương xứng với nhà mái đỏ.
- Mô hình dựng sẵn nằm ở:
  - Công trình và trang trí: `src/models.js`
  - Cây trồng (5 loại × 5 giai đoạn): `src/cropModels.js`
  - Dân làng: `src/villagerFactory.js`
- Mô hình ngoài `.glb` chỉ được gắn qua `src/assetsConfig.js` / `src/assets.js`. Thiếu file hoặc lỗi tải thì phải tự quay về mô hình dựng sẵn, không bao giờ để trống hình.
- Công trình mới phải đủ cả bốn chỗ: một builder trong `models.js`, một mục trong `DEFS` (`game.js`), một mục trong danh sách `BUILDINGS` của `viewer.js`, và một màu trong `COL` của `minimap.js` (trừ đồ trang trí).

## 3. Hiệu năng & nền tảng: ưu tiên Web PC màn hình rộng (Desktop-first)
- Trải nghiệm chính là trình duyệt PC có chuột và bàn phím. Mức đồ họa nằm ở `main.js` (`applyGfx` / `tierOf`, lưu riêng ở khoá `lrx-gfx`, không nằm trong bản lưu làng):
  - **Cao (PC)**, tự chọn khi máy có chuột và màn hình rộng: được dùng bóng đổ cập nhật mỗi khung hình (`shadowMap.autoUpdate = true`, bản đồ bóng 2048, `pixelRatio` của renderer và composer tối đa 1,5; Thường tối đa 1,25, Thấp cố định 1 để tự hạ cấu hình luôn nhẹ đi), hậu kỳ `EffectComposer` + `UnrealBloomPass` + `OutputPass`, bể đèn điểm có giới hạn, hover chuột và phím tắt.
  - **Thường / Thấp**: đường nhẹ cũ (bóng vẽ lại theo yêu cầu qua `markShadow` / `game.shadowDirty`, không bloom, không bể đèn). Không xoá hai mức này: máy yếu và điện thoại vẫn tự hạ xuống (`watchFps`).
- Đèn điểm (`PointLight`): chỉ dùng bể cố định đã có (lửa trại + 7 đèn không đổ bóng gán cho nguồn sáng gần camera). Không thêm đèn riêng cho từng đèn lồng / cửa sổ, không bật tắt `.visible` trong lúc chơi (đổi số đèn bắt biên dịch lại shader); chỉ đổi vị trí và cường độ.
- Bloom chỉ làm tỏa sáng nguồn sáng thật (vật liệu phát sáng mạnh: lửa, đèn lồng, cửa sổ sáng, Mảnh Sao Băng, cây Đặc biệt); giữ ngưỡng cao và cường độ dịu ban ngày để cỏ, tuyết không bị lóa.
- Phím camera dành riêng: W A S D, mũi tên, Q / E (theo `e.code`). Phím mở bảng không được trùng các phím này.
- Vật thể lặp lại (cây trồng, chi tiết trang phục dân làng, cây rừng...) phải tái sử dụng Geometry/Material: dùng bộ nhớ đệm (cache) hoặc gộp mesh bằng `mergeGeometries` với màu theo đỉnh (vertex colors).
- Không tạo Geometry/Material mới trong mỗi khung hình hay mỗi lần lặp; chỉ dựng lại khi trạng thái thực sự đổi (ví dụ: đổi giống cây hoặc đổi giai đoạn).
- Hiệu ứng tạm thời (pháo hoa, hạt) phải được gỡ khỏi scene và giải phóng (`dispose`) khi hết. Raycast khi rê chuột phải được giới hạn tần suất (hiện ~15 lần/giây).

## 4. Dữ liệu lưu game & kiểm tra địa hình
- **Không làm hỏng bản lưu cũ** trong localStorage (khoá `lang-reu-xanh-v1`; `?test` dùng khoá `-test`; `#creative` dùng khoá `-creative`):
  - Thêm trường mới thì phải có giá trị mặc định khi tải bản lưu cũ trong `restore()`.
  - Đổi tên hay bỏ một mục (giống cây, tài nguyên...) thì phải có bước chuyển đổi, ví dụ `CROP_MIGRATE` trong `crops.js`.
  - Một lỗi ném ra trong `restore()` sẽ làm làng của người chơi bị cất sang bản dự phòng, nên phải tránh tuyệt đối.
- `QUESTS` được lưu theo vị trí: chỉ được **thêm vào cuối**, không chèn hay xoá ở giữa; thứ tự hiển thị đặt bằng `ord`.
- Không phá hệ thống kiểm tra vị trí xây dựng: `terrain.validate` (`terrain.js`) cùng `checkPlace` / `legacyRules` (`game.js`). Công trình mới phải khai báo `allowedTerrain` / `near` / `noBlock` phù hợp và bị chặn đúng khi đặt lên nước, đường đi, tảng đá, ô đã có công trình hoặc ngoài vùng xây.
- Cân bằng kinh tế: khi đổi số liệu cây trồng hoặc nhiệm vụ, giữ nguyên thứ tự năng suất tăng dần theo bậc mở khoá, và kiểm tra lương thực không về 0 khi chỉ có các cây khởi đầu.

## 5. Quy trình kiểm tra trước khi báo hoàn thành
1. Kiểm tra build không lỗi. Dự án là JavaScript nên không có bước kiểm tra kiểu TypeScript; dùng `vite build`. Build ra thư mục tạm để không ghi đè `dist/` khi chưa được yêu cầu:
   ```
   npx vite build --outDir <thư mục tạm> --emptyOutDir
   ```
   Chỉ chạy `npm run build` (ghi vào `dist/`) khi người dùng yêu cầu xuất bản.
2. Chạy bộ kiểm tra headless trong `tests/` bằng `npm test` (Node, không cần trình duyệt; mỗi file `*.test.mjs` in PASS / FAIL). Tính năng mới nên có thêm file kiểm tra trong `tests/`.
3. Nếu thay đổi hiện được trên màn hình: mở bản chạy thử với `?test` (không dùng làng thật của người chơi) và xác nhận không có lỗi trong console.
4. Báo đúng những gì đã kiểm tra và những gì chưa kiểm tra được.
