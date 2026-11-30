// Kiểm tra tích hợp (headless): cửa ra vào + bậc thềm chạy qua vòng lặp game.update thật — chân bước lên bậc,
// nhà không có cửa (mô hình .glb), lễ hội thật giữa chừng, tua x3, "⏭ Sáng", hàng rào / ghế hiên chừa lối cửa
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game } = await import(SRC + 'game.js');
const { makePorch } = await import(SRC + 'models.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = () => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), null, {});
const night = g => { g.clock = Math.floor(g.clock / 360) * 360 + 300; };
const morning = g => { g.clock = Math.floor(g.clock / 360) * 360 + 360 + 10; };
const tick = (g, vs, dt) => { for (const v of vs) g.updateVillager(v, dt); g.updateDoors(dt); };
const rot0 = b => (b.model.userData.doors || []).every(d => d.rotation.y === 0);

// 1) Chân bước lên bậc thềm rồi lên nền nhà; ẩn / ra ngoài thì về 0
{
  const g = mk(), h = g.buildings.find(b => b.type === 'house'), v = g.villagers[0], lift = h.model.userData.doorInfo.lift, sc = h.model.scale.x;
  v.home = h; night(g); g.goSleep(v);
  const seen = new Set(); let maxY = 0, neg = false;
  for (let i = 0; i < 3000 && v.state !== 'sleep'; i++) { tick(g, [v], 0.05); if (v.state === 'door') { seen.add(Math.round((v.sitY || 0) * 1000)); maxY = Math.max(maxY, v.sitY || 0); if ((v.sitY || 0) < 0) neg = true; } }
  ok(seen.has(Math.round(lift[0][1] * sc * 1000)) && Math.abs(maxY - lift[1][1] * sc) < 1e-9 && !neg, `Vào nhà: bước lên bậc thềm (${(lift[0][1] * sc).toFixed(3)}) rồi nền nhà (${(lift[1][1] * sc).toFixed(3)})`);
  ok(v.state === 'sleep' && (v.sitY || 0) === 0, 'Ẩn vào nhà: độ cao chân về 0');
  morning(g); let upOut = 0;
  for (let i = 0; i < 400 && v.state !== 'think'; i++) { tick(g, [v], 0.05); if (v.state === 'door') upOut = Math.max(upOut, v.sitY || 0); }
  ok(upOut > 0 && (v.sitY || 0) === 0 && v.g.visible, 'Ra nhà: bước xuống bậc, ra tới sân thì chân chạm đất');
}

// 2) Nhà không có cửa (mô hình .glb thay thế): vẫn vào / ra, không ai kẹt
{
  const g = mk(), h = g.buildings.find(b => b.type === 'house'), v = g.villagers[0];
  delete h.model.userData.doors; delete h.model.userData.doorInfo;
  v.home = h; night(g); g.goSleep(v);
  for (let i = 0; i < 3000 && v.state !== 'sleep'; i++) tick(g, [v], 0.05);
  const inOk = v.state === 'sleep' && !v.g.visible;
  morning(g); for (let i = 0; i < 400 && (v.state === 'sleep' || v.state === 'door'); i++) tick(g, [v], 0.05);
  ok(inOk && v.g.visible && !v.door && (v.sitY || 0) === 0, 'Nhà không có cửa: vẫn vào ngủ và ra được, không kẹt, không lún');
}

// 3) Lễ hội thật (startFestival) khi một người đang ở ngưỡng cửa và một người đang chờ ra
{
  const g = mk(), h = g.buildings.find(b => b.type === 'house'), [a, b] = g.villagers;
  a.home = b.home = h; night(g); g.goSleep(a); g.goSleep(b);
  for (let i = 0; i < 3000 && !(b.state === 'sleep'); i++) tick(g, [b], 0.05);
  for (let i = 0; i < 3000 && !(a.door && a.door.ph === 'step'); i++) tick(g, [a], 0.05);
  b.wake = { t: 0.5, delay: 2 }; // đang chờ lượt ra
  Object.assign(g, { festAvailable: () => true, canAfford: () => true, festReq: () => ({ okCozy: true, okDish: true }), takeFestDishes: () => {}, spend: () => {} });
  const r = g.startFestival();
  ok(!!g.fest, `Lễ hội bắt đầu thật (${typeof r === 'string' ? r : 'ok'})`);
  for (let i = 0; i < 10; i++) g.update(0.05, 0.05);
  ok([a, b].every(o => o.g.visible && !o.door && o.state !== 'sleep' && (o.sitY || 0) === 0) && (h.doorK || 0) === 0 && rot0(h), 'Lễ hội giữa chừng: cả hai ra sân, cửa đóng, không ai lún');
}

// 4) Cả đêm qua game.update ở tốc độ x3: ai cũng vào ngủ đủ, sáng ra đủ, cửa không mở hé quá lâu
{
  const g = mk(); g.setHour(21.5);
  const homes = g.buildings.filter(b => b.def.pop && b.done);
  let ajar = 0, ajarMax = 0, lit = 0;
  for (let i = 0; i < 2600; i++) {
    g.update(0.15, 0.05);
    let a = false; for (const b of homes) if (b.doorK > 0 && !(g.doorWant && g.doorWant.has(b))) a = true;
    ajar = a ? ajar + 0.15 : 0; ajarMax = Math.max(ajarMax, ajar);
    if (g.hours() > 23.5 && g.hours() < 24) lit = Math.max(lit, homes.filter(b => b.lit).length);
  }
  const hidden = g.villagers.filter(o => !o.g.visible && o.state !== 'sleep').length, stuck = g.villagers.filter(o => o.state === 'door' && o.door && o.door.t > 5).length;
  ok(lit > 0, `Đêm (x3): ${lit} nhà sáng cửa sổ có người ngủ`);
  ok(hidden === 0 && stuck === 0, `Tua x3 suốt đêm: không ai tàng hình khi thức (${hidden}), không ai kẹt ở cửa (${stuck})`);
  ok(ajarMax <= 0.45 + 1e-9, `Tua x3: cửa không người tự khép trong ${ajarMax.toFixed(2)} giây`);
}

// 5) "⏭ Sáng" giống main.js (bước 0,5 giây game, ~60 giây game mỗi giây thật) bắt đầu lúc nhiều người đang vào nhà
{
  const g = mk(); g.setHour(21.9);
  for (let i = 0; i < 400 && !g.villagers.some(o => o.state === 'door'); i++) g.update(0.1, 0.1);
  const midDoor = g.villagers.some(o => o.state === 'door');
  g.skipping = true;
  for (let frame = 0; frame < 400 && g.skipping; frame++) { let left = 0.1 * 60; while (left > 0 && g.skipping) { const st = Math.min(0.5, left); g.update(st, st / 60); left -= st; if (!g.sleepTime()) g.skipping = false; } }
  const afterSkip = { skipping: g.skipping, door: g.villagers.filter(o => o.state === 'door').length };
  for (let i = 0; i < 120; i++) g.update(0.05, 0.05);
  const out = g.villagers.filter(o => o.g.visible).length;
  ok(midDoor && !afterSkip.skipping, '⏭ Sáng bấm lúc có người đang ở ngưỡng cửa: tua xong tới sáng');
  ok(g.villagers.every(o => o.state !== 'sleep' || g.sleepTime()) && out === g.villagers.length && (g.doorBs ? [...g.doorBs].every(b => b.doorK <= 1) : true), `Sau khi tua: cả làng ra khỏi nhà (${out}/${g.villagers.length})`);
  for (let i = 0; i < 60; i++) g.update(0.05, 0.05);
  ok(g.buildings.every(b => !(b.doorK > 0) || (g.doorWant && g.doorWant.has(b))) && g.villagers.every(o => (o.sitY || 0) === 0 || o.state === 'door' || o.task === 'bench'), 'Sau khi tua: mọi cửa đóng, không ai lơ lửng / lún');
}

// 6) Hiên nhà (hàng rào, ghế + đèn) chừa đúng lối cửa lệch phải của Nhà Gỗ
{
  const dx = 0.5, fence = makePorch(2, 2, dx), bench = makePorch(3, 2, dx);
  const posts = fence.children.filter(c => c.geometry && c.geometry.parameters && c.geometry.parameters.height === 0.45);
  const rails = fence.children.filter(c => c.geometry && c.geometry.parameters && c.geometry.parameters.height === 0.05);
  const railBlocks = rails.some(r => Math.abs(r.position.x - dx) < r.geometry.parameters.width / 2 + 0.35);
  ok(posts.length > 0 && posts.every(p => Math.abs(p.position.x - dx) > 0.6) && !railBlocks, 'Hàng rào hiên: khoảng trống canh giữa cửa (không cột / thanh ngang chắn lối)');
  const seat = bench.children.find(c => c.geometry && c.geometry.parameters && c.geometry.parameters.width === 0.9);
  ok(seat && Math.abs(seat.position.x - dx) > 0.45 + 0.33, `Ghế hiên dời sang phía không có cửa (x = ${seat && seat.position.x.toFixed(2)})`);
}

console.log(fails ? `\n${fails} kiểm tra lỗi` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
