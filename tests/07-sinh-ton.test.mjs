// Kiểm tra headless: Chế độ Sinh tồn ấm cúng
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game, SURV, DEFS } = await import(SRC + 'game.js');
// Bộ này kiểm tra cột mốc / lửa trại / banner của Lễ hội, không kiểm tra điều kiện theo năm (test10 lo phần đó): coi như đã đủ điều kiện
{ const _fr = Game.prototype.festReq; Game.prototype.festReq = function () { return { ..._fr.call(this), ok: true, okCozy: true, okDish: true, dishes: 0, fancy: 0 }; }; }
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = (s, o = {}) => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, o);
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const withRand = (r, fn) => { const R = Math.random; Math.random = () => r; try { return fn(); } finally { Math.random = R; } };
const farmOf = g => g.buildings.find(b => b.type === 'farm');
const awake = g => g.villagers.find(v => v.state !== 'sleep');

// 1) Chế độ mặc định và bản lưu
let g = mk(null);
ok(g.survival === true && g.fireLit === true, 'Làng mới: mặc định Sinh tồn, lửa trại đang cháy');
ok(mk(null, { creative: true }).survival === false, 'Làng Sáng tạo mới: Thư giãn');
const old = JSON.parse(g.serialize()); delete old.mode; delete old.fireLit; old.villagers.forEach(o => delete o.wu);
let go = mk(old);
ok(go.survival === false && go.fireLit === true, 'Bản lưu cũ (chưa có chế độ): tải thành Thư giãn, lửa cháy, không lỗi');
g.fireLit = false; g.villagers[0].warmUntil = g.time + 100;
let gr = mk(JSON.parse(g.serialize()));
ok(gr.survival === true && gr.fireLit === false && gr.villagers[0].warmUntil > gr.time, 'Lưu → tải: giữ Sinh tồn, lửa tắt, buff Ấm áp');
ok(gr.world.campfire.userData.flames.visible === false, 'Tải lửa tắt: ngọn lửa ẩn');
g.setSurvival(false); ok(!g.survival && g.fireLit && g.world.campfire.userData.flames.visible, 'Chuyển sang Thư giãn: lửa tự cháy lại');
g.setSurvival(true); ok(g.survival, 'Chuyển lại Sinh tồn');

// 2) Lửa trại: 2 gỗ mỗi ngày, hết gỗ / mưa bão thì tắt
g = mk(null); g.res.wood = 10; g.onNewDay();
ok(g.res.wood === 8 && g.fireLit, 'Mỗi ngày lửa trại đốt 2 gỗ');
g.res.wood = 1; g.onNewDay(); ok(!g.fireLit && g.res.wood === 1, 'Không đủ 2 gỗ: lửa tắt, không trừ gỗ');
g.res.wood = 2; ok(g.relightFire().includes('Cần 3') && !g.fireLit && g.res.wood === 2, 'Nhóm lại cần 3 gỗ');
g.res.wood = 10; g.relightFire(); ok(g.fireLit && g.res.wood === 7, 'Nhóm lại lửa: −3 gỗ');
g.setWeather('storm'); g.update(0.1, 0.1); ok(!g.fireLit, 'Thời tiết Mưa bão (nút thử) dập tắt lửa');
const w0 = g.res.wood; ok(g.relightFire().includes('Mưa bão') && !g.fireLit && g.res.wood === w0, 'Đang bão: không cho nhóm, không mất gỗ');
g.setWeather('clear'); g.relightFire(); ok(g.fireLit, 'Tạnh bão: nhóm lại được');
g.startStorm(); g.update(0.1, 0.1); ok(!g.fireLit && g.weatherT >= 29 && g.weatherT <= 45, `Sự kiện bão cũ cũng dập lửa, kéo dài ${g.weatherT.toFixed(0)} giây`);
// Bão tự nhiên theo mùa
g = mk(null); g.weather = 'clear'; g.weatherT = 0; g.lastSeason = g.season();
withRand(0.01, () => g.updateSeason(0.1));
ok(g.weather === 'storm' && g.weatherT >= 30 && g.weatherT <= 45, `Bão tự nhiên khi trời chuyển xấu (${g.weatherT.toFixed(0)} giây)`);
let storms = 0; const gs = mk(null);
for (let i = 0; i < 4000; i++) { gs.weather = 'clear'; gs.weatherT = 0; gs.updateSeason(0.1); if (gs.weather === 'storm') storms++; }
console.log(`  Tỉ lệ bão mỗi lần trời chuyển (mùa ${gs.season()}): ${(storms / 4000 * 100).toFixed(1)}% (≈ 35% × ${SURV.stormChance[gs.season()] * 100}%)`);
const gR = mk(null); gR.setSurvival(false); let stR = 0;
for (let i = 0; i < 4000; i++) { gR.weather = 'clear'; gR.weatherT = 0; gR.updateSeason(0.1); if (gR.weather === 'storm') stR++; }
ok(stR === 0, 'Thư giãn: không có bão tự nhiên');
// Lễ hội tắt → lửa lễ hội nhóm lại
g = mk(null); g.fireLit = false; g.setDay(2); Object.assign(g.res, { food: 999, wood: 999, coins: 9999 }); g.startFestival();
ok(g.fireWarm(), 'Trong lễ hội: lửa lễ hội sưởi ấm');
for (let i = 0; i < 200; i++) g.updateFestival(1);
ok(!g.fest && g.fireLit && g.world.campfire.userData.flames.visible, 'Lễ hội xong: đống lửa trại cháy lại');

// 3) Lạnh cóng
g = mk(null); const v = awake(g);
g.setSeason(1); g.setHour(14); g.weather = 'clear'; g.fireLit = false;
ok(!g.isCold(v), 'Trưa hè trời quang: không lạnh dù lửa tắt');
g.setHour(20); ok(g.isCold(v) && g.statusOf(v).startsWith('❄️'), 'Đêm, lửa tắt: ❄️ Lạnh cóng (icon đứng đầu nhãn)');
g.fireLit = true; ok(!g.isCold(v), 'Lửa cháy: hết lạnh');
g.fireLit = false; g.setHour(14); g.weather = 'rain'; ok(g.isCold(v), 'Trời mưa ban ngày, lửa tắt: lạnh');
g.weather = 'clear'; g.setSeason(3); g.setHour(13); ok(g.isCold(v), 'Mùa Đông ban ngày, lửa tắt: lạnh');
v.state = 'sleep'; ok(!g.isCold(v), 'Đang ngủ trong nhà: không lạnh'); v.state = 'think';
const drain = cold => { const gg = mk(null); const x = gg.villagers[0]; gg.fireLit = !cold; gg.setSeason(3); gg.setHour(13); x.state = 'work'; x.anim = 'chop'; x.timer = 1e-4; x.energy = 50; x.then = null; gg.updateVillager(x, 0.1); return 50 - x.energy; };
const dW = drain(false), dC = drain(true);
ok(near(dW, 4) && near(dC, 6), `Mất sức mỗi lượt làm: bình thường ${dW}, lạnh cóng ${dC} (+50%)`);
const gRel = mk(null); gRel.setSurvival(false); gRel.setSeason(3); gRel.setHour(20); gRel.fireLit = false;
ok(!gRel.isCold(gRel.villagers[0]) && gRel.fireWarm(), 'Thư giãn: không bao giờ lạnh');

// 4) Súp Rau Củ Ấm
g = mk(null); g.setSeason(3); g.setHour(13); g.fireLit = false; g.goods.soup = 1;
const cold0 = g.villagers.filter(x => g.isCold(x)).length;
g.feedSoup();
const warmN = g.villagers.filter(x => g.warm(x)).length;
ok(cold0 >= 2 && warmN === 1 && g.goods.soup === 0, `Kho có 1 súp: 1 người ăn, 🔥 Ấm áp (${cold0} người đang lạnh)`);
const wv = g.villagers.find(x => g.warm(x));
ok(!g.isCold(wv) && near(wv.warmUntil - g.time, SURV.warmLen), 'Ấm áp miễn lạnh 12 giờ game (180 giây)');
const ws = g.place('juicer', -10, -8, true); ws.queue = [{ r: 'soup', t: 999 }, { r: 'jam', t: 999 }];
g.feedSoup(); ok(g.villagers.filter(x => g.warm(x)).length === 2 && ws.queue.length === 1 && ws.queue[0].r === 'jam', 'Lấy súp đã nấu xong ở Xưởng (không đụng món khác)');
g.time += SURV.warmLen + 1; ok(!g.warm(wv) && g.isCold(wv), 'Hết 12 giờ: lại lạnh');
g.fireLit = true; g.goods.soup = 3; g.feedSoup(); ok(g.goods.soup === 3, 'Lửa cháy: không ai tốn súp');
const gv = g.villagers.find(x => !g.warm(x) && x.state !== 'sleep'); g.setHour(9);
const r = g.giftDish(gv, 'soup'); ok(!r.err && r.warm && g.warm(gv), 'Tặng Súp Rau Củ Ấm: nhận 🔥 Ấm áp');

// 5) Sương giá mùa Đông
g = mk(null); const fm = farmOf(g); g.setSeason(3); g.weather = 'clear';
const rS = g.growRateK(fm, 'cai'); g.setSurvival(false); const rR = g.growRateK(fm, 'cai'); g.setSurvival(true);
ok(near(rR / rS, 1.5, 1e-9), `Mùa Đông Sinh tồn: cây lớn chậm hơn 50% (tỉ lệ ${(rR / rS).toFixed(3)})`);
g.setSeason(1); ok(near(g.growRateK(fm, 'cai'), (() => { g.setSurvival(false); const x = g.growRateK(fm, 'cai'); g.setSurvival(true); return x; })(), 1e-12), 'Mùa Hạ: không có sương giá');
g.setSeason(3);
const farL = g.place('lantern', fm.x, fm.z - fm.def.size - 9, true);
ok(g.frosty(fm), 'Đèn lồng xa 8 ô: vẫn bị sương giá');
const L = g.place('lantern', fm.x + fm.def.size + 3, fm.z, true);
{ const a = g.growRateK(fm, 'cai'); g.setSurvival(false); const b = g.growRateK(fm, 'cai'); g.setSurvival(true);
  ok(!g.frosty(fm) && near(a, b, 1e-12), 'Đèn Lồng trong 4 ô: sưởi ấm, lớn như Thư giãn (đèn còn cộng Đất Màu Mỡ)'); }
void farL; void L;
const g2 = mk(null), f2 = farmOf(g2); g2.setSeason(3); const s0 = g2.place('streetlamp', f2.x, f2.z + f2.def.size + 4, false);
ok(g2.frosty(f2), 'Đèn Đường đang xây chưa sưởi'); g2.complete(s0, true); ok(!g2.frosty(f2), 'Đèn Đường xây xong (đúng 4 ô): sưởi ấm');

// 6) Đói bụng
g = mk(null); const hv = g.villagers.find(x => x.job === 'wood');
g.res.food = 0; g.update(0.05, 0.05);
ok(g.hungry && g.starving() && g.statusOf(awake(g)).match(/^(😩|❄️)/), 'Hết lương thực: 😩 Đói bụng');
const xp0 = hv.xp.wood || 0; g.addXp(hv, 5); ok((hv.xp.wood || 0) === xp0, 'Đói: không nhận kinh nghiệm');
const slow = sv => { const gg = mk(null); gg.setSurvival(sv); const x = gg.villagers[0]; gg.res.food = 0; gg.update(0.01, 0.01); x.state = 'work'; x.anim = 'chop'; x.timer = 10; x.energy = 80; const t0 = x.timer; gg.updateVillager(x, 1); return t0 - x.timer; };
const sN = slow(false), sH = slow(true);
ok(near(sH / sN, 0.6, 1e-9), `Đói (cùng mức hạnh phúc): tốc độ làm việc ×${(sH / sN).toFixed(2)} so với Thư giãn (giảm 40%)`);
g.res.food = 30; g.update(0.05, 0.05); g.addXp(hv, 5); ok(hv.xp.wood === xp0 + 5, 'Có lương thực lại: nhận kinh nghiệm như thường');
const gH = mk(null); gH.setSurvival(false); gH.res.food = 0; gH.update(0.05, 0.05); const hx = gH.villagers.find(x => x.job === 'wood'); const hx0 = hx.xp.wood || 0; gH.addXp(hx, 5);
ok(gH.hungry && !gH.starving() && hx.xp.wood === hx0 + 5, 'Thư giãn: đói như bản cũ, vẫn nhận kinh nghiệm');

// 7) Cáo phá ruộng
const ripeAll = (gg, b) => { for (const c of b.farm.cells) { c.k = 'cai'; c.g = 1; } gg.syncField(b.farm); };
const runFox = (gg, sec) => { for (let i = 0; i < sec * 10 && gg.fox; i++) gg.updateFox(0.1); };
g = mk(null); let fb = farmOf(g); ripeAll(g, fb);
g.spawnFarmFox(fb); ok(g.fox && g.fox.farm === fb && g.fox.phase === 'come', 'Cáo rừng xuất hiện ở bìa rừng, chạy tới ruộng');
ok(Math.hypot(g.fox.g.position.x, g.fox.g.position.z) > 40, 'Xuất phát từ bìa rừng (cách tâm > 40 ô)');
for (let i = 0; i < 600 && g.fox.phase === 'come'; i++) g.updateFox(0.1);
const fp = g.fox.g.position, edgeD = Math.hypot(Math.max(0, Math.abs(fp.x - fb.x) - fb.def.size), Math.max(0, Math.abs(fp.z - fb.z) - fb.def.size));
ok(g.fox.phase === 'wait' && edgeD < 1.2, `Tới mép ruộng thì rình (cách mép ${edgeD.toFixed(2)} ô)`);
runFox(g, 11);
const left = fb.farm.cells.filter(c => c.k && c.g >= 1).length;
ok(left === fb.farm.cells.length - SURV.foxBites, `Không ai đuổi: cáo ăn mất ${fb.farm.cells.length - left} ô rau chín`);
{ const cb = g.res.coins; g.shooFox(); ok(g.res.coins === cb && g.fox.phase === 'flee', 'Cáo đã phá xong: bấm đuổi không rơi xu'); }
runFox(g, 30); ok(!g.fox, 'Cáo chạy về rừng rồi biến mất khỏi scene');
// Bấm đuổi
g = mk(null); fb = farmOf(g); ripeAll(g, fb); g.spawnFarmFox(fb); runFox(g, 5);
const c0 = g.res.coins; g.shooFox(); runFox(g, 2);
ok(g.res.coins === c0 + 2 && fb.farm.cells.every(c => c.k && c.g >= 1), 'Bấm vào cáo: chạy mất, rơi 2 xu, ruộng nguyên vẹn');
runFox(g, 20); ok(!g.fox, 'Cáo bị đuổi đã rời đi');
// Bù Nhìn trong 4 ô
g = mk(null); fb = farmOf(g); ripeAll(g, fb);
const sc = g.place('scarecrow', fb.x - fb.def.size - 2, fb.z, true);
ok(g.farmAura(fb).guard, 'Bù Nhìn trong 4 ô quanh ruộng');
const cS = g.res.coins; g.spawnFarmFox(fb); runFox(g, 60);
ok(!g.fox && fb.farm.cells.every(c => c.k && c.g >= 1) && g.res.coins === cS, 'Có Bù Nhìn: cáo hoảng sợ bỏ chạy, không hại cây, không rơi xu');
void sc;
const gF = mk(null), fF = farmOf(gF); gF.place('scarecrow', fF.x, fF.z + fF.def.size + 6, true);
ok(!gF.farmAura(fF).guard, 'Bù Nhìn xa 5 ô: không canh được');
// Lượt rình đêm
g = mk(null); fb = farmOf(g); ripeAll(g, fb); g.setHour(23); g.raidT = 0;
withRand(0.01, () => g.updateRaid(0.1)); ok(g.fox && g.fox.farm === fb, 'Ban đêm, ruộng có rau chín: cáo mò tới');
g = mk(null); fb = farmOf(g); ripeAll(g, fb); g.setHour(12); g.raidT = 0; withRand(0.01, () => g.updateRaid(0.1)); ok(!g.fox, 'Ban ngày: không có cáo');
g = mk(null); fb = farmOf(g); g.setHour(23); g.raidT = 0; withRand(0.01, () => g.updateRaid(0.1)); ok(!g.fox, 'Không có rau chín: không có cáo');
g = mk(null); fb = farmOf(g); ripeAll(g, fb); g.setHour(23); g.raidT = 0; g.skipping = true; withRand(0.01, () => g.updateRaid(0.1)); ok(!g.fox, 'Đang tua qua đêm: không có cáo');
g = mk(null); fb = farmOf(g); ripeAll(g, fb); g.setSurvival(false); g.setHour(23); g.raidT = 0; withRand(0.01, () => { for (let i = 0; i < 5; i++) g.updateSurvival(0.1); }); ok(!g.fox, 'Thư giãn: không có cáo phá ruộng');
// Cáo chuồng gà cũ vẫn chạy
g = mk(null); g.place('coop', -12, 8, true); g.spawnFox(); ok(g.fox && g.fox.coop, 'Cáo chuồng gà (sự kiện cũ) vẫn xuất hiện');
const cc = g.res.coins; g.shooFox(); ok(g.res.coins === cc + 15, 'Đuổi cáo chuồng gà: vẫn +15 xu');

// 8) Vòng cập nhật đầy đủ không lỗi, cả hai chế độ
for (const sv of [true, false]) {
  const gg = mk(null); gg.setSurvival(sv); gg.setSeason(3); gg.setHour(19.5); gg.fireLit = false; gg.goods.soup = 2;
  try { for (let i = 0; i < 1200; i++) gg.update(0.1, 0.1); ok(true, `${sv ? 'Sinh tồn' : 'Thư giãn'}: 120 giây đêm Đông chạy không lỗi`); } catch (e) { ok(false, e.stack); }
}

// 9) Kinh tế: 1 năm (12 ngày) Sinh tồn, chỉ cây khởi đầu, có nấu kho, dân số giữ nguyên
const sim = sv => {
  const gg = mk(null); gg.setSurvival(sv);
  gg.checkQuests = () => {}; gg.updateFriends = () => {}; gg.popTimer = -1e9; // giữ dân số, không cộng thưởng nhiệm vụ
  let minProd = Infinity, minFood = Infinity, hungryT = 0, coldT = 0, fireOutT = 0, foxes = 0, storms = 0, prevW = 'clear', hadFox = false;
  const N = 12 * 360 / 0.25;
  for (let i = 0; i < N; i++) {
    gg.update(0.25, 0.25);
    minFood = Math.min(minFood, gg.res.food); if (i > 360 / 0.25) minProd = Math.min(minProd, gg.produceTotal());
    if (gg.hungry) hungryT += 0.25;
    if (!gg.fireWarm()) fireOutT += 0.25;
    coldT += gg.villagers.filter(x => gg.isCold(x)).length * 0.25;
    if (gg.fox && gg.fox.farm && !hadFox) foxes++;
    hadFox = !!gg.fox;
    if (gg.weather === 'storm' && prevW !== 'storm') storms++;
    prevW = gg.weather;
  }
  return { minProd, harvests: gg.stats.harvests, minFood: Math.round(minFood), food: Math.round(gg.res.food), wood: Math.round(gg.res.wood), hungryT, fireOutT, coldT: Math.round(coldT), foxes, storms, pop: gg.villagers.length, day: gg.day() };
};
for (const sv of [false, true]) {
  const t0 = Date.now(), o = sim(sv);
  console.log(`  ${sv ? 'Sinh tồn' : 'Thư giãn'} 1 năm (${((Date.now() - t0) / 1000).toFixed(0)}s chạy): ${JSON.stringify(o)}`);
  if (sv) ok(o.minFood > 0, `Sinh tồn, chỉ cây khởi đầu: lương thực không về 0 (thấp nhất ${o.minFood})`);
}

console.log(fails ? `\n${fails} FAIL` : '\nTẤT CẢ ĐẠT');
process.exit(fails ? 1 : 0);
