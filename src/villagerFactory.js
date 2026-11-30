// VillagerMeshFactory: dân làng 3D Low-Poly tỉ lệ chibi (đầu to, thân ngắn), khối đa giác phẳng, không viền, đổ bóng thật.
// 5 nghề có tạo hình riêng theo ảnh mẫu: Nông dân · Thợ đốn gỗ · Thợ mỏ · Thợ xây · Người chăn nuôi.
// Các nghề khác (rảnh, thợ bánh, ngư dân...) dùng thân chung + mũ/dụng cụ cũ.
//
// Giữ nguyên "khớp" game đang điều khiển: userData.parts = { legL, legR, armL, armR, hatG, toolG, shirt, log, stone, food }
// (+ leftG: đồ cầm tay trái, head). Chi tiết trang phục mỗi nghề được gộp thành 1 geometry màu theo đỉnh,
// dùng chung cho mọi dân làng cùng nghề → ít draw call, chạy mượt trên điện thoại.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const SKIN = '#f2c7a0';
const G = {
  box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.IcosahedronGeometry(1, 0), ball1: new THREE.IcosahedronGeometry(1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8), cyl6: new THREE.CylinderGeometry(1, 1, 1, 6), cone: new THREE.ConeGeometry(1, 1, 6),
  dome: new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2),
};
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), COL = new THREE.Color();
let VMAT = null;
const vmat = () => VMAT || (VMAT = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }));
const mats = new Map();
const smat = c => { if (!mats.has(c)) mats.set(c, new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.85 })); return mats.get(c); };
const GLOW = new THREE.MeshStandardMaterial({ color: '#fff2b0', emissive: '#ffd85a', emissiveIntensity: 1.4 });

// Gộp nhiều khối màu thành 1 geometry
class Part {
  constructor() { this.parts = []; }
  add(kind, color, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    const g = G[kind].clone();
    g.applyMatrix4(M4.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)));
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    COL.set(color);
    for (let i = 0; i < n; i++) { c[i * 3] = COL.r; c[i * 3 + 1] = COL.g; c[i * 3 + 2] = COL.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    this.parts.push(g.index ? g.toNonIndexed() : g);
    return this;
  }
  mesh() {
    const m = new THREE.Mesh(mergeGeometries(this.parts), vmat());
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
}
const cache = new Map();
const cached = (key, fn) => { if (!cache.has(key)) cache.set(key, fn().geometry); const m = new THREE.Mesh(cache.get(key), vmat()); m.castShadow = true; return m; };

// ---- Bảng tạo hình 5 nghề (màu lấy theo ảnh mẫu) ----
export const LOOKS = {
  farm: { name: 'Nông dân', shirt: '#efe3c8', pants: '#7a5236', boots: '#5a3a24', hand: SKIN, hair: '#7a4527' },
  wood: { name: 'Thợ đốn gỗ', shirt: '#dd6a3c', pants: '#3f5f8a', boots: '#7a4a2a', hand: SKIN, hair: '#6b3f25' },
  stone: { name: 'Thợ mỏ', shirt: '#2f5566', pants: '#2f5566', boots: '#3d3430', hand: '#4a3a2e', hair: '#5a3a24' },
  build: { name: 'Thợ xây', shirt: '#6d9bd1', pants: '#6b4a32', boots: '#5a3a24', hand: SKIN, hair: '#8a4a2a' },
  herd: { name: 'Người chăn nuôi', shirt: '#e2cfa0', pants: '#6b4a32', boots: '#5a3a24', hand: SKIN, hair: '#6b3f25' },
};

// Chi tiết thân (yếm, gile, tạp dề, thắt lưng...) — toạ độ theo thân: eo y 0.42, vai y 0.82, mặt trước z +0.13
const TORSO = {
  farm: p => p.add('box', '#b0643a', 0, 0.6, 0.135, 0.34, 0.34, 0.02).add('box', '#b0643a', 0, 0.38, 0.11, 0.44, 0.16, 0.24)
    .add('box', '#8a4a2a', -0.1, 0.8, 0.135, 0.05, 0.1, 0.02).add('box', '#8a4a2a', 0.1, 0.8, 0.135, 0.05, 0.1, 0.02)
    .add('box', '#e7b860', -0.1, 0.74, 0.147, 0.035, 0.035, 0.01).add('box', '#e7b860', 0.1, 0.74, 0.147, 0.035, 0.035, 0.01),
  wood: p => {
    for (const y of [0.5, 0.6, 0.7, 0.78]) p.add('box', '#a8402a', 0, y, 0.133, 0.14, 0.022, 0.01);
    p.add('box', '#a8402a', 0, 0.63, 0.134, 0.02, 0.36, 0.01);
    for (const x of [-0.13, 0.13]) p.add('box', '#5a3c28', x, 0.62, 0.0, 0.14, 0.42, 0.28);
    return p.add('box', '#5a3c28', 0, 0.62, -0.135, 0.42, 0.42, 0.02).add('box', '#4a3020', 0, 0.44, 0, 0.42, 0.05, 0.28).add('box', '#b0b5ba', 0, 0.44, 0.143, 0.06, 0.04, 0.01)
      .add('ball', '#6b4a30', -0.22, 0.42, 0.05, 0.06, 0.08, 0.06);
  },
  stone: p => p.add('box', '#5a3c28', 0, 0.45, 0, 0.42, 0.06, 0.28).add('box', '#b0b5ba', 0, 0.45, 0.143, 0.07, 0.05, 0.01)
    .add('box', '#4a5a50', -0.09, 0.66, 0.133, 0.09, 0.06, 0.01).add('box', '#4a5a50', 0.11, 0.55, 0.133, 0.07, 0.05, 0.01)
    .add('box', '#264653', 0, 0.82, 0.12, 0.2, 0.05, 0.04).add('box', '#264653', 0.08, 0.64, 0.135, 0.08, 0.08, 0.01),
  build: p => p.add('box', '#8a5a3a', 0, 0.56, 0.135, 0.36, 0.42, 0.02).add('box', '#8a5a3a', -0.11, 0.8, 0.135, 0.05, 0.1, 0.02).add('box', '#8a5a3a', 0.11, 0.8, 0.135, 0.05, 0.1, 0.02)
    .add('box', '#6e4428', -0.08, 0.5, 0.15, 0.13, 0.11, 0.02).add('box', '#6e4428', 0.09, 0.5, 0.15, 0.12, 0.11, 0.02).add('box', '#4a3020', 0, 0.44, 0, 0.42, 0.05, 0.28)
    .add('box', '#f2c94c', 0.14, 0.47, 0.165, 0.025, 0.13, 0.01).add('box', '#9aa1a8', -0.1, 0.55, 0.165, 0.03, 0.1, 0.01).add('box', '#9aa1a8', -0.1, 0.6, 0.165, 0.06, 0.025, 0.01)
    .add('box', '#3d3a36', 0.06, 0.57, 0.163, 0.02, 0.06, 0.01),
  herd: p => {
    for (const x of [-0.13, 0.13]) p.add('box', '#6b4a30', x, 0.62, 0.0, 0.14, 0.42, 0.28);
    return p.add('box', '#6b4a30', 0, 0.62, -0.135, 0.42, 0.42, 0.02).add('box', '#d4bd88', 0, 0.82, 0.02, 0.26, 0.06, 0.22)
      .add('box', '#e8c66a', -0.13, 0.58, 0.143, 0.025, 0.025, 0.01).add('box', '#e8c66a', -0.13, 0.5, 0.143, 0.025, 0.025, 0.01);
  },
};
// Tóc / râu theo nghề (toạ độ theo tâm đầu)
const HAIR = {
  farm: (p, c) => p.add('ball1', c, 0, 0.04, -0.03, 0.26, 0.22, 0.24).add('box', c, -0.19, -0.08, -0.02, 0.06, 0.2, 0.16).add('box', c, 0.19, -0.08, -0.02, 0.06, 0.2, 0.16),
  wood: (p, c) => p.add('ball1', c, 0, 0.07, -0.03, 0.255, 0.2, 0.24)
    .add('box', c, 0, -0.17, 0.1, 0.32, 0.17, 0.16).add('box', c, -0.195, -0.05, 0.05, 0.04, 0.16, 0.12).add('box', c, 0.195, -0.05, 0.05, 0.04, 0.16, 0.12)
    .add('box', '#5a3420', 0, -0.06, 0.2, 0.16, 0.035, 0.03),
  stone: (p, c) => p.add('box', c, -0.2, -0.04, 0, 0.04, 0.1, 0.1).add('box', c, 0.2, -0.04, 0, 0.04, 0.1, 0.1),
  build: (p, c) => { p.add('ball1', c, 0, 0.08, -0.03, 0.26, 0.2, 0.25); for (const [x, z, r] of [[-0.1, 0.12, 0.6], [0.04, 0.14, -0.2], [0.14, 0.08, -0.7], [-0.04, 0.02, 0.1]]) p.add('cone', c, x, 0.24, z, 0.07, 0.14, 0.07, 0.5, 0, r); return p; },
  herd: (p, c) => p.add('ball1', c, 0, 0.01, -0.05, 0.258, 0.21, 0.225).add('box', c, -0.215, -0.05, 0, 0.035, 0.12, 0.1).add('box', c, 0.215, -0.05, 0, 0.035, 0.12, 0.1),
  default: (p, c) => p.add('ball1', c, 0, 0.06, -0.04, 0.255, 0.2, 0.235),
};
// Mũ theo nghề
const HAT = {
  farm: p => p.add('cyl', '#e7b860', 0, 0, 0, 0.46, 0.03, 0.46).add('cyl', '#e7b860', 0, 0.09, 0, 0.2, 0.17, 0.2).add('cyl', '#b0643a', 0, 0.03, 0, 0.205, 0.045, 0.205).add('cyl', '#d9a64c', 0, 0.18, 0, 0.17, 0.02, 0.17),
  stone: p => p.add('dome', '#b8902e', 0, -0.02, 0, 0.27, 0.24, 0.28).add('cyl', '#a07a24', 0, -0.02, 0.02, 0.3, 0.03, 0.31).add('box', '#8a6a1e', 0, 0.1, 0, 0.04, 0.08, 0.4),
  herd: p => p.add('cyl', '#8a7a64', 0, 0.02, -0.01, 0.26, 0.08, 0.25).add('ball', '#8a7a64', 0, 0.07, -0.02, 0.24, 0.05, 0.22).add('box', '#7a6a54', 0, 0.0, 0.22, 0.24, 0.03, 0.14),
};
// Dụng cụ tay phải (gốc toạ độ ở bàn tay; trục cán dọc theo y)
// h: cán gỗ (màu theo đỉnh) · m: đầu kim loại, đổi chất liệu theo sao (3★ thép sáng, 5★ vàng ròng)
const TOOL = {
  farm: { h: p => p.add('cyl6', '#9a6a3a', 0, 0.12, 0, 0.022, 0.86, 0.022), m: p => p.add('box', '#9aa1a8', 0, 0.54, 0.09, 0.05, 0.05, 0.2).add('cone', '#9aa1a8', 0, 0.54, 0.2, 0.03, 0.06, 0.03, Math.PI / 2) },
  wood: { h: p => p.add('cyl6', '#8a5a33', 0, 0.22, 0, 0.026, 0.8, 0.026), m: p => p.add('box', '#a8aeb4', 0, 0.56, 0.08, 0.04, 0.22, 0.18).add('box', '#d8dde2', 0, 0.56, 0.175, 0.045, 0.22, 0.02) },
  stone: { h: p => p.add('cyl6', '#8a5a33', 0, 0.12, 0, 0.022, 0.72, 0.022), m: p => p.add('cone', '#8f969c', 0, 0.46, 0.12, 0.035, 0.26, 0.035, Math.PI / 2 - 0.25).add('cone', '#8f969c', 0, 0.46, -0.12, 0.035, 0.26, 0.035, -Math.PI / 2 + 0.25) },
  build: { h: p => p.add('cyl6', '#8a5a33', 0, 0.08, 0, 0.024, 0.46, 0.024), m: p => p.add('box', '#80868c', 0, 0.32, 0.03, 0.1, 0.1, 0.2) },
  herd: p => p.add('ball', '#a8834f', 0.05, -0.06, 0.02, 0.11, 0.13, 0.09).add('cone', '#a8834f', 0.05, 0.08, 0.02, 0.05, 0.09, 0.05).add('box', '#7a5a33', 0.05, 0.06, 0.02, 0.09, 0.02, 0.07)
    .add('ball', '#5a3a24', 0.08, -0.04, 0.11, 0.02).add('ball', '#5a3a24', 0.02, -0.08, 0.11, 0.02),
};
// Đồ tay trái
const LEFT = {
  farm: p => {
    p.add('cyl', '#a8743f', 0, -0.08, 0.06, 0.13, 0.11, 0.1).add('cyl', '#8a5a33', 0, -0.025, 0.06, 0.135, 0.015, 0.105);
    for (const [x, a] of [[-0.06, 0.4], [0, -0.2], [0.06, 0.3]]) p.add('cone', '#ee7a2a', x, -0.02, 0.06, 0.03, 0.1, 0.03, Math.PI - 0.6, 0, a);
    return p.add('ball', '#5fae44', 0.07, 0.03, 0.05, 0.06, 0.08, 0.04).add('ball', '#7cc45a', -0.04, 0.04, 0.08, 0.05, 0.07, 0.04);
  },
  build: p => p.add('cyl', '#efe3c4', 0, -0.03, 0.05, 0.04, 0.34, 0.04, 0, 0, 1.2).add('cyl', '#d9c8a0', 0.135, 0.03, 0.05, 0.042, 0.02, 0.042, 0, 0, 1.2),
  herd: { h: p => p.add('cyl', '#f7f4ec', 0, -0.045, 0, 0.09, 0.01, 0.09), m: p => p.add('cyl', '#b5bcc2', 0, -0.12, 0, 0.1, 0.16, 0.1).add('box', '#8f969c', 0, 0.0, 0, 0.2, 0.015, 0.015) }, // xô sữa
};

// ---- Dựng khung dân làng (dùng chung mọi nghề) ----
export function createVillager(job = 'idle') {
  const g = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: '#9b8a6e', roughness: 0.9, flatShading: true });
  const pants = new THREE.MeshStandardMaterial({ color: '#5b4a3a', roughness: 0.9, flatShading: true });
  const boots = new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.9, flatShading: true });
  const hand = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.9, flatShading: true });
  const mk = (geo, mt, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(geo, mt); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; return m; };
  const leg = x => { const p = new THREE.Group(); p.position.set(x, 0.42, 0); p.add(mk(G.box, pants, 0, -0.15, 0, 0.15, 0.3, 0.17), mk(G.box, boots, 0, -0.355, 0.025, 0.17, 0.13, 0.22)); return p; };
  const arm = x => { const p = new THREE.Group(); p.position.set(x, 0.79, 0); p.add(mk(G.box, shirt, 0, -0.13, 0, 0.12, 0.28, 0.12), mk(G.ball, hand, 0, -0.31, 0, 0.068, 0.068, 0.068)); return p; };
  const legL = leg(-0.1), legR = leg(0.1), armL = arm(-0.27), armR = arm(0.27);
  const body = mk(G.box, shirt, 0, 0.62, 0, 0.4, 0.42, 0.26);
  const head = new THREE.Group(); head.position.set(0, 1.07, 0);
  head.add(mk(G.ball1, smat(SKIN), 0, 0, 0, 0.25, 0.24, 0.23));
  head.add(mk(G.box, smat('#3a2a1e'), -0.085, 0.0, 0.215, 0.045, 0.065, 0.02), mk(G.box, smat('#3a2a1e'), 0.085, 0.0, 0.215, 0.045, 0.065, 0.02));
  head.add(mk(G.box, smat('#f0a890'), -0.15, -0.07, 0.19, 0.05, 0.025, 0.02), mk(G.box, smat('#f0a890'), 0.15, -0.07, 0.19, 0.05, 0.025, 0.02), mk(G.box, smat('#e8a88a'), 0, -0.04, 0.225, 0.04, 0.04, 0.03));
  const hairG = new THREE.Group(); head.add(hairG);
  const hatG = new THREE.Group(); hatG.position.set(0, 1.27, 0);
  const outfitG = new THREE.Group();
  const toolG = new THREE.Group(); toolG.position.set(0, -0.31, 0.03); armR.add(toolG);
  const leftG = new THREE.Group(); leftG.position.set(0, -0.31, 0.02); armL.add(leftG);
  const carry = new THREE.Group(); carry.position.set(0, 0.8, -0.32);
  const log = mk(G.cyl, smat('#6b4428'), 0, 0, 0, 0.13, 0.75, 0.13); log.rotation.z = Math.PI / 2;
  const stone = mk(G.ball, smat('#a3a29b'), 0, 0, 0, 0.22, 0.22, 0.22);
  const food = new THREE.Group(); food.add(mk(G.cyl, smat('#c9a46a'), 0, 0, 0, 0.2, 0.2, 0.16), mk(G.ball, smat('#f0a03c'), -0.08, 0.14, 0, 0.1, 0.1, 0.1), mk(G.ball, smat('#7cc45a'), 0.08, 0.14, 0.04, 0.1, 0.1, 0.1));
  carry.add(log, stone, food);
  log.visible = stone.visible = food.visible = false; // game bật khi đang mang hàng
  g.add(legL, legR, body, outfitG, head, hatG, armL, armR, carry);
  g.userData.parts = { legL, legR, armL, armR, hatG, toolG, leftG, shirt, pants, boots, hand, head, hairG, outfitG, log, stone, food };
  dressVillagerMesh(g, job);
  return g;
}

// Mặc trang phục theo nghề. fallback: { shirt, hat(job), tool(job) } cho các nghề không thuộc 5 nghề chính
// Chất liệu đầu dụng cụ theo sao: dùng chung cho mọi dân làng (0 = màu gốc theo đỉnh)
// Cảnh không có env map nên giữ metalness thấp, lấy độ "ánh kim" bằng màu sáng + phát sáng nhẹ
const TIER_MAT = [null,
  new THREE.MeshStandardMaterial({ color: '#e2f3ff', metalness: 0.2, roughness: 0.2, flatShading: true, emissive: '#6fa8dc', emissiveIntensity: 0.55 }), // thép sáng ánh xanh lạnh
  new THREE.MeshStandardMaterial({ color: '#ffd84a', metalness: 0.25, roughness: 0.28, flatShading: true, emissive: '#d08a00', emissiveIntensity: 0.6 })];
// Dụng cụ / đồ cầm: hàm thường (một khối) hoặc { h, m } (cán + đầu kim loại đổi chất liệu)
function addHeld(grp, key, T, tier) {
  if (typeof T === 'function') { grp.add(cached(key, () => T(new Part()).mesh())); return; }
  if (!tier) { grp.add(cached(key, () => { const p = new Part(); T.h(p); T.m(p); return p.mesh(); })); return; } // 1–2★: một mesh gộp như cũ
  grp.add(cached(key + ':h', () => T.h(new Part()).mesh()));
  const m = cached(key + ':m', () => T.m(new Part()).mesh());
  if (tier) m.material = TIER_MAT[tier];
  grp.add(m);
}
const TOOL_ROT = { wood: [-0.25, 0, -0.1], build: [0.45, 0, 0] };
export function dressVillagerMesh(g, job, fallback = {}, tier = 0) {
  const p = g.userData.parts, L = LOOKS[job];
  p.shirt.color.set(L ? L.shirt : fallback.shirt || '#9b8a6e');
  p.pants.color.set(L ? L.pants : job === 'retired' ? '#6a6370' : '#5b4a3a');
  p.boots.color.set(L ? L.boots : '#4a3424');
  p.hand.color.set(L ? L.hand : SKIN);
  for (const k of ['hatG', 'toolG', 'leftG', 'hairG', 'outfitG']) p[k].clear();
  const hairCol = L ? L.hair : job === 'retired' ? '#d8d4cc' : job === 'child' ? '#7a4527' : '#5a3a24';
  p.hairG.add(cached(`hair:${job in HAIR ? job : 'default'}:${hairCol}`, () => (HAIR[job] || HAIR.default)(new Part(), hairCol).mesh()));
  if (TORSO[job]) p.outfitG.add(cached('torso:' + job, () => TORSO[job](new Part()).mesh()));
  if (HAT[job]) p.hatG.add(cached('hat:' + job, () => HAT[job](new Part()).mesh()));
  else if (!L && fallback.hat) p.hatG.add(fallback.hat(job));
  if (job === 'stone') { const lamp = new THREE.Mesh(G.box, GLOW); lamp.position.set(0, 0.07, 0.27); lamp.scale.set(0.09, 0.07, 0.05); p.hatG.add(lamp); }
  if (TOOL[job]) addHeld(p.toolG, 'tool:' + job, TOOL[job], tier);
  else if (!L && fallback.tool) p.toolG.add(fallback.tool(job));
  if (LEFT[job]) addHeld(p.leftG, 'left:' + job, LEFT[job], tier);
  // Rìu của thợ đốn gỗ dựng đứng tì lên vai, đầu cán nghiêng ra ngoài ~6° để lưỡi rìu không chạm tóc;
  // búa thợ xây chĩa ra trước nhiều hơn để đầu búa không chạm tay áo; dụng cụ khác cầm chĩa ra trước như cũ
  const R = TOOL_ROT[job] || (L ? [0.15, 0, 0] : [Math.PI / 2, 0, 0]);
  p.toolG.rotation.set(R[0], R[1], R[2]);
}

export const VillagerMeshFactory = { create: createVillager, dress: dressVillagerMesh, LOOKS };
