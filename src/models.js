// Mô hình 3D dựng hoàn toàn từ khối hình cơ bản (không dùng tài nguyên ngoài).
import * as THREE from 'three';
import { createVillager, dressVillagerMesh } from './villagerFactory.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const C = {
  wall: '#f3e4c3', timber: '#8a5a33', woodDark: '#6b4428', wood: '#a8733f', woodLight: '#c99a62',
  roofRed: '#c9493b', roofBlue: '#4f7fb3', roofYellow: '#e5ac36', roofGreen: '#5e9a52', roofDark: '#7a4a3a',
  stone: '#a3a29b', stoneDark: '#7f7e78', window: '#ffe7a3', door: '#6d4326', soil: '#7a5233', soilDark: '#5f3f27',
  leaf1: '#3f7c3b', leaf2: '#4f9142', leaf3: '#62a64a', leaf4: '#77b850', trunk: '#7a5232', skin: '#f1c9a0',
};

const mats = new Map();
export function mat(color, opts) {
  const key = color + (opts ? JSON.stringify(opts) : '');
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0, flatShading: true, ...opts });
    mats.set(key, m);
  }
  return m;
}
const geos = new Map();
function geo(key, make) {
  let g = geos.get(key);
  if (!g) { g = make(); geos.set(key, g); }
  return g;
}
function place(m, x, y, z) {
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const M = (g, color) => new THREE.Mesh(g, typeof color === 'string' ? mat(color) : color);
export const box = (w, h, d, c, x = 0, y = 0, z = 0) => place(M(geo(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d)), c), x, y, z);
export const cyl = (rt, rb, h, s, c, x = 0, y = 0, z = 0) => place(M(geo(`c${rt}|${rb}|${h}|${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)), c), x, y, z);
export const cone = (r, h, s, c, x = 0, y = 0, z = 0) => place(M(geo(`k${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s)), c), x, y, z);
export const ball = (r, d, c, x = 0, y = 0, z = 0) => place(M(geo(`s${r}|${d}`, () => new THREE.IcosahedronGeometry(r, d)), c), x, y, z);
export function roof(w, h, d, c, x = 0, y = 0, z = 0) {
  return place(M(geo(`r${w}|${h}|${d}`, () => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    return g;
  }), c), x, y, z);
}
export const glow = () => mat(C.window, { emissive: '#ffc85a', emissiveIntensity: 0.3 });
// Cửa sổ nhà đang có người ngủ: vật liệu dùng chung sáng ấm hơn (đổi qua lại, không thêm đèn thật)
export const glowLit = () => mat('#ffe9b0', { emissive: '#ffc85a', emissiveIntensity: 1.6 });
export const lampMat = () => mat('#ffd980', { emissive: '#ffb340', emissiveIntensity: 1.4 });
// Miệng lò Tiệm Bánh: hai vật liệu dùng chung cho mọi tiệm (nguội / đang nướng). Game đổi qua lại khi có / hết Thợ bánh
// bên trong; vật liệu sáng nhấp nháy bằng cách đổi cường độ phát sáng mỗi khung hình (không tạo vật liệu mới)
let OVEN_ON = null;
export const ovenMat = on => on ? (OVEN_ON || (OVEN_ON = new THREE.MeshStandardMaterial({ color: '#ffb066', emissive: '#ff5a1a', emissiveIntensity: 2.4, flatShading: true, roughness: 0.6 }))) : mat('#3a2a1e');
function win(g, x, y, z, ry = 0) {
  const f = box(0.55, 0.55, 0.08, C.timber, x, y, z);
  const p = place(new THREE.Mesh(geo('win', () => new THREE.BoxGeometry(0.4, 0.4, 0.1)), glow()), x, y, z);
  f.rotation.y = p.rotation.y = ry;
  g.add(f, p);
}

// ---------- Cây ----------
function colored(g, color) {
  const ng = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color);
  const n = ng.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  ng.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return ng;
}
export function makeTreeGeos() {
  const t = (g, y, x = 0, z = 0) => { g.translate(x, y, z); return g; };
  const pine = mergeGeometries([
    colored(t(new THREE.CylinderGeometry(0.16, 0.24, 1.0, 6), 0.5), C.trunk),
    colored(t(new THREE.ConeGeometry(1.35, 2.0, 7), 1.75), C.leaf1),
    colored(t(new THREE.ConeGeometry(1.05, 1.7, 7), 2.75), C.leaf2),
    colored(t(new THREE.ConeGeometry(0.7, 1.3, 7), 3.6), C.leaf2),
  ]);
  const round = mergeGeometries([
    colored(t(new THREE.CylinderGeometry(0.18, 0.26, 1.5, 6), 0.75), C.trunk),
    colored(t(new THREE.IcosahedronGeometry(1.25, 0), 2.3), C.leaf3),
    colored(t(new THREE.IcosahedronGeometry(0.85, 0), 2.9, 0.55, 0.25), C.leaf4),
    colored(t(new THREE.IcosahedronGeometry(0.75, 0), 2.7, -0.6, -0.2), C.leaf3),
  ]);
  const stump = colored(t(new THREE.CylinderGeometry(0.24, 0.3, 0.35, 6), 0.175), C.trunk);
  return { pine, round, stump };
}

export function makeRock(rand) {
  const g = new THREE.Group();
  const n = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const m = place(M(geo('rock', () => new THREE.DodecahedronGeometry(0.9, 0)), rand() < 0.5 ? C.stone : '#b3b2aa'),
      i ? (rand() - 0.5) * 1.4 : 0, 0.35, i ? (rand() - 0.5) * 1.4 : 0);
    const s = i ? 0.45 + rand() * 0.3 : 0.9 + rand() * 0.3;
    m.scale.set(s, s * 0.75, s);
    m.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    g.add(m);
  }
  return g;
}


// Nhà kiểu nhà gỗ ấm cúng: móng đá, tường trát có khung gỗ, mái hai mảng có nẹp gỗ, ống khói, cửa sổ có cánh
const darken = c => '#' + new THREE.Color(c).multiplyScalar(0.72).getHexString();
function cottage(o) {
  const g = new THREE.Group(), W = o.w, D = o.d, H = o.h, R = o.rise, base = 0.35, top = base + H;
  g.add(box(W + 0.35, base, D + 0.35, C.stone, 0, base / 2, 0));
  for (let i = 0; i < 6; i++) g.add(box(0.36, 0.2, 0.06, C.stoneDark, -W / 2 + 0.25 + i * (W - 0.5) / 5, 0.18, D / 2 + 0.19));
  g.add(box(W, H, D, o.wall, 0, base + H / 2, 0));
  // khung gỗ
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) g.add(box(0.18, H, 0.18, C.timber, x, base + H / 2, z));
  g.add(box(W + 0.1, 0.16, 0.16, C.timber, 0, top - 0.05, D / 2), box(W + 0.1, 0.16, 0.16, C.timber, 0, top - 0.05, -D / 2), box(W + 0.1, 0.14, 0.14, C.timber, 0, base + 0.08, D / 2));
  for (const s of [-1, 1]) { const br = box(0.12, H * 0.9, 0.08, C.timber, s * W * 0.32, base + H / 2, -D / 2 - 0.04); br.rotation.z = s * 0.5; g.add(br); }
  // đầu hồi
  const gable = roof(W, R * 0.92, D - 0.05, o.wall, 0, top, 0); g.add(gable);
  g.add(box(0.12, R * 0.8, 0.1, C.timber, 0, top + R * 0.4, D / 2 + 0.01));
  // mái hai mảng có nẹp
  const over = 0.35, half = W / 2 + over, L = Math.hypot(half, R + 0.1), ang = Math.atan2(R + 0.1, half);
  const parts = [];
  for (const s of [-1, 1]) {
    const slab = new THREE.Group();
    slab.position.set(s * half / 2, top + R / 2 + 0.02, 0); slab.rotation.z = -s * ang;
    const sheet = box(L, 0.14, D + 0.6, o.color); slab.add(sheet); parts.push({ m: sheet, shade: 1 });
    const n = Math.max(5, Math.round((D + 0.6) / 0.42));
    for (let i = 0; i < n; i++) { const bt = box(L, 0.07, 0.09, darken(o.color), 0, 0.1, -(D + 0.6) / 2 + 0.2 + i * (D + 0.2) / (n - 1)); slab.add(bt); parts.push({ m: bt, shade: 0.72 }); }
    const eave = box(0.12, 0.12, D + 0.65, darken(o.color), s * -L / 2 + s * 0.02, -0.02, 0); slab.add(eave); parts.push({ m: eave, shade: 0.72 });
    g.add(slab);
  }
  const ridge = box(0.26, 0.2, D + 0.7, darken(o.color), 0, top + R + 0.12, 0); g.add(ridge); parts.push({ m: ridge, shade: 0.72 });
  g.userData.roof = parts[0].m; g.userData.roofParts = parts;
  // cửa và bậc thềm
  const dx = o.doorX || 0, dw = o.door, dy = base + 0.55, dz = D / 2 + 0.07;
  g.add(box(dw + 0.24, 1.25, 0.1, C.timber, dx, base + 0.62, D / 2 + 0.03));
  g.add(box(dw, 1.1, 0.01, '#2a1c12', dx, dy, D / 2 + 0.09)); // lòng cửa tối: nằm trong cánh cửa đóng, chỉ lộ ra khi cửa mở
  // Cánh cửa gắn vào bản lề (Group đặt ở mép khung): mesh lệch nửa bề rộng nên xoay quanh bản lề, mở vào phía trong nhà.
  // hs = hướng xoay: bản lề trái mở bằng góc dương, bản lề phải bằng góc âm (cả hai đều vào trong, về phía −z).
  const leaves = o.double ? [[dx - dw / 2, dw / 2, 1], [dx + dw / 2, dw / 2, -1]] : [[dx - dw / 2, dw, 1]];
  const doors = [];
  for (const [hx, lw, s] of leaves) {
    const pv = new THREE.Group();
    pv.position.set(hx, dy, dz); pv.userData.hs = s;
    pv.add(box(o.double ? lw - 0.02 : lw, 1.1, 0.1, C.door, s * lw / 2, 0, 0), ball(0.05, 0, '#e5ac36', s * lw * 0.82, 0, 0.07));
    g.add(pv); doors.push(pv);
  }
  g.userData.doors = doors;
  // Điểm cửa theo toạ độ mô hình: x tâm cửa, z mặt cánh cửa, bề rộng, chỗ đứng trước bậc thềm
  // lift: các bậc chân bước lên khi đi qua lối cửa [z mép ngoài, độ cao], xếp từ ngoài vào trong (bậc thềm / sân đá → nền nhà)
  const lift = o.apron ? [o.apron, [D / 2 + 0.175, base]] : [[D / 2 + 0.625, 0.14], [D / 2 + 0.175, base]];
  g.userData.doorInfo = { x: dx, z: dz, w: dw, stand: o.stand || D / 2 + 0.75, lift };
  g.add(box(dw + 0.5, 0.14, 0.45, C.stone, dx, 0.07, D / 2 + 0.4));
  // cửa sổ có cánh
  for (const wx of o.wins || []) {
    g.add(box(0.62, 0.62, 0.08, C.timber, wx, base + 1.0, D / 2 + 0.03));
    g.add(place(new THREE.Mesh(geo('win', () => new THREE.BoxGeometry(0.4, 0.4, 0.1)), glow()), wx, base + 1.0, D / 2 + 0.06));
    g.add(box(0.08, 0.5, 0.04, C.timber, wx, base + 1.0, D / 2 + 0.1), box(0.46, 0.06, 0.04, C.timber, wx, base + 1.0, D / 2 + 0.1));
    if (o.shutter) for (const s of [-1, 1]) g.add(box(0.2, 0.56, 0.05, o.shutter, wx + s * 0.42, base + 1.0, D / 2 + 0.08));
  }
  for (const s of [-1, 1]) { win(g, s * (W / 2 + 0.01), base + 1.0, 0, Math.PI / 2); }
  // ống khói
  if (o.chimney) {
    const [cx, cz] = o.chimney, yb = top + R * (1 - Math.abs(cx) / half) - 0.2;
    g.add(box(0.46, 1.3, 0.46, C.stone, cx, yb + 0.5, cz), box(0.58, 0.14, 0.58, C.stoneDark, cx, yb + 1.18, cz));
    g.userData.smoke = new THREE.Vector3(cx, yb + 1.45, cz);
  }
  return g;
}
// Gờ ngói cho mái hai dốc dựng bằng roof(): n nẹp nổi trên mỗi mảng mái (dọc theo dốc, giống Nhà Gỗ) và một thanh nóc.
// Trả về các phần mái { m, shade } để setRoofColor đổi màu cả gờ (gờ tối hơn mái 28%).
// skip(s, z): bỏ nẹp ở mảng mái s (−1 trái, 1 phải) tại z, ví dụ chỗ ống khói xuyên qua mái
function roofRibs(g, w, h, d, color, x, y, z, n = 5, skip = null) {
  const parts = [], half = w / 2, L = Math.hypot(half, h), a = Math.atan2(h, half), dc = darken(color), nx = h / L, ny = half / L, off = 0.035;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const zz = z - d / 2 + 0.15 + i * (d - 0.3) / (n - 1);
    if (skip && skip(s, zz)) continue;
    const m = box(L + 0.04, 0.06, 0.09, dc, x + s * half / 2 + s * nx * off, y + h / 2 + ny * off, zz);
    m.rotation.z = -s * a; g.add(m); parts.push({ m, shade: 0.72 });
  }
  const rc = box(0.18, 0.12, d + 0.1, dc, x, y + h + 0.01, z); g.add(rc); parts.push({ m: rc, shade: 0.72 });
  return parts;
}
// Cuộn rơm tròn nằm ngang (trục theo x, dài 0,6) có hai vòng dây buộc
function hayBale(g, x, y, z, r) {
  const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.z = Math.PI / 2;
  b.add(cyl(r, r, 0.6, 8, '#e2c25e'), cyl(r + 0.01, r + 0.01, 0.04, 8, '#a07a35', 0, -0.15, 0), cyl(r + 0.01, r + 0.01, 0.04, 8, '#a07a35', 0, 0.15, 0));
  g.add(b); return b;
}
// Cột gỗ ở bốn góc tường (khung gỗ đồng bộ với Nhà Gỗ)
function cornerPosts(g, x0, x1, z0, z1, y0, h, t = 0.16) {
  for (const x of [x0, x1]) for (const z of [z0, z1]) g.add(box(t, h, t, C.timber, x, y0 + h / 2, z));
}
export function setRoofColor(model, color) {
  const parts = model.userData.roofParts;
  if (parts) for (const p of parts) p.m.material = mat(p.shade === 1 ? color : darken(color));
  else if (model.userData.roof) model.userData.roof.material = mat(color);
}

// ---------- Công trình ----------
const ROOFS = [C.roofRed, C.roofBlue, C.roofYellow, C.roofGreen];
const B = {
  townhall() {
    const g = cottage({ w: 4.8, d: 4.0, h: 2.6, rise: 2.0, color: C.roofRed, wall: '#f3e4c3', door: 1.2, double: true, stand: 3.0, apron: [2.9, 0.2], wins: [-1.5, 1.5], chimney: [-1.4, -1.0] });
    g.add(box(0.9, 1.0, 0.9, C.wall, 0, 5.3, 0));
    const tr = cone(0.85, 1.0, 4, C.roofRed, 0, 6.3, 0); tr.rotation.y = Math.PI / 4; g.add(tr);
    g.add(ball(0.18, 0, '#d9a93a', 0, 5.3, 0.46));
    g.add(box(1.8, 0.2, 0.7, C.stone, 0, 0.1, 2.55), cyl(0.3, 0.3, 0.6, 8, C.wood, 2.0, 0.3, 2.6), cyl(0.3, 0.3, 0.6, 8, C.wood, 2.5, 0.3, 2.2));
    return g;
  },
  house(v) {
    const roofs = [C.roofRed, C.roofBlue, C.roofYellow, C.roofGreen];
    const g = cottage({ w: 2.7, d: 2.5, h: 1.8, rise: 1.45, color: roofs[v % 4], wall: v % 2 ? '#f3e4c3' : '#efd9b4', door: 0.65, doorX: 0.5, wins: [-0.55], chimney: [0.7, -0.55], shutter: ['#4f7fb3', '#5e9a52', '#c9493b', '#8a5aa8'][v % 4] });
    g.add(box(0.75, 0.16, 0.24, C.wood, -0.55, 0.92, 1.38));
    ['#f28cb1', '#ffd166', '#c39bd3'].forEach((c, i) => g.add(ball(0.1, 0, c, -0.77 + i * 0.22, 1.07, 1.38)));
    // thùng gỗ và thùng tròn nằm trên mặt cỏ sát hai bên hông bệ đá (bệ rộng ±1,525), tránh hiên và bậc thềm phía trước
    const crate = box(0.5, 0.35, 0.35, C.woodLight, -1.72, 0.175, 0.85); crate.rotation.y = Math.PI / 2; g.add(crate);
    g.add(cyl(0.22, 0.22, 0.5, 8, C.wood, 1.77, 0.25, 0.85));
    return g;
  },
  lumber() {
    const g = new THREE.Group();
    // Mái nghiêng 0,18 rad, cao dần về phía trước: cột cao đúng tới mặt dưới mái tại vị trí cột (cắm sâu 0,03 cho khít)
    const tilt = 0.18, under = z => 2.25 + (z + 0.1) * Math.sin(tilt) - 0.07 * Math.cos(tilt) + 0.03;
    for (const [x, z] of [[-1.5, -1.2], [1.5, -1.2], [-1.5, 1.0], [1.5, 1.0]]) { const h = Math.round(under(z) * 1000) / 1000; g.add(cyl(0.1, 0.12, h, 6, C.woodDark, x, h / 2, z)); }
    for (const z of [-1.2, 1.0]) g.add(box(3.25, 0.12, 0.12, C.woodDark, 0, under(z) - 0.09, z)); // 2 xà ngang đỡ mái
    const r = box(3.6, 0.14, 2.9, C.wood, 0, 2.25, -0.1); r.rotation.x = -tilt; g.add(r);
    for (const x of [-1.35, -0.45, 0.45, 1.35]) r.add(box(0.12, 0.06, 2.95, C.woodDark, x, 0.1, 0)); // 4 nẹp nổi trên mái
    const log = (x, y, z, l = 2.4) => { const m = cyl(0.22, 0.22, l, 7, C.trunk, x, y, z); m.rotation.z = Math.PI / 2; g.add(m); };
    for (let i = 0; i < 4; i++) log(0, 0.22, -0.9 + i * 0.45);
    for (let i = 0; i < 3; i++) log(0, 0.6, -0.68 + i * 0.45);
    for (let i = 0; i < 2; i++) log(0, 0.98, -0.45 + i * 0.45);
    g.add(cyl(0.38, 0.44, 0.5, 8, C.trunk, 1.2, 0.25, 1.6));
    const h = box(0.06, 0.7, 0.06, C.woodLight, 1.25, 0.75, 1.6); h.rotation.z = 0.3; g.add(h);
    g.add(box(0.06, 0.18, 0.24, '#c9ced3', 1.12, 1.05, 1.6));
    return g;
  },
  quarry() {
    const g = new THREE.Group();
    g.add(box(2.3, 0.22, 2.1, C.stoneDark, -0.7, 0.11, -0.6)); // bệ móng đá
    g.add(box(2.0, 1.4, 1.8, C.stone, -0.7, 0.7, -0.6), roof(2.3, 0.9, 2.1, C.roofDark, -0.7, 1.4, -0.6));
    roofRibs(g, 2.3, 0.9, 2.1, C.roofDark, -0.7, 1.4, -0.6, 4);
    cornerPosts(g, -1.7, 0.3, -1.5, 0.3, 0.22, 1.18, 0.14);
    g.add(box(0.66, 0.98, 0.06, C.timber, -0.7, 0.71, 0.31), box(0.8, 0.1, 0.12, C.timber, -0.7, 1.22, 0.34)); // khung cửa + lanh tô
    g.add(box(0.5, 0.9, 0.08, C.door, -0.7, 0.67, 0.32));
    g.add(ball(0.4, 0, C.stone, 0.9, 0.3, 0.8), ball(0.32, 0, C.stoneDark, 1.4, 0.25, 0.3), ball(0.28, 0, C.stone, 0.6, 0.25, 1.4));
    g.add(box(0.5, 0.35, 0.5, C.stone, 1.2, 0.18, -0.9), box(0.5, 0.35, 0.5, '#b5b4ad', 1.2, 0.53, -0.9));
    // Xe đẩy: đứng bên hông trái (ngoài lối cửa x −0,95…−0,45), bánh chạm mặt cỏ, tay kéo hướng ra phía trước
    const cart = new THREE.Group(); cart.position.set(-1.55, 0, 1.0); cart.rotation.y = -Math.PI / 2;
    cart.add(box(0.9, 0.4, 0.6, C.wood, 0, 0.5, 0), ball(0.16, 0, C.stone, -0.15, 0.75, 0.05), ball(0.13, 0, C.stoneDark, 0.18, 0.73, -0.08));
    for (const z of [-0.33, 0.33]) { const w = cyl(0.25, 0.25, 0.08, 10, C.woodDark, 0, 0.25, z); w.rotation.x = Math.PI / 2; cart.add(w); }
    cart.add(cyl(0.04, 0.04, 0.74, 6, C.woodDark, 0, 0.25, 0).rotateX(Math.PI / 2)); // trục bánh
    for (const z of [-0.2, 0.2]) { const hd = box(0.5, 0.05, 0.05, C.woodLight, 0.66, 0.5, z); hd.rotation.z = -0.35; cart.add(hd); }
    cart.add(box(0.05, 0.05, 0.46, C.woodLight, 0.89, 0.41, 0)); // tay kéo
    g.add(cart);
    return g;
  },
  farm() {
    const g = new THREE.Group();
    g.add(box(5.6, 0.16, 5.6, C.soil, 0, 0.08, 0));
    // Ô trồng: 5 luống × 4 gốc. Cây (5 giai đoạn) do game gắn vào qua AssetManager, neo tại gốc trên mặt luống.
    const slots = [];
    for (let i = 0; i < 5; i++) {
      const x = -2.2 + i * 1.1;
      g.add(box(0.6, 0.12, 5.0, C.soilDark, x, 0.2, 0));
      for (let j = 0; j < 4; j++) slots.push({ x, y: 0.26, z: -1.8 + j * 1.2, r: ((i * 7 + j * 3) % 10) / 10 * 6.28 });
    }
    g.userData.slots = slots;
    for (let k = 0; k <= 8; k++) {
      const p = -2.9 + k * 0.725;
      g.add(box(0.12, 0.5, 0.12, C.wood, p, 0.25, -2.9), box(0.12, 0.5, 0.12, C.wood, -2.9, 0.25, p), box(0.12, 0.5, 0.12, C.wood, 2.9, 0.25, p));
      if (Math.abs(p) > 0.8) g.add(box(0.12, 0.5, 0.12, C.wood, p, 0.25, 2.9));
    }
    g.add(box(5.8, 0.07, 0.07, C.woodLight, 0, 0.38, -2.9), box(0.07, 0.07, 5.8, C.woodLight, -2.9, 0.38, 0), box(0.07, 0.07, 5.8, C.woodLight, 2.9, 0.38, 0));
    g.add(box(1.45, 0.07, 0.07, C.woodLight, -2.175, 0.38, 2.9), box(1.45, 0.07, 0.07, C.woodLight, 2.175, 0.38, 2.9)); // dừng tại tâm cọc cổng ±1,45
    return g;
  },
  windmill() {
    const g = new THREE.Group();
    g.add(cyl(1.32, 1.4, 0.22, 8, C.stoneDark, 0, 0.11, 0)); // vòng móng đá thấp
    g.add(cyl(0.75, 1.15, 3.6, 8, C.stone, 0, 1.8, 0), cone(1.0, 1.2, 8, C.roofRed, 0, 4.2, 0));
    // Cửa trên mặt tháp chếch phải (góc 67,5°): khuất khỏi mặt phẳng cánh quạt ở phía trước, vẫn thấy từ góc camera
    const dr = new THREE.Group(), da = Math.PI * 3 / 8; dr.position.set(Math.sin(da) * 1.04, 0, Math.cos(da) * 1.04); dr.rotation.y = da;
    dr.add(box(0.66, 1.04, 0.06, C.timber, 0, 0.72, -0.02), box(0.5, 0.9, 0.08, C.door, 0, 0.67, 0.02), ball(0.04, 0, '#e5ac36', 0.16, 0.67, 0.08));
    g.add(dr);
    const hub = new THREE.Group(); hub.position.set(0, 3.8, 0.95); // đầu cánh thấp nhất cách đất 1,6 (cao hơn dân làng 1,35)
    hub.add(cyl(0.16, 0.16, 0.3, 8, C.woodDark, 0, 0, 0).rotateX(Math.PI / 2));
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Group(); p.rotation.z = i * Math.PI / 2;
      p.add(box(0.1, 2.2, 0.08, C.woodDark, 0, 1.1, 0.12), box(0.55, 1.6, 0.04, C.wall, 0.33, 1.3, 0.14));
      hub.add(p);
    }
    g.add(hub);
    g.userData.blades = hub;
    return g;
  },
  storehouse() {
    const g = new THREE.Group();
    const rf = roof(3.2, 1.5, 3.0, C.roofDark, 0, 2.3, 0); g.userData.roof = rf;
    g.add(box(3.0, 0.3, 2.8, C.stone, 0, 0.15, 0), box(2.8, 2.0, 2.6, '#b5553f', 0, 1.3, 0), rf);
    g.userData.roofParts = [{ m: rf, shade: 1 }, ...roofRibs(g, 3.2, 1.5, 3.0, C.roofDark, 0, 2.3, 0, 5)];
    cornerPosts(g, -1.4, 1.4, -1.3, 1.3, 0.3, 2.0);
    g.add(box(1.1, 1.3, 0.08, '#8c3e2d', 0, 0.95, 1.32));
    const a = box(0.08, 1.6, 0.04, C.wall, 0, 0.95, 1.37); a.rotation.z = 0.7;
    const b = box(0.08, 1.6, 0.04, C.wall, 0, 0.95, 1.37); b.rotation.z = -0.7;
    g.add(a, b, box(1.3, 0.1, 0.06, C.wall, 0, 1.62, 1.37));
    g.add(box(0.6, 0.6, 0.6, C.woodLight, 1.4, 0.3, 1.6), box(0.5, 0.5, 0.5, C.wood, 1.5, 0.85, 1.6));
    // 2 cuộn rơm tròn nằm ngang (cuộn nhỏ gác lên rãnh cuộn lớn), có dây buộc
    for (const [x, y, r] of [[-1.35, 0.28, 0.28], [-1.22, 0.71, 0.22]]) hayBale(g, x, y, 1.68, r);
    return g;
  },
  market() {
    const g = new THREE.Group();
    g.add(box(2.6, 0.9, 0.9, C.wood, 0, 0.45, 0.5), box(2.8, 0.1, 1.1, C.woodLight, 0, 0.95, 0.5));
    // Mái bạt nghiêng 0,15 rad, thấp dần về phía trước: cột cao đúng tới mặt dưới bạt tại vị trí cột (cắm sâu 0,03)
    const tilt = 0.15, under = z => 2.35 - (z - 0.05) * Math.sin(tilt) - 0.03 * Math.cos(tilt) + 0.03;
    for (const [x, z] of [[-1.35, -0.9], [1.35, -0.9], [-1.35, 0.95], [1.35, 0.95]]) { const h = Math.round(under(z) * 1000) / 1000; g.add(box(0.14, h, 0.14, C.woodDark, x, h / 2, z)); }
    for (let i = 0; i < 6; i++) { const s = box(0.48, 0.06, 2.3, i % 2 ? C.wall : C.roofRed, -1.2 + i * 0.48, 2.35, 0.05); s.rotation.x = tilt; g.add(s); }
    // nông sản bày trên khay gỗ nhỏ (mặt quầy cao 1,0; khay dày 0,04)
    ['#f0a03c', '#d94f3d', '#8cc152', '#e8d24a', '#f0a03c', '#d94f3d'].forEach((c, i) => g.add(box(0.34, 0.04, 0.34, C.wood, -1.0 + i * 0.4, 1.02, 0.5), ball(0.14, 0, c, -1.0 + i * 0.4, 1.16, 0.5)));
    g.add(box(0.5, 0.5, 0.5, C.woodLight, -1.5, 0.25, 1.6), box(0.5, 0.5, 0.5, C.woodLight, 1.6, 0.25, -1.4));
    return g;
  },
  flowers() {
    const g = new THREE.Group();
    g.add(cyl(0.75, 0.8, 0.3, 10, C.stone, 0, 0.15, 0), cyl(0.65, 0.65, 0.05, 10, C.soil, 0, 0.31, 0));
    const cs = ['#f28cb1', '#ffd166', '#c39bd3', '#ffffff', '#ff8a65'];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.18 + (i % 3) * 0.15;
      g.add(ball(0.14, 0, '#5e9a40', Math.cos(a) * r, 0.4, Math.sin(a) * r), ball(0.1, 0, cs[i % 5], Math.cos(a) * r, 0.55, Math.sin(a) * r));
    }
    return g;
  },
  lantern() {
    const g = new THREE.Group();
    g.add(cyl(0.06, 0.08, 1.7, 6, C.woodDark, 0, 0.85, 0), box(0.5, 0.06, 0.06, C.woodDark, 0.22, 1.65, 0));
    g.add(place(new THREE.Mesh(geo('lamp', () => new THREE.BoxGeometry(0.26, 0.34, 0.26)), lampMat()), 0.42, 1.4, 0));
    g.add(cone(0.22, 0.18, 4, C.woodDark, 0.42, 1.65, 0));
    return g;
  },
  bench() {
    const g = new THREE.Group();
    g.add(box(1.4, 0.1, 0.45, C.woodLight, 0, 0.45, 0), box(1.4, 0.35, 0.08, C.woodLight, 0, 0.72, -0.2));
    for (const [x, z] of [[-0.6, -0.17], [0.6, -0.17], [-0.6, 0.17], [0.6, 0.17]]) g.add(box(0.08, 0.45, 0.08, C.woodDark, x, 0.22, z));
    return g;
  },
  well() {
    const g = new THREE.Group();
    g.add(cyl(0.7, 0.75, 0.7, 10, C.stone, 0, 0.35, 0), cyl(0.55, 0.55, 0.05, 10, '#5aa0c8', 0, 0.71, 0));
    g.add(box(0.1, 1.5, 0.1, C.woodDark, -0.6, 1.1, 0), box(0.1, 1.5, 0.1, C.woodDark, 0.6, 1.1, 0));
    g.add(roof(1.6, 0.6, 1.0, C.roofRed, 0, 1.85, 0), cyl(0.14, 0.12, 0.22, 8, C.wood, 0.25, 0.95, 0));
    return g;
  },
};

export function makeBuilding(type, variant = 0) {
  const g = B[type](variant);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export function makeScaffold(size) {
  const g = new THREE.Group();
  const s = size - 0.3;
  for (const [x, z] of [[-s, -s], [s, -s], [-s, s], [s, s]]) g.add(box(0.12, 3.2, 0.12, C.woodLight, x, 1.6, z));
  for (const y of [1.1, 2.3]) {
    g.add(box(s * 2, 0.1, 0.1, C.woodLight, 0, y, -s), box(s * 2, 0.1, 0.1, C.woodLight, 0, y, s));
    g.add(box(0.1, 0.1, s * 2, C.woodLight, -s, y, 0), box(0.1, 0.1, s * 2, C.woodLight, s, y, 0));
  }
  const bar = new THREE.Group(); bar.position.set(0, 3.8, 0);
  bar.add(box(2.1, 0.22, 0.22, '#5a3e22'));
  const fg = new THREE.BoxGeometry(1, 0.26, 0.26); fg.translate(0.5, 0, 0);
  const fill = new THREE.Mesh(fg, mat('#8fd14f', { emissive: '#3c6b1c', emissiveIntensity: 0.4 }));
  fill.position.x = -1; fill.scale.x = 0.001;
  bar.add(fill);
  g.add(bar);
  g.userData.fill = fill;
  return g;
}

// ---------- Dân làng ----------
const SHIRT = { idle: '#9b8a6e', wood: '#a3463a', stone: '#5a6f8a', farm: '#7aa35a', build: '#d08a3a', bake: '#f3efe6', fish: '#4f86a8', child: '#f2b6a6', carry: '#c98a4b', retired: '#8a7a9a', herd: '#e9e2cf' };
function hat(job) {
  const h = new THREE.Group();
  if (job === 'carry') h.add(cyl(0.42, 0.42, 0.03, 12, '#e6c063'), cone(0.3, 0.28, 12, '#e9c96f', 0, 0.15, 0));
  else if (job === 'fish') h.add(cyl(0.36, 0.38, 0.05, 12, '#3f6f8f'), cyl(0.21, 0.24, 0.17, 10, '#4f86a8', 0, 0.09, 0));
  else if (job === 'bake') { h.add(cyl(0.21, 0.21, 0.1, 10, '#ffffff', 0, 0.03, 0)); const puff = ball(0.24, 1, '#ffffff', 0, 0.2, 0); puff.scale.set(1, 0.8, 1); h.add(puff); }
  else if (job === 'farm') h.add(cyl(0.5, 0.5, 0.04, 12, '#e6c063'), cyl(0.2, 0.24, 0.2, 10, '#e9c96f', 0, 0.12, 0), cyl(0.245, 0.245, 0.05, 10, '#c0583f', 0, 0.05, 0));
  else if (job === 'herd') h.add(cyl(0.44, 0.44, 0.035, 12, '#6d8b4a'), cyl(0.2, 0.23, 0.2, 10, '#7f9e58', 0, 0.11, 0), cyl(0.235, 0.235, 0.05, 10, '#f4f1ea', 0, 0.05, 0));
  else if (job === 'wood') h.add(cyl(0.18, 0.25, 0.24, 10, '#c0392b', 0, 0.08, 0), cyl(0.26, 0.26, 0.08, 10, '#8e2a20', 0, -0.03, 0), ball(0.08, 0, '#f3e4c3', 0, 0.25, 0));
  else if (job === 'stone') h.add(cyl(0.22, 0.25, 0.17, 10, '#6f7b86', 0, 0.06, 0), box(0.24, 0.03, 0.2, '#5d6872', 0, -0.01, 0.24));
  else if (job === 'build') {
    h.add(place(new THREE.Mesh(geo('helm', () => new THREE.SphereGeometry(0.27, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), mat('#f0a830')), 0, -0.02, 0));
    h.add(cyl(0.33, 0.33, 0.03, 12, '#e09a20'));
  } else h.add(cyl(0.34, 0.34, 0.035, 12, '#7a5034'), cyl(0.19, 0.22, 0.18, 10, '#8b5e3c', 0, 0.1, 0), cyl(0.225, 0.225, 0.04, 10, '#5a3a22', 0, 0.04, 0));
  return h;
}
function tool(job) {
  const t = new THREE.Group();
  const metal = '#c2c7cc';
  if (job === 'fish') t.add(cyl(0.02, 0.035, 1.6, 5, C.woodLight, 0, 0.6, 0), cyl(0.006, 0.006, 0.9, 3, '#e8e4da', 0, 1.0, 0.25));
  else if (job === 'bake') { const r = cyl(0.06, 0.06, 0.5, 8, '#d9b07a', 0, 0.1, 0); r.rotation.z = Math.PI / 2; t.add(r); }
  else if (job === 'wood') t.add(box(0.05, 0.55, 0.05, C.woodLight, 0, 0.1, 0), box(0.04, 0.16, 0.2, metal, 0, 0.32, 0.1));
  else if (job === 'stone') t.add(box(0.05, 0.55, 0.05, C.woodLight, 0, 0.1, 0), box(0.4, 0.06, 0.06, '#9aa1a8', 0, 0.36, 0));
  else if (job === 'farm') t.add(box(0.04, 0.8, 0.04, C.woodLight, 0, 0.2, 0), box(0.15, 0.04, 0.12, metal, 0, 0.6, 0.06));
  else if (job === 'herd') t.add(cyl(0.025, 0.03, 1.4, 5, C.woodLight, 0, 0.45, 0), box(0.04, 0.04, 0.22, C.woodLight, 0, 1.15, 0.1), box(0.04, 0.14, 0.04, C.woodLight, 0, 1.08, 0.2));
  else if (job === 'build') t.add(box(0.05, 0.4, 0.05, C.woodLight, 0, 0.06, 0), box(0.18, 0.1, 0.1, '#80868c', 0, 0.26, 0));
  t.rotation.x = Math.PI / 2;
  return t;
}
// Dân làng: dựng bằng VillagerMeshFactory (villagerFactory.js). Nghề ngoài 5 nghề chính dùng mũ/dụng cụ cũ ở trên.
export function makeVillager() { return createVillager('idle'); }
export function dressVillager(g, job, tier = 0) { dressVillagerMesh(g, job, { shirt: SHIRT[job], hat, tool }, tier); }

// ---------- Thương nhân ----------
// ---- Mảnh Sao Băng: tinh thể bát diện, 2 vật liệu phát sáng dùng chung (vàng / xanh lam) ----
export const shardMat = blue => mat(blue ? '#cfe8ff' : '#ffe6a0', { emissive: blue ? '#4f9dff' : '#ffb52e', emissiveIntensity: 1.3, roughness: 0.4 });
export function makeShard(blue) {
  const m = new THREE.Mesh(geo('shard', () => new THREE.OctahedronGeometry(0.24, 0)), shardMat(blue));
  m.scale.set(1, 1.5, 1);
  return m;
}
// ---- Đoàn lữ hành: xe kéo mái bạt + lều nhỏ + đèn lồng (đèn chỉ là vật liệu emissive, sáng dần khi chiều tối) ----
export function makeCaravan() {
  const g = new THREE.Group();
  const cart = new THREE.Group();
  cart.add(box(1.6, 0.1, 2.2, C.wood, 0, 0.58, 0), box(1.5, 0.5, 2.1, C.woodLight, 0, 0.88, 0));
  for (const z of [-0.65, 0.65]) for (const x of [-0.85, 0.85]) { const w = cyl(0.42, 0.42, 0.1, 10, C.woodDark, x, 0.42, z); w.rotation.z = Math.PI / 2; cart.add(w); }
  const hood = cyl(0.85, 0.85, 2.0, 8, '#e8d9b5', 0, 1.15, 0); hood.rotation.x = Math.PI / 2; hood.scale.set(1, 1, 0.9); cart.add(hood);
  cart.add(box(0.06, 0.06, 1.2, C.woodDark, -0.45, 0.62, 1.6), box(0.06, 0.06, 1.2, C.woodDark, 0.45, 0.62, 1.6));
  ['#d94f3d', '#3f7fb3', '#e8b23a'].forEach((c, i) => cart.add(box(0.36, 0.3, 0.36, c, -0.45 + i * 0.45, 1.25, -1.15)));
  cart.position.set(-0.9, 0, 0); cart.rotation.y = 0.35;
  g.add(cart);
  // Lều vải sọc nhỏ cạnh xe
  const tent = new THREE.Group();
  tent.add(cone(1.0, 1.5, 6, '#c0504d', 0, 0.75, 0), cone(1.02, 0.5, 6, '#f2e6c8', 0, 1.25, 0), box(0.5, 0.75, 0.06, '#7a3b2e', 0, 0.38, 0.86));
  tent.add(cyl(0.03, 0.03, 0.5, 5, C.woodDark, 0, 1.75, 0), box(0.3, 0.18, 0.02, '#e8b23a', 0.15, 1.9, 0));
  tent.position.set(1.3, 0, 0.3);
  g.add(tent);
  // Cột đèn lồng trước lều
  g.add(cyl(0.04, 0.05, 1.6, 6, C.woodDark, 0.4, 0.8, 1.35), box(0.32, 0.04, 0.04, C.woodDark, 0.25, 1.58, 1.35));
  g.add(place(new THREE.Mesh(geo('glamp', () => new THREE.BoxGeometry(0.2, 0.16, 0.2)), lampMat()), 0.12, 1.45, 1.35), cone(0.16, 0.12, 4, C.woodDark, 0.12, 1.58, 1.35));
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
export function makeMerchant() {
  const g = new THREE.Group();
  const cart = new THREE.Group();
  cart.add(box(1.5, 0.1, 2.0, C.wood, 0, 0.55, 0), box(1.4, 0.45, 1.9, C.woodLight, 0, 0.82, 0));
  for (const x of [-0.8, 0.8]) { const w = cyl(0.45, 0.45, 0.1, 12, C.woodDark, x, 0.45, 0); w.rotation.z = Math.PI / 2; cart.add(w); }
  cart.add(roof(1.7, 0.9, 2.0, '#7b5ea7', 0, 1.15, 0), box(0.06, 0.06, 1.3, C.woodDark, -0.5, 0.7, 1.55), box(0.06, 0.06, 1.3, C.woodDark, 0.5, 0.7, 1.55));
  ['#f0a03c', '#d94f3d', '#8cc152', '#e8d24a'].forEach((c, i) => cart.add(ball(0.16, 0, c, -0.45 + i * 0.3, 1.15, -0.85)));
  cart.add(box(0.4, 0.3, 0.4, '#c99a62', 0.4, 1.2, 0.5));
  const man = makeVillager();
  const p = man.userData.parts;
  p.shirt.color.set('#6a4c93');
  p.hatG.add(cyl(0.38, 0.38, 0.035, 12, '#4b3270'), cone(0.22, 0.6, 10, '#6a4c93', 0, 0.32, 0), ball(0.07, 0, '#e5ac36', 0, 0.64, 0));
  p.log.visible = p.stone.visible = p.food.visible = false;
  man.position.z = 2.4;
  g.add(cart, man);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.parts = p;
  return g;
}

// ---------- Thú nuôi ----------
export function makeChicken() {
  const g = new THREE.Group();
  const body = ball(0.2, 0, Math.random() < 0.3 ? '#c98a4b' : '#f7f4ec', 0, 0.22, 0); body.scale.set(1, 0.9, 1.2);
  const head = new THREE.Group(); head.position.set(0, 0.38, 0.16);
  head.add(ball(0.11, 0, '#f7f4ec'), box(0.04, 0.08, 0.1, '#d94f3d', 0, 0.1, 0), box(0.06, 0.04, 0.08, '#f0a03c', 0, -0.01, 0.12));
  g.add(body, head, box(0.03, 0.12, 0.03, '#f0a03c', -0.06, 0.06, 0), box(0.03, 0.12, 0.03, '#f0a03c', 0.06, 0.06, 0));
  g.userData.head = head;
  return g;
}
export function makeCow() {
  const g = new THREE.Group();
  g.add(box(0.75, 0.6, 1.3, '#f7f4ec', 0, 0.75, 0), box(0.5, 0.35, 0.4, '#3d3430', 0.15, 0.92, -0.2), box(0.3, 0.3, 0.35, '#3d3430', -0.2, 0.7, 0.35));
  const head = new THREE.Group(); head.position.set(0, 0.95, 0.75);
  head.add(box(0.42, 0.42, 0.45, '#f7f4ec'), box(0.36, 0.2, 0.15, '#f2b6a6', 0, -0.1, 0.25), box(0.07, 0.14, 0.07, '#e8dcc0', -0.17, 0.27, 0), box(0.07, 0.14, 0.07, '#e8dcc0', 0.17, 0.27, 0));
  g.add(head);
  for (const [x, z] of [[-0.25, -0.45], [0.25, -0.45], [-0.25, 0.45], [0.25, 0.45]]) g.add(box(0.14, 0.45, 0.14, '#3d3430', x, 0.22, z));
  g.userData.head = head;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function pen(g, s, gap) {
  for (let k = 0; k <= 8; k++) {
    const p = -s + k * s / 4;
    g.add(box(0.1, 0.55, 0.1, C.wood, p, 0.27, -s), box(0.1, 0.55, 0.1, C.wood, -s, 0.27, p), box(0.1, 0.55, 0.1, C.wood, s, 0.27, p));
    if (Math.abs(p) > gap) g.add(box(0.1, 0.55, 0.1, C.wood, p, 0.27, s));
  }
  g.add(box(s * 2, 0.06, 0.06, C.woodLight, 0, 0.42, -s), box(0.06, 0.06, s * 2, C.woodLight, -s, 0.42, 0), box(0.06, 0.06, s * 2, C.woodLight, s, 0.42, 0));
  // thanh ngang hai bên cổng: từ tâm cọc cổng (cọc gần lối vào nhất) tới góc, không thò vào lối đi
  let gp = s; for (let k = 0; k <= 8; k++) { const p = -s + k * s / 4; if (p > gap && p < gp) gp = p; }
  const w = s - gp; g.add(box(w, 0.06, 0.06, C.woodLight, -(gp + w / 2), 0.42, s), box(w, 0.06, 0.06, C.woodLight, gp + w / 2, 0.42, s));
}
Object.assign(B, {
  coop() {
    const g = new THREE.Group();
    g.add(box(3.8, 0.06, 3.8, '#c8b27a', 0, 0.03, 0));
    g.add(box(1.5, 0.9, 1.1, '#c0583f', -0.9, 0.75, -1.1), roof(1.8, 0.7, 1.4, C.roofYellow, -0.9, 1.2, -1.1));
    cornerPosts(g, -1.65, -0.15, -1.65, -0.55, 0.3, 0.9, 0.1); // nẹp gỗ góc chuồng
    roofRibs(g, 1.8, 0.7, 1.4, C.roofYellow, -0.9, 1.2, -1.1, 4);
    for (const [x, z] of [[-1.5, -1.5], [-0.3, -1.5], [-1.5, -0.7], [-0.3, -0.7]]) g.add(box(0.08, 0.35, 0.08, C.woodDark, x, 0.17, z));
    g.add(box(0.3, 0.3, 0.06, '#3a2a1e', -0.9, 0.62, -0.53));
    const ramp = box(0.35, 0.04, 0.8, C.woodLight, -0.9, 0.2, -0.2); ramp.rotation.x = 0.45; g.add(ramp);
    g.add(cyl(0.3, 0.25, 0.15, 10, C.wood, 1.0, 0.08, -1.0), ball(0.18, 0, '#e8d24a', 1.0, 0.16, -1.0));
    pen(g, 1.9, 0.5);
    return g;
  },
  cowpen() {
    const g = new THREE.Group();
    // Mái đỏ dốc nhẹ 0,15 rad, cao dần về phía trước: cột cao đúng tới mặt dưới mái (cắm sâu 0,03), 2 xà ngang đỡ mái
    const tilt = 0.15, under = z => 2.05 + (z + 1.95) * Math.sin(tilt) - 0.06 * Math.cos(tilt) + 0.03;
    for (const [x, z] of [[-2.4, -2.6], [2.4, -2.6], [-2.4, -1.3], [2.4, -1.3]]) { const h = Math.round(under(z) * 1000) / 1000; g.add(box(0.14, h, 0.14, C.woodDark, x, h / 2, z)); }
    for (const z of [-2.6, -1.3]) g.add(box(4.95, 0.12, 0.12, C.woodDark, 0, under(z) - 0.09, z));
    const r = box(5.2, 0.12, 1.8, C.roofRed, 0, 2.05, -1.95); r.rotation.x = -tilt; g.add(r);
    g.add(box(1.6, 0.35, 0.45, C.wood, -1.2, 0.18, -2.2), box(1.4, 0.06, 0.32, '#e8c66a', -1.2, 0.36, -2.2));
    // 3 cuộn rơm dưới mái che: hai cuộn nằm cạnh nhau, cuộn thứ ba gác lên rãnh giữa
    hayBale(g, 1.25, 0.3, -2.3, 0.3); hayBale(g, 1.25, 0.3, -1.7, 0.3); hayBale(g, 1.3, 0.773, -2.0, 0.26);
    pen(g, 2.9, 0.8);
    return g;
  },
  bakery() {
    const g = new THREE.Group();
    g.add(box(3.0, 0.3, 2.8, C.stone, 0, 0.15, 0), box(2.6, 1.8, 2.4, '#f6e3c6', -0.1, 1.2, 0));
    const rf = roof(3.2, 1.4, 3.0, '#8a4b32', -0.1, 2.15, 0); g.userData.roof = rf;
    g.add(box(2.7, 0.14, 2.5, C.timber, -0.1, 2.1, 0), rf);
    g.userData.roofParts = [{ m: rf, shade: 1 }, ...roofRibs(g, 3.2, 1.4, 3.0, '#8a4b32', -0.1, 2.15, 0, 5, (s, z) => s < 0 && Math.abs(z + 0.6) < 0.3)];
    cornerPosts(g, -1.4, 1.2, -1.2, 1.2, 0.3, 1.8);
    g.add(box(0.81, 1.13, 0.06, C.timber, -0.5, 0.86, 1.21), box(0.95, 0.1, 0.12, C.timber, -0.5, 1.42, 1.24)); // khung cửa + lanh tô
    // Cửa gỗ gắn bản lề (giống Nhà Gỗ): Group đặt ở mép trái khung, cánh lệch nửa bề rộng nên xoay quanh bản lề, mở vào trong.
    // Lòng cửa tối nằm trong cánh cửa đóng (trước khung), chỉ lộ ra khi cửa mở.
    const dw = 0.65, dz = 1.22, pv = new THREE.Group();
    g.add(box(dw, 1.05, 0.01, '#2a1c12', -0.5, 0.82, 1.25));
    pv.position.set(-0.5 - dw / 2, 0.82, dz); pv.userData.hs = 1;
    pv.add(box(dw, 1.05, 0.08, C.door, dw / 2, 0, 0), ball(0.05, 0, '#e5ac36', dw * 0.82, 0, 0.06));
    g.add(pv); g.userData.doors = [pv];
    // Bậc đá trước cửa; lift: chân bước lên bậc (mép ngoài z 1,85, cao 0,14) rồi lên nền tiệm (mép bệ z 1,4, cao 0,3)
    g.add(box(dw + 0.5, 0.14, 0.45, C.stone, -0.5, 0.07, 1.625));
    g.userData.doorInfo = { x: -0.5, z: dz, w: dw, stand: 1.95, lift: [[1.85, 0.14], [1.4, 0.3]] };
    win(g, 0.45, 1.3, 1.22);
    const dome = place(new THREE.Mesh(geo('oven', () => new THREE.SphereGeometry(0.7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), mat('#c07a4a')), 1.45, 0.3, -0.3);
    // Miệng lò: đổi vật liệu sáng / nguội theo việc có Thợ bánh trong tiệm (game.js). Bệ đá lò kéo dài ra sau làm gờ để củi
    const mouth = place(new THREE.Mesh(geo('ovenMouth', () => new THREE.BoxGeometry(0.35, 0.3, 0.1)), ovenMat(false)), 1.45, 0.45, 0.38);
    g.userData.ovenMouth = mouth;
    g.add(dome, mouth, box(1.5, 0.3, 2.1, C.stone, 1.45, 0.15, -0.6));
    g.add(box(1.0, 0.45, 0.06, C.woodLight, -0.1, 2.45, 1.32));
    const bread = ball(0.17, 0, '#d9a05b', -0.1, 2.45, 1.38); bread.scale.set(1.6, 0.8, 0.6); g.add(bread);
    g.add(box(0.36, 1.0, 0.36, C.stone, -0.85, 2.8, -0.6), box(0.48, 0.12, 0.48, C.stoneDark, -0.85, 3.36, -0.6)); // ống khói + nắp viền
    g.userData.smoke = new THREE.Vector3(-0.85, 3.5, -0.6);
    // bó củi xếp hình tháp trên gờ bệ đá sau lò (nằm gọn trong mép bệ, không chắn miệng lò phía trước)
    for (const [y, z] of [[0.09, -1.12], [0.09, -1.3], [0.09, -1.48], [0.245, -1.21], [0.245, -1.39], [0.4, -1.3]]) { const l = cyl(0.09, 0.09, 0.55, 6, C.trunk, 1.85, y + 0.3, z); l.rotation.z = Math.PI / 2; g.add(l); }
    return g;
  },
});

// ---------- Lễ hội ----------
export function makeFestival(blocked) {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) { const l = cyl(0.12, 0.12, 1.4, 6, C.trunk, 0, 0.2, 0); l.rotation.set(Math.PI / 2, i * Math.PI / 3, 0.3); g.add(l); }
  g.add(cyl(0.95, 1.0, 0.18, 10, C.stone, 0, 0.09, 0));
  const flames = new THREE.Group();
  const fm = (c, i) => mat(c, { emissive: c, emissiveIntensity: i });
  flames.add(place(new THREE.Mesh(geo('fl1', () => new THREE.ConeGeometry(0.5, 1.3, 6)), fm('#ff8a2a', 1.2)), 0, 0.75, 0));
  flames.add(place(new THREE.Mesh(geo('fl2', () => new THREE.ConeGeometry(0.3, 0.9, 6)), fm('#ffd34a', 1.6)), 0.12, 0.65, 0.1));
  g.add(flames);
  const cols = ['#d94f3d', '#e5ac36', '#4f7fb3', '#8cc152', '#f28cb1'];
  const R = 4.6, poles = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R;
    const ok = !blocked(x, z);
    poles.push({ x, z, ok });
    if (ok) g.add(box(0.1, 2.6, 0.1, C.woodDark, x, 1.3, z));
  }
  for (let i = 0; i < 8; i++) {
    const a = poles[i], b = poles[(i + 1) % 8];
    if (!a.ok || !b.ok) continue;
    for (let k = 1; k < 8; k++) {
      const t = k / 8, sag = Math.sin(t * Math.PI) * 0.35;
      const f = cone(0.13, 0.28, 3, cols[(i + k) % 5], a.x + (b.x - a.x) * t, 2.35 - sag, a.z + (b.z - a.z) * t);
      f.rotation.x = Math.PI; f.castShadow = false; g.add(f);
    }
  }
  g.userData.flames = flames;
  return g;
}

// ---------- Tùy biến nhà ----------
export const ROOF_COLORS = ['#c9493b', '#4f7fb3', '#e5ac36', '#5e9a52', '#8a5aa8', '#7a4a3a', '#e07a5f'];
export const PORCH = ['Không', 'Chậu hoa', 'Hàng rào', 'Đèn & ghế'];
// dx: tâm cửa theo trục x (cửa Nhà Gỗ lệch phải) để lối vào giữa hàng rào / ghế luôn trùng cửa
export function makePorch(i, size, dx = 0) {
  const g = new THREE.Group(), z = size - 0.45, w = size - 0.4;
  if (i === 1) {
    for (const x of [-w + 0.3, w - 0.3]) {
      g.add(cyl(0.22, 0.17, 0.3, 8, '#c07a4a', x, 0.15, z), ball(0.2, 0, '#5e9a40', x, 0.4, z));
      ['#f28cb1', '#ffd166', '#c39bd3'].forEach((c, k) => g.add(ball(0.08, 0, c, x + (k - 1) * 0.12, 0.55, z + 0.05)));
    }
  } else if (i === 2) {
    for (let x = -w; x <= w + 0.01; x += w / 3) if (Math.abs(x - dx) > 0.6) g.add(box(0.08, 0.45, 0.08, '#f7f4ec', x, 0.22, z));
    const sl = Math.round((dx - 0.6 + w) * 100) / 100, sr = Math.round((w - dx - 0.6) * 100) / 100;
    if (sl > 0.05) g.add(box(sl, 0.05, 0.05, '#f7f4ec', dx - 0.6 - sl / 2, 0.32, z));
    if (sr > 0.05) g.add(box(sr, 0.05, 0.05, '#f7f4ec', dx + 0.6 + sr / 2, 0.32, z));
  } else if (i === 3) {
    const s = dx > 0 ? -1 : 1; // cửa lệch phải: đổi đèn và ghế sang hai bên để ghế không chắn lối vào
    g.add(cyl(0.05, 0.06, 1.3, 6, C.woodDark, s * (-w + 0.2), 0.65, z), place(new THREE.Mesh(geo('lamp', () => new THREE.BoxGeometry(0.26, 0.34, 0.26)), lampMat()), s * (-w + 0.2), 1.4, z));
    g.add(box(0.9, 0.08, 0.3, C.woodLight, s * (w - 0.6), 0.35, z), box(0.06, 0.35, 0.06, C.woodDark, s * (w - 0.95), 0.17, z), box(0.06, 0.35, 0.06, C.woodDark, s * (w - 0.25), 0.17, z));
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------- Cáo ----------
export function makeFox() {
  const g = new THREE.Group(), o = '#d9772b';
  g.add(box(0.36, 0.32, 0.8, o, 0, 0.45, 0), box(0.22, 0.14, 0.5, '#f7f4ec', 0, 0.32, 0.05));
  const head = new THREE.Group(); head.position.set(0, 0.62, 0.48);
  head.add(box(0.3, 0.26, 0.3, o), box(0.14, 0.12, 0.22, o, 0, -0.04, 0.2), box(0.06, 0.06, 0.06, '#3a2a1e', 0, -0.02, 0.32));
  head.add(cone(0.07, 0.16, 4, o, -0.09, 0.2, -0.03), cone(0.07, 0.16, 4, o, 0.09, 0.2, -0.03));
  const tail = new THREE.Group(); tail.position.set(0, 0.5, -0.4);
  const t1 = box(0.18, 0.18, 0.55, o, 0, 0.05, -0.25); t1.rotation.x = 0.4;
  tail.add(t1, box(0.16, 0.16, 0.18, '#f7f4ec', 0, 0.16, -0.5));
  g.add(head, tail);
  const legs = [];
  for (const [x, z] of [[-0.11, -0.28], [0.11, -0.28], [-0.11, 0.28], [0.11, 0.28]]) { const l = box(0.08, 0.3, 0.08, '#3a2a1e', x, 0.15, z); legs.push(l); g.add(l); }
  g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  g.userData = { tail, legs };
  return g;
}

// ---------- Chòi câu cá và vườn cây ăn trái ----------
Object.assign(B, {
  fishhut() {
    const g = new THREE.Group();
    for (const [x, z] of [[-1.1, -1.0], [1.1, -1.0], [-1.1, 0.9], [1.1, 0.9]]) g.add(box(0.14, 0.5, 0.14, C.woodDark, x, 0.25, z));
    g.add(box(2.6, 0.12, 2.3, C.wood, 0, 0.55, -0.05), box(2.2, 1.3, 1.6, '#b98a5a', 0, 1.25, -0.35));
    const rf = roof(2.6, 1.0, 2.0, '#4f7fb3', 0, 1.9, -0.35); g.userData.roof = rf; g.add(rf);
    g.add(box(0.6, 0.9, 0.08, C.door, -0.4, 1.05, 0.46), cyl(0.25, 0.25, 0.55, 8, C.wood, 0.85, 0.88, 0.75));
    g.add(box(0.06, 1.3, 0.06, C.woodDark, -1.5, 0.65, 1.3), box(0.06, 1.3, 0.06, C.woodDark, 0.2, 0.65, 1.6), box(1.8, 0.05, 0.05, C.woodDark, -0.65, 1.25, 1.45));
    for (let i = 0; i < 3; i++) { const f = ball(0.13, 0, '#9fb7c4', -1.2 + i * 0.5, 1.05, 1.4 + i * 0.07); f.scale.set(0.6, 1.5, 0.4); g.add(f); }
    const net = box(1.0, 0.04, 0.8, '#c9b48a', 1.2, 0.08, 1.5); net.rotation.y = 0.4; g.add(net);
    return g;
  },
  orchard() {
    const g = new THREE.Group();
    g.add(box(5.6, 0.06, 5.6, '#78ab45', 0, 0.03, 0));
    const trees = [];
    for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
      const t = new THREE.Group(); t.position.set(x, 0, z);
      t.add(cyl(0.12, 0.18, 1.2, 6, C.trunk, 0, 0.6, 0));
      const canopy = ball(0.95, 1, '#5fa344', 0, 1.65, 0); canopy.scale.set(1, 0.85, 1);
      const fruits = [], blossoms = [];
      for (let k = 0; k < 7; k++) {
        const a = k / 7 * Math.PI * 2, y = 1.45 + (k % 3) * 0.28;
        fruits.push(ball(0.13, 0, '#d94f3d', Math.cos(a) * 0.82, y, Math.sin(a) * 0.82));
        blossoms.push(ball(0.11, 0, '#f6c3d5', Math.cos(a + 0.4) * 0.86, y + 0.12, Math.sin(a + 0.4) * 0.86));
      }
      t.add(canopy, ...fruits, ...blossoms);
      g.add(t); trees.push({ canopy, fruits, blossoms });
    }
    g.add(box(0.6, 0.35, 0.45, C.woodLight, 0, 0.18, 2.3), ball(0.1, 0, '#d94f3d', -0.1, 0.4, 2.3), ball(0.1, 0, '#e8b23a', 0.12, 0.4, 2.28));
    for (let k = 0; k <= 8; k++) { const p = -2.8 + k * 0.7; g.add(box(0.08, 0.35, 0.08, C.wood, p, 0.17, -2.8), box(0.08, 0.35, 0.08, C.wood, -2.8, 0.17, p), box(0.08, 0.35, 0.08, C.wood, 2.8, 0.17, p)); }
    g.userData.trees = trees;
    return g;
  },
});

// ---------- Thú cưng ----------
export function makePet(type) {
  const g = new THREE.Group();
  const dog = type === 'dog';
  const c = dog ? ['#c98a4b', '#a8733f', '#3a2a1e'][Math.floor(Math.random() * 3)] : ['#e8a25a', '#8f8e88', '#3d3430', '#f4f1ea'][Math.floor(Math.random() * 4)];
  const s = dog ? 1 : 0.75;
  g.add(box(0.28 * s, 0.26 * s, 0.6 * s, c, 0, 0.34 * s, 0));
  const head = new THREE.Group(); head.position.set(0, 0.55 * s, 0.34 * s);
  head.add(box(0.28 * s, 0.26 * s, 0.26 * s, c));
  if (dog) head.add(box(0.14, 0.12, 0.16, c, 0, -0.05, 0.18), box(0.06, 0.06, 0.04, '#3a2a1e', 0, -0.02, 0.27), box(0.08, 0.16, 0.05, '#5b4a3a', -0.15, 0.02, -0.02), box(0.08, 0.16, 0.05, '#5b4a3a', 0.15, 0.02, -0.02));
  else head.add(cone(0.06, 0.12, 4, c, -0.07, 0.15, 0), cone(0.06, 0.12, 4, c, 0.07, 0.15, 0), box(0.04, 0.03, 0.02, '#e8d24a', -0.05, 0.02, 0.1), box(0.04, 0.03, 0.02, '#e8d24a', 0.05, 0.02, 0.1));
  const tail = new THREE.Group(); tail.position.set(0, 0.42 * s, -0.3 * s);
  const t = box(0.06, 0.06, dog ? 0.3 : 0.4, c, 0, dog ? 0.05 : 0.15, -0.12); t.rotation.x = dog ? 0.6 : 1.1; tail.add(t);
  const legs = [];
  for (const [x, z] of [[-0.09, -0.2], [0.09, -0.2], [-0.09, 0.2], [0.09, 0.2]]) { const l = box(0.07 * s + 0.01, 0.22 * s, 0.07 * s + 0.01, c, x * s, 0.11 * s, z * s); legs.push(l); g.add(l); }
  g.add(head, tail);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData.parts = { head, tail, legs };
  return g;
}

// ---------- Trường học ----------
Object.assign(B, {
  school() {
    const g = new THREE.Group();
    g.add(box(3.4, 0.3, 2.6, C.stone, 0, 0.15, -0.4), box(3.1, 1.9, 2.2, '#f2d9a6', 0, 1.25, -0.4));
    const rf = roof(3.6, 1.4, 2.8, '#4f7fb3', 0, 2.2, -0.4); g.userData.roof = rf; g.add(rf);
    g.add(box(0.7, 1.1, 0.08, C.door, 0, 0.85, 0.72));
    win(g, -1.0, 1.35, 0.72); win(g, 1.0, 1.35, 0.72);
    g.add(box(0.7, 0.8, 0.7, '#f2d9a6', 0, 3.5, -0.4));
    const tr = cone(0.6, 0.7, 4, '#4f7fb3', 0, 4.25, -0.4); tr.rotation.y = Math.PI / 4; g.add(tr);
    g.add(ball(0.16, 0, '#d9a93a', 0, 3.45, -0.02));
    g.add(box(1.2, 0.8, 0.06, '#2f4a3a', 1.2, 0.8, 1.55), box(0.06, 1.0, 0.06, C.woodDark, 0.65, 0.5, 1.55), box(0.06, 1.0, 0.06, C.woodDark, 1.75, 0.5, 1.55));
    for (let i = 0; i < 3; i++) g.add(box(0.45, 0.25, 0.3, C.woodLight, -1.4 + i * 0.55, 0.13, 1.5));
    return g;
  },
});

// ---------- Người tuyết, thuyền, bến thuyền ----------
export function makeSnowman() {
  const g = new THREE.Group(), w = '#f6f9fc';
  g.add(ball(0.55, 1, w, 0, 0.5, 0), ball(0.4, 1, w, 0, 1.25, 0), ball(0.28, 1, w, 0, 1.8, 0));
  g.add(cone(0.06, 0.3, 6, '#f0a03c', 0, 1.8, 0.35).rotateX(Math.PI / 2));
  g.add(box(0.05, 0.05, 0.03, '#3a2a1e', -0.09, 1.88, 0.25), box(0.05, 0.05, 0.03, '#3a2a1e', 0.09, 1.88, 0.25));
  g.add(cyl(0.3, 0.3, 0.04, 10, '#3a2a1e', 0, 2.03, 0), cyl(0.2, 0.22, 0.3, 10, '#3a2a1e', 0, 2.2, 0));
  g.add(cyl(0.38, 0.38, 0.1, 10, '#c9493b', 0, 1.55, 0));
  for (const s of [-1, 1]) { const a = box(0.04, 0.6, 0.04, C.trunk, s * 0.55, 1.35, 0); a.rotation.z = s * 0.9; g.add(a); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
export function makeBoat() {
  const g = new THREE.Group();
  const hull = box(1.2, 0.45, 3.0, '#8a5a33', 0, 0.12, 0); g.add(hull);
  g.add(box(1.0, 0.1, 2.6, C.woodLight, 0, 0.36, 0), cone(0.6, 0.9, 4, '#8a5a33', 0, 0.12, 1.85).rotateX(Math.PI / 2));
  g.add(box(0.7, 0.5, 0.8, '#f3e4c3', 0, 0.65, -0.8), box(0.85, 0.08, 0.95, '#c9493b', 0, 0.94, -0.8));
  g.add(box(0.4, 0.35, 0.4, C.woodLight, -0.2, 0.58, 0.6), box(0.35, 0.3, 0.35, C.wood, 0.25, 0.55, 0.9), ball(0.12, 0, '#f0a03c', -0.2, 0.82, 0.6));
  const sail = new THREE.Group(); sail.position.set(0, 0.4, 0.2);
  sail.add(cyl(0.04, 0.05, 2.4, 6, C.woodDark, 0, 1.2, 0), box(0.04, 1.5, 1.0, '#f7f4ec', 0, 1.35, -0.5));
  g.add(sail);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData.sail = sail;
  return g;
}
Object.assign(B, {
  dock() {
    const g = new THREE.Group();
    g.add(box(3.6, 0.12, 2.2, C.wood, 0, 0.35, -0.6), box(1.1, 0.1, 3.2, C.wood, 0, 0.33, -3.2));
    for (const z of [-2.6, -3.6, -4.6]) for (const x of [-0.5, 0.5]) g.add(cyl(0.07, 0.07, 1.0, 6, C.woodDark, x, 0, z));
    for (const [x, z] of [[-1.6, -1.6], [0, -1.6], [1.6, -1.6], [-1.6, 0.4], [1.6, 0.4]]) g.add(cyl(0.09, 0.09, 0.9, 6, C.woodDark, x, 0.1, z));
    for (let i = 0; i < 6; i++) g.add(box(0.55, 0.04, 2.2, i % 2 ? C.woodLight : C.wood, -1.5 + i * 0.6, 0.42, -0.6));
    g.add(box(0.5, 0.5, 0.5, C.woodLight, 1.2, 0.69, 0.9), box(0.45, 0.45, 0.45, C.wood, 0.7, 0.66, 1.2), cyl(0.25, 0.25, 0.45, 8, C.wood, -1.2, 0.66, 1.1));
    g.add(cyl(0.22, 0.22, 0.08, 10, '#c9b48a', -0.3, 0.48, -1.2), cyl(0.05, 0.06, 1.4, 6, C.woodDark, 1.6, 1.0, -1.6));
    g.add(place(new THREE.Mesh(geo('lamp', () => new THREE.BoxGeometry(0.26, 0.34, 0.26)), lampMat()), 1.6, 1.8, -1.6));
    return g;
  },
});

// ---------- Cầu gỗ và tháp canh ----------
export function makeBridge() {
  const br = new THREE.Group();
  const H = z => 0.22 + 0.45 * Math.cos(z / 3.5 * Math.PI / 2); // vòm cong nhẹ
  const seg = (x0, y0, z0, x1, y1, z1, w, h, c) => { const m = box(w, h, Math.hypot(z1 - z0, y1 - y0), c, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.rotation.x = -Math.atan2(y1 - y0, z1 - z0); br.add(m); };
  // Ván cầu xen màu, mép ván hơi so le cho tự nhiên
  for (let k = -9; k <= 9; k++) {
    const z = k * 0.36, y = H(z);
    const p = box(1.8 + ((k * 7) % 3) * 0.04, 0.1, 0.32, k % 2 ? C.wood : C.woodLight, ((k * 5) % 3 - 1) * 0.02, y, z);
    p.rotation.x = -Math.atan2(H(z + 0.1) - H(z - 0.1), 0.2); br.add(p);
  }
  // Dầm cong hai bên dưới ván
  for (const x of [-0.84, 0.84]) for (let k = -9; k < 9; k++) seg(x, H(k * 0.36) - 0.12, k * 0.36, x, H((k + 1) * 0.36) - 0.12, (k + 1) * 0.36, 0.14, 0.18, C.woodDark);
  // Trụ cầu cắm xuống nước ở hai đầu và giữa nhịp
  for (const z of [-3.1, -1.2, 1.2, 3.1]) for (const x of [-0.84, 0.84]) br.add(cyl(0.11, 0.13, H(z) + 0.7, 7, C.woodDark, x, (H(z) - 0.7) / 2, z));
  // Lan can: cột mỗi 2 ván, tay vịn trên + thanh giữa; cột đầu cầu to có mũ
  for (const x of [-0.92, 0.92]) {
    for (let k = -8; k <= 8; k += 2) { const z = k * 0.36, end = Math.abs(k) === 8; br.add(box(end ? 0.16 : 0.09, end ? 0.85 : 0.68, end ? 0.16 : 0.09, C.woodDark, x, H(z) + (end ? 0.42 : 0.34), z)); if (end) br.add(cone(0.14, 0.14, 4, C.woodDark, x, H(z) + 0.92, z)); }
    for (let k = -8; k < 8; k += 2) {
      const z0 = k * 0.36, z1 = (k + 2) * 0.36;
      seg(x, H(z0) + 0.66, z0, x, H(z1) + 0.66, z1, 0.08, 0.07, C.woodLight);
      seg(x, H(z0) + 0.36, z0, x, H(z1) + 0.36, z1, 0.05, 0.05, C.wood);
    }
  }
  br.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return br;
}
Object.assign(B, {
  bridge() { return makeBridge(); },
  tower() {
    const g = new THREE.Group();
    for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) { const l = box(0.16, 5.0, 0.16, C.woodDark, x * 0.9, 2.5, z * 0.9); g.add(l); }
    for (const y of [1.2, 2.6]) { const a = box(1.4, 0.08, 0.08, C.wood, 0, y, 0.63); a.rotation.z = 0.5; const b = box(1.4, 0.08, 0.08, C.wood, 0, y, -0.63); b.rotation.z = -0.5; g.add(a, b); }
    g.add(box(1.9, 0.14, 1.9, C.wood, 0, 4.4, 0));
    for (const [x, z, w, d] of [[0, 0.9, 1.9, 0.08], [0, -0.9, 1.9, 0.08], [0.9, 0, 0.08, 1.9], [-0.9, 0, 0.08, 1.9]]) g.add(box(w, 0.5, d, C.woodLight, x, 4.72, z));
    for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) g.add(box(0.1, 1.3, 0.1, C.woodDark, x, 5.1, z));
    const r = cone(1.5, 1.1, 4, C.roofRed, 0, 6.3, 0); r.rotation.y = Math.PI / 4; g.add(r);
    g.add(cyl(0.03, 0.03, 1.0, 4, C.woodDark, 0, 7.3, 0), box(0.5, 0.3, 0.03, '#e5ac36', 0.26, 7.6, 0));
    for (let i = 0; i < 9; i++) g.add(box(0.5, 0.06, 0.06, C.woodLight, 0, 0.4 + i * 0.45, 0.75));
    g.add(cyl(0.08, 0.1, 0.35, 8, '#b0b4b8', 0.4, 5.15, 0.4).rotateZ(1.2));
    return g;
  },
});

// ---------- Cối xay nước ----------
Object.assign(B, {
  watermill() {
    const g = new THREE.Group();
    g.add(box(3.0, 0.3, 2.6, C.stone, 0, 0.15, 0.3), box(2.6, 1.9, 2.2, '#e9d6ad', 0, 1.25, 0.3));
    const rf = roof(3.0, 1.3, 2.6, '#7a4a3a', 0, 2.2, 0.3); g.userData.roof = rf; g.add(rf);
    g.userData.roofParts = [{ m: rf, shade: 1 }, ...roofRibs(g, 3.0, 1.3, 2.6, '#7a4a3a', 0, 2.2, 0.3, 5)];
    cornerPosts(g, -1.3, 1.3, -0.8, 1.4, 0.3, 1.9);
    g.add(box(0.65, 1.0, 0.08, C.door, 0.5, 0.8, 1.42)); win(g, -0.6, 1.4, 1.42);
    win(g, 1.31, 1.45, 0.45, Math.PI / 2); // cửa sổ hông phát sáng ấm (dùng chung vật liệu cửa sổ)
    // Bánh xe nằm song song tường sau (mặt sau quay ra sông): nhóm ngoài xoay 90° để trục bánh (trục x của nhóm trong)
    // cắm thẳng vào tường; game.js vẫn quay userData.wheel.rotation.x như cũ. Mép trong bánh cách bệ đá (z −1,0) ~0,1.
    const wo = new THREE.Group(); wo.position.set(0, 1.1, -1.55); wo.rotation.y = Math.PI / 2; g.add(wo);
    g.add(box(0.36, 0.36, 0.12, C.timber, 0, 1.1, -0.84)); // gối đỡ trục trên tường
    const wheel = new THREE.Group();
    for (const x of [-0.35, 0.35]) { const r = new THREE.Mesh(geo('wrim', () => new THREE.TorusGeometry(1.05, 0.07, 6, 18)), mat(C.woodDark)); r.rotation.y = Math.PI / 2; r.position.x = x; wheel.add(r); }
    for (let i = 0; i < 8; i++) { const sp = new THREE.Group(); sp.rotation.x = i * Math.PI / 4; sp.add(box(0.75, 0.06, 0.06, C.wood, 0, 0, 0), box(0.06, 2.05, 0.06, C.woodLight, 0, 0, 0), box(0.72, 0.28, 0.05, C.wood, 0, 1.0, 0)); wheel.add(sp); }
    wheel.add(cyl(0.12, 0.12, 0.9, 8, C.woodDark).rotateZ(Math.PI / 2));
    wheel.add(place(cyl(0.1, 0.1, 0.72, 8, C.woodDark).rotateZ(Math.PI / 2), -0.38, 0, 0)); // trục gỗ nối tâm bánh vào tường nhà
    wo.add(wheel);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData.wheel = wheel;
    return g;
  },
});

// ---------- Trang phục tùy chọn ----------
export const SHIRTS = ['#c9493b', '#4f7fb3', '#5e9a52', '#e5ac36', '#8a5aa8', '#f2b6a6', '#f3efe6', '#3d3430'];
export const HATS = { job: 'Theo nghề', straw: 'Mũ rơm', beanie: 'Mũ len', felt: 'Mũ phớt', bucket: 'Mũ tai bèo', chef: 'Mũ đầu bếp', flower: 'Vòng hoa', none: 'Không đội' };
export function makeHat(style) {
  const map = { straw: 'farm', beanie: 'wood', felt: 'idle', bucket: 'fish', chef: 'bake' };
  if (map[style]) return hat(map[style]);
  const h = new THREE.Group();
  if (style === 'flower') ['#f28cb1', '#ffd166', '#c39bd3', '#ffffff', '#ff8a65', '#9ad0f5'].forEach((c, i) => {
    const a = i / 6 * Math.PI * 2; h.add(ball(0.07, 0, c, Math.cos(a) * 0.2, -0.02, Math.sin(a) * 0.2));
  });
  return h;
}
export function applyOutfit(g, outfit) {
  if (!outfit) return;
  const p = g.userData.parts;
  if (outfit.shirt) p.shirt.color.set(outfit.shirt);
  if (outfit.hat && outfit.hat !== 'job') { p.hatG.clear(); p.hatG.add(makeHat(outfit.hat)); }
}

// ---------- Cừu (chuồng cừu) ----------
export function makeSheep() {
  const g = new THREE.Group();
  const body = ball(0.42, 0, '#f4f1ea', 0, 0.55, 0); body.scale.set(1, 0.85, 1.3);
  const head = new THREE.Group(); head.position.set(0, 0.64, 0.52);
  head.add(box(0.24, 0.26, 0.3, '#3d3430', 0, 0, 0.06), ball(0.13, 0, '#fbfaf5', 0, 0.16, -0.03));
  g.add(body, ball(0.28, 0, '#fbfaf5', 0, 0.78, -0.08), head);
  for (const [x, z] of [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.3], [0.2, 0.3]]) g.add(box(0.08, 0.34, 0.08, '#3d3430', x, 0.17, z));
  g.userData.head = head;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------- Công trình sản xuất & trang trí mới ----------
Object.assign(B, {
  // Chuồng Cừu: lán nhỏ + bãi cỏ rào quanh, cừu đi lại bên trong (game thêm cừu)
  sheepfold() {
    const g = new THREE.Group();
    g.add(box(3.8, 0.06, 3.8, '#9ccc63', 0, 0.03, 0));
    g.add(box(1.8, 1.0, 1.2, '#b9845a', -0.8, 0.55, -1.2), roof(2.1, 0.75, 1.5, C.roofGreen, -0.8, 1.05, -1.2));
    g.add(box(0.5, 0.7, 0.06, C.door, -0.8, 0.4, -0.58));
    g.add(box(0.9, 0.5, 0.5, '#e8c66a', 1.1, 0.25, -1.3), box(0.9, 0.08, 0.5, '#d8b250', 1.1, 0.52, -1.3));
    g.add(box(0.7, 0.25, 0.35, C.wood, 1.2, 0.13, 0.9), box(0.6, 0.04, 0.26, '#5aa0c8', 1.2, 0.27, 0.9));
    pen(g, 1.9, 0.5);
    return g;
  },
  // Xưởng Chế Biến: gian xưởng có máy ép, thùng gỗ, quầy chai và ống khói bếp
  juicer() {
    const g = new THREE.Group();
    g.add(box(3.4, 0.25, 3.0, C.stone, 0, 0.12, 0), box(2.4, 1.6, 2.2, '#f3e2c4', -0.4, 1.05, -0.2));
    const rf = roof(2.8, 1.2, 2.6, '#c0583f', -0.4, 1.85, -0.2); g.userData.roof = rf;
    g.add(box(2.5, 0.12, 2.3, C.timber, -0.4, 1.83, -0.2), rf);
    cornerPosts(g, -1.6, 0.8, -1.3, 0.9, 0.25, 1.6);
    g.add(box(0.76, 1.08, 0.06, C.timber, -0.8, 0.79, 0.91), box(0.9, 0.1, 0.12, C.timber, -0.8, 1.3, 0.94)); // khung cửa + lanh tô
    g.add(box(0.6, 1.0, 0.08, C.door, -0.8, 0.75, 0.92));
    win(g, 0.1, 1.15, 0.92);
    // máy ép: trục vít trên thùng
    g.add(cyl(0.42, 0.42, 0.5, 10, C.wood, 1.25, 0.5, 0.6), cyl(0.38, 0.38, 0.05, 10, '#b03a5a', 1.25, 0.76, 0.6));
    // khung ép: hai trụ áp sát ngoài thành bể (mép trước / sau, bể chỉ cách tường 0,03 nên không đặt hai bên trái / phải)
    g.add(box(0.08, 1.0, 0.08, C.woodDark, 1.25, 0.75, 0.13), box(0.08, 1.0, 0.08, C.woodDark, 1.25, 0.75, 1.07), box(0.12, 0.1, 1.06, C.woodDark, 1.25, 1.25, 0.6));
    g.add(cyl(0.04, 0.04, 0.6, 6, '#9aa1a8', 1.25, 1.0, 0.6));
    for (const [x, z] of [[1.15, -1.22], [1.43, -0.74], [1.15, -0.26]]) g.add(cyl(0.22, 0.25, 0.45, 8, C.woodLight, x, 0.47, z), cyl(0.23, 0.23, 0.04, 8, C.woodDark, x, 0.6, z));
    for (let i = 0; i < 4; i++) g.add(cyl(0.06, 0.07, 0.22, 6, ['#e2343c', '#7a3fa8', '#f0a03c', '#e64c8c'][i], -1.3 + i * 0.22, 0.38, 1.25));
    g.add(box(1.1, 0.06, 0.4, C.woodLight, -0.97, 0.26, 1.25));
    g.add(box(1.0, 0.4, 0.06, C.woodLight, -0.4, 2.2, 0.98));
    g.add(ball(0.12, 0, '#e2343c', -0.55, 2.2, 1.02), ball(0.12, 0, '#7a3fa8', -0.25, 2.2, 1.02));
    // ống khói bếp: chỉ bốc khói khi đang chế biến (ambient.js)
    g.add(box(0.34, 0.95, 0.34, C.stone, -1.15, 2.48, -0.75), box(0.42, 0.1, 0.42, C.stoneDark, -1.15, 2.98, -0.75));
    g.userData.smoke = new THREE.Vector3(-1.15, 3.1, -0.75);
    return g;
  },
  // Hàng rào gỗ: cột giữa + 4 nhánh thanh ngang, game bật nhánh nối với hàng rào bên cạnh
  fence() {
    const g = new THREE.Group();
    g.add(box(0.16, 0.8, 0.16, C.wood, 0, 0.4, 0), box(0.2, 0.06, 0.2, C.woodDark, 0, 0.82, 0));
    const arm = (dx, dz) => {
      const a = new THREE.Group(), len = 1.0, horiz = dx !== 0;
      for (const y of [0.3, 0.6]) a.add(box(horiz ? len : 0.07, 0.08, horiz ? 0.07 : len, C.woodLight, dx * len / 2, y, dz * len / 2));
      a.add(box(0.12, 0.7, 0.12, C.wood, dx * 0.98, 0.35, dz * 0.98));
      g.add(a); return a;
    };
    g.userData.rails = { e: arm(1, 0), w: arm(-1, 0), n: arm(0, -1), s: arm(0, 1) };
    return g;
  },
  // Đèn đường: cột cao, chụp đèn sáng ban đêm
  streetlamp() {
    const g = new THREE.Group();
    g.add(cyl(0.16, 0.2, 0.2, 8, C.stoneDark, 0, 0.1, 0), cyl(0.06, 0.07, 2.3, 8, '#3d3a36', 0, 1.25, 0));
    g.add(place(new THREE.Mesh(geo('slamp', () => new THREE.CylinderGeometry(0.2, 0.14, 0.32, 8)), lampMat()), 0, 2.5, 0));
    g.add(cone(0.3, 0.22, 8, '#3d3a36', 0, 2.77, 0), ball(0.05, 0, '#3d3a36', 0, 2.92, 0));
    g.scale.setScalar(0.82); // cao ~1.8 lần dân làng
    return g;
  },
  // Bụi hoa: bụi lá tròn rải hoa
  bush() {
    const g = new THREE.Group();
    const cs = ['#f28cb1', '#ffd166', '#ffffff', '#c39bd3'];
    for (let i = 0; i < 5; i++) { const a = i * 1.26, r = i ? 0.38 : 0; const b = ball(0.42 - (i ? 0.08 : 0), 1, i % 2 ? '#5e9a40' : '#6fae4a', Math.cos(a) * r, 0.36, Math.sin(a) * r); b.scale.y = 0.85; g.add(b); }
    for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.2 + (i % 3) * 0.17; g.add(ball(0.07, 0, cs[i % 4], Math.cos(a) * r, 0.55 + (i % 2) * 0.12, Math.sin(a) * r)); }
    return g;
  },
  // Tiểu cảnh non bộ: hồ nhỏ, hòn non bộ, cây bonsai, đèn đá
  rockgarden() {
    const g = new THREE.Group();
    g.add(cyl(1.5, 1.6, 0.18, 12, C.stoneDark, 0, 0.09, 0), cyl(1.3, 1.3, 0.05, 14, '#5aa0c8', 0, 0.17, 0));
    const rock = (x, z, s, c) => { const r = ball(s, 0, c, x, s * 0.7, z); r.scale.y = 1.4; g.add(r); };
    rock(-0.3, -0.2, 0.42, C.stone); rock(0.15, -0.35, 0.3, '#a3a29b'); rock(-0.6, 0.15, 0.22, '#8f8e88');
    g.add(cyl(0.04, 0.06, 0.4, 5, C.trunk, -0.25, 1.15, -0.2), ball(0.2, 0, '#4f8f3a', -0.15, 1.38, -0.2), ball(0.14, 0, '#5e9a40', -0.38, 1.3, -0.15));
    g.add(box(0.22, 0.08, 0.22, C.stone, 0.95, 0.24, 0.75), box(0.12, 0.3, 0.12, C.stone, 0.95, 0.43, 0.75));
    g.add(place(new THREE.Mesh(geo('glamp', () => new THREE.BoxGeometry(0.2, 0.16, 0.2)), lampMat()), 0.95, 0.66, 0.75), cone(0.2, 0.14, 4, C.stone, 0.95, 0.8, 0.75));
    for (let i = 0; i < 3; i++) { const p = cyl(0.14, 0.14, 0.02, 8, '#6fae4a', 0.5 + i * 0.25, 0.2, 0.1 - i * 0.2); g.add(p); }
    g.add(ball(0.05, 0, '#f28cb1', 0.5, 0.24, 0.1));
    return g;
  },
  // Đèn Sao Băng: bệ đá, trụ gỗ, viên tinh thể sao phát sáng (vật liệu emissive dùng chung, không có đèn thật)
  starlamp() {
    const g = new THREE.Group();
    g.add(cyl(0.42, 0.5, 0.16, 8, C.stoneDark, 0, 0.08, 0), cyl(0.3, 0.36, 0.12, 8, C.stone, 0, 0.22, 0));
    g.add(cyl(0.06, 0.08, 1.0, 6, C.woodDark, 0, 0.78, 0));
    for (const a of [0, 2.09, 4.19]) { const arm = box(0.05, 0.05, 0.32, C.woodDark, Math.sin(a) * 0.14, 1.28, Math.cos(a) * 0.14); arm.rotation.y = a; arm.rotation.x = 0.6; g.add(arm); }
    const star = place(new THREE.Mesh(geo('shard', () => new THREE.OctahedronGeometry(0.24, 0)), shardMat(true)), 0, 1.55, 0);
    star.scale.set(0.9, 1.4, 0.9); g.add(star);
    g.add(place(new THREE.Mesh(geo('shard', () => new THREE.OctahedronGeometry(0.24, 0)), shardMat(false)), 0.3, 0.42, 0.18));
    g.children[g.children.length - 1].scale.setScalar(0.45);
    return g;
  },
  // Bù nhìn: đặt cạnh ruộng cho vui mắt
  scarecrow() {
    const g = new THREE.Group();
    g.add(box(0.08, 1.6, 0.08, C.woodDark, 0, 0.8, 0), box(1.1, 0.07, 0.07, C.woodDark, 0, 1.25, 0));
    g.add(box(0.5, 0.55, 0.28, '#7a9ac8', 0, 1.15, 0), box(0.62, 0.12, 0.12, '#e8c66a', 0, 1.27, 0.02));
    g.add(ball(0.2, 0, '#e8d6a8', 0, 1.6, 0), cyl(0.34, 0.34, 0.03, 10, '#c9a24a', 0, 1.74, 0), cone(0.18, 0.22, 8, '#d9b35a', 0, 1.86, 0));
    g.add(box(0.12, 0.1, 0.12, '#e8c66a', -0.58, 1.25, 0), box(0.12, 0.1, 0.12, '#e8c66a', 0.58, 1.25, 0));
    return g;
  },
  // Cổng hoa: vòm gỗ phủ dây hoa
  flowerarch() {
    const g = new THREE.Group();
    for (const x of [-0.85, 0.85]) g.add(box(0.12, 1.9, 0.12, C.woodLight, x, 0.95, 0));
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * i / 8, x = -Math.cos(a) * 0.85, y = 1.9 + Math.sin(a) * 0.45;
      g.add(ball(0.13, 0, i % 2 ? '#5e9a40' : '#6fae4a', x, y, 0), ball(0.07, 0, ['#f28cb1', '#ffffff', '#ffd166'][i % 3], x, y + 0.08, 0.08));
    }
    for (let i = 0; i < 6; i++) g.add(ball(0.1, 0, '#5e9a40', i % 2 ? 0.85 : -0.85, 0.4 + i * 0.25, 0.06), ball(0.06, 0, '#f28cb1', i % 2 ? 0.88 : -0.82, 0.5 + i * 0.25, 0.12));
    return g;
  },
});
