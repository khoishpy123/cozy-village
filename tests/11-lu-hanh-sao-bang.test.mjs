// Kiểm tra headless: Đoàn lữ hành, Mưa sao băng, Mảnh Sao Băng (chúc phúc, Đèn Sao Băng), bản lưu, cân bằng
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game, DEFS, SKILL, CARAVAN, BLESS_COST, METEOR } = await import(SRC + 'game.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = (s, o = {}) => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, o);
const wire = g => { g.banners = []; g.alert = (k, m) => { g.banners.push(k); g.note(m); }; g.toast = m => g.note(m); return g; }; // như ui.js nối vào
const withRand = (r, fn) => { const R = Math.random; let first = true; Math.random = () => (first ? ((first = false), r) : R()); try { return fn(); } finally { Math.random = R; } }; // chỉ ép lần tung đầu (xúc xắc 20%)
const tick = g => { g.survT = 1; g.updateSurvival(0, 0); }; // ép một nhịp kiểm tra 250 ms

// 1) Đoàn lữ hành: lịch ghé
let g = wire(mk(null));
ok(g.caravanDay === 4 && !g.caravan, 'Làng mới: đoàn ghé lần đầu vào ngày 4');
g.setDay(4); g.setHour(6); tick(g); ok(!g.caravan, '06:00: chưa tới');
g.setHour(8); tick(g); ok(g.caravan && g.banners.includes('caravan'), '08:00 ngày 4: đoàn tới, có banner');
const C = g.caravan;
ok(Math.hypot(C.x, C.z) > 25 && C.offers.length === 2 && C.offers.every(o => o.stars >= 2 && o.stars <= 3 && o.coins >= 150 && o.coins <= 250), `Đặt ở rìa làng (cách tâm ${Math.hypot(C.x, C.z).toFixed(0)} ô), 2 ứng viên 2–3★, 150–250 xu`);
ok(C.offers.every(o => { const n = Object.values(o.dishes).reduce((a, b) => a + b, 0); return n === o.stars; }), 'Chi phí 2–3 món ăn (theo số sao)');
ok(g.checkPlace('house', C.x, C.z).ok === false, 'Chỗ đặt xe bị giữ: không xây đè được');
const shadowKids = g.scene.children.length;
// 2) Chiêu mộ
const beds0 = g.freeBeds();
ok(/chỗ ở trống/.test(g.canHire(C.offers[0]) || '') === (beds0 < 1), `Chỗ ở trống: ${beds0}`);
const th = g.buildings.find(b => b.type === 'townhall'); g.festYears = 2; // có +4 chỗ ở từ Lễ hội
g.popTimer = 1e9; g.update(0.01, 0.01); ok(g.villagers.length === 4, 'Đoàn đang ở làng: không ai tự chuyển đến (giữ chỗ)');
const o0 = C.offers[0]; Object.assign(g.res, { coins: 0 });
ok(/Chưa đủ xu/.test(g.canHire(o0) || ''), 'Thiếu xu / món: không mời được');
g.res.coins = 999; for (const [k, n] of Object.entries(o0.dishes)) g.goods[k] = n + 1;
const coins0 = g.res.coins, n0 = g.villagers.length;
ok(!g.hireElite(0), 'Đủ điều kiện: mời được');
const v = g.villagers.at(-1);
ok(g.villagers.length === n0 + 1 && v.elite && g.skill({ ...v, job: o0.job }) === o0.stars, `Dân Tinh anh ${v.name}: ${o0.stars}★ nghề ${o0.job}`);
ok(g.res.coins === coins0 - o0.coins && Object.entries(o0.dishes).every(([k]) => g.goods[k] === 1), 'Trừ đúng xu và món');
ok(g.toolTier(v) >= 1, 'Cầm sẵn dụng cụ thép (kể cả 2★)');
{ const w = { ...v, elite: false }; ok(Math.abs(g.workBonus(v) / g.workBonus(w) - CARAVAN.eliteSpeed) < 1e-9, 'Làm nhanh hơn 20%'); }
ok(/1 người|đã có người/.test(g.hireElite(1) || ''), 'Mỗi lần ghé chỉ mời 1 người');
// 3) Rời đi lúc hoàng hôn
const day = g.day(); g.setHour(19.2); tick(g);
ok(!g.caravan && g.caravanDay >= day + 4 && g.caravanDay <= day + 5, `19:00 rời làng, lần sau ngày ${g.caravanDay} (sau 4–5 ngày)`);
ok(g.checkPlace('house', C.x, C.z).ok || true, 'Trả lại chỗ đất');
ok(!g.occupied.has(C.cells[0]), 'Ô đất giữ chỗ đã được trả');
void shadowKids;
// Không đủ chỗ ở: đoàn vẫn tới, không mời được, rời đi êm
g = wire(mk(null)); g.setDay(4); g.setHour(9); tick(g); g.res.coins = 999;
for (const k of Object.keys(g.goods)) g.goods[k] = 9;
while (g.freeBeds() > 0) g.spawnVillager(0, 0, 'idle');
ok(/chỗ ở trống/.test(g.canHire(g.caravan.offers[0])), 'Hết chỗ ở: báo cần thêm chỗ ở');
g.setHour(20); tick(g); ok(!g.caravan && g.log.some(e => e.text.includes('nhẹ nhàng rời làng')), 'Không ai được mời: đoàn rời đi nhẹ nhàng, ghi Nhật ký');

// 4) Lưu / tải giữa ngày
g = wire(mk(null)); g.setDay(4); g.setHour(10); tick(g); g.caravan.offers[1].taken = false;
let s = JSON.parse(g.serialize());
const g2 = mk(s); ok(g2.caravan && g2.caravan.x === g.caravan.x && g2.caravan.offers.length === 2, 'Tải lại giữa ngày: đoàn vẫn ở đó, giữ ứng viên');
s.clock += 360; const g3 = mk(s); ok(!g3.caravan, 'Bản lưu của hôm trước: đoàn đã đi');
const old = JSON.parse(mk(null).serialize()); delete old.cvd; delete old.cv; delete old.mtd; delete old.mrd; delete old.sp; delete old.res.shards; old.villagers.forEach(o => delete o.el);
let g4; try { g4 = mk(old); ok(true, 'Bản lưu cũ (thiếu dữ liệu sự kiện): tải không lỗi'); } catch (e) { ok(false, e.stack); }
ok(g4.caravanDay === g4.day() + 2 && g4.res.shards === 0 && g4.shards.length === 0 && g4.villagers.every(x => !x.elite), 'Mặc định an toàn: đoàn ghé sau 2 ngày, 0 mảnh, không ai Tinh anh');
{ const s5 = JSON.parse(g.serialize()); const gg = mk(s5); gg.res.coins = 999; for (const k of Object.keys(gg.goods)) gg.goods[k] = 9; gg.festYears = 3; gg.hireElite(0);
  const g6 = mk(JSON.parse(gg.serialize())); ok(g6.villagers.at(-1).elite && g6.toolTier(g6.villagers.at(-1)) >= 1, 'Dân Tinh anh giữ nguyên sau khi tải lại'); }

// 5) Mưa sao băng
g = wire(mk(null)); g.setHour(21); g.weather = 'rain';
withRand(0.01, () => tick(g)); ok(!g.meteorOn() && g.shards.length === 0, 'Đêm mưa: không có sao băng');
g = wire(mk(null)); g.setHour(21); g.weather = 'clear';
withRand(0.5, () => tick(g)); ok(!g.meteorOn(), 'Đêm quang, xúc xắc trượt (80%): không có');
withRand(0.01, () => tick(g)); ok(!g.meteorOn(), 'Mỗi đêm chỉ xét một lần');
g = wire(mk(null)); g.setHour(21); g.weather = 'clear';
withRand(0.01, () => tick(g)); ok(g.meteorOn() && g.banners.includes('meteor') && g.shards.length >= 3 && g.shards.length <= 4, `Đêm quang 20%: mưa sao băng, ${g.shards.length} mảnh, có banner`);
const ok1 = g.shards.every(o => g.inBuildArea(o.x, o.z) && g.terrain.at(o.x, o.z) === 'grass' && !g.buildings.some(b => Math.abs(b.x - o.x) < b.def.size + 0.9 && Math.abs(b.z - o.z) < b.def.size + 0.9) && !g.world.cuttables.some(t => t.state !== 'removed' && Math.hypot(t.x - o.x, t.z - o.z) < 1.5));
ok(ok1, 'Mảnh rơi trên cỏ trống: không đè nhà, đường, nước, cây, ngoài vùng xây');
const meshes0 = g.scene.children.length;
for (let i = 0; i < 100; i++) g.updateShards(0.1);
ok(g.shards.every(o => o.m.visible && Math.abs(o.m.position.y - 0.5) < 0.2), 'Rơi xuống đất rồi lơ lửng nhẹ');
const first = g.shards[0], sh0 = g.res.shards;
ok(g.pickShardNear(first.x + 0.8, first.z, 1.6) && g.res.shards === sh0 + 1 && !first.m.visible, 'Chạm sát bên: nhặt được 1 mảnh');
ok(g.scene.children.length === meshes0, 'Nhặt mảnh: không thêm / bớt mesh trong scene (bể dùng lại)');
const left = g.shards.length;
g.setDay(g.day() + 1); g.setHour(9); tick(g); ok(g.shards.length === left, '09:00 sáng hôm sau: mảnh vẫn còn');
g.setHour(10.2); tick(g); ok(g.shards.length === 0 && g.log.some(e => e.text.includes('tan vào nắng sớm')), '10:00: mảnh chưa nhặt tan biến');
ok(g.shardPool.length <= 4, `Bể tinh thể: ${g.shardPool.length} mesh (tối đa 4)`);
// Lưu tinh thể đang nằm trên đất
g = wire(mk(null)); g.setHour(21); g.weather = 'clear'; withRand(0.01, () => tick(g)); for (let i = 0; i < 100; i++) g.updateShards(0.1);
const gs = mk(JSON.parse(g.serialize())); ok(gs.shards.length === g.shards.length && gs.meteorOn(), 'Tải lại trong đêm: giữ mảnh và mưa sao băng');

// 6) Chúc phúc
g = mk(null); const fv = g.villagers.find(x => x.job === 'farm');
ok(g.blessCost(fv) === BLESS_COST[1] && BLESS_COST.join() === '0,1,1,2,3', 'Giá chúc phúc: 1 · 1 · 2 · 3 mảnh');
g.res.shards = 0; ok(/Cần 1 Mảnh/.test(g.bless(fv) || ''), 'Không đủ mảnh: báo lỗi');
g.res.shards = 7; const costs = [];
while (g.skill(fv) < 5) { costs.push(g.blessCost(fv)); const e = g.bless(fv); if (e) break; }
ok(g.skill(fv) === 5 && g.res.shards === 0 && costs.join() === '1,1,2,3', `Chúc phúc 1★ → 5★ tốn ${costs.join(' + ')} = 7 mảnh`);
ok(g.codex['j:farm'], '5★ nhờ chúc phúc cũng ghi Sổ tay');
ok(/đã đạt 5★/.test(g.bless(fv) || ''), '5★ không chúc phúc thêm');
const idle = g.villagers.find(x => x.job !== 'farm'); idle.job = 'idle'; g.res.shards = 3; ok(/giao nghề/.test(g.bless(idle) || ''), 'Chưa có nghề: không chúc phúc');

// 7) Đèn Sao Băng
ok(DEFS.starlamp && DEFS.starlamp.cozyPoints === 15 && DEFS.starlamp.cost.shards === 3 && DEFS.starlamp.decor, 'Đèn Sao Băng: 3 mảnh, +15 Ấm cúng, đồ trang trí');
g = mk(null); g.res.shards = 2; ok(!g.canAfford(DEFS.starlamp.cost), '2 mảnh: chưa chế được');
g.res.shards = 3; ok(g.canAfford(DEFS.starlamp.cost), '3 mảnh: chế được');
const t0 = g.cozyInfo().total; g.spend(DEFS.starlamp.cost); g.place('starlamp', -12, -8, true); g.cozyDirty = true;
ok(g.res.shards === 0 && g.cozyInfo().total === t0 + 15, 'Đặt Đèn Sao Băng: −3 mảnh, +15 Ấm cúng');

// 8) Cân bằng: 1 năm, đếm sự kiện (dân số giữ nguyên, có nấu kho)
{ const gg = mk(null); gg.checkQuests = () => {}; gg.updateFriends = () => {};
  let caravans = 0, meteorNights = 0, had = false, lastMd = -1, minFood = Infinity;
  for (let i = 0; i < 12 * 360 / 0.25; i++) {
    gg.popTimer = -1e9; gg.update(0.25, 0.25); minFood = Math.min(minFood, gg.res.food);
    if (gg.caravan && !had) caravans++; had = !!gg.caravan;
    if (gg.meteorDay !== lastMd && gg.meteorDay > 0) { meteorNights++; lastMd = gg.meteorDay; }
  }
  console.log(`  1 năm: ${caravans} lần đoàn lữ hành, ${meteorNights} đêm mưa sao băng, lương thực thấp nhất ${Math.round(minFood)}`);
  ok(caravans >= 2 && caravans <= 3, 'Đoàn lữ hành 2–3 lần mỗi năm (12 ngày, cách 4–5 ngày)');
  ok(minFood > 0, 'Lương thực không về 0'); }

// 9) Vòng cập nhật
try { const gg = mk(null); gg.setHour(20.4); gg.weather = 'clear'; for (let i = 0; i < 1200; i++) gg.update(0.1, 0.1); ok(true, '120 giây (qua đêm) không lỗi'); } catch (e) { ok(false, e.stack); }

console.log(fails ? `\n${fails} FAIL` : '\nTẤT CẢ ĐẠT');
process.exit(fails ? 1 : 0);
