// Kiểm tra headless: cân bằng hàng rào, tặng món, sao & dụng cụ, bản lưu cũ
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game, DEFS, SKILL, FAVORITES } = await import(SRC + 'game.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = s => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, {});
let g = mk(null);

// 1) Hàng rào
ok(DEFS.fence.cozyPoints === 1, 'Hàng rào +1 Ấm cúng');
const farm = g.buildings.find(b => b.type === 'farm');
const rd = (x, z) => Math.hypot(Math.max(0, Math.abs(x - farm.x) - 3), Math.max(0, Math.abs(z - farm.z) - 3));
const spots = t => { const out = [], seen = new Set(); for (let x = farm.x - 8; x <= farm.x + 8; x++) for (let z = farm.z - 8; z <= farm.z + 8; z++) { const p = g.snap(t, x + 0.5, z + 0.5), k = p.x + ',' + p.z; if (seen.has(k) || rd(p.x, p.z) > 4) continue; seen.add(k); if (g.checkPlace(t, p.x, p.z).ok) out.push(p); } return out; };
for (const p of spots('fence').slice(0, 8)) g.place('fence', p.x, p.z, true);
let fi = g.cozyInfo().farm.get(farm);
ok(fi.fences === 8 && fi.n === 2 && Math.abs(fi.pct - 0.13) < 1e-9, `8 đoạn rào cạnh ruộng chỉ tính 2 → giảm ${Math.round(fi.pct * 100)}%`);
for (const [t, k] of [['bush', 0], ['flowers', 0], ['scarecrow', 0], ['bush', 1]]) { const p = spots(t)[0]; if (p) g.place(t, p.x, p.z, true); }
fi = g.cozyInfo().farm.get(farm);
ok(fi.n === 6 && Math.abs(fi.pct - 0.25) < 1e-9, `2 rào + bụi hoa, bồn hoa, bù nhìn, bụi hoa → n=${fi.n}, giảm ${Math.round(fi.pct * 100)}% (trần)`);
const aura = g.cozyAura('fence', spots('fence')[0].x, spots('fence')[0].z);
ok(aura.fenceFull === 1, 'Xem trước hàng rào: báo ruộng đã đủ 2 đoạn');

// 2) Tặng món
const byJob = j => g.villagers.find(v => v.job === j);
const farmer = byJob('farm'), wood = byJob('wood');
ok(FAVORITES.farm.includes('soup') && FAVORITES.wood[0] === 'pumpkinpie' && FAVORITES.stone[0] === 'dragonjuice' && FAVORITES.build[0] === 'bakedpotato' && FAVORITES.bake[0] === 'bakedpotato' && FAVORITES.herd.includes('jam'), 'Món yêu thích theo nghề');
g.goods.soup = 3; g.goods.jam = 1; g.goods.pumpkinpie = 0;
ok(g.giftDish(wood, 'pumpkinpie').err, 'Hết món thì báo lỗi');
wood.energy = 40; const m0 = g.mood(wood), x0 = wood.xp.wood || 0;
let r = g.giftDish(wood, 'soup');
ok(!r.fav && wood.energy === 65 && g.mood(wood) === Math.min(100, m0 + 8) && (wood.xp.wood || 0) === x0 + 15 && !g.eager(wood) && g.goods.soup === 2, `Món thường: +25 năng lượng, +8% tâm trạng (${m0}→${g.mood(wood)}), +15 KN`);
farmer.energy = 30; const fm0 = g.mood(farmer), fx0 = farmer.xp.farm || 0, b0 = g.workBonus(farmer);
r = g.giftDish(farmer, 'soup');
ok(r.fav && farmer.energy === 75 && g.mood(farmer) === Math.min(100, fm0 + 15) && (farmer.xp.farm || 0) === fx0 + 35, `Món yêu thích: +45 năng lượng, +15% tâm trạng, +35 KN`);
ok(g.eager(farmer) && Math.abs(farmer.eagerUntil - g.time - 360) < 1e-6, '⚡ Hăng hái 1 ngày (360 giây)');
console.log('  sao nông dân sau +35 KN:', g.skill(farmer), 'KN', farmer.xp.farm);
// 3) Sao & tốc độ
farmer.xp.farm = SKILL[2]; g.dress(farmer); farmer.eagerUntil = 0;
ok(g.skill(farmer) === 3 && Math.abs(g.workBonus(farmer) - 1.15) < 1e-9 && farmer.toolTier === 1, '3★: +15% tốc độ, dụng cụ thép');
farmer.xp.farm = SKILL[3] - 1; g.dress(farmer); g.addXp(farmer, 1);
ok(g.skill(farmer) === 4 && farmer.toolTier === 1, '4★ vẫn dụng cụ thép');
g.addXp(farmer, SKILL[4] - SKILL[3]);
ok(g.skill(farmer) === 5 && Math.abs(g.workBonus(farmer) - 1.3) < 1e-9 && farmer.toolTier === 2, '5★: +30% tốc độ, dụng cụ vàng (tự đổi khi lên sao)');
farmer.eagerUntil = g.time + 100; ok(Math.abs(g.workBonus(farmer) - 1.3 * 1.25) < 1e-9, '5★ + Hăng hái = ×1,625'); farmer.eagerUntil = 0;
// vật liệu đầu dụng cụ
const toolMats = v => { const out = []; v.g.userData.parts.toolG.traverse(o => { if (o.isMesh) out.push(o.material); }); return out; };
const mats = toolMats(farmer);
ok(mats.length === 2 && !mats[1].vertexColors && mats[1].color.getHexString() === 'ffd84a' && mats[1].emissiveIntensity > 0, 'Mesh đầu cuốc 5★ dùng vật liệu vàng ánh kim');
const wm = toolMats(wood); ok(wm.length === 1 && wm[0].vertexColors, 'Thợ đốn 1–2★: rìu một mesh gộp, màu gốc');
// may mắn 5★
let extra = 0; for (let i = 0; i < 4000; i++) extra += g.luck(farmer, 6) - 6;
ok(extra / 4000 > 0.08 && extra / 4000 < 0.12, `5★ thêm +1: ${(extra / 40).toFixed(1)}% (mục tiêu 10%)`);
let e2 = 0; for (let i = 0; i < 500; i++) e2 += g.luck(wood, 6) - 6; ok(e2 === 0, 'Dưới 5★ không có +1');
// tặng cho trẻ em / người ngủ
wood.state = 'sleep'; g.goods.soup = 1; ok(g.giftDish(wood, 'soup').err, 'Đang ngủ không tặng được'); wood.state = 'think';

// 4) Bản lưu
const sv = JSON.parse(g.serialize());
const g2 = mk(sv);
const f2 = g2.villagers[g.villagers.indexOf(farmer)], w2 = g2.villagers[g.villagers.indexOf(wood)];
ok(g2.skill(f2) === 5 && f2.toolTier === 2 && toolMats(f2)[1].color.getHexString() === 'ffd84a', 'Tải lại: 5★ vẫn cầm dụng cụ vàng');
ok(g2.mood(w2) === g.mood(wood), 'Tải lại: giữ tâm trạng sau khi được tặng');
farmer.eagerUntil = g.time + 200; const g3 = mk(JSON.parse(g.serialize()));
ok(g3.eager(g3.villagers[g.villagers.indexOf(farmer)]), 'Tải lại: giữ ⚡ Hăng hái');
// bản lưu cũ: không có eu/gu/ga, xp sẵn có → tự tính sao
const old = JSON.parse(g.serialize()); delete old.xpv; // bản lưu cũ: ngưỡng sao cũ
for (const o of old.villagers) { delete o.eu; delete o.gu; delete o.ga; delete o.gd; }
old.villagers[0].xp = { [old.villagers[0].j]: 60 };
old.villagers[1].xp = null;
let g4; try { g4 = mk(old); ok(true, 'Bản lưu cũ tải không lỗi'); } catch (e) { ok(false, 'Bản lưu cũ lỗi ' + e.stack); }
const v0 = g4.villagers[0];
ok(g4.skill(v0) === (g4.skilled(v0.job) ? 4 : 1) && v0.eagerUntil === 0 && v0.gladUntil === 0 && v0.gladAmt === 0, `Dân có 60 KN sẵn: ${g4.skill(v0)}★, buff mặc định 0`);
ok(g4.villagers[1].xp && typeof g4.villagers[1].xp === 'object', 'xp hỏng → {}');
ok(v0.toolTier === (g4.skilled(v0.job) ? 1 : 0), 'Dụng cụ theo sao tính lại khi tải');
console.log(fails ? `${fails} FAIL` : 'Tất cả PASS'); process.exit(fails ? 1 : 0);
