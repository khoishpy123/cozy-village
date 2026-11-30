// Kiểm tra headless: cửa ra vào có bản lề, trình tự vào / ra nhà, nhiều người, tua nhanh, chỉnh giờ, lễ hội, lưu
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game } = await import(SRC + 'game.js');
const { makeBuilding, glowLit } = await import(SRC + 'models.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = () => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), null, {});
const tick = (g, vs, dt) => { for (const v of vs) g.updateVillager(v, dt); g.updateDoors(dt); };
const night = g => { g.clock = Math.floor(g.clock / 360) * 360 + 300; }; // ~23h
const morning = g => { g.clock = Math.floor(g.clock / 360) * 360 + 360 + 10; }; // ~5h35 hôm sau, không qua setHour
const doorRot = b => b.model.userData.doors.map(d => d.rotation.y);

// 1) Mô hình: bản lề ở mép khung, xoay vào trong
for (const [type, n] of [['house', 1], ['townhall', 2]]) {
  const m = makeBuilding(type, 0), ds = m.userData.doors, di = m.userData.doorInfo;
  ok(ds && ds.length === n && di, `${type}: ${n} cánh cửa gắn bản lề`);
  let inward = true, edge = true;
  for (const pv of ds) {
    const leaf = pv.children[0], lw = leaf.geometry.parameters.width;
    edge = edge && Math.abs(Math.abs(pv.position.x - di.x) - (n === 1 ? di.w / 2 : di.w / 2)) < 1e-6 && Math.abs(Math.abs(leaf.position.x) - (n === 1 ? di.w / 2 : di.w / 4)) < 1e-6;
    pv.rotation.y = pv.userData.hs * 78 * Math.PI / 180; m.updateMatrixWorld(true);
    const far = new THREE.Vector3(pv.userData.hs * (n === 1 ? di.w : di.w / 2), 0, 0.05).applyMatrix4(pv.matrixWorld);
    inward = inward && far.z < di.z - 0.3; void lw;
    pv.rotation.y = 0;
  }
  ok(edge, `${type}: trục xoay đặt ở mép khung, mesh lệch nửa bề rộng`);
  ok(inward, `${type}: mở 78° thì mép ngoài lùi vào trong nhà (không chạm người trên bậc thềm)`);
  let shadow = true; m.traverse(o => { if (o.isMesh && !(o.castShadow && o.receiveShadow)) shadow = false; });
  ok(shadow, `${type}: cánh cửa vẫn đổ / nhận bóng`);
}

// 2) Vào nhà: tới bậc thềm, quay mặt, cửa mở, bước vào, ẩn, đèn sáng, cửa khép
let g = mk(); const house = g.buildings.find(b => b.type === 'house'), di = house.model.userData.doorInfo;
let v = g.villagers[0]; v.home = house; night(g); g.goSleep(v);
const log = []; let openAtStand = null, hidAtInside = null, kAtStep = null, faced = null, litAtHide = null;
for (let i = 0; i < 2000 && !(v.state === 'sleep' && (house.doorK || 0) === 0 && log.includes('hide')); i++) {
  const ph0 = v.door && v.door.ph, vis0 = v.g.visible;
  tick(g, [v], 0.05);
  const ph = v.door && v.door.ph;
  if (ph !== ph0 && ph) log.push(ph);
  if (ph === 'open' && openAtStand === null) { openAtStand = Math.abs(v.z - (house.z + Math.min(di.stand * house.model.scale.x, house.def.size + 0.4))) < 1e-6; }
  if (ph === 'step' && kAtStep === null) { kAtStep = house.doorK; faced = Math.abs(Math.atan2(Math.sin(v.g.rotation.y - Math.PI), Math.cos(v.g.rotation.y - Math.PI))) < 0.2; }
  if (vis0 && !v.g.visible) { log.push('hide'); hidAtInside = v.state === 'sleep'; litAtHide = house.winMeshes.every(m => m.material === glowLit()); }
}
ok(log.join('>') === 'app>open>step>hide', `Trình tự vào nhà: ${log.join(' > ')}`);
ok(openAtStand, 'Cửa bắt đầu mở khi đã đứng ngay trước bậc thềm');
ok(faced, 'Quay mặt vào cửa trước khi bước vào');
ok(kAtStep >= 1, 'Cửa mở hẳn rồi mới bước qua ngưỡng');
ok(hidAtInside && litAtHide, 'Qua ngưỡng mới ẩn, cửa sổ sáng ấm ngay lúc đó');
ok((house.doorK || 0) === 0 && doorRot(house).every(r => r === 0), 'Cửa tự khép về đúng 0°');
ok(Math.abs(v.x - (house.x + di.x * house.model.scale.x)) < di.w * 0.25 && Math.abs(v.z - g.doorPoint(house).z) < 1e-9, 'Người ngủ được ghi vị trí ở ngoài sân (không kẹt trong tường)');

// 3) Thức dậy: cửa mở trước, hiện ở ngưỡng, bước ra, cửa khép rồi mới đi
morning(g); const wl = []; let visBeforeOpen = false, appearInside = null, closedBeforeThink = null;
for (let i = 0; i < 400 && v.state !== 'think' && wl[wl.length - 1] !== 'think'; i++) {
  const was = v.g.visible, st0 = v.state;
  tick(g, [v], 0.05);
  if (v.g.visible && !was) { appearInside = v.z < house.z + di.z * house.model.scale.x; if ((house.doorK || 0) < 1) visBeforeOpen = true; wl.push('appear'); }
  if (st0 === 'door' && v.state !== 'door') { closedBeforeThink = (house.doorK || 0) === 0; wl.push('think'); }
}
ok(!visBeforeOpen && appearInside, 'Cửa mở xong mới hiện, hiện từ phía trong ngưỡng cửa');
ok(closedBeforeThink, 'Cửa khép lại rồi mới đi làm');
ok(v.g.visible && !v.door, 'Ra khỏi nhà: hiện hình, không còn trạng thái cửa');

// 4) Nhiều người cùng nhà: cửa không khép khi còn người đang đi qua
g = mk(); const h2 = g.buildings.find(b => b.type === 'house'); const vs = g.villagers.slice(0, 3);
night(g); vs.forEach((o, i) => { o.home = h2; o.x = h2.x + (i - 1) * 2; o.z = h2.z + 6 + i * 1.2; g.goSleep(o); });
let shutWhileUsed = false, all = false;
for (let i = 0; i < 3000 && !all; i++) {
  tick(g, vs, 0.05);
  if (vs.some(o => o.door && o.door.ph === 'step') && (h2.doorK || 0) < 1 && vs.some(o => o.door && o.door.ph === 'step' && o.door.t > 0.3)) shutWhileUsed = true;
  all = vs.every(o => o.state === 'sleep') && (h2.doorK || 0) === 0;
}
ok(all, 'Ba người cùng nhà đều vào ngủ, cửa khép hẳn');
ok(!shutWhileUsed, 'Cửa giữ mở khi còn người đang bước qua ngưỡng');
morning(g); let exitShut = false, minK = 1, outN = 0;
for (let i = 0; i < 600 && vs.some(o => o.state !== 'think' && o.state !== 'walk' && o.state !== 'work'); i++) {
  tick(g, vs, 0.05);
  if (vs.some(o => o.door && o.door.ph === 'step' && o.z < o.door.sz) && (h2.doorK || 0) < 0.999) exitShut = true;
}
outN = vs.filter(o => o.g.visible && !o.door).length;
ok(outN === 3 && !exitShut, `Ba người lần lượt ra (${outN}/3), cửa không khép giữa chừng`);
ok((h2.doorK || 0) === 0 && doorRot(h2).every(r => r === 0) && g.doorBs.size === 0, 'Người cuối ra xong cửa đóng hẳn');

// 5) Tua x3 (bước 0,15) và bước lớn 0,5: không kẹt cửa mở hé
for (const dt of [0.15, 0.5]) {
  g = mk(); const hb = g.buildings.find(b => b.type === 'house'); const ws = g.villagers.slice(0, 3);
  night(g); ws.forEach(o => { o.home = hb; g.goSleep(o); });
  for (let i = 0; i < 4000 / dt * 0.05 && !(ws.every(o => o.state === 'sleep') && !(hb.doorK > 0)); i++) tick(g, ws, dt);
  const inOk = ws.every(o => o.state === 'sleep' && !o.g.visible) && (hb.doorK || 0) === 0;
  morning(g);
  for (let i = 0; i < 200 && ws.some(o => o.state === 'sleep' || o.state === 'door'); i++) tick(g, ws, dt);
  for (let i = 0; i < 5; i++) g.updateDoors(dt);
  ok(inOk && ws.every(o => o.g.visible && !o.door) && (hb.doorK || 0) === 0 && doorRot(hb).every(r => r === 0), `Bước ${dt}: vào / ra đầy đủ, cửa đóng đúng 0°`);
}

// 6) Bấm tua tới sáng giữa lúc đang vào: chốt ngay (vào hẳn, cửa đóng)
g = mk(); const h3 = g.buildings.find(b => b.type === 'house'); v = g.villagers[0]; v.home = h3; night(g); g.goSleep(v);
for (let i = 0; i < 2000 && !(v.door && v.door.ph === 'step'); i++) tick(g, [v], 0.05);
const midK = h3.doorK; g.skipping = true; g.update(0.5, 0.5);
ok(midK > 0 && v.state === 'sleep' && !v.g.visible && (h3.doorK || 0) === 0 && doorRot(h3).every(r => r === 0), 'Tua tới sáng: người đang vào được vào hẳn, cửa đóng ngay');
g.skipping = false;

// 7) Chỉnh giờ sang ban ngày giữa lúc đang ra: hiện ngay ngoài sân, cửa đóng
morning(g); for (let i = 0; i < 400 && !(v.door && v.door.ph === 'step'); i++) tick(g, [v], 0.05);
const wasStep = !!(v.door && v.door.ph === 'step'); g.setHour(10);
ok(wasStep && v.g.visible && !v.door && v.state === 'think' && (h3.doorK || 0) === 0 && Math.abs(v.z - g.doorPoint(h3).z) < 1e-9, 'Chỉnh giờ khi đang ra: đứng ngoài sân, cửa đóng ngay');

// 8) Việc khác giành người / lễ hội / xoá dân giữa chừng
g = mk(); const h4 = g.buildings.find(b => b.type === 'house'); v = g.villagers[0]; v.home = h4; night(g); g.goSleep(v);
for (let i = 0; i < 2000 && !(v.door && v.door.ph === 'step'); i++) tick(g, [v], 0.05);
g.release(v);
ok(!v.door && v.g.visible && v.state === 'think' && Math.abs(v.z - g.doorPoint(h4).z) < 1e-9, 'release(): huỷ lối cửa, người đứng ngoài sân');
for (let i = 0; i < 20; i++) g.updateDoors(0.05);
ok((h4.doorK || 0) === 0, 'Không còn ai đi qua: cửa tự khép');
g.goSleep(v); for (let i = 0; i < 2000 && !(v.door && v.door.ph === 'step'); i++) tick(g, [v], 0.05);
g.fest = { t: 0 }; tick(g, [v], 0.05); g.fest = null;
ok(!v.door && v.g.visible, 'Lễ hội bắt đầu giữa chừng: người hiện ra, không kẹt');
v.state = 'think'; g.goSleep(v); for (let i = 0; i < 2000 && !(v.door && v.door.ph === 'step'); i++) tick(g, [v], 0.05);
g.villagers.splice(g.villagers.indexOf(v), 1); for (let i = 0; i < 20; i++) g.updateDoors(0.05);
ok((h4.doorK || 0) === 0, 'Dân rời làng giữa chừng: cửa vẫn tự khép');
v.state = 'walk'; v.door = { b: h4, ox: 1, oz: 2 }; g.villagers.push(v); g.updateVillager(v, 0.05);
ok(!v.door && v.g.visible, 'Trạng thái bị đổi từ nơi khác: tự huỷ lối cửa, không tàng hình');

// 9) Lưu giữa lúc bước qua ngưỡng: ghi vị trí ngoài sân; tải lại không lỗi
g = mk(); const h5 = g.buildings.find(b => b.type === 'house'); v = g.villagers[0]; v.home = h5; night(g); g.goSleep(v);
for (let i = 0; i < 2000 && !(v.door && v.door.ph === 'step' && v.door.t > 0.2); i++) tick(g, [v], 0.05);
const sv = JSON.parse(g.serialize()).villagers[0], dp = g.doorPoint(h5);
ok(Math.abs(sv.z - dp.z) < 1e-9 && !('door' in sv), `Lưu giữa ngưỡng cửa: z = ${sv.z.toFixed(2)} (ngoài sân), không lưu trạng thái cửa`);
let g2 = null, err = null; try { g2 = new Game(new THREE.Scene(), createWorld(new THREE.Scene()), JSON.parse(g.serialize()), {}); } catch (e) { err = e; }
ok(!err && g2.villagers.every(o => !o.door && o.g.visible), 'Tải lại bản lưu không lỗi, không ai kẹt trạng thái cửa');

// 10) Nhà Chung hai cánh, người không nhà vào ngủ
g = mk(); const th = g.buildings.find(b => b.type === 'townhall'); v = g.villagers[0]; v.home = th; night(g); g.goSleep(v);
let maxK = 0; for (let i = 0; i < 3000 && !(v.state === 'sleep' && !(th.doorK > 0)); i++) { tick(g, [v], 0.05); maxK = Math.max(maxK, th.doorK || 0); }
ok(v.state === 'sleep' && maxK >= 1 && doorRot(th).every(r => r === 0), 'Nhà Chung: hai cánh mở rồi khép, người vào ngủ');
let pls = 0; g.scene.traverse(o => { if (o.isPointLight) pls++; }); ok(pls === 0, 'Không thêm PointLight');

// 11) Ngày đêm đầy đủ qua g.update (x1): không ai kẹt, không cửa nào hé
g = mk(); g.setHour(20);
const ajarT = new Map(); let ajarMax = 0, opened = 0;
for (let i = 0; i < 400 * 10; i++) { g.update(0.1, 0.1); for (const b of g.buildings) { if (b.doorK >= 1) opened++; const a = b.doorK > 0 && !(g.doorWant && g.doorWant.has(b)); const t = a ? (ajarT.get(b) || 0) + 0.1 : 0; ajarT.set(b, t); ajarMax = Math.max(ajarMax, t); } }
const stuck = g.villagers.filter(o => o.state === 'door' && o.door && o.door.t > 5).length, ajar = g.buildings.filter(b => b.doorK > 0 && !(g.doorWant && g.doorWant.has(b))).length;
const hidAwake = g.villagers.filter(o => !o.g.visible && o.state !== 'sleep').length;
ok(stuck === 0 && hidAwake === 0, `Một ngày đêm: không ai kẹt ở cửa / tàng hình khi thức (kẹt ${stuck}, ẩn ${hidAwake})`);
void ajar; ok(opened > 0 && ajarMax <= 0.31 + 1e-9, `Cả ngày đêm: cửa có mở (${opened} khung), không ai đi qua thì khép trong ${ajarMax.toFixed(2)} giây`);

console.log(fails ? `\n${fails} kiểm tra lỗi` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
