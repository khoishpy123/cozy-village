// Kiểm tra headless: nâng cấp tới cấp 5, Lửa trại, đột biến cây trồng 3 bậc, Sổ tay sưu tầm, bản lưu
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game, DEFS, CROPS, DISHES, SKILL, CODEX_JOBS, SPECIAL, GOLDEN_CHANCE, SPECIAL_CHANCE, HOUSE_REST } = await import(SRC + 'game.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = (s, o = {}) => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, o);
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const up = (g, b) => { Object.assign(g.res, { coins: 1e6, wood: 1e6, stone: 1e6 }); g.cap = () => 1e7; const r = g.startUpgrade(b); if (r && b.upgrading) g.finishUpgrade(b); return r; };

// 1) Nâng cấp tới cấp 5
let g = mk(null);
const house = g.buildings.find(b => b.type === 'house'), farm = g.buildings.find(b => b.type === 'farm');
ok(g.maxLevel(house) === 5 && g.maxLevel(farm) === 3 && DEFS.storehouse.maxLv === 5 && DEFS.juicer.maxLv === 5, 'Nhà ở, Nhà Kho, Xưởng: cấp 5; công trình khác giữ cấp 3');
const costs = []; for (let l = 1; l < 5; l++) { costs.push(g.upCost(house)); up(g, house); }
ok(house.level === 5 && !up(g, house), 'Nhà ở lên tới cấp 5 rồi dừng');
ok(costs.every((c, i) => i === 0 || (c.coins > costs[i - 1].coins && c.wood > costs[i - 1].wood && c.stone > costs[i - 1].stone)), `Chi phí tăng dần: ${costs.map(c => c.coins + '🪙').join(' → ')}`);
for (let l = 1; l < 4; l++) up(g, farm); ok(farm.level === 3, 'Ruộng vẫn tối đa cấp 3');
ok(near(g.homeLvRest(house), HOUSE_REST * 4), `Nhà cấp 5: ngủ hồi sức +${Math.round(g.homeLvRest(house) * 100)}%`);
{ const v = g.villagers[0]; v.state = 'sleep'; v.sleepAt = house; v.g.visible = false; v.energy = 10; g.setHour(23);
  const r0 = g.restOf(house); g.updateVillager(v, 1); const gained = v.energy - 10;
  ok(near(gained, 2 * (1 + r0 + 0.6), 1e-6), `Ngủ ở nhà cấp 5 hồi ${gained.toFixed(2)}/giây (cấp 1: ${(2 * (1 + r0)).toFixed(2)})`); }
const sh = g.place('storehouse', -12, -8, true), realCap = () => Game.prototype.cap.call(g), cap1 = realCap(); for (let l = 1; l < 5; l++) up(g, sh);
g.cap = Game.prototype.cap; ok(realCap() - cap1 === 600 && sh.level === 5, `Nhà Kho cấp 5: +${g.cap() - cap1} sức chứa so với cấp 1 (tổng ${g.cap()})`);
const ws = g.place('juicer', 14, -10, true);
const qs = []; for (let l = 1; l <= 5; l++) { qs.push(g.queueMax(ws)); if (l < 5) up(g, ws); }
ok(qs.join() === '3,4,5,6,7', `Xưởng: hàng đợi ${qs.join(' → ')} ô theo cấp`);
ok(near(g.cookTime(ws, 'soup') * 1.8, g.cookTime({ level: 1 }, 'soup'), 1e-9), 'Xưởng cấp 5 nấu nhanh gấp 1,8 lần');
g.goods.cai = 99; g.goods.khoaitay = 99; ws.queue = []; let n = 0; while (!g.enqueue(ws, 'soup')) n++;
ok(n === 7, `Xưởng cấp 5 xếp được ${n} món`);
ok(ws.flag && ws.deco && ws.deco.children.length <= 4, 'Huy hiệu cấp: cờ + núm, không quá 4 mesh');

// 2) Lửa trại
g = mk(null);
ok(g.campLevel === 1 && g.campR() === 6, 'Lửa trại cấp 1, vùng ấm cúng 6 ô');
const c1 = g.campUpCost(); Object.assign(g.res, { coins: 0 }); ok(g.upgradeCamp() && g.campLevel === 1, 'Thiếu tài nguyên: không nâng được');
Object.assign(g.res, { coins: 1e5, wood: 1e5, stone: 1e5 }); g.cap = () => 1e7;
const cc = []; while (g.campLevel < 5) { cc.push(g.campUpCost().coins); ok(!g.upgradeCamp(), `Lửa trại lên cấp ${g.campLevel}`); }
ok(g.upgradeCamp() && g.campLevel === 5 && g.campR() === 10 && near(g.campRestMul(), 1.6), 'Cấp 5: vùng 10 ô, nghỉ bên lửa +60%, không vượt cấp 5');
ok(cc.every((c, i) => i === 0 || c > cc[i - 1]) && c1.coins === cc[0], `Chi phí Lửa trại tăng dần: ${cc.join(' → ')} xu`);
// Đồ trang trí 8 ô cách lửa: cấp 1 không tính, cấp 5 tính
{ const a = mk(null); const L = a.place('lantern', 1, 9.5 - 9, true); a.cozyDirty = true; const n1 = a.cozyInfo().campN;
  a.campLevel = 5; a.cozyDirty = true; const n5 = a.cozyInfo().campN;
  ok(n1 === 0 && n5 === 1, `Đèn cách lửa ~8 ô: cấp 1 tính ${n1}, cấp 5 tính ${n5}`); void L; }
const sv = JSON.parse(g.serialize()); ok(sv.cl === 5 && mk(sv).campLevel === 5, 'Lưu → tải giữ cấp Lửa trại');
const old = JSON.parse(g.serialize()); delete old.cl; delete old.cx; ok(mk(old).campLevel === 1, 'Bản lưu cũ: Lửa trại cấp 1');

// 3) Đột biến 3 bậc
g = mk(null); const fb = g.buildings.find(b => b.type === 'farm');
const roll = (k, N = 20000) => { let sp = 0, gold = 0; for (let i = 0; i < N; i++) { const c = { k, g: 1, gold: false, sp: false }; g.rollRarity(fb, c); if (c.sp) sp++; else if (c.gold) gold++; } return [sp / N, gold / N]; };
g.setSeason(1); { const [sp, gd] = roll('cai'); ok(sp === 0 && Math.abs(gd - GOLDEN_CHANCE) < 0.01, `Cải mùa Hạ: không Đặc biệt, Vàng ${(gd * 100).toFixed(1)}%`); }
g.setSeason(0); { const [sp, gd] = roll('cai'); ok(Math.abs(sp - SPECIAL_CHANCE) < 0.006 && Math.abs(gd - 0.95 * 0.15) < 0.01, `Cải mùa Xuân: Đặc biệt ${(sp * 100).toFixed(1)}%, Vàng ${(gd * 100).toFixed(1)}%`); }
ok(!g.specialOk(fb, 'dautay') && !g.specialOk(fb, 'khoaitay'), 'Dâu / khoai: chưa có đèn, bù nhìn → không Đặc biệt');
g.place('lantern', fb.x + fb.def.size + 2, fb.z, true); g.place('scarecrow', fb.x - fb.def.size - 2, fb.z, true);
ok(g.specialOk(fb, 'dautay') && g.specialOk(fb, 'khoaitay'), 'Đặt Đèn Lồng + Bù Nhìn trong 4 ô: dâu và khoai có thể Đặc biệt');
g.setSeason(1); ok(g.specialOk(fb, 'thanhlong') && !g.specialOk(fb, 'bi'), 'Thanh long mùa Hạ, bí mùa Thu');
// Thu hoạch từng bậc
const harv = (tier) => { const gg = mk(null), b = gg.buildings.find(x => x.type === 'farm'); gg.yieldMul = () => 1; gg.setSeason(0);
  const c = b.farm.cells[0]; c.k = 'cai'; c.g = 1; c.gold = tier === 1; c.sp = tier === 2; gg.syncField(b.farm);
  const c0 = gg.res.coins, n0 = gg.goods.cai; const n = gg.harvestCell(b, 0, true); return { n, coins: gg.res.coins - c0, goods: gg.goods.cai - n0, cx: Object.keys(gg.codex), cell: { ...c } }; };
const h0 = harv(0), h1 = harv(1), h2 = harv(2);
ok(h0.n === 1 && h1.n === 2 && h2.n === 3, `Sản lượng 1 ô: Thường ${h0.n}, Vàng ${h1.n}, Đặc biệt ${h2.n}`);
ok(h0.coins === 0 && h1.coins === 2 && h2.coins === 1, 'Xu thưởng cải xanh: Vàng +2, Đặc biệt +1 (nửa giá)');
ok(h2.cx.includes('c:cai:2') && h1.cx.includes('c:cai:1') && h0.cx.includes('c:cai:0'), 'Thu hoạch ghi đúng bậc vào Sổ tay');
ok(!h2.cell.sp && !h2.cell.gold && !h2.cell.k, 'Thu xong: ô sạch cờ Đặc biệt');
// Hình 3D: Đặc biệt dùng chung hình khối, khác vật liệu
{ const gg = mk(null), b = gg.buildings.find(x => x.type === 'farm'); const c = b.farm.cells[1]; c.k = 'bi'; c.g = 1; c.sp = true; gg.buildCell(b, 1);
  const grp = b.plants.userData.cells[1], meshes = grp.children.filter(o => o.isMesh);
  const plain = b.farm.cells[2]; plain.k = 'bi'; plain.g = 1; gg.buildCell(b, 2); const pm = b.plants.userData.cells[2].children.filter(o => o.isMesh);
  ok(meshes[0].geometry === pm[0].geometry && meshes[0].material !== pm[0].material && grp.userData.key.endsWith(':2'), 'Ô Đặc biệt: cùng geometry, vật liệu ánh tím riêng, có vầng sáng'); }
// Lưu ô: 2 = Đặc biệt; bản cũ 1 = Vàng
{ const gg = mk(null), b = gg.buildings.find(x => x.type === 'farm'); b.farm.cells[0] = { k: 'cai', g: 1, gold: false, sp: true }; b.farm.cells[1] = { k: 'cai', g: 1, gold: true, sp: false };
  const s = JSON.parse(gg.serialize()), bs = s.buildings.find(o => o.t === 'farm');
  ok(bs.cs[0][2] === 2 && bs.cs[1][2] === 1, 'Lưu ô: Đặc biệt = 2, Vàng = 1');
  const g2 = mk(s), f2 = g2.buildings.find(x => x.type === 'farm');
  ok(f2.farm.cells[0].sp && !f2.farm.cells[0].gold && f2.farm.cells[1].gold && !f2.farm.cells[1].sp, 'Tải lại giữ đúng bậc');
  bs.cs[1][2] = true; const g3 = mk(s); ok(g3.buildings.find(x => x.type === 'farm').farm.cells[1].gold, 'Bản lưu cũ ghi true: vẫn là Vàng'); }

// 4) Sổ tay
g = mk(null);
ok(g.codexKeys('crops').length === 15 && g.codexKeys('dishes').length === 5 && g.codexKeys('jobs').length === 5, 'Sổ tay: 15 nông sản, 5 món ăn, 5 nghề');
ok(Object.keys(SPECIAL).length === 5 && CODEX_JOBS.join() === 'wood,stone,farm,fish,bake', '5 biến thể Đặc biệt, 5 nghề sản xuất');
const f9 = g.buildings.find(b => b.type === 'farm'), yb = g.yieldMul(f9);
for (const k of g.codexKeys('crops')) g.discover(k);
ok(g.codexDone('crops') && near(g.yieldMul(f9) / yb, 1.1, 1e-9), 'Đủ 15 nông sản: +10% sản lượng');
const p0 = g.goodsPrice('soup'), pc = g.goodsPrice('cai');
const ws2 = g.place('juicer', 14, -10, true); for (const d of DISHES) { ws2.queue = [{ r: d, t: 999 }]; g.collectWorkshop(ws2); }
ok(g.codexDone('dishes') && Math.abs(g.goodsPrice('soup') - p0 * 1.15) <= 1, `Thu đủ 5 món: món bán ${p0} → ${g.goodsPrice('soup')} xu`);
ok(g.goodsPrice('cai') === pc, 'Nông sản thô không đổi giá');
const v = g.villagers[0], wb = g.workBonus(v);
for (const j of CODEX_JOBS) { v.job = j; v.xp[j] = SKILL[4] - 1; g.addXp(v, 1); }
ok(g.codexDone('jobs'), '5 nghề đạt 5★: đủ nhóm Nghề');
v.job = 'wood'; ok(g.workBonus(v) > wb * 1.09, 'Đủ nhóm Nghề: +10% tốc độ làm việc');
ok(g.log.some(e => e.text.includes('Hoàn thành Sổ tay')), 'Hoàn thành nhóm: ghi Nhật ký');
const g4 = mk(JSON.parse(g.serialize())); ok(Object.keys(g4.codex).length === 25 && g4.codexDone('jobs') && g4.codexN === 0, 'Lưu → tải giữ đủ 25 mục, không tính là mục mới');
// Bản lưu cũ: ghi nhận lặng lẽ những gì đã làm
{ const s = JSON.parse(mk(null).serialize()); delete s.cx; s.stats.harv_cai = 3; s.stats.harv_bi = 1; s.goods.jam = 2; s.villagers[0].xp = { stone: 300 };
  const g5 = mk(s); ok(g5.codex['c:cai:0'] && g5.codex['c:bi:0'] && !g5.codex['c:cai:1'] && g5.codex['d:jam'] && g5.codex['j:stone'] && g5.codexN === 0, 'Bản lưu cũ: tự ghi nông sản đã thu, món đang có, nghề đã 5★');
  s.cx = { 'c:cai:2': 3, 'rac:x': 1 }; const g6 = mk(s); ok(g6.codex['c:cai:2'] === 3 && !g6.codex['rac:x'], 'Khoá lạ trong bản lưu bị bỏ qua'); }

// Xưởng cấp 5 đầy 7 món: lưu → tải giữ đủ
{ const gg = mk(null), w = gg.place('juicer', 14, -10, true); w.level = 5; w.queue = Array.from({ length: 7 }, (_, i) => ({ r: 'soup', t: i })); 
  const g2 = mk(JSON.parse(gg.serialize())), w2 = g2.buildings.find(b => b.type === 'juicer'); ok(w2.level === 5 && w2.queue.length === 7, 'Xưởng cấp 5 với 7 món: lưu → tải giữ đủ 7 món'); }
// Tỉ lệ: chỉ lớn tới cấp 3
{ const gg = mk(null), h = gg.buildings.find(b => b.type === 'house'); h.level = 5; gg.levelDeco(h); ok(Math.abs(h.model.scale.x - 1.1) < 1e-9, 'Nhà cấp 5: tỉ lệ ×1,1 như cấp 3 (không lấn ô bên)'); }
// Bảng lãi theo bậc mở khoá (kỳ vọng, có Vàng và Đặc biệt)
{ const rows = Object.entries(CROPS).map(([k, C]) => { const row = sp => { const pg = 0.15 * (1 - sp), E = 1 + pg + 2 * sp, coins = 2 * pg + Math.max(1, Math.round(C.price / 2)) * sp; return (C.price * E + coins) / C.grow; }; return [k, row(0), row(SPECIAL_CHANCE)]; });
  console.log('  Lãi kỳ vọng xu/giây (không / có điều kiện Đặc biệt): ' + rows.map(([k, a, b]) => `${k} ${a.toFixed(4)} / ${b.toFixed(4)}`).join(' · ')); }
// 5) Chạy cả vòng không lỗi
try { const gg = mk(null); for (let i = 0; i < 1200; i++) gg.update(0.1, 0.1); ok(true, '120 giây cập nhật không lỗi'); } catch (e) { ok(false, e.stack); }

console.log(fails ? `\n${fails} FAIL` : '\nTẤT CẢ ĐẠT');
process.exit(fails ? 1 : 0);
