// Kiểm tra headless: dân làng 5 nghề chính không còn khối xuyên / lộ góc (tóc sau gáy, tóc mai, gờ mũ thợ mỏ, rìu, búa, bình)
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const SRC = new URL('../src/', import.meta.url).href;
const THREE = await import(new URL('../node_modules/three/build/three.module.js', import.meta.url).href);
const { makeVillager, dressVillager } = await import(SRC + 'models.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const make = (job, tier = 0) => { const v = makeVillager(); dressVillager(v, job, tier); v.updateWorldMatrix(true, true); return v; };
const verts = (mesh, space) => { // đỉnh của mesh, đổi sang hệ toạ độ của `space`
  const inv = space.matrixWorld.clone().invert(), a = mesh.geometry.attributes.position, out = [];
  for (let i = 0; i < a.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv));
  return out;
};
const inBox = (p, c, s, e = 0) => Math.abs(p.x - c[0]) < s[0] / 2 - e && Math.abs(p.y - c[1]) < s[1] / 2 - e && Math.abs(p.z - c[2]) < s[2] / 2 - e;
const ell = (p, c, r) => Math.hypot((p.x - c[0]) / r[0], (p.y - c[1]) / r[1], (p.z - c[2]) / r[2]);
// Bắn tia từ phía sau tới vùng đầu: đếm tia mà vật đầu tiên chạm là `target`
const fromBehind = (v, target) => {
  const P = v.userData.parts, hc = new THREE.Vector3(); P.head.getWorldPosition(hc);
  const rc = new THREE.Raycaster(), objs = []; v.traverse(o => o.isMesh && objs.push(o));
  let n = 0, total = 0;
  for (let x = -0.34; x <= 0.34; x += 0.02) for (let y = -0.24; y <= 0.22; y += 0.02) {
    rc.set(new THREE.Vector3(hc.x + x, hc.y + y, -3), new THREE.Vector3(0, 0, 1));
    const h = rc.intersectObjects(objs, false)[0]; if (!h) continue; total++;
    if (target(h.object)) n++;
  }
  return { n, total };
};

// 1) Người chăn nuôi: sau gáy là lớp tóc tròn (không còn tấm hộp phẳng), đầu không lộ da phía sau, tóc mai không lộ
{
  const v = make('herd'), P = v.userData.parts, hair = P.hairG.children[0], skin = P.head.children[0];
  const hv = verts(hair, P.head), zmin = Math.min(...hv.map(p => p.z)), back = hv.filter(p => p.z < zmin + 0.005);
  const spread = Math.max(...back.map(p => p.x)) - Math.min(...back.map(p => p.x));
  ok(spread < 0.1, `Người chăn nuôi: mặt sau tóc tròn, không còn tấm hộp phẳng sau gáy (bề ngang mặt phẳng sau cùng ${spread.toFixed(3)})`);
  const sk = fromBehind(v, o => o === skin);
  ok(sk.n <= sk.total * 0.05, `Người chăn nuôi: nhìn từ sau, đầu được tóc / mũ phủ (${sk.n}/${sk.total} tia chạm da đầu)`);
}

// 2) Thợ mỏ: gờ nổi trên mũ nằm gọn trong dáng mũ; tóc mai không lộ ra khi nhìn từ sau
{
  const v = make('stone'), P = v.userData.parts, hat = P.hatG.children.find(o => o.material.vertexColors);
  const crest = verts(hat, P.hatG).filter(p => Math.abs(p.x) <= 0.0201 && p.y > 0.05);
  const worst = Math.max(...crest.map(p => ell(p, [0, -0.02, 0], [0.27, 0.24, 0.28])));
  ok(crest.length >= 8 && worst <= 1.0, `Thợ mỏ: gờ trên mũ không nhô ra ngoài vỏ mũ (lớn nhất ${worst.toFixed(3)} ≤ 1)`);
  const lamp = P.hatG.children.find(o => !o.material.vertexColors);
  ok(lamp && lamp.position.z > 0.2, 'Thợ mỏ: đèn trên mũ giữ nguyên ở phía trước');
  const sb = fromBehind(v, o => o === P.hairG.children[0]);
  ok(sb.n === 0, `Thợ mỏ: nhìn từ sau không thấy góc tóc mai (${sb.n} tia chạm)`);
}

// 3) Thợ đốn gỗ: lưỡi rìu và cán không chạm đầu / tóc; râu, tóc mai gọn
for (const tier of [0, 1]) {
  const v = make('wood', tier), P = v.userData.parts;
  const tv = P.toolG.children.flatMap(m => verts(m, P.head));
  const near = Math.min(...tv.map(p => Math.min(ell(p, [0, 0, 0], [0.25, 0.24, 0.23]), ell(p, [0, 0.07, -0.03], [0.255, 0.2, 0.24]))));
  ok(near > 1.15, `Thợ đốn gỗ${tier ? ' (dụng cụ 3★)' : ''}: rìu tách hẳn khỏi đầu / tóc (gần nhất ${near.toFixed(3)} > 1,15; trước đây sát 1,008)`);
}
{
  const v = make('wood'), P = v.userData.parts, hv = verts(P.hairG.children[0], P.head);
  const low = hv.filter(p => p.y < -0.06);
  ok(Math.max(...low.map(p => Math.abs(p.x))) <= 0.2151, `Thợ đốn gỗ: râu / tóc mai gọn (rộng nhất ±${Math.max(...low.map(p => Math.abs(p.x))).toFixed(3)})`);
  ok(Math.abs(P.toolG.rotation.x + 0.25) < 1e-9, 'Thợ đốn gỗ: rìu vẫn dựng tì lên vai (nghiêng ra sau như cũ)');
}

// 4) Thợ xây: đầu búa không chạm tay áo (vai), kể cả búa 3★
{
  const v = make('build', 1), P = v.userData.parts, head = P.toolG.children.find(m => !m.material.vertexColors);
  const hit = verts(head, P.armR).filter(p => inBox(p, [0, -0.13, 0], [0.12, 0.28, 0.12]));
  ok(head && hit.length === 0, `Thợ xây: đầu búa không chạm ống tay áo (${hit.length} đỉnh nằm trong tay áo)`);
  const bv = verts(head, v), body = bv.filter(p => inBox(p, [0, 0.62, 0], [0.4, 0.42, 0.26]));
  ok(body.length === 0, 'Thợ xây: đầu búa không chạm thân');
}

// 5) Người chăn nuôi: bình cầm tay phải không chạm hông / đùi
{
  const v = make('herd'), P = v.userData.parts, jug = P.toolG.children[0], jv = verts(jug, v);
  const hitBody = jv.filter(p => inBox(p, [0, 0.62, 0], [0.4, 0.42, 0.26])).length;
  const hitLeg = jv.filter(p => inBox(p, [0.1, 0.27, 0], [0.15, 0.3, 0.17])).length;
  ok(hitBody === 0 && hitLeg === 0, `Người chăn nuôi: bình không chạm hông / đùi (đỉnh chạm: thân ${hitBody}, đùi ${hitLeg})`);
}

// Giữ nguyên khung và tỉ lệ: khớp tay / chân, chiều cao, flatShading, đồ dùng chung giữa các dân làng cùng nghề
for (const job of ['farm', 'wood', 'stone', 'build', 'herd', 'idle']) {
  const a = make(job), b = make(job), P = a.userData.parts;
  const box = new THREE.Box3().setFromObject(a), h = box.max.y - box.min.y;
  const ms = []; a.traverse(o => o.isMesh && ms.push(o));
  ok(['legL', 'legR', 'armL', 'armR', 'hatG', 'toolG', 'leftG', 'head'].every(k => P[k]) && ms.every(m => m.material.flatShading !== false || m.material.emissiveIntensity > 1) && P.hairG.children[0].geometry === b.userData.parts.hairG.children[0].geometry,
    `${job}: khớp tay / chân giữ nguyên, khối phẳng, tóc dùng chung geometry (cao ${h.toFixed(2)})`);
}

console.log(fails ? `\n${fails} kiểm tra lỗi` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
