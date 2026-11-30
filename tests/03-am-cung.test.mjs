// Kiểm tra headless: Độ Ấm Cúng, buff theo vùng, bản lưu cũ, bộ nhớ đệm
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game, DEFS, COZY_TIERS, CAMP } = await import(SRC + 'game.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = s => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, {});

// Điểm theo yêu cầu
const want = { bush: 5, fence: 1, bench: 8, lantern: 10, streetlamp: 10, well: 15, rockgarden: 15 };
ok(Object.entries(want).every(([k, v]) => DEFS[k].cozyPoints === v), 'cozyPoints đúng ví dụ: ' + JSON.stringify(want));
ok(Object.values(DEFS).filter(d => d.decor).every(d => d.cozyPoints > 0 && Array.isArray(d.zone)), 'Mọi món trang trí đều có cozy + zone');

let g = mk(null);
const farm = g.buildings.find(b => b.type === 'farm'), house = g.buildings.find(b => b.type === 'house');
console.log('farm', farm.x, farm.z, 'house', house.x, house.z);
const base = g.cozyInfo();
ok(base.total === 0 && base.tier === 0 && base.floor === 0, 'Làng mới: 0 điểm');
const placeOk = (t, x, z) => { const c = g.checkPlace(t, x, z); if (!c.ok) return null; return g.place(t, x, z, true); };
// tìm ô hợp lệ gần một điểm trong bán kính r
const near = (t, cx, cz, rmin, rmax, test) => { for (let r = rmin; r <= rmax; r += 0.5) for (let a = 0; a < 24; a++) { const x = Math.round(cx + Math.cos(a / 24 * 6.283) * r) + 0.5, z = Math.round(cz + Math.sin(a / 24 * 6.283) * r) + 0.5; const p = g.snap(t, x, z); if (g.checkPlace(t, p.x, p.z).ok && (!test || test(p.x, p.z))) return p; } return null; };
// Đất Màu Mỡ: 2 hàng rào cạnh ruộng
const rd = (x, z, b) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.def.size), Math.max(0, Math.abs(z - b.z) - b.def.size));
const r0 = g.growRateK(farm, 'cai');
let p1 = near('fence', farm.x, farm.z, 3.5, 6, (x, z) => rd(x, z, farm) <= 4); g.place('fence', p1.x, p1.z, true);
let p2 = near('bush', farm.x, farm.z, 3.5, 6, (x, z) => rd(x, z, farm) <= 4); g.place('bush', p2.x, p2.z, true);
const fi = g.cozyInfo().farm.get(farm);
ok(fi.n === 2 && Math.abs(fi.pct - 0.13) < 1e-9, `Ruộng có 2 món cạnh: giảm ${Math.round(fi.pct * 100)}% thời gian`);
const r1 = g.growRateK(farm, 'cai');
ok(Math.abs(1 / r1 - (1 / r0) * (1 - 0.13)) < 1e-6, `Thời gian lớn giảm đúng 13% (${(1 / r0).toFixed(1)} → ${(1 / r1).toFixed(1)} giây)`);
// trần 25%
for (let i = 0; i < 8; i++) { const p = near('fence', farm.x, farm.z, 3.5, 7, (x, z) => rd(x, z, farm) <= 4); if (p) g.place('fence', p.x, p.z, true); }
{ const o = g.cozyInfo().farm.get(farm); ok(o.fences > 2 && o.n === o.fences - o.fences + 2 + (o.n - 2) && o.n === 3 && Math.abs(o.pct - 0.16) < 1e-9, `Hàng rào chỉ tính 2 đoạn (${o.fences} đoạn + 1 bụi hoa → n=${o.n}), Đất Màu Mỡ ${Math.round(o.pct * 100)}%`); }
// Hàng rào xa ruộng không tính
const far = near('fence', farm.x, farm.z, 9, 14, (x, z) => rd(x, z, farm) > 4.5);
const nBefore = g.cozyInfo().farm.get(farm).n; g.place('fence', far.x, far.z, true);
ok(g.cozyInfo().farm.get(farm).n === nBefore, 'Hàng rào ngoài 4 ô không tính cho ruộng');
// Hồi sức: đèn lồng + ghế cạnh lửa trại
const camp0 = g.cozyInfo().camp;
const pl = near('lantern', CAMP.x, CAMP.z, 3, 7, (x, z) => Math.hypot(Math.max(0, Math.abs(x - CAMP.x) - 1), Math.max(0, Math.abs(z - CAMP.z) - 1)) <= 6); g.place('lantern', pl.x, pl.z, true);
const pb = near('bench', CAMP.x, CAMP.z, 3, 7, (x, z) => Math.hypot(Math.max(0, Math.abs(x - CAMP.x) - 1), Math.max(0, Math.abs(z - CAMP.z) - 1)) <= 6); g.place('bench', pb.x, pb.z, true);
const cz = g.cozyInfo();
ok(camp0 === 0 && cz.campN >= 2 && Math.abs(cz.camp - 0.25) < 1e-9, `Lửa trại có ${cz.campN} món: hồi sức +${Math.round(cz.camp * 100)}%`);
// Nhà: bụi hoa sát nhà
const ph = near('bush', house.x, house.z, 3, 7, (x, z) => Math.hypot(Math.max(0, Math.abs(x - house.x) - 1), Math.max(0, Math.abs(z - house.z) - 1)) <= 6); g.place('bush', ph.x, ph.z, true);
ok(g.restOf(house) >= 0.2 && g.restOf(house) <= 0.45, `Nhà gỗ ngủ ngon +${Math.round(g.restOf(house) * 100)}%`);
// Hồi sức khi ngủ nhanh hơn
const v = g.villagers[0]; g.setHour(23);
const sleepFor = (home) => { v.state = 'sleep'; v.sleepAt = home; v.energy = 0; for (let i = 0; i < 100; i++) g.updateVillager(v, 0.1); return v.energy; };
const plain = g.place('house', ...Object.values(near('house', -20, -14, 0, 10) || { x: -22, z: -16 }), true);
const eP = sleepFor(plain), eB = sleepFor(house);
ok(g.restOf(plain) === 0 && Math.abs(eP - 20) < 0.5, `Nhà không trang trí: 10 giây ngủ hồi ${eP.toFixed(1)}`);
ok(eB > eP * 1.19 && eB <= eP * 1.46, `Nhà ấm cúng: 10 giây ngủ hồi ${eB.toFixed(1)} (+${Math.round((eB / eP - 1) * 100)}%)`);
// Tổng điểm, mốc và hạnh phúc tối thiểu
const tot = g.buildings.filter(b => b.done && b.def.cozyPoints).reduce((s, b) => s + b.def.cozyPoints, 0);
ok(g.cozyInfo().total === tot, `Tổng Độ Ấm Cúng ${tot}`);
while (g.cozyInfo().total < 80) { const p = near('well', 10, -10, 0, 25); g.place('well', p.x, p.z, true); }
ok(g.cozyInfo().tier >= 2 && g.cozyInfo().floor >= 40, `Đạt cấp ${g.cozyInfo().tier}: sàn hạnh phúc ${g.cozyInfo().floor}%`);
g.hungry = true; ok(g.happiness() >= g.cozyInfo().floor, `Đói vẫn giữ hạnh phúc ≥ sàn (${g.happiness()}%)`);
g.hungry = false;
// Bộ nhớ đệm: không tính lại mỗi khung
const c1 = g.cozyInfo(); for (let i = 0; i < 50; i++) g.update(0.05, 0.05);
ok(g.cozyInfo() === c1, 'Không tính lại khi không đặt/xây gì (dùng bộ nhớ đệm)');
// Công trình đang xây không tính điểm
const pend = near('bench', 15, 15, 0, 20); const pb2 = g.place('bench', pend.x, pend.z, false);
ok(g.cozyInfo().total === c1.total, 'Đồ trang trí chưa xây xong chưa được tính');
g.complete(pb2, true); ok(g.cozyInfo().total === c1.total + 8, 'Xây xong thì tính ngay');
// Xem trước vùng
const aura = g.cozyAura('fence', p1.x, p1.z);
ok(aura && aura.farm && aura.farms.includes(farm) && !aura.rest, 'Xem trước: hàng rào cạnh ruộng sáng viền ruộng');
const aura2 = g.cozyAura('lantern', pl.x, pl.z);
ok(aura2.rest && aura2.camp, 'Xem trước: đèn lồng gần lửa trại sáng vòng lửa trại');
ok(g.cozyAura('house', 0, 0) === null, 'Công trình thường không có vòng');
// Bản lưu cũ (không có trường mới): tải lại tính đúng ngay
const old = JSON.parse(g.serialize());
const g2 = mk(old);
const f2 = g2.buildings.find(b => b.type === 'farm' && b.x === farm.x && b.z === farm.z), h2 = g2.buildings.find(b => b.x === house.x && b.z === house.z);
ok(g2.cozyInfo().total === g.cozyInfo().total && g2.cozyInfo().tier === g.cozyInfo().tier, `Tải lại: tổng ${g2.cozyInfo().total}, cấp ${g2.cozyInfo().tier}`);
ok(g2.fertileOf(f2) === g.fertileOf(farm) && g2.restOf(h2) === g.restOf(house) && g2.cozyInfo().camp === g.cozyInfo().camp, 'Tải lại: buff ruộng / nhà / lửa trại giữ nguyên');
console.log(fails ? `${fails} FAIL` : 'Tất cả PASS'); process.exit(fails ? 1 : 0);
