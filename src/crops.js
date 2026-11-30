// Cấu hình 5 loại cây trồng (dữ liệu thuần, không phụ thuộc DOM).
// grow: giây để lớn hết (trước hệ số mùa / mưa / nông dân / lễ hội)
// yield: nông sản cả ruộng (10 ô × 1, Cây Bội Thu ×2) · price: xu mỗi nông sản · food: lương thực khi nấu · seed: giá 1 hạt (gieo 1 ô; cải xanh = hạt để dành miễn phí)
// unlock: { th: n } cần Nhà Chung cấp n · { quest: true } mở khi nhận thưởng nhiệm vụ có `unlock: <id>` · không có = mở sẵn
// juice: (cũ) Xưởng Nước Ép tự ép, nay Xưởng Chế Biến dùng công thức trong recipes.js · look: thông số cho mô hình 3D dựng sẵn (dùng khi chưa có ảnh sprite)
export const STAGES = ['Gieo hạt', 'Nảy mầm', 'Cây non', 'Cây trưởng thành', 'Ra quả (thu hoạch)'];

export const cropsConfig = {
  cai: {
    name: 'Cải xanh', icon: '🥬', kind: 'Ngắn ngày', grow: 40, yield: 10, price: 2, food: 2, seed: 0,
    look: { form: 'cai', leaf: '#6dbb45', leaf2: '#9ad86a', stem: '#d8ecb0', seed: '#d9c48a' },
  },
  khoaitay: {
    name: 'Khoai tây', icon: '🥔', kind: 'Ngắn – trung ngày', grow: 95, yield: 10, price: 5, food: 4, seed: 1,
    look: { form: 'potato', leaf: '#5aa646', leaf2: '#7fc25a', ripe: '#93ab52', seed: '#c9a46a', flower: '#ffffff', fruit: '#c99a5a' },
  },
  dautay: {
    name: 'Dâu tây', icon: '🍓', kind: 'Trung ngày', grow: 130, yield: 10, price: 8, food: 2, seed: 1, unlock: { quest: true }, juice: true,
    look: { form: 'strawberry', s3: 0.9, leaf: '#3f9a3a', leaf2: '#62b54c', seed: '#f2d6a0', flower: '#ffffff', fruit: '#e2343c' },
  },
  bi: {
    name: 'Bí đỏ', icon: '🎃', kind: 'Trung – dài ngày', grow: 190, yield: 10, price: 14, food: 9, seed: 2, unlock: { th: 2 },
    look: { form: 'pumpkin', s3: 0.85, leaf: '#4f9a3e', leaf2: '#78b952', seed: '#efe3b8', flower: '#ffc83a', fruit: '#ee8a2a' },
  },
  thanhlong: {
    name: 'Thanh long', icon: '🐉', kind: 'Dài ngày', grow: 280, yield: 10, price: 26, food: 4, seed: 3, unlock: { quest: true }, juice: true,
    look: { form: 'dragon', leaf: '#4f9e48', leaf2: '#6fbb58', seed: '#2a2a2a', flower: '#fff6e0', fruit: '#e64c8c', post: '#8a6440' },
  },
};

// Giống đã bỏ ở bản cũ → giống gần nhất còn lại (dùng khi tải bản lưu cũ)
export const CROP_MIGRATE = { carot: 'khoaitay', dauque: 'cai', dualeo: 'cai', ot: 'khoaitay', khoailang: 'khoaitay', dauphong: 'dautay', mia: 'bi', nho: 'thanhlong', duahau: 'thanhlong' };

// Giai đoạn 1–5 theo độ lớn (0..1); 0 = ô trống
export function stageOf(growth, planted = true) {
  if (!planted) return 0;
  if (growth >= 1) return 5;
  if (growth < 0.12) return 1;
  if (growth < 0.35) return 2;
  if (growth < 0.68) return 3;
  return 4;
}
