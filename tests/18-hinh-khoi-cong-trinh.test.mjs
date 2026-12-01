// Kiểm tra headless: hình khối và khớp nối của các công trình (Nhà Gỗ, Lán Tiều Phu, Lán Thợ Đá, Ruộng Rau, Cối Xay Gió, Cối Xay Nước, Nhà Kho,
// Sạp Chợ, Tiệm Bánh, Xưởng Chế Biến, Chuồng Gà, Chuồng Bò, Chuồng Cừu)
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { makeBuilding, setRoofColor, C } = await import(SRC + 'models.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const bb = o => { o.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(o); };
const meshes = g => { const a = []; g.traverse(o => o.isMesh && a.push(o)); return a; };
const P = o => o.geometry.parameters || {};
const isBox = (o, w, h, d) => o.geometry.type === 'BoxGeometry' && Math.abs(P(o).width - w) < 1e-6 && Math.abs(P(o).height - h) < 1e-6 && Math.abs(P(o).depth - d) < 1e-6;

// Mọi công trình: khối phẳng (flatShading), vật liệu nhám, đổ bóng thật
for (const t of ['house', 'lumber', 'quarry', 'farm', 'windmill', 'watermill', 'storehouse', 'market', 'bakery', 'juicer', 'coop', 'cowpen', 'sheepfold']) {
  const ms = meshes(makeBuilding(t, 0));
  ok(ms.every(m => m.castShadow && m.receiveShadow && m.material.isMeshStandardMaterial && m.material.flatShading), `${t}: mọi khối MeshStandard flatShading, đổ / nhận bóng`);
}

// 1) Nhà Gỗ: thùng gỗ và thùng tròn đứng trên mặt cỏ ngoài bệ đá, không chắn bậc thềm, cửa xoay và điểm cửa giữ nguyên
{
  const g = makeBuilding('house', 0), ms = meshes(g);
  const plinth = ms.find(m => isBox(m, 3.05, 0.35, 2.85)), pb = bb(plinth);
  const crate = ms.find(m => isBox(m, 0.5, 0.35, 0.35)), barrel = ms.find(m => m.geometry.type === 'CylinderGeometry' && P(m).radiusTop === 0.22 && P(m).height === 0.5);
  const ok1 = [crate, barrel].every(o => { const b = bb(o); return Math.abs(b.min.y) < 1e-6 && (b.max.x <= pb.min.x + 0.03 || b.min.x >= pb.max.x - 0.03) && b.max.z < pb.max.z; });
  ok(crate && barrel && ok1, 'Nhà Gỗ: thùng gỗ / thùng tròn đặt trên mặt cỏ sát hai bên hông bệ, không lơ lửng ngoài mép trước');
  const di = g.userData.doorInfo;
  ok(g.userData.doors.length === 1 && di && di.x === 0.5 && di.lift.length === 2, 'Nhà Gỗ: cửa xoay và toạ độ cửa (doorInfo) giữ nguyên');
}

// 2) Lán Tiều Phu: 4 cột chạm khít mặt dưới mái dốc, có 2 xà ngang và 4 nẹp trên mái
{
  const g = makeBuilding('lumber', 0); g.updateWorldMatrix(true, true);
  const roof = meshes(g).find(m => isBox(m, 3.6, 0.14, 2.9));
  const inv = roof.matrixWorld.clone().invert();
  const posts = meshes(g).filter(m => m.geometry.type === 'CylinderGeometry' && P(m).radiusTop === 0.1 && P(m).radialSegments === 6);
  const gaps = posts.map(p => { const top = new THREE.Vector3(p.position.x, p.position.y + P(p).height / 2, p.position.z).applyMatrix4(inv); return top.y + 0.07; });
  ok(posts.length === 4 && gaps.every(d => d >= 0 && d <= 0.06), `Lán Tiều Phu: đỉnh 4 cột chạm mặt dưới mái (cắm sâu ${gaps.map(d => d.toFixed(3)).join(' / ')})`);
  ok(meshes(g).filter(m => isBox(m, 3.25, 0.12, 0.12)).length === 2 && roof.children.filter(m => isBox(m, 0.12, 0.06, 2.95)).length === 4, 'Lán Tiều Phu: 2 xà ngang đỡ mái, 4 nẹp nổi trên mái');
}

// 3) Lán Thợ Đá: xe đẩy ngoài lối cửa, bánh chạm mặt cỏ, có tay kéo; có bệ móng, khung cửa, cột góc, gờ ngói
{
  const g = makeBuilding('quarry', 0), ms = meshes(g);
  const cart = g.children.find(o => o.isGroup && o.children.some(c => isBox(c, 0.9, 0.4, 0.6))), cb = bb(cart);
  const doorLane = new THREE.Box3(new THREE.Vector3(-0.95, 0, 0.36), new THREE.Vector3(-0.45, 2, 3));
  ok(cart && !cb.intersectsBox(doorLane), `Lán Thợ Đá: xe đẩy nằm ngoài lối ra cửa (x ${cb.min.x.toFixed(2)}…${cb.max.x.toFixed(2)})`);
  const wheels = cart.children.filter(c => c.geometry.type === 'CylinderGeometry' && P(c).radiusTop === 0.25);
  ok(wheels.length === 2 && wheels.every(w => Math.abs(bb(w).min.y) < 1e-6), 'Lán Thợ Đá: hai bánh xe chạm đúng mặt cỏ');
  ok(cart.children.some(c => isBox(c, 0.05, 0.05, 0.46)), 'Lán Thợ Đá: xe có tay kéo');
  ok(ms.some(m => isBox(m, 2.3, 0.22, 2.1)) && ms.some(m => isBox(m, 0.66, 0.98, 0.06)) && ms.filter(m => isBox(m, 0.14, 1.18, 0.14)).length === 4 && ms.filter(m => isBox(m, 0.18, 0.12, 2.2)).length === 1, 'Lán Thợ Đá: bệ móng đá, khung cửa, 4 cột góc, nóc mái có gờ');
}

// 4) Ruộng Rau: thanh ngang hai bên lối vào dừng tại tâm cọc cổng
{
  const ms = meshes(makeBuilding('farm', 0));
  const posts = ms.filter(m => isBox(m, 0.12, 0.5, 0.12) && Math.abs(m.position.z - 2.9) < 1e-6).map(m => m.position.x);
  const gate = Math.min(...posts.filter(x => x > 0));
  const rails = ms.filter(m => m.geometry.type === 'BoxGeometry' && P(m).height === 0.07 && P(m).depth === 0.07 && Math.abs(m.position.z - 2.9) < 1e-6);
  ok(rails.length === 2 && rails.every(r => Math.abs(Math.abs(r.position.x) - P(r).width / 2 - gate) < 1e-6), `Ruộng Rau: thanh ngang dừng đúng tâm cọc cổng ±${gate.toFixed(2)}`);
}

// 5) Cối Xay Gió: đầu cánh thấp nhất cách đất an toàn, cánh không chạm thân tháp, cửa không nằm dưới cánh, có vòng móng
{
  const g = makeBuilding('windmill', 0), hub = g.userData.blades;
  let low = Infinity, near = Infinity;
  for (let i = 0; i < 72; i++) {
    hub.rotation.z = i / 72 * Math.PI * 2; g.updateWorldMatrix(true, true);
    for (const m of meshes(hub)) if (m.geometry.type === 'BoxGeometry') {
      const b = new THREE.Box3().setFromObject(m); low = Math.min(low, b.min.y);
      if (b.min.y < 3.6) near = Math.min(near, b.min.z - (1.15 - 0.4 * Math.max(0, b.min.y) / 3.6));
    }
  }
  ok(low >= 1.55, `Cối Xay Gió: đầu cánh thấp nhất cách đất ${low.toFixed(2)} (dân làng cao 1,35)`);
  ok(near > 0, `Cối Xay Gió: cánh quạt không quét vào thân tháp (hở ${near.toFixed(2)})`);
  const door = meshes(g).find(m => isBox(m, 0.5, 0.9, 0.08)), dp = new THREE.Vector3(); door.getWorldPosition(dp);
  ok(dp.z < 0.6 && dp.x > 0.8, `Cối Xay Gió: cửa ở mặt hông (x ${dp.x.toFixed(2)}, z ${dp.z.toFixed(2)}), không nằm dưới mặt phẳng cánh`);
  ok(meshes(g).some(m => m.geometry.type === 'CylinderGeometry' && P(m).radiusBottom === 1.4 && P(m).height === 0.22), 'Cối Xay Gió: có vòng móng đá quanh chân tháp');
}

// 6) Cối Xay Nước: bánh xe quay không chạm tường / bệ đá, trục cắm vào tường, cửa sổ phát sáng, gờ ngói
{
  const g = makeBuilding('watermill', 0), wheel = g.userData.wheel, ms = meshes(g);
  const wall = bb(ms.find(m => isBox(m, 2.6, 1.9, 2.2))), plinth = bb(ms.find(m => isBox(m, 3.0, 0.3, 2.6)));
  let hit = false, maxZ = -Infinity;
  for (let i = 0; i < 48; i++) {
    wheel.rotation.x = -i / 48 * Math.PI * 2; g.updateWorldMatrix(true, true);
    for (const m of meshes(wheel)) {
      if (P(m).height === 0.72) continue; // trục cắm vào tường: được phép chạm tường
      const b = new THREE.Box3().setFromObject(m); maxZ = Math.max(maxZ, b.max.z);
      if (b.intersectsBox(wall) || b.intersectsBox(plinth)) hit = true;
    }
  }
  ok(!hit, `Cối Xay Nước: bánh xe quay trọn vòng không đâm vào tường / bệ đá (mép trong z ${maxZ.toFixed(2)}, bệ ${plinth.min.z.toFixed(2)})`);
  const axle = meshes(wheel).find(m => P(m).height === 0.72), ab = bb(axle);
  ok(axle && ab.max.z >= wall.min.z - 0.02 && ab.min.z <= -1.5, `Cối Xay Nước: trục gỗ nối tâm bánh (z ${ab.min.z.toFixed(2)}) vào tường (z ${wall.min.z.toFixed(2)})`);
  ok(ms.filter(m => m.material.emissive && m.material.emissive.getHex() === 0xffc85a && m.material.emissiveIntensity > 0).length >= 2, 'Cối Xay Nước: 2 cửa sổ phát sáng ấm');
  ok(ms.filter(m => isBox(m, 0.16, 1.9, 0.16)).length === 4, 'Cối Xay Nước: 4 cột gỗ góc tường');
}

// 7) Nhà Kho: cuộn rơm thay khối cầu, cột góc, gờ ngói
{
  const ms = meshes(makeBuilding('storehouse', 0));
  ok(!ms.some(m => m.geometry.type === 'IcosahedronGeometry'), 'Nhà Kho: không còn khối cầu đa giác ở góc trước');
  ok(ms.filter(m => m.geometry.type === 'CylinderGeometry' && P(m).height === 0.6).length === 2, 'Nhà Kho: 2 cuộn rơm hình trụ nằm ngang');
  ok(ms.filter(m => isBox(m, 0.16, 2.0, 0.16)).length === 4, 'Nhà Kho: 4 cột gỗ góc tường');
}

// Đổi màu mái (Nhà Kho, Cối Xay Nước): cả mái và gờ ngói đổi theo, gờ tối hơn mái
for (const t of ['storehouse', 'watermill']) {
  const g = makeBuilding(t, 0), parts = g.userData.roofParts;
  setRoofColor(g, '#4f7fb3');
  const main = new THREE.Color('#4f7fb3').getHex();
  ok(parts.length >= 11 && parts[0].m === g.userData.roof && parts[0].m.material.color.getHex() === main && parts.slice(1).every(p => p.m.material.color.getHex() !== main && p.m.material.color.b > p.m.material.color.r), `${t}: đổi màu mái thì ${parts.length - 1} gờ ngói đổi theo (tối hơn)`);
}

// Cột chạm mặt dưới tấm mái nghiêng: khoảng cắm sâu (0 = vừa chạm) của đỉnh từng cột trong hệ toạ độ tấm mái
const postDepth = (roof, posts) => { const inv = roof.matrixWorld.clone().invert(); return posts.map(p => new THREE.Vector3(p.position.x, p.position.y + P(p).height / 2, p.position.z).applyMatrix4(inv).y + P(roof).height / 2); };

// 8) Sạp Chợ: 4 cột khớp mái bạt nghiêng (không xuyên, không hở), khay gỗ dưới mỗi nông sản
{
  const g = makeBuilding('market', 0); g.updateWorldMatrix(true, true); const ms = meshes(g);
  const strips = ms.filter(m => isBox(m, 0.48, 0.06, 2.3)), posts = ms.filter(m => m.geometry.type === 'BoxGeometry' && P(m).width === 0.14 && P(m).height > 2);
  const deep = posts.map(p => postDepth(strips.reduce((a, b) => Math.abs(b.position.x - p.position.x) < Math.abs(a.position.x - p.position.x) ? b : a), [p])[0]);
  ok(posts.length === 4 && deep.every(d => d >= 0 && d <= 0.06), `Sạp Chợ: đỉnh 4 cột chạm mặt dưới mái bạt (cắm sâu ${deep.map(d => d.toFixed(3)).join(' / ')})`);
  const fruits = ms.filter(m => m.geometry.type === 'IcosahedronGeometry' && P(m).radius === 0.14), trays = ms.filter(m => isBox(m, 0.34, 0.04, 0.34));
  ok(fruits.length === 6 && trays.length === 6 && fruits.every(f => trays.some(t => Math.abs(t.position.x - f.position.x) < 1e-6 && Math.abs(bb(f).min.y - bb(t).max.y) < 0.005)), 'Sạp Chợ: 6 nông sản nằm trên 6 khay gỗ');
}

// 9) Tiệm Bánh: cột góc, khung cửa, nắp ống khói, gờ ngói không đâm ống khói, bó củi không chắn miệng lò
{
  const g = makeBuilding('bakery', 0), ms = meshes(g);
  ok(ms.filter(m => isBox(m, 0.16, 1.8, 0.16)).length === 4 && ms.some(m => isBox(m, 0.81, 1.13, 0.06)), 'Tiệm Bánh: 4 cột gỗ góc tường, khung cửa chính');
  const chim = bb(ms.find(m => isBox(m, 0.36, 1.0, 0.36))), cap = ms.find(m => isBox(m, 0.48, 0.12, 0.48));
  ok(cap && Math.abs(bb(cap).min.y - chim.max.y) < 0.07 && g.userData.smoke.y > bb(cap).max.y, 'Tiệm Bánh: nắp viền tối trên đỉnh ống khói, khói bốc từ trên nắp');
  ok(!g.userData.roofParts.slice(1).some(p => bb(p.m).intersectsBox(chim) && P(p.m).depth === 0.09), `Tiệm Bánh: ${g.userData.roofParts.length - 2} nẹp gờ ngói, không nẹp nào đâm vào ống khói`);
  const mouth = new THREE.Box3(new THREE.Vector3(1.2, 0, 0.3), new THREE.Vector3(1.7, 1, 2)), logs = ms.filter(m => m.geometry.type === 'CylinderGeometry' && P(m).height === 0.55);
  ok(logs.length === 6 && logs.every(l => !bb(l).intersectsBox(mouth)), 'Tiệm Bánh: bó củi 6 khúc cạnh lò, không chắn miệng lò');
  const ledge = bb(ms.find(m => isBox(m, 1.5, 0.3, 2.1)));
  ok(logs.every(l => { const x = bb(l); return x.min.y >= ledge.max.y - 0.01 && x.min.x >= ledge.min.x && x.max.x <= ledge.max.x && x.min.z >= ledge.min.z && x.max.z <= ledge.max.z; }), 'Tiệm Bánh: bó củi nằm gọn trên gờ bệ đá của lò (không nhô ra khỏi mép bệ)');
}

// 10) Xưởng Chế Biến: thùng gỗ không đâm tường / ra ngoài bệ, trụ ép áp sát ngoài thành bể
{
  const g = makeBuilding('juicer', 0), ms = meshes(g);
  const wall = bb(ms.find(m => isBox(m, 2.4, 1.6, 2.2))), base = bb(ms.find(m => isBox(m, 3.4, 0.25, 3.0)));
  const barrels = ms.filter(m => m.geometry.type === 'CylinderGeometry' && P(m).radiusBottom === 0.25 && P(m).height === 0.45);
  ok(barrels.length === 3 && barrels.every(b => { const x = bb(b); return x.min.x > wall.max.x && x.max.x <= base.max.x && x.min.z >= base.min.z; }), 'Xưởng Chế Biến: 3 thùng gỗ không đâm vào tường, nằm gọn trên bệ đá');
  const vat = ms.find(m => m.geometry.type === 'CylinderGeometry' && P(m).radiusTop === 0.42), vp = vat.position;
  const ups = ms.filter(m => isBox(m, 0.08, 1.0, 0.08)), gap = ups.map(u => Math.hypot(u.position.x - vp.x, u.position.z - vp.z) - 0.04 - 0.42);
  ok(ups.length === 2 && gap.every(d => d >= 0 && d < 0.03) && ups.every(u => bb(u).min.x > wall.max.x), `Xưởng Chế Biến: 2 trụ ép áp sát ngoài thành bể (hở ${gap.map(d => d.toFixed(3)).join(' / ')}), không chạm tường`);
  ok(ms.filter(m => isBox(m, 0.16, 1.6, 0.16)).length === 4 && ms.some(m => isBox(m, 0.76, 1.08, 0.06)), 'Xưởng Chế Biến: 4 cột gỗ góc tường, khung cửa chính');
}

// 11) Hàng rào chuồng (Gà, Bò, Cừu): thanh ngang hai bên cổng dừng tại tâm cọc cổng
for (const [t, s] of [['coop', 1.9], ['cowpen', 2.9], ['sheepfold', 1.9]]) {
  const ms = meshes(makeBuilding(t, 0));
  const gate = Math.min(...ms.filter(m => isBox(m, 0.1, 0.55, 0.1) && Math.abs(m.position.z - s) < 1e-6 && m.position.x > 0).map(m => m.position.x));
  const rails = ms.filter(m => m.geometry.type === 'BoxGeometry' && P(m).height === 0.06 && P(m).depth === 0.06 && Math.abs(m.position.z - s) < 1e-6);
  ok(rails.length === 2 && rails.every(r => Math.abs(Math.abs(r.position.x) - P(r).width / 2 - gate) < 1e-6 && Math.abs(Math.abs(r.position.x) + P(r).width / 2 - s) < 1e-6), `${t}: thanh ngang cổng dừng đúng tâm cọc cổng ±${gate.toFixed(3)}`);
}

// 12) Chuồng Gà: nẹp góc, gờ ngói
{
  const ms = meshes(makeBuilding('coop', 0));
  ok(ms.filter(m => isBox(m, 0.1, 0.9, 0.1)).length === 4 && ms.filter(m => m.geometry.type === 'BoxGeometry' && P(m).height === 0.06 && P(m).depth === 0.09).length === 8, 'Chuồng Gà: 4 nẹp gỗ góc chuồng, 8 nẹp gờ ngói trên mái');
}

// 13) Chuồng Bò: mái dốc, 4 cột chạm mặt dưới mái, 2 xà ngang, 3 cuộn rơm thay khối cầu
{
  const g = makeBuilding('cowpen', 0); g.updateWorldMatrix(true, true); const ms = meshes(g);
  const roof = ms.find(m => isBox(m, 5.2, 0.12, 1.8)), posts = ms.filter(m => m.geometry.type === 'BoxGeometry' && P(m).width === 0.14 && P(m).height > 1.5);
  const deep = postDepth(roof, posts);
  ok(Math.abs(roof.rotation.x) > 0.1 && posts.length === 4 && deep.every(d => d >= 0 && d <= 0.06), `Chuồng Bò: mái dốc, đỉnh 4 cột chạm mặt dưới mái (cắm sâu ${deep.map(d => d.toFixed(3)).join(' / ')})`);
  ok(ms.filter(m => isBox(m, 4.95, 0.12, 0.12)).length === 2, 'Chuồng Bò: 2 xà ngang đỡ mái');
  const bales = ms.filter(m => m.geometry.type === 'CylinderGeometry' && P(m).height === 0.6);
  ok(!ms.some(m => m.geometry.type === 'IcosahedronGeometry') && bales.length === 3 && bales.every(b => bb(b).min.y > -0.01), 'Chuồng Bò: 3 cuộn rơm hình trụ thay khối cầu, không lún đất');
}

console.log(fails ? `\n${fails} kiểm tra lỗi` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
