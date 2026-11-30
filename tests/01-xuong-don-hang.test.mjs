// Kiểm tra headless: công thức, hàng đợi Xưởng, đơn hàng, lưu/tải bản cũ
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const G = await import(SRC + 'game.js');
const { Game, GOODS, RECIPES, CROPS, rawValue, DISHES, QUESTS } = G;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// 1) Giá món chế biến 2,5–3,5 lần giá thô, lãi/giây tăng theo bậc
let prevRate = 0;
for (const [k, r] of Object.entries(RECIPES)) {
  const raw = rawValue(r.need), ratio = GOODS[k].price / raw, rate = (GOODS[k].price - raw) / r.time;
  ok(ratio >= 2.5 && ratio <= 3.5, `${r.name}: giá ${GOODS[k].price} / thô ${raw.toFixed(1)} = ${ratio.toFixed(2)}x · lãi ${rate.toFixed(2)} xu/giây`);
  ok(rate > prevRate, `${r.name}: lãi/giây tăng dần`); prevRate = rate;
  ok(GOODS[k].food === 0 && GOODS[k].dish, `${r.name}: food = 0, dish`);
}

const scene = new THREE.Scene();
const mkWorld = () => createWorld(new THREE.Scene());
// 2) Bản lưu cũ: tạo làng, xoá các trường mới, tải lại
let g = new Game(scene, mkWorld(), null, {});
g.place('juicer', -10, -6, true);
const old = JSON.parse(g.serialize());
delete old.cheerUntil; delete old.cheerAmt; delete old.merchant;
for (const k of DISHES) delete old.goods[k];
for (const b of old.buildings) delete b.q;
let g2;
try { g2 = new Game(new THREE.Scene(), mkWorld(), old, {}); ok(true, 'Tải bản lưu cũ không lỗi'); } catch (e) { ok(false, 'Tải bản lưu cũ lỗi: ' + e.stack); }
const w2 = g2.buildings.find(b => b.type === 'juicer');
ok(w2 && Array.isArray(w2.queue) && w2.queue.length === 0, 'Xưởng bản cũ có hàng đợi rỗng');
ok(DISHES.every(k => g2.goods[k] === 0), 'Món chế biến mặc định 0');
ok(g2.cheerUntil === 0 && g2.cheerAmt === 0 && g2.merchant === null, 'cheer/merchant mặc định an toàn');
// bản lưu hỏng các trường mới
const bad = JSON.parse(JSON.stringify(old)); bad.merchant = { left: 50, of: 'x', od: [{ it: [['zzz', 3], 5] }, null] }; bad.buildings.find(b => b.t === 'juicer').q = [['zzz', 1], 'x', ['soup', 'NaN'], ['jam', 9999]];
let g3; try { g3 = new Game(new THREE.Scene(), mkWorld(), bad, {}); ok(true, 'Bản lưu có trường hỏng vẫn tải được'); } catch (e) { ok(false, 'Bản lưu hỏng ném lỗi: ' + e.stack); }
const w3 = g3.buildings.find(b => b.type === 'juicer');
ok(w3.queue.length === 2 && w3.queue[0].r === 'soup' && w3.queue[0].t === 0 && w3.queue[1].t === RECIPES.jam.time, 'Hàng đợi hỏng được lọc / kẹp: ' + JSON.stringify(w3.queue));
ok(g3.merchant && g3.merchant.orders.length === 3, 'Thương nhân hỏng đơn → tạo đơn mới');

// 3) Hàng đợi Xưởng
g = g2; const w = w2;
g.goods.cai = 10; g.goods.khoaitay = 10; g.res.wood = 50;
ok(g.enqueue(w, 'soup') === null, 'Đặt nấu súp');
ok(g.goods.cai === 8 && g.goods.khoaitay === 9, 'Trừ nguyên liệu khi đặt nấu');
ok(g.enqueue(w, 'bakedpotato') === null && g.res.wood === 49, 'Khoai nướng trừ 1 gỗ');
ok(g.enqueue(w, 'soup') === null, 'Món thứ 3');
ok(typeof g.enqueue(w, 'soup') === 'string', 'Không quá 3 món');
ok(typeof g.enqueue(w, 'jam') === 'string', 'Món chưa mở khoá bị chặn (dâu tây)');
ok(g.cancelCook(w, 2) && g.goods.cai === 8 && w.queue.length === 2, 'Huỷ món trả nguyên liệu');
for (let i = 0; i < 100; i++) g.updateWorkshop(w, 0.1);
ok(g.readyCount(w) === 1 && w.cooking, `Sau 10 giây: 1 món xong, đang nấu món 2 (ready=${g.readyCount(w)})`);
ok(w.badge && w.badge.visible, 'Huy hiệu hiện khi có món xong');
// lưu giữa chừng
const mid = JSON.parse(g.serialize());
const g4 = new Game(new THREE.Scene(), mkWorld(), mid, {});
const w4 = g4.buildings.find(b => b.type === 'juicer');
ok(w4.queue.length === 2 && g4.readyCount(w4) === 1 && Math.abs(w4.queue[1].t - w.queue[1].t) < 0.2, 'Lưu/tải giữa hàng đợi giữ nguyên tiến độ');
const r1 = g.collectWorkshop(w);
ok(r1.got === 1 && g.goods.soup === 1 && w.queue.length === 1, 'Thu 1 súp về kho');
for (let i = 0; i < 200; i++) g.updateWorkshop(w, 0.1);
ok(g.readyCount(w) === 1 && !w.cooking, 'Khoai nướng xong, hết khói');
// kho đầy: món nằm lại
const cap = g.produceCap(); g.goods.cai = cap;
const r2 = g.collectWorkshop(w);
ok(r2.got === 0 && r2.left === 1 && w.queue.length === 1, 'Kho đầy: món vẫn chờ ở Xưởng');
g.goods.cai = 8;
ok(g.collectWorkshop(w).got === 1 && g.goods.bakedpotato === 1, 'Thu khoai nướng');
ok(!w.badge.visible || (g.updateWorkshop(w, 0.1), !w.badge.visible), 'Ẩn huy hiệu khi đã thu hết');
// Bán nhanh phần dư không bán món chế biến
g.goods.soup = 3; g.sellSurplus();
ok(g.goods.soup === 3, 'Bán nhanh phần dư giữ lại món chế biến');
ok(g.sellGoods('soup', 1) === GOODS.soup.price && g.goods.soup === 2, 'Bán lẻ 1 món');
// pantry không ăn món chế biến
g.res.food = 0; g.cookPantry(); ok(g.goods.soup === 2, 'Dân làng không nấu món chế biến thành lương thực');

// 4) Đơn hàng thương nhân
g.questDone = g.questDone.map(() => true); // mở khoá dâu tây, thanh long
g.spawnMerchant();
const m = g.merchant;
ok(m.orders.length === 3 && m.orders[0].items.every(([k]) => GOODS[k].dish), 'Có Xưởng: đơn 1 là món chế biến ' + JSON.stringify(m.orders.map(o => o.items)));
ok(m.orders.some(o => o.items.some(([k]) => CROPS[k])), 'Có đơn nông sản tươi');
for (const o of m.orders) for (const [k, n] of o.items) g.goods[k] = (g.goods[k] || 0) + n;
const retail = o => o.items.reduce((s, [k, n]) => s + n * g.goodsPrice(k), 0);
const c0 = g.res.coins, h0 = g.happiness();
const d1 = g.deliverOrder(0);
ok(d1.coins === Math.round(1.35 * retail(m.orders[0])) && g.res.coins === c0 + d1.coins, `Đơn 1 trả ${d1.coins} xu (bán lẻ ${retail(m.orders[0])})`);
ok(g.happiness() >= Math.min(100, h0 + 3) || g.happiness() === 100, `Hạnh phúc tăng (${h0} → ${g.happiness()})`);
ok(g.deliverOrder(0).err, 'Không giao lại đơn đã giao');
// lưu khi đang dừng ở làng
m.phase = 'stay'; m.left = 120;
const ms = JSON.parse(g.serialize());
const g5 = new Game(new THREE.Scene(), mkWorld(), ms, {});
ok(g5.merchant && g5.merchant.phase === 'stay' && g5.merchant.orders[0].done && !g5.merchant.orders[1].done && g5.merchant.left === 120, 'Lưu/tải giữ Bảng Đơn Hàng');
ok(g5.merchant.offers.length === 3 && g5.merchant.offers.every(o => o.give), 'Lưu/tải giữ đổi hàng');
g.deliverOrder(1);
const seeds0 = { ...g.seeds }, coinsB = g.res.coins;
const d3 = g.deliverOrder(2);
ok(d3.bonus && d3.bonus.coins > 50 && Object.keys(d3.bonus.seeds).length > 0, 'Đủ 3/3: gói quà ' + JSON.stringify(d3.bonus));
ok(g.res.coins === coinsB + d3.coins + d3.bonus.coins, 'Cộng xu thưởng');
ok(Object.entries(d3.bonus.seeds).every(([k, n]) => g.seeds[k] === seeds0[k] + n), 'Cộng hạt giống miễn phí');
ok(g.stats.orders === 3 && g.stats.orderSets === 1, 'Đếm đơn cho nhiệm vụ');
// Không có Xưởng → chỉ nông sản tươi
const gn = new Game(new THREE.Scene(), mkWorld(), null, {});
gn.spawnMerchant();
ok(gn.merchant.orders.every(o => o.items.every(([k]) => CROPS[k] && gn.cropUnlocked(k))), 'Chưa có Xưởng: đơn chỉ gồm nông sản đã mở khoá');
ok(QUESTS.length >= 30, 'Nhiệm vụ mới thêm vào cuối: ' + QUESTS.length);
console.log(fails ? `\n${fails} FAIL` : '\nTất cả PASS');
process.exit(fails ? 1 : 0);
