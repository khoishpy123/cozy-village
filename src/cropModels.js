// CropMeshFactory: mô hình 3D Low-Poly cho 5 loại cây × 5 giai đoạn, đồng bộ phong cách nhà mái đỏ / rừng thông / dân làng.
// Mỗi (cây, giai đoạn) được gộp thành MỘT geometry màu theo đỉnh, dùng chung cho mọi ô ruộng: nhẹ và vẽ nhanh.
// Gốc toạ độ = gốc cây trên mặt luống (điểm neo đáy giữa), trục y hướng lên.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cropsConfig } from './crops.js';

const BASE = {
  ball: new THREE.IcosahedronGeometry(1, 0),
  ball1: new THREE.IcosahedronGeometry(1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 6),
  cone: new THREE.ConeGeometry(1, 1, 6),
  tri: new THREE.CylinderGeometry(1, 1, 1, 3), // thân xương rồng 3 cạnh (thanh long)
  box: new THREE.BoxGeometry(1, 1, 1),
};
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), COL = new THREE.Color();
const SOIL = '#6b4a2e', SOIL2 = '#7d5836', STEM = '#5f8f3a', WOOD = '#8a6440';

class Builder {
  constructor(seed) { this.parts = []; this.s = seed; }
  rnd() { this.s = (this.s * 16807) % 2147483647; return (this.s - 1) / 2147483646; }
  add(kind, color, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    const g = BASE[kind].clone();
    M4.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
    g.applyMatrix4(M4);
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    COL.set(color);
    for (let i = 0; i < n; i++) { c[i * 3] = COL.r; c[i * 3 + 1] = COL.g; c[i * 3 + 2] = COL.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.parts.push(g.index ? g.toNonIndexed() : g);
    return this;
  }
  leaf(color, x, y, z, r, tilt, ang) { return this.add('ball', color, x, y, z, r, r * 0.32, r * 0.75, tilt, ang, 0); }
  build() {
    const g = mergeGeometries(this.parts.map(p => { for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'color'].includes(k)) p.deleteAttribute(k); return p; }));
    g.computeBoundingSphere();
    return g;
  }
}

// ---- Dáng riêng từng loài (giai đoạn 3–5). s = tỉ lệ (0.6 ở cây non, 1 ở trưởng thành) ----
// Mọi cây nằm gọn trong bán kính ~0.42 quanh gốc: ô trồng rộng 1.1 × 1.2 nên không tràn sang ô bên cạnh.
const SPECIES = {
  // Cải xanh: bẹ lá xếp lớp xoè tròn, cuống trắng xanh; GĐ5 bụi lớn đặc
  cai(B, L, s, st) {
    const rings = st >= 4 ? [[7, 0.17, 0.27, -0.75], [6, 0.08, 0.24, -0.35]] : [[5, 0.1, 0.2, -0.6]];
    for (const [n, d, r, tilt] of rings) for (let i = 0; i < n; i++) {
      const a = i / n * 6.28 + d * 3;
      B.add('cyl', L.stem, Math.cos(a) * d * 0.6 * s, 0.1 * s, Math.sin(a) * d * 0.6 * s, 0.035 * s, 0.2 * s, 0.035 * s);
      B.add('ball', i % 2 ? L.leaf : L.leaf2, Math.cos(a) * d * s, (0.17 + (d < 0.1 ? 0.08 : 0)) * s, Math.sin(a) * d * s, r * 0.55 * s, r * 1.15 * s, r * 0.28 * s, 0, -a + 1.57, tilt);
    }
    if (st === 5) B.add('ball1', L.leaf2, 0, 0.3 * s, 0, 0.13 * s, 0.16 * s, 0.13 * s);
  },
  // Khoai tây: bụi lá xanh, GĐ4 hoa trắng nhỏ, GĐ5 lá ngả vàng + 3 củ vàng nâu lộ quanh gốc
  potato(B, L, s, st) {
    const leaf = st === 5 ? L.ripe : L.leaf, h = 0.36 * s;
    for (let i = 0; i < 3; i++) { const a = i * 2.1; B.add('cyl', '#6f9a3e', Math.cos(a) * 0.05 * s, h / 2, Math.sin(a) * 0.05 * s, 0.025 * s, h, 0.025 * s, Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); }
    for (let i = 0; i < 9; i++) { const a = i * 2.4, d = (0.1 + (i % 3) * 0.06) * s, y = h * (0.55 + 0.45 * ((i % 4) / 3)); B.leaf(i % 2 ? leaf : L.leaf2, Math.cos(a) * d, y, Math.sin(a) * d, 0.14 * s, -0.3, -a); }
    if (st === 4) for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.2; B.add('ball', L.flower, Math.cos(a) * 0.09 * s, h * 1.05, Math.sin(a) * 0.09 * s, 0.04 * s); B.add('ball', '#f2d14b', Math.cos(a) * 0.09 * s, h * 1.07, Math.sin(a) * 0.09 * s, 0.015 * s); }
    if (st === 5) for (const [a, d, r] of [[0.4, 0.27, 0.085], [2.5, 0.25, 0.075], [4.3, 0.28, 0.07]]) B.add('ball1', L.fruit, Math.cos(a) * d, 0.04, Math.sin(a) * d, r * 1.3, r * 0.9, r, 0, a, 0);
  },
  // Dâu tây: bụi thấp lá ba thuỳ xoè, GĐ4 hoa trắng, GĐ5 nhiều quả đỏ rủ quanh bụi
  strawberry(B, L, s, st) {
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785, d = (0.1 + (i % 2) * 0.07) * s, y = (0.1 + (i % 2) * 0.05) * s;
      B.add('cyl', '#5e9a40', Math.cos(a) * d * 0.5, y / 2, Math.sin(a) * d * 0.5, 0.015 * s, y, 0.015 * s, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      for (const k of [-0.35, 0, 0.35]) B.leaf(i % 2 ? L.leaf : L.leaf2, Math.cos(a + k) * d, y + 0.01, Math.sin(a + k) * d, 0.075 * s, -0.25, -a - k);
    }
    if (st >= 4) for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; B.add('ball', L.flower, Math.cos(a) * 0.15 * s, 0.2 * s, Math.sin(a) * 0.15 * s, 0.038 * s, 0.015 * s, 0.038 * s); B.add('ball', '#f2d14b', Math.cos(a) * 0.15 * s, 0.208 * s, Math.sin(a) * 0.15 * s, 0.014 * s); }
    if (st === 5) for (let i = 0; i < 8; i++) {
      const a = i * 0.785 + 0.3, d = (0.25 + (i % 2) * 0.06) * s, y = 0.06 + (i % 3) * 0.02;
      B.add('cone', L.fruit, Math.cos(a) * d, y, Math.sin(a) * d, 0.045, 0.1, 0.045, Math.PI);
      B.add('cone', '#4f9a3e', Math.cos(a) * d, y + 0.055, Math.sin(a) * d, 0.04, 0.025, 0.04);
    }
  },
  // Bí đỏ: dây lá to bò sát mặt luống; GĐ4 hoa vàng; GĐ5 hai quả bí tròn có khía cam rực
  pumpkin(B, L, s, st) {
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.2, d = 0.23 * s; B.add('cyl', '#6f9a3e', Math.cos(a) * d / 2, 0.03, Math.sin(a) * d / 2, 0.02 * s, d, 0.02 * s, Math.PI / 2, -a + Math.PI / 2, 0); B.add('ball', i % 2 ? L.leaf : L.leaf2, Math.cos(a) * d, 0.09 * s, Math.sin(a) * d, 0.17 * s, 0.05 * s, 0.15 * s, -0.15, -a, 0); }
    if (st === 4) for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.7; B.add('cone', L.flower, Math.cos(a) * 0.16 * s, 0.16 * s, Math.sin(a) * 0.16 * s, 0.06 * s, 0.09 * s, 0.06 * s, Math.PI); }
    if (st === 5) for (const [x, z, r] of [[0.08, 0.06, 0.16], [-0.22, -0.16, 0.11]]) {
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28; B.add('ball1', k % 2 ? L.fruit : '#e27a1f', x + Math.cos(a) * r * 0.45, r * 0.75, z + Math.sin(a) * r * 0.45, r * 0.55, r * 0.72, r * 0.55, 0, -a, 0); }
      B.add('cyl', '#5d7a32', x, r * 1.45, z, 0.02, 0.09, 0.02, 0.2, 0, 0.15);
    }
  },
  // Thanh long: trụ gỗ thấp ở tâm (từ GĐ3), nhánh xương rồng 3 cạnh rủ xuống; GĐ4 nụ hoa; GĐ5 quả đỏ hồng có tai xanh
  dragon(B, L, s, st) {
    const h = st === 3 ? 0.45 : 0.62;
    B.add('cyl', L.post, 0, h / 2, 0, 0.05, h, 0.05).add('box', L.post, 0, h + 0.02, 0, 0.22, 0.04, 0.22);
    const n = st === 3 ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.28 + 0.3, ca = Math.cos(a), sa = Math.sin(a);
      B.add('tri', L.leaf, ca * 0.05, h * 0.55, sa * 0.05, 0.045, h * 0.9, 0.045, sa * 0.12, 0, -ca * 0.12);
      B.add('tri', L.leaf2, ca * 0.2 * s, h * 0.88, sa * 0.2 * s, 0.045, 0.34 * s, 0.045, sa * 1.15, 0, -ca * 1.15);
      B.add('tri', L.leaf, ca * 0.33 * s, h * 0.68, sa * 0.33 * s, 0.04, 0.24 * s, 0.04, sa * 2.4, 0, -ca * 2.4);
      if (st === 4 && i % 2 === 0) B.add('cone', '#f2e6c8', ca * 0.36 * s, h * 0.6, sa * 0.36 * s, 0.035, 0.12, 0.035, Math.PI);
      if (st === 5 && i % 2 === 0) {
        const x = ca * 0.36, z = sa * 0.36, y = h * 0.5;
        B.add('ball1', L.fruit, x, y, z, 0.075, 0.095, 0.075);
        for (let k = 0; k < 5; k++) { const b = k * 1.26; B.add('cone', '#7cc45a', x + Math.cos(b) * 0.06, y + 0.02 + (k % 2) * 0.03, z + Math.sin(b) * 0.06, 0.02, 0.06, 0.02, Math.sin(b) * 0.9, 0, -Math.cos(b) * 0.9); }
      }
    }
  },
};

function buildStage(id, st) {
  const L = cropsConfig[id].look, B = new Builder(7 + id.length * 31 + st);
  // Mô đất nhỏ dưới gốc (mọi giai đoạn), nằm trong ô trồng
  B.add('ball', SOIL, 0, -0.02, 0, 0.3, 0.08, 0.28);
  if (st === 1) {
    // 1. Gieo hạt: mô đất nhô nhẹ, vài hạt li ti trên mặt luống
    B.add('ball', SOIL2, 0, 0.03, 0, 0.17, 0.07, 0.15);
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.4; B.add('ball', L.seed, Math.cos(a) * 0.08, 0.085, Math.sin(a) * 0.08, 0.022, 0.016, 0.018, 0, a, 0); }
  } else if (st === 2) {
    // 2. Nảy mầm: mầm xanh nhỏ hai lá non sát đất
    B.add('ball', SOIL2, 0, 0.02, 0, 0.14, 0.05, 0.13);
    if (L.form === 'dragon') B.add('tri', L.leaf, 0, 0.09, 0, 0.035, 0.14, 0.035);
    else { B.add('cyl', '#86c95a', 0, 0.06, 0, 0.012, 0.1, 0.012); B.leaf('#8fd15f', -0.045, 0.11, 0, 0.06, 0, 0.3); B.leaf('#9ad86a', 0.045, 0.11, 0, 0.06, 0, -0.3); }
  } else SPECIES[L.form](B, L, st === 3 ? L.s3 || 0.6 : 1, st);
  return B.build();
}

const cache = new Map();
let sharedMat = null, specialMat = null;
// Vật liệu cây Đặc biệt (dùng chung; null khi chưa có ô Đặc biệt nào): main.js chỉnh độ phát sáng theo mức đồ họa
export const specialCropMat = () => specialMat;
// Trả về [geometry, material] dùng chung cho cây `id` ở giai đoạn `st` (1–5).
// special = biến thể Đặc biệt: cùng hình khối, chỉ đổi sang vật liệu ánh tím dùng chung (không tạo geometry mới)
export function makeCropStage(id, st, special = false) {
  const key = `${id}:${st}`;
  if (!cache.has(key)) cache.set(key, buildStage(cropsConfig[id] ? id : 'cai', Math.max(1, Math.min(5, st))));
  if (!sharedMat) sharedMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
  if (special && !specialMat) specialMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, color: '#efe3ff', emissive: '#6b3fd1', emissiveIntensity: 0.35 });
  return [cache.get(key), special ? specialMat : sharedMat];
}
export function makeCropMesh(id, st, special = false) {
  const m = new THREE.Mesh(...makeCropStage(id, st, special));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
