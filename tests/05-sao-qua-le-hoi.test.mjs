// Kiểm tra headless: ngưỡng sao mới + chuyển đổi, 1 quà/ngày, cột mốc Lễ hội, quà quay lại
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game, SKILL, OFFLINE, FEST_MILESTONES } = await import(SRC + 'game.js');
// Bộ này kiểm tra cột mốc / lửa trại / banner của Lễ hội, không kiểm tra điều kiện theo năm (test10 lo phần đó): coi như đã đủ điều kiện
{ const _fr = Game.prototype.festReq; Game.prototype.festReq = function () { return { ..._fr.call(this), ok: true, okCozy: true, okDish: true, dishes: 0, fancy: 0 }; }; }
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = s => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, {});

// 1) Ngưỡng mới + chuyển đổi
ok(SKILL.join() === '0,25,70,150,280', 'Ngưỡng sao 25 / 70 / 150 / 280');
let g = mk(null);
const old = JSON.parse(g.serialize()); delete old.xpv;
const oldXp = [{ wood: 95 }, { wood: 30, farm: 52 }, { farm: 12 }, { build: 5 }]; // cũ: 5★, 3★/4★, 2★, 1★
old.villagers.forEach((o, i) => { o.xp = oldXp[i]; });
const g2 = mk(old);
const st = (v, j) => { const x = v.xp[j] || 0; let l = 0; for (const t of SKILL) if (x >= t) l++; return l; };
ok(st(g2.villagers[0], 'wood') === 5 && g2.villagers[0].xp.wood === 280, `5★ cũ (95 KN) → ${g2.villagers[0].xp.wood} KN, vẫn 5★`);
ok(st(g2.villagers[1], 'wood') === 3 && g2.villagers[1].xp.wood === 70 && st(g2.villagers[1], 'farm') === 4 && g2.villagers[1].xp.farm === 150, '3★ (30 KN) → 70, 4★ (52 KN) → 150');
ok(st(g2.villagers[2], 'farm') === 2 && g2.villagers[2].xp.farm === 25 && g2.villagers[3].xp.build === 5, '2★ (12) → 25; 1★ giữ nguyên 5');
const v5 = g2.villagers[0];
ok(v5.job !== 'wood' || v5.toolTier === 2, 'Tiều phu 5★ cũ vẫn cầm rìu vàng');
// Chỉ chuyển đổi một lần
const g3 = mk(JSON.parse(g2.serialize()));
ok(g3.villagers[2].xp.farm === 25 && g3.villagers[3].xp.build === 5, 'Lần tải sau không chuyển đổi lại (xpv = 2)');
const g3b = mk((() => { const s = JSON.parse(g2.serialize()); s.villagers[3].xp = { build: 30 }; return s; })());
ok(g3b.villagers[3].xp.build === 30, 'Bản lưu mới: 30 KN giữ nguyên (không bị coi là ngưỡng cũ)');

// 2) 1 quà / ngày, đổi lượt lúc 06:00
g = mk(null); const v = g.villagers.find(x => x.job === 'farm'); g.goods.soup = 5; g.goods.jam = 5;
g.setHour(9);
ok(!g.giftDish(v, 'soup').err, 'Tặng lần 1 trong ngày');
ok(g.giftedToday(v) && g.giftDish(v, 'jam').err, 'Lần 2 cùng ngày bị chặn');
g.setHour(23); ok(g.giftedToday(v), '23:00 vẫn là cùng lượt');
g.setDay(g.day() + 1); g.setHour(5.5); ok(g.giftedToday(v), '05:30 sáng hôm sau chưa đổi lượt');
g.setHour(6.05); ok(!g.giftedToday(v), '06:00 sáng hôm sau đã đổi lượt');
const gd = mk(JSON.parse(g.serialize())); g.giftDish(v, 'jam');
const gl = mk(JSON.parse(g.serialize()));
ok(gl.giftedToday(gl.villagers[g.villagers.indexOf(v)]), 'Tải lại giữ "Đã tặng hôm nay"');
const o2 = JSON.parse(g.serialize()); o2.villagers.forEach(o => delete o.gd); const gn = mk(o2);
ok(gn.villagers.every(x => x.giftDay === -99 && !gn.giftedToday(x)), 'Bản lưu cũ: chưa ai được tặng');
gn.setDay(1); gn.setHour(5.2); ok(gn.villagers.every(x => !gn.giftedToday(x)), 'Ngày 1 trước 06:00: bản lưu cũ vẫn tặng được');

// 3) Lễ hội
g = mk(null);
ok(!g.cropUnlocked('bi') && g.cap() === 300 && !g.unlocked('juicer'), 'Làng mới: Bí đỏ khoá, kho 300, Xưởng khoá');
const festNow = () => { g.setDay(Math.floor((g.day() - 1) / 3) * 3 + 2); Object.assign(g.res, { food: 999, wood: 999, coins: 9999 }); const e = g.startFestival(); for (let i = 0; i < 100; i++) g.updateFestival(1); return e; };
g.villagers.forEach(x => x.energy = 20); const h0 = g.happiness();
let e = festNow();
ok(!e && g.cropUnlocked('bi') && g.seeds.bi >= 6, 'Lễ hội 1: mở Bí đỏ + 6 hạt');
ok(g.villagers.every(x => x.energy === 100), 'Cả làng hồi đầy năng lượng');
ok(g.time < g.celebUntil && g.happiness() >= Math.min(100, h0 + 15), `+15% hạnh phúc (${h0} → ${g.happiness()})`);
g.setDay(g.day() + 3); e = festNow(); ok(!e && g.cap() === 400, 'Lễ hội 2: kho +100');
g.setDay(g.day() + 3); e = festNow(); ok(!e && g.cropUnlocked('thanhlong') && g.seeds.thanhlong >= 3, 'Lễ hội 3: Thanh long + 3 hạt');
g.setDay(g.day() + 3); e = festNow(); ok(!e && g.unlocked('juicer') && g.unlocked('rockgarden') && g.thLevel() < 2, 'Lễ hội 4: bản vẽ Xưởng + Tiểu cảnh khi Nhà Chung cấp 1');
for (let i = 0; i < 6; i++) { g.setDay(g.day() + 3); festNow(); }
ok(g.cap() === 600, `Lễ hội 5–8: +50 mỗi lần, sau đó dừng (kho ${g.cap()})`);
// bản lưu cũ đã tổ chức 2 lễ hội: tự mở
const ol = JSON.parse(mk(null).serialize()); ol.stats.festivals = 2; const gf = mk(ol);
ok(gf.cropUnlocked('bi') && gf.cap() === 400, 'Bản lưu cũ có 2 lễ hội: tự mở Bí đỏ, kho 400');

// 4) Quà quay lại
g = mk(null);
const s0 = JSON.parse(g.serialize());
const mkAway = mins => { const s = JSON.parse(JSON.stringify(s0)); s.savedAt = Date.now() - mins * 60000; return mk(s); };
ok(!mkAway(5).offlineGift, 'Vắng 5 phút: không có quà');
const a2 = mkAway(120), jobs = j => a2.villagers.filter(x => x.job === j).length, workers = a2.villagers.filter(x => a2.skilled(x.job)).length;
ok(a2.offlineGift && a2.offlineGift.mins === 120 && a2.offlineGift.wood === 2 * OFFLINE.wood * jobs('wood') && a2.offlineGift.coins === 2 * OFFLINE.coins * workers, `Vắng 2 giờ: ${JSON.stringify(a2.offlineGift)}`);
const a9 = mkAway(9 * 60); ok(a9.offlineGift.mins === 360 && a9.offlineGift.wood === 6 * OFFLINE.wood * jobs('wood'), 'Vắng 9 giờ: tính tối đa 6 giờ');
ok(!mkAway(-30).offlineGift, 'Đồng hồ máy lùi: không có quà');
const noSave = JSON.parse(JSON.stringify(s0)); delete noSave.savedAt; ok(!mk(noSave).offlineGift, 'Bản lưu cũ không có savedAt: không có quà');
// nhận quà: không vượt kho
a2.res.wood = a2.cap() - 10; const c0 = a2.res.coins, got = a2.claimOffline();
ok(got.wood === 10 && a2.res.wood === a2.cap() && a2.res.coins === c0 + got.coins && !a2.offlineGift, 'Nhận quà: gỗ dừng ở sức chứa, xu cộng đủ');
// chưa nhận mà đóng game: quà được giữ và cộng dồn
const a3 = mkAway(60), keep = a3.offlineGift; const s3 = JSON.parse(a3.serialize()); s3.savedAt = Date.now() - 30 * 60000;
const a4 = mk(s3); ok(a4.offlineGift && a4.offlineGift.mins === 90 && a4.offlineGift.coins === keep.coins + Math.round(0.5 * OFFLINE.coins * workers), 'Quà chưa nhận được giữ và cộng dồn');
const cr = JSON.parse(JSON.stringify(s0)); cr.savedAt = Date.now() - 120 * 60000; const gc = new Game(new THREE.Scene(), createWorld(new THREE.Scene()), cr, { creative: true });
ok(!gc.offlineGift, 'Chế độ sáng tạo: không tính quà');
console.log(fails ? `${fails} FAIL` : 'Tất cả PASS'); process.exit(fails ? 1 : 0);
