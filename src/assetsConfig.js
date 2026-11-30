// Bảng ánh xạ tài nguyên đồ hoạ: ID công trình / trang trí → mô hình 3D ngoài (.glb/.gltf).
// Toàn bộ game dùng mô hình 3D Low-Poly dựng sẵn (models.js, cropModels.js), đồng bộ với nhà mái đỏ, rừng thông và dân làng.
// Muốn thay bằng mô hình riêng: đặt file vào public/ rồi ghi đường dẫn vào `model`; thiếu file hoặc lỗi → tự dùng mô hình dựng sẵn.
// model: đường dẫn .glb/.gltf tính từ public/ · fit: chiều rộng so với chân đế (1 = vừa khít) · rotY: xoay thêm (radian) · y: nâng/hạ
const keys = ['townhall', 'house', 'lumber', 'quarry', 'farm', 'windmill', 'storehouse', 'market', 'coop', 'bakery', 'cowpen', 'fishhut',
  'orchard', 'school', 'dock', 'bridge', 'tower', 'watermill', 'sheepfold', 'juicer',
  // trang trí
  'flowers', 'lantern', 'bench', 'well', 'fence', 'streetlamp', 'bush', 'scarecrow', 'flowerarch', 'rockgarden'];

export const assetsConfig = {
  buildings: Object.fromEntries(keys.map(k => [k, { model: null }])),
  // ví dụ: buildings.windmill = { model: 'assets/models/windmill.glb', fit: 0.9 }
};
