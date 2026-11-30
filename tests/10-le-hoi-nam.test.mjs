// Kiểm tra headless: Lễ hội leo thang theo Năm (Ấm cúng + món chế biến), thưởng chỗ ở mỗi năm, bản lưu
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game, festYearReq, FEST_YEAR_BEDS, DISHES } = await import(SRC + 'game.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = (s, o = {}) => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, o);
const rich = g => { Object.assign(g.res, { food: 9999, wood: 9999, coins: 99999 }); g.cap = () => 1e7; };
const toYear = (g, y) => g.setDay((y - 1) * 12 + 2); // ngày 2 mùa Xuân của năm y (lễ hội mở)
const cozyTo = (g, pts) => { let x = -40; while (g.cozyInfo().total < pts) { g.place('well', x, 40, true); x += 3; g.cozyDirty = true; } }; // giếng: 15 điểm / cái
const finish = g => { for (let i = 0; i < 200 && g.fest; i++) g.updateFestival(1); };

// 1) Bảng điều kiện
const R = [1, 2, 3, 4, 5].map(festYearReq);
ok(R[0].cozy === 30 && R[0].dishes === 0, 'Năm 1: 30 điểm Ấm cúng, chưa cần món');
ok(R[1].cozy === 80 && R[1].dishes === 2 && R[1].fancy === 0, 'Năm 2: 80 điểm + 2 món chế biến');
ok(R[2].cozy === 150 && R[2].dishes === 4 && R[2].fancy === 1, 'Năm 3: 150 điểm + 4 món (≥1 cao cấp)');
ok(R.every((r, i) => i === 0 || (r.cozy > R[i - 1].cozy && r.dishes >= R[i - 1].dishes && r.fancy >= R[i - 1].fancy)), `Tăng dần mỗi năm: ${R.map(r => r.cozy).join(' → ')} điểm`);

// 2) Năm 1
let g = mk(null); rich(g); toYear(g, 1);
ok(g.year() === 1 && /30 điểm Ấm cúng/.test(g.startFestival() || ''), 'Năm 1, chưa trang trí: không tổ chức được, báo cần 30 điểm');
const pop0 = g.popCap(), food0 = g.res.food;
cozyTo(g, 30); const pop1 = g.popCap();
ok(!g.startFestival() && g.fest, `Đủ ${g.cozyInfo().total} điểm: tổ chức được`);
ok(g.res.food < food0, 'Vẫn trừ chi phí tài nguyên như cũ');
ok(g.festYears === 1 && g.festYearLast === 1 && g.popCap() === pop1 + FEST_YEAR_BEDS, `Lễ hội đầu tiên năm 1: +${FEST_YEAR_BEDS} chỗ ở (${pop1} → ${g.popCap()})`);
const th = g.buildings.find(b => b.type === 'townhall'); ok(g.bedsOf(th) === 3 + FEST_YEAR_BEDS, 'Chỗ ở thưởng nằm trong Nhà Chung (có giường ngủ)');
finish(g);
g.setDay(5); ok(!g.startFestival() && g.festYears === 1, 'Lễ hội thứ hai cùng năm: không thưởng thêm');
finish(g); void pop0;

// 3) Năm 2: cần món
toYear(g, 2); rich(g);
for (const d of DISHES) g.goods[d] = 0;
ok(/80 điểm/.test(g.startFestival() || ''), 'Năm 2 mà mới 30+ điểm: cần 80 điểm');
cozyTo(g, 80);
ok(/2 món chế biến/.test(g.startFestival() || ''), 'Đủ 80 điểm nhưng chưa có món: báo cần 2 món');
g.goods.soup = 3; g.goods.jam = 1;
ok(!g.startFestival() && g.goods.soup + g.goods.jam === 2, `Có món: tổ chức được, dâng 2 món (còn súp ${g.goods.soup}, mứt ${g.goods.jam})`);
ok(g.festYears === 2, 'Năm 2: +2 chỗ ở nữa');
finish(g);

// 4) Năm 3: cần món cao cấp
toYear(g, 3); rich(g); cozyTo(g, 150); for (const d of DISHES) g.goods[d] = 0;
g.goods.soup = 10;
ok(/ít nhất 1 món cao cấp/.test(g.startFestival() || ''), 'Năm 3: 10 súp nhưng không có món cao cấp → chưa được');
g.goods.pumpkinpie = 1;
ok(!g.startFestival() && g.goods.pumpkinpie === 0 && g.goods.soup === 7, `Có 1 bánh bí: dâng bánh bí + 3 súp (còn súp ${g.goods.soup})`);
finish(g);

// 5) Sáng tạo: không đòi điều kiện
const gc = mk(null, { creative: true }); toYear(gc, 3); ok(gc.festReq().ok && !gc.startFestival(), 'Chế độ Sáng tạo: không cần điều kiện năm');

// 6) Bản lưu
const s = JSON.parse(g.serialize());
ok(s.fy === 3 && s.fyl === 3, 'Lưu số năm đã nhận thưởng');
const g2 = mk(s); ok(g2.festYears === 3 && g2.festBeds() === 6 && g2.popCap() === g.popCap(), 'Tải lại giữ +6 chỗ ở');
const old = JSON.parse(g.serialize()); delete old.fy; delete old.fyl;
old.clock = (3 - 1) * 12 * 360 + 400; old.stats.festivals = 7; // bản cũ: đang năm 3, đã tổ chức 7 lễ hội
const g3 = mk(old); ok(g3.year() === 3 && g3.festYears === 2 && g3.festYearLast === 2, 'Bản lưu cũ năm 3: tính 2 năm đã qua là đã nhận, năm 3 vẫn còn thưởng');
const old2 = JSON.parse(g.serialize()); delete old2.fy; delete old2.fyl; old2.clock = 400; old2.stats.festivals = 0;
const g4 = mk(old2); ok(g4.festYears === 0 && g4.festYearLast === 0, 'Bản lưu cũ năm 1: chưa nhận gì, không lỗi');

// 7) Vòng cập nhật
try { const gg = mk(null); for (let i = 0; i < 600; i++) gg.update(0.1, 0.1); ok(true, '60 giây cập nhật không lỗi'); } catch (e) { ok(false, e.stack); }

console.log(fails ? `\n${fails} FAIL` : '\nTẤT CẢ ĐẠT');
process.exit(fails ? 1 : 0);
