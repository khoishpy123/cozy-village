// Lưu khi Thương nhân đang tới / đang rời đi
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld } = await import(SRC + 'world.js');
const { Game } = await import(SRC + 'game.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = s => new Game(new THREE.Scene(), createWorld(new THREE.Scene()), s, {});
let g = mk(null);
g.merchantTimer = 0; g.updateMerchant(0.1);
const m = g.merchant;
ok(m && m.phase === 'arrive', 'Thương nhân đang tới');
for (const [k, n] of m.orders[0].items) g.goods[k] = n;
ok(!g.deliverOrder(0).err, 'Giao đơn 1 khi đang tới');
let g2 = mk(JSON.parse(g.serialize()));
ok(g2.merchant && g2.merchant.phase === 'stay' && g2.merchant.orders[0].done && g2.merchant.left === 180, 'Tải lại khi đang tới: đứng ở sạp, đơn 1 vẫn đã giao');
// đủ 3/3 rồi rời đi
for (const o of g2.merchant.orders) for (const [k, n] of o.items) g2.goods[k] = (g2.goods[k] || 0) + n;
g2.deliverOrder(1); const d = g2.deliverOrder(2);
ok(d.bonus, 'Nhận gói quà 3/3');
g2.merchant.left = 0; g2.updateMerchant(0.1);
ok(g2.merchant.phase === 'leave', 'Đang rời đi');
const sets = g2.stats.orderSets;
const g3 = mk(JSON.parse(g2.serialize()));
g3.updateMerchant(0.1);
ok(!g3.merchant && g3.merchantTimer > 100, `Tải lại khi đang rời đi: không có thương nhân, chờ ${Math.round(g3.merchantTimer)} giây`);
ok(g3.stats.orderSets === sets, 'Không nhận lại gói quà');
// bản lưu cũ có merchantTimer âm (thương nhân đang ở làng theo code cũ)
const old = JSON.parse(g.serialize()); delete old.merchant; old.merchantTimer = -40;
const g4 = mk(old);
ok(!g4.merchant && g4.merchantTimer > 100, 'Bản lưu cũ có bộ đếm âm: chờ lượt ghé bình thường');
console.log(fails ? `${fails} FAIL` : 'Tất cả PASS'); process.exit(fails ? 1 : 0);
