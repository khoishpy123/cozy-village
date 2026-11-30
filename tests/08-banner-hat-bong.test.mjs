// Kiểm tra headless: phân loại banner / Nhật ký, cooldown 20 giây, bể hạt 30, bóng đổ theo sự kiện
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game } = await import(SRC + 'game.js');
// Bộ này kiểm tra cột mốc / lửa trại / banner của Lễ hội, không kiểm tra điều kiện theo năm (test10 lo phần đó): coi như đã đủ điều kiện
{ const _fr = Game.prototype.festReq; Game.prototype.festReq = function () { return { ..._fr.call(this), ok: true, okCozy: true, okDish: true, dishes: 0, fancy: 0 }; }; }
const { bannerGate, BANNER_KINDS, BANNER_CD, BANNER_MS } = await import(SRC + 'notify.js');
const { Particles, MAX_PARTICLES } = await import(SRC + 'particles.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = (s, o = {}) => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, o);
// Ghi lại banner / Nhật ký như ui.js nối vào
const wire = g => { g.banners = []; g.logs = []; g.alert = (k, m) => { g.banners.push(k); g.note(m); }; g.toast = m => { g.logs.push(m); g.note(m); }; return g; };

// 1) Cổng cooldown
ok(BANNER_MS === 2500 && BANNER_CD === 20000, 'Banner 2,5 giây, cooldown 20 giây');
const cool = {};
ok(bannerGate(cool, 'fox', 0) && !bannerGate(cool, 'fox', 19999) && bannerGate(cool, 'fox', 20000), 'Cùng loại: chặn trong 20 giây, cho lại sau đó');
ok(bannerGate(cool, 'storm', 100), 'Khác loại: không bị chặn');
ok(bannerGate(cool, '', 1) && bannerGate(cool, '', 2) && bannerGate(cool, undefined, 3), 'Phản hồi thao tác (không loại): không cooldown');
ok(BANNER_KINDS.join() === 'fire,food,fox,storm,merchant,fest,caravan,meteor', 'Đúng 8 loại banner (6 cũ + Đoàn lữ hành, Mưa sao băng)');

// 2) Sự kiện chính lên banner
let g = wire(mk(null));
g.putOutFire('wood'); ok(g.banners.at(-1) === 'fire', 'Lửa trại tắt → banner');
g.startStorm(); ok(g.banners.at(-1) === 'storm', 'Mưa bão → banner');
g.res.food = 0; g.update(0.05, 0.05); ok(g.banners.at(-1) === 'food', 'Hết lương thực → banner');
const nFood = g.banners.filter(k => k === 'food').length; g.update(0.05, 0.05); ok(g.banners.filter(k => k === 'food').length === nFood, 'Còn đói: không báo lặp mỗi khung hình');
const fb = g.buildings.find(b => b.type === 'farm'); for (const c of fb.farm.cells) { c.k = 'cai'; c.g = 1; } g.syncField(fb.farm);
g.spawnFarmFox(fb); ok(g.banners.at(-1) === 'fox', 'Cáo tới ruộng → banner');
{ const nF = g.banners.filter(k => k === 'fox').length; g.fox.phase = 'wait'; g.fox.t = 0; g.foxRaid(); ok(g.banners.filter(k => k === 'fox').length === nF + 1, 'Cáo phá ruộng → banner'); }
// Lương thực nhấp nhô quanh 0 (có thu nhỏ giọt): chỉ 1 cảnh báo, không lặp Nhật ký
{ const gh = wire(mk(null)); for (const k of Object.keys(gh.goods)) gh.goods[k] = 0;
  for (let i = 0; i < 3600; i++) { gh.res.food = (i % 20) < 10 ? 0 : 3; gh.update(0.1, 0.1); }
  const nA = gh.banners.filter(k => k === 'food').length, nL = gh.log.filter(e => e.text.includes('Hết lương thực')).length;
  ok(nA === 1 && nL === 1, `Lương thực chập chờn 0 ↔ 3 trong 6 phút: ${nA} cảnh báo, ${nL} dòng Nhật ký`);
  gh.res.food = 20; gh.update(0.1, 0.1); gh.res.food = 0; gh.update(0.1, 0.1);
  ok(gh.banners.filter(k => k === 'food').length === 2, 'Kho hồi ≥ 10 rồi cạn lại: báo lần nữa'); }
// Tháp canh báo trước cáo / bão: lên banner
{ const gt = wire(mk(null)); gt.place('tower', -12, -8, true); gt.place('coop', 14, -10, true); gt.eventT = 31; gt.pickEvent = () => 'fox'; gt.updateEvents(2);
  ok(gt.banners.at(-1) === 'fox', 'Tháp canh báo trước cáo → banner'); }
g = wire(mk(null)); g.setDay(2); Object.assign(g.res, { food: 999, wood: 999, coins: 9999 }); g.startFestival();
ok(!g.banners.includes('fest'), 'Bắt đầu lễ hội (người chơi bấm): không chiếm banner');
for (let i = 0; i < 200; i++) g.updateFestival(1); ok(g.banners.at(-1) === 'fest', 'Hoàn thành Lễ hội → banner');
g = wire(mk(null)); g.spawnMerchant ? g.spawnMerchant() : null;
if (g.merchant) { g.merchant.phase = 'arrive'; for (let i = 0; i < 2000 && g.merchant && g.merchant.phase !== 'stay'; i++) g.update(0.1, 0.1); ok(g.banners.includes('merchant'), 'Thương nhân ghé làng → banner'); }

// 3) Thông báo định kỳ: chỉ Nhật ký
g = wire(mk(null));
const v = g.villagers.find(x => x.job === 'wood'); g.addXp(v, 30);
const b0 = g.banners.length; const h = g.place('house', -12, -8, false); g.complete(h);
g.res.wood = 10; g.onNewDay();
ok(g.banners.length === b0 && g.logs.some(m => m.includes('lên tay nghề')) && g.logs.some(m => m.includes('xây xong')), 'Lên sao, xây xong: chỉ ghi Nhật ký, không banner');
ok(g.log.some(e => e.text.includes('Lửa trại đốt 2 gỗ')), 'Gỗ lửa trại mỗi ngày: một dòng Nhật ký');
const t = g.world.cuttables.find(x => x.state === 'standing' && !g.treeNearBuilding(x)); t.state = 'stump'; t.t = 99.95; g.updateTree(t, 0.1, 0.1);
g.onNewDay(); ok(g.log.some(e => /cây trong rừng đã mọc lại/.test(e.text)) && g.regrowN === 0, 'Cây mọc lại: gộp 1 dòng Nhật ký mỗi ngày');
g.weather = 'rain'; g.weatherT = 0; g.setHour(10); g.updateSeason(0.1); ok(g.banners.length === b0 && g.logs.some(m => m.includes('cầu vồng')), 'Tạnh mưa: chỉ Nhật ký');
const n0 = g.logN; g.note('x'); ok(g.logN === n0 + 1, 'Đếm mục Nhật ký mới (huy hiệu chưa đọc)');

// 4) Bể hạt: tối đa 30, ưu tiên hạt đất hơn khói
const P = new Particles(new THREE.Scene());
for (let i = 0; i < 50; i++) P.smoke(0, 1, 0);
P.update(0.01); ok(P.live === MAX_PARTICLES && MAX_PARTICLES === 30, `Khói dày đặc: vẫn chỉ ${P.live} hạt`);
P.bits(0, 0.4, 0, false, 10); P.update(0.01);
ok(P.live === 30 && P.n.soil === 10 && P.n.smoke === 20, 'Hạt đất (thao tác) thay chỗ khói cũ nhất');
for (let i = 0; i < 40; i++) P.smoke(0, 1, 0); P.update(0.01);
ok(P.n.soil === 10, 'Khói mới không đẩy được hạt đất đang bay');
const kids = P.mesh.smoke.parent.children.length; for (let i = 0; i < 300; i++) { P.bits(0, 0.4, 0, i % 2 === 0, 6); P.update(0.05); }
ok(P.mesh.smoke.parent.children.length === kids, 'Vuốt liên tục: không thêm / bớt Mesh nào trong scene');
g = mk(null); const before = g.scene.children.length; const fb2 = g.buildings.find(b => b.type === 'farm');
for (let i = 0; i < 10; i++) g.plantCell(fb2, i, true); ok(g.scene.children.length === before, 'Gieo ô (headless, không có bể hạt): không thêm Mesh rời vào scene');

// 5) Bóng đổ theo sự kiện
g = mk(null); let marks = 0; g.shadowDirty = () => marks++;
g.place('house', -12, -8, true); ok(marks >= 1, 'Đặt / xây xong công trình: yêu cầu vẽ lại bóng');
const site = g.place('house', 14, -10, false); site.progress = 0.3; g.update(0.1, 0.1); ok(g.shadowBusy, 'Công trình đang cao dần: bóng cập nhật theo');
const tr = g.world.cuttables.find(x => x.state === 'standing'); tr.state = 'falling'; tr.t = 0; tr.dir = 1;
g.update(0.1, 0.1); ok(g.shadowBusy, 'Cây đang đổ: bóng cập nhật theo');
const g2 = mk(null); g2.update(0.1, 0.1); ok(!g2.shadowBusy, 'Làng yên tĩnh: không vẽ lại bóng mỗi khung hình');

console.log(fails ? `\n${fails} FAIL` : '\nTẤT CẢ ĐẠT');
process.exit(fails ? 1 : 0);
