// Công thức chế biến tại Xưởng (dữ liệu thuần, không phụ thuộc DOM).
// need: nguyên liệu cho 1 món (khoá là nông sản trong kho, riêng `wood` lấy từ tài nguyên Gỗ)
// time: giây nấu ở cấp 1 · mult: giá bán = mult × giá bán thô của nguyên liệu (2,5–3,5 lần)
// Thứ tự = bậc mở khoá; lãi mỗi giây tăng dần theo bậc.
export const RECIPES = {
  soup: { name: 'Súp Rau Củ Ấm', icon: '🥣', need: { cai: 2, khoaitay: 1 }, time: 10, mult: 2.8 },
  bakedpotato: { name: 'Khoai Tây Nướng Bơ', icon: '🍠', need: { khoaitay: 3, wood: 1 }, time: 12, mult: 2.7 },
  jam: { name: 'Mứt Dâu Tây Đỏ', icon: '🥫', need: { dautay: 3 }, time: 15, mult: 3.0 },
  pumpkinpie: { name: 'Bánh Bí Đỏ Mật Ong', icon: '🥧', need: { bi: 2, khoaitay: 1 }, time: 20, mult: 3.2 },
  dragonjuice: { name: 'Nước Ép Thanh Long', icon: '🍹', need: { thanhlong: 2, dautay: 1 }, time: 25, mult: 3.3, juice: true },
};
export const QUEUE_MAX = 3; // số món tối đa trong hàng đợi của một Xưởng
