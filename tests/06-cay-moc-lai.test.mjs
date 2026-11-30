// Kiểm tra headless: cây gần công trình không mọc lại, dọn gốc khi xây mới, tải bản lưu cũ
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game, DEFS, TREE_CLEAR_R, clearsTrees } = await import(SRC + 'game.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = s => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, {});
const edge = (t, b) => Math.hypot(Math.max(0, Math.abs(t.x - b.x) - b.def.size), Math.max(0, Math.abs(t.z - b.z) - b.def.size));
const tick = (g, t, sec) => { for (let i = 0; i < sec * 10; i++) g.updateTree(t, 0.1, 0.1); };
const chop = t => { t.state = 'falling'; t.t = 0; t.dir = 1; };
// Tìm chỗ đặt hợp lệ cho `type` sao cho mép cách cây t khoảng 1–3 ô
const spotNear = (g, type, t) => {
  for (let r = 1; r < 9; r += 0.5) for (let a = 0; a < 6.28; a += 0.3) {
    const p = g.snap(type, t.x + Math.cos(a) * (r + DEFS[type].size), t.z + Math.sin(a) * (r + DEFS[type].size));
    const fake = { x: p.x, z: p.z, def: DEFS[type] };
    const e = edge(t, fake);
    if (e >= 1 && e <= 3 && g.checkPlace(type, p.x, p.z).ok) return p;
  }
  return null;
};

// 0) Phân loại công trình giữ đất
ok(clearsTrees(DEFS.house) && clearsTrees(DEFS.farm) && clearsTrees(DEFS.storehouse) && clearsTrees(DEFS.juicer) && clearsTrees(DEFS.bridge) && clearsTrees(DEFS.rockgarden), 'Nhà, Ruộng, Kho, Xưởng, Cầu, Tiểu cảnh lớn đều giữ đất');
ok(!clearsTrees(DEFS.fence) && !clearsTrees(DEFS.streetlamp) && !clearsTrees(DEFS.flowers), 'Hàng rào, đèn, bồn hoa không tính');

// 1) Làng mới: đếm cây có thể mọc lại
let g = mk(null);
const live = g => g.world.cuttables.filter(t => t.state !== 'removed');
const regrow = g => live(g).filter(t => !g.treeNearBuilding(t)).length;
console.log(`  Làng mới: ${live(g).length} cây chặt được, ${regrow(g)} cây sẽ mọc lại sau khi chặt`);

// 2) Cây trong rừng: chu kỳ cũ
const far = live(g).find(t => t.state === 'standing' && !g.treeNearBuilding(t));
chop(far); tick(g, far, 2);
ok(far.state === 'stump' && far.stump.visible && !far.mesh.visible, 'Cây xa công trình: đổ xong còn gốc');
tick(g, far, 100.5); ok(far.state === 'growing' && far.mesh.visible && !far.stump.visible, 'Sau 100 giây: thành cây non');
tick(g, far, 7); ok(far.state === 'standing' && Math.abs(far.mesh.scale.x - far.s) < 1e-6, 'Cây non lớn hẳn');

// 3) Cây gần công trình: gốc tan, không mọc lại
const tA = live(g).find(t => t.state === 'standing' && t !== far && spotNear(g, 'house', t));
const pA = spotNear(g, 'house', tA);
const hA = g.place('house', pA.x, pA.z, true);
ok(tA.state === 'standing' && g.treeNearBuilding(tA), `Cây đứng cạnh nhà mới vẫn giữ nguyên (mép cách ${edge(tA, hA).toFixed(1)} ô)`);
chop(tA); tick(g, tA, 1.5);
ok(tA.state === 'clearing' && tA.stump.visible && !tA.mesh.visible, 'Chặt cây sát nhà: gốc bắt đầu tan');
tick(g, tA, 1.5); const midScale = tA.stump.scale.x;
tick(g, tA, 1.6);
ok(midScale < tA.s && midScale > 0, `Gốc thu nhỏ dần (${(midScale / tA.s * 100).toFixed(0)}%)`);
ok(tA.state === 'removed' && !tA.stump.visible && !tA.mesh.visible, 'Sau 3 giây: gốc biến mất hẳn');
tick(g, tA, 200); ok(tA.state === 'removed', 'Không bao giờ mọc lại');
// Ô đất cây cũ xây được: cây cách mép nhà ~3–4 ô, đặt Bồn Hoa đúng chỗ gốc cũ
{
  let tG = null, pG = null;
  for (const t of live(g)) {
    if (t.state !== 'standing' || g.treeNearBuilding(t)) continue;
    for (let a = 0; a < 6.28 && !pG; a += 0.3) {
      const p = g.snap('house', t.x + Math.cos(a) * 5.5, t.z + Math.sin(a) * 5.5), e = edge(t, { x: p.x, z: p.z, def: DEFS.house });
      const f = g.snap('flowers', t.x, t.z);
      if (e >= 3 && e <= 4.4 && g.checkPlace('house', p.x, p.z).ok && edge(f, { x: p.x, z: p.z, def: DEFS.house }) > 2.5) pG = p;
    }
    if (pG) { tG = t; break; }
  }
  g.place('house', pG.x, pG.z, true); chop(tG); tick(g, tG, 5);
  const f = g.snap('flowers', tG.x, tG.z), r = g.checkPlace('flowers', f.x, f.z);
  ok(tG.state === 'removed' && r.ok, `Gốc tan xong, đặt Bồn Hoa ngay chỗ cũ hợp lệ (${r.ok ? 'được' : r.reason})`);
}

// 4) Bão quật đổ cây sát công trình cũng tan gốc
const tS = live(g).find(t => t.state === 'standing' && g.treeNearBuilding(t));
if (tS) { chop(tS); tick(g, tS, 5); ok(tS.state === 'removed', 'Cây đổ vì bão sát công trình: gốc tan'); }

// 5) Xây mới cạnh gốc cây đang chờ mọc → huỷ mọc lại
const tB = live(g).find(t => t.state === 'standing' && !g.treeNearBuilding(t) && spotNear(g, 'storehouse', t));
chop(tB); tick(g, tB, 2); ok(tB.state === 'stump', 'Gốc cây trong rừng đang chờ mọc');
const pB = spotNear(g, 'storehouse', tB);
g.creative = false; g.place('storehouse', pB.x, pB.z, false);
ok(tB.state === 'clearing', 'Đặt Nhà Kho sát gốc: gốc bắt đầu tan');
tick(g, tB, 3.1); ok(tB.state === 'removed', 'Gốc đã dọn sạch');
tick(g, tB, 200); ok(tB.state === 'removed', 'Không mọc xuyên công trình');
// cây non đang lớn cũng bị dọn
const tC = live(g).find(t => t.state === 'standing' && !g.treeNearBuilding(t) && spotNear(g, 'farm', t));
chop(tC); tick(g, tC, 2); tick(g, tC, 101); ok(tC.state === 'growing', 'Cây non đang lớn');
const pC = spotNear(g, 'farm', tC); g.place('farm', pC.x, pC.z, true);
ok(tC.state === 'removed' && !tC.mesh.visible, 'Đặt Ruộng sát cây non: dọn ngay');
// đồ trang trí nhỏ không dọn gốc
const tD = live(g).find(t => t.state === 'standing' && !g.treeNearBuilding(t) && spotNear(g, 'fence', t));
if (tD) {
  chop(tD); tick(g, tD, 2); const pD = spotNear(g, 'fence', tD); g.place('fence', pD.x, pD.z, true);
  ok(tD.state === 'stump', 'Hàng rào cạnh gốc: gốc vẫn chờ mọc như cũ');
  tick(g, tD, 108); ok(tD.state === 'standing', 'Gốc cạnh hàng rào mọc lại');
}
// chốt chặn: công trình xây sát khi gốc chưa kịp xét (giả lập) → không mọc lên
const tE = live(g).find(t => t.state === 'standing' && !g.treeNearBuilding(t) && spotNear(g, 'house', t));
chop(tE); tick(g, tE, 2); const pE = spotNear(g, 'house', tE);
const saved = g.clearStumpsNear; g.clearStumpsNear = () => {}; g.place('house', pE.x, pE.z, true); g.clearStumpsNear = saved;
tick(g, tE, 101); ok(tE.state === 'clearing' || tE.state === 'removed', 'Chốt chặn lúc mọc lại: gốc sát nhà không mọc');

// 6) Bản lưu: định dạng giữ nguyên, áp quy tắc khi tải
g = mk(null);
const n0 = g.world.cuttables.length;
const fS = live(g).filter(t => t.state === 'standing' && !g.treeNearBuilding(t));
const near1 = fS.find(t => spotNear(g, 'house', t)), far1 = fS.find(t => t !== near1 && Math.hypot(t.x - near1.x, t.z - near1.z) > 15);
const nearStand = fS.find(t => t !== near1 && t !== far1 && Math.hypot(t.x - near1.x, t.z - near1.z) < 6);
chop(near1); tick(g, near1, 2); near1.t = 42;
chop(far1); tick(g, far1, 2); far1.t = 37;
const clr = fS.find(t => ![near1, far1, nearStand].includes(t) && Math.hypot(t.x - near1.x, t.z - near1.z) > 15 && Math.hypot(t.x - far1.x, t.z - far1.z) > 15);
// Bản lưu "cũ": nhà được xây khi gốc cây đã có sẵn (luật cũ không dọn)
const s = JSON.parse(g.serialize());
const pN = spotNear(g, 'house', near1);
s.buildings.push({ t: 'house', x: pN.x, z: pN.z, d: true, p: 1, l: 1 });
const iNear = g.world.cuttables.indexOf(near1), iFar = g.world.cuttables.indexOf(far1), iStand = nearStand ? g.world.cuttables.indexOf(nearStand) : -1;
const iClr = g.world.cuttables.indexOf(clr); s.trees[iClr] = ['clearing', 1]; // phòng hờ: trạng thái lạ không làm hỏng
let g2;
try { g2 = mk(s); ok(true, 'Tải bản lưu cũ không lỗi'); } catch (e) { ok(false, 'Tải bản lưu cũ lỗi: ' + e.message); }
ok(g2.world.cuttables.length === n0, `Số cây giữ nguyên theo chỉ số (${n0})`);
ok(g2.world.cuttables[iNear].state === 'removed', 'Gốc chờ mọc sát nhà trong bản lưu cũ → dọn sạch khi tải');
ok(g2.world.cuttables[iFar].state === 'stump' && g2.world.cuttables[iFar].t === 37, 'Gốc trong rừng giữ nguyên thời gian chờ (37 giây)');
void iStand;
const under = t => g2.buildings.some(b => Math.abs(t.x - b.x) < b.def.size + 0.6 && Math.abs(t.z - b.z) < b.def.size + 0.6);
const nearStanding = g2.world.cuttables.filter((t, i) => s.trees[i][0] === 'standing' && !t.river && !t.road && !under(t) && g2.treeNearBuilding(t));
ok(nearStanding.length > 0 && nearStanding.every(t => t.state === 'standing'), `Cây đứng sát công trình giữ nguyên khi tải (${nearStanding.length} cây)`);
const expectRemoved = (t, st) => t.river || t.road || under(t) || ((st === 'stump' || st === 'growing') && g2.treeNearBuilding(t));
const same = s.trees.every(([st], i) => i === iClr || (expectRemoved(g2.world.cuttables[i], st) ? g2.world.cuttables[i].state === 'removed' : g2.world.cuttables[i].state === st));
ok(same, 'Các cây khác giữ đúng trạng thái đã lưu');
// đang tan khi lưu → lưu thành đã dọn
const tF = live(g2).find(t => t.state === 'standing' && g2.treeNearBuilding(t)) || live(g2).find(t => t.state === 'standing');
const hadNear = g2.treeNearBuilding(tF); ok(hadNear, 'Có cây sát công trình để thử lưu giữa chừng'); chop(tF); tick(g2, tF, 1.6);
const s2 = JSON.parse(g2.serialize()); const i2 = g2.world.cuttables.indexOf(tF);
ok(tF.state === 'clearing' && s2.trees[i2][0] === 'removed', 'Gốc đang tan khi lưu → ghi là đã dọn');
ok(s2.trees.every(([st]) => ['standing', 'stump', 'growing', 'removed'].includes(st)), 'Bản lưu chỉ chứa các trạng thái cũ');
const g3 = mk(s2); ok(g3.world.cuttables.length === n0, 'Lưu → tải lại ổn định');

// 7) Chạy cả vòng cập nhật một lúc không lỗi
try { for (let i = 0; i < 600; i++) g3.update(0.1, 0.1); ok(true, '60 giây cập nhật đầy đủ không lỗi'); } catch (e) { ok(false, 'update lỗi: ' + e.stack); }

// 8) Nguồn gỗ khi làng dày đặc: đặt nhiều nhà
g = mk(null); g.creative = true;
let placed = 0;
for (let x = -26; x <= 26 && placed < 40; x += 4) for (let z = -26; z <= 26 && placed < 40; z += 4) if (g.checkPlace('house', x, z).ok) { g.place('house', x, z, true); placed++; }
console.log(`  Làng dày đặc (${placed} nhà mới): ${live(g).length} cây còn lại, ${regrow(g)} cây mọc lại được, ${live(g).length - regrow(g)} cây sẽ mất hẳn khi chặt`);
console.log(`  Bán kính dọn: ${TREE_CLEAR_R} ô`);

console.log(fails ? `\n${fails} FAIL` : '\nTẤT CẢ ĐẠT');
process.exit(fails ? 1 : 0);
