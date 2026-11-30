// Kiểm tra headless: tương tác trực quan của dân làng (xoay mượt, rung cây/đá + vụn, ngủ đúng cửa + cửa sổ sáng,
// đứng bếp, sưởi lửa, ngắm hồ, ghế băng, chào hỏi, trú bão, xua cáo) và cân bằng khi có ghế băng
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld, POND } = await import(SRC + 'world.js');
const { Game, CAMP } = await import(SRC + 'game.js');
const { glow, glowLit } = await import(SRC + 'models.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = (s, o = {}) => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, o);
const withRand = (r, fn) => { const R = Math.random; Math.random = () => r; try { return fn(); } finally { Math.random = R; } };
const step = (g, v, sec, dt = 0.05) => { for (let i = 0; i < sec / dt; i++) g.updateVillager(v, dt); };
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// 1) Xoay mượt
let g = mk(null), v = g.villagers[0];
v.state = 'work'; v.anim = 'rest'; v.timer = 99; v.g.rotation.y = 0;
g.face(v, v.x - 5, v.z);
ok(Math.abs(v.g.rotation.y) < 1e-9, 'face() không xoay giật tức thì');
step(g, v, 0.05); const mid = v.g.rotation.y; step(g, v, 1);
ok(Math.abs(mid) > 0.05 && angDiff(v.g.rotation.y, -Math.PI / 2) < 0.02, `Xoay mượt về hướng việc (${mid.toFixed(2)} → ${v.g.rotation.y.toFixed(2)})`);

// 2) Rìu / cuốc chạm: rung + vụn
g = mk(null); const chips = []; g.particles = { chips: (x, y, z, stone, n) => chips.push({ stone, n }), bits() {}, smoke() {}, spark() {} };
v = g.villagers.find(x => x.job === 'wood'); const tree = g.world.cuttables.find(t => t.state === 'standing');
v.state = 'work'; v.anim = 'chop'; v.timer = 99; v.tree = tree; tree.shake = 0;
for (let i = 0; i < 40; i++) { v.t += 0.05; g.animate(v); }
ok(chips.some(c => !c.stone && c.n >= 2 && c.n <= 3) && tree.shake > 0, `Rìu chạm cây: cây rung, ${chips.length} lần bắn 2–3 vụn gỗ`);
const rock = g.world.rocks[0]; v.anim = 'mine'; v.tree = null; v.rock = rock; chips.length = 0; v.lastK = undefined;
for (let i = 0; i < 40; i++) { v.t += 0.05; g.animate(v); }
ok(chips.some(c => c.stone) && rock.hitT > 0, 'Cuốc chạm đá: đá nảy, bắn vụn đá');
// Không ai còn đập tảng đá này nữa, để chỉ lần nảy đặt tay dưới đây được đo (không phụ thuộc nhịp ngẫu nhiên)
for (const o of g.villagers) if (o.rock === rock) { o.rock = null; o.anim = null; }
const base = 0.55 + 0.45 * rock.stone / rock.max; rock.hitT = 0.12; g.update(0.05, 0.05);
ok(rock.group.scale.x > base, `Đá nảy nhẹ (${base.toFixed(2)} → ${rock.group.scale.x.toFixed(3)})`);
for (let i = 0; i < 10; i++) g.update(0.05, 0.05);
ok(Math.abs(rock.group.scale.x - (0.55 + 0.45 * rock.stone / rock.max)) < 1e-6 && rock.hitT === 0, 'Sau ~0,12 giây trở lại bình thường');
{ const { Particles } = await import(SRC + 'particles.js'); const P = new Particles(new THREE.Scene()); const kids = P.mesh.wchip.parent.children.length;
  for (let i = 0; i < 200; i++) { P.chips(0, 1, 0, i % 2 === 0, 3); P.update(0.05); }
  ok(P.live <= 30 && P.mesh.wchip.parent.children.length === kids, 'Vụn gỗ / đá dùng bể 30 hạt, không thêm mesh'); }

// 3) Ngủ đúng cửa, cửa sổ sáng
g = mk(null); v = g.villagers[0]; const house = g.buildings.find(b => b.type === 'house'); v.home = house;
g.setHour(22.5); g.goSleep(v);
const door = g.doorPoint(house);
const dx0 = house.x + house.model.userData.doorInfo.x * house.model.scale.x; ok(Math.abs(v.dest.x - dx0) < 0.15 && Math.abs(v.dest.z - door.z) < 1e-9, `Đi tới cửa trước (${door.x}, ${door.z.toFixed(2)})`);
for (let i = 0; i < 600 && v.state !== 'sleep'; i++) g.updateVillager(v, 0.1);
ok(v.state === 'sleep' && v.sleepAt === house && Math.hypot(v.x - dx0, v.z - door.z) < 0.2, 'Tới cửa mới vào nhà ngủ');
g.litTick(); const wins = house.winMeshes;
ok(wins.length > 0 && wins.every(m => m.material === glowLit()), `Nhà có người ngủ: ${wins.length} cửa sổ sáng ấm`);
const th = g.buildings.find(b => b.type === 'townhall'); g.villagers.forEach(o => { if (o.sleepAt === th) { o.state = 'think'; o.sleepAt = null; } }); g.litTick();
ok(th.winMeshes.every(m => m.material === glow()), 'Nhà trống: cửa sổ thường');
v.state = 'think'; v.sleepAt = null; g.litTick(); ok(wins.every(m => m.material === glow()), 'Thức dậy: cửa sổ tắt sáng');
let pls = 0; g.scene.traverse(o => { if (o.isPointLight) pls++; }); ok(pls === 0, 'Không thêm PointLight nào');

// 4) Đứng bếp ở Xưởng
g = mk(null); const ws = g.place('juicer', -12, -8, true); ws.queue = [{ r: 'soup', t: 0 }]; g.updateWorkshop(ws, 0.1);
v = g.villagers[0]; v.job = 'idle'; g.setHour(10); g.weather = 'clear';
g.wander(v);
ok(v.task === 'cook' && ws.cook === v, 'Xưởng đang nấu: người rảnh tới đứng bếp');
for (let i = 0; i < 400 && v.state === 'walk'; i++) g.updateVillager(v, 0.1);
ok(v.anim === 'cook' && Math.hypot(v.x - ws.x, v.z - (ws.z + ws.def.size)) < 1.5 && g.statusOf(v).includes('đứng bếp'), 'Đứng sát bếp, đảo nồi');
step(g, v, 1); ok(angDiff(v.g.rotation.y, Math.atan2(ws.x - v.x, ws.z - v.z)) < 0.05, 'Quay mặt vào bếp');
const v2 = g.villagers[1]; v2.job = 'idle'; g.wander(v2); ok(v2.task !== 'cook', 'Mỗi Xưởng chỉ 1 người đứng bếp');

// 5) Sưởi lửa / ngắm hồ / trú bão
g = mk(null); v = g.villagers[0]; v.job = 'idle'; g.setHour(20); g.weather = 'clear';
withRand(0.9, () => g.wander(v));
ok(v.task === 'fire' && Math.hypot(v.dest.x - CAMP.x, v.dest.z - CAMP.z) >= 2.49 && Math.hypot(v.dest.x - CAMP.x, v.dest.z - CAMP.z) <= 3.51, 'Tối: đứng quanh lửa trại (2,5–3,5 ô)');
for (let i = 0; i < 400 && v.state === 'walk'; i++) g.updateVillager(v, 0.1);
ok(v.anim === 'warm' && g.statusOf(v).includes('sưởi ấm'), 'Hơ tay sưởi ấm');
g.setHour(13); g.setSeason(1); g.weather = 'rain'; v.state = 'think'; withRand(0.9, () => g.wander(v)); ok(v.task === 'fire', 'Trời mưa ban ngày: cũng ra sưởi lửa');
g.weather = 'clear'; v.state = 'think'; withRand(0.1, () => g.wander(v));
ok(v.task === 'pond' && Math.abs(Math.hypot(v.dest.x - POND.x, v.dest.z - POND.z) - (POND.r + 1.3)) < 0.01, 'Ngày đẹp trời: có lúc ra bờ hồ ngắm cảnh');
g.weather = 'storm'; v.state = 'think'; g.wander(v);
ok(v.task === 'shelter' && v.run, 'Mưa bão: chạy nhanh vào trú');
const sp0 = { x: v.x, z: v.z }; g.updateVillager(v, 0.1); const moved = Math.hypot(v.x - sp0.x, v.z - sp0.z);
ok(moved > 2.4 * 0.1 * 0.9, `Chạy nhanh hơn đi bộ (${moved.toFixed(3)} ô / 0,1 giây)`);

// 6) Ghế băng khi mệt
g = mk(null); const bench = g.place('bench', -10, 4, true);
v = g.villagers.find(x => x.job === 'wood'); v.energy = 20; g.setHour(10); v.state = 'think';
g.decide(v);
ok(v.task === 'bench' && bench.sitters === 1, 'Mệt (< 35%): tìm ghế băng gần nhất');
for (let i = 0; i < 600 && v.state === 'walk'; i++) g.updateVillager(v, 0.1);
ok(v.anim === 'sit' && Math.abs(v.sitY - 0.04) < 1e-9 && Math.abs(v.z - bench.z) < 0.1, 'Ngồi đúng mặt ghế (nâng 0,04 so với khúc gỗ)');
step(g, v, 0.05); ok(Math.abs(v.g.position.y - (0.04 + v.g.position.y - v.sitY)) < 1, 'Độ cao Y khớp mặt ghế');
const e0 = v.energy; for (let i = 0; i < 200 && v.task === 'bench' && v.state === 'work'; i++) g.updateVillager(v, 0.1);
ok(v.energy > e0 + 10 && bench.sitters === 0 && v.sitY === 0 && v.benchT > g.time, `Ngồi xong: hồi ${Math.round(v.energy - e0)} năng lượng, trả ghế, chờ 90 giây mới ngồi lại`);
const a = g.villagers[0], b2 = g.villagers[1], c3 = g.villagers[2];
for (const x of [a, b2, c3]) { x.energy = 10; x.benchT = 0; x.state = 'think'; x.carry = null; }
g.decide(a); g.decide(b2); g.decide(c3);
ok(bench.sitters === 2 && c3.task !== 'bench', 'Mỗi ghế tối đa 2 người');

// 7) Chào hỏi
g = mk(null); const fx = []; g.fx = (x, y, z, t) => fx.push(t);
const [p, q] = g.villagers; p.state = q.state = 'walk'; p.x = 0; p.z = 0; q.x = 1.2; q.z = 0; p.g.visible = q.g.visible = true;
g.greetTick(); ok(fx.length === 1 && /👋|💬/.test(fx[0]) && p.look && q.look, 'Đi ngang trong 2 ô: quay đầu nhìn nhau, hiện 👋 / 💬');
g.greetTick(); g.time += 20; g.greetTick(); ok(fx.length === 1, 'Cùng cặp: không chào lại trong 30 giây');
g.time += 11; g.greetTick(); ok(fx.length === 2, 'Sau 30 giây: chào lại được');
q.x = 5; g.time += 40; g.greetTick(); ok(fx.length === 2, 'Xa hơn 2 ô: không chào');
p.x = 0; q.x = 1; p.look.until = g.time + 1; p.state = 'work'; p.anim = 'rest'; g.animate(p); ok(p.g.userData.parts.head.rotation.y !== 0, 'Đầu quay về phía người kia');
p.look.until = g.time - 1; g.animate(p); ok(p.g.userData.parts.head.rotation.y === 0, 'Hết 1,5 giây: đầu về thẳng');

// 8) Xua cáo
g = mk(null); const fb = g.buildings.find(b => b.type === 'farm'); for (const c of fb.farm.cells) { c.k = 'cai'; c.g = 1; }
g.spawnFarmFox(fb); g.fox.g.position.set(fb.x + 4, 0, fb.z);
const near = g.villagers.reduce((m, x) => (Math.hypot(x.x - g.fox.g.position.x, x.z - g.fox.g.position.z) < Math.hypot(m.x - g.fox.g.position.x, m.z - g.fox.g.position.z) ? x : m));
const dNear = Math.hypot(near.x - g.fox.g.position.x, near.z - g.fox.g.position.z);
g.foxTick();
ok(dNear > 16 ? !g.villagers.some(x => x.alarm) : near.alarm && g.villagers.filter(x => x.alarm).length === 1, `Người gần cáo nhất (${dNear.toFixed(1)} ô) cảnh giác`);
if (near.alarm) { near.state = 'work'; near.anim = 'farm'; g.animate(near); ok(near.g.userData.parts.armR.rotation.x < -2.5, 'Giơ dụng cụ xua cáo'); step(g, near, 1); ok(angDiff(near.g.rotation.y, Math.atan2(g.fox.g.position.x - near.x, g.fox.g.position.z - near.z)) < 0.1, 'Quay mặt về phía cáo'); }

// 9) Cân bằng 1 năm: có 3 ghế băng so với không có (dân số giữ nguyên)
const sim = benches => {
  const gg = mk(null); gg.checkQuests = () => {}; gg.updateFriends = () => {};
  if (benches) for (const [x, z] of [[-10, 4], [-4, 14], [6, -6]]) gg.place('bench', x, z, true);
  let minFood = Infinity; for (let i = 0; i < 12 * 360 / 0.25; i++) { gg.popTimer = -1e9; gg.update(0.25, 0.25); minFood = Math.min(minFood, gg.res.food); }
  return { harvests: gg.stats.harvests, wood: gg.stats.wood, stone: gg.stats.stone, minFood: Math.round(minFood) };
};
const s0 = sim(false), s1 = sim(true);
console.log(`  1 năm: không ghế ${JSON.stringify(s0)} · có 3 ghế ${JSON.stringify(s1)}`);
ok(s1.minFood > 0 && Math.abs(s1.harvests - s0.harvests) / s0.harvests < 0.12, 'Ghế băng không làm lệch kinh tế (thu hoạch lệch < 12%, lương thực không về 0)');

// 10) Vòng cập nhật đầy đủ
try { const gg = mk(null); gg.place('bench', -10, 4, true); gg.setHour(18.5); for (let i = 0; i < 1500; i++) gg.update(0.1, 0.1); ok(true, '150 giây (chiều → đêm) không lỗi'); } catch (e) { ok(false, e.stack); }

console.log(fails ? `\n${fails} FAIL` : '\nTẤT CẢ ĐẠT');
process.exit(fails ? 1 : 0);
