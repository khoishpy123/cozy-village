// Kiểm tra tích hợp (headless): Thợ bánh mở cửa vào làm trong Tiệm Bánh (ẩn người, nướng nhiều mẻ bên trong), lửa lò / khói,
// mở cửa bước ra khi hết ca / đổi việc, ra ngay ở bậc thềm khi lễ hội / "⏭ Sáng" / tiệm biến mất; chó mèo không đi xuyên tường
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game, DEFS } = await import(SRC + 'game.js');
const { ovenMat, makeBuilding } = await import(SRC + 'models.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const mk = () => {
  const g = new Game(new THREE.Scene(), createWorld(new THREE.Scene()), null, {});
  g.setHour(9); g.res.food = 5000;
  const near = (t, cx, cz) => { for (let r = 4; r <= 30; r += 0.5) for (let a = 0; a < 24; a++) { const p = g.snap(t, Math.round(cx + Math.cos(a / 24 * 6.283) * r) + 0.5, Math.round(cz + Math.sin(a / 24 * 6.283) * r) + 0.5); if (g.checkPlace(t, p.x, p.z).ok) return p; } return null; };
  const p = near('bakery', 0, 6), b = g.place('bakery', p.x, p.z, true);
  const v = g.villagers.find(o => o.job === 'idle') || g.villagers[0];
  g.setJob(v, 'bake');
  return { g, b, v };
};
const tick = (g, vs, dt) => { for (const v of vs) g.updateVillager(v, dt); g.updateDoors(dt); g.updateOvens(); };
const night = g => { g.clock = Math.floor(g.clock / 360) * 360 + 300; };
const ghost = g => g.villagers.filter(o => o.g.visible === false && o.state !== 'sleep' && !o.inside && !(o.state === 'door' && o.door && o.door.ph === 'wait'));

// 0) Mô hình: cửa bản lề, bậc thềm, miệng lò đổi vật liệu; củi nằm gọn trên bệ đá
{
  const m = makeBuilding('bakery'), di = m.userData.doorInfo, d = m.userData.doors;
  ok(d && d.length === 1 && d[0].userData.hs === 1 && di && di.x === -0.5 && di.lift.length === 2, 'Tiệm Bánh có cửa gắn bản lề (mở vào trong) và bậc thềm như Nhà ở');
  ok(m.userData.ovenMouth && m.userData.ovenMouth.material === ovenMat(false), 'Miệng lò mặc định nguội (vật liệu tối dùng chung)');
}

// 1) Vào tiệm: tới trước cửa, cửa mở, bước lên bậc rồi lên nền, ẩn người, cửa khép
const { g, b, v } = mk();
{
  const lift = b.model.userData.doorInfo.lift, sc = b.model.scale.x;
  let opened = 0, ys = new Set(), sawDoor = false;
  for (let i = 0; i < 4000 && !v.inside; i++) { tick(g, [v], 0.05); if (v.state === 'door') { sawDoor = true; ys.add(Math.round((v.sitY || 0) * 1000)); } opened = Math.max(opened, b.doorK || 0); }
  ok(sawDoor && v.inside === b && v.g.visible === false, 'Thợ bánh đi tới cửa, vào trong tiệm rồi ẩn người');
  ok(opened >= 1 && ys.has(Math.round(lift[0][1] * sc * 1000)) && ys.has(Math.round(lift[1][1] * sc * 1000)), 'Cửa mở hẳn khi bước vào, chân bước lên bậc thềm rồi lên nền tiệm');
  for (let i = 0; i < 40; i++) tick(g, [v], 0.05);
  ok((b.doorK || 0) === 0 && b.model.userData.doors[0].rotation.y === 0, 'Vào xong thì cửa khép lại');
}

// 2) Làm việc bên trong: ở lại qua nhiều mẻ, lò sáng, có khói, tooltip / trạng thái ghi rõ tên Thợ bánh
{
  const c0 = g.res.coins, baked0 = g.stats.baked; let seen = false;
  for (let i = 0; i < 700; i++) { tick(g, [v], 0.05); if (v.g.visible || v.inside !== b) seen = true; }
  ok(!seen && g.stats.baked - baked0 >= 4 && g.res.coins > c0, `Ở trong tiệm suốt 35 giây: nướng ${g.stats.baked - baked0} mẻ, không ra vào giữa chừng`);
  ok(b.ovenOn && b.model.userData.ovenMouth.material === ovenMat(true) && ovenMat(true).emissiveIntensity > 1.5, 'Miệng lò sáng (cam đỏ, phát sáng) khi có Thợ bánh bên trong');
  const i0 = ovenMat(true).emissiveIntensity; g.time += 0.37; g.updateOvens();
  ok(ovenMat(true).emissiveIntensity !== i0, 'Lửa lò nhấp nháy nhẹ theo thời gian');
  ok(g.bakersIn(b).includes(v) && /nướng bánh trong tiệm/.test(g.statusOf(v)), `Trạng thái Thợ bánh: "${g.statusOf(v)}"`);
}

// 2b) Khói ống khói (ambient.js): bốc dày khi lò đang nướng, không có khói khi lò nguội
{
  const { Ambient } = await import(SRC + 'ambient.js');
  const am = new Ambient(new THREE.Scene(), g); let n = 0; am.particles = { smoke: () => n++, spark() {}, bits() {}, chips() {} };
  const others = g.buildings.filter(o => o !== b && o.model.userData.smoke).map(o => [o, o.model.userData.smoke]);
  for (const [o] of others) o.model.userData.smoke = null; // chỉ đếm khói của Tiệm Bánh
  b.ovenOn = true; for (let i = 0; i < 200; i++) am.update(0.05, 0.05); const on = n;
  n = 0; b.ovenOn = false; for (let i = 0; i < 200; i++) am.update(0.05, 0.05); const off = n;
  for (const [o, sp] of others) o.model.userData.smoke = sp; b.ovenOn = true;
  ok(on >= 10 && off === 0, `Khói ống khói Tiệm Bánh: ${on} lần bốc khói trong 10 giây khi lò nướng, ${off} khi lò nguội`);
}

// 3) Hết ca (tới giờ ngủ): mở cửa từ bên trong, hiện ở ngưỡng cửa khi cửa đã mở, bước xuống bậc rồi đi tiếp; lò tắt
{
  night(g);
  let waitHidden = false, openWhenShown = true, shown = false, stepDown = false;
  for (let i = 0; i < 400 && (v.state === 'door' || v.inside || !shown); i++) {
    const wasHidden = !v.g.visible; tick(g, [v], 0.05);
    if (v.state === 'door' && v.door && v.door.ph === 'wait') waitHidden = waitHidden || !v.g.visible;
    if (wasHidden && v.g.visible) { shown = true; if ((b.doorK || 0) < 1 && b.model.userData.doors.length) openWhenShown = false; }
    if (v.state === 'door' && (v.sitY || 0) > 0) stepDown = true;
  }
  ok(waitHidden && shown && openWhenShown && stepDown, 'Hết ca: chờ cửa mở hẳn mới hiện ở ngưỡng cửa, bước xuống bậc thềm');
  ok(!v.inside && v.state !== 'door' && v.g.visible && (v.sitY || 0) === 0 && !b.ovenOn && b.model.userData.ovenMouth.material === ovenMat(false), 'Ra khỏi tiệm xong thì đi tiếp (về nhà ngủ), lò tắt');
}

// 4) Đổi việc khi đang trong tiệm: mở cửa bước ra như hết ca
{
  const { g, b, v } = mk();
  for (let i = 0; i < 4000 && !v.inside; i++) tick(g, [v], 0.05);
  g.setJob(v, 'idle');
  let doorOut = false; for (let i = 0; i < 300 && (v.inside || v.state === 'door' || !doorOut); i++) { tick(g, [v], 0.05); if (v.state === 'door' && v.door && v.door.mode === 'out') doorOut = true; }
  ok(doorOut && !v.inside && v.g.visible && v.state !== 'door' && !b.ovenOn, 'Hủy phân công khi đang trong tiệm: mở cửa bước ra, lò tắt');
}

// 5) Lễ hội bắt đầu (lúc một Thợ bánh trong tiệm, một người đang chờ ra): ra ngay ở bậc thềm, cửa đóng, không ai tàng hình
{
  const { g, b, v } = mk();
  for (let i = 0; i < 4000 && !v.inside; i++) tick(g, [v], 0.05);
  Object.assign(g, { festAvailable: () => true, canAfford: () => true, festReq: () => ({ okCozy: true, okDish: true }), takeFestDishes: () => {}, spend: () => {} });
  g.startFestival();
  for (let i = 0; i < 10; i++) g.update(0.05, 0.05);
  ok(!!g.fest && !v.inside && v.g.visible && (v.sitY || 0) === 0 && (b.doorK || 0) === 0 && ghost(g).length === 0, 'Lễ hội: Thợ bánh ra ngay ở bậc thềm, cửa đóng, không ai tàng hình');
}

// 6) "⏭ Sáng" bấm lúc Thợ bánh còn trong tiệm / đang ở ngưỡng cửa: tua xong cả làng ra ngoài, không ai kẹt hay tàng hình
{
  const { g, b, v } = mk();
  for (let i = 0; i < 4000 && !v.inside; i++) tick(g, [v], 0.05);
  night(g); tick(g, [v], 0.05); // vừa bắt đầu mở cửa ra
  g.skipping = true;
  for (let frame = 0; frame < 400 && g.skipping; frame++) { let left = 0.1 * 60; while (left > 0 && g.skipping) { const st = Math.min(0.5, left); g.update(st, st / 60); left -= st; if (!g.sleepTime()) g.skipping = false; } }
  for (let i = 0; i < 120; i++) g.update(0.05, 0.05);
  ok(!g.skipping && ghost(g).length === 0 && !g.villagers.some(o => o.state === 'door' && o.door && o.door.t > 5) && g.buildings.every(o => !(o.doorK > 0) || (g.doorWant && g.doorWant.has(o))), '⏭ Sáng khi Thợ bánh đang trong tiệm: tua tới sáng, không ai tàng hình / kẹt cửa, cửa đóng');
}

// 7) Cả ngày ở tốc độ x3 qua game.update: Thợ bánh vào làm, ra lúc tối, không ai tàng hình
{
  const { g, b, v } = mk(); g.setHour(7);
  let inside = 0, ghosts = 0, baked0 = g.stats.baked;
  for (let i = 0; i < 6000; i++) { g.update(0.15, 0.05); if (v.inside) inside++; ghosts += ghost(g).length; }
  ok(inside > 100 && g.stats.baked > baked0 && ghosts === 0, `Tua x3 cả ngày: Thợ bánh làm trong tiệm (${g.stats.baked - baked0} mẻ), không lần nào có người tàng hình`);
}

// 8) Tiệm biến mất (đặt lại làng / mô hình bị gỡ) khi đang ở trong: hiện ngay ngoài sân
{
  const { g, b, v } = mk();
  for (let i = 0; i < 4000 && !v.inside; i++) tick(g, [v], 0.05);
  g.buildings.splice(g.buildings.indexOf(b), 1);
  for (let i = 0; i < 200 && (v.inside || v.state === 'door'); i++) tick(g, [v], 0.05);
  ok(!v.inside && v.g.visible && v.state !== 'door', 'Tiệm biến mất khi Thợ bánh đang trong tiệm: hiện ra ngoài sân, không tàng hình');
}

// 9) Chó mèo đi vòng qua công trình: chủ đứng sau Tiệm Bánh, thú cưng ở trước, không lần nào đi vào vùng chiếm chỗ
for (const type of ['cat', 'dog']) {
  const { g, b, v } = mk(), s = DEFS.bakery.size;
  v.x = b.x; v.z = b.z - s - 1.4; v.g.rotation.y = 0;
  const p = g.spawnPet(type, v); p.x = b.x + 0.3; p.z = b.z + s + 1.2;
  let inside = 0;
  for (let i = 0; i < 600; i++) { g.updatePets(0.05); if (Math.abs(p.x - b.x) < s && Math.abs(p.z - b.z) < s) inside++; }
  const tx = v.x + Math.sin(v.g.rotation.y + (type === 'dog' ? 2.4 : -2.4)) * 1.1, tz = v.z + Math.cos(v.g.rotation.y + (type === 'dog' ? 2.4 : -2.4)) * 1.1;
  ok(inside === 0 && Math.hypot(p.x - tx, p.z - tz) < 1.6, `${type === 'cat' ? 'Mèo' : 'Chó'}: đi vòng qua Tiệm Bánh tới chỗ chủ, không xuyên tường (còn cách ${Math.hypot(p.x - tx, p.z - tz).toFixed(2)})`);
}

console.log(fails ? `\n${fails} kiểm tra lỗi` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
