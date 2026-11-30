// Đom đóm ban đêm: bể cố định 30 con, một InstancedMesh (1 lệnh vẽ), khối đa giác nhỏ phát sáng vàng xanh.
// Bay lượn chậm quanh bờ hồ, bụi cây, hoa dại, bồn hoa và luống hoa gần camera; hiện từ hoàng hôn tới gần sáng.
// Không đổ bóng, không thêm đèn thật: ở mức đồ họa Cao (PC) lớp tỏa sáng (bloom) làm đom đóm sáng dịu.
// Không tạo Mesh / Geometry / Material / biến mới trong vòng lặp: chỉ đổi ma trận của từng con.
import * as THREE from 'three';
import { POND, heightAt } from './world.js';

export const FIREFLY_N = 30;
const R = 34, R2 = R * R;

export class Fireflies {
  constructor(scene, world, game) {
    this.world = world; this.game = game;
    this.mat = new THREE.MeshStandardMaterial({ color: '#f4ffb0', emissive: '#d8ff5a', emissiveIntensity: 3.2, flatShading: true, roughness: 0.6 });
    const m = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07, 0), this.mat, FIREFLY_N);
    m.castShadow = m.receiveShadow = false;
    m.frustumCulled = false; // bay quanh camera, hộp bao cố định sẽ cắt nhầm
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = FIREFLY_N; m.visible = false;
    scene.add(m);
    this.mesh = m;
    // Mỗi con: điểm neo, pha bay, tuổi; điểm neo chọn lại khi hết vòng đời
    this.f = Array.from({ length: FIREFLY_N }, (_, i) => ({ ax: 0, az: 0, ay: 0.6, r: 1, ph: i * 2.39, sp: 0.5, t: 0, life: 0, s: 0 }));
    this.anchors = []; this.nAnchor = 0; this.scanT = 0; this.k = 0;
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.sc = new THREE.Vector3();
  }
  // Có nên hiện không: từ hoàng hôn tới gần bình minh (tắt dần 4h30–5h30), trời không mưa / bão / tuyết, không phải mùa Đông
  wanted(night, dusk) {
    const g = this.game, w = g.weather, h = g.hours();
    if (w === 'rain' || w === 'storm' || w === 'snow' || g.season() === 3) return 0;
    const dawn = h >= 4.5 && h < 12 ? Math.max(0, 5.5 - h) : 1; // buổi sáng: tắt trước khi trời rạng
    return Math.min(1, Math.max(0, night * 1.25 - 0.15) + (h >= 12 ? dusk * 0.5 : 0)) * Math.min(1, dawn);
  }
  // Điểm neo gần camera: bờ hồ, bụi cây, hoa dại, bồn hoa / luống hoa đã trồng (làm mới mỗi 2 giây, ghi đè mảng cũ)
  scan(cx, cz) {
    let n = 0;
    const A = this.anchors;
    const add = (x, z, r, y) => {
      const d = (x - cx) ** 2 + (z - cz) ** 2; if (d > R2) return;
      const a = A[n] || (A[n] = { x: 0, z: 0, r: 1, y: 0.6 }); a.x = x; a.z = z; a.r = r; a.y = y; n++; // y: độ cao so với mặt đất (cộng mặt đất lúc bay)
    };
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; add(POND.x + Math.cos(a) * (POND.r + 0.6), POND.z + Math.sin(a) * (POND.r + 0.6), 1.4, 0.7); }
    const deco = this.world.deco || {};
    for (const k of ['bush', 'flower']) { const L = deco[k] && deco[k].list; if (L) for (let i = 0; i < L.length && n < 120; i += 2) add(L[i][0], L[i][1], 0.9, 0.55); }
    for (const b of this.game.buildings) if (b.done && (b.type === 'flowers' || b.type === 'bush' || b.type === 'lantern')) add(b.x, b.z, 1.1, 0.7);
    for (const key of this.game.flowerTiles.keys()) { if (n >= 160) break; const c = key.indexOf(','); add(+key.slice(0, c) + 0.5, +key.slice(c + 1) + 0.5, 0.8, 0.5); }
    this.nAnchor = n;
  }
  respawn(o) {
    if (!this.nAnchor) { o.life = 0; return; }
    const a = this.anchors[Math.floor(Math.random() * this.nAnchor)];
    o.ax = a.x + (Math.random() - 0.5) * a.r; o.az = a.z + (Math.random() - 0.5) * a.r; o.ay = a.y + Math.random() * 0.6;
    o.r = 0.4 + Math.random() * a.r; o.sp = 0.35 + Math.random() * 0.4; o.t = 0; o.life = 6 + Math.random() * 8;
  }
  // camDist: khoảng cách camera; ở xa thì đom đóm to lên chút để vẫn thấy chấm sáng (tối đa x2,2)
  update(dt, night, dusk, center, camDist = 45) {
    const want = this.wanted(night, dusk);
    this.k += (want - this.k) * Math.min(1, dt * 0.6);
    const on = this.k > 0.02;
    this.mesh.visible = on;
    if (!on) return;
    this.scanT -= dt;
    if (this.scanT <= 0) { this.scanT = 2; this.scan(center.x, center.z); }
    const now = performance.now() * 0.001;
    this.mat.emissiveIntensity = 2.2 + 1.4 * this.k;
    for (let i = 0; i < FIREFLY_N; i++) {
      const o = this.f[i];
      o.t += dt;
      if (o.t >= o.life) this.respawn(o);
      // Bay lượn: vòng tròn chậm có nhiễu, nhấp nhô lên xuống; sáng / tắt dần theo nhịp riêng của từng con
      const a = o.ph + o.t * o.sp;
      this.v.set(o.ax + Math.cos(a) * o.r + Math.sin(a * 2.3 + o.ph) * 0.25, o.ay + Math.sin(a * 1.7) * 0.25, o.az + Math.sin(a * 0.9) * o.r);
      // Bám mặt đất ngay dưới chỗ đang bay (không theo điểm neo): bay sang dốc cao hơn cũng không sát / lún đất; trên mặt nước lấy mặt nước
      this.v.y += Math.max(heightAt(this.v.x, this.v.z), 0.05);
      const fade = o.life ? Math.min(1, o.t / 1.2, (o.life - o.t) / 1.2) : 0;
      const blink = 0.55 + 0.45 * Math.sin(now * 2.6 + o.ph * 3);
      const s = Math.max(0.001, fade * blink * this.k * Math.min(2.2, Math.max(1, camDist / 45)));
      this.m4.compose(this.v, this.q, this.sc.set(s, s, s));
      this.mesh.setMatrixAt(i, this.m4);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
