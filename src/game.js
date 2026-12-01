// Trạng thái game: kinh tế, công trình, dân làng và nhiệm vụ.
import * as THREE from 'three';
import { makeCaravan, makeShard, shardMat, makeSheep, makeBuilding, makeScaffold, makeVillager, dressVillager, makeMerchant, makeChicken, makeCow, makeFestival, makeFox, makePorch, makePet, makeSnowman, makeBoat, applyOutfit, setRoofColor, mat, box, ball, glow, glowLit, ovenMat } from './models.js';
import { FLAT_R as FR, riverDist, RIVER, BRIDGE, ZONES, inZone } from './world.js';
import { Nav } from './nav.js';
import { Terrain } from './terrain.js';
import { cropsConfig, STAGES, stageOf, CROP_MIGRATE } from './crops.js';
import { makeCropStage } from './cropModels.js';
import { RECIPES, QUEUE_MAX } from './recipes.js';
import { FLAT_R, POND, MEADOW, heightAt } from './world.js';

export const ICON = { coins: '🪙', wood: '🪵', stone: '🪨', food: '🍲', produce: '🧺', seeds: '🌱', shards: '🌠' };
export const RES_NAME = { coins: 'Xu', wood: 'Gỗ', stone: 'Đá', food: 'Lương thực', produce: 'Nông sản', seeds: 'Hạt giống', shards: 'Mảnh Sao Băng' };
export const PRICES = { wood: 6, stone: 8, food: 5 }; // xu cho mỗi 10 đơn vị
// 5 giống cây khai báo trong crops.js (cropsConfig)
export const CROPS = cropsConfig;
export { STAGES };
// Giá bán thô của nguyên liệu một món (Gỗ tính theo giá chợ 10 gỗ)
export const rawValue = need => Object.entries(need).reduce((s, [k, n]) => s + n * (k === 'wood' ? PRICES.wood / 10 : CROPS[k].price), 0);
export { RECIPES, QUEUE_MAX };
// Món chế biến: food = 0 để dân làng không đem nấu thay lương thực
export const GOODS = { ...Object.fromEntries(Object.entries(CROPS).map(([k, c]) => [k, { name: c.name, icon: c.icon, price: c.price, food: c.food }])), wool: { name: 'Len cừu', icon: '🧶', price: 4, food: 0 }, juice: { name: 'Nước ép', icon: '🧃', price: 10, food: 0 },
  ...Object.fromEntries(Object.entries(RECIPES).map(([k, r]) => [k, { name: r.name, icon: r.icon, price: Math.round(r.mult * rawValue(r.need)), food: 0, dish: true }])) };
export const DISHES = Object.keys(RECIPES);
const cropMap = f => Object.fromEntries(Object.keys(CROPS).map(k => [k, f(k)]));
const CROP_IDS = Object.keys(CROPS);
export const SEED_CAP = 99;
export const RESERVE = 10; // số nông sản ăn được giữ lại khi bán nhanh phần dư
export const FEST_LEN = 45, BUFF_LEN = 180;
const TEND = [1, 1.25, 1.4, 1.5];
const CELLS = 10; // số ô đất mỗi ruộng (5 luống × 2 ô, mỗi ô 2 gốc)
export const GOLDEN_CHANCE = 0.15; // xác suất một ô thành Cây Bội Thu khi chín
const BIT_GEO = new THREE.IcosahedronGeometry(0.05, 0);
const SOIL_BIT = new THREE.MeshStandardMaterial({ color: '#7a5233', flatShading: true, roughness: 0.9 });
const GOLD_BIT = new THREE.MeshStandardMaterial({ color: '#ffe08a', emissive: '#ffc93a', emissiveIntensity: 1.6, flatShading: true });
const GOLD_DISC = new THREE.CircleGeometry(0.5, 10);
const SPECIAL_DISC_MAT = new THREE.MeshBasicMaterial({ color: '#b98cff', transparent: true, opacity: 0.38, depthWrite: false }); // vầng sáng ô Đặc biệt
const GOLD_DISC_MAT = new THREE.MeshBasicMaterial({ color: '#ffd45a', transparent: true, opacity: 0.32, depthWrite: false }); // hệ số lớn nhanh theo số nông dân đang chăm ô ruộng

// ---------- Độ Ấm Cúng ----------
// Mốc thưởng: đạt mốc càng cao, hạnh phúc tối thiểu của làng càng được giữ vững
export const COZY_TIERS = [{ pts: 30, floor: 30 }, { pts: 80, floor: 40 }, { pts: 150, floor: 50 }];
export const COZY_R = { rest: 6, farm: 4 }; // bán kính vùng: từ tâm lửa trại / nhà ở tới mép món đồ · từ món đồ tới mép luống rau
export const CAMP = { x: 1, z: 9.5 }; // tâm đống lửa trại giữa sân
export const restPct = n => n ? Math.min(0.45, 0.2 + 0.05 * (n - 1)) : 0; // hồi sức ban đêm +20% … +45%
export const FENCE_FARM_MAX = 2; // mỗi ruộng chỉ tính tối đa 2 đoạn hàng rào cho Đất Màu Mỡ
export const fertPct = n => n ? Math.min(0.25, 0.1 + 0.03 * (n - 1)) : 0; // Đất Màu Mỡ: giảm thời gian lớn 10% … 25%
// Khoảng cách từ một điểm tới mép khu đất vuông của công trình (0 nếu nằm trong)
const rectDist = (x, z, b) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.def.size), Math.max(0, Math.abs(z - b.z) - b.def.size));

// ---------- Cột mốc Lễ hội: phần thưởng vĩnh viễn theo số lễ hội đã tổ chức ----------
// Tính lại từ stats.festivals nên bản lưu cũ đã tổ chức lễ hội vẫn được mở khóa (riêng quà hạt giống chỉ tặng lúc tổ chức)
export const FEST_MILESTONES = [
  { icon: '🎃', text: 'Mở khóa sớm hạt Bí đỏ (không cần Nhà Chung cấp 2) + tặng 6 hạt bí', crop: 'bi', seeds: { bi: 6 } },
  { icon: '📦', text: 'Kho hàng +100 sức chứa vĩnh viễn', storage: 100 },
  { icon: '🐉', text: 'Mở khóa hạt Thanh long + tặng 3 hạt', crop: 'thanhlong', seeds: { thanhlong: 3 } },
  { icon: '📜', text: 'Bản vẽ Xưởng Chế Biến và Tiểu Cảnh Non Bộ: xây được không cần Nhà Chung cấp 2', blueprints: ['juicer', 'rockgarden'] },
];
export const FEST_LATER = { icon: '📦', text: 'Kho hàng +50 sức chứa vĩnh viễn', storage: 50 }; // từ lễ hội thứ 5 (tối đa 4 lần)
export const festMilestone = n => FEST_MILESTONES[n] || (n < FEST_MILESTONES.length + 4 ? FEST_LATER : null); // n: số lễ hội đã tổ chức trước đó
export const CELEB_HAPPY = 15, CELEB_LEN = 360; // ăn mừng: +15% hạnh phúc cả làng trong 1 ngày

// Quà quay lại mỗi giờ vắng mặt: gỗ theo tiều phu, đá theo thợ đá, xu theo người có nghề
export const OFFLINE = { minMin: 10, maxMin: 360, wood: 60, stone: 40, coins: 15 };

// Cây trong bán kính 4,5 ô (tính tới mép chân đế) của công trình: chặt xong gốc tự tan, không mọc lại
export const TREE_CLEAR_R = 4.5, STUMP_FADE = 3; // giây gốc cây thu nhỏ rồi biến mất
export const FIRE_ANCHOR = { x: 1, z: 9.5, h: 1.5 }; // lửa trại trung tâm (vòng đá + ghế)
const treeNear = (t, x, z, h) => Math.hypot(Math.max(0, Math.abs(t.x - x) - h), Math.max(0, Math.abs(t.z - z) - h)) <= TREE_CLEAR_R;
// Công trình giữ đất: mọi công trình thường, cầu, Tiểu cảnh lớn; đồ trang trí nhỏ (hàng rào, đèn, hoa...) không tính
export const clearsTrees = def => !def.decor || def.size >= 2;

// ---- Sinh tồn ấm cúng (chỉ áp dụng ở Chế độ Sinh tồn; Thư giãn giữ nguyên lối chơi cũ) ----
export const SURV = {
  fireDaily: 2,      // gỗ lửa trại đốt mỗi ngày
  relight: 3,        // gỗ để nhóm lại lửa
  coldDrain: 1.5,    // ❄️ Lạnh cóng: mất năng lượng nhanh hơn 50%
  warmLen: 180,      // 🔥 Ấm áp: 12 giờ game (1 ngày = 360 giây)
  frost: 1.5,        // sương giá mùa Đông: thời gian lớn +50%
  hungryWork: 0.6,   // 😩 Đói bụng: làm việc chậm 40%
  stormChance: [0.2, 0.25, 0.15, 0.06], // khi trời chuyển xấu: tỉ lệ thành Mưa bão theo mùa (Xuân, Hạ, Thu, Đông)
  stormLen: [30, 45],
  raidGap: 50, raidChance: 0.4, // đêm: cứ ~50 giây xét một lần, 40% có cáo mò tới ruộng chín
  foxBites: 3, foxCoins: 2,
  tick: 0.25,        // chu kỳ kiểm tra sinh tồn (giây thật)
};

// ---- Nâng cấp công trình: công trình chính (Nhà ở, Nhà Kho, Xưởng) và Lửa trại lên tới cấp 5, còn lại cấp 3 ----
export const MAX_LV = 3, MAX_LV_MAIN = 5;
export const HOUSE_REST = 0.15;                 // mỗi cấp Nhà ở: dân ngủ ở đó hồi sức nhanh hơn 15%
export const CAMP_UP = { radius: 1, rest: 0.15, base: { coins: 40, wood: 30, stone: 20 } }; // mỗi cấp Lửa trại: +1 ô vùng ấm cúng, nghỉ bên lửa hồi sức +15%
const LEVEL_FLAG = ['', '', '#4f7fb3', '#e5ac36', '#c4553d', '#8e5cc2']; // màu cờ huy hiệu cấp 2–5
const upMul = l => (l >= 3 ? 1 + 0.6 * (l - 2) : 1); // từ cấp 3 trở lên chi phí tăng mạnh hơn

// ---- Đột biến cây trồng: Thường · Vàng (15%) · Đặc biệt (5%, cần đúng mùa hoặc tiểu cảnh cạnh ruộng) ----
export const SPECIAL_CHANCE = 0.05;
export const TIERS = ['Thường', 'Vàng', 'Đặc biệt'];
export const SPECIAL = {
  cai: { name: 'Cải Hoa Xuân', cond: 'spring', hint: 'Chín vào mùa Xuân' },
  khoaitay: { name: 'Khoai Tím Đồng Quê', cond: 'scarecrow', hint: 'Có Bù Nhìn trong 4 ô quanh ruộng' },
  dautay: { name: 'Dâu Hồng Đèn Lồng', cond: 'lamp', hint: 'Có Đèn Lồng hoặc Đèn Đường trong 4 ô quanh ruộng' },
  bi: { name: 'Bí Ngô Trăng Thu', cond: 'autumn', hint: 'Chín vào mùa Thu' },
  thanhlong: { name: 'Thanh Long Nắng Hạ', cond: 'summer', hint: 'Chín vào mùa Hạ' },
};
// ---- Sổ tay Bách khoa: 15 nông sản, 5 món ăn, 5 nghề; hoàn thành mỗi nhóm mở buff vĩnh viễn ----
export const CODEX_JOBS = ['wood', 'stone', 'farm', 'fish', 'bake'];

// ---- Lễ hội leo thang theo Năm (1 năm = 12 ngày): cần Điểm Ấm cúng và món chế biến; lễ hội đầu tiên mỗi năm thưởng +2 chỗ ở vĩnh viễn ----
export const FEST_YEAR_BEDS = 2;
export const ZONE_COZY = [40, 80, 120, 160]; // Điểm Ấm cúng cần có để mở vùng đất thứ 1, 2, 3, 4

// ---- Đoàn lữ hành (ban ngày) & Mưa sao băng (ban đêm) ----
export const CARAVAN = { gap: [4, 5], arrive: 7, leave: 19, eliteSpeed: 1.2 }; // mỗi 4–5 ngày, 07:00 tới, 19:00 rời đi; dân Tinh anh làm nhanh hơn 20%
export const ELITE_JOBS = ['wood', 'stone', 'farm', 'fish', 'bake', 'build'];
export const METEOR = { chance: 0.2, start: 20.5, keepUntil: 10, fallLen: 1.6 }; // 20% đêm quang; Mảnh Sao Băng giữ tới 10:00 sáng hôm sau
export const BLESS_COST = [0, 1, 1, 2, 3]; // mảnh để lên 1 sao, theo số sao hiện tại (1★→2★: 1 … 4★→5★: 3)
const MAX_SHARDS = 4;
export const FEST_FANCY = ['jam', 'pumpkinpie', 'dragonjuice']; // món cao cấp: cần giống cây mở khoá sau (dâu, bí, thanh long)
export function festYearReq(y) {
  return {
    cozy: y <= 1 ? 30 : y === 2 ? 80 : 150 + 70 * (y - 3), // năm 1: 30 · năm 2: 80 · năm 3: 150 · rồi +70 mỗi năm
    dishes: y <= 1 ? 0 : y === 2 ? 2 : y + 1,              // năm 2: 2 món · năm 3: 4 · năm 4: 5…
    fancy: y <= 2 ? 0 : y - 2,                             // trong đó món cao cấp: năm 3: 1 · năm 4: 2…
  };
}
export const CODEX_PERKS = {
  crops: { name: 'Nông sản', icon: '🧺', text: '+10% sản lượng thu hoạch ở mọi ruộng', mul: 1.1 },
  dishes: { name: 'Món ăn', icon: '🍲', text: 'Món chế biến bán giá cao hơn 15%', mul: 1.15 },
  jobs: { name: 'Nghề', icon: '🛠️', text: '+10% tốc độ làm việc cho cả làng', mul: 1.1 },
};

export const DEFS = {
  townhall: { name: 'Nhà Chung', icon: '🏛️', size: 3, cost: { wood: 80, stone: 60 }, up: '+3 chỗ ở, mở khóa công trình mới', hidden: true, pop: 3, build: 1, dropoff: ['wood', 'stone', 'food'], desc: 'Trung tâm làng, nơi dân làng mang tài nguyên về.' },
  house: { name: 'Nhà Gỗ', icon: '🏠', size: 2, cost: { wood: 30, stone: 10 }, pop: 3, build: 12, desc: 'Thêm 3 chỗ ở. Dân mới sẽ tự chuyển đến khi đủ lương thực.', up: '+2 chỗ ở, ngủ hồi sức nhanh hơn 15%', maxLv: 5 },
  lumber: { name: 'Lán Tiều Phu', icon: '🪓', size: 2, cost: { wood: 40 }, build: 10, dropoff: ['wood'], desc: 'Thêm 3 suất tiều phu. Nơi gửi gỗ gần rừng.', up: '+2 suất tiều phu' },
  quarry: { name: 'Lán Thợ Đá', icon: '⛏️', size: 2, cost: { wood: 50 }, build: 12, dropoff: ['stone'], desc: 'Mở nghề thợ đá (3 suất). Nơi gửi đá.', up: '+2 suất thợ đá' },
  farm: { name: 'Ruộng Rau', icon: '🥕', size: 3, cost: { wood: 25 }, build: 8, desc: 'Bấm vào ruộng để chọn giống: cải nhanh, bí ngô lãi cao. Nông dân phụ trách giúp cây lớn nhanh hơn 20–33% và tự thu hoạch, gieo lại.', up: '+1 nông dân, +25% sản lượng' },
  windmill: { req: 2, name: 'Cối Xay Gió', icon: '🌾', size: 2, cost: { wood: 60, stone: 40 }, build: 20, dropoff: ['food'], desc: 'Mỗi vụ rau cho thêm 50% lương thực.', up: '+25% sản lượng ruộng' },
  storehouse: { name: 'Nhà Kho', icon: '📦', size: 2, cost: { wood: 50, stone: 25 }, build: 15, storage: 200, dropoff: ['wood', 'stone', 'food'], desc: 'Thêm 200 sức chứa cho mỗi loại tài nguyên.', up: '+150 sức chứa', maxLv: 5 },
  market: { req: 2, name: 'Sạp Chợ', icon: '🧺', size: 2, cost: { wood: 60, stone: 20 }, build: 15, desc: 'Cho phép bán tài nguyên. Mỗi phút thu 2 xu cho mỗi dân làng.', up: '+1 xu mỗi dân làng mỗi phút' },
  coop: { name: 'Chuồng Gà', icon: '🐔', size: 2, cost: { wood: 35, coins: 20 }, build: 8, desc: 'Gà đẻ trứng: cứ 30 giây thêm 3 lương thực.', up: '+1 gà, thêm 1 trứng mỗi lần' },
  bakery: { req: 2, name: 'Tiệm Bánh', icon: '🥖', size: 2, cost: { wood: 50, stone: 30 }, build: 14, desc: 'Thợ bánh dùng lương thực nướng bánh để bán lấy xu.', up: '+1 thợ bánh, +25% xu' },
  cowpen: { req: 3, name: 'Chuồng Bò', icon: '🐄', size: 3, cost: { wood: 70, stone: 30, coins: 60 }, build: 16, desc: 'Bò cho sữa: cứ 40 giây thêm 6 lương thực.', up: '+1 bò, thêm 2 sữa mỗi lần' },
  fishhut: { name: 'Chòi Câu Cá', icon: '🎣', size: 2, cost: { wood: 40 }, build: 10, dropoff: ['food'], near: 'water', desc: 'Phải xây gần sông hoặc ao. 2 ngư dân câu cá, mỗi lần 4 lương thực.', up: '+1 ngư dân, +1 cá mỗi lần' },
  orchard: { name: 'Vườn Cây Ăn Trái', icon: '🍎', size: 3, cost: { wood: 45, coins: 30 }, build: 12, desc: 'Xuân ra hoa; Hạ và Thu tự cho 8 lương thực mỗi 45 giây; Đông nghỉ.', up: '+4 trái cây mỗi lần' },
  school: { req: 2, name: 'Trường Học', icon: '🏫', size: 2, cost: { wood: 60, stone: 40, coins: 50 }, build: 16, desc: 'Dân làng học nghề nhanh gấp đôi. Tay nghề càng cao làm việc càng nhanh (3★ +15%, 5★ +30% và dụng cụ vàng).', up: 'Học nghề nhanh hơn nữa' },
  dock: { name: 'Bến Thuyền', icon: '⚓', size: 2, cost: { wood: 60, stone: 20 }, build: 12, near: 'river', desc: 'Xây sát bờ sông. Thuyền hàng ghé bến mua hàng dư (trên 150) với giá tốt.', up: 'Thuyền trả thêm 25%' },
  bridge: { allowedTerrain: ['water'], name: 'Cầu Gỗ', icon: '🌉', size: 1, cost: { wood: 80, stone: 20 }, build: 10, onRiver: true, desc: 'Đặt ngay trên dòng sông để dân làng có thêm đường qua sông.' },
  tower: { req: 2, name: 'Tháp Canh', icon: '🔭', size: 1, cost: { wood: 70, stone: 30 }, build: 14, desc: 'Báo trước sự kiện bất ngờ khoảng 30 giây và cho phép thu camera xa hơn.' },
  watermill: { req: 2, name: 'Cối Xay Nước', icon: '🛞', size: 2, cost: { wood: 70, stone: 40 }, build: 16, near: 'river', desc: 'Xây sát bờ sông. Xay bột: Tiệm Bánh thu thêm 50% xu, ruộng rau thêm 15%.', up: '+25% xu cho Tiệm Bánh' },
  sheepfold: { name: 'Chuồng Cừu', icon: '🐑', size: 2, cost: { wood: 50, coins: 30 }, build: 10, desc: 'Nuôi cừu ngay trong làng. Thêm 2 suất Người chăn cừu; chăn ở chuồng thì mỗi lần xén được nhiều len hơn ngoài đồng.', up: '+1 cừu, +1 len mỗi lần xén' },
  juicer: { req: 2, name: 'Xưởng Chế Biến', icon: '🧑‍🍳', size: 2, cost: { wood: 60, stone: 30, coins: 40 }, build: 14, workshop: true, desc: 'Bấm vào Xưởng để chọn công thức: nấu súp, nướng khoai, làm mứt, bánh bí và nước ép. Món chế biến bán giá gấp 2,5–3,5 lần nông sản thô. Hàng đợi 3 món ở cấp 1, mỗi cấp thêm 1 ô (cấp 5: 7 ô).', up: 'Thêm 1 ô hàng đợi, nấu nhanh hơn 20%', maxLv: 5 },
  flowers: { cozyPoints: 6, zone: ['rest', 'farm'], allowedTerrain: ['grass', 'camp_zone'], name: 'Bồn Hoa', icon: '🌷', size: 1, cost: { coins: 15 }, build: 3, decor: 3, desc: '+3 hạnh phúc.' },
  lantern: { cozyPoints: 10, zone: ['rest', 'farm'], lamp: true, allowedTerrain: ['grass', 'camp_zone'], name: 'Đèn Lồng', icon: '🏮', size: 1, cost: { coins: 20 }, build: 3, decor: 4, desc: '+4 hạnh phúc.' },
  bench: { cozyPoints: 8, zone: ['rest'], allowedTerrain: ['grass', 'camp_zone'], name: 'Ghế Gỗ', icon: '🪑', size: 1, cost: { coins: 25 }, build: 4, decor: 5, desc: '+5 hạnh phúc.' },
  well: { cozyPoints: 15, zone: [], allowedTerrain: ['grass', 'camp_zone'], name: 'Giếng Nước', icon: '🪣', size: 1, cost: { coins: 40, stone: 15 }, build: 8, decor: 8, desc: '+8 hạnh phúc.' },
  fence: { cozyPoints: 1, zone: ['farm'], allowedTerrain: ['grass', 'camp_zone'], name: 'Hàng Rào Gỗ', icon: '🪵', size: 1, cost: { wood: 6, coins: 2 }, build: 1, decor: 1, noBlock: true, desc: '+1 hạnh phúc. Tự nối với hàng rào bên cạnh; giữ Shift để đặt liền một dãy. Dân làng vẫn đi qua được.' },
  streetlamp: { cozyPoints: 10, zone: ['rest', 'farm'], lamp: true, allowedTerrain: ['grass', 'camp_zone'], name: 'Đèn Đường', icon: '💡', size: 1, cost: { coins: 25, stone: 5 }, build: 3, decor: 4, desc: '+4 hạnh phúc. Tự sáng khi trời tối.' },
  bush: { cozyPoints: 5, zone: ['rest', 'farm'], allowedTerrain: ['grass', 'camp_zone'], name: 'Bụi Hoa', icon: '🌺', size: 1, cost: { coins: 10 }, build: 2, decor: 2, desc: '+2 hạnh phúc.' },
  scarecrow: { cozyPoints: 4, zone: ['farm'], allowedTerrain: ['grass', 'camp_zone'], name: 'Bù Nhìn', icon: '🎎', size: 1, cost: { coins: 12, wood: 5 }, build: 2, decor: 2, desc: '+2 hạnh phúc. Đuổi chim: ruộng trong bán kính 7 ô được thêm 5% sản lượng.' },
  flowerarch: { cozyPoints: 10, zone: ['rest'], allowedTerrain: ['grass', 'camp_zone'], name: 'Cổng Hoa', icon: '💐', size: 1, cost: { coins: 35, wood: 10 }, build: 5, decor: 6, desc: '+6 hạnh phúc.' },
  rockgarden: { cozyPoints: 15, zone: [], req: 2, allowedTerrain: ['grass', 'camp_zone'], name: 'Tiểu Cảnh Non Bộ', icon: '⛲', size: 2, cost: { coins: 80, stone: 30 }, build: 10, decor: 12, desc: '+12 hạnh phúc. Hồ nhỏ, hòn non bộ và đèn đá.' },
  starlamp: { cozyPoints: 15, zone: ['rest', 'farm'], allowedTerrain: ['grass', 'camp_zone'], name: 'Đèn Sao Băng', icon: '🌠', size: 1, cost: { shards: 3 }, build: 4, decor: 8, desc: '+8 hạnh phúc, +15 Ấm cúng. Tiểu cảnh hiếm chế từ 3 Mảnh Sao Băng, tinh thể sao toả sáng dịu.' },
};

export const JOBS = {
  idle: { name: 'Rảnh rỗi', icon: '💤' },
  wood: { name: 'Tiều phu', icon: '🪓' },
  stone: { name: 'Thợ đá', icon: '⛏️' },
  farm: { name: 'Nông dân', icon: '🌱' },
  build: { name: 'Thợ xây', icon: '🔨' },
  bake: { name: 'Thợ bánh', icon: '🥖' },
  fish: { name: 'Ngư dân', icon: '🎣' },
  child: { name: 'Trẻ em', icon: '🧒', kid: true },
  carry: { name: 'Người đưa cơm', icon: '🍱' },
  herd: { name: 'Người chăn cừu', icon: '🐑' },
  retired: { name: 'Hưu trí', icon: '🧓', kid: true },
};
// Trạng thái ngắn hiện trên đầu dân làng và trong bảng Dân làng
const WALK_TXT = { cook: 'Đang tới Xưởng đứng bếp', pond: 'Đang ra bờ hồ', bench: 'Đang tới ghế ngồi nghỉ', shelter: 'Đang chạy vào trú mưa', farm: 'Đang ra ruộng', wood: 'Đang vào rừng', stone: 'Đang tới bãi đá', build: 'Đang tới công trường', bake: 'Đang tới tiệm bánh', fish: 'Đang ra bờ nước', herd: 'Đang ra đồng cỏ', fire: 'Đang về bên lửa trại', party: 'Đang tới lễ hội', sleep: 'Đang về nhà ngủ', play: 'Đang chạy chơi', stroll: 'Đang đi dạo', carry: 'Đang đi lấy cơm', skate: 'Đang ra hồ băng' };
const WORK_TXT = { tend: 'Đang tưới ruộng', harvest: 'Đang thu hoạch', plant: 'Đang gieo hạt', chop: 'Đang đốn cây', mine: 'Đang đập đá', hammer: 'Đang xây dựng', bake: 'Đang nướng bánh', fish: 'Đang câu cá', herd: 'Đang chăn cừu', shear: 'Đang xén lông cừu', dance: 'Đang nhảy múa', chat: 'Đang trò chuyện', play: 'Đang chơi đùa' };

export const QUESTS = [
  { text: 'Xây Lán Tiều Phu', icon: '🪓', goal: 1, val: g => g.count('lumber'), reward: 50 },
  { text: 'Thu thập 150 gỗ', icon: '🪵', goal: 150, val: g => g.stats.wood, reward: 40 },
  { text: 'Thu hoạch 3 vụ', icon: '🧺', goal: 3, val: g => g.stats.harvests, reward: 40, bonus: { seeds: { khoaitay: 3 } } },
  { text: 'Có 3 Nhà Gỗ', icon: '🏠', goal: 3, val: g => g.count('house'), reward: 60 },
  { text: 'Xây Lán Thợ Đá', icon: '⛏️', goal: 1, val: g => g.count('quarry'), reward: 50 },
  { text: 'Đạt 8 dân làng', icon: '👥', goal: 8, val: g => g.villagers.length, reward: 80 },
  { text: 'Xây Cối Xay Gió', icon: '🌾', goal: 1, val: g => g.count('windmill'), reward: 100 },
  { text: 'Đặt 5 món trang trí', icon: '🌷', goal: 5, val: g => g.buildings.filter(b => b.done && b.def.decor).length, reward: 60 },
  { text: 'Xây Sạp Chợ', icon: '🧺', goal: 1, val: g => g.count('market'), reward: 120 },
  { text: 'Đạt 15 dân làng', icon: '🏡', goal: 15, val: g => g.villagers.length, reward: 200 },
  { text: 'Nâng Nhà Chung lên cấp 2', icon: '🏛️', goal: 2, val: g => g.thLevel(), reward: 80, ord: 5.5 },
  { text: 'Xây Chuồng Gà', icon: '🐔', goal: 1, val: g => g.count('coop'), reward: 40, ord: 2.5 },
  { text: 'Xây Tiệm Bánh', icon: '🥖', goal: 1, val: g => g.count('bakery'), reward: 80, ord: 7.5 },
  { text: 'Tổ chức một lễ hội', icon: '🎉', goal: 1, val: g => g.stats.festivals || 0, reward: 60, ord: 8.5, },
  // Chỉ thêm vào cuối (bản lưu nhớ theo vị trí); thứ tự hiển thị do `ord` quyết định
  { text: 'Gieo hạt 3 lần', icon: '🌱', goal: 3, val: g => g.stats.planted || 0, reward: 30, bonus: { seeds: { cai: 4 } }, ord: -2 },
  { text: 'Phân công 2 dân làng', icon: '👷', goal: 2, val: g => g.stats.assigned || 0, reward: 30, ord: 0.5 },
  { text: 'Bán nông sản ở Kho được 40 xu', icon: '💰', goal: 40, val: g => g.stats.soldCoins || 0, reward: 30, bonus: { seeds: { cai: 5 } }, ord: 2.2 },
  { text: 'Gieo Khoai tây 3 lần', icon: '🥔', goal: 3, val: g => g.stats.plant_khoaitay || 0, reward: 30, ord: 2.7 },
  { text: 'Giao việc cho 1 Người chăn cừu', icon: '🐑', goal: 1, val: g => g.jobCount('herd'), reward: 40, ord: 3.5 },
  { text: 'Thu 20 len cừu', icon: '🧶', goal: 20, val: g => g.stats.wool || 0, reward: 60, ord: 4.5 },
  { text: 'Thu hoạch 1 vụ Bí đỏ', icon: '🎃', goal: 1, val: g => g.stats.harv_bi || 0, reward: 80, bonus: { seeds: { bi: 2 } }, ord: 6.5 },
  { text: 'Tổ chức 3 lễ hội', icon: '🎆', goal: 3, val: g => g.stats.festivals || 0, reward: 150, ord: 12 },
  { text: 'Thu hoạch 10 vụ', icon: '🧺', goal: 10, val: g => g.stats.harvests, reward: 60, bonus: { seeds: { dautay: 2 } }, ord: 3.2, unlock: 'dautay' },
  { text: 'Xây Chuồng Cừu', icon: '🐑', goal: 1, val: g => g.count('sheepfold'), reward: 50, ord: 4.7 },
  { text: 'Thu hoạch 3 vụ Bí đỏ', icon: '🎃', goal: 3, val: g => g.stats.harv_bi || 0, reward: 120, bonus: { seeds: { thanhlong: 1 } }, ord: 7.2, unlock: 'thanhlong' },
  { text: 'Xây Xưởng Chế Biến', icon: '🧑‍🍳', goal: 1, val: g => g.count('juicer'), reward: 80, ord: 7.8 },
  { text: 'Chế biến 10 món ở Xưởng', icon: '🥣', goal: 10, val: g => (g.stats.juice || 0) + (g.stats.crafted || 0), reward: 100, ord: 8.2 },
  { text: 'Đặt 6 đoạn hàng rào', icon: '🪵', goal: 6, val: g => g.count('fence'), reward: 30, ord: 6.8 },
  { text: 'Giao 3 đơn hàng cho Thương nhân', icon: '📋', goal: 3, val: g => g.stats.orders || 0, reward: 80, ord: 8.4 },
  { text: 'Hoàn thành trọn 3/3 đơn của Thương nhân', icon: '🎁', goal: 1, val: g => g.stats.orderSets || 0, reward: 150, ord: 8.7 },
];

export const SEASONS = [
  { name: 'Xuân', icon: '🌸', leaf: '#ff8fc0', amt: 0.6, pine: 0, ground: '#a6d86c', gamt: 0.1, grow: 1.15 },
  { name: 'Hạ', icon: '🌻', leaf: '#77b850', amt: 0, pine: 0, ground: '#86b94f', gamt: 0, grow: 1 },
  { name: 'Thu', icon: '🍂', leaf: '#e0812f', amt: 0.8, pine: 0.15, ground: '#c2a656', gamt: 0.32, grow: 1 },
  { name: 'Đông', icon: '❄️', leaf: '#eef3f7', amt: 0.62, pine: 0.5, ground: '#f6f9fc', gamt: 0.85, grow: 0.5 },
];
export const WEATHER = { storm: { name: 'Giông bão', icon: '⛈️' }, clear: { name: 'Trời quang', icon: '' }, rain: { name: 'Mưa', icon: '🌧️' }, snow: { name: 'Tuyết rơi', icon: '🌨️' }, leaves: { name: 'Lá bay', icon: '🍃' } };
const OFFERS = [
  { give: { wood: 40 }, get: { coins: 35 } },
  { give: { stone: 30 }, get: { coins: 40 } },
  { give: { food: 40 }, get: { coins: 30 } },
  { give: { coins: 40 }, get: { stone: 50 } },
  { give: { coins: 30 }, get: { wood: 60 } },
  { give: { coins: 35 }, get: { food: 50 } },
  { give: { coins: 60 }, special: 'seeds', text: 'Hạt giống quý: mọi ruộng chín ngay' },
  { give: { coins: 90 }, special: 'settler', text: 'Một lữ khách xin ở lại làng (cần chỗ ở)' },
];
const MERCHANT_STAY = 180; // giây Thương nhân dừng ở làng (đếm ngược của Bảng Đơn Hàng)
export const ORDER_BONUS = 1.35; // đơn hàng trả cao hơn 35% so với bán lẻ
// Số lượng mỗi đơn theo loại hàng (thấp – cao)
const ORDER_QTY = { cai: [8, 14], khoaitay: [5, 9], dautay: [4, 7], bi: [3, 5], thanhlong: [2, 3], soup: [1, 3], bakedpotato: [1, 3], jam: [1, 2], pumpkinpie: [1, 1], dragonjuice: [1, 1] };
// Huy hiệu tròn "món đã xong" trên nóc Xưởng: khối low-poly dùng chung geometry/material
const BADGE_GEO = { rim: new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12), face: new THREE.CylinderGeometry(0.33, 0.33, 0.15, 12), dish: new THREE.IcosahedronGeometry(0.16, 0), stem: new THREE.ConeGeometry(0.06, 0.22, 5) };
const BADGE_MAT = {
  rim: new THREE.MeshStandardMaterial({ color: '#f2b632', emissive: '#c98a10', emissiveIntensity: 0.35, flatShading: true, roughness: 0.6 }),
  face: new THREE.MeshStandardMaterial({ color: '#fff6df', emissive: '#fff1c8', emissiveIntensity: 0.2, flatShading: true, roughness: 0.8 }),
  dish: new THREE.MeshStandardMaterial({ color: '#e2603c', flatShading: true, roughness: 0.7 }),
};
function makeBadge() {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(BADGE_GEO.rim, BADGE_MAT.rim), face = new THREE.Mesh(BADGE_GEO.face, BADGE_MAT.face);
  rim.rotation.x = face.rotation.x = Math.PI / 2;
  const dish = new THREE.Mesh(BADGE_GEO.dish, BADGE_MAT.dish); dish.scale.set(1.15, 0.8, 0.75); dish.position.y = -0.03;
  const stem = new THREE.Mesh(BADGE_GEO.stem, BADGE_MAT.rim); stem.position.y = -0.56; stem.rotation.x = Math.PI;
  rim.castShadow = true;
  g.add(rim, face, dish, stem);
  g.position.set(-0.4, 4.1, -0.2); g.visible = false;
  return g;
}
export const ACH = [
  { id: 'tree', icon: '🪓', name: 'Tiếng rìu đầu tiên', desc: 'Chặt cây đầu tiên', ok: g => g.stats.trees >= 1 },
  { id: 'wood', icon: '🪵', name: 'Thợ rừng', desc: 'Thu 500 gỗ', ok: g => g.stats.wood >= 500 },
  { id: 'stone', icon: '🪨', name: 'Thợ đá lành nghề', desc: 'Thu 300 đá', ok: g => g.stats.stone >= 300 },
  { id: 'harvest', icon: '🥕', name: 'Mùa bội thu', desc: 'Thu hoạch 25 vụ rau', ok: g => g.stats.harvests >= 25 },
  { id: 'v10', icon: '👥', name: 'Làng nhỏ', desc: 'Có 10 dân làng', ok: g => g.villagers.length >= 10 },
  { id: 'v20', icon: '🏘️', name: 'Thị trấn', desc: 'Có 20 dân làng', ok: g => g.villagers.length >= 20 },
  { id: 'built', icon: '🏗️', name: 'Kiến trúc sư', desc: 'Xây xong 15 công trình', ok: g => g.stats.built >= 15 },
  { id: 'up', icon: '⭐', name: 'Ngày càng khang trang', desc: 'Nâng cấp 5 lần', ok: g => g.stats.upgrades >= 5 },
  { id: 'trade', icon: '🧳', name: 'Thương lái', desc: 'Đổi hàng với thương nhân 5 lần', ok: g => g.stats.trades >= 5 },
  { id: 'fest', icon: '🎉', name: 'Linh hồn lễ hội', desc: 'Tổ chức 4 lễ hội', ok: g => g.stats.festivals >= 4 },
  { id: 'bake', icon: '🥖', name: 'Lò bánh thơm', desc: 'Nướng 50 mẻ bánh', ok: g => g.stats.baked >= 50 },
  { id: 'fish', icon: '🐟', name: 'Ngư ông', desc: 'Câu được 50 mẻ cá', ok: g => g.stats.fish >= 50 },
  { id: 'beauty', icon: '🏅', name: 'Làng đẹp nhất vùng', desc: 'Vượt mọi làng trong bảng xếp hạng', ok: g => g.beauty().total > Math.max(...g.rivals().map(r => r[1])) },
  { id: 'master', icon: '🎓', name: 'Thợ cả', desc: 'Một dân làng đạt tay nghề ★5', ok: g => g.villagers.some(v => g.skill(v) >= 5) },
  { id: 'wed', icon: '💍', name: 'Trăm năm hạnh phúc', desc: 'Có đám cưới đầu tiên', ok: g => (g.stats.weddings || 0) >= 1 },
  { id: 'baby', icon: '👶', name: 'Tiếng khóc chào đời', desc: 'Em bé đầu tiên ra đời', ok: g => (g.stats.babies || 0) >= 1 },
  { id: 'boat', icon: '⚓', name: 'Thương cảng', desc: 'Bán hàng cho thuyền 5 lần', ok: g => (g.stats.boats || 0) >= 5 },
  { id: 'tour', icon: '📸', name: 'Điểm đến 5 sao', desc: 'Được du khách chấm 5 sao', ok: g => (g.stats.fiveStar || 0) >= 1 },
  { id: 'zone', icon: '🏘️', name: 'Đất mới', desc: 'Mở vùng đất đầu tiên ngoài làng chính', ok: g => g.zones.size >= 1 },
  { id: 'zone4', icon: '🏞️', name: 'Bốn phương tám hướng', desc: 'Mở cả 4 vùng đất quanh làng', ok: g => g.zones.size >= 4 },
  { id: 'fox', icon: '🦊', name: 'Người canh gà', desc: 'Đuổi cáo 3 lần', ok: g => g.stats.foxes >= 3 },
  { id: 'path', icon: '🧱', name: 'Đường làng', desc: 'Lát 50 ô lối đá', ok: g => g.paths.size >= 50 },
  { id: 'year', icon: '📅', name: 'Một năm trôi qua', desc: 'Sống qua 12 ngày', ok: g => g.day() >= 13 },
  { id: 'happy', icon: '😊', name: 'Làng hạnh phúc', desc: 'Hạnh phúc đạt 100%', ok: g => g.happiness() >= 100 },
  { id: 'rich', icon: '💰', name: 'Phú hộ', desc: 'Có 2000 xu cùng lúc', ok: g => g.res.coins >= 2000 },
];
export const EXPAND = [
  { r: 44, req: 2, cost: { coins: 300, wood: 150 } },
  { r: 49, req: 3, cost: { coins: 600, wood: 300, stone: 150 } },
];
export const PETS = { dog: { name: 'Chó con', icon: '🐶', cost: { coins: 30 }, desc: 'Theo chân chủ đi khắp làng. +3 hạnh phúc.' }, cat: { name: 'Mèo con', icon: '🐱', cost: { coins: 30 }, desc: 'Lười biếng nhưng đáng yêu. +3 hạnh phúc.' } };
export const RIVALS = [['Làng Mây Trắng', 420], ['Xóm Cối Xay', 310], ['Bản Suối Mơ', 240], ['Làng Đồi Chè', 180], ['Thôn Lúa Vàng', 130], ['Xóm Bến Đò', 90], ['Làng Rừng Thông', 60]];
export const SKILL = [0, 25, 70, 150, 280]; // kinh nghiệm nghề để đạt 1★ … 5★
export const SKILL_OLD = [0, 10, 25, 50, 90]; // ngưỡng bản cũ (xpv < 2), chỉ dùng để chuyển đổi khi tải
export const XP_VER = 2;
const GIFT_RESET = (6 - 5) / 16 * 270; // 06:00 sáng tính theo đồng hồ game (ngày bắt đầu lúc 05:00)
export const STAR_SPEED = [0, 0.05, 0.15, 0.2, 0.3]; // tốc độ làm việc theo sao (3★ +15%, 5★ +30%)
export const EAGER_LEN = 360; // ⚡ Hăng hái kéo dài 1 ngày trong game
// Món ăn yêu thích cố định theo nghề (nghề khác: món nào cũng vui)
export const FAVORITES = { farm: ['soup', 'jam'], herd: ['soup', 'jam'], wood: ['pumpkinpie'], stone: ['dragonjuice'], build: ['bakedpotato'], bake: ['bakedpotato'] };
export const GIFT = { normal: { energy: 25, glad: 8, xp: 15 }, fav: { energy: 45, glad: 15, xp: 35 } };
const WORK_ANIMS = { chop: 1, mine: 1, farm: 1, hammer: 1, bake: 1, fish: 1, herd: 1, shear: 1 };
const ROUTE = [[-1.5, 64], [-0.5, 40], [1.5, 20], [3, 13]];
const NAMES = ['An', 'Bình', 'Chi', 'Dũng', 'Hà', 'Khang', 'Lan', 'Minh', 'Nga', 'Phúc', 'Quân', 'Sơn', 'Thảo', 'Tú', 'Uyên', 'Vy', 'Yến', 'Hòa', 'Linh', 'Tâm', 'Bảo', 'Mai', 'Nam', 'Hạnh'];
const WALK = 2.4;
// ---- Hành vi trực quan của dân làng (chỉ hình ảnh, trừ nghỉ ghế băng có hồi năng lượng) ----
const VB = { benchBelow: 35, benchRegen: 1.2, benchCd: 90, greetR: 2, greetCd: 30, greetShow: 1.5, foxR: 16, hitLen: 0.12, run: 1.6, benchY: 0.04,
  // Cửa ra vào: mở 0,25 giây, khép 0,3 giây, góc mở vào trong 78°, người cùng nhà ra lệch nhau tối đa 1 giây
  doorOpen: 0.25, doorClose: 0.3, doorAng: 78 * Math.PI / 180, doorStagger: 1.0, doorWait: 0.6, doorWalk: 0.6 };
const SLEEP_REGEN = 2; // năng lượng hồi mỗi giây khi ngủ (0 → 100 trong ~50 giây của đêm ~85 giây)
let nextId = 1;
const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

export class Game {
  constructor(scene, world, save, opts = {}) {
    this.creative = !!opts.creative;
    this.scene = scene; this.world = world;
    this.res = { coins: 120, wood: 80, stone: 20, food: 60, shards: 0 }; // shards: Mảnh Sao Băng (bản lưu cũ: 0)
    this.stats = { wood: 0, stone: 0, harvests: 0, festivals: 0, trees: 0, built: 0, upgrades: 0, trades: 0, baked: 0, foxes: 0, animal: 0, fish: 0, fruit: 0, weddings: 0, babies: 0, boats: 0, planted: 0, assigned: 0, soldCoins: 0, wool: 0 };
    this.seeds = cropMap(k => ({ cai: 8, khoaitay: 3 })[k] || 0);
    this.goods = Object.fromEntries(Object.keys(GOODS).map(k => [k, 0]));
    this.assets = opts.assets || null; // AssetManager (trình duyệt); không có thì dùng mô hình dựng sẵn
    this.buffUntil = 0; this.pantryT = 0; this.cookWarn = -99; this.seedWarn = -99; this.ripeT = 0;
    this.fireworks = []; this.fwT = 0;
    this.fly = () => {};
    this.fading = [];
    this.prices = { ...PRICES }; this.prevPrices = { ...PRICES }; this.lastDay = 1; this.fairG = null;
    this.snowmen = []; this.boat = null; this.boatT = 60; this.friendT = 0; this.wedUntil = 0;
    this.log = []; this.villageName = 'Làng Rêu Xanh'; this.yearSnap = null; this.summary = null; this.showSummary = false;
    this.zones = new Set();
    this.flowerTiles = new Map(); this.tourist = null; this.rainbowT = 0;
    this.ach = {}; this.paths = new Set(); this.eventT = 240; this.fox = null; this.flash = 0; this.expandLvl = 0; this.homeT = 0; this.zzzT = 0;
    this.sfx = () => {};
    this.buildings = []; this.villagers = []; this.occupied = new Set();
    this.speed = 1; this.time = 0; this.foodDebt = 0; this.popTimer = 0; this.marketTimer = 0;
    this.rockTimer = 0; this.pendingRocks = 0; this.questTimer = 0; this.fullWarn = 0;
    this.hungry = false; this.nameIdx = 0; this.clock = 51; this.skipping = false; // đang tua qua đêm (main.js bật)
    this.nav = new Nav(world);
    this.occupied.add('0,4'); this.nav.rect(0.2, 8.7, 1.8, 10.3, 1); // đống lửa trại giữa sân
    this.landLog = []; // thứ tự mở rộng / mở vùng đất ('e' = mở rộng làng chính, còn lại là id vùng) để tải lại đúng thứ tự cây
    this.terrain = new Terrain(world, this);
    for (const c of world.camps.slice(1)) this.nav.rect(c.x - 1.3, c.z - 1.3, c.x + 1.3, c.z + 1.3, 1);
    // Đồ trang trí ven đường không đặt lên nhà, cửa nhà, lối đá, vườn hoa
    world.propBlocked = (x, z) => {
      if (this.occupied.has(`${Math.floor(x / 2)},${Math.floor(z / 2)}`)) return true;
      for (const b of this.buildings) if (Math.abs(x - b.x) < b.def.size + 0.9 && Math.abs(z - b.z) < b.def.size + 1.4) return true;
      const k = `${Math.floor(x)},${Math.floor(z)}`;
      return this.paths.has(k) || this.flowerTiles.has(k);
    };
    this.weather = 'clear'; this.weatherT = 120; this.lastSeason = 0;
    this.caravan = null; this.caravanDay = 4; this.caravanG = null; // Đoàn lữ hành: lần ghé tới
    this.meteorDay = -1; this.meteorRollDay = -1; this.shards = []; this.shardPool = []; // Mưa sao băng: đêm đang có mưa, đêm đã xét; tinh thể trên đất
    this.festYears = 0; this.festYearLast = 0; // số năm đã nhận thưởng chỗ ở từ Lễ hội; năm gần nhất đã nhận
    this.campLevel = 1; this.codex = {}; this.codexN = 0; // cấp Lửa trại; Sổ tay: khoá → ngày ghi nhận
    this.campRef = { x: CAMP.x, z: CAMP.z, def: { size: 1.5, name: 'Lửa trại' } }; // để chọn / vòng sáng khi bấm vào lửa trại
    this.survival = !this.creative; this.fireLit = true; this.raidT = 40; this.auraVer = 0; // làng mới: Sinh tồn (Sáng tạo: Thư giãn)
    this.merchant = null; this.merchantTimer = 150;
    this.cozyDirty = true; this._cozy = null; // chỉ tính lại khi đặt / xây xong / dỡ công trình
    this.cheerUntil = 0; this.cheerAmt = 0; // niềm vui sau khi giao đơn cho Thương nhân (+hạnh phúc có thời hạn)
    this.fest = null; this.festHeld = -1; this.celebUntil = 0; this.offlineGift = null; this.festUntil = 0; this.tut = 0; this.bakeWarn = -99;
    this.fx = () => {};
    this.questDone = QUESTS.map(() => false);
    this.toast = () => {}; // thông báo thường: chỉ ghi Nhật ký (ui.js nối vào game.note)
    this.shadowDirty = () => {}; this.shadowBusy = false; // main.js: vẽ lại bản đồ bóng khi cảnh đổi (headless: không làm gì)
    this.alert = () => {}; // banner khẩn cấp: alert(loại, nội dung) với loại trong BANNER_KINDS (notify.js)
    this.particles = null; this.logN = 0; this.regrowN = 0; // bể hạt hiệu ứng (main.js gắn vào); đếm mục Nhật ký; cây mọc lại trong ngày
    this.pets = [];
    if (save) { this.restore(save); return; }
    if (this.creative) { Object.assign(this.res, { coins: 9999, wood: 9999, stone: 9999, food: 9999 }); this.seeds = cropMap(() => SEED_CAP); this.tut = -1; }
    this.place('townhall', 1, 1, true);
    this.place('house', -6, 2, true);
    this.place('farm', 9, 7, true);
    ['wood', 'wood', 'farm', 'build'].forEach((j, i) => this.spawnVillager(-1 + i * 1.2, 6, j));
  }

  // ---------- Lưu / tải ----------
  serialize() {
    return JSON.stringify({
      v: 1, xpv: XP_VER, savedAt: Date.now(), offlineGift: this.offlineGift || undefined, celebUntil: this.celebUntil > this.time ? this.celebUntil : undefined, res: this.res, stats: this.stats, questDone: this.questDone, time: this.time, clock: this.clock,
      nameIdx: this.nameIdx, pendingRocks: this.pendingRocks, weather: this.weather, weatherT: this.weatherT, merchantTimer: this.merchantTimer, festHeld: this.festHeld, festUntil: this.festUntil, buffUntil: this.buffUntil, seeds: this.seeds, goods: this.goods, tut: this.tut, ach: this.ach, zones: [...this.zones], land: this.landLog, paths: [...this.paths], flowerTiles: [...this.flowerTiles.keys()], eventT: this.eventT, expandLvl: this.expandLvl, prices: this.prices, prevPrices: this.prevPrices, lastDay: this.lastDay, log: this.log.slice(-200), villageName: this.villageName, yearSnap: this.yearSnap, summary: this.summary,
      fy: this.festYears, fyl: this.festYearLast,
      cvd: this.caravanDay, cv: this.caravan ? { x: this.caravan.x, z: this.caravan.z, d: this.caravan.day, o: this.caravan.offers, h: this.caravan.hired ? 1 : 0 } : undefined,
      mtd: this.meteorDay, mrd: this.meteorRollDay, sp: this.shards.length ? this.shards.map(o => [o.x, o.z, o.blue ? 1 : 0, o.day]) : undefined,
      mode: this.survival ? 'survival' : 'relax', fireLit: this.fireLit, cl: this.campLevel, cx: this.codex,
      cheerUntil: this.cheerUntil, cheerAmt: this.cheerAmt, merchant: this.saveMerchant(),
      buildings: this.buildings.map(b => ({ t: b.type, x: b.x, z: b.z, d: b.done, p: b.progress, l: b.level, u: !!b.upgrading, r: !!b.repairing, g: b.farm ? b.farm.growth : 0, cr: b.farm ? b.farm.crop : undefined, cu: b.farm ? b.farm.cur || 0 : undefined, cs: b.farm ? b.farm.cells.map(c => [c.k ? CROP_IDS.indexOf(c.k) : -1, Math.round(c.g * 100), c.sp ? 2 : c.gold ? 1 : 0]) : undefined, rc: b.roofColor, pc: b.porch, st: b.stock || 0, q: b.queue && b.queue.length ? b.queue.map(e => [e.r, Math.round(e.t * 10) / 10]) : undefined })),
      villagers: (() => {
        const ix = new Map(this.villagers.map((v, i) => [v.id, i]));
        return this.villagers.map(v => ({
          n: v.name, j: v.job, x: v.door ? v.door.ox : v.x, z: v.door ? v.door.oz : v.z, xp: v.xp, ch: v.child, en: Math.round(v.energy), age: v.age, of: v.outfit,
          gd: v.giftDay > -99 ? v.giftDay : undefined, el: v.elite ? 1 : undefined, wu: v.warmUntil > this.time ? Math.round(v.warmUntil) : undefined,
          eu: v.eagerUntil > this.time ? Math.round(v.eagerUntil) : undefined, gu: v.gladUntil > this.time ? Math.round(v.gladUntil) : undefined, ga: v.gladUntil > this.time ? v.gladAmt : undefined,
          sp: v.spouse ? ix.get(v.spouse) : undefined,
          f: Object.fromEntries(Object.entries(v.friends || {}).filter(([id]) => ix.has(+id)).map(([id, pt]) => [ix.get(+id), pt])),
        }));
      })(),
      pets: this.pets.map(p => ({ t: p.type, o: this.villagers.indexOf(p.owner) })),
      trees: this.world.cuttables.map(t => [t.state === 'falling' ? 'stump' : t.state === 'clearing' ? 'removed' : t.state, Math.round(t.t)]),
      rocks: this.world.rocks.map(r => [r.x, r.z, r.stone]),
    });
  }
  restore(s) {
    // Đất: phát lại đúng thứ tự mở rộng làng / mở vùng (cây chặt được lưu theo thứ tự sinh ra)
    const land = Array.isArray(s.land) ? s.land.filter(k => k === 'e' || ZONES.some(z => z.id === k)) : null;
    if (land) for (const k of land) { if (k === 'e') this.expand(true); else this.unlockZone(k, true); }
    else for (let i = 0; i < (s.expandLvl || 0); i++) this.expand(true);
    // Bản lưu cũ còn dữ liệu làng NPC (đã gỡ): bỏ qua. Cây của xóm NPC từng chen vào danh sách → chỉ giữ trạng thái 64 cây gốc
    this.legacyNpc = !land && !!(s.npc && typeof s.npc === 'object' && Object.keys(s.npc).length);
    // Giống đã bỏ (cà rốt, đậu que, nho...) → giống gần nhất còn lại: hạt, nông sản, bộ đếm, ô ruộng
    for (const [o, n] of Object.entries(CROP_MIGRATE)) for (const pre of ['plant_', 'harv_']) if (s.stats && s.stats[pre + o]) { s.stats[pre + n] = (s.stats[pre + n] || 0) + s.stats[pre + o]; delete s.stats[pre + o]; }
    Object.assign(this.res, s.res); Object.assign(this.stats, s.stats);
    s.questDone.forEach((d, i) => { if (i < this.questDone.length) this.questDone[i] = d; });
    this.time = s.time; this.clock = s.clock; this.pendingRocks = s.pendingRocks;
    this.weather = s.weather || 'clear'; this.weatherT = s.weatherT || 120; this.merchantTimer = s.merchantTimer || 150; this.lastSeason = this.season();
    // Thưởng chỗ ở theo năm. Bản lưu cũ: mỗi năm đã qua có lễ hội tính là đã nhận; năm hiện tại vẫn còn thưởng
    if (s.fy === undefined) { const past = this.year() - 1; this.festYears = Math.max(0, Math.min(+(s.stats && s.stats.festivals) || 0, past)); this.festYearLast = past; }
    else { this.festYears = Math.max(0, Math.floor(+s.fy) || 0); this.festYearLast = Math.max(0, Math.floor(+s.fyl) || 0); }
    this.festHeld = s.festHeld ?? -1; this.festUntil = s.festUntil || 0; this.tut = s.tut ?? -1;
    this.buffUntil = s.buffUntil || 0;
    this.survival = s.mode === 'survival'; this.fireLit = s.fireLit !== false; // bản lưu cũ: Thư giãn, lửa trại đang cháy
    // Cà rốt (bản cũ) đổi thành Khoai tây: hạt, nông sản, ô ruộng đang trồng
    const mig = o => { if (o) for (const [a, b] of Object.entries(CROP_MIGRATE)) if (o[a]) { o[b] = (+o[b] || 0) + (+o[a] || 0); delete o[a]; } return o; };
    mig(s.seeds); mig(s.goods);
    if (s.seeds) for (const k of Object.keys(this.seeds)) this.seeds[k] = Math.max(0, Math.min(SEED_CAP, +s.seeds[k] || 0));
    if (s.goods) for (const k of Object.keys(this.goods)) this.goods[k] = Math.max(0, +s.goods[k] || 0);
    this.ach = s.ach || {}; this.eventT = s.eventT || 240;
    for (const k of s.paths || []) { const [x, z] = k.split(',').map(Number); this.paintPath(x, z, true); }
    for (const k of s.flowerTiles || []) { const [x, z] = k.split(',').map(Number); this.plantFlower(x, z, true); }
    for (const o of s.buildings) {
      if ((o.t === 'streetlamp' || o.t === 'lantern') && Math.hypot(o.x - 1, o.z - 9.5) < 4) continue; // cột đèn xuyên lửa trại
      const b = this.place(o.t, o.x, o.z, o.d);
      b.progress = o.p; b.level = o.l || 1;
      if (o.st) { b.stock = o.st; this.updateStock(b); }
      if (b.def.workshop) b.queue = this.cleanQueue(o.q, this.queueMax(b));
      if (b.farm) {
        const cv = c => CROP_MIGRATE[c] || c;
        b.farm.crop = CROPS[cv(o.cr)] ? cv(o.cr) : 'cai';
        if (Array.isArray(o.cs) && o.cs.length === CELLS) b.farm.cells = o.cs.map(([ki, g, gold]) => ({ k: CROP_IDS[ki] || null, g: CROP_IDS[ki] ? Math.min(1, (g || 0) / 100) : 0, gold: (gold === 1 || gold === true) && !!CROP_IDS[ki], sp: gold === 2 && !!CROP_IDS[ki] }));
        else { const cur = o.cu === undefined ? 'cai' : CROPS[cv(o.cu)] ? cv(o.cu) : null; b.farm.cells = this.newCells(cur, cur ? Math.min(1, o.g || 0) : 0); } // bản cũ: cả ruộng một giống
        this.syncField(b.farm);
      }
      this.levelDeco(b);
      if (o.u) { b.upgrading = true; b.repairing = !!o.r; b.scaffold = makeScaffold(b.def.size); b.root.add(b.scaffold); }
      if (o.rc) this.setRoof(b, o.rc);
      if (o.pc) this.setPorch(b, o.pc);
    }
    for (const o of s.villagers) { const v = this.spawnVillager(o.x, o.z, o.j); v.name = o.n; v.xp = o.xp && typeof o.xp === 'object' ? o.xp : {}; v.energy = o.en ?? 100;
      if ((s.xpv || 1) < XP_VER) this.migrateXp(v.xp);
      v.giftDay = o.gd !== undefined && o.gd !== null && Number.isFinite(+o.gd) ? +o.gd : -99; // -99: chưa tặng (giftDayKey không bao giờ nhỏ vậy)
      v.elite = !!o.el; if (v.elite) this.dress(v); // dân Tinh anh (bản lưu cũ: không có)
      v.eagerUntil = +o.eu || 0; v.warmUntil = +o.wu || 0; v.gladUntil = +o.gu || 0; v.gladAmt = Math.max(0, Math.min(25, +o.ga || 0)); /* bản lưu cũ: chưa có buff */ if (o.age !== undefined) v.age = o.age; v.outfit = o.of || null; this.dress(v); if (o.ch) { v.child = o.ch; v.g.scale.setScalar(0.65); } }
    s.villagers.forEach((o, i) => {
      const v = this.villagers[i];
      for (const [j, pt] of Object.entries(o.f || {})) if (this.villagers[j]) v.friends[this.villagers[j].id] = pt;
      if (o.sp !== undefined && this.villagers[o.sp]) v.spouse = this.villagers[o.sp].id;
    });
    if (s.prices) { this.prices = { ...PRICES, ...s.prices }; this.prevPrices = { ...this.prices, ...(s.prevPrices || {}) }; }
    // Bản lưu cũ: nhiệm vụ đã xong (true) coi như đã nhận thưởng; nhiệm vụ đạt mục tiêu sẵn thì chờ bấm nhận
    this.questDone = this.questDone.map(d => d === true || d === 'ready' ? d : false);
    this.lastDay = s.lastDay || this.day();
    this.log = s.log || []; this.villageName = s.villageName || 'Làng Rêu Xanh';
    this.yearSnap = s.yearSnap || null; this.summary = s.summary || null;
    if (this.isFair()) this.setFair(true);
    for (const o of s.pets || []) this.spawnPet(o.t, this.villagers[o.o]);
    this.nameIdx = s.nameIdx;
    (Array.isArray(s.trees) ? s.trees : []).forEach(([st, t], i) => {
      const tr = this.world.cuttables[i];
      if (!tr || (this.legacyNpc && i >= 64)) return;
      tr.state = st === 'clearing' ? 'removed' : st; tr.t = t; tr.mesh.rotation.z = 0; // gốc đang tan coi như đã dọn
      tr.mesh.visible = st === 'standing' || st === 'growing';
      tr.stump.visible = st === 'stump';
      if (tr.river || tr.road) { tr.state = 'removed'; tr.mesh.visible = tr.stump.visible = false; }
    });
    for (const b of this.buildings) this.clearTreesUnder(b);
    for (const t of this.world.cuttables) if ((t.state === 'stump' || t.state === 'growing') && this.treeNearBuilding(t)) this.dropTree(t);
    for (const r of this.world.rocks) { this.scene.remove(r.group); this.nav.rock(r, -1); }
    this.world.rocks.length = 0;
    for (const [x, z, st] of s.rocks) {
      const zn = inZone(x, z, 1);
      if (this.legacyNpc && zn && !this.zones.has(zn.id)) continue; // đá của xóm NPC cũ trong vùng còn khoá: bỏ
      const r = this.world.spawnRock(x, z); r.stone = st; this.nav.rock(r, 1);
    }
    this.celebUntil = +s.celebUntil || 0;
    // Quà quay lại: gộp quà chưa nhận (nếu có) với thời gian vắng mặt lần này
    this.offlineGift = this.cleanGift(s.offlineGift);
    const away = this.creative ? 0 : this.offlineCalc(Date.now() - (+s.savedAt || Date.now()));
    if (away) this.offlineGift = this.offlineGift ? { mins: Math.min(OFFLINE.maxMin, this.offlineGift.mins + away.mins), wood: this.offlineGift.wood + away.wood, stone: this.offlineGift.stone + away.stone, coins: this.offlineGift.coins + away.coins } : away;
    this.cheerUntil = +s.cheerUntil || 0; this.cheerAmt = Math.max(0, Math.min(9, +s.cheerAmt || 0));
    this.loadMerchant(s.merchant);
    this.campLevel = Math.max(1, Math.min(MAX_LV_MAIN, Math.floor(+s.cl) || 1));
    // Sự kiện (bản lưu cũ: chưa có → đoàn lữ hành ghé sau 2 ngày, chưa có mưa sao băng)
    this.res.shards = Math.max(0, Math.floor(+this.res.shards) || 0);
    this.caravanDay = Number.isFinite(+s.cvd) && s.cvd !== null && s.cvd !== undefined ? +s.cvd : this.day() + 2;
    this.meteorDay = Number.isFinite(+s.mtd) ? +s.mtd : -1; this.meteorRollDay = Number.isFinite(+s.mrd) ? +s.mrd : -1;
    if (s.cv && typeof s.cv === 'object' && Array.isArray(s.cv.o)) this.spawnCaravan({ x: +s.cv.x, z: +s.cv.z, day: +s.cv.d, offers: s.cv.o.filter(o => o && JOBS[o.job]), hired: !!s.cv.h });
    if (Array.isArray(s.sp)) for (const a of s.sp.slice(0, MAX_SHARDS)) if (Array.isArray(a) && Number.isFinite(+a[0]) && Number.isFinite(+a[1])) this.dropShard(+a[0], +a[1], !!a[2], +a[3] || this.day(), true); // bản lưu cũ: Lửa trại cấp 1
    this.codex = {};
    if (s.cx && typeof s.cx === 'object') for (const [k, d] of Object.entries(s.cx)) if (this.codexLabel(k)) this.codex[k] = +d || 1;
    this.codexBackfill(); this.codexRefresh();
    this.syncFire();
    // Không có thương nhân sau khi tải (đang rời đi / bản lưu cũ) mà bộ đếm đã hết → chờ lượt ghé bình thường, không hiện lại ngay
    if (!this.merchant && !(this.merchantTimer > 0)) this.merchantTimer = 200 + Math.random() * 160;
  }

  // ---------- Ngày / đêm ----------
  hours() { const c = this.clock % 360; return c < 270 ? 5 + c / 270 * 16 : (21 + (c - 270) / 90 * 8) % 24; }
  day() { return Math.floor(this.clock / 360) + 1; }
  // Chỉnh thời gian cho tester: giờ trong ngày, ngày, mùa
  setHour(h) {
    h = ((h % 24) + 24) % 24;
    const c = h >= 5 && h < 21 ? (h - 5) / 16 * 270 : 270 + ((h - 21 + 24) % 24) / 8 * 90;
    this.clock = Math.floor(this.clock / 360) * 360 + Math.min(359.9, c);
    this.settleDoors();
    for (const v of this.villagers) if (v.state === 'sleep' && !this.sleepTime()) { v.state = 'think'; v.g.visible = true; }
  }
  setDay(d) {
    d = Math.max(1, Math.round(d));
    this.clock = (d - 1) * 360 + (this.clock % 360);
  }
  setSeason(se) {
    const year = Math.floor((this.day() - 1) / 12);
    this.setDay(year * 12 + se * 3 + 1);
    if (this.weather === 'snow' && se !== 3) this.weather = 'clear';
  }
  setWeather(w) {
    const prev = this.weather;
    this.weather = w; this.weatherT = w === 'clear' ? 200 : w === 'storm' ? 38 : w === 'rain' ? 25 : 90;
    if (w === 'clear' && (prev === 'rain' || prev === 'storm') && this.hours() > 7 && this.hours() < 18) this.rainbowT = 50;
  }
  season() { return Math.floor((this.day() - 1) / 3) % 4; }
  growMul() { return SEASONS[this.season()].grow * (this.weather === 'rain' || this.weather === 'storm' ? 1.5 : 1) * (this.buffOn() ? 2 : 1); }
  updateSeason(dt) {
    const se = this.season();
    if (se !== this.lastSeason) {
      this.lastSeason = se;
      const S = SEASONS[se];
      this.toast(`${S.icon} Mùa ${S.name} đã đến!${se === 3 ? ' Rau lớn chậm hơn.' : se === 2 ? ' Mỗi vụ thu thêm 25%.' : ''}`);
      if (this.weather !== 'clear') { this.weather = 'clear'; this.weatherT = 20; }
    }
    this.weatherT -= dt;
    if (this.weatherT > 0) return;
    if (this.weather === 'clear' && Math.random() < 0.35) {
      if (this.survival && Math.random() < SURV.stormChance[se]) {
        this.weather = 'storm'; this.weatherT = SURV.stormLen[0] + Math.random() * (SURV.stormLen[1] - SURV.stormLen[0]);
        this.alert('storm', '⛈️ Mưa bão kéo đến! Mưa nặng hạt, gió quật nghiêng cây.');
        return;
      }
      this.weather = se === 3 ? 'snow' : se === 2 ? (Math.random() < 0.5 ? 'leaves' : 'rain') : 'rain';
      this.weatherT = this.weather === 'rain' ? 20 + Math.random() * 10 : 50 + Math.random() * 50; // mưa rào ngắn rồi tạnh nắng
      this.toast(`${WEATHER[this.weather].icon} ${WEATHER[this.weather].name}${this.weather === 'rain' ? ': ruộng lớn nhanh hơn' : ''}`);
    } else {
      const h = this.hours();
      if ((this.weather === 'rain' || this.weather === 'storm') && h > 7 && h < 18) { this.rainbowT = 50; this.toast('🌈 Mưa tạnh, cầu vồng hiện lên! (+5 hạnh phúc)'); }
      this.weather = 'clear';
      this.weatherT = 150 + Math.random() * 180; // trời nắng là mặc định, kéo dài
    }
  }

  // ---------- Thương nhân: đổi hàng + Bảng Đơn Hàng ----------
  spawnMerchant(opt) {
    const pool = opt ? opt.offers : OFFERS.map((o, i) => ({ ...o, i })).sort(() => Math.random() - 0.5).slice(0, 3).map(o => ({ ...o, sold: false }));
    const group = makeMerchant();
    const end = ROUTE[ROUTE.length - 1], prev = ROUTE[ROUTE.length - 2], st = opt ? end : ROUTE[0];
    group.position.set(st[0], 0, st[1]);
    if (opt) group.rotation.y = Math.atan2(end[0] - prev[0], end[1] - prev[1]);
    this.scene.add(group);
    const m = { group, offers: pool, orders: opt ? opt.orders : this.makeOrders(), bonusGot: !!(opt && opt.bonusGot), phase: opt ? 'stay' : 'arrive', route: ROUTE, ri: opt ? ROUTE.length : 1, left: opt ? opt.left : MERCHANT_STAY, t: 0 };
    group.userData.pick = { kind: 'merchant', ref: m };
    this.merchant = m;
    if (!opt) this.toast('🧳 Có thương nhân đang đến làng, mang theo 3 đơn hàng thưởng lớn!');
  }
  // 3 đơn ngẫu nhiên: ưu tiên giống đã mở khoá và hàng đang có trong kho
  makeOrders() {
    const crops = CROP_IDS.filter(k => this.cropUnlocked(k));
    const dishes = this.count('juicer') ? DISHES.filter(r => this.recipeOpen(r)) : [];
    const used = new Set();
    const pick = list => {
      const L = list.some(k => !used.has(k)) ? list.filter(k => !used.has(k)) : list;
      const w = L.map(k => 1 + (this.goods[k] > 0 ? 2 : 0));
      let r = Math.random() * w.reduce((a, c) => a + c, 0), k = L[L.length - 1];
      for (let i = 0; i < L.length; i++) if ((r -= w[i]) <= 0) { k = L[i]; break; }
      used.add(k); return k;
    };
    const qty = k => {
      const [lo, hi] = ORDER_QTY[k] || [1, 2];
      let n = lo + Math.floor(Math.random() * (hi - lo + 1));
      if (this.goods[k] >= lo) n = Math.min(n, this.goods[k]); // đã có sẵn trong kho thì đơn vừa sức
      return n;
    };
    // Đơn 1: món chế biến (khi đã có Xưởng) · đơn 2: kết hợp · đơn 3: nông sản tươi
    const plans = dishes.length ? [['d'], ['c', 'd'], ['c']] : [['c'], ['c', 'c'], ['c']];
    return plans.map(pl => {
      const it = {};
      for (const t of pl) { const k = pick(t === 'd' ? dishes : crops); it[k] = (it[k] || 0) + qty(k); }
      return { items: Object.entries(it), done: false, paid: 0 };
    });
  }
  // Thưởng mỗi đơn: cao hơn 35% so với bán lẻ ở Kho hàng
  orderReward(o) { return Math.round(ORDER_BONUS * o.items.reduce((s, [k, n]) => s + n * this.goodsPrice(k), 0)); }
  canDeliver(o) { return !o.done && o.items.every(([k, n]) => (this.goods[k] || 0) >= n); }
  deliverOrder(i) {
    const m = this.merchant, o = m && m.orders[i];
    if (!o || m.phase === 'leave') return { err: 'Thương nhân không còn ở đây.' };
    if (o.done) return { err: 'Đơn này đã giao rồi.' };
    if (!this.canDeliver(o)) return { err: 'Kho chưa đủ hàng cho đơn này.' };
    const coins = this.orderReward(o);
    for (const [k, n] of o.items) this.goods[k] -= n;
    this.res.coins += coins; o.done = true; o.paid = coins;
    this.stats.orders = (this.stats.orders || 0) + 1;
    // Niềm vui cả làng: +3 hạnh phúc mỗi đơn (tối đa +9) trong 4 phút
    this.cheerAmt = this.time < this.cheerUntil ? Math.min(9, this.cheerAmt + 3) : 3;
    this.cheerUntil = this.time + 240;
    this.sfx('coin');
    let bonus = null;
    if (!m.bonusGot && m.orders.every(x => x.done)) {
      m.bonusGot = true;
      const total = m.orders.reduce((s, x) => s + (x.paid || 0), 0);
      bonus = { coins: 50 + Math.round(total * 0.4), seeds: {} };
      const paid = CROP_IDS.filter(k => this.cropUnlocked(k) && CROPS[k].seed > 0).sort((a, c) => CROPS[c].price - CROPS[a].price).slice(0, 2);
      paid.forEach((k, j) => { const add = Math.min(SEED_CAP - this.seeds[k], j ? 3 : 4); if (add > 0) { this.seeds[k] += add; bonus.seeds[k] = add; } });
      this.res.coins += bonus.coins;
      this.stats.orderSets = (this.stats.orderSets || 0) + 1;
      const sd = Object.entries(bonus.seeds).map(([k, n]) => `${n} hạt ${CROPS[k].name.toLowerCase()}`).join(', ');
      this.toast(`🎁 Hoàn thành 3/3 đơn! Thương nhân tặng gói quà: +${bonus.coins} xu${sd ? ` và ${sd}` : ''}.`);
      this.sfx('chime');
    }
    return { coins, bonus };
  }
  // Lưu Thương nhân khi đang tới hoặc đang dừng ở làng (tải lại thì đứng sẵn ở sạp); đang rời đi thì không lưu
  // Bản lưu cũ không có trường này = chưa có thương nhân
  saveMerchant() {
    const m = this.merchant;
    if (!m || m.phase === 'leave') return undefined;
    return { left: Math.max(1, Math.round(m.left)), of: m.offers.map(o => [o.i, o.sold ? 1 : 0]), od: m.orders.map(o => ({ it: o.items, d: o.done ? 1 : 0, rw: o.paid || 0 })), bg: m.bonusGot ? 1 : 0 };
  }
  loadMerchant(sm) {
    try {
      if (!sm || typeof sm !== 'object' || !(+sm.left > 0)) return;
      const offers = (Array.isArray(sm.of) ? sm.of : []).filter(a => Array.isArray(a) && OFFERS[a[0]]).slice(0, 3).map(([i, sd]) => ({ ...OFFERS[i], i, sold: !!sd }));
      let orders = (Array.isArray(sm.od) ? sm.od : []).slice(0, 3).map(o => ({
        items: (o && Array.isArray(o.it) ? o.it : []).filter(x => Array.isArray(x) && GOODS[x[0]] && +x[1] > 0).map(([k, n]) => [k, Math.min(99, Math.floor(+n))]),
        done: !!(o && o.d), paid: Math.max(0, +(o && o.rw) || 0),
      })).filter(o => o.items.length);
      if (!orders.length) orders = this.makeOrders();
      this.spawnMerchant({ left: Math.min(MERCHANT_STAY, +sm.left), offers, orders, bonusGot: !!sm.bg });
    } catch (e) {
      if (this.merchant) this.scene.remove(this.merchant.group);
      this.merchant = null;
    }
  }
  updateMerchant(dt) {
    const m = this.merchant;
    if (!m) { this.merchantTimer -= dt; if (this.merchantTimer <= 0) this.spawnMerchant(); return; }
    m.t += dt;
    const p = m.group.userData.parts;
    let moving = false;
    if (m.phase === 'stay') {
      m.left -= dt;
      if (m.left <= 0) { m.phase = 'leave'; m.route = [...ROUTE].reverse(); m.ri = 1; this.toast(m.orders.every(o => o.done) ? '🧳 Thương nhân đã lên đường, hẹn gặp lại!' : '🧳 Thương nhân đã lên đường. Các đơn chưa giao đã hết hạn.'); }
    } else {
      const [tx, tz] = m.route[m.ri], g = m.group;
      const dx = tx - g.position.x, dz = tz - g.position.z, d = Math.hypot(dx, dz);
      if (d < 0.1) {
        if (++m.ri >= m.route.length) {
          if (m.phase === 'arrive') { m.phase = 'stay'; this.alert('merchant', '🧳 Thương nhân đã đến! Bấm vào xe hàng để xem Bảng Đơn Hàng.'); }
          else { this.scene.remove(g); this.merchant = null; this.merchantTimer = 200 + Math.random() * 160; return; }
        }
      } else {
        const st = Math.min(d, 2.2 * dt);
        g.position.x += dx / d * st; g.position.z += dz / d * st;
        g.rotation.y = Math.atan2(dx, dz);
        moving = true;
      }
    }
    const sw = moving ? Math.sin(m.t * 10) * 0.6 : 0;
    p.legL.rotation.x = sw; p.legR.rotation.x = -sw; p.armL.rotation.x = -0.9; p.armR.rotation.x = -0.9;
  }
  trade(i) {
    const m = this.merchant;
    const o = m && m.offers[i];
    if (!o || o.sold || m.phase !== 'stay') return 'Thương nhân không còn ở đây.';
    if (!this.canAfford(o.give)) return 'Không đủ tài nguyên!';
    if (o.special === 'settler' && this.villagers.length >= this.popCap()) return 'Làng đã hết chỗ ở!';
    this.spend(o.give);
    for (const [k, v] of Object.entries(o.get || {})) this.res[k] = k === 'coins' ? this.res[k] + v : Math.min(this.cap(), this.res[k] + v);
    if (o.special === 'seeds') for (const b of this.buildings) if (b.farm) { for (const c of b.farm.cells) if (c.k) c.g = 1; this.syncField(b.farm); }
    if (o.special === 'settler') {
      const v = this.spawnVillager(m.group.position.x, m.group.position.z);
      this.toast(`👋 ${v.name} đã ở lại làng!`);
    }
    o.sold = true;
    this.stats.trades++;
    return null;
  }

  // ---------- Nâng cấp ----------
  maxLevel(b) { return b.def.maxLv || MAX_LV; }
  levelScale(b) { return 1 + 0.05 * (Math.min(3, b.level || 1) - 1); } // lớn nhẹ tới cấp 3; cấp 4–5 chỉ đổi màu cờ
  upCost(b) {
    const l = b.level, c = b.def.cost, k = upMul(l);
    return { coins: Math.round(25 * l * k), wood: Math.round(((c.wood || 0) * 0.8 * l + 20 * l) * k), stone: Math.round(((c.stone || 0) * l + 10 * l) * k) };
  }
  startUpgrade(b) {
    if (!b.def.up || !b.done || b.upgrading || b.level >= this.maxLevel(b) || !this.canAfford(this.upCost(b))) return false;
    this.spend(this.upCost(b));
    b.upgrading = true; b.progress = 0;
    b.scaffold = makeScaffold(b.def.size); b.root.add(b.scaffold);
    if (this.creative) this.finishUpgrade(b);
    return true;
  }
  finishUpgrade(b) {
    if (b.repairing) {
      b.repairing = false; b.upgrading = false; b.progress = 1;
      if (b.scaffold) { b.root.remove(b.scaffold); b.scaffold = null; }
      this.toast(`🔧 ${b.def.name} đã được sửa xong!`);
      return;
    }
    b.level++; b.upgrading = false; b.progress = 1; this.stats.upgrades++;
    if (b.scaffold) { b.root.remove(b.scaffold); b.scaffold = null; }
    this.levelDeco(b);
    b.bounce = 0.6;
    this.toast(`⭐ ${b.def.name} đã lên cấp ${b.level}!`); this.shadowDirty();
  }
  levelDeco(b) {
    if (b.deco) { b.root.remove(b.deco); b.deco = null; b.flag = null; }
    const base = this.levelScale(b);
    b.model.scale.set(base, b.done ? base : b.model.scale.y, base);
    if (b.level < 2) return;
    const h = b.def.size - 0.35, g = new THREE.Group();
    g.position.set(h, 0, -h);
    g.add(box(0.08, 4.4, 0.08, '#6b4428', 0, 2.2, 0));
    const flag = new THREE.Group(); flag.position.set(0, 4.1, 0);
    flag.add(box(0.75, 0.45, 0.04, LEVEL_FLAG[Math.min(5, b.level)], 0.4, 0, 0)); // huy hiệu cấp: màu cờ (xanh · vàng · đỏ · tím)
    g.add(flag);
    if (b.level >= 3) g.add(ball(b.level >= 5 ? 0.17 : 0.12, 0, '#ffd54a', 0, 4.5, 0)); // núm vàng, to hơn ở cấp tối đa
    this.ensureAnimals(b);
    b.root.add(g); b.deco = g; b.flag = flag;
  }
  sumLevels(type, base, per) {
    return this.buildings.reduce((s, b) => s + (b.done && b.type === type ? base + per * (b.level - 1) : 0), 0);
  }
  farmSlots(f) { return 2 + (f.level - 1); }
  thLevel() { const t = this.buildings.find(b => b.type === 'townhall'); return t ? t.level : 1; }
  unlocked(type) { return this.creative || (DEFS[type].req || 1) <= this.thLevel() || this.festPerks().blueprints.includes(type); }
  ensureAnimals(b) {
    if (b.type !== 'coop' && b.type !== 'cowpen' && b.type !== 'sheepfold') return;
    b.animals = b.animals || [];
    const want = (b.type === 'cowpen' ? 2 : 3) + b.level - 1, area = b.type === 'coop' ? [1.5, -0.2, 1.6] : b.type === 'sheepfold' ? [1.4, -0.3, 1.5] : [2.4, -1.0, 2.5];
    while (b.animals.length < want) {
      const g = b.type === 'coop' ? makeChicken() : b.type === 'sheepfold' ? makeSheep() : makeCow();
      const a = { g, area, x: (Math.random() - 0.5) * area[0] * 2, z: area[1] + Math.random() * (area[2] - area[1]), tx: 0, tz: 0, wait: Math.random() * 3 };
      g.position.set(a.x, 0, a.z); g.rotation.y = Math.random() * 6.28;
      b.root.add(g); b.animals.push(a);
    }
  }
  updateAnimals(b, dt) {
    const sp = b.type === 'coop' ? 0.7 : b.type === 'sheepfold' ? 0.45 : 0.35;
    for (const a of b.animals) {
      const head = a.g.userData.head;
      if (a.wait > 0) {
        a.wait -= dt;
        if (head) head.rotation.x = b.type === 'coop' ? Math.max(0, Math.sin(this.time * 6 + a.x * 9)) * 0.9 : 0.35;
        if (a.wait <= 0) { a.tx = (Math.random() - 0.5) * a.area[0] * 2; a.tz = a.area[1] + Math.random() * (a.area[2] - a.area[1]); }
      } else {
        if (head) head.rotation.x = 0;
        const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
        if (d < 0.08) a.wait = 2 + Math.random() * 5;
        else { const st = Math.min(d, sp * dt); a.x += dx / d * st; a.z += dz / d * st; a.g.rotation.y = Math.atan2(dx, dz); }
      }
      a.g.position.set(a.x, a.wait > 0 ? 0 : Math.abs(Math.sin(this.time * 10 + a.z * 7)) * (b.type === 'coop' ? 0.05 : 0.02), a.z);
    }
    const want = (b.type === 'cowpen' ? 2 : 3) + b.level - 1;
    if (b.type === 'sheepfold') return; // len do Người chăn cừu xén
    if (b.animals.length < want) { b.regrow = (b.regrow || 0) + dt; if (b.regrow > 90) { b.regrow = 0; this.ensureAnimals(b); } }
    b.prodT = (b.prodT || 0) + dt;
    const period = b.type === 'coop' ? 30 : 40;
    if (b.prodT >= period) {
      b.prodT = 0;
      const amt = b.type === 'coop' ? 3 + (b.level - 1) : 6 + 2 * (b.level - 1);
      this.res.food = Math.min(this.cap(), this.res.food + amt);
      this.stats.animal += amt;
      this.fx(b.x, 3, b.z, `+${amt} ${b.type === 'coop' ? '🥚' : '🥛'}`);
      this.fly(b.x, 2.5, b.z, 'food', amt, b.type === 'coop' ? '🥚' : '🥛');
    }
  }

  // ---------- Mở rộng làng ----------
  nextExpand() { return EXPAND[this.expandLvl] || null; }
  expand(silent) {
    const e = this.nextExpand();
    if (!e) return 'Làng đã mở rộng tối đa.';
    if (!silent) {
      if (this.thLevel() < e.req && !this.creative) return `Cần Nhà Chung cấp ${e.req}.`;
      if (!this.canAfford(e.cost)) return 'Không đủ tài nguyên để mở rộng!';
      this.spend(e.cost);
    }
    this.expandLvl++; this.landLog.push('e');
    this.world.expand(e.r, this.expandLvl);
    if (this.terrain) this.terrain.rebuild();
    if (this.onExpand) this.onExpand();
    if (!silent) { this.toast(`🌲 Làng đã mở rộng! Rừng được dọn, có thêm đất để xây.`); this.sfx('chime'); }
    return null;
  }

  // ---------- Nhà ở và giấc ngủ ----------
  sleepTime() { const h = this.hours(); return h >= 22 || h < 5.5; }
  assignHomes() {
    const homes = this.buildings.filter(b => b.done && b.def.pop).map(b => ({ b, left: this.bedsOf(b) }));
    for (const v of this.villagers) {
      const cur = v.home && homes.find(h => h.b === v.home && h.left > 0);
      if (cur) { cur.left--; continue; }
      v.home = null;
    }
    for (const v of this.villagers) {
      if (v.home) continue;
      const h = homes.filter(o => o.left > 0).sort((a, c) => Math.hypot(a.b.x - v.x, a.b.z - v.z) - Math.hypot(c.b.x - v.x, c.b.z - v.z))[0];
      if (h) { h.left--; v.home = h.b; }
    }
  }
  goSleep(v) {
    this.release(v); v.task = 'sleep';
    const home = v.home || this.buildings[0], p = this.doorSpot(home, (Math.random() - 0.5) * 0.4);
    this.walk(v, p.ox, p.oz, () => {
      if (!this.sleepTime()) return;
      if (!home.done || !this.buildings.includes(home)) { v.state = 'sleep'; v.g.visible = false; v.sleepAt = home; return; }
      this.doorBegin(v, home, 'in', p);
    });
  }
  // ---------- Cửa ra vào (chỉ hình ảnh, không lưu) ----------
  // Các điểm của lối cửa: o = ngoài sân (điểm tìm đường), s = trước bậc thềm, i = trong ngưỡng cửa. off: lệch ngang theo bề rộng cửa
  doorSpot(b, off = 0) {
    const m = b.model, di = m && m.userData.doorInfo, o = this.doorPoint(b);
    if (!di) return { ox: o.x, oz: o.z, sx: o.x, sz: o.z, ix: o.x, iz: b.z + b.def.size - 0.5 };
    const sc = m.scale.x, x = b.x + (di.x + off * di.w) * sc;
    return { ox: x, oz: o.z, sx: x, sz: b.z + Math.min(di.stand * sc, b.def.size + 0.4), ix: x, iz: b.z + (di.z - 0.5) * sc };
  }
  hasDoor(b) { const d = b.model && b.model.userData.doors; return !!(d && d.length); }
  // purpose: 'sleep' (vào nhà ngủ / ngủ dậy) hoặc 'bake' (Thợ bánh vào / ra Tiệm Bánh).
  // Thợ bánh ra từ trong tiệm bắt đầu ở pha 'wait': còn ẩn, chờ lượt (lệch nhau) và chờ cửa mở xong mới hiện ở ngưỡng cửa
  doorBegin(v, b, mode, p, purpose = 'sleep') {
    v.state = 'door'; v.path = null; v.then = null; v.wake = null;
    const wait = mode === 'out' && purpose === 'bake';
    v.door = { b, mode, purpose, ph: mode === 'in' ? 'app' : wait ? 'wait' : 'step', t: 0, delay: wait ? Math.random() * VB.doorStagger : 0, ...p };
    if (mode === 'in') v.faceY = Math.PI; // quay mặt vào cửa (mặt trước nhà là +z)
    else if (!wait) { v.faceY = 0; v.x = p.ix; v.z = p.iz; v.g.rotation.y = 0; v.g.visible = true; } // hiện ra từ trong ngưỡng cửa
  }
  // Bước chậm, thẳng (không tìm đường) tới một điểm của lối cửa; true khi đã tới
  doorMove(v, x, z, dt) {
    const dx = x - v.x, dz = z - v.z, d = Math.hypot(dx, dz), st = WALK * VB.doorWalk * dt;
    if (d <= st) { v.x = x; v.z = z; return true; }
    v.x += dx / d * st; v.z += dz / d * st; return false;
  }
  // Đã qua ngưỡng cửa: ẩn người, cửa sổ sáng ngay; vị trí đặt lại ngoài sân để mọi lối đánh thức tức thì (lễ hội, chỉnh giờ, tải lại) không hiện người trong tường
  doorHide(v, D) {
    v.door = null; v.wake = null; v.state = 'sleep'; v.sleepAt = D.b; v.g.visible = false; v.x = D.ox; v.z = D.oz; v.sitY = 0;
    this.setLit(D.b, true);
  }
  // Thợ bánh đã vào trong tiệm: ẩn người, nướng bánh bên trong. Vị trí đặt ngoài sân (như người ngủ) để mọi lối ra tức thì
  // (lễ hội, tua, chỉnh giờ, tải lại làng) đều hiện người ở bậc thềm, không hiện trong tường
  bakeHide(v, D) {
    v.door = null; v.wake = null; v.inside = D.b; v.g.visible = false; v.x = D.ox; v.z = D.oz; v.sitY = 0; v.state = 'think';
  }
  revealInside(v) { v.inside = null; v.g.visible = true; v.sitY = 0; }
  // Hết ca / đổi việc: mở cửa từ bên trong rồi bước ra (tiệm không còn hoặc đang lễ hội thì hiện ngay ở bậc thềm)
  leaveInside(v) {
    const b = v.inside; v.inside = null;
    if (this.fest || !b.done || !this.buildings.includes(b)) { v.g.visible = true; v.sitY = 0; v.state = 'think'; return; }
    this.doorBegin(v, b, 'out', this.doorSpot(b, (Math.random() - 0.5) * 0.4), 'bake');
  }
  bakersIn(b) { return this.villagers.filter(v => v.inside === b); }
  // Miệng lò sáng khi có Thợ bánh đang làm trong tiệm (vật liệu dùng chung, chỉ đổi khi khác), lửa nhấp nháy nhẹ
  updateOvens() {
    let any = false;
    for (const b of this.buildings) if (b.type === 'bakery') b.ovenN = 0;
    for (const v of this.villagers) if (v.inside && v.inside.type === 'bakery') v.inside.ovenN++;
    for (const b of this.buildings) {
      if (b.type !== 'bakery') continue;
      b.ovenOn = !!(b.done && b.ovenN > 0); if (b.ovenOn) any = true;
      const m = b.model.userData.ovenMouth, want = ovenMat(b.ovenOn);
      if (m && m.material !== want) m.material = want;
    }
    if (any) ovenMat(true).emissiveIntensity = 2.2 + Math.sin(this.time * 9) * 0.25 + Math.sin(this.time * 23.7) * 0.15;
  }
  // Huỷ giữa chừng: hiện người ở ngoài sân, cửa tự khép (trạng thái mở được tính lại mỗi khung hình)
  doorAbort(v) {
    const D = v.door; v.door = null; v.wake = null;
    if (D) { v.x = D.ox; v.z = D.oz; v.sitY = 0; }
    v.g.visible = true;
    if (v.state === 'door') v.state = 'think';
  }
  // Chân bước lên bậc thềm / sân đá rồi nền nhà khi đi qua lối cửa (không lún vào đá)
  doorLift(v, b) {
    const m = b.model, di = m && m.userData.doorInfo;
    if (!di || !di.lift) { v.sitY = 0; return; }
    const sc = m.scale.x, lz = (v.z - b.z) / sc;
    let h = 0; for (const [z, y] of di.lift) if (lz < z) h = y;
    v.sitY = h * sc;
  }
  doorTick(v, dt) {
    const D = v.door, b = D.b; D.t += dt;
    if (this.fest || !b.done || !this.buildings.includes(b)) return this.doorAbort(v);
    const k = b.doorK || 0, door = this.hasDoor(b);
    if (D.mode === 'in') {
      if (D.ph === 'app') { if (this.doorMove(v, D.sx, D.sz, dt)) { D.ph = 'open'; D.t = 0; } }
      else if (D.ph === 'open') { if (!door || k >= 1 || D.t > VB.doorOpen * 3) { D.ph = 'step'; D.t = 0; } }
      else if (this.doorMove(v, D.ix, D.iz, dt)) return D.purpose === 'bake' ? this.bakeHide(v, D) : this.doorHide(v, D);
    } else if (D.ph === 'wait') {
      if (D.t >= D.delay && (!door || k >= 1 || D.t > D.delay + VB.doorOpen * 3)) { D.ph = 'step'; D.t = 0; v.x = D.ix; v.z = D.iz; v.faceY = 0; v.g.rotation.y = 0; v.g.visible = true; }
    } else if (D.ph === 'step') { if (this.doorMove(v, D.ox, D.oz, dt)) { D.ph = 'close'; D.t = 0; } }
    else if (!door || k <= 0 || D.t > VB.doorWait) { v.door = null; v.state = 'think'; v.sitY = 0; return; } // cửa khép xong mới đi làm
    this.doorLift(v, b);
  }
  // Cửa mở khi còn ít nhất một người đang đi qua ngưỡng (tính lại mỗi khung hình, không đếm cộng / trừ nên không bị kẹt)
  updateDoors(dt) {
    const want = this.doorWant || (this.doorWant = new Set()), act = this.doorBs || (this.doorBs = new Set());
    want.clear();
    for (const v of this.villagers) {
      const D = v.door;
      if (v.state === 'door' && D) { if (D.ph === 'open' || (D.ph === 'wait' && D.t >= D.delay) || (D.ph === 'step' && (D.mode === 'in' || v.z < D.sz + 0.05))) want.add(D.b); }
      else if (v.state === 'sleep' && v.wake && v.sleepAt && v.wake.t >= v.wake.delay) want.add(v.sleepAt);
    }
    for (const b of want) act.add(b);
    for (const b of act) {
      if (!this.buildings.includes(b)) { act.delete(b); continue; }
      const on = want.has(b), k0 = b.doorK || 0;
      const k = on ? Math.min(1, k0 + dt / VB.doorOpen) : Math.max(0, k0 - dt / VB.doorClose);
      b.doorK = k; this.poseDoor(b, k);
      // Khép hẳn: vẽ lại bóng đúng một lần (không vẽ lại trong lúc cánh cửa đang xoay)
      if (!on && k === 0) { act.delete(b); this.shadowDirty(); }
    }
  }
  poseDoor(b, k) {
    const ds = b.model && b.model.userData.doors; if (!ds) return;
    const a = k * k * (3 - 2 * k) * VB.doorAng;
    for (const d of ds) d.rotation.y = d.userData.hs * a;
  }
  // Tua tới sáng / chỉnh giờ / lễ hội: chốt dứt khoát (người đang vào thì vào hẳn, còn lại ra ngoài sân), mọi cửa đóng ngay
  settleDoors() {
    for (const v of this.villagers) {
      if (v.state === 'door' && v.door) {
        if (v.door.mode === 'in' && v.door.purpose !== 'bake' && this.sleepTime() && !this.fest) this.doorHide(v, v.door);
        else this.doorAbort(v);
      } else if (v.state === 'sleep') v.wake = null;
      if (v.inside) { this.revealInside(v); v.then = null; v.state = 'think'; } // Thợ bánh trong tiệm: ra ngay ở bậc thềm
    }
    if (this.doorBs) { for (const b of this.doorBs) { b.doorK = 0; this.poseDoor(b, 0); } this.doorBs.clear(); }
    this.shadowDirty();
  }

  // ---------- Tùy biến ----------
  setRoof(b, color) {
    const r = b.model.userData.roof;
    if (!r) return;
    setRoofColor(b.model, color); b.roofColor = color;
  }
  setPorch(b, i) {
    if (b.porchG) { b.root.remove(b.porchG); b.porchG = null; }
    b.porch = i;
    if (i) { b.porchG = makePorch(i, b.def.size, (b.model.userData.doorInfo || {}).x || 0); b.root.add(b.porchG); }
  }

  // ---------- Lối đá ----------
  canPath(ix, iz) {
    const x = ix + 0.5, z = iz + 0.5;
    if (this.paths.has(`${ix},${iz}`) || this.flowerTiles.has(`${ix},${iz}`) || !this.inBuildArea(x, z)) return false;
    if (this.occupied.has(`${Math.floor(x / 2)},${Math.floor(z / 2)}`)) return false;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.5) return false;
    if (riverDist(x, z) < 2.2) return false;
    return true;
  }
  paintPath(ix, iz, free) {
    if (!free && (!this.canPath(ix, iz) || this.res.stone < 1)) return false;
    if (!free) this.res.stone -= 1;
    this.paths.add(`${ix},${iz}`);
    this.world.paintStone(ix, iz);
    const ci = this.nav.cell(iz + 0.5) * 260 + this.nav.cell(ix + 0.5);
    this.nav.cost[ci] = 0.35;
    return true;
  }

  // ---------- Vườn hoa từng ô ----------
  plantFlower(ix, iz, free) {
    if (!free && (!this.canPath(ix, iz) || !this.canAfford({ coins: 2 }))) return false;
    if (!free) this.spend({ coins: 2 });
    const g = new THREE.Group(), cs = ['#f28cb1', '#ffd166', '#c39bd3', '#ffffff', '#ff8a65', '#9ad0f5'];
    for (let k = 0; k < 4; k++) {
      const x = ix + 0.25 + (k % 2) * 0.5 + (Math.random() - 0.5) * 0.15, z = iz + 0.25 + Math.floor(k / 2) * 0.5 + (Math.random() - 0.5) * 0.15;
      const leaf = ball(0.12, 0, '#5e9a40', x, 0.1, z), fl = ball(0.09, 0, cs[Math.floor(Math.random() * cs.length)], x, 0.24, z);
      leaf.castShadow = fl.castShadow = false;
      g.add(leaf, fl);
    }
    this.scene.add(g);
    this.flowerTiles.set(`${ix},${iz}`, g);
    return true;
  }

  // ---------- Du khách ----------
  spawnTourist() {
    const g = makeVillager();
    dressVillager(g, 'fish');
    applyOutfit(g, { shirt: '#f0a03c', hat: 'bucket' });
    g.add(box(0.18, 0.12, 0.08, '#3d3430', 0, 0.8, 0.26));
    g.position.set(0, 0, 46); this.scene.add(g);
    const picks = this.buildings.filter(b => b.done && (b.def.decor || b.porch || b.type === 'townhall' || b.type === 'orchard' || b.type === 'market')).sort(() => Math.random() - 0.5).slice(0, 3);
    if (!picks.length) picks.push(this.buildings[0]);
    this.tourist = { g, x: 0, z: 46, stops: picks.map(b => this.edgePoint(b, 0, 46)).concat([{ x: 0, z: 46 }]), si: 0, path: null, pi: 0, wait: 0, t: 0 };
    this.toast('📸 Một du khách đang tới thăm làng! Họ sẽ đi dạo một vòng rồi chấm điểm.');
  }
  updateTourist(dt) {
    const T = this.tourist;
    if (!T) return;
    T.t += dt;
    const P = T.g.userData.parts;
    if (T.wait > 0) {
      T.wait -= dt; P.legL.rotation.x = P.legR.rotation.x = 0; P.armR.rotation.x = -1.6; P.armL.rotation.x = -1.2;
      if (T.wait <= 0 && Math.random() < 0.6) this.fx(T.x, 2.2, T.z, '📸');
      return;
    }
    if (!T.path) { const st = T.stops[T.si]; T.path = this.nav.path(T.x, T.z, st.x, st.z); T.pi = 0; }
    const tg = T.path[T.pi], dx = tg.x - T.x, dz = tg.z - T.z, d = Math.hypot(dx, dz);
    if (d < 0.3) {
      if (++T.pi >= T.path.length) {
        T.path = null;
        if (++T.si >= T.stops.length) return this.rateVillage();
        T.wait = 4;
      }
    } else {
      const st = Math.min(d, 2.2 * dt);
      T.x += dx / d * st; T.z += dz / d * st; T.g.rotation.y = Math.atan2(dx, dz);
    }
    const k = Math.sin(T.t * 10);
    P.legL.rotation.x = k * 0.6; P.legR.rotation.x = -k * 0.6; P.armL.rotation.x = -k * 0.5; P.armR.rotation.x = k * 0.5;
    T.g.position.set(T.x, heightAt(T.x, T.z), T.z);
  }
  rateVillage() {
    const T = this.tourist;
    this.scene.remove(T.g); this.tourist = null;
    const b = this.beauty().total, stars = Math.max(1, Math.min(5, 1 + Math.floor(b / 70)));
    const reward = stars * 20;
    this.res.coins += reward;
    this.stats.tourists = (this.stats.tourists || 0) + 1;
    if (stars === 5) this.stats.fiveStar = (this.stats.fiveStar || 0) + 1;
    const said = ['Làng hơi vắng, mong lần sau đẹp hơn.', 'Một ngôi làng dễ thương.', 'Đường làng đẹp, dân làng thân thiện!', 'Cảnh đẹp như tranh vẽ!', 'Ngôi làng đẹp nhất tôi từng ghé thăm!'][stars - 1];
    this.toast(`📸 Du khách chấm ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}: "${said}" (+${reward} xu)`);
    this.sfx('chime');
  }

  // ---------- Sự kiện bất ngờ ----------
  updateEvents(dt) {
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3);
    if (this.weather === 'storm' && Math.random() < dt * 0.12) { this.flash = 1; this.sfx('thunder'); }
    this.updateFox(dt);
    this.eventT -= dt;
    if (this.eventT <= 30 && !this.warned && this.count('tower')) {
      this.warned = true;
      this.nextEvent = this.pickEvent();
      const msg = { tourist: '📸 có du khách đang trên đường tới làng', gift: '🎁 có người từ làng bên sắp ghé thăm', fox: '🦊 có cáo đang rình quanh chuồng gà', storm: '⛈️ mây đen đang kéo tới, sắp có bão' }[this.nextEvent];
      if (this.nextEvent === 'fox' || this.nextEvent === 'storm') this.alert(this.nextEvent, `🔭 Tháp canh báo: ${msg}!`);
      else this.toast(`🔭 Tháp canh báo: ${msg}!`);
    }
    if (this.eventT > 0) return;
    this.eventT = 240 + Math.random() * 180;
    const e = this.nextEvent || this.pickEvent();
    this.nextEvent = null; this.warned = false;
    if (e === 'gift') {
      const k = ['wood', 'stone', 'food', 'coins'][Math.floor(Math.random() * 4)], amt = k === 'coins' ? 50 : 35;
      this.res[k] = k === 'coins' ? this.res[k] + amt : Math.min(this.cap(), this.res[k] + amt);
      this.toast(`🎁 Làng bên gửi tặng ${ICON[k]} ${amt} ${RES_NAME[k].toLowerCase()}!`);
      this.sfx('chime');
    } else if (e === 'tourist') this.spawnTourist();
    else if (e === 'storm') this.startStorm();
    else if (this.count('coop') && !this.fox) this.spawnFox();
  }
  pickEvent() {
    const opts = ['gift'];
    if (!this.tourist && this.beauty().total > 20) opts.push('tourist', 'tourist');
    if (this.count('coop') && !this.fox) opts.push('fox', 'fox');
    if (this.season() < 2 && this.weather === 'clear' && this.time > 300) opts.push('storm');
    return opts[Math.floor(Math.random() * opts.length)];
  }
  startStorm() {
    this.weather = 'storm'; this.weatherT = SURV.stormLen[0] + Math.random() * (SURV.stormLen[1] - SURV.stormLen[0]);
    this.alert('storm', '⛈️ Giông bão kéo đến! Gió quật đổ vài cây.');
    const standing = this.world.cuttables.filter(t => t.state === 'standing' && !t.reserved).sort(() => Math.random() - 0.5).slice(0, 4);
    for (const t of standing) { t.state = 'falling'; t.t = 0; t.dir = Math.random() < 0.5 ? 1 : -1; }
    const cands = this.buildings.filter(b => b.done && !b.upgrading && !b.def.decor && b.type !== 'townhall');
    if (cands.length && Math.random() < 0.7) {
      const b = cands[Math.floor(Math.random() * cands.length)];
      b.upgrading = true; b.repairing = true; b.progress = 0;
      b.scaffold = makeScaffold(b.def.size); b.root.add(b.scaffold);
      if (b.farm) { for (const c of b.farm.cells) { c.g = 0; c.gold = c.sp = false; } this.syncField(b.farm); }
      this.toast(`🔧 Bão làm hư ${b.def.name}! Thợ xây sẽ đến sửa.`);
    }
  }
  // Cáo xuất phát từ bìa rừng phía ngoài, chạy tới điểm (tx, tz)
  foxStart(tx, tz, extra) {
    const a = Math.atan2(tz, tx) + (Math.random() - 0.5);
    const g = makeFox();
    const sx = Math.cos(a) * 44, sz = Math.sin(a) * 44;
    g.position.set(sx, 0, sz);
    this.scene.add(g);
    this.fox = { g, phase: 'come', t: 0, home: { x: sx, z: sz }, tx, tz, ...extra };
    g.userData.pick = { kind: 'fox', ref: this.fox };
    return this.fox;
  }
  spawnFox() {
    const coops = this.buildings.filter(b => b.done && b.type === 'coop');
    const c = coops[Math.floor(Math.random() * coops.length)];
    this.foxStart(c.x + 2.6, c.z + 2.6, { coop: c });
    this.alert('fox', '🦊 Một con cáo đang lẻn tới chuồng gà! Bấm vào nó để đuổi đi.');
  }
  // Đêm (Sinh tồn): cáo rừng mò tới mép ruộng phía bìa rừng
  spawnFarmFox(b) {
    const a = Math.atan2(b.z, b.x), r = b.def.size + 0.7;
    this.foxStart(b.x + Math.cos(a) * r, b.z + Math.sin(a) * r, { farm: b });
    this.alert('fox', `🦊 Cáo rừng đang lẻn tới ${b.def.name} có rau chín! Bấm vào nó để đuổi đi.`);
  }
  shooFox() {
    const f = this.fox;
    if (!f || f.phase === 'flee') return;
    if (f.farm && f.phase === 'leave') { f.phase = 'flee'; return; } // cáo ruộng đã phá xong, đang về rừng: đuổi được nhưng không rơi xu
    f.phase = 'flee';
    this.stats.foxes++;
    const coins = f.farm ? SURV.foxCoins : 15;
    this.res.coins += coins;
    this.toast(f.farm ? `🦊 Đã đuổi cáo khỏi ruộng! Nó đánh rơi ${coins} xu.` : `🦊 Đã đuổi cáo chạy mất! (+${coins} xu)`);
    this.fx(f.g.position.x, 2, f.g.position.z, `+${coins} 🪙`);
    this.fly(f.g.position.x, 2, f.g.position.z, 'coins', coins);
  }
  updateFox(dt) {
    const f = this.fox;
    if (!f) return;
    f.t += dt;
    const g = f.g;
    let tx = g.position.x, tz = g.position.z, sp = 0;
    if (f.phase === 'come') {
      tx = f.tx; tz = f.tz; sp = 2.6;
      // Bù Nhìn canh ruộng (4 ô): cáo tới gần thì hoảng sợ bỏ chạy, không đụng tới cây
      if (f.farm && this.farmAura(f.farm).guard && Math.hypot(f.tx - g.position.x, f.tz - g.position.z) < 7) {
        f.phase = 'flee'; f.scared = true;
        this.fx(g.position.x, 1.6, g.position.z, '❗');
        this.toast('🎎 Bù Nhìn làm cáo hoảng sợ bỏ chạy, ruộng rau an toàn!');
      }
    } else if (f.phase === 'wait') {
      if (f.farm && this.skipping) f.phase = 'leave'; // tua qua đêm: cáo bỏ đi, không phá
      else if (f.t > (f.farm ? 10 : 12)) { if (f.farm) this.foxRaid(); else this.foxSteal(); }
    }
    if (f.phase === 'leave' || f.phase === 'flee') { tx = f.home.x; tz = f.home.z; sp = f.phase === 'flee' ? 7 : 4; }
    const dx = tx - g.position.x, dz = tz - g.position.z, d = Math.hypot(dx, dz);
    if (sp && d > 0.1) {
      const st = Math.min(d, sp * dt);
      g.position.x += dx / d * st; g.position.z += dz / d * st;
      g.rotation.y = Math.atan2(dx, dz);
    } else if (f.phase === 'come') { f.phase = 'wait'; f.t = 0; }
    else if (f.phase !== 'wait') { this.scene.remove(g); this.fox = null; return; } // hình khối/vật liệu cáo dùng chung bộ đệm models.js: chỉ gỡ khỏi scene
    const run = sp && d > 0.1, k = Math.sin(f.t * (sp > 5 ? 22 : 14));
    g.userData.legs.forEach((l, i) => { l.rotation.x = run ? k * (i % 2 ? 0.7 : -0.7) : 0; });
    g.userData.tail.rotation.y = Math.sin(f.t * 4) * 0.4;
    g.position.y = run ? Math.abs(k) * 0.06 : 0;
  }
  foxSteal() {
    const f = this.fox;
    f.phase = 'leave';
    const c = f.coop;
    if (c.animals && c.animals.length > 1) { const a = c.animals.pop(); c.root.remove(a.g); c.regrow = 0; }
    const lost = Math.min(12, Math.floor(this.res.food));
    this.res.food -= lost;
    this.alert('fox', `🦊 Cáo đã bắt mất một con gà! (-${lost} lương thực)`);
  }
  // Cáo ăn tối đa 3 ô rau chín (ô thành trống, nông dân sẽ gieo lại)
  foxRaid() {
    const f = this.fox;
    f.phase = 'leave';
    const b = f.farm, F = b && b.farm;
    if (!F || !this.buildings.includes(b)) return;
    const ripe = F.cells.map((c, i) => (c.k && c.g >= 1 ? i : -1)).filter(i => i >= 0).sort(() => Math.random() - 0.5).slice(0, SURV.foxBites);
    if (!ripe.length) { this.toast('🦊 Cáo không tìm thấy rau chín nên bỏ đi.'); return; }
    for (const i of ripe) { const c = F.cells[i]; c.k = null; c.g = 0; c.gold = false; c.sp = false; }
    this.syncField(F);
    this.alert('fox', `🦊 Cáo đã ăn mất ${ripe.length} ô rau chín ở ${b.def.name}! Đặt Bù Nhìn trong 4 ô quanh ruộng để giữ cây.`);
  }
  updateRaid(dt) {
    if (this.fox || this.skipping || !this.nightTime()) return;
    this.raidT -= dt;
    if (this.raidT > 0) return;
    this.raidT = SURV.raidGap * (0.7 + Math.random() * 0.6);
    if (Math.random() > SURV.raidChance) return;
    const farms = this.buildings.filter(b => b.done && b.farm && !b.upgrading && b.farm.cells.some(c => c.k && c.g >= 1));
    if (farms.length) this.spawnFarmFox(farms[Math.floor(Math.random() * farms.length)]);
  }

  // ---------- Sinh tồn ấm cúng ----------
  setSurvival(on) {
    on = !!on;
    if (on === this.survival) return;
    this.survival = on;
    if (!on) this.fireLit = true;
    this.syncFire();
    this.toast(on ? '🔥 Đã bật Chế độ Sinh tồn: giữ lửa trại, chống lạnh, canh cáo và lo đủ lương thực.' : '🌿 Đã bật Chế độ Thư giãn: không còn lạnh cóng, sương giá, đói bụng hay cáo phá ruộng.');
  }
  starving() { return this.survival && this.hungry && !this.creative; }
  nightTime() { const h = this.hours(); return h >= 19 || h < 5.5; }
  chilly() { return this.nightTime() || this.weather === 'rain' || this.weather === 'storm' || this.weather === 'snow' || this.season() === 3; }
  fireWarm() { return !this.survival || this.fireLit || !!this.fest; }
  warm(v) { return this.time < (v.warmUntil || 0); }
  isCold(v) { return this.survival && !this.fireWarm() && v.state !== 'sleep' && !v.inside && !this.warm(v) && this.chilly(); } // trong tiệm bên lò: ấm
  // Ngọn lửa trại hiện theo trạng thái (nhóm lễ hội tự ẩn/hiện cả cụm lửa trại)
  syncFire() {
    const fl = this.world.campfire && this.world.campfire.userData && this.world.campfire.userData.flames;
    if (fl) fl.visible = this.fireWarm();
  }
  putOutFire(why) {
    if (!this.fireLit) return;
    this.fireLit = false; this.syncFire();
    this.fx(CAMP.x, 1.6, CAMP.z, why === 'storm' ? '💨' : '🪵');
    this.alert('fire', why === 'storm' ? '⛈️ Mưa bão dập tắt lửa trại! Tạnh mưa thì bấm vào lửa trại để nhóm lại (3 🪵).' : `🪵 Lửa trại tắt vì hết gỗ (cần ${SURV.fireDaily} 🪵 mỗi ngày)! Bấm vào lửa trại để nhóm lại (${SURV.relight} 🪵).`);
  }
  // ---- Cấp Lửa trại (1–5): nâng ngay, không cần thợ xây ----
  campR() { return COZY_R.rest + CAMP_UP.radius * (this.campLevel - 1); } // bán kính vùng ấm cúng quanh lửa trại: 6 → 10 ô
  campRestMul() { return 1 + CAMP_UP.rest * (this.campLevel - 1); }
  campScale() { return 1 + 0.08 * (this.campLevel - 1); } // ngọn lửa to dần theo cấp
  campUpCost() { const l = this.campLevel, k = upMul(l), B = CAMP_UP.base; return { coins: Math.round(B.coins * l * k), wood: Math.round(B.wood * l * k), stone: Math.round(B.stone * l * k) }; }
  upgradeCamp() {
    if (this.campLevel >= MAX_LV_MAIN) return 'Lửa trại đã đạt cấp tối đa.';
    const cost = this.campUpCost();
    if (!this.canAfford(cost)) return 'Không đủ tài nguyên để nâng cấp Lửa trại.';
    this.spend(cost);
    this.campLevel++; this.cozyDirty = true; this.auraVer++; this.stats.upgrades++;
    this.fx(CAMP.x, 2.2, CAMP.z, `🔥 Cấp ${this.campLevel}`);
    this.sfx('chime'); this.shadowDirty();
    this.toast(`🔥 Lửa trại lên cấp ${this.campLevel}: vùng ấm cúng ${this.campR()} ô, nghỉ bên lửa hồi sức +${Math.round((this.campRestMul() - 1) * 100)}%`);
    return null;
  }
  // Bấm vào lửa trại: nhóm lại (3 gỗ) hoặc xem tình trạng
  relightFire() {
    if (!this.survival) return '🔥 Lửa trại luôn cháy ấm ở Chế độ Thư giãn.';
    if (this.fest) return '🎉 Lửa lễ hội đang bập bùng rồi!';
    if (this.fireLit) return `🔥 Lửa trại đang cháy ấm. Mỗi ngày đốt ${SURV.fireDaily} 🪵 gỗ.`;
    if (this.weather === 'storm') return '⛈️ Mưa bão còn lớn quá, đợi tạnh rồi hãy nhóm lửa.';
    const cost = { wood: SURV.relight };
    if (!this.canAfford(cost)) return `Cần ${SURV.relight} 🪵 gỗ để nhóm lại lửa trại.`;
    this.spend(cost);
    this.fireLit = true; this.syncFire();
    this.fx(CAMP.x, 1.8, CAMP.z, `🔥 −${SURV.relight} 🪵`);
    this.sfx('pop');
    return `🔥 Đã nhóm lại lửa trại! Cả làng ấm áp trở lại (−${SURV.relight} 🪵).`;
  }
  // Lấy 1 Súp Rau Củ Ấm: Kho hàng trước, rồi món đã nấu xong còn nằm ở Xưởng
  takeSoup() {
    if ((this.goods.soup || 0) > 0) { this.goods.soup--; return true; }
    for (const b of this.buildings) {
      if (!b.def.workshop || !b.queue) continue;
      const i = b.queue.findIndex(e => e.r === 'soup' && this.isReady(b, e));
      if (i >= 0) { b.queue.splice(i, 1); return true; }
    }
    return false;
  }
  // Dân đang lạnh cóng tự ăn súp nóng (mỗi giây xét một lần)
  feedSoup() {
    if (!this.survival || this.fireWarm() || !this.chilly()) return;
    let n = 0;
    for (const v of this.villagers) {
      if (!this.isCold(v)) continue;
      if (!this.takeSoup()) break;
      v.warmUntil = this.time + SURV.warmLen; n++;
      this.fx(v.x, 2.4, v.z, '🥣🔥');
    }
    if (n) this.toast(`🥣 ${n} dân làng ăn Súp Rau Củ Ấm: 🔥 Ấm áp 12 giờ, không sợ lạnh.`);
  }
  // Đèn Lồng / Đèn Đường sưởi ruộng, Bù Nhìn canh cáo: trong 4 ô tới mép ruộng (tính lại khi có công trình mới)
  farmAura(b) {
    if (!b.aura || b.aura.v !== this.auraVer) {
      const near = ok => this.buildings.some(o => o.done && ok(o) && rectDist(o.x, o.z, b) <= COZY_R.farm);
      b.aura = { v: this.auraVer, lamp: near(o => !!o.def.lamp), guard: near(o => o.type === 'scarecrow') };
    }
    return b.aura;
  }
  frosty(b) { return this.survival && this.season() === 3 && !this.farmAura(b).lamp; }
  // Kiểm tra sinh tồn 4 lần/giây (250 ms thời gian thật) thay vì mỗi khung hình; đổi thời tiết / lửa / chế độ thì xét ngay
  updateSurvival(dt, realDt = dt) {
    this.survDt = (this.survDt || 0) + dt; this.survT = (this.survT || 0) + realDt;
    const key = () => this.weather + (this.fireLit ? 1 : 0) + (this.survival ? 1 : 0);
    if (this.survT < SURV.tick && key() === this.survKey) return;
    const gdt = this.survDt; this.survT = this.survDt = 0;
    this.updateCaravan(); this.updateMeteor();
    this.greetTick(); this.foxTick(); this.litTick();
    if (this.survival) {
      if (this.fireLit && this.weather === 'storm') this.putOutFire('storm');
      this.updateRaid(gdt);
    }
    this.survKey = key(); // ghi sau khi xét (lửa có thể vừa tắt) để lần đổi sau vẫn được nhận ra
  }

  // ---------- Lễ hội ----------
  seasonIndex() { return Math.floor((this.day() - 1) / 3); }
  // Mỗi lần tổ chức xong, lần sau cần nhiều hơn 50% so với mốc gốc
  festCost(n = this.stats.festivals || 0) { const k = 1 + 0.5 * n, r = v => Math.round(v * k / 5) * 5; return { food: r(40), wood: r(30), coins: r(40) }; }
  festAvailable() { return !this.fest && (this.day() - 1) % 3 >= 1 && this.festHeld !== this.seasonIndex(); }
  year() { return Math.floor((this.day() - 1) / 12) + 1; }
  // Điều kiện tổ chức Lễ hội của năm hiện tại (ngoài chi phí tài nguyên)
  festReq() {
    const y = this.year(), R = festYearReq(y), cozyHave = this.cozyInfo().total;
    const dishHave = DISHES.reduce((s, d) => s + (this.goods[d] || 0), 0), fancyHave = FEST_FANCY.reduce((s, d) => s + (this.goods[d] || 0), 0);
    const okCozy = this.creative || cozyHave >= R.cozy, okDish = this.creative || (dishHave >= R.dishes && fancyHave >= R.fancy);
    return { year: y, ...R, cozyHave, dishHave, fancyHave, okCozy, okDish, ok: okCozy && okDish };
  }
  // Dâng món cho Lễ hội: món cao cấp trước (đủ phần bắt buộc), phần còn lại lấy món nào nhiều nhất trong kho
  takeFestDishes(R) {
    const take = (list, n) => { while (n > 0) { const d = list.filter(k => (this.goods[k] || 0) > 0).sort((a, b) => this.goods[b] - this.goods[a])[0]; if (!d) return; this.goods[d]--; n--; } };
    take(FEST_FANCY, R.fancy || 0);
    take(DISHES, (R.dishes || 0) - (R.fancy || 0));
  }
  startFestival() {
    if (!this.festAvailable()) return 'Lễ hội chưa thể tổ chức lúc này.';
    if (!this.canAfford(this.festCost())) return 'Không đủ tài nguyên để tổ chức lễ hội!';
    const R = this.festReq();
    if (!R.okCozy) return `Lễ hội năm ${R.year} cần ${R.cozy} điểm Ấm cúng (làng đang có ${R.cozyHave}). Hãy trang trí thêm!`;
    if (!R.okDish) return `Lễ hội năm ${R.year} cần ${R.dishes} món chế biến trong kho${R.fancy ? `, trong đó ít nhất ${R.fancy} món cao cấp (mứt dâu, bánh bí, nước ép thanh long)` : ''}.`;
    this.spend(this.festCost());
    if (!this.creative) this.takeFestDishes(R);
    // Lễ hội đầu tiên của năm: +2 chỗ ở vĩnh viễn
    if (this.festYearLast < R.year) { this.festYearLast = R.year; this.festYears++; this.toast(`🏠 Lễ hội đầu tiên của năm ${R.year}: làng được thêm ${FEST_YEAR_BEDS} chỗ ở vĩnh viễn (Nhà Chung)`); }
    this.festHeld = this.seasonIndex();
    const cx = 1, cz = 9.5;
    this.world.campfire.visible = false;
    const group = makeFestival((x, z) => this.occupied.has(`${Math.floor((cx + x) / 2)},${Math.floor((cz + z) / 2)}`));
    group.position.set(cx, 0, cz);
    this.scene.add(group);
    this.fest = { t: 0, group, x: cx, z: cz };
    this.festUntil = this.time + FEST_LEN + 360;
    this.buffUntil = this.time + FEST_LEN + BUFF_LEN; // Hưng phấn: trong lúc lễ hội và 3 phút sau đó
    // Cột mốc mở khóa vĩnh viễn + ăn mừng: cả làng hồi đầy năng lượng, +15% hạnh phúc trong 1 ngày
    const ms = festMilestone(this.stats.festivals || 0);
    this.stats.festivals = (this.stats.festivals || 0) + 1;
    if (ms && ms.seeds) for (const [k, n] of Object.entries(ms.seeds)) this.seeds[k] = Math.min(SEED_CAP, (this.seeds[k] || 0) + n);
    this.celebUntil = this.time + CELEB_LEN;
    for (const v of this.villagers) v.energy = 100;
    // Cả làng dừng việc (kể cả người đang ngủ, đang chở hàng) để ra đống lửa
    this.settleDoors();
    for (const v of this.villagers) {
      this.release(v);
      if (v.state === 'sleep') { v.g.visible = true; v.sleepAt = null; }
      v.then = null; v.path = null; v.state = 'think';
    }
    this.fwT = 2;
    this.sfx('chime');
    this.toast(`🎉 Lễ hội mùa ${SEASONS[this.season()].name} bắt đầu! Cả làng tụ họp quanh đống lửa, hồi đầy năng lượng và vui hơn ${CELEB_HAPPY}% cả ngày.`);
    if (ms) this.toast(`${ms.icon} Mở khóa vĩnh viễn: ${ms.text}`);
    this.cozyDirty = true;
    return null;
  }
  updateFestival(dt) {
    this.updateFireworks(dt);
    const f = this.fest;
    if (!f) return;
    f.t += dt;
    const fl = f.group.userData.flames;
    fl.scale.set(1 + Math.sin(this.time * 13) * 0.08, 1 + Math.sin(this.time * 17) * 0.15, 1 + Math.cos(this.time * 11) * 0.08);
    fl.rotation.y += dt * 2;
    this.fwT -= dt;
    if (this.fwT <= 0 && f.t < FEST_LEN - 1) { this.launchFirework(f); this.fwT = f.t > FEST_LEN - 10 ? 0.35 + Math.random() * 0.35 : 1.2 + Math.random() * 1.3; }
    if (f.t > FEST_LEN) {
      this.scene.remove(f.group); this.fest = null; this.world.campfire.visible = true;
      if (this.survival && !this.fireLit && this.weather !== 'storm') { this.fireLit = true; this.note('🔥 Lửa lễ hội nhóm lại đống lửa trại.'); }
      this.syncFire();
      const nc = this.festCost();
      this.alert('fest', `🎊 Lễ hội kết thúc! Cả làng Hưng phấn ${Math.round(BUFF_LEN / 60)} phút: cây lớn x2, sản lượng thu hoạch +20%. Lễ hội sau cần ${nc.food} lương thực, ${nc.wood} gỗ, ${nc.coins} xu.`);
      for (const v of this.villagers) if (v.task === 'party') { v.then = null; if (v.state === 'work') v.timer = Math.min(v.timer, 0.5); }
    }
  }
  party(v) {
    this.release(v);
    v.task = 'party';
    const a = Math.random() * 6.28, r = 2.2 + Math.random() * 1.9;
    this.walk(v, this.fest.x + Math.cos(a) * r, this.fest.z + Math.sin(a) * r, () => {
      if (!this.fest) return;
      this.face(v, this.fest.x, this.fest.z);
      this.work(v, 3 + Math.random() * 4, Math.random() < 0.35 ? 'chat' : 'dance', null);
    });
  }
  // ---------- Pháo hoa ----------
  launchFirework(f) {
    if (!this.fwGeo) {
      this.fwGeo = new THREE.SphereGeometry(0.2, 6, 4); this.fwSpark = new THREE.SphereGeometry(0.22, 5, 3);
      this.fwLight = { intensity: 0, color: new THREE.Color('#ffffff'), position: new THREE.Vector3() }; // không phải đèn thật: main.js cộng vào đèn lửa trại
    }
    const col = ['#ff6b6b', '#ffd166', '#7bdff2', '#c3a0ff', '#80ed99', '#ff9f1c', '#ffffff', '#ff8fc0'][Math.floor(Math.random() * 8)];
    const m = new THREE.Mesh(this.fwGeo, new THREE.MeshBasicMaterial({ color: col, fog: false }));
    m.position.set(f.x + (Math.random() - 0.5) * 1.5, 1.4, f.z + (Math.random() - 0.5) * 1.5);
    this.scene.add(m);
    const life = 0.85 + Math.random() * 0.25;
    this.fireworks.push({ kind: 'rocket', m, col, t: 0, life, vx: (Math.random() - 0.5) * 6, vy: 10.5 + Math.random() * 2, vz: (Math.random() - 0.5) * 6 });
    this.sfx('launch', f.x, f.z);
  }
  burstFirework(r) {
    const mt = new THREE.MeshBasicMaterial({ color: r.col, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
    const parts = [], p0 = r.m.position, n = 30 + Math.floor(Math.random() * 10), sp = 6 + Math.random() * 3;
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * 6.28, s = Math.sqrt(1 - u * u);
      const m = new THREE.Mesh(this.fwSpark, mt);
      m.position.copy(p0); this.scene.add(m);
      parts.push({ m, vx: s * Math.cos(th) * sp, vy: u * sp + 1, vz: s * Math.sin(th) * sp });
    }
    this.fireworks.push({ kind: 'burst', mt, parts, t: 0, life: 1.7 });
    this.fwLight.color.set(r.col); this.fwLight.position.copy(p0); this.fwLight.intensity = 60;
    this.flash = Math.max(this.flash, 0.1);
    this.sfx('firework', p0.x, p0.z);
  }
  updateFireworks(dt) {
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const F = this.fireworks[i];
      F.t += dt;
      if (F.kind === 'rocket') {
        F.vy -= 7 * dt;
        F.m.position.x += F.vx * dt; F.m.position.y += F.vy * dt; F.m.position.z += F.vz * dt;
        if (F.t >= F.life) { this.burstFirework(F); this.scene.remove(F.m); F.m.material.dispose(); this.fireworks.splice(i, 1); }
        continue;
      }
      const k = F.t / F.life, damp = Math.max(0, 1 - 1.6 * dt);
      for (const p of F.parts) {
        p.vx *= damp; p.vz *= damp; p.vy = p.vy * damp - 3.2 * dt;
        p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
        p.m.scale.setScalar(Math.max(0.2, 1 - k * 0.7));
      }
      F.mt.opacity = Math.max(0, 1 - k * k);
      if (F.t >= F.life) { for (const p of F.parts) this.scene.remove(p.m); F.mt.dispose(); this.fireworks.splice(i, 1); }
    }
    if (this.fwLight) this.fwLight.intensity = Math.max(0, this.fwLight.intensity - dt * 70);
  }

  // ---------- Mùa đông: người tuyết và trượt băng ----------
  updateWinter(dt) {
    const winter = this.season() === 3;
    if (winter && this.snowmen.length < 3 && Math.random() < dt * 0.2) {
      const a = Math.random() * 6.28, r = 6 + Math.random() * 10, x = 1 + Math.cos(a) * r, z = 4 + Math.sin(a) * r;
      if (!this.occupied.has(`${Math.floor(x / 2)},${Math.floor(z / 2)}`) && Math.hypot(x - POND.x, z - POND.z) > POND.r + 2) {
        const g = makeSnowman(); g.position.set(x, 0, z); g.rotation.y = Math.random() * 6.28; g.scale.setScalar(0.01);
        this.scene.add(g); this.snowmen.push({ g, k: 0 });
      }
    }
    for (let i = this.snowmen.length - 1; i >= 0; i--) {
      const sm = this.snowmen[i];
      sm.k = Math.max(0, Math.min(1, sm.k + (winter ? dt * 0.2 : -dt * 0.1)));
      sm.g.scale.setScalar(Math.max(0.01, sm.k));
      if (!winter && sm.k <= 0) { this.scene.remove(sm.g); this.snowmen.splice(i, 1); }
    }
  }
  skate(v) {
    v.task = 'skate';
    const a = Math.atan2(v.z - POND.z, v.x - POND.x);
    this.walk(v, POND.x + Math.cos(a) * (POND.r + 0.7), POND.z + Math.sin(a) * (POND.r + 0.7), () => {
      if (this.season() !== 3) return;
      v.state = 'skate'; v.skA = a; v.skT = 8 + Math.random() * 6; v.skR = POND.r * (0.35 + Math.random() * 0.35);
    });
  }
  play(v) {
    const th = this.buildings[0], a = Math.random() * 6.28, r = 4 + Math.random() * 5;
    if (this.season() === 3 && Math.random() < 0.5) return this.skate(v);
    v.task = 'play';
    this.walk(v, th.x + Math.cos(a) * r, th.z + 5 + Math.sin(a) * r, () => this.work(v, 3 + Math.random() * 3, 'play', null));
  }

  // ---------- Thuyền hàng ----------
  updateBoat(dt) {
    if (!this.boat) {
      this.boatT -= dt;
      if (this.boatT > 0) return;
      const g = makeBoat(); this.scene.add(g);
      const docks = this.buildings.filter(b => b.done && b.type === 'dock');
      let dockS = null, dock = null;
      if (docks.length) {
        dock = docks[Math.floor(Math.random() * docks.length)];
        let bd = Infinity;
        RIVER.forEach((q, i) => { const d = Math.hypot(q.x - dock.x, q.z - dock.z); if (d < bd) { bd = d; dockS = i; } });
        this.toast('🚤 Một thuyền hàng đang xuôi dòng tới bến!');
      }
      this.boat = { g, s: 0, phase: 'sail', dock, dockS, wait: 0 };
      return;
    }
    const bt = this.boat;
    if (bt.phase === 'dock') { bt.wait -= dt; if (bt.wait <= 0) bt.phase = 'leave'; }
    else bt.s += 3 * dt / 0.84;
    if (bt.phase === 'sail' && bt.dockS !== null && bt.s >= bt.dockS) { bt.s = bt.dockS; bt.phase = 'dock'; bt.wait = 20; this.boatTrade(bt.dock); }
    if (bt.s >= RIVER.length - 1) { this.scene.remove(bt.g); this.boat = null; this.boatT = 120 + Math.random() * 90; return; }
    const i = Math.floor(bt.s), f = bt.s - i, a = RIVER[i], b = RIVER[i + 1];
    const x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f;
    bt.g.position.set(x, -0.08 + Math.sin(this.time * 1.5) * 0.04, z);
    bt.g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    bt.g.rotation.z = Math.sin(this.time * 1.1) * 0.03;
    const sail = bt.g.userData.sail, low = Math.hypot(x - BRIDGE.x, z - BRIDGE.z) < 7;
    sail.scale.y += ((low ? 0.12 : 1) - sail.scale.y) * Math.min(1, dt * 3);
  }
  boatTrade(dock) {
    const sold = [];
    let coins = 0;
    for (const k of ['wood', 'stone', 'food']) {
      const amt = Math.min(30, Math.floor(Math.max(0, this.res[k] - 150) / 10) * 10);
      if (!amt) continue;
      this.res[k] -= amt;
      const c = Math.round(amt / 10 * this.prices[k] * 1.6 * (1 + 0.25 * (dock.level - 1)));
      coins += c; sold.push(`${amt} ${RES_NAME[k].toLowerCase()}`);
    }
    if (!sold.length) return this.toast('⚓ Thuyền ghé bến nhưng kho chưa dư hàng (cần trên 150 mỗi loại).');
    this.res.coins += coins; this.stats.boats++;
    this.toast(`⚓ Thuyền hàng mua ${sold.join(', ')} → +${coins} xu`);
    this.fx(dock.x, 3, dock.z, `+${coins} 🪙`);
    this.fly(dock.x, 3, dock.z, 'coins', coins);
    this.sfx('chime');
  }

  // ---------- Bạn bè, cưới hỏi ----------
  updateFriends(dt) {
    this.friendT += dt;
    if (this.friendT < 2) return;
    this.friendT = 0;
    const vs = this.villagers.filter(v => v.state !== 'sleep');
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
      const a = vs[i], b = vs[j];
      if (Math.hypot(a.x - b.x, a.z - b.z) > 3) continue;
      const add = 2 + (a.job === b.job ? 2 : 0) + (this.fest ? 3 : 0);
      const before = a.friends[b.id] || 0, now = Math.min(120, before + add);
      a.friends[b.id] = b.friends[a.id] = now;
      if (before < 50 && now >= 50 && !a.child && !b.child) this.toast(`🤝 ${a.name} và ${b.name} đã thành bạn thân!`);
      if (now >= 100 && !a.spouse && !b.spouse && !a.child && !b.child && Math.random() < 0.25) {
        a.spouse = b.id; b.spouse = a.id;
        this.stats.weddings++; this.wedUntil = this.time + 360;
        this.toast(`💍 ${a.name} và ${b.name} đã nên duyên vợ chồng! Cả làng vui lây (+5 hạnh phúc).`);
        this.fx(a.x, 2.2, a.z, '💕'); this.fx(b.x, 2.2, b.z, '💕');
        this.sfx('chime');
      }
    }
  }
  bestFriend(v) {
    let best = null, bp = 0;
    for (const [id, pt] of Object.entries(v.friends || {})) {
      const o = this.villagers.find(x => x.id === +id);
      if (o && pt > bp && o.id !== v.spouse) { bp = pt; best = o; }
    }
    return best && bp >= 50 ? best : null;
  }

  // ---------- Tay nghề ----------
  skill(v) { const x = (v.xp && v.xp[v.job]) || 0; let l = 0; for (const t of SKILL) if (x >= t) l++; return Math.max(1, l); }
  gainXp(v) { this.addXp(v, 1 + this.sumLevels('school', 1, 0.5)); }
  // Bản lưu cũ (ngưỡng 10/25/50/90): nâng KN lên đúng mốc sao hiện có theo ngưỡng mới để không ai tụt sao
  migrateXp(xp) {
    if (!xp || typeof xp !== 'object') return;
    for (const [job, x] of Object.entries(xp)) {
      const n = +x || 0; let st = 0; for (const t of SKILL_OLD) if (n >= t) st++;
      xp[job] = Math.max(n, SKILL[Math.max(1, st) - 1]);
    }
  }
  // Ngày tặng quà: đổi lúc 06:00 sáng
  giftDayKey() { return Math.floor((this.clock - GIFT_RESET) / 360); }
  giftedToday(v) { return v.giftDay === this.giftDayKey(); }
  skilled(job) { return !!JOBS[job] && !JOBS[job].kid && job !== 'idle'; }
  addXp(v, n) {
    if (!this.skilled(v.job) || this.starving()) return; // 😩 Đói bụng: tạm ngưng nhận kinh nghiệm
    const before = this.skill(v), tierBefore = this.toolTier(v);
    v.xp[v.job] = (v.xp[v.job] || 0) + n;
    const after = this.skill(v), tier = this.toolTier(v);
    if (after > before) {
      const tool = tier > tierBefore ? (tier === 2 ? ' · dụng cụ vàng ròng, 10% cơ hội thêm +1' : ' · dụng cụ thép sáng') : '';
      this.toast(`🎓 ${v.name} lên tay nghề ${'★'.repeat(after)} (${JOBS[v.job].name}) · +${Math.round(STAR_SPEED[after - 1] * 100)}% tốc độ${tool}`); this.fx(v.x, 2.4, v.z, '🎓');
    }
    if (tier !== v.toolTier) this.dress(v); // đổi chất liệu dụng cụ 3D khi lên 3★ / 5★
    if (after >= 5 && CODEX_JOBS.includes(v.job)) this.discover('j:' + v.job);
  }
  // Tốc độ làm việc: sao + ⚡ Hăng hái
  eager(v) { return this.time < (v.eagerUntil || 0); }
  workBonus(v) { return (1 + STAR_SPEED[this.skill(v) - 1]) * (this.eager(v) ? 1.25 : 1) * (this.codexDone('jobs') ? CODEX_PERKS.jobs.mul : 1) * (v.elite ? CARAVAN.eliteSpeed : 1); }
  // 5★: 10% cơ hội thêm +1 tài nguyên khi thu hoạch / khai thác
  luck(v, amt) {
    if (!v || !this.skilled(v.job) || this.skill(v) < 5 || Math.random() >= 0.1) return amt;
    this.fx(v.x, 2.6, v.z, '✨ +1', 'gold');
    return amt + 1;
  }
  isFavorite(v, k) { return (FAVORITES[v.job] || []).includes(k); }
  // Tặng một món chế biến trong Kho hàng cho dân làng
  giftDish(v, k) {
    if (!v || !this.villagers.includes(v)) return { err: 'Không tìm thấy dân làng này.' };
    if (!GOODS[k] || !GOODS[k].dish) return { err: 'Chỉ tặng được món chế biến từ Xưởng.' };
    if ((this.goods[k] || 0) < 1) return { err: `Kho hàng đã hết ${GOODS[k].name}.` };
    if (v.state === 'sleep') return { err: `${v.name} đang ngủ, để sáng mai tặng nhé.` };
    if (this.giftedToday(v)) return { err: `Hôm nay ${v.name} đã nhận quà rồi. Sau 06:00 sáng mai hãy tặng tiếp nhé!` };
    this.goods[k]--; v.giftDay = this.giftDayKey();
    const fav = this.isFavorite(v, k), G = fav ? GIFT.fav : GIFT.normal;
    v.energy = Math.min(100, v.energy + G.energy);
    v.gladAmt = this.time < (v.gladUntil || 0) ? Math.min(25, (v.gladAmt || 0) + G.glad) : G.glad;
    v.gladUntil = this.time + EAGER_LEN;
    const xp = this.skilled(v.job) && !this.starving() ? G.xp : 0;
    if (xp) this.addXp(v, xp);
    if (fav) {
      v.eagerUntil = this.time + EAGER_LEN;
      [[-0.3, 2.2], [0.25, 2.5], [0, 2.85]].forEach(([dx, y]) => this.fx(v.x + dx, y, v.z, '💗', 'heart'));
      this.sfx('chime');
    } else { this.fx(v.x, 2.4, v.z, GOODS[k].icon + ' 😋'); this.sfx('pop'); }
    const warm = k === 'soup';
    if (warm) { v.warmUntil = this.time + SURV.warmLen; this.fx(v.x, 2.9, v.z, '🔥'); } // 🔥 Ấm áp 12 giờ
    this.stats.gifts = (this.stats.gifts || 0) + 1;
    return { fav, energy: G.energy, glad: G.glad, xp, warm };
  }

  // ---------- Nhật ký ----------
  note(text) {
    const h = this.hours(), hh = Math.floor(h), mm = Math.floor((h - hh) * 6) * 10;
    this.log.push({ d: this.day(), t: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, s: this.season(), text });
    if (this.log.length > 300) this.log.splice(0, this.log.length - 300);
    this.logN++;
  }
  rename(v, name) {
    name = String(name || '').replace(/[<>&"'`]/g, '').trim().slice(0, 24);
    if (!name) return false;
    if (v) { this.note(`✏️ ${v.name} đổi tên thành ${name}`); v.name = name; }
    else { this.note(`✏️ Làng được đặt tên mới: ${name}`); this.villageName = name; }
    return true;
  }

  // ---------- Thú cưng ----------
  buyPet(type) {
    if (!this.canAfford(PETS[type].cost)) return 'Không đủ xu!';
    if (!this.villagers.length) return 'Làng chưa có ai để nuôi thú cưng.';
    this.spend(PETS[type].cost);
    const owner = [...this.villagers].sort((a, b) => this.pets.filter(p => p.owner === a).length - this.pets.filter(p => p.owner === b).length || Math.random() - 0.5)[0];
    const p = this.spawnPet(type, owner);
    this.toast(`${PETS[type].icon} ${owner.name} vừa nhận nuôi một ${PETS[type].name.toLowerCase()}!`);
    this.fx(p.x, 1.5, p.z, '❤️');
    return null;
  }
  spawnPet(type, owner) {
    owner = owner || this.villagers[0];
    const g = makePet(type);
    const p = { type, g, owner, x: (owner ? owner.x : 1) + 1, z: (owner ? owner.z : 6) + 1, t: Math.random() * 10, state: 'walk' };
    g.position.set(p.x, 0, p.z);
    g.userData.pick = { kind: 'pet', ref: p };
    this.scene.add(g);
    this.pets.push(p);
    return p;
  }
  updatePets(dt) {
    for (const p of this.pets) {
      if (!p.owner || !this.villagers.includes(p.owner)) p.owner = this.villagers[0];
      const o = p.owner;
      if (!o) continue;
      p.t += dt;
      let tx, tz;
      const at = o.state === 'sleep' && o.sleepAt ? o.sleepAt : o.inside; // chủ đang ngủ / làm trong tiệm: chờ trước công trình
      if (at) { const e = this.edgePoint(at, p.x, p.z); tx = e.x; tz = e.z; }
      else { const a = o.g.rotation.y + (p.type === 'dog' ? 2.4 : -2.4); tx = o.x + Math.sin(a) * 1.1; tz = o.z + Math.cos(a) * 1.1; }
      const T = this.petOut(tx, tz, 0); tx = T.x; tz = T.z; // đích nằm trong công trình: lấy điểm sát tường
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), P = p.g.userData.parts;
      const moving = d > (p.type === 'cat' ? 1.0 : 0.5);
      if (moving) {
        const st = Math.min(d, Math.min(4.2, 1 + d * 1.4) * dt);
        p.x += dx / d * st; p.z += dz / d * st;
        // Không đi xuyên tường: đẩy ra mép vùng chiếm chỗ rồi trượt dọc tường vòng qua công trình
        const q = this.petOut(p.x, p.z, st, tx, tz); p.x = q.x; p.z = q.z;
        p.g.rotation.y = Math.atan2(q.hit ? q.dx : dx, q.hit ? q.dz : dz);
      }
      const k = Math.sin(p.t * 14);
      P.legs.forEach((l, i) => { l.rotation.x = moving ? k * (i % 2 ? 0.6 : -0.6) : 0; });
      P.tail.rotation.y = Math.sin(p.t * (p.type === 'dog' ? 12 : 2)) * (p.type === 'dog' ? 0.6 : 0.3);
      const sleepy = !moving && o.state === 'sleep';
      p.g.scale.y = sleepy ? 0.6 : 1;
      P.head.rotation.x = !moving && p.type === 'cat' && Math.sin(p.t * 0.3) > 0.6 ? 0.5 : 0;
      p.g.position.set(p.x, heightAt(p.x, p.z) + (moving ? Math.abs(k) * 0.04 : 0), p.z);
      p.state = sleepy ? 'nap' : moving ? 'walk' : 'idle';
    }
  }

  // Vùng chiếm chỗ của công trình với thú cưng: cùng quy tắc chặn với bộ tìm đường của dân làng (ruộng, công trình trên sông,
  // đồ không chặn đường thì đi qua được). Điểm nằm trong vùng thì đẩy ra cạnh gần nhất; st > 0: trượt thêm dọc tường về phía
  // góc gần đích để không đứng kẹt khi đích nằm ngay sau công trình. Trả về toạ độ mới và hướng trượt.
  petOut(x, z, st, tx = x, tz = z) {
    // Trượt về góc tường cho đường vòng ngắn hơn (tính theo cả vị trí hiện tại và đích), không đảo chiều khi đích nằm ngay sau công trình
    const corner = (p, t, c, s) => (Math.abs(p - (c - s)) + Math.abs(t - (c - s)) <= Math.abs(p - (c + s)) + Math.abs(t - (c + s)) ? -1 : 1);
    const R = this.petOutR || (this.petOutR = { x: 0, z: 0, hit: false, dx: 0, dz: 0 });
    R.x = x; R.z = z; R.hit = false; R.dx = 0; R.dz = 0;
    for (const b of this.buildings) {
      if (b.type === 'farm' || b.def.onRiver || b.def.noBlock || !b.def.size) continue;
      const s = b.def.size + 0.15, ex = R.x - b.x, ez = R.z - b.z;
      if (Math.abs(ex) >= s || Math.abs(ez) >= s) continue;
      R.hit = true;
      if (s - Math.abs(ex) < s - Math.abs(ez)) {
        R.x = b.x + (ex < 0 ? -s : s);
        const dir = corner(R.z, tz, b.z, s); R.z += dir * st; R.dx = 0; R.dz = dir;
      } else {
        R.z = b.z + (ez < 0 ? -s : s);
        const dir = corner(R.x, tx, b.x, s); R.x += dir * st; R.dx = dir; R.dz = 0;
      }
    }
    return R;
  }
  // ---------- Điểm làng đẹp ----------
  beauty() {
    const done = this.buildings.filter(b => b.done);
    const parts = [
      ['🌷 Đồ trang trí', done.reduce((s, b) => s + (b.def.decor || 0) * 4, 0)],
      ['🧱 Lối đá', Math.min(150, Math.floor(this.paths.size / 2))],
      ['🌼 Vườn hoa', Math.min(100, Math.floor(this.flowerTiles.size / 2))],
      ['🪴 Hiên nhà', done.filter(b => b.porch).length * 6],
      ['🎨 Màu mái riêng', new Set(done.filter(b => b.roofColor).map(b => b.roofColor)).size * 5],
      ['⭐ Nâng cấp', done.reduce((s, b) => s + (b.level - 1) * 8, 0)],
      ['🐾 Thú cưng', this.pets.length * 8],
      ['🎉 Lễ hội', (this.stats.festivals || 0) * 10],
      ['🌲 Mở rộng', this.expandLvl * 20],
      ['👥 Dân làng', this.villagers.length * 2],
      ['😊 Hạnh phúc', Math.floor(this.happiness() / 2)],
    ];
    return { parts, total: parts.reduce((s, [, v]) => s + v, 0) };
  }

  // ---------- Người đưa cơm ----------
  doCarry(v) {
    v.task = 'carry';
    if (v.meal && v.target && this.villagers.includes(v.target) && v.target.state !== 'sleep') return this.bringMeal(v, v.target, 0);
    const th = this.buildings[0];
    const hungry = this.villagers.filter(w => w !== v && w.job !== 'carry' && w.job !== 'child' && w.state !== 'sleep' && w.energy < 60 && !w.mealBy)
      .sort((a, b) => a.energy - b.energy);
    const w = hungry[0];
    if (!w) return this.wander(v);
    w.mealBy = v; v.target = w;
    if (v.meal) return this.bringMeal(v, w, 0);
    const p = this.edgePoint(th, v.x, v.z);
    this.walk(v, p.x, p.z, () => {
      if (this.res.food < 2) { w.mealBy = null; v.target = null; return; }
      this.res.food -= 2; v.meal = true;
      this.bringMeal(v, w, 0);
    });
  }
  bringMeal(v, w, tries) {
    this.walk(v, w.x + 0.6, w.z + 0.6, () => {
      if (!this.villagers.includes(w) || w.state === 'sleep') { w.mealBy = null; v.target = null; return; } // Thợ bánh trong tiệm: đưa cơm tới tận cửa
      if (Math.hypot(w.x - v.x, w.z - v.z) > 2.5 && tries < 4) return this.bringMeal(v, w, tries + 1);
      w.energy = 100; w.mealBy = null; v.meal = false; v.target = null;
      this.stats.meals = (this.stats.meals || 0) + 1;
      this.fx(w.x, 2.3, w.z, '🍱');
      this.face(v, w.x, w.z);
      this.work(v, 1.5, 'rest', null);
    });
  }

  // ---------- Câu cá ----------
  waterDist(x, z) { return Math.min(riverDist(x, z), Math.max(0, Math.hypot(x - POND.x, z - POND.z) - POND.r)); }
  fishSpot(b) {
    const pd = Math.hypot(b.x - POND.x, b.z - POND.z) - POND.r;
    if (pd <= riverDist(b.x, b.z)) {
      const a = Math.atan2(b.z - POND.z, b.x - POND.x) + (Math.random() - 0.5) * 0.8;
      return { x: POND.x + Math.cos(a) * (POND.r + 0.9), z: POND.z + Math.sin(a) * (POND.r + 0.9), wx: POND.x, wz: POND.z };
    }
    let q = RIVER[0], bd = Infinity;
    for (const r of RIVER) { const d = Math.hypot(r.x - b.x, r.z - b.z); if (d < bd) { bd = d; q = r; } }
    const j = (Math.random() - 0.5) * 3, dx = b.x - q.x, dz = b.z - q.z, l = Math.hypot(dx, dz) || 1;
    return { x: q.x + dx / l * 2.4 + j * dz / l, z: q.z + dz / l * 2.4 - j * dx / l, wx: q.x, wz: q.z };
  }
  doFish(v) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if (!b.done || b.type !== 'fishhut') continue;
      const d = (b.x - v.x) ** 2 + (b.z - v.z) ** 2;
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) return this.wander(v);
    v.task = 'fish';
    const sp = this.fishSpot(best);
    this.walk(v, sp.x, sp.z, () => {
      this.face(v, sp.wx, sp.wz);
      this.work(v, 8, 'fish', () => {
        const amt = this.luck(v, Math.round((4 + best.level - 1) * (this.buffOn() ? 1.2 : 1)));
        v.carry = { type: 'food', amount: amt };
        this.stats.fish++;
        this.fx(v.x, 2.2, v.z, `+${amt} 🐟`);
      });
    });
  }

  // ---------- Vườn cây ăn trái ----------
  updateOrchard(b, dt) {
    const se = this.season(), trees = b.model.userData.trees || [];
    const fruitTime = se === 1 || se === 2;
    if (fruitTime) b.prodT = (b.prodT || 0) + dt;
    const k = fruitTime ? Math.min(1, (b.prodT || 0) / 45) : 0;
    if (b.lastSeason !== se) {
      b.lastSeason = se;
      const col = ['#6fb04a', '#4f9a3e', '#d9883a', '#e8eef2'][se];
      for (const t of trees) { t.canopy.material = mat(col); t.canopy.visible = se !== 3 || true; t.blossoms.forEach(m => { m.visible = se === 0; }); }
    }
    for (const t of trees) t.fruits.forEach(m => { m.visible = fruitTime; m.scale.setScalar(0.3 + 0.9 * k); });
    if (fruitTime && b.prodT >= 45) {
      b.prodT = 0;
      const amt = Math.round((8 + 4 * (b.level - 1)) * (this.buffOn() ? 1.2 : 1));
      this.res.food = Math.min(this.cap(), this.res.food + amt);
      this.stats.fruit += amt;
      this.fx(b.x, 3.5, b.z, `+${amt} 🍎`);
      this.fly(b.x, 3, b.z, 'food', amt, '🍎');
    }
  }

  // ---------- Tâm trạng và lời thoại ----------
  mood(v) {
    let m = this.happiness();
    if (!v.home) m -= 15;
    if (this.hungry) m -= 20;
    if (this.fest) m += 15;
    if (this.weather === 'storm') m -= 10;
    if (this.time < (v.gladUntil || 0)) m += v.gladAmt || 0; // vừa được tặng món ăn
    return Math.max(0, Math.min(100, Math.round(m)));
  }
  moodIcon(m) { return m >= 75 ? '😄' : m >= 50 ? '🙂' : m >= 30 ? '😐' : '😟'; }
  lineFor(v) {
    const L = ['Hôm nay trời đẹp quá!', 'Làng mình ngày càng đông vui.', 'Chào bạn nhé!', 'Mình thích mùi gỗ thông.'];
    const J = {
      wood: ['Cây này chắc nặng lắm đây!', 'Rìu của mình vừa mài sắc.'], stone: ['Đá ở đây cứng thật.', 'Thêm một xe đá nữa thôi!'],
      farm: ['Rau năm nay mập ghê.', 'Nhớ tưới nước đều nha.'], build: ['Sắp xong rồi, ráng chút nữa!', 'Đo hai lần, cưa một lần.'],
      bake: ['Bánh mới ra lò thơm phức!', 'Hôm nay làm bánh mật ong.'], fish: ['Hôm nay cá cắn câu nhiều không ta?', 'Suỵt, đừng làm cá sợ.'],
      idle: ['Có việc gì cho mình làm không?', 'Mình đang đi dạo một chút.'],
    };
    const c = [...L.filter(x => this.weather === 'clear' || !x.startsWith('Hôm nay trời đẹp')), ...(J[v.job] || [])];
    const se = this.season();
    if (this.weather === 'rain' || this.weather === 'storm') c.push('Mưa rồi, ruộng sẽ tốt lắm.', 'Ướt hết cả áo rồi!');
    if (se === 3) c.push('Lạnh quá, mong mau tới mùa xuân.', 'Tuyết trắng đẹp ghê!');
    if (se === 2) c.push('Lá vàng đẹp quá!', 'Mùa thu là mùa thu hoạch!');
    if (se === 0) c.push('Hoa nở khắp nơi rồi!');
    if (this.sleepTime()) c.push('Buồn ngủ quá...', 'Sắp tới giờ về nhà rồi.');
    if (this.merchant) c.push('Thương nhân hôm nay có món gì hay nhỉ?');
    if (v.job === 'retired') return ['Hồi trẻ ta chặt cả trăm cây một ngày!', 'Nghỉ hưu sướng thật, ngày nào cũng đi dạo.', 'Bọn trẻ bây giờ giỏi giang quá.', 'Ta nhớ hồi làng mới có ba căn nhà...'][Math.floor(Math.random() * 4)];
    if (v.energy < 25 && v.job !== 'carry') return 'Đói bụng quá, ai mang cơm giúp với...';
    if (!v.home) return 'Ước gì mình có một căn nhà nhỏ...';
    if (this.hungry) return 'Bụng mình đói meo...';
    if (this.fest) return ['Lễ hội vui quá đi!', 'Nhảy nào mọi người ơi!'][Math.floor(Math.random() * 2)];
    return c[Math.floor(Math.random() * c.length)];
  }

  // ---------- Tiệm bánh ----------
  doBake(v) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if (!b.done || b.type !== 'bakery') continue;
      const d = (b.x - v.x) ** 2 + (b.z - v.z) ** 2;
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) return this.wander(v);
    v.task = 'bake';
    // Đi tới trước cửa tiệm, mở cửa, bước lên bậc thềm vào trong rồi đóng cửa (ẩn người); nướng bánh bên trong
    const p = this.doorSpot(best, (Math.random() - 0.5) * 0.4);
    this.walk(v, p.ox, p.oz, () => {
      if (!best.done || !this.buildings.includes(best) || v.job !== 'bake' || this.fest || this.sleepTime()) return;
      this.doorBegin(v, best, 'in', p, 'bake');
    });
  }
  // Một mẻ bánh trong tiệm (6 giây như cũ): ở lại bên trong qua nhiều mẻ, chỉ ra khi hết ca / đổi việc (decide)
  bakeRound(v, b) {
    v.task = 'bake';
    this.work(v, 6, 'bake', () => {
      if (this.res.food >= 15) {
        this.res.food -= 6;
        const c = Math.round(5 * (1 + 0.25 * (b.level - 1)) * (1 + this.sumLevels('watermill', 0.5, 0.25)));
        this.res.coins += c;
        this.stats.baked++;
        this.fx(b.x, 3.5, b.z, `+${c} 🪙`);
        this.fly(b.x, 3, b.z, 'coins', c);
      } else if (this.time - this.bakeWarn > 60) {
        this.bakeWarn = this.time;
        this.toast('🥖 Tiệm bánh cần ít nhất 15 lương thực trong kho để nướng bánh.');
      }
    });
  }
  wantBench(v) { return v.energy < VB.benchBelow && v.job !== 'child' && this.time >= (v.benchT || 0) && !!this.freeBench(v); }

  // ---------- Công trình ----------
  snap(type, x, z) {
    const n = DEFS[type].size;
    const s = v => (n % 2 ? Math.floor(v / 2) * 2 + 1 : Math.round(v / 2) * 2);
    return { x: s(x), z: s(z) };
  }
  cellsFor(type, cx, cz) {
    const n = DEFS[type].size, mx = (cx - n) / 2, mz = (cz - n) / 2, out = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push(`${mx + i},${mz + j}`);
    return out;
  }
  // Kiểm tra vị trí xây: lớp địa hình (terrain.js) trước, rồi các luật riêng của từng công trình
  checkPlace(type, cx, cz) {
    const def = DEFS[type], r = this.terrain.validate(def, cx, cz);
    if (!r.ok) return r;
    // Khoảng trống quanh đống lửa trại (vòng đá, băng ghế); cột đèn cách tâm lửa ít nhất 4 ô
    const fire = Math.hypot(cx - 1, cz - 9.5);
    if (fire < (def.lamp ? 4 : 3 + def.size * 0.9)) return { ok: false, reason: 'Quá sát đống lửa trại' };
    if (def.lamp && !this.nearPathOrHome(cx, cz)) return { ok: false, reason: 'Cột đèn chỉ đặt dọc lối đi hoặc cạnh hiên nhà' };
    if (this.legacyRules(type, cx, cz)) return r;
    if (def.onRiver) return { ok: false, reason: 'Cầu phải đặt giữa lòng sông, cách cầu khác ít nhất 6 ô' };
    if (def.near === 'water') return { ok: false, reason: 'Phải xây gần sông hoặc ao' };
    if (def.near === 'river') return { ok: false, reason: 'Phải xây sát bờ sông' };
    return { ok: false, reason: 'Quá sát bờ sông' };
  }
  nearPathOrHome(x, z) {
    for (let a = 0; a < 6.28; a += 0.785) for (const d of [1.5, 2.6]) { const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (this.terrain.at(px, pz) === 'path' || this.paths.has(`${Math.floor(px)},${Math.floor(pz)}`)) return true; }
    return this.buildings.some(b => (b.type === 'house' || b.type === 'townhall') && Math.abs(b.x - x) < b.def.size + 3 && Math.abs(b.z - z) < b.def.size + 3);
  }
  canPlace(type, cx, cz) { return this.checkPlace(type, cx, cz).ok; }
  legacyRules(type, cx, cz) {
    const h = DEFS[type].size;
    if (this.cellsFor(type, cx, cz).some(k => this.occupied.has(k))) return false;
    for (const [x, z] of [[cx - h, cz - h], [cx + h, cz - h], [cx - h, cz + h], [cx + h, cz + h]]) if (!this.inBuildArea(x, z)) return false;
    const nx = Math.max(cx - h, Math.min(POND.x, cx + h)), nz = Math.max(cz - h, Math.min(POND.z, cz + h));
    if (Math.hypot(nx - POND.x, nz - POND.z) < POND.r + 0.8) return false;
    if (this.world.rocks.some(r => Math.abs(r.x - cx) < h + 0.9 && Math.abs(r.z - cz) < h + 0.9)) return false;
    if (DEFS[type].onRiver) return riverDist(cx, cz) < 1.2 && !this.buildings.some(b => b.type === 'bridge' && Math.hypot(b.x - cx, b.z - cz) < 6) && Math.hypot(cx - BRIDGE.x, cz - BRIDGE.z) > 6;
    if (riverDist(cx, cz) < h * 1.42 + 1.9) return false;
    if (DEFS[type].near === 'water' && this.waterDist(cx, cz) > h + 4.5) return false;
    if (DEFS[type].near === 'river' && riverDist(cx, cz) > h + 4.5) return false;
    return true;
  }
  canAfford(cost) { return this.creative || Object.entries(cost).every(([k, v]) => this.res[k] >= v); }
  spend(cost) { if (this.creative) return; for (const [k, v] of Object.entries(cost)) this.res[k] -= v; }

  place(type, cx, cz, instant = false) {
    const def = DEFS[type];
    const b = { id: nextId++, type, def, x: cx, z: cz, done: false, progress: 0, builders: 0, bounce: 0, level: 1, smokeT: Math.random() * 3 };
    b.cells = this.cellsFor(type, cx, cz);
    b.cells.forEach(k => this.occupied.add(k));
    b.root = new THREE.Group(); b.root.position.set(cx, 0, cz);
    b.variant = this.buildings.filter(o => o.type === type).length;
    b.model = this.makeModel(type, b.variant);
    b.root.add(b.model);
    if (def.onRiver) {
      let i = 0, bd = Infinity;
      RIVER.forEach((r, k) => { const d = Math.hypot(r.x - cx, r.z - cz); if (d < bd) { bd = d; i = k; } });
      const a = RIVER[Math.max(0, i - 1)], c = RIVER[Math.min(RIVER.length - 1, i + 1)], l = Math.hypot(c.x - a.x, c.z - a.z);
      b.span = { tx: (c.x - a.x) / l, tz: (c.z - a.z) / l, nx: -(c.z - a.z) / l, nz: (c.x - a.x) / l };
      b.model.rotation.y = Math.atan2(b.span.nx, b.span.nz);
    }
    if (type === 'dock' || type === 'watermill') {
      let q = RIVER[0], bd = Infinity;
      for (const r of RIVER) { const d = Math.hypot(r.x - cx, r.z - cz); if (d < bd) { bd = d; q = r; } }
      b.model.rotation.y = Math.atan2(-(q.x - cx), -(q.z - cz));
    }
    b.root.userData.pick = { kind: 'building', ref: b };
    this.cozyDirty = true; this.auraVer++; this.shadowDirty();
    if (def.workshop) b.queue = [];
    if (type === 'farm') { b.farm = { growth: 0, farmers: new Set(), crop: 'cai', cur: null, cells: this.newCells(instant ? 'cai' : null, instant ? 0.3 : 0) }; this.syncField(b.farm); }
    this.scene.add(b.root);
    this.buildings.push(b);
    this.world.markDirty();
    if (type !== 'farm' && !def.onRiver && !def.noBlock) this.nav.rect(cx - def.size, cz - def.size, cx + def.size, cz + def.size, 1);
    if (type === 'fence') this.updateFences();
    this.clearTreesUnder(b);
    this.clearStumpsNear(b, instant);
    if (instant) this.complete(b, true);
    else if (this.creative) this.complete(b);
    else { b.model.scale.y = 0.05; b.scaffold = makeScaffold(def.size); b.root.add(b.scaffold); }
    return b;
  }
  makeModel(type, variant) {
    const m = this.assets ? this.assets.building(type, variant) : makeBuilding(type, variant);
    // Ruộng dùng hình ngoài vẫn cần chỗ cắm cây: lấy toạ độ ô trồng từ mô hình dựng sẵn
    if (type === 'farm' && !m.userData.slots) m.userData.slots = makeBuilding('farm').userData.slots;
    if (DEFS[type] && DEFS[type].workshop && !m.userData.smoke) m.userData.smoke = new THREE.Vector3(-1.15, 3.0, -0.75); // ống khói cho mô hình ngoài
    return m;
  }
  // Ảnh / mô hình ngoài vừa tải xong (hoặc đổi kiểu hình): thay vào công trình đang có (giữ hướng, cấp, cây trồng)
  refreshAssets() {
    for (const b of this.buildings) {
      // Đổi theo cả hai chiều: hình ngoài vừa tải xong, hoặc người chơi chuyển về mô hình 3D
      if (!!b.model.userData.custom === this.assets.customReady(b.type)) continue;
      const old = b.model, m = this.makeModel(b.type, b.variant || 0);
      m.rotation.y = old.rotation.y; m.scale.copy(old.scale); m.userData.pick = old.userData.pick;
      b.root.remove(old); b.root.add(m); b.model = m;
      if (b.plants) { old.remove(b.plants); m.add(b.plants); }
      if (b.porchG) { /* hiên nhà gắn vào root, giữ nguyên */ }
    }
    if (this.buildings.some(b => b.type === 'fence')) this.updateFences();
  }
  // Hàng rào tự nối: bật thanh ngang về phía hàng rào kề bên (cách 2 ô)
  updateFences() {
    const at = new Map(this.buildings.filter(b => b.type === 'fence').map(b => [`${b.x},${b.z}`, b]));
    for (const b of at.values()) {
      const R = b.model.userData.rails;
      if (!R) continue;
      const has = (dx, dz) => at.has(`${b.x + dx},${b.z + dz}`);
      const e = has(2, 0), w = has(-2, 0), n = has(0, -2), so = has(0, 2);
      const any = e || w || n || so;
      R.e.visible = e || !any; R.w.visible = w || !any; R.n.visible = n; R.s.visible = so;
    }
  }
  complete(b, silent) {
    b.done = true; b.progress = 1; b.model.scale.y = 1; this.cozyDirty = true; this.auraVer++; this.shadowDirty();
    if (b.scaffold) { b.root.remove(b.scaffold); b.scaffold = null; }
    this.ensureAnimals(b);
    if (b.span) this.nav.openBridge(b.x, b.z, b.span.tx, b.span.tz, b.span.nx, b.span.nz);
    if (b.type !== 'townhall' && !b.def.decor && !b.def.onRiver) this.world.connect(b.x, b.z, b.def.size, 0);
    if (!silent) { this.toast(`${b.def.icon} ${b.def.name} đã xây xong!`); b.bounce = 0.6; this.stats.built++; }
  }
  clearTreesUnder(b) {
    for (const t of this.world.cuttables) {
      if (t.state !== 'removed' && Math.abs(t.x - b.x) < b.def.size + 0.6 && Math.abs(t.z - b.z) < b.def.size + 0.6) {
        if (t.reserved) t.reserved = null;
        t.state = 'removed'; t.mesh.visible = t.stump.visible = false;
      }
    }
  }
  // Cây có nằm sát công trình nào (hoặc lửa trại trung tâm) không. Chỉ gọi khi đổi trạng thái, không gọi mỗi khung hình.
  treeNearBuilding(t) {
    if (treeNear(t, FIRE_ANCHOR.x, FIRE_ANCHOR.z, FIRE_ANCHOR.h)) return true;
    for (const b of this.buildings) if (clearsTrees(b.def) && treeNear(t, b.x, b.z, b.def.size)) return true;
    return false;
  }
  // Gốc cây bắt đầu thu nhỏ (dùng chung hình khối/vật liệu, không tạo mới)
  startClearing(t) {
    if (t.reserved) t.reserved = null;
    t.state = 'clearing'; t.t = 0;
    t.mesh.visible = false; t.mesh.rotation.z = 0; t.mesh.scale.setScalar(t.s);
    t.stump.visible = true; t.stump.scale.setScalar(t.s);
  }
  // Dọn hẳn: giữ nguyên vị trí trong mảng (bản lưu theo chỉ số), chỉ ẩn mesh
  dropTree(t) {
    if (t.reserved) t.reserved = null;
    t.state = 'removed'; t.t = 0;
    t.mesh.visible = t.stump.visible = false;
    t.mesh.scale.setScalar(t.s); t.stump.scale.setScalar(t.s);
  }
  // Công trình mới đặt gần gốc cây / cây non đang mọc lại: huỷ mọc lại, dọn sạch
  clearStumpsNear(b, instant) {
    if (!clearsTrees(b.def)) return;
    for (const t of this.world.cuttables) {
      if (t.state !== 'stump' && t.state !== 'growing') continue;
      if (!treeNear(t, b.x, b.z, b.def.size)) continue;
      if (instant) this.dropTree(t); else this.startClearing(t);
    }
  }
  // Khu xây dựng: làng chính hoặc một xóm đã mở
  inBuildArea(x, z) {
    if (Math.hypot(x, z) <= FR - 1) return true;
    for (const zn of ZONES) if (this.zones.has(zn.id) && Math.hypot(x - zn.x, z - zn.z) <= zn.r - 2) return true; // vùng đất đã mở
    return false;
  }
  zoneCozy() { return ZONE_COZY[Math.min(ZONE_COZY.length - 1, this.zones.size)]; } // Điểm Ấm cúng cần có (không bị trừ)
  rivals() { return RIVALS.slice(); } // các làng xa (tưởng tượng) để so điểm làng đẹp
  zoneCost() { const n = this.zones.size; return { coins: Math.round(400 * (1 + n * 0.5)), wood: 200 + n * 100, stone: 100 + n * 60 }; } // xu / gỗ / đá tăng dần theo số vùng đã mở
  unlockZone(id, silent) {
    const zn = ZONES.find(z => z.id === id);
    if (!zn || this.zones.has(id)) return 'Vùng đất này đã được mở.';
    if (!silent && !this.creative) {
      if (this.thLevel() < 2) return 'Cần Nhà Chung cấp 2 để mở vùng đất mới.';
      if (this.cozyInfo().total < this.zoneCozy()) return `Cần ${this.zoneCozy()} điểm Ấm cúng (làng đang có ${this.cozyInfo().total}).`;
      if (!this.canAfford(this.zoneCost())) return 'Không đủ tài nguyên để mở vùng đất mới!';
    }
    if (!silent) this.spend(this.zoneCost());
    const order = this.zones.size;
    this.zones.add(id); this.landLog.push(id);
    this.world.clearZone(zn); // dọn rừng giữa vùng thành bãi đất xây (rừng nền không lưu nên tải lại vẫn khớp)
    for (const r of this.world.unlockZone(zn, order)) this.nav.rock(r, 1);
    if (this.terrain) this.terrain.rebuild(); // cập nhật lớp địa hình: vùng mới được xây
    const sign = this.world.signs[ZONES.indexOf(zn)]; if (sign) sign.visible = false;
    // Đường nối từ làng chính (bắc qua cầu với Xóm Bắc)
    const dx = zn.x, dz = zn.z, l = Math.hypot(dx, dz);
    let sx = dx / l * (FR - 4), sz = dz / l * (FR - 4);
    if (id === 'north') { sx = BRIDGE.x - BRIDGE.nx * 3.6; sz = BRIDGE.z - BRIDGE.nz * 3.6; }
    const ex = zn.x - dx / l * (zn.r - 4), ez = zn.z - dz / l * (zn.r - 4);
    if (id !== 'south') this.world.clearAlong(this.world.drawPath(sx, sz, ex, ez), 3.4);
    this.world.drawPath(ex, ez, zn.x, zn.z);
    if (this.onExpand) this.onExpand();
    if (!silent) { this.toast(`${zn.icon} Đã mở ${zn.name}! Có thêm đất để xây nhà, ruộng và trang trí.`); this.sfx('chime'); }
    return null;
  }
  count(type) { return this.buildings.filter(b => b.done && b.type === type).length; }
  cap() { return 300 + this.sumLevels('storehouse', 200, 150) + this.festPerks().storage; }
  // Gom phần thưởng vĩnh viễn từ các lễ hội đã tổ chức (đọc từ bộ đếm, rẻ nên không cần bộ nhớ đệm)
  festPerks() {
    const n = this.stats.festivals || 0, out = { storage: 0, crops: [], blueprints: [] };
    for (let i = 0; i < n; i++) { const m = festMilestone(i); if (!m) break; out.storage += m.storage || 0; if (m.crop) out.crops.push(m.crop); if (m.blueprints) out.blueprints.push(...m.blueprints); }
    return out;
  }
  bedsOf(b) { return b.def.pop + (b.type === 'house' ? 2 : b.type === 'townhall' ? 3 : 0) * (b.level - 1) + (b.type === 'townhall' ? this.festBeds() : 0); }
  festBeds() { return FEST_YEAR_BEDS * (this.festYears || 0); } // chỗ ở vĩnh viễn từ Lễ hội các năm (đặt trong Nhà Chung)
  popCap() { return this.buildings.reduce((s, b) => s + (b.done && b.def.pop ? this.bedsOf(b) : 0), 0); }
  windBonus() { const w = this.buildings.filter(b => b.done && b.type === 'windmill'); return w.length ? 0.5 + 0.25 * (Math.max(...w.map(b => b.level)) - 1) : 0; }
  // ---------- Độ Ấm Cúng: tính lại khi cozyDirty, còn lại đọc từ bộ nhớ đệm ----------
  cozyInfo() {
    if (!this.cozyDirty && this._cozy) return this._cozy;
    this.cozyDirty = false;
    const decor = this.buildings.filter(b => b.done && b.def.cozyPoints);
    const total = decor.reduce((s, b) => s + b.def.cozyPoints, 0);
    const tier = COZY_TIERS.filter(t => total >= t.pts).length;
    const rest = decor.filter(d => d.def.zone.includes('rest')), farmD = decor.filter(d => d.def.zone.includes('farm'));
    const campN = rest.filter(d => rectDist(CAMP.x, CAMP.z, d) <= this.campR()).length, camp = restPct(campN); // sân lửa trại là đất đường đi nên tính tới mép món đồ
    const home = new Map(), farm = new Map();
    for (const h of this.buildings) {
      if (!h.def.pop) continue;
      const n = rest.filter(d => rectDist(h.x, h.z, d) <= COZY_R.rest).length;
      const nearCamp = Math.hypot(h.x - CAMP.x, h.z - CAMP.z) <= this.campR() + h.def.size; // nhà sát lửa trại hưởng luôn góc lửa trại
      home.set(h, { n, pct: Math.max(restPct(n), nearCamp ? camp : 0) });
    }
    for (const f of this.buildings) {
      if (f.type !== 'farm') continue;
      const near = farmD.filter(d => rectDist(d.x, d.z, f) <= COZY_R.farm), fences = near.filter(d => d.type === 'fence').length;
      const n = near.length - fences + Math.min(FENCE_FARM_MAX, fences); // hàng rào quá 2 đoạn không cộng thêm
      farm.set(f, { n, fences, pct: fertPct(n) });
    }
    return (this._cozy = { total, tier, floor: tier ? COZY_TIERS[tier - 1].floor : 0, next: COZY_TIERS[tier] || null, camp, campN, home, farm });
  }
  // ---------- Quà chào mừng quay lại (tính khi tải, tối thiểu 10 phút, tối đa 6 giờ) ----------
  offlineCalc(ms) {
    const min = Math.min(OFFLINE.maxMin, Math.floor((+ms || 0) / 60000));
    if (!(min >= OFFLINE.minMin)) return null;
    const h = min / 60, jc = j => this.villagers.filter(v => v.job === j).length;
    const workers = this.villagers.filter(v => this.skilled(v.job)).length;
    const gift = { mins: min, wood: Math.round(h * OFFLINE.wood * jc('wood')), stone: Math.round(h * OFFLINE.stone * jc('stone')), coins: Math.round(h * OFFLINE.coins * workers) };
    return gift.wood + gift.stone + gift.coins > 0 ? gift : null;
  }
  cleanGift(o) {
    if (!o || typeof o !== 'object') return null;
    const n = k => Math.max(0, Math.floor(+o[k] || 0)), g = { mins: Math.min(OFFLINE.maxMin, n('mins')), wood: n('wood'), stone: n('stone'), coins: n('coins') };
    return g.wood + g.stone + g.coins > 0 ? g : null;
  }
  // Nhận quà: gỗ / đá không vượt sức chứa kho
  claimOffline() {
    const o = this.offlineGift;
    if (!o) return null;
    const got = { wood: Math.max(0, Math.min(o.wood, this.cap() - this.res.wood)), stone: Math.max(0, Math.min(o.stone, this.cap() - this.res.stone)), coins: o.coins };
    this.res.wood += got.wood; this.res.stone += got.stone; this.res.coins += got.coins;
    this.offlineGift = null;
    this.note(`🎁 Nhận quà chào mừng quay lại: +${got.coins} xu, +${got.wood} gỗ, +${got.stone} đá`);
    this.sfx('chime');
    return got;
  }
  cozyFloor() { return this.cozyInfo().floor; }
  // ---------- Đoàn lữ hành ----------
  updateCaravan() {
    const h = this.hours(), d = this.day(), C = this.caravan;
    if (!C && d >= this.caravanDay && h >= CARAVAN.arrive && h < CARAVAN.leave - 1.5) this.spawnCaravan();
    else if (C && (d !== C.day || h >= CARAVAN.leave || h < CARAVAN.arrive - 0.5)) this.caravanLeave();
  }
  // Chỗ đặt xe ở rìa vùng xây dựng: ô 4x4 hợp lệ (không đè nhà, nước, đường, đá) gần mép
  caravanSpot() {
    const R = FR - 6, a0 = Math.random() * 6.28;
    for (let k = 0; k < 24; k++) for (const r of [R, R - 2, R - 4]) {
      const a = a0 + k * 0.26, p = this.snap('house', Math.cos(a) * r, Math.sin(a) * r);
      if (this.checkPlace('house', p.x, p.z).ok) return p;
    }
    return null;
  }
  makeOffers() {
    const jobs = ELITE_JOBS.slice().sort(() => Math.random() - 0.5).slice(0, 2), open = DISHES.filter(r => this.recipeOpen(r)), pool = open.length ? open : ['soup', 'bakedpotato'];
    return jobs.map(job => {
      const stars = Math.random() < 0.35 ? 3 : 2, dishes = {};
      for (let i = 0; i < stars; i++) { const k = pool[Math.floor(Math.random() * pool.length)]; dishes[k] = (dishes[k] || 0) + 1; } // 2★: 2 món · 3★: 3 món
      return { job, stars, coins: 150 + (stars - 2) * 70 + Math.round(Math.random() * 3) * 10, dishes, taken: false };
    });
  }
  spawnCaravan(opt) {
    const d = this.day(), p = opt ? { x: opt.x, z: opt.z } : this.caravanSpot();
    if (!opt && !p) { this.caravanDay = d + 1; return; } // không còn chỗ trống ở rìa làng: hẹn hôm sau
    if (opt && (opt.day !== d || this.hours() >= CARAVAN.leave)) return; // bản lưu của ngày khác: đoàn đã đi
    const g = this.caravanG || (this.caravanG = makeCaravan()); // dựng một lần, các lần sau dùng lại
    g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(-p.x, -p.z); // quay mặt vào làng
    const C = { g, x: p.x, z: p.z, day: d, offers: opt ? opt.offers : this.makeOffers(), hired: opt ? !!opt.hired : false, def: { size: 2, name: 'Đoàn lữ hành' } };
    C.cells = this.cellsFor('house', p.x, p.z).filter(k => !this.occupied.has(k)); C.cells.forEach(k => this.occupied.add(k)); // giữ chỗ, không cho xây đè
    g.userData.pick = { kind: 'caravan', ref: C };
    this.scene.add(g);
    this.caravan = C;
    if (!opt) this.alert('caravan', '🏕️ Đoàn lữ hành ghé làng! Có người tài giỏi muốn ở lại. Bấm vào lều để chiêu mộ (đoàn rời đi lúc hoàng hôn).');
  }
  caravanLeave() {
    const C = this.caravan; if (!C) return;
    this.scene.remove(C.g); C.cells.forEach(k => this.occupied.delete(k));
    this.caravan = null;
    this.caravanDay = this.day() + CARAVAN.gap[0] + (Math.random() < 0.5 ? 0 : CARAVAN.gap[1] - CARAVAN.gap[0]);
    this.toast(C.hired ? '🏕️ Đoàn lữ hành đã lên đường, để lại một người bạn mới cho làng.' : '🏕️ Đoàn lữ hành nhẹ nhàng rời làng khi trời tối. Họ sẽ quay lại sau vài ngày.');
  }
  freeBeds() { return Math.max(0, this.popCap() - this.villagers.length); }
  canHire(o) {
    if (!this.caravan || this.caravan.hired || !o || o.taken) return 'Đoàn đã có người theo về làng rồi.';
    if (this.freeBeds() < 1) return 'Làng không còn chỗ ở trống. Xây thêm nhà hoặc nhận chỗ ở từ Lễ hội.';
    if (!this.creative && (this.res.coins < o.coins || Object.entries(o.dishes).some(([k, n]) => (this.goods[k] || 0) < n))) return 'Chưa đủ xu hoặc món ăn để mời người này.';
    return null;
  }
  hireElite(i) {
    const C = this.caravan, o = C && C.offers[i], err = this.canHire(o);
    if (err) return err;
    if (!this.creative) { this.res.coins -= o.coins; for (const [k, n] of Object.entries(o.dishes)) this.goods[k] -= n; }
    const job = this.jobCount(o.job) < this.jobLimit(o.job) ? o.job : 'idle';
    const v = this.spawnVillager(C.x + 1.5, C.z + 1.5, job);
    v.xp[o.job] = SKILL[o.stars - 1]; v.elite = true; this.dress(v);
    o.taken = true; C.hired = true;
    this.fx(v.x, 2.6, v.z, `⭐ Tinh anh ${'★'.repeat(o.stars)}`); this.sfx('chime');
    this.toast(`🏕️ ${v.name} (${JOBS[o.job].name} ${'★'.repeat(o.stars)}, Tinh anh) theo đoàn lữ hành về làng${job === 'idle' ? ' — nghề đã đủ suất, đang chờ giao việc' : ''}.`);
    return null;
  }
  // ---------- Mưa sao băng & Mảnh Sao Băng ----------
  meteorOn() { const h = this.hours(); return this.meteorDay === this.day() && (h >= METEOR.start || h < 5); }
  updateMeteor() {
    const h = this.hours(), d = this.day();
    if (h >= METEOR.start && this.meteorRollDay !== d) {
      this.meteorRollDay = d;
      if (this.weather === 'clear' && Math.random() < METEOR.chance) this.startMeteor();
    }
    // Hết hạn: tới 10:00 sáng hôm sau thì tinh thể tan vào nắng sớm
    let gone = 0;
    for (const o of this.shards.slice()) if (d > o.day + 1 || (d === o.day + 1 && h >= METEOR.keepUntil && h < METEOR.start)) { this.removeShard(o); gone++; }
    if (gone) this.note(`✨ ${gone} Mảnh Sao Băng chưa nhặt đã tan vào nắng sớm.`);
  }
  // Ô đất trống hợp lệ trong vùng xây: không đè nhà, đường, nước, đá, cây; cách lửa trại và tinh thể khác
  shardSpot() {
    for (let k = 0; k < 60; k++) {
      const a = Math.random() * 6.28, r = 6 + Math.random() * (FR - 12), x = Math.floor(Math.cos(a) * r) + 0.5, z = Math.floor(Math.sin(a) * r) + 0.5;
      if (!this.inBuildArea(x, z) || Math.hypot(x - CAMP.x, z - CAMP.z) < 4) continue;
      if (!this.terrain.validate({ foot: [1, 1], allowedTerrain: ['grass'] }, x, z).ok) continue;
      if (this.buildings.some(b => rectDist(x, z, b) < 1)) continue;
      if (this.world.cuttables.some(t => t.state !== 'removed' && Math.hypot(t.x - x, t.z - z) < 1.6)) continue;
      if (this.shards.some(o => Math.hypot(o.x - x, o.z - z) < 3)) continue;
      return { x, z };
    }
    return null;
  }
  startMeteor() {
    this.meteorDay = this.day();
    const n = 3 + (Math.random() < 0.5 ? 1 : 0);
    let dropped = 0;
    for (let i = 0; i < n && this.shards.length < MAX_SHARDS; i++) { const p = this.shardSpot(); if (p) { this.dropShard(p.x, p.z, i % 2 === 1, this.day(), false, i * 2.5); dropped++; } }
    this.alert('meteor', `🌠 Mưa sao băng! ${dropped} Mảnh Sao Băng đang rơi xuống làng. Chạm để nhặt trước 10 giờ sáng mai.`);
  }
  // Tinh thể dùng bể cố định tối đa 4 mesh (geometry / material dùng chung), chỉ ẩn / hiện
  dropShard(x, z, blue, day, landed, delay = 0) {
    if (this.shards.length >= MAX_SHARDS) return null;
    let m = this.shardPool.find(p => !p.userData.used);
    if (!m) { m = makeShard(false); m.userData.pick = { kind: 'shard', ref: null }; this.scene.add(m); this.shardPool.push(m); }
    m.material = shardMat(blue); // vật liệu dùng chung theo màu (mat() có bộ đệm)
    m.userData.used = true; m.visible = true;
    const o = { x, z, blue, day, m, t: landed ? 99 : -delay, ph: Math.random() * 6 };
    m.userData.pick.ref = o;
    m.position.set(x, landed ? 0.5 : 14, z);
    this.shards.push(o);
    return o;
  }
  removeShard(o) {
    const i = this.shards.indexOf(o); if (i >= 0) this.shards.splice(i, 1);
    o.m.visible = false; o.m.userData.used = false; o.m.userData.pick.ref = null;
  }
  pickShard(o) {
    if (!o || !this.shards.includes(o) || o.t < METEOR.fallLen) return false; // chưa chạm đất
    this.removeShard(o);
    this.res.shards = (this.res.shards || 0) + 1; this.stats.shards = (this.stats.shards || 0) + 1;
    this.fx(o.x, 1.6, o.z, '+1 🌠'); this.sfx('chime');
    this.toast(`🌠 Nhặt được 1 Mảnh Sao Băng (đang có ${this.res.shards}).`);
    return true;
  }
  pickShardNear(x, z, r = 1.4) {
    let best = null, bd = r;
    for (const o of this.shards) { const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; best = o; } }
    return best ? this.pickShard(best) : false;
  }
  updateShards(dt) {
    for (const o of this.shards) {
      o.t += dt;
      const m = o.m;
      if (o.t < 0) { m.visible = false; continue; } // chờ tới lượt rơi
      m.visible = true;
      if (o.t < METEOR.fallLen) { const k = o.t / METEOR.fallLen; m.position.set(o.x + (1 - k) * 3, 14 - 13.5 * k * k, o.z - (1 - k) * 2); }
      else m.position.set(o.x, 0.5 + Math.sin(this.time * 2 + o.ph) * 0.08, o.z);
      m.rotation.y += dt * 1.2;
    }
  }
  // Chúc phúc thăng cấp: +1★ cho nghề hiện tại, giá tăng theo số sao
  blessCost(v) { const s = this.skill(v); return this.skilled(v.job) && s < 5 ? BLESS_COST[s] : 0; }
  bless(v) {
    if (!v || !this.villagers.includes(v)) return 'Không tìm thấy dân làng này.';
    if (!this.skilled(v.job)) return 'Hãy giao nghề cho người này trước khi chúc phúc.';
    const s = this.skill(v);
    if (s >= 5) return `${v.name} đã đạt 5★ nghề ${JOBS[v.job].name}.`;
    const c = BLESS_COST[s];
    if ((this.res.shards || 0) < c) return `Cần ${c} Mảnh Sao Băng để chúc phúc lên ${s + 1}★.`;
    this.res.shards -= c;
    v.xp[v.job] = Math.max(v.xp[v.job] || 0, SKILL[s]);
    this.dress(v);
    if (s + 1 >= 5 && CODEX_JOBS.includes(v.job)) this.discover('j:' + v.job);
    [[-0.3, 2.3], [0.3, 2.5], [0, 2.9]].forEach(([dx, y]) => this.fx(v.x + dx, y, v.z, '✨'));
    this.sfx('chime');
    this.toast(`🌠 ${v.name} được chúc phúc: lên ${'★'.repeat(s + 1)} nghề ${JOBS[v.job].name} (−${c} Mảnh Sao Băng).`);
    return null;
  }

  // ---------- Đột biến & Sổ tay ----------
  specialOk(b, k) {
    const c = SPECIAL[k] && SPECIAL[k].cond, se = this.season();
    return c === 'spring' ? se === 0 : c === 'summer' ? se === 1 : c === 'autumn' ? se === 2 : c === 'lamp' ? this.farmAura(b).lamp : c === 'scarecrow' ? this.farmAura(b).guard : false;
  }
  rollRarity(b, c) {
    if (this.specialOk(b, c.k) && Math.random() < SPECIAL_CHANCE) { c.sp = true; c.gold = false; }
    else if (Math.random() < GOLDEN_CHANCE) c.gold = true;
  }
  // Danh sách mục Sổ tay theo nhóm (khoá ổn định để lưu)
  codexKeys(group) {
    if (group === 'crops') return CROP_IDS.flatMap(k => [0, 1, 2].map(t => `c:${k}:${t}`));
    if (group === 'dishes') return DISHES.map(d => 'd:' + d);
    return CODEX_JOBS.map(j => 'j:' + j);
  }
  codexLabel(key) {
    const [t, a, b] = key.split(':');
    if (t === 'c' && CROPS[a] && ['0', '1', '2'].includes(b)) return b === '2' ? SPECIAL[a].name : b === '1' ? `${CROPS[a].name} Vàng` : CROPS[a].name;
    if (t === 'd' && RECIPES[a]) return RECIPES[a].name;
    if (t === 'j' && CODEX_JOBS.includes(a)) return `${JOBS[a].name} 5★`;
    return null;
  }
  codexCount(group) { return this.codexKeys(group).filter(k => this.codex[k]).length; }
  codexDone(group) { const d = this.cxDone || this.codexRefresh(); return d[group]; }
  codexRefresh() { return (this.cxDone = { crops: this.codexCount('crops') === 15, dishes: this.codexCount('dishes') === DISHES.length, jobs: this.codexCount('jobs') === CODEX_JOBS.length }); }
  discover(key, silent) {
    if (this.codex[key] || !this.codexLabel(key)) return false;
    const group = key[0] === 'c' ? 'crops' : key[0] === 'd' ? 'dishes' : 'jobs', was = this.codexDone(group);
    this.codex[key] = this.day(); this.codexN++; this.codexRefresh();
    if (silent) return true;
    this.note(`📔 Sổ tay ghi nhận: ${this.codexLabel(key)} (${CODEX_PERKS[group].name} ${this.codexCount(group)}/${this.codexKeys(group).length})`);
    if (!was && this.codexDone(group)) { const P = CODEX_PERKS[group]; this.note(`🏅 Hoàn thành Sổ tay ${P.name}: ${P.text} vĩnh viễn!`); this.sfx('chime'); }
    return true;
  }
  // Bản lưu cũ: ghi nhận lặng lẽ những gì làng đã làm được (nông sản thường đã thu, món đang có trong kho, nghề đã 5★)
  codexBackfill() {
    for (const k of CROP_IDS) if ((this.stats['harv_' + k] || 0) > 0) this.discover(`c:${k}:0`, true);
    for (const d of DISHES) if ((this.goods[d] || 0) > 0) this.discover('d:' + d, true);
    for (const v of this.villagers) for (const j of CODEX_JOBS) if (((v.xp && v.xp[j]) || 0) >= SKILL[4]) this.discover('j:' + j, true);
    this.codexN = 0;
  }
  homeLvRest(h) { return h && h.type === 'house' ? HOUSE_REST * ((h.level || 1) - 1) : 0; } // cấp Nhà ở: hồi sức khi ngủ
  restOf(h) { const o = h && this.cozyInfo().home.get(h); return o ? o.pct : 0; }
  fertileOf(b) { const o = this.cozyInfo().farm.get(b); return o ? o.pct : 0; }
  // Xem trước khi đặt đồ trang trí: các ruộng / nhà / lửa trại nằm trong tầm tác dụng (không đổi trạng thái game)
  cozyAura(type, x, z) {
    const d = DEFS[type];
    if (!d || !d.cozyPoints) return null;
    const out = { pts: d.cozyPoints, rest: d.zone.includes('rest'), farm: d.zone.includes('farm'), farms: [], homes: [], camp: false };
    if (out.rest) {
      const me = { x, z, def: d };
      out.camp = rectDist(CAMP.x, CAMP.z, me) <= this.campR();
      out.homes = this.buildings.filter(h => h.def.pop && rectDist(h.x, h.z, me) <= COZY_R.rest);
    }
    if (out.farm) out.farms = this.buildings.filter(f => f.type === 'farm' && rectDist(x, z, f) <= COZY_R.farm);
    if (type === 'fence') out.fenceFull = out.farms.filter(f => { const o = this.cozyInfo().farm.get(f); return o && o.fences >= FENCE_FARM_MAX; }).length;
    return out;
  }
  happiness() {
    let h = 50;
    for (const b of this.buildings) if (b.done && b.def.decor) h += b.def.decor;
    h = Math.min(100, h);
    if (this.time < this.festUntil) h += 20;
    if (this.time < (this.celebUntil || 0)) h += CELEB_HAPPY; // ăn mừng Lễ hội
    h += 3 * this.pets.length;
    if (this.time < this.wedUntil) h += 5;
    h += 2 * this.villagers.filter(v => v.job === 'retired').length;
    if (this.rainbowT > 0) h += 5;
    if (this.time < this.cheerUntil) h += this.cheerAmt;
    h += Math.min(10, Math.floor(this.flowerTiles.size / 10));
    h = Math.min(100, h);
    if (this.hungry) h -= 25;
    return Math.max(0, this.cozyFloor(), h);
  }
  workMul() { return 0.75 + this.happiness() / 200; }
  dropoff(type, x, z) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if (!b.done || !b.def.dropoff || !b.def.dropoff.includes(type)) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  edgePoint(b, x, z) {
    const h = b.def.size + 0.4;
    if (Math.abs(x - b.x) < h && Math.abs(z - b.z) < h) return { x: b.x, z: b.z + h };
    return { x: Math.max(b.x - h, Math.min(b.x + h, x)), z: Math.max(b.z - h, Math.min(b.z + h, z)) };
  }
  deposit(c) {
    const cap = this.cap(), before = this.res[c.type];
    this.res[c.type] = Math.min(cap, before + c.amount);
    if (c.type === 'wood') this.stats.wood += c.amount;
    if (c.type === 'stone') this.stats.stone += c.amount;
    if (before + c.amount > cap && this.time - this.fullWarn > 30) {
      this.fullWarn = this.time;
      this.toast(`📦 Kho ${RES_NAME[c.type].toLowerCase()} đã đầy! Hãy xây thêm Nhà Kho.`);
    }
  }
  isFair() { return this.day() % 7 === 0; }
  price(type) { return Math.round(this.prices[type] * (this.isFair() ? 1.5 : 1)); }
  buyPrice(type) { return Math.ceil(this.prices[type] * 1.6); }
  sell(type) {
    if (!this.count('market') || this.res[type] < 10) return;
    this.res[type] -= 10; this.res.coins += this.price(type);
  }
  buy(type) {
    if (!this.count('market') || this.res.coins < this.buyPrice(type) || this.res[type] + 10 > this.cap()) return;
    this.res.coins -= this.buyPrice(type); this.res[type] += 10;
  }
  setFair(on) {
    if (this.fairG) { this.scene.remove(this.fairG); this.fairG = null; }
    if (!on) return;
    const g = new THREE.Group();
    for (const [x, z, r] of [[-4, 9, 0.4], [6, 9, -0.4], [1, 13, 0], [-3, 14, 0.8]]) {
      if (this.occupied.has(`${Math.floor(x / 2)},${Math.floor(z / 2)}`)) continue;
      const st = makeBuilding('market', 0); st.position.set(x, 0, z); st.rotation.y = r + Math.PI; st.scale.setScalar(0.75);
      g.add(st);
    }
    this.scene.add(g); this.fairG = g;
  }
  snapYear() {
    return { stats: { ...this.stats }, pop: this.villagers.length, built: this.buildings.filter(b => b.done).length, ach: Object.keys(this.ach).length, beauty: this.beauty().total, coins: Math.floor(this.res.coins) };
  }
  // Dụng cụ cầm tay: 3★ thép sáng, 5★ vàng ròng
  toolTier(v) { const s = this.skill(v), t = s >= 5 ? 2 : s >= 3 ? 1 : 0; return v.elite ? Math.max(1, t) : t; } // Tinh anh: cầm sẵn dụng cụ thép
  dress(v) { v.toolTier = this.toolTier(v); dressVillager(v.g, v.job, v.toolTier); applyOutfit(v.g, v.outfit); }
  setOutfit(v, key, val) {
    if (!this.canAfford({ coins: 10 })) return 'Cần 10 xu để đổi trang phục.';
    this.spend({ coins: 10 });
    v.outfit = { ...(v.outfit || {}), [key]: val };
    this.dress(v);
    return null;
  }
  stroll(v) {
    v.task = 'stroll';
    const th = this.buildings[0], a = Math.random() * 6.28, r = 3 + Math.random() * 5;
    this.walk(v, th.x + Math.cos(a) * r, th.z + 4 + Math.sin(a) * r, () => this.work(v, 6 + Math.random() * 5, 'rest', null));
  }
  ageUp() {
    for (const v of this.villagers) {
      if (v.child) continue;
      v.age = (v.age || 30) + 1;
      if (v.age >= 60 && v.job !== 'retired') {
        this.release(v); v.meal = false; v.job = 'retired'; v.state = 'think'; v.then = null; this.dress(v);
        this.toast(`🧓 ${v.name} tròn ${v.age} tuổi và nghỉ hưu. Cảm ơn bao năm cống hiến! (+2 hạnh phúc)`);
      }
    }
  }
  fogAmount() {
    if (!this.fogDay) return 0;
    const h = this.hours(), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    return sm(4.8, 6.2, h) * (1 - sm(7.8, 9.3, h));
  }
  yearEnd() {
    this.ageUp();
    const a = this.yearSnap || { stats: {}, pop: 4, built: 3, ach: 0, beauty: 0, coins: 120 }, b = this.snapYear(), d = k => (b.stats[k] || 0) - (a.stats[k] || 0);
    const year = Math.floor((this.day() - 2) / 12) + 1;
    const rows = [
      ['🪵', 'Gỗ thu được', d('wood')], ['🪨', 'Đá thu được', d('stone')], ['🥕', 'Vụ rau', d('harvests')], ['🐟', 'Mẻ cá', d('fish')],
      ['🥖', 'Mẻ bánh', d('baked')], ['🏗️', 'Công trình mới', b.built - a.built], ['👥', 'Dân số', `${a.pop} → ${b.pop}`],
      ['💍', 'Đám cưới', d('weddings')], ['👶', 'Em bé', d('babies')], ['🎉', 'Lễ hội', d('festivals')], ['🏆', 'Thành tựu mới', b.ach - a.ach], ['🏅', 'Điểm làng đẹp', `${a.beauty} → ${b.beauty}`],
    ];
    const titles = [
      [d('wood') + d('stone') > 1500, '🪓 Làng cần cù nhất vùng'], [d('weddings') + d('babies') >= 3, '💕 Làng ấm áp tình thân'],
      [b.beauty - a.beauty >= 80, '🌷 Làng đổi mới rực rỡ'], [d('festivals') >= 3, '🎉 Làng mê lễ hội'], [b.pop - a.pop >= 6, '🏘️ Làng lớn nhanh như thổi'],
    ];
    const title = (titles.find(t => t[0]) || [0, '🌱 Một năm bình yên'])[1];
    this.summary = { year, rows, title };
    this.showSummary = true;
    this.yearSnap = b;
    this.toast(`📜 Năm ${year} khép lại: ${title}!`);
    this.sfx('chime');
  }
  onNewDay() {
    if (this.survival && this.fireLit) { const c = { wood: SURV.fireDaily }; if (this.canAfford(c)) { this.spend(c); this.note(`🪵 Lửa trại đốt ${SURV.fireDaily} gỗ cho một ngày ấm áp.`); } else this.putOutFire('wood'); }
    if (this.regrowN) { this.note(`🌲 ${this.regrowN} cây trong rừng đã mọc lại.`); this.regrowN = 0; }
    this.fogDay = Math.random() < 0.2;
    if (this.fogDay) this.note('🌫️ Sáng nay làng chìm trong sương mù.');
    if (this.day() > 1 && (this.day() - 1) % 12 === 0) this.yearEnd();
    this.prevPrices = { ...this.prices };
    for (const k of Object.keys(PRICES)) {
      const v = this.prices[k] * (0.8 + Math.random() * 0.4);
      this.prices[k] = Math.max(Math.round(PRICES[k] * 0.5), Math.min(Math.round(PRICES[k] * 1.8), Math.round(v)));
    }
    this.setFair(this.isFair());
    if (this.isFair()) { this.toast('🎪 Hôm nay là chợ phiên! Giá bán ở Sạp Chợ tăng 50%.'); this.sfx('chime'); }
    // trẻ em lớn lên
    for (const v of this.villagers) {
      if (v.child && this.day() - v.child >= 2) {
        v.child = null; v.job = 'idle'; v.name = v.name.replace(/^Bé /, ''); v.g.scale.setScalar(1);
        v.age = 16; this.dress(v); v.state = 'think';
        this.toast(`🎂 ${v.name} đã lớn và có thể đi làm!`);
      }
    }
    // em bé ra đời
    for (const a of this.villagers) {
      if (!a.spouse || a.child) continue;
      const b = this.villagers.find(o => o.id === a.spouse);
      if (!b || a.id > b.id) continue;
      if (this.villagers.length < this.popCap() && this.res.food >= 40 && Math.random() < 0.35) {
        const home = a.home || this.buildings[0];
        const kid = this.spawnVillager(home.x, home.z + home.def.size + 0.5, 'child');
        kid.name = 'Bé ' + kid.name; kid.child = this.day(); kid.g.scale.setScalar(0.65);
        kid.friends[a.id] = kid.friends[b.id] = 100; a.friends[kid.id] = b.friends[kid.id] = 100;
        this.stats.babies++;
        this.toast(`👶 ${kid.name} chào đời, con của ${a.name} và ${b.name}!`);
        this.fx(kid.x, 2, kid.z, '👶');
      }
    }
  }

  // ---------- Dân làng ----------
  spawnVillager(x, z, job = 'idle') {
    const g = makeVillager();
    dressVillager(g, job);
    g.position.set(x, 0, z);
    this.scene.add(g);
    const i = this.nameIdx++;
    const name = NAMES[i % NAMES.length] + (i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : '');
    const v = { id: nextId++, name, job, g, x, z, xp: {}, friends: {}, energy: 100, age: job === 'child' ? 0 : 18 + Math.floor(Math.random() * 40), outfit: null, state: 'think', t: Math.random() * 10, carry: null, anim: 'rest', then: null };
    g.userData.pick = { kind: 'villager', ref: v };
    this.villagers.push(v);
    return v;
  }
  jobLimit(job) {
    if (job === 'wood') return 2 + this.sumLevels('lumber', 3, 2);
    if (job === 'stone') return this.sumLevels('quarry', 3, 2);
    if (job === 'farm') return this.sumLevels('farm', 2, 1);
    if (job === 'bake') return this.sumLevels('bakery', 2, 1);
    if (job === 'fish') return this.sumLevels('fishhut', 2, 1);
    if (job === 'carry') return this.thLevel();
    if (job === 'herd') return this.thLevel() + this.sumLevels('sheepfold', 2, 0);
    return Infinity;
  }
  jobCount(job) { return this.villagers.filter(v => v.job === job).length; }
  setJob(v, job) {
    if (job === v.job) return true;
    if (v.job === 'child' || job === 'child' || v.job === 'retired' || job === 'retired') return false;
    if (this.jobCount(job) >= this.jobLimit(job)) return false;
    this.release(v);
    v.meal = false;
    v.job = job; v.state = 'think'; v.then = null;
    if (job !== 'idle') this.stats.assigned = (this.stats.assigned || 0) + 1;
    this.dress(v);
    return true;
  }
  assign(job, delta) {
    if (delta > 0) {
      const v = this.villagers.find(o => o.job === 'idle');
      return v ? this.setJob(v, job) : false;
    }
    const list = this.villagers.filter(o => o.job === job);
    const v = list.find(o => !o.carry) || list[0];
    return v ? this.setJob(v, 'idle') : false;
  }
  // ---- Chở hàng: lương thực về nhà; gỗ/đá gửi lán trước, rồi chở cả xe về Nhà Kho/Nhà Chung ----
  nearest(list, x, z) { let best = null, bd = Infinity; for (const b of list) { const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; best = b; } } return best; }
  dropTarget(v) {
    const c = v.carry, done = this.buildings.filter(b => b.done);
    if (c.type === 'crop' || c.type === 'wool') return this.nearest(done.filter(b => b.type === 'storehouse' || b.type === 'townhall' || b.type === 'windmill'), v.x, v.z);
    if (c.type === 'food') return v.home && v.home.done ? v.home : this.nearest(done.filter(b => b.def.pop), v.x, v.z);
    if (c.stage !== 'haul') {
      const camp = this.nearest(done.filter(b => b.type === (c.type === 'wood' ? 'lumber' : 'quarry')), v.x, v.z);
      if (camp) return camp;
    }
    return this.nearest(done.filter(b => b.type === 'storehouse' || b.type === 'townhall'), v.x, v.z);
  }
  unload(v, d) {
    const c = v.carry; v.carry = null;
    if (!c) return;
    if (c.type === 'crop' || c.type === 'wool') {
      const got = this.addGoods(c.good, c.amount, d.x, 3.2, d.z);
      if (got) this.fx(d.x, 3.4, d.z, `+${got} ${GOODS[c.good].icon}`);
      return;
    }
    const icon = ICON[c.type];
    if (c.type !== 'food' && c.stage !== 'haul' && (d.type === 'lumber' || d.type === 'quarry')) {
      d.stock = (d.stock || 0) + c.amount;
      this.updateStock(d);
      this.fx(d.x, 2.6, d.z, `+${c.amount} ${icon}`);
      if (d.stock >= 10 && !d.hauler) {
        const amt = Math.min(12, d.stock);
        d.stock -= amt; this.updateStock(d); d.hauler = v;
        v.carry = { type: c.type, amount: amt, stage: 'haul', from: d };
      }
      return;
    }
    if (c.from && c.from.hauler === v) c.from.hauler = null;
    this.deposit(c);
    this.fx(d.x, d.type === 'townhall' ? 4.5 : 3.4, d.z, `+${c.amount} ${icon}`);
    this.fly(d.x, 3, d.z, c.type, c.amount);
  }
  // Đống gỗ / đá chờ chở ở góc lán
  updateStock(b) {
    if (!b.stockG) { b.stockG = new THREE.Group(); b.stockG.position.set(b.def.size - 0.7, 0, b.def.size - 0.5); b.root.add(b.stockG); }
    b.stockG.clear();
    const n = Math.min(12, Math.ceil((b.stock || 0) / 4));
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 4), col = i % 4;
      if (b.type === 'lumber') { const l = box(0.9, 0.2, 0.2, '#7a5232', 0, 0.12 + row * 0.2, -col * 0.22 + row * 0.11); b.stockG.add(l); }
      else b.stockG.add(ball(0.17, 0, row % 2 ? '#a3a29b' : '#8f8e88', (col - 1.5) * 0.3 * 0.7, 0.14 + row * 0.24, -col * 0.12));
    }
  }
  release(v) {
    v.seat = null; v.run = false;
    if (v.door) this.doorAbort(v);
    if (v.bench) { v.bench.sitters = Math.max(0, (v.bench.sitters || 1) - 1); v.bench = null; v.sitY = 0; }
    if (v.cookAt) { if (v.cookAt.cook === v) v.cookAt.cook = null; v.cookAt = null; }
    if (v.carry && v.carry.from && v.carry.from.hauler === v) v.carry.from.hauler = null;
    if (v.tree) { if (v.tree.reserved === v) v.tree.reserved = null; v.tree = null; }
    if (v.target) { if (v.target.mealBy === v) v.target.mealBy = null; v.target = null; }
    if (v.rock) { v.rock.workers--; v.rock = null; }
    if (v.farmRef) { v.farmRef.farm.farmers.delete(v); v.farmRef = null; }
    if (v.site) { v.site.builders--; v.site = null; }
  }
  walk(v, x, z, then) { v.faceY = undefined; v.state = 'walk'; v.dest = { x, z }; v.path = this.nav.path(v.x, v.z, x, z); v.pi = 0; v.then = then; }
  work(v, secs, anim, then) { v.state = 'work'; v.timer = secs; v.anim = anim; v.then = then; }
  face(v, x, z) { v.faceY = Math.atan2(x - v.x, z - v.z); } // hướng đích: xoay mượt trong updateVillager
  next(v) { const f = v.then; v.then = null; v.state = 'think'; if (f) f(); }

  decide(v) {
    // Thợ bánh đang trong tiệm: làm tiếp mẻ sau, hoặc mở cửa bước ra khi hết ca (giờ ngủ, lễ hội, mệt cần nghỉ, đổi việc)
    if (v.inside) {
      const b = v.inside;
      if (!this.fest && !this.sleepTime() && v.job === 'bake' && !v.carry && b.done && this.buildings.includes(b) && !this.wantBench(v)) return this.bakeRound(v, b);
      return this.leaveInside(v);
    }
    if (this.fest) return this.party(v);
    if (v.carry) {
      const d = this.dropTarget(v);
      if (!d) return this.wander(v);
      const p = this.edgePoint(d, v.x, v.z);
      return this.walk(v, p.x, p.z, () => this.unload(v, d));
    }
    if (this.sleepTime()) return this.goSleep(v);
    if (v.energy < VB.benchBelow && v.job !== 'child' && this.time >= (v.benchT || 0)) { const bn = this.freeBench(v); if (bn) return this.goBench(v, bn); }
    if (v.job === 'child') return this.play(v);
    if (v.job === 'retired') return this.stroll(v);
    if (v.job === 'wood') return this.doWood(v);
    if (v.job === 'stone') return this.doStone(v);
    if (v.job === 'farm') return this.doFarm(v);
    if (v.job === 'build') return this.doBuild(v);
    if (v.job === 'bake') return this.doBake(v);
    if (v.job === 'fish') return this.doFish(v);
    if (v.job === 'carry') return this.doCarry(v);
    if (v.job === 'herd') return this.doHerd(v);
    return this.wander(v);
  }
  // ---------- Tương tác trực quan ----------
  // Cửa trước của nhà / công trình (mặt +z của mô hình)
  doorPoint(b) { return { x: b.x, z: b.z + b.def.size + 0.45 }; }
  // Sưởi ấm: đứng quanh lửa trại (bán kính 2,5–3,5 ô), quay mặt vào lửa, hơ tay
  goWarm(v) {
    v.task = 'fire';
    const a = Math.random() * 6.28, r = 2.5 + Math.random(), x = CAMP.x + Math.cos(a) * r, z = CAMP.z + Math.sin(a) * r;
    this.walk(v, x, z, () => { this.face(v, CAMP.x, CAMP.z); this.work(v, 8 + Math.random() * 6, 'warm', null); });
  }
  // Ngắm hồ: đứng ở bờ, hướng mặt ra mặt nước
  goPond(v) {
    v.task = 'pond';
    const a = Math.random() * 6.28, r = POND.r + 1.3, x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r;
    this.walk(v, x, z, () => { this.face(v, POND.x, POND.z); this.work(v, 6 + Math.random() * 5, 'rest', null); });
  }
  // Đứng bếp ở Xưởng đang nấu: sát cửa, quay mặt vào bếp, đảo nồi nhịp nhàng (chỉ hình ảnh)
  goCook(v, b) {
    v.task = 'cook'; v.cookAt = b; b.cook = v;
    const p = this.doorPoint(b);
    this.walk(v, p.x + 0.4, p.z - 0.1, () => {
      if (!b.cooking) return this.release(v);
      this.face(v, b.x, b.z);
      this.work(v, 10, 'cook', () => this.release(v));
    });
  }
  // Trú mưa bão: chạy vào dưới mái hiên nhà ở / Xưởng gần nhất
  goShelter(v) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if (!b.done || !(b.def.pop || b.def.workshop)) continue;
      const p = this.doorPoint(b), d = (p.x - v.x) ** 2 + (p.z - v.z) ** 2;
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) return this.goWarm(v);
    v.task = 'shelter'; v.run = true;
    const p = this.doorPoint(best), off = (Math.random() - 0.5) * best.def.size;
    this.walk(v, p.x + off, p.z - 0.25, () => { v.run = false; this.face(v, p.x + off, p.z + 4); this.work(v, 6, 'rest', null); });
  }
  // Ghế băng gần nhất còn chỗ (2 người / ghế)
  freeBench(v) {
    let best = null, bd = 30 * 30;
    for (const b of this.buildings) {
      if (b.type !== 'bench' || !b.done || (b.sitters || 0) >= 2) continue;
      const d = (b.x - v.x) ** 2 + (b.z - v.z) ** 2;
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  goBench(v, b) {
    this.release(v);
    v.task = 'bench'; v.bench = b; b.sitters = (b.sitters || 0) + 1;
    const ox = b.sitters === 1 ? -0.35 : 0.35, front = { x: b.x + ox, z: b.z + 1.2 };
    this.walk(v, front.x, front.z, () => {
      if (v.bench !== b) return;
      v.x = b.x + ox; v.z = b.z + 0.02; v.sitY = VB.benchY; // ngồi đúng mặt ghế (cao hơn khúc gỗ quanh lửa một chút)
      this.face(v, b.x + ox, b.z + 5);
      this.work(v, 10 + Math.random() * 4, 'sit', () => { v.x = front.x; v.z = front.z; v.benchT = this.time + VB.benchCd; this.release(v); });
    });
  }
  // Chào nhau khi đi ngang (2 ô), mỗi cặp cách nhau ít nhất 30 giây; tối đa 1 lời chào mỗi nhịp
  greetTick() {
    const vs = this.villagers, now = this.time, T = this.greetT || (this.greetT = new Map());
    for (let i = 0; i < vs.length; i++) {
      const a = vs[i]; if (a.state === 'sleep' || a.state === 'door' || a.g.visible === false) continue;
      for (let j = i + 1; j < vs.length; j++) {
        const b = vs[j]; if (b.state === 'sleep' || b.state === 'door' || b.g.visible === false || (a.state !== 'walk' && b.state !== 'walk')) continue;
        const dx = a.x - b.x, dz = a.z - b.z; if (dx * dx + dz * dz > VB.greetR * VB.greetR) continue;
        const key = a.id < b.id ? a.id * 100000 + b.id : b.id * 100000 + a.id;
        if (now - (T.get(key) ?? -1e9) < VB.greetCd) continue;
        T.set(key, now);
        a.look = { x: b.x, z: b.z, until: now + VB.greetShow }; b.look = { x: a.x, z: a.z, until: now + VB.greetShow };
        this.fx((a.x + b.x) / 2, 2.5, (a.z + b.z) / 2, Math.random() < 0.5 ? '👋' : '💬');
        return;
      }
    }
  }
  // Cáo tới ruộng: người đang thức gần cáo nhất quay về phía cáo, giơ dụng cụ xua (chỉ hình ảnh)
  foxTick() {
    const f = this.fox; if (!f || (f.phase !== 'come' && f.phase !== 'wait')) return;
    const p = f.g.position; let best = null, bd = VB.foxR * VB.foxR;
    for (const v of this.villagers) { if (v.state === 'sleep' || v.state === 'door' || v.g.visible === false) continue; const d = (v.x - p.x) ** 2 + (v.z - p.z) ** 2; if (d < bd) { bd = d; best = v; } }
    if (best) best.alarm = { until: this.time + 0.6 };
  }
  // Cửa sổ sáng ấm ở những nhà đang có người ngủ (đổi giữa 2 vật liệu dùng chung)
  litTick() {
    const lit = this.litSet || (this.litSet = new Set()); lit.clear();
    for (const v of this.villagers) if (v.state === 'sleep' && v.sleepAt) lit.add(v.sleepAt);
    for (const b of this.buildings) if (b.def.pop && b.done) this.setLit(b, lit.has(b));
  }
  setLit(b, on) {
    if (b.winModel !== b.model) { b.winModel = b.model; b.winMeshes = []; b.lit = undefined; const g0 = glow(); b.model.traverse(o => { if (o.isMesh && (o.material === g0 || o.material === glowLit())) b.winMeshes.push(o); }); }
    if (b.lit === on) return;
    b.lit = on;
    for (const m of b.winMeshes) m.material = on ? glowLit() : glow();
  }
  // Người rảnh (hoặc hết việc) về nghỉ quanh đống lửa trại giữa sân
  wander(v) {
    if (this.weather === 'storm') return this.goShelter(v);
    const ws = this.buildings.find(b => b.def.workshop && b.done && b.cooking && !(b.cook && b.cook.cookAt === b && this.villagers.includes(b.cook)));
    if (ws) return this.goCook(v, ws);
    if (this.season() === 3 && Math.random() < 0.3) return this.skate(v);
    const cold = this.nightTime() || this.weather === 'rain' || this.weather === 'snow' || this.season() === 3;
    if (cold) return this.goWarm(v);
    if (Math.random() < 0.25) return this.goPond(v);
    v.task = 'fire';
    const cx = 1, cz = 9.5, seats = this.world.campSeats || [];
    const taken = new Set(this.villagers.filter(o => o !== v && o.seat).map(o => o.seat));
    const free = seats.filter(s => !taken.has(s)), seat = free[Math.floor(Math.random() * free.length)];
    const a = Math.random() * 6.28, r = 3.3 + Math.random() * 0.8, p = seat || { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r };
    v.seat = seat || null;
    this.walk(v, p.x, p.z, () => { this.face(v, cx, cz); this.work(v, 8 + Math.random() * 8, seat ? 'sit' : 'rest', () => { v.seat = null; }); });
  }
  doWood(v) {
    let best = null, bd = Infinity;
    for (const t of this.world.cuttables) {
      if (t.state !== 'standing' || t.reserved) continue;
      const d = (t.x - v.x) ** 2 + (t.z - v.z) ** 2;
      if (d < bd) { bd = d; best = t; }
    }
    if (!best) return this.wander(v);
    v.task = 'wood';
    best.reserved = v; v.tree = best;
    const a = Math.atan2(v.z - best.z, v.x - best.x);
    this.walk(v, best.x + Math.cos(a) * 0.9, best.z + Math.sin(a) * 0.9, () => {
      if (best.state !== 'standing') return this.release(v);
      this.face(v, best.x, best.z);
      this.work(v, 5, 'chop', () => {
        if (best.state === 'standing') {
          best.state = 'falling'; best.t = 0; best.dir = Math.random() < 0.5 ? 1 : -1;
          v.carry = { type: 'wood', amount: this.luck(v, 6) };
          this.stats.trees++;
        }
        this.release(v);
      });
    });
  }
  doStone(v) {
    let best = null, bd = Infinity;
    for (const r of this.world.rocks) {
      if (r.stone <= 0 || r.workers >= 2) continue;
      const d = (r.x - v.x) ** 2 + (r.z - v.z) ** 2;
      if (d < bd) { bd = d; best = r; }
    }
    if (!best) return this.wander(v);
    v.task = 'stone';
    best.workers++; v.rock = best;
    const a = Math.atan2(v.z - best.z, v.x - best.x) + (Math.random() - 0.5);
    this.walk(v, best.x + Math.cos(a) * 1.4, best.z + Math.sin(a) * 1.4, () => {
      this.face(v, best.x, best.z);
      this.work(v, 6, 'mine', () => {
        if (best.stone > 0) {
          const amt = Math.min(5, best.stone);
          best.stone -= amt; v.carry = { type: 'stone', amount: this.luck(v, amt) };
          if (best.stone <= 0) this.removeRock(best);
        }
        this.release(v);
      });
    });
  }
  removeRock(r) {
    this.scene.remove(r.group);
    this.nav.rock(r, -1);
    const i = this.world.rocks.indexOf(r);
    if (i >= 0) this.world.rocks.splice(i, 1);
    this.pendingRocks++;
  }
  // ---------- Ruộng: chọn giống, gieo hạt, chăm, thu hoạch ----------
  buffOn() { return this.time < this.buffUntil; }
  // Số nông dân phụ trách đang đứng trong ô ruộng (đang tưới / thu hoạch / gieo)
  tenders(b) {
    let n = 0;
    const h = b.def.size + 1.2;
    for (const v of b.farm.farmers) if (v.state !== 'sleep' && !v.carry && Math.abs(v.x - b.x) < h && Math.abs(v.z - b.z) < h) n++;
    return Math.min(3, n);
  }
  // ---------- Ruộng theo ô: 10 ô (5 luống × 2), mỗi ô 2 gốc; giống / độ lớn / Bội thu riêng từng ô ----------
  newCells(k = null, g = 0) { return Array.from({ length: CELLS }, () => ({ k, g, gold: false, sp: false })); }
  setField(b, k, g = 0) { b.farm.cells = this.newCells(k, g); this.syncField(b.farm); }
  // Giá trị đại diện cho cả ruộng (bảng thông tin, nông dân): giống của ô đầu tiên, độ lớn của ô lớn nhất
  syncField(F) {
    let cur = null, g = 0;
    for (const c of F.cells) if (c.k) { if (!cur) cur = c.k; if (c.g > g) g = c.g; }
    F.cur = cur; F.growth = cur ? g : 0;
  }
  ripeCount(b) { return b.farm.cells.filter(c => c.k && c.g >= 1).length; }
  cellPos(b, i) { const r = Math.floor(i / 2), h = i % 2; return { x: b.x - 2.2 + r * 1.1, z: b.z + (h ? 1.2 : -1.2) }; }
  // Ô ruộng dưới một điểm trên mặt đất (dùng cho chạm / vuốt)
  cellAt(x, z) {
    for (const b of this.buildings) {
      if (!b.farm || !b.done || b.upgrading) continue;
      const lx = x - b.x, lz = z - b.z;
      if (Math.abs(lx) > 2.75 || Math.abs(lz) > 2.45) continue;
      const r = Math.max(0, Math.min(4, Math.round((lx + 2.2) / 1.1)));
      return { b, i: r * 2 + (lz < 0 ? 0 : 1) };
    }
    return null;
  }
  // Dựng lại cây của một ô khi đổi giống / giai đoạn / Bội thu
  buildCell(b, i) {
    const F = b.farm, c = F.cells[i];
    if (!b.plants) { b.plants = new THREE.Group(); b.model.add(b.plants); b.plants.userData.cells = []; }
    const old = b.plants.userData.cells[i];
    if (old) b.plants.remove(old);
    const st = stageOf(c.g, !!c.k), grp = new THREE.Group();
    grp.userData.st = st; grp.userData.k = 1;
    if (c.k && st) {
      const slots = b.model.userData.slots || [];
      for (const s2 of [slots[Math.floor(i / 2) * 4 + (i % 2) * 2], slots[Math.floor(i / 2) * 4 + (i % 2) * 2 + 1]]) {
        if (!s2) continue;
        const o = this.assets ? this.assets.cropObject(c.k, st, c.sp && st === 5) : new THREE.Mesh(...makeCropStage(c.k, st, c.sp && st === 5)); // Đặc biệt: cùng hình khối, vật liệu ánh tím dùng chung
        o.position.set(s2.x, s2.y, s2.z); o.rotation.y = s2.r; o.userData.base = o.scale.clone();
        grp.add(o);
      }
      if ((c.gold || c.sp) && st === 5) { const d = new THREE.Mesh(GOLD_DISC, c.sp ? SPECIAL_DISC_MAT : GOLD_DISC_MAT); d.rotation.x = -Math.PI / 2; const p = this.cellPos(b, i); d.position.set(p.x - b.x, 0.28, p.z - b.z); grp.add(d); }
    }
    grp.userData.key = c.k ? `${c.k}:${st}:${c.sp ? 2 : c.gold ? 1 : 0}` : '';
    b.plants.add(grp); b.plants.userData.cells[i] = grp;
    return grp;
  }
  tenders(b) {
    let n = 0;
    const h = b.def.size + 1.2;
    for (const v of b.farm.farmers) if (v.state !== 'sleep' && !v.carry && Math.abs(v.x - b.x) < h && Math.abs(v.z - b.z) < h) n++;
    return Math.min(3, n);
  }
  growRateK(b, k) { return this.growMul() * TEND[this.tenders(b)] / CROPS[k].grow / (1 - this.fertileOf(b)) / (this.frosty(b) ? SURV.frost : 1); }
  growRate(b) { const F = b.farm; return F.cur ? this.growRateK(b, F.cur) : 0; }
  // Thời gian tới khi ô chín sớm nhất (ô chưa chín)
  etaOf(b) {
    let best = Infinity;
    for (const c of b.farm.cells) if (c.k && c.g < 1) best = Math.min(best, (1 - c.g) / Math.max(1e-6, this.growRateK(b, c.k)));
    return best;
  }
  scarecrowNear(b) { return this.buildings.some(o => o.done && o.type === 'scarecrow' && Math.hypot(o.x - b.x, o.z - b.z) <= 7); }
  yieldMul(b) { return (this.codexDone('crops') ? CODEX_PERKS.crops.mul : 1) * (this.scarecrowNear(b) ? 1.05 : 1) * (1 + 0.25 * (b.level - 1)) * (1 + this.windBonus()) * (this.season() === 2 ? 1.25 : 1) * (this.count('watermill') ? 1.15 : 1) * (this.buffOn() ? 1.2 : 1); }
  cropYield(b) { return Math.round(CELLS * this.yieldMul(b)); } // sản lượng dự kiến cả ruộng (mỗi ô +1, Bội thu +2)
  // ---- Mở khóa giống cây: theo cấp Nhà Chung hoặc nhiệm vụ đã nhận thưởng (không lưu thêm trạng thái) ----
  cropUnlocked(k) {
    const u = CROPS[k] && CROPS[k].unlock;
    if (!u || this.creative) return !!CROPS[k];
    if (this.festPerks().crops.includes(k)) return true; // mở khóa nhờ Lễ hội
    if (u.th) return this.thLevel() >= u.th;
    return QUESTS.some((q, i) => q.unlock === k && this.questDone[i] === true);
  }
  unlockText(k) {
    const u = CROPS[k].unlock;
    if (!u) return '';
    const fi = FEST_MILESTONES.findIndex(m => m.crop === k), fest = fi >= 0 ? ` hoặc tổ chức Lễ hội lần ${fi + 1}` : '';
    if (u.th) return `Cần Nhà Chung cấp ${u.th}${fest}`;
    const q = QUESTS.find(o => o.unlock === k);
    return q ? `Nhận thưởng nhiệm vụ "${q.text}"${fest}` : 'Chưa mở';
  }
  // Chọn giống cho ruộng; các ô đang trống được gieo ngay
  chooseCrop(b, k) {
    if (!b.farm || !CROPS[k]) return 'Giống cây không hợp lệ.';
    if (!this.cropUnlocked(k)) return `🔒 ${CROPS[k].name}: ${this.unlockText(k)}.`;
    b.farm.crop = k;
    return this.plant(b, true);
  }
  // Gieo một ô: dùng hạt trong kho → hết thì tự mua bằng xu. strict = vuốt tay: hết hạt và xu thì dừng (không tự đổi giống)
  plantCell(b, i, strict) {
    const F = b.farm, c = F.cells[i];
    if (!F || c.k || !b.done) return false;
    let k = this.cropUnlocked(F.crop) ? F.crop : 'cai';
    const can = kk => this.creative || this.seeds[kk] > 0 || this.res.coins >= CROPS[kk].seed;
    if (!can(k)) { if (strict) return false; k = 'cai'; } // cải xanh: hạt để dành miễn phí, không bao giờ kẹt
    if (this.creative) { /* miễn phí */ }
    else if (this.seeds[k] > 0) this.seeds[k]--;
    else if (CROPS[k].seed > 0) this.res.coins -= CROPS[k].seed;
    c.k = k; c.g = 0; c.gold = false; c.sp = false;
    const r1 = v => Math.round(v * 10) / 10;
    this.stats.planted = r1((this.stats.planted || 0) + 1 / CELLS);
    this.stats['plant_' + k] = r1((this.stats['plant_' + k] || 0) + 1 / CELLS);
    const grp = this.buildCell(b, i); grp.userData.pop = { t: 0, kind: 'in' };
    const p = this.cellPos(b, i); this.spawnBits(p.x, 0.35, p.z, SOIL_BIT, 6);
    this.syncField(F);
    return true;
  }
  // Gieo mọi ô trống (nông dân / nút bấm)
  plant(b, manual) {
    if (!b.farm || !b.done) return null;
    const before = b.farm.cells.filter(c => !c.k).length;
    for (let i = 0; i < CELLS; i++) if (!b.farm.cells[i].k) this.plantCell(b, i, false);
    if (manual && before) this.sfx('pop', b.x, b.z);
    return null;
  }
  // Thu một ô chín: +1 (Bội thu +2 và +2 xu). toStore = người chơi tự thu (vào kho ngay, bay về HUD)
  harvestCell(b, i, toStore = true) {
    const F = b.farm, c = F.cells[i];
    if (!c.k || c.g < 1) return 0;
    const k = c.k, tier = c.sp ? 2 : c.gold ? 1 : 0, m = this.yieldMul(b), base = Math.floor(m) + (Math.random() < m - Math.floor(m) ? 1 : 0), n = base * (tier + 1), p = this.cellPos(b, i);
    const r1 = v => Math.round(v * 10) / 10;
    this.stats.harvests = r1(this.stats.harvests + 1 / CELLS);
    this.stats['harv_' + k] = r1((this.stats['harv_' + k] || 0) + 1 / CELLS);
    // cây cũ thu nhỏ nhanh rồi biến mất
    const old = b.plants && b.plants.userData.cells[i];
    if (old) { old.userData.pop = { t: 0, kind: 'out' }; this.fading.push(old); b.plants.userData.cells[i] = null; }
    if (c.gold) {
      this.res.coins += 2; this.stats.golden = (this.stats.golden || 0) + 1;
      this.fx(p.x, 1.6, p.z, '+2 Bội thu!', 'gold');
      if (toStore) this.fly(p.x, 1.2, p.z, 'coins', 2);
      this.spawnBits(p.x, 0.6, p.z, GOLD_BIT, 8);
    }
    if (c.sp) {
      const sc = Math.max(1, Math.round(CROPS[k].price / 2)); // nửa giá nông sản: cải +1 … thanh long +13
      this.res.coins += sc; this.stats.special = (this.stats.special || 0) + 1;
      this.fx(p.x, 1.7, p.z, `✨ ${SPECIAL[k].name}! +${sc} xu`, 'special');
      if (toStore) this.fly(p.x, 1.2, p.z, 'coins', sc);
      this.spawnBits(p.x, 0.6, p.z, GOLD_BIT, 10);
    }
    this.discover(`c:${k}:${tier}`);
    c.k = null; c.g = 0; c.gold = false; c.sp = false;
    this.buildCell(b, i);
    if (toStore) { this.addGoods(k, n, p.x, 1.0, p.z); this.fx(p.x, 1.2, p.z, `+${n} ${CROPS[k].icon}`); }
    if (this.time - (this.harvSfxT || -9) > 0.07) { this.harvSfxT = this.time; this.sfx('harvest', p.x, p.z); }
    this.syncField(F);
    return n;
  }
  // Nông dân thu cả ruộng: gom mọi ô chín thành một gánh chở về kho
  harvest(b, v) {
    const F = b.farm;
    if (!F) return 0;
    let total = 0, k = null;
    for (let i = 0; i < CELLS; i++) if (F.cells[i].k && F.cells[i].g >= 1) { k = k || F.cells[i].k; total += this.harvestCell(b, i, !v); }
    if (total && v) { total = this.luck(v, total); v.carry = { type: 'crop', good: k, amount: total }; this.fx(b.x, 2.6, b.z, `+${total} ${CROPS[k].icon}`); }
    return total;
  }
  manualHarvest(b) {
    const a = this.harvest(b, null);
    if (a) this.plant(b);
    return a;
  }
  // Chạm / vuốt qua một ô: chín thì thu, trống thì gieo. Trả về 'harvest' | 'plant' | 'nosow' | null
  touchCell(b, i, noSow) {
    const c = b.farm.cells[i];
    if (c.k && c.g >= 1) return this.harvestCell(b, i, true) ? 'harvest' : null;
    if (!c.k && !noSow) return this.plantCell(b, i, true) ? 'plant' : 'nosow';
    const grp = b.plants && b.plants.userData.cells[i];
    if (grp && !grp.userData.pop) grp.userData.pop = { t: 0, kind: 'wiggle' };
    return null;
  }
  // ---- Hạt đất / tia vàng bật ra (dùng lại mesh trong một bể nhỏ, không tạo geometry mới) ----
  spawnBits(x, y, z, mat, n) { if (this.particles) this.particles.bits(x, y, z, mat === GOLD_BIT, n); }
  updateFarmFx(dt) {
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const g = this.fading[i]; g.userData.pop.t += dt;
      const k = Math.max(0, 1 - g.userData.pop.t / 0.25);
      g.scale.setScalar(k); g.position.y = (1 - k) * 0.3;
      if (k <= 0) { if (g.parent) g.parent.remove(g); this.fading.splice(i, 1); }
    }
    // Tia vàng lấp lánh bay chậm quanh các ô Bội thu
    if (!this.sparks) { this.sparks = new THREE.InstancedMesh(BIT_GEO, GOLD_BIT, 240); this.sparks.castShadow = false; this.sparks.frustumCulled = false; this.scene.add(this.sparks); }
    const o = this.sparkO || (this.sparkO = new THREE.Object3D());
    let n = 0;
    for (const b of this.buildings) {
      if (!b.farm || !b.done) continue;
      b.farm.cells.forEach((c, i) => {
        if (!c.gold || c.g < 1 || n > 234) return;
        const p = this.cellPos(b, i);
        for (let s = 0; s < 6; s++) {
          const a = this.time * 0.8 + s * 1.047 + i, r = 0.32 + 0.08 * Math.sin(this.time * 1.3 + s);
          o.position.set(p.x + Math.cos(a) * r, 0.45 + 0.25 * ((s % 3) / 2) + 0.08 * Math.sin(this.time * 2 + s * 2), p.z + Math.sin(a) * r * 1.6);
          o.scale.setScalar(0.55 + 0.25 * Math.sin(this.time * 4 + s)); o.updateMatrix(); this.sparks.setMatrixAt(n++, o.matrix);
        }
      });
    }
    if (n || this.sparks.count) this.sparks.instanceMatrix.needsUpdate = true; // không có ô Bội thu: khỏi tải lại ma trận
    this.sparks.count = n;
  }
  // ---------- Xưởng chế biến: hàng đợi 3 món (+1 mỗi cấp), xong thì chờ người chơi bấm thu ----------
  queueMax(b) { return QUEUE_MAX + Math.max(0, (b && b.level || 1) - 1); } // Xưởng cấp 1: 3 ô, mỗi cấp +1 (cấp 5: 7 ô)
  cleanQueue(q, max = QUEUE_MAX) {
    if (!Array.isArray(q)) return [];
    return q.filter(e => Array.isArray(e) && RECIPES[e[0]]).slice(0, max).map(([r, t]) => ({ r, t: Math.max(0, Math.min(RECIPES[r].time, +t || 0)) }));
  }
  cookTime(b, r) { return RECIPES[r].time / (1 + 0.2 * ((b.level || 1) - 1)); }
  recipeOpen(r) { return Object.keys(RECIPES[r].need).every(k => k === 'wood' || this.cropUnlocked(k)); }
  stockOf(k) { return k === 'wood' ? Math.floor(this.res.wood) : this.goods[k] || 0; }
  hasFor(r) { return Object.entries(RECIPES[r].need).every(([k, n]) => this.stockOf(k) >= n); }
  isReady(b, e) { return e.t >= this.cookTime(b, e.r) - 1e-6; }
  readyCount(b) { return b.queue ? b.queue.filter(e => this.isReady(b, e)).length : 0; }
  enqueue(b, r) {
    const R = RECIPES[r];
    if (!R || !b || !b.def.workshop || !b.done) return 'Xưởng chưa sẵn sàng.';
    if (!this.recipeOpen(r)) return `🔒 Cần mở khoá giống cây cho món ${R.name}.`;
    if (b.queue.length >= this.queueMax(b)) return `Hàng đợi đã đủ ${this.queueMax(b)} món. Thu món đã xong để nấu tiếp.`;
    if (!this.hasFor(r)) return `Chưa đủ nguyên liệu cho ${R.name}.`;
    for (const [k, n] of Object.entries(R.need)) { if (k === 'wood') this.res.wood -= n; else this.goods[k] -= n; }
    b.queue.push({ r, t: 0 });
    this.sfx('pop');
    return null;
  }
  // Huỷ món chưa nấu xong: trả lại đủ nguyên liệu
  cancelCook(b, i) {
    const e = b && b.queue && b.queue[i];
    if (!e || this.isReady(b, e)) return false;
    for (const [k, n] of Object.entries(RECIPES[e.r].need)) { if (k === 'wood') this.res.wood = Math.min(this.cap(), this.res.wood + n); else this.goods[k] += n; }
    b.queue.splice(i, 1);
    return true;
  }
  // Thu món đã xong về Kho hàng (bay về biểu tượng Kho); kho đầy thì món còn nằm lại ở Xưởng
  collectWorkshop(b) {
    if (!b || !b.queue) return { got: 0, left: 0 };
    let got = 0;
    const ready = b.queue.filter(e => this.isReady(b, e));
    const by = {};
    for (const e of ready) by[e.r] = (by[e.r] || 0) + 1;
    for (const [r, n] of Object.entries(by)) {
      const add = this.addGoods(r, n, b.x, 3.6, b.z);
      let k = add;
      b.queue = b.queue.filter(e => !(k > 0 && e.r === r && this.isReady(b, e) && k--));
      got += add;
      if (add) { this.fx(b.x, 4.2, b.z, `+${add} ${RECIPES[r].icon}`); this.discover('d:' + r); }
    }
    this.stats.crafted = (this.stats.crafted || 0) + got;
    if (got) this.sfx('coin');
    return { got, left: ready.length - got };
  }
  updateWorkshop(b, dt) {
    if (!b.done) return;
    if (!b.queue) b.queue = [];
    const cur = b.queue.find(e => !this.isReady(b, e));
    b.cooking = !!cur && !b.upgrading;
    if (b.cooking) {
      cur.t += dt;
      if (this.isReady(b, cur)) { cur.t = this.cookTime(b, cur.r); this.fx(b.x, 3.8, b.z, `${RECIPES[cur.r].icon} Xong!`); this.sfx('pop', b.x, b.z); }
    }
    // Huy hiệu tròn trên nóc: hiện khi có món chờ thu
    const n = this.readyCount(b);
    if (n && !b.badge) { b.badge = makeBadge(); b.root.add(b.badge); }
    if (b.badge) {
      b.badge.visible = n > 0;
      if (n) { b.badge.position.y = 4.1 + Math.sin(this.time * 3 + b.id) * 0.12; b.badge.rotation.y += dt * 1.6; }
    }
  }
  // ---------- Kho nông sản ----------
  produceTotal() { return Object.values(this.goods).reduce((s, n) => s + n, 0); }
  produceCap() { return this.cap(); }
  addGoods(k, amt, x, y, z) {
    const room = Math.max(0, this.produceCap() - this.produceTotal()), add = Math.min(room, amt);
    this.goods[k] += add;
    if (k === 'wool') this.stats.wool = (this.stats.wool || 0) + add;
    if (add < amt && this.time - this.fullWarn > 30) { this.fullWarn = this.time; this.toast('📦 Kho nông sản đã đầy! Vào Kho hàng để bán bớt phần dư.'); }
    if (add > 0 && x !== undefined) this.fly(x, y, z, 'produce', add, GOODS[k].icon);
    return add;
  }
  goodsPrice(k) { return Math.round(GOODS[k].price * (this.isFair() ? 1.5 : 1) * (GOODS[k].dish && this.codexDone('dishes') ? CODEX_PERKS.dishes.mul : 1)); }
  surplus(k) { return Math.max(0, this.goods[k] - (GOODS[k].food ? RESERVE : 0)); }
  surplusValue() { return Object.keys(this.goods).filter(k => !GOODS[k].dish).reduce((s, k) => s + this.surplus(k) * this.goodsPrice(k), 0); }
  sellGoods(k, n) {
    n = Math.min(Math.floor(n), this.goods[k]);
    if (!GOODS[k] || n <= 0) return 0;
    this.goods[k] -= n;
    const c = n * this.goodsPrice(k);
    this.res.coins += c; this.stats.soldCoins = (this.stats.soldCoins || 0) + c;
    this.sfx('coin');
    return c;
  }
  sellSurplus() { let c = 0; for (const k of Object.keys(this.goods)) if (!GOODS[k].dish) c += this.sellGoods(k, this.surplus(k)); return c; } // món chế biến giữ lại cho đơn hàng
  buySeeds(k, n) {
    if (!CROPS[k]) return 'Không có giống này.';
    if (!this.cropUnlocked(k)) return `🔒 ${CROPS[k].name}: ${this.unlockText(k)}.`;
    n = Math.min(n, SEED_CAP - this.seeds[k]);
    if (n <= 0) return 'Túi hạt giống này đã đầy.';
    const cost = { coins: n * CROPS[k].seed };
    if (!this.canAfford(cost)) return 'Không đủ xu mua hạt giống!';
    this.spend(cost); this.seeds[k] += n;
    this.sfx('pop');
    return null;
  }
  pantryOrder() { return this._po || (this._po = Object.keys(GOODS).filter(k => GOODS[k].food > 0).sort((a, b) => GOODS[a].price / GOODS[a].food - GOODS[b].price / GOODS[b].food)); }
  // Lương thực sắp cạn thì dân làng tự nấu nông sản rẻ nhất trong kho
  cookPantry() {
    const want = Math.min(this.cap(), 30 + 2 * this.villagers.length);
    if (this.res.food >= want) return;
    let cooked = 0;
    for (const k of this.pantryOrder()) {
      while (this.res.food < want && this.goods[k] > 0) { this.goods[k]--; this.res.food += CROPS[k].food; cooked++; }
    }
    if (cooked && this.time - this.cookWarn > 90) { this.cookWarn = this.time; this.toast(`🍲 Lương thực sắp cạn: dân làng nấu ${cooked} nông sản trong kho thành bữa ăn.`); }
  }
  doFarm(v) {
    let f = v.farmRef && v.farmRef.done && this.buildings.includes(v.farmRef) ? v.farmRef : null;
    if (!f) {
      f = this.buildings.filter(b => b.type === 'farm' && b.done && b.farm.farmers.size < this.farmSlots(b)).sort((a, c) => a.farm.farmers.size - c.farm.farmers.size || Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(c.x - v.x, c.z - v.z))[0];
      if (!f) return this.wander(v);
      f.farm.farmers.add(v); v.farmRef = f;
    }
    v.task = 'farm';
    const F = f.farm, ripe = F.cells.some(c => c.k && c.g >= 1), empty = F.cells.some(c => !c.k);
    v.sub = ripe ? 'harvest' : empty ? 'plant' : 'tend';
    const px = f.x + (Math.random() - 0.5) * 4.4, pz = f.z + (Math.random() - 0.5) * 4.4;
    this.walk(v, px, pz, () => this.work(v, v.sub === 'tend' ? 4 : 2.5, 'farm', () => {
      if (F.cells.some(c => c.k && c.g >= 1)) { this.harvest(f, v); this.plant(f); } // thu xong gieo lại ngay rồi mới chở về kho
      else if (F.cells.some(c => !c.k)) this.plant(f);
    }));
  }
  // ---------- Chăn cừu: ra đồng cỏ, chăn 3 lượt rồi xén lông mang về kho ----------
  doHerd(v) {
    v.task = 'herd';
    const pen = this.nearest(this.buildings.filter(b => b.done && b.type === 'sheepfold'), v.x, v.z);
    const a = Math.random() * 6.28, r = Math.random() * (MEADOW.r - 1);
    const p = pen ? { x: pen.x + (Math.random() - 0.5) * 3, z: pen.z + pen.def.size + 0.5 } : { x: MEADOW.x + Math.cos(a) * r, z: MEADOW.z + Math.sin(a) * r };
    v.penRef = pen;
    this.walk(v, p.x, p.z, () => {
      if (pen) this.face(v, pen.x, pen.z);
      v.sub = 'herd';
      this.work(v, 7, 'herd', () => {
        v.herdN = (v.herdN || 0) + 1;
        if (v.herdN < 3) return;
        v.herdN = 0;
        this.work(v, 3, 'shear', () => {
          const base = v.penRef && this.buildings.includes(v.penRef) ? 3 + (v.penRef.level - 1) : 2;
          const amt = this.luck(v, Math.round(base * (this.buffOn() ? 1.2 : 1) * (1 + 0.08 * (this.skill(v) - 1))));
          v.carry = { type: 'wool', good: 'wool', amount: amt };
          this.fx(v.x, 2.2, v.z, `+${amt} 🧶`);
          this.sfx('pop', v.x, v.z);
        });
      });
    });
  }
  // ---------- Trạng thái ngắn của dân làng ----------
  statusOf(v) {
    const s = this.baseStatus(v);
    if (v.state === 'sleep' || v.inside) return s;
    if (this.isCold(v)) return '❄️ Lạnh cóng · ' + s;
    if (this.starving()) return '😩 Đói bụng · ' + s;
    return s;
  }
  baseStatus(v) {
    if (v.state === 'sleep') { const r = this.restOf(v.sleepAt) + this.homeLvRest(v.sleepAt); return r ? `💤 Ngủ ngon · hồi sức +${Math.round(r * 100)}%` : '💤 Đang ngủ'; }
    if (v.inside) return '🥖 Đang nướng bánh trong tiệm';
    if (v.state === 'door' && v.door && v.door.purpose === 'bake') return v.door.mode === 'out' ? '🚪 Đang ra khỏi Tiệm Bánh' : '🚪 Đang vào Tiệm Bánh làm việc';
    if (v.state === 'door') return v.door && v.door.mode === 'out' ? '🚪 Vừa ngủ dậy, đang ra khỏi nhà' : '🚪 Đang vào nhà đi ngủ';
    if (v.state === 'skate') return '⛸️ Đang trượt băng';
    if (v.meal) return `🍱 Mang cơm${v.target ? ' cho ' + v.target.name : ''}`;
    const c = v.carry;
    if (c && !this.fest) {
      if (c.type === 'crop' || c.type === 'wool') return `${GOODS[c.good].icon} Chở ${c.amount} ${GOODS[c.good].name.toLowerCase()} về kho`;
      if (c.type === 'food') return `🏠 Mang ${c.amount} lương thực về nhà`;
      return c.stage === 'haul' ? `🛒 Chở ${c.amount} ${RES_NAME[c.type].toLowerCase()} về Nhà Kho` : `${ICON[c.type]} Mang ${c.amount} ${RES_NAME[c.type].toLowerCase()} về lán`;
    }
    const icon = JOBS[v.job].icon;
    if (v.task === 'cook') return v.state === 'walk' ? '🍳 Đang tới Xưởng đứng bếp' : '🍳 Đang đứng bếp ở Xưởng';
    if (v.task === 'shelter') return v.state === 'walk' ? '☔ Đang chạy vào trú mưa' : '☔ Trú mưa dưới mái hiên';
    if (v.task === 'pond') return v.state === 'walk' ? '🦆 Đang ra bờ hồ' : '🦆 Đang ngắm hồ';
    if (v.task === 'bench') return v.state === 'walk' ? '🪑 Đang tới ghế ngồi nghỉ' : '🪑 Ngồi ghế nghỉ chân';
    if (v.task === 'fire' && v.anim === 'warm' && v.state !== 'walk') return '🔥 Đang hơ tay sưởi ấm';
    if (v.task === 'fire') return v.state === 'walk' ? '🔥 Đang về bên lửa trại' : v.job === 'idle' ? '🔥 Đang nghỉ bên lửa trại' : '🔥 Hết việc, nghỉ bên lửa trại';
    if (v.task === 'party') return v.state === 'walk' ? '🎉 Đang tới lễ hội' : v.anim === 'chat' ? '🎉 Đang trò chuyện' : '🎉 Đang nhảy múa';
    if (v.state === 'walk') return `${icon} ${WALK_TXT[v.task] || 'Đang đi bộ'}`;
    if (v.state === 'work') {
      const t = v.task === 'farm' ? WORK_TXT[v.sub] : v.anim === 'rest' ? (v.task === 'stroll' ? 'Đang nghỉ chân' : 'Đang nghỉ ngơi') : WORK_TXT[v.anim];
      return `${icon} ${t || 'Đang làm việc'}`;
    }
    return `${icon} Đang suy nghĩ`;
  }
  doBuild(v) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if ((b.done && !b.upgrading) || b.builders >= 3) continue;
      const d = (b.x - v.x) ** 2 + (b.z - v.z) ** 2;
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) return this.wander(v);
    v.task = 'build';
    best.builders++; v.site = best;
    const p = this.edgePoint(best, v.x, v.z);
    this.walk(v, p.x, p.z, () => {
      if (best.done && !best.upgrading) return this.release(v);
      this.face(v, best.x, best.z);
      this.buildLoop(v, best);
    });
  }
  buildLoop(v, b) {
    this.work(v, 1.5, 'hammer', () => {
      if (b.done && !b.upgrading) return this.release(v);
      b.progress += 1.5 / (b.def.build * (b.upgrading ? 0.8 + 0.4 * b.level : 1));
      if (b.progress >= 1) { if (b.upgrading) this.finishUpgrade(b); else this.complete(b); this.release(v); } else this.buildLoop(v, b);
    });
  }

  // ---------- Vòng lặp ----------
  update(dt, realDt) {
    this.time += dt; this.clock += dt;
    this.shadowBusy = false; // bật lại trong khung hình nếu còn công trình đang xây / cây đang đổ, đang mọc
    if (this.assets && this.assets.version !== this.assetVer) { this.assetVer = this.assets.version; this.refreshAssets(); }
    if (!this.creative) this.foodDebt += this.villagers.length * dt / 30;
    while (this.foodDebt >= 1) { this.foodDebt -= 1; if (this.res.food > 0) this.res.food -= 1; }
    const wasHungry = this.hungry;
    this.hungry = this.res.food <= 0;
    if (this.res.food >= 10) this.hungerAlerted = false;
    if (this.hungry && !wasHungry && !this.hungerAlerted && !this.creative && (this.hungerAlerted = true)) this.alert('food', this.survival ? '🍲 Hết lương thực! Dân làng 😩 đói bụng: làm chậm 40%, tạm ngưng nhận kinh nghiệm.' : '🍲 Hết lương thực! Dân làng đói và làm việc chậm hơn.');

    this.popTimer += dt;
    if (this.popTimer > 35) {
      this.popTimer = 0;
      if (this.villagers.length < this.popCap() && this.res.food >= 25 && !this.hungry && !this.caravan) {
        this.res.food -= 15;
        const v = this.spawnVillager((Math.random() - 0.5) * 2, 46);
        this.toast(`👋 ${v.name} đã chuyển đến làng!`);
      }
    }
    if (this.count('market')) {
      this.marketTimer += dt;
      if (this.marketTimer >= 60) {
        this.marketTimer = 0;
        const c = this.villagers.length * Math.max(...this.buildings.filter(b => b.done && b.type === 'market').map(b => b.level + 1));
        this.res.coins += c;
        this.toast(`🧺 Sạp chợ thu được ${c} xu`);
        const mk = this.buildings.find(b => b.done && b.type === 'market');
        if (mk) this.fly(mk.x, 3, mk.z, 'coins', c);
      }
    }
    if (this.pendingRocks > 0) {
      this.rockTimer += dt;
      if (this.rockTimer > 45) {
        this.rockTimer = 0;
        const p = this.world.rockSpot();
        if (p && !this.occupied.has(`${Math.floor(p.x / 2)},${Math.floor(p.z / 2)}`)) { this.nav.rock(this.world.spawnRock(p.x, p.z), 1); this.pendingRocks--; }
      }
    }
    this.updateSeason(dt);
    this.updateMerchant(dt);
    this.updateFestival(dt);
    this.updateEvents(dt);
    this.updatePets(dt);
    this.updateWinter(dt);
    this.updateBoat(dt);
    this.updateFriends(dt);
    this.updateTourist(dt);
    if (this.rainbowT > 0) this.rainbowT -= dt;
    if (this.day() !== this.lastDay) { this.lastDay = this.day(); this.onNewDay(); }
    this.homeT -= dt;
    if (this.homeT <= 0) { this.homeT = 5; this.assignHomes(); }
    this.zzzT -= dt;
    if (this.zzzT <= 0) {
      this.zzzT = 3;
      const homes = new Set(this.villagers.filter(v => v.state === 'sleep').map(v => v.sleepAt));
      for (const b of homes) if (b && Math.random() < 0.7) this.fx(b.x + (Math.random() - 0.5), 4.2, b.z, '💤');
    }
    this.questTimer += realDt;
    if (this.questTimer > 0.25) { this.questTimer = 0; this.checkQuests(); }
    this.pantryT += dt;
    if (this.pantryT >= 1) { this.pantryT = 0; this.cookPantry(); this.feedSoup(); }
    this.updateSurvival(dt, realDt);
    this.updateShards(dt);

    for (const b of this.buildings) this.updateBuilding(b, dt, realDt);
    this.updateFarmFx(realDt * Math.min(1, this.speed || 1) || dt);
    for (const t of this.world.cuttables) this.updateTree(t, dt, realDt);
    for (const r of this.world.rocks) {
      let s = 0.55 + 0.45 * r.stone / r.max;
      if (r.hitT > 0) { r.hitT = Math.max(0, r.hitT - realDt); const k = Math.sin((1 - r.hitT / VB.hitLen) * Math.PI); s *= 1 + 0.07 * k; r.group.rotation.z = 0.05 * k; }
      r.group.scale.setScalar(s);
    }
    this.frameMul = this.workMul();
    if (this.skipping && !this.skipWas) this.settleDoors();
    this.skipWas = !!this.skipping;
    for (const v of this.villagers) this.updateVillager(v, dt);
    this.updateDoors(dt);
    this.updateOvens();
    this.frameMul = undefined;
  }
  checkQuests() {
    for (const a of ACH) {
      if (!this.ach[a.id] && a.ok(this)) {
        this.ach[a.id] = this.day();
        this.res.coins += 25;
        this.toast(`🏆 Thành tựu: ${a.name} (+25 xu)`);
        this.sfx('chime');
      }
    }
    QUESTS.forEach((q, i) => {
      if (this.questDone[i] === false && q.val(this) >= q.goal) {
        this.questDone[i] = 'ready';
        this.toast(`✅ Xong nhiệm vụ: ${q.text}. Bấm 🎁 Nhận để lấy thưởng!`);
        this.sfx('pop');
      }
    });
  }
  // Nhiệm vụ đang hiện: 3 nhiệm vụ chưa nhận thưởng đầu tiên theo chuỗi
  activeQuests(n = 3) { return QUESTS.map((q, i) => ({ q, i, o: q.ord ?? i })).filter(o => this.questDone[o.i] !== true).sort((a, b) => a.o - b.o).slice(0, n); }
  rewardText(q) {
    const out = [`🪙${q.reward}`];
    for (const [k, v] of Object.entries(q.bonus || {})) {
      if (k === 'seeds') for (const [s, n] of Object.entries(v)) out.push(`${CROPS[s].icon}${n} hạt`);
      else out.push(`${ICON[k]}${v}`);
    }
    if (q.unlock && CROPS[q.unlock]) out.push(`🔓${CROPS[q.unlock].icon}`);
    return out.join(' ');
  }
  claimQuest(i) {
    const q = QUESTS[i];
    if (!q || this.questDone[i] !== 'ready') return null;
    const before = new Set(this.activeQuests().map(o => o.i));
    this.questDone[i] = true;
    this.res.coins += q.reward;
    for (const [k, v] of Object.entries(q.bonus || {})) {
      if (k === 'seeds') for (const [s, n] of Object.entries(v)) this.seeds[s] = Math.min(SEED_CAP, this.seeds[s] + n);
      else this.res[k] = Math.min(this.cap(), this.res[k] + v);
    }
    this.toast(`🎁 Nhận thưởng "${q.text}": ${this.rewardText(q)}`);
    if (q.unlock && CROPS[q.unlock]) this.toast(`🔓 Mở khóa giống mới: ${CROPS[q.unlock].icon} ${CROPS[q.unlock].name}! Bấm vào ruộng để gieo.`);
    this.sfx('chime');
    const nx = this.activeQuests().find(o => !before.has(o.i));
    if (nx) this.toast(`📜 Nhiệm vụ mới: ${nx.q.icon} ${nx.q.text}`);
    return q;
  }
  updateBuilding(b, dt, realDt) {
    if (!b.done) {
      if (b.progress !== b.shP) { b.shP = b.progress; this.shadowBusy = true; } // công trình đang cao dần
      b.model.scale.y = 0.05 + 0.95 * b.progress;
      if (b.scaffold) b.scaffold.userData.fill.scale.x = Math.max(0.001, b.progress * 2);
      return;
    }
    if (b.upgrading && b.scaffold) b.scaffold.userData.fill.scale.x = Math.max(0.001, b.progress * 2);
    if (b.flag) b.flag.rotation.y = Math.sin(this.time * 2.5 + b.id) * 0.35;
    if (b.bounce > 0) {
      this.shadowBusy = true;
      b.bounce = Math.max(0, b.bounce - realDt);
      const k = Math.sin((0.6 - b.bounce) / 0.6 * Math.PI), s = this.levelScale(b);
      b.model.scale.set(s * (1 + k * 0.08), s * (1 - k * 0.06), s * (1 + k * 0.08));
    }
    if (b.animals) this.updateAnimals(b, dt);
    if (b.type === 'orchard') this.updateOrchard(b, dt);
    if (b.def.workshop) this.updateWorkshop(b, dt);
    if (b.model.userData.wheel) b.model.userData.wheel.rotation.x -= dt * (this.season() === 3 ? 0.15 : 0.9);
    if (b.model.userData.blades) b.model.userData.blades.rotation.z -= dt * 0.7;
    if (b.farm) {
      const F = b.farm;
      if (F.assetVer !== this.assetVer) { F.assetVer = this.assetVer; F.cells.forEach((_, i) => this.buildCell(b, i)); }
      F.cells.forEach((c, i) => {
        if (c.k && c.g < 1) {
          c.g = Math.min(1, c.g + dt * this.growRateK(b, c.k));
          if (c.g >= 1) this.rollRarity(b, c); // vừa chín: 5% Đặc biệt (nếu đủ điều kiện) · 15% Bội thu Vàng
        }
        const grp = b.plants && b.plants.userData.cells[i], key = c.k ? `${c.k}:${stageOf(c.g, true)}:${c.sp ? 2 : c.gold ? 1 : 0}` : '';
        if (!grp || grp.userData.key !== key) { const pop = grp && grp.userData.pop; const ng = this.buildCell(b, i); if (pop && pop.kind === 'in') ng.userData.pop = pop; }
        // nảy khi vừa gieo / rung nhẹ khi chạm
        const gg = b.plants.userData.cells[i];
        if (gg && gg.userData.pop) {
          const P = gg.userData.pop; P.t += dt;
          if (P.kind === 'in') { const t = Math.min(1, P.t / 0.35), e = 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2); gg.scale.setScalar(Math.max(0.05, e)); if (t >= 1) { gg.scale.setScalar(1); gg.userData.pop = null; } }
          else if (P.kind === 'wiggle') { const t = P.t / 0.3; gg.scale.set(1 + Math.sin(t * Math.PI) * 0.12, 1 - Math.sin(t * Math.PI) * 0.08, 1 + Math.sin(t * Math.PI) * 0.12); if (t >= 1) { gg.scale.setScalar(1); gg.userData.pop = null; } }
        }
      });
      this.syncField(F);
      const st = stageOf(F.growth, !!F.cur);
      // Lớn dần trong mỗi giai đoạn; chín thì đung đưa nhẹ
      if (b.plants && st) {
        const lo = [0, 0, 0.12, 0.35, 0.68, 1][st], hi = [0, 0.12, 0.35, 0.68, 1, 1][st];
        const k = st === 5 ? 1 : 0.82 + 0.18 * Math.min(1, (F.growth - lo) / Math.max(0.01, hi - lo));
        void k;
        // Ô chín đung đưa nhẹ theo gió (mạnh hơn khi bão) báo hiệu sẵn sàng thu hoạch
        const w = this.weather === 'storm' ? 0.13 : 0.06;
        b.plants.userData.cells.forEach((gg, i) => {
          if (!gg) return;
          const ripe = F.cells[i].k && F.cells[i].g >= 1;
          gg.children.forEach((c, j) => { if (!c.userData.base) return; c.rotation.z = ripe ? Math.sin(this.time * 2.1 + i * 0.7 + j + b.id) * w : 0; c.rotation.x = ripe ? Math.cos(this.time * 1.7 + i * 1.3 + j) * w * 0.6 : 0; });
        });
      }
    }
  }
  updateTree(t, dt, realDt) {
    if (t.state === 'falling' || t.state === 'growing' || t.state === 'clearing') this.shadowBusy = true; // cây đổ / mọc / gốc tan: bóng phải theo
    if (t.state === 'standing') {
      if (t.shake > 0) { t.shake -= realDt; t.mesh.rotation.z = Math.sin(this.time * 45) * 0.03; } else t.mesh.rotation.z = 0;
    } else if (t.state === 'falling') {
      t.t += dt;
      t.mesh.rotation.z = t.dir * Math.min(Math.PI / 2, t.t * t.t * 2.2);
      if (t.t > 1.4) {
        if (this.treeNearBuilding(t)) this.startClearing(t);
        else { t.mesh.visible = false; t.stump.visible = true; t.state = 'stump'; t.t = 0; }
      }
    } else if (t.state === 'clearing') {
      // Đứng yên một lúc rồi thu nhỏ dần và biến mất
      t.t += dt;
      const k = t.t < 1 ? 1 : Math.max(0.02, 1 - (t.t - 1) / (STUMP_FADE - 1));
      t.stump.scale.set(t.s * k, t.s * k * k, t.s * k);
      if (t.t >= STUMP_FADE) this.dropTree(t);
    } else if (t.state === 'stump') {
      t.t += dt;
      if (t.t > 100) {
        // Chốt chặn: nếu lúc mọc lại đã có công trình sát bên thì dọn luôn, không cho mọc xuyên tường
        if (this.treeNearBuilding(t)) this.startClearing(t);
        else { t.state = 'growing'; t.t = 0; t.mesh.visible = true; t.mesh.rotation.z = 0; t.stump.visible = false; this.regrowN++; }
      }
    } else if (t.state === 'growing') {
      t.t += dt;
      t.mesh.scale.setScalar(t.s * Math.max(0.05, Math.min(1, t.t / 6)));
      if (t.t >= 6) t.state = 'standing';
    }
  }
  updateVillager(v, dt) {
    v.t += dt;
    if (v.door && v.state !== 'door') this.doorAbort(v); // trạng thái bị đổi từ nơi khác: không để người tàng hình
    if (v.inside && !(v.state === 'think' || (v.state === 'work' && v.task === 'bake'))) this.revealInside(v); // Thợ bánh bị gọi đi việc khác
    if (v.state === 'sleep') {
      const b = v.sleepAt;
      if (this.fest || (!this.sleepTime() && (!b || !b.done || !this.buildings.includes(b)))) { v.state = 'think'; v.g.visible = true; v.sleepAt = null; v.wake = null; }
      else if (!this.sleepTime()) {
        // Thức dậy: chờ lượt (lệch nhau trong nhà), cửa mở xong mới hiện ra ở ngưỡng cửa
        const W = v.wake || (v.wake = { t: 0, delay: Math.random() * VB.doorStagger });
        W.t += dt;
        if (W.t < W.delay || (this.hasDoor(b) && (b.doorK || 0) < 1 && W.t < W.delay + VB.doorOpen * 3)) return;
        v.sleepAt = null;
        this.doorBegin(v, b, 'out', this.doorSpot(b, (Math.random() - 0.5) * 0.4));
      }
      else { v.wake = null; v.energy = Math.min(100, v.energy + dt * SLEEP_REGEN * (1 + this.restOf(v.sleepAt) + this.homeLvRest(v.sleepAt))); return; }
    }
    if (v.state === 'door') this.doorTick(v, dt);
    // Tối ngồi nghỉ bên lửa trại: hồi sức nhẹ, nhanh hơn khi quanh lửa trại có đèn, ghế, hoa
    if (v.state === 'work' && v.task === 'bench' && v.anim === 'sit') v.energy = Math.min(100, v.energy + dt * VB.benchRegen); // ghế băng: hồi sức mọi lúc
    if (v.state === 'work' && v.task === 'fire' && (v.anim === 'rest' || v.anim === 'sit' || v.anim === 'warm') && (this.hours() >= 18 || this.sleepTime()) && this.fireWarm()) v.energy = Math.min(100, v.energy + dt * 0.6 * (1 + this.cozyInfo().camp) * this.campRestMul());
    const mul = this.frameMul ?? this.workMul();
    if (v.state === 'skate') {
      v.skA += dt * 0.9; v.skT -= dt;
      v.x = POND.x + Math.cos(v.skA) * v.skR; v.z = POND.z + Math.sin(v.skA) * v.skR;
      v.g.rotation.y = Math.atan2(-Math.sin(v.skA), Math.cos(v.skA));
      if (v.skT <= 0 || this.season() !== 3) v.state = 'think';
    }
    if (v.state === 'think') this.decide(v);
    if (v.state === 'walk') {
      const tg = v.path[v.pi], last = v.pi >= v.path.length - 1;
      const dx = tg.x - v.x, dz = tg.z - v.z, d = Math.hypot(dx, dz);
      if (d < (last ? 0.12 : 0.4)) { if (last) this.next(v); else v.pi++; }
      else {
        const step = Math.min(d, WALK * mul * dt * (v.run ? VB.run : 1)); // chạy trú mưa: nhanh hơn
        v.x += dx / d * step; v.z += dz / d * step;
        v.g.rotation.y = lerpAngle(v.g.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 10));
      }
    } else if (v.state === 'work') {
      v.timer -= dt * mul * this.workBonus(v) * (v.energy < 25 ? 0.6 : 1) * (this.starving() ? SURV.hungryWork : 1);
      if (v.timer <= 0) { if (WORK_ANIMS[v.anim]) { this.gainXp(v); v.energy = Math.max(0, v.energy - 4 * (this.isCold(v) ? SURV.coldDrain : 1)); } this.next(v); }
    }
    // Cáo rình ruộng: người gần nhất quay về phía cáo (lệnh xoay ưu tiên); còn lại xoay mượt về việc đang làm
    const al = v.state !== 'door' && v.alarm && this.time < v.alarm.until && this.fox ? this.fox.g.position : null;
    if (v.state !== 'walk') { const fy = al ? Math.atan2(al.x - v.x, al.z - v.z) : v.faceY; if (fy !== undefined) v.g.rotation.y = lerpAngle(v.g.rotation.y, fy, Math.min(1, dt * 10)); }
    v.g.position.set(v.x, heightAt(v.x, v.z) + (v.sitY || 0), v.z);
    this.animate(v);
  }
  animate(v) {
    const p = v.g.userData.parts, t = v.t;
    let leg = 0, aL = 0, aR = 0, bob = 0;
    if (v.state === 'skate') { aL = aR = -1.4; leg = Math.sin(t * 3) * 0.35; bob = 0.03; }
    else if (v.state === 'walk' || (v.state === 'door' && v.door && v.door.ph !== 'open' && v.door.ph !== 'close')) {
      const s = Math.sin(t * 11);
      leg = s * 0.6; aL = -s * 0.5; aR = s * 0.5; bob = Math.abs(Math.cos(t * 11)) * 0.06;
      if (v.carry) { aL = aR = -0.5; }
    } else if (v.state === 'work') {
      if (v.anim === 'chop' || v.anim === 'mine' || v.anim === 'hammer') {
        const k = (t * (v.anim === 'hammer' ? 1.6 : 1.1)) % 1;
        aR = k < 0.7 ? -2.5 * (k / 0.7) : -2.5 * (1 - (k - 0.7) / 0.3);
        aL = aR * 0.5;
        if (v.anim === 'chop' && v.tree && k > 0.92) v.tree.shake = 0.15;
        if (v.lastK !== undefined && k < v.lastK) {
          this.sfx(v.anim === 'chop' ? 'chop' : v.anim === 'mine' ? 'mine' : 'hammer', v.x, v.z);
          // Lúc công cụ chạm: cây / đá nảy nhẹ ~0,12 giây và bắn 2–3 vụn (bể hạt dùng chung)
          const n = 2 + (Math.random() < 0.5 ? 1 : 0);
          if (v.anim === 'chop' && v.tree) { v.tree.shake = VB.hitLen; if (this.particles) this.particles.chips(v.tree.x, 0.9, v.tree.z, false, n); }
          if (v.anim === 'mine' && v.rock) { v.rock.hitT = VB.hitLen; if (this.particles) this.particles.chips(v.rock.x, 0.5, v.rock.z, true, n); }
        }
        v.lastK = k;
      } else if (v.anim === 'dance') {
        aL = aR = -2.5 + Math.sin(t * 6) * 0.4; bob = Math.abs(Math.sin(t * 6)) * 0.15;
      } else if (v.anim === 'play') {
        bob = Math.abs(Math.sin(t * 7)) * 0.18; aL = aR = -2.2 + Math.sin(t * 7) * 0.4;
      } else if (v.anim === 'fish') {
        aR = -1.0 + Math.sin(t * 1.3) * 0.08; aL = -0.5;
      } else if (v.anim === 'bake') {
        aR = aL = -1.1 + Math.sin(t * 5) * 0.35;
      } else if (v.anim === 'cook') {
        aR = -1.25 + Math.sin(t * 6) * 0.45; aL = -0.9 + Math.cos(t * 6) * 0.12; bob = Math.abs(Math.sin(t * 3)) * 0.012; // đảo nồi
      } else if (v.anim === 'warm') {
        aL = aR = -1.35 + Math.sin(t * 4) * 0.12; bob = Math.abs(Math.sin(t * 4)) * 0.02; // hơ tay, nhún nhẹ
      } else if (v.anim === 'farm') {
        aR = aL = -0.9 + Math.sin(t * 4) * 0.4; bob = -0.08;
      } else if (v.anim === 'herd') {
        aR = -1.3 + Math.sin(t * 1.6) * 0.15; aL = -0.2; bob = Math.sin(t * 2) * 0.015;
        v.g.rotation.y += Math.sin(t * 0.7) * 0.004;
      } else if (v.anim === 'shear') {
        aR = aL = -1.2 + Math.sin(t * 9) * 0.25; bob = -0.06;
      } else if (v.anim === 'sit') {
        aL = aR = -0.5; bob = -0.04; // ngồi trên băng ghế: chân duỗi ra trước (đặt bên dưới)
      } else if (v.anim === 'chat') {
        aR = -0.5 + Math.sin(t * 5) * 0.5; aL = -0.2 + Math.sin(t * 3.3) * 0.2; bob = Math.abs(Math.sin(t * 2.5)) * 0.03;
      } else bob = Math.sin(t * 2) * 0.015;
    }
    if (v.state === 'work' && v.anim === 'sit') { p.legL.rotation.x = p.legR.rotation.x = -1.45; } else { p.legL.rotation.x = leg; p.legR.rotation.x = -leg; }
    if (v.alarm && this.time < v.alarm.until && v.state !== 'walk') { aR = -2.8; aL = -0.4; } // giơ dụng cụ xua cáo
    p.armL.rotation.x = aL; p.armR.rotation.x = aR;
    // Quay đầu nhìn người đang chào (lệch tối đa ~50°)
    const lk = v.look && this.time < v.look.until ? Math.max(-0.9, Math.min(0.9, lerpAngle(0, Math.atan2(v.look.x - v.x, v.look.z - v.z) - v.g.rotation.y, 1))) : 0;
    if (p.head && p.head.rotation.y !== lk) p.head.rotation.y = lk;
    v.g.position.y += bob;
    const c = v.carry && v.carry.type;
    p.log.visible = c === 'wood'; p.stone.visible = c === 'stone'; p.food.visible = c === 'food' || c === 'crop' || c === 'wool' || !!v.meal;
  }
}
