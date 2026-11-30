// Bể hạt hiệu ứng dùng chung, tối đa 30 hạt: khói ống khói, tia lửa trại, hạt đất / hạt vàng khi gieo và thu hoạch.
// Mỗi loại là một InstancedMesh cấp phát sẵn (1 lệnh vẽ cho mỗi loại đang có hạt).
// Không tạo hay xoá Mesh / Geometry / Material trong lúc chơi, kể cả khi vuốt thu hoạch liên tục.
import * as THREE from 'three';

export const MAX_PARTICLES = 30;
// Ưu tiên khi bể đầy: hạt đất / vàng (phản hồi thao tác của người chơi) > tia lửa > khói
const PRIO = { smoke: 0, spark: 1, wchip: 1, schip: 1, soil: 2, gold: 2 }; // vụn gỗ / đá: trên khói, dưới hạt đất khi người chơi vuốt ruộng

export class Particles {
  constructor(scene) {
    const flat = o => new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9, ...o });
    const make = (geo, mat) => {
      const m = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
      m.count = 0; m.visible = false;
      m.castShadow = m.receiveShadow = false;
      m.frustumCulled = false; // hạt bay khắp làng, vị trí đổi mỗi khung hình: hộp bao cố định sẽ cắt nhầm
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      return m;
    };
    this.mesh = {
      smoke: make(new THREE.IcosahedronGeometry(0.3, 0), flat({ color: '#f1ede4', roughness: 1, transparent: true, opacity: 0.6, depthWrite: false })),
      spark: make(new THREE.OctahedronGeometry(0.06, 0), flat({ color: '#ffb347', emissive: '#ff8a1e', emissiveIntensity: 2.4 })),
      soil: make(new THREE.IcosahedronGeometry(0.05, 0), flat({ color: '#7a5233' })),
      gold: make(new THREE.IcosahedronGeometry(0.05, 0), flat({ color: '#ffe08a', emissive: '#ffc93a', emissiveIntensity: 1.6 })),
      wchip: make(new THREE.BoxGeometry(0.09, 0.04, 0.06), flat({ color: '#c08a50' })), // vụn gỗ
      schip: make(new THREE.TetrahedronGeometry(0.06, 0), flat({ color: '#a19d94' })), // vụn đá
    };
    this.p = Array.from({ length: MAX_PARTICLES }, () => ({ on: false, type: 'smoke', t: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, born: 0 }));
    this.m4 = new THREE.Matrix4(); this.clock = 0; this.n = {}; this.live = 0;
  }
  // Lấy một ô trống; bể đầy thì thay hạt cũ nhất có độ ưu tiên không cao hơn. Không có thì bỏ qua.
  slot(type) {
    let free = null, old = null;
    for (const q of this.p) {
      if (!q.on) { free = q; break; }
      if (PRIO[q.type] <= PRIO[type] && (!old || q.born < old.born)) old = q;
    }
    const q = free || old;
    if (q) { q.on = true; q.type = type; q.t = 0; q.born = this.clock; }
    return q;
  }
  smoke(x, y, z) {
    const q = this.slot('smoke'); if (!q) return;
    q.life = 4; q.x = x; q.y = y; q.z = z; q.vx = 0.18; q.vy = 0.55; q.vz = 0; q.s = 0.5;
  }
  spark(x, y, z) {
    const q = this.slot('spark'); if (!q) return;
    const a = Math.random() * 6.28, r = Math.random() * 0.35;
    q.life = 0.8 + Math.random() * 0.7; q.x = x + Math.cos(a) * r; q.y = y; q.z = z + Math.sin(a) * r;
    q.vx = (Math.random() - 0.5) * 0.5; q.vy = 1.3 + Math.random() * 1.1; q.vz = (Math.random() - 0.5) * 0.5; q.s = 0.7 + Math.random() * 0.6;
  }
  // Hạt đất (gieo) hoặc hạt vàng (Bội thu) bật lên rồi rơi xuống
  bits(x, y, z, gold, n) {
    for (let k = 0; k < n; k++) {
      const q = this.slot(gold ? 'gold' : 'soil'); if (!q) return;
      const a = Math.random() * 6.28, sp = 0.8 + Math.random() * 1.2;
      q.life = 0.6; q.x = x; q.y = y; q.z = z; q.vx = Math.cos(a) * sp; q.vy = 2 + Math.random() * 1.6; q.vz = Math.sin(a) * sp; q.s = 0.6 + Math.random() * 0.6;
    }
  }
  // Vụn gỗ / đá bật ra khi rìu, cuốc chạm (2–3 hạt)
  chips(x, y, z, stone, n = 3) {
    for (let k = 0; k < n; k++) {
      const q = this.slot(stone ? 'schip' : 'wchip'); if (!q) return;
      const a = Math.random() * 6.28, sp = 1 + Math.random() * 1.4;
      q.life = 0.55; q.x = x; q.y = y; q.z = z; q.vx = Math.cos(a) * sp; q.vy = 2.2 + Math.random() * 1.5; q.vz = Math.sin(a) * sp; q.s = 0.8 + Math.random() * 0.5;
    }
  }
  update(dt) {
    this.clock += dt;
    const n = this.n; n.smoke = n.spark = n.soil = n.gold = n.wchip = n.schip = 0;
    let live = 0;
    for (const q of this.p) {
      if (!q.on) continue;
      q.t += dt;
      if (q.t >= q.life) { q.on = false; continue; }
      let s = q.s;
      if (q.type === 'smoke') {
        q.x += q.vx * dt; q.y += q.vy * dt;
        const k = q.t / q.life; s = (q.s + k * 1.2) * (k > 0.7 ? (1 - k) / 0.3 : 1); // nở dần rồi tan
      } else if (q.type === 'spark') {
        q.vx += Math.sin(q.t * 9 + q.born) * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        s = q.s * (1 - q.t / q.life);
      } else {
        q.vy -= 9 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        if (q.y < 0.1) { q.on = false; continue; }
      }
      const M = this.mesh[q.type];
      this.m4.makeScale(s, s, s).setPosition(q.x, q.y, q.z);
      M.setMatrixAt(n[q.type]++, this.m4);
      live++;
    }
    for (const k in this.mesh) {
      const M = this.mesh[k], c = n[k];
      if (c || M.count) M.instanceMatrix.needsUpdate = true;
      M.count = c; M.visible = c > 0;
    }
    this.live = live;
  }
}
