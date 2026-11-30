// Kiểm tra headless: đom đóm ban đêm (bể 30 con, 1 InstancedMesh, hiện / ẩn theo giờ, thời tiết, mùa) và lá vàng rơi thưa ngày Thu
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { createWorld, POND, heightAt } = await import(SRC + 'world.js');
const { Game } = await import(SRC + 'game.js');
const { Fireflies, FIREFLY_N } = await import(SRC + 'fireflies.js');
const { Weather } = await import(SRC + 'weather.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const scene = new THREE.Scene(), world = createWorld(scene), g = new Game(scene, world, null, {});
const kids0 = scene.children.length;
const ff = new Fireflies(scene, world, g);
ok(scene.children.length === kids0 + 1 && ff.mesh.isInstancedMesh && ff.mesh.count === FIREFLY_N && FIREFLY_N === 30, 'Đom đóm: đúng 1 InstancedMesh, bể 30 con');
ok(!ff.mesh.castShadow && ff.mat.isMeshStandardMaterial && ff.mat.flatShading && ff.mat.emissiveIntensity >= 2, 'Khối đa giác phẳng, phát sáng đủ mạnh cho lớp tỏa sáng, không đổ bóng');
let pls = 0; scene.traverse(o => { if (o.isPointLight) pls++; }); ok(pls === 0, 'Không thêm đèn thật');

const C = new THREE.Vector3(POND.x + 6, 0, POND.z);
const run = (sec, night, dusk, dt = 0.05) => { for (let i = 0; i < sec / dt; i++) ff.update(dt, night, dusk, C); };
const sizes = () => { const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), out = []; for (let i = 0; i < FIREFLY_N; i++) { ff.mesh.getMatrixAt(i, m); m.decompose(p, q, s); out.push({ s: s.x, x: p.x, y: p.y, z: p.z }); } return out; };

g.setSeason(1); g.weather = 'clear'; g.setHour(12);
run(2, 0, 0); ok(!ff.mesh.visible, 'Ban ngày: không có đom đóm');
g.setHour(22); run(8, 1, 0); const S = sizes();
ok(ff.mesh.visible && S.filter(o => o.s > 0.05).length >= 10, `Ban đêm mùa Hạ trời quang: ${S.filter(o => o.s > 0.05).length}/30 con đang sáng`);
ok(S.filter(o => o.s > 0.05).every(o => { const y = o.y - heightAt(o.x, o.z); return y > 0.1 && y < 2.5; }), 'Bay thấp quanh bụi cây / hoa (cách mặt đất 0,1–2,5)');
ok(S.filter(o => o.s > 0.05).every(o => Math.hypot(o.x - C.x, o.z - C.z) < 40), 'Chỉ bay quanh vùng camera (trong 40 ô)');
// Quét dài (nhiều vòng đời, nhiều điểm neo trên đất dốc): không con nào sát / lún đất. Trước đây độ cao lấy theo mặt đất
// tại điểm neo nên bay sang dốc cao hơn có lúc chỉ còn −0,02 (lỗi ngẫu nhiên trên GitHub Actions)
{ let lo = Infinity, hi = -Infinity; for (let f = 0; f < 3000; f++) { ff.update(0.05, 1, 0, C); if (f % 10) continue; for (const o of sizes()) if (o.s > 0.05) { const y = o.y - heightAt(o.x, o.z); lo = Math.min(lo, y); hi = Math.max(hi, y); } }
  ok(lo >= 0.1 && hi <= 2.5, `150 giây bay: luôn cách mặt đất ${lo.toFixed(2)}–${hi.toFixed(2)} (trong 0,1–2,5)`); }
const nearPond = S.filter(o => o.s > 0.05 && Math.hypot(o.x - POND.x, o.z - POND.z) < POND.r + 3).length;
ok(nearPond > 0, `Có đom đóm quanh bờ hồ (${nearPond} con)`);
const before = S.map(o => o.x + ',' + o.z).join('|'); run(1, 1, 0); ok(sizes().map(o => o.x + ',' + o.z).join('|') !== before, 'Đom đóm bay lượn (vị trí đổi theo thời gian)');
g.setHour(18.6); run(1, 0.1, 0.9); ok(ff.mesh.visible, 'Hoàng hôn: đã bắt đầu có đom đóm');
g.setHour(22); run(10, 1, 0); g.setHour(5.2); run(10, 1, 0); const dawnK = ff.k; g.setHour(6.2); run(12, 0.5, 0.9);
ok(dawnK > 0.05 && dawnK < 0.6 && !ff.mesh.visible, `Gần bình minh: thưa dần (${dawnK.toFixed(2)} lúc 5h12), trời rạng thì tắt hẳn`);
g.setHour(22);
g.weather = 'rain'; run(10, 1, 0); ok(!ff.mesh.visible, 'Trời mưa: đom đóm ẩn');
g.weather = 'storm'; run(2, 1, 0); ok(!ff.mesh.visible, 'Mưa bão: đom đóm ẩn');
g.weather = 'clear'; g.setSeason(3); run(10, 1, 0); ok(!ff.mesh.visible, 'Mùa Đông: không có đom đóm');
g.setSeason(0); run(10, 1, 0);
// Không cấp phát trong vòng lặp: đếm số đối tượng trong cảnh, hình học / vật liệu không đổi sau nhiều khung hình
const geo = ff.mesh.geometry, mat = ff.mesh.material, kids = scene.children.length; run(30, 1, 0, 1 / 60);
ok(ff.mesh.geometry === geo && ff.mesh.material === mat && scene.children.length === kids, '30 giây chạy: không tạo thêm mesh / hình học / vật liệu');

// Lá vàng rơi thưa ngày Thu trời quang (chế độ 'drift'): màu lá, thưa hơn ngày gió lá
const ws = new THREE.Scene(), w = new Weather(ws), c0 = new THREE.Vector3();
for (let i = 0; i < 200; i++) w.update(0.05, 0.05, 'drift', c0);
const drift = w.flakes.geometry.drawRange.count, col = w.flakes.geometry.attributes.color;
ok(w.flakes.visible && drift > 0 && drift < 260, `Ngày Thu quang: ${drift} chiếc lá rơi (ít hơn 260 của ngày gió lá)`);
ok(col.getX(0) > col.getZ(0) && col.getY(0) < col.getX(0), 'Màu lá vàng cam');
for (let i = 0; i < 400; i++) w.update(0.05, 0.05, 'petals', c0);
ok(w.flakes.visible && w.flakes.geometry.drawRange.count === 220, 'Mùa Xuân trời quang: vẫn là cánh hoa (220 hạt)');
const kids2 = ws.children.length; for (let i = 0; i < 300; i++) w.update(0.05, 0.05, i % 100 < 50 ? 'drift' : 'clear', c0);
ok(ws.children.length === kids2, 'Đổi qua lại lá / trời quang: không thêm đối tượng vào cảnh');

console.log(fails ? `\n${fails} kiểm tra lỗi` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
