// Kiểm tra headless: gỡ làng NPC, 4 vùng đất của người chơi, bản lưu cũ có dữ liệu NPC
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld, ZONES } = await import(SRC + 'world.js');
const { Game, ZONE_COZY, ACH, RIVALS } = await import(SRC + 'game.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = (s, o = {}) => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, o);
const fs = await import('node:fs');
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Sc = new THREE.Vector3();
// Số cây rừng nền đang hiện trong bán kính r quanh tâm vùng
const forestIn = (g, zn, r) => { let n = 0; for (const m of Object.values(g.world.forest)) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); M.decompose(P, Q, Sc); if (Sc.x > 0.01 && Math.hypot(P.x - zn.x, P.z - zn.z) < r) n++; } return n; };
const ready = g => { const th = g.buildings.find(b => b.type === 'townhall'); th.level = 2; Object.assign(g.res, { coins: 1e5, wood: 1e5, stone: 1e5 }); g.cap = () => 1e7; g.cozyInfo = () => ({ total: 999, camp: 0, home: new Map(), farm: new Map(), campN: 0 }); return g; };

// 1) Không còn làng NPC
ok(!fs.existsSync(new URL('../src/npc.js', import.meta.url)), 'Đã xoá npc.js');
let g = mk(null);
ok(g.npc === undefined && !('npc' in JSON.parse(g.serialize())), 'Game không còn đối tượng / dữ liệu lưu NPC');
for (let i = 0; i < 6000; i++) g.update(0.1, 0.1); // 10 phút, qua các mốc NPC lập xóm cũ (ngày 1, 2, 4)
ok(g.zones.size === 0 && g.world.signs.every(s => s.visible), 'Sau 1,7 ngày: không xóm nào tự lập, 4 biển gỗ vẫn chờ mở');
ok(JSON.stringify(g.rivals()) === JSON.stringify(RIVALS), 'Bảng xếp hạng chỉ so với các làng xa có sẵn');

// 2) Vùng đất chưa mở: rừng, không xây được
g = mk(null);
const zn = ZONES[0];
ok(forestIn(g, zn, zn.r - 2) > 20, `Vùng chưa mở là rừng (${forestIn(g, zn, zn.r - 2)} cây trong vùng)`);
ok(!g.inBuildArea(zn.x, zn.z) && !g.canPlace('house', zn.x + 1, zn.z + 1), 'Chưa mở: không xây được');
// Điều kiện
let e = g.unlockZone(zn.id); ok(/Nhà Chung cấp 2/.test(e || ''), 'Cần Nhà Chung cấp 2');
g.buildings.find(b => b.type === 'townhall').level = 2; Object.assign(g.res, { coins: 1e5, wood: 1e5, stone: 1e5 }); g.cap = () => 1e7;
e = g.unlockZone(zn.id); ok(/40 điểm Ấm cúng/.test(e || ''), 'Cần 40 điểm Ấm cúng (vùng đầu tiên)');
ready(g); const c0 = { ...g.res }, cost = g.zoneCost();
ok(!g.unlockZone(zn.id) && g.zones.has(zn.id), 'Đủ điều kiện: mở được');
ok(g.res.coins === c0.coins - cost.coins && g.res.wood === c0.wood - cost.wood && g.res.stone === c0.stone - cost.stone, `Trừ ${cost.coins} xu, ${cost.wood} gỗ, ${cost.stone} đá (Ấm cúng không bị trừ)`);
ok(forestIn(g, zn, zn.r - 2) === 0, 'Mở xong: rừng giữa vùng đã dọn');
ok(!g.world.signs[0].visible, 'Biển gỗ ẩn đi');
ok(g.inBuildArea(zn.x, zn.z) && g.terrain.at(zn.x + 4.5, zn.z + 0.5) !== 'blocked', 'Địa hình cập nhật: vùng mới là đất xây');
{ let p = null; for (let dx = -10; dx <= 10 && !p; dx += 2) for (let dz = -10; dz <= 10 && !p; dz += 2) { const q = g.snap('house', zn.x + dx, zn.z + dz); if (g.canPlace('house', q.x, q.z)) p = q; }
  ok(!!p, `Đặt được Nhà Gỗ trong ${zn.name}${p ? ` (${p.x}, ${p.z})` : ''}`);
  let f = null; for (let dx = -10; dx <= 10 && !f; dx += 2) for (let dz = -10; dz <= 10 && !f; dz += 2) { const q = g.snap('farm', zn.x + dx, zn.z + dz); if (g.canPlace('farm', q.x, q.z)) f = q; }
  ok(!!f, 'Đặt được Ruộng Rau trong vùng mới'); }
ok(g.world.cuttables.filter(t => Math.hypot(t.x - zn.x, t.z - zn.z) < zn.r).length >= 10 && g.world.rocks.some(r => Math.hypot(r.x - zn.x, r.z - zn.z) < zn.r), 'Có cây để chặt và đá để khai thác trong vùng');
ok(!g.canPlace('house', ZONES[1].x, ZONES[1].z) && !g.inBuildArea(ZONES[1].x, ZONES[1].z), 'Vùng khác vẫn khoá');
ok(ZONE_COZY.join() === '40,80,120,160' && g.zoneCozy() === 80, 'Vùng thứ 2 cần 80 điểm Ấm cúng');
// Thành tựu đổi điều kiện
const A1 = ACH.find(a => a.id === 'zone'), A4 = ACH.find(a => a.id === 'zone4');
ok(A1.ok(g) && !A4.ok(g), 'Thành tựu "Đất mới" theo vùng đất của người chơi');

// 3) Lưu / tải: phát lại đúng thứ tự mở rộng + mở vùng (cây chặt được lưu theo thứ tự)
g = ready(mk(null));
g.expand(true); g.unlockZone(ZONES[2].id); g.expand(true); g.unlockZone(ZONES[0].id);
const n0 = g.world.cuttables.length, pos0 = g.world.cuttables.map(t => `${t.x.toFixed(2)},${t.z.toFixed(2)}`).join('|');
g.world.cuttables[n0 - 1].state = 'stump'; g.world.cuttables[n0 - 1].t = 33;
const s = JSON.parse(g.serialize());
ok(s.land.join() === `e,${ZONES[2].id},e,${ZONES[0].id}`, `Lưu thứ tự đất: ${s.land.join(' → ')}`);
g.world.expand(38, 0); // FLAT_R là biến cấp module: trả về bán kính gốc trước khi dựng thế giới mới (trình duyệt mỗi lần tải chỉ có 1 thế giới)
const g2 = mk(s);
ok(g2.world.cuttables.length === n0 && g2.world.cuttables.map(t => `${t.x.toFixed(2)},${t.z.toFixed(2)}`).join('|') === pos0, `Tải lại: ${n0} cây đúng vị trí, đúng thứ tự`);
ok(g2.world.cuttables[n0 - 1].state === 'stump' && g2.world.cuttables[n0 - 1].t === 33, 'Trạng thái cây trong vùng mới giữ nguyên');
ok(g2.zones.has(ZONES[2].id) && g2.zones.has(ZONES[0].id) && g2.expandLvl === 2 && forestIn(g2, ZONES[0], ZONES[0].r - 2) === 0, 'Tải lại: 2 vùng đã mở, rừng đã dọn, mở rộng làng cấp 2');

// 4) Bản lưu cũ có dữ liệu làng NPC
{ const base = mk(null); for (let i = 0; i < 64; i++) if (i % 9 === 0) { base.world.cuttables[i].state = 'stump'; base.world.cuttables[i].t = 50; }
  const old = JSON.parse(base.serialize()); delete old.land;
  old.npc = { east: { s: 6, k: 7, p: 0.4 }, south: { s: 3, k: -1, p: 0 } }; // dữ liệu NPC cũ
  old.trees = old.trees.concat(Array.from({ length: 28 }, () => ['stump', 80])); // cây của 2 xóm NPC chen vào
  old.rocks = old.rocks.concat([[ZONES[0].x + 3, ZONES[0].z + 2, 30], [ZONES[1].x - 4, ZONES[1].z, 30]]); // đá của xóm NPC
  const res0 = { ...old.res }, nb = old.buildings.length, nv = old.villagers.length;
  let g3; try { g3 = mk(old); ok(true, 'Bản lưu cũ có dữ liệu NPC: tải không lỗi'); } catch (err) { ok(false, err.stack); }
  ok(g3.buildings.length === nb && g3.villagers.length === nv && g3.res.coins === res0.coins && g3.res.wood === res0.wood, 'Giữ nguyên công trình, dân làng, tài nguyên');
  ok(g3.world.cuttables.slice(0, 64).every((t, i) => (i % 9 === 0 ? t.state === 'stump' : true)), 'Giữ trạng thái 64 cây gốc');
  ok(g3.world.cuttables.length === 64 && g3.zones.size === 0, 'Không sinh cây / mở vùng nào của xóm NPC cũ');
  ok(!g3.world.rocks.some(r => ZONES.some(z => Math.hypot(r.x - z.x, r.z - z.z) < z.r)), 'Đá của xóm NPC cũ trong vùng còn khoá: đã bỏ');
  const s3 = JSON.parse(g3.serialize()); ok(!('npc' in s3) && Array.isArray(s3.land), 'Lưu lại: không còn trường npc');
  for (let i = 0; i < 300; i++) g3.update(0.1, 0.1); ok(true, 'Chạy tiếp 30 giây không lỗi'); }

// 5) Thương nhân, Đoàn lữ hành, Lễ hội không phụ thuộc NPC
g = mk(null); g.spawnMerchant(); ok(!!g.merchant, 'Thương nhân vẫn ghé');
g.caravanDay = g.day(); g.setHour(9); g.survT = 1; g.updateSurvival(0, 0); ok(!!g.caravan, 'Đoàn lữ hành vẫn ghé');
g.setDay(2); Object.assign(g.res, { food: 999, wood: 999, coins: 9999 }); g.festReq = () => ({ ok: true, okCozy: true, okDish: true, year: 1, dishes: 0, fancy: 0 });
ok(!g.startFestival(), 'Lễ hội vẫn tổ chức được');
try { for (let i = 0; i < 600; i++) g.update(0.1, 0.1); ok(true, '60 giây cập nhật không lỗi'); } catch (err) { ok(false, err.stack); }

console.log(fails ? `\n${fails} FAIL` : '\nTẤT CẢ ĐẠT');
process.exit(fails ? 1 : 0);
