// Hạt thời tiết quanh vùng camera: mưa (vạch), tuyết và lá bay (điểm).
import * as THREE from 'three';

const N = 1400, SPAN = 40, TOP = 26;
const LEAF = ['#e0812f', '#d9603b', '#e8b23a', '#c9772b'].map(c => new THREE.Color(c));
const PETAL = ['#f6c3d5', '#f9d9e4', '#ffffff', '#f2a7c3'].map(c => new THREE.Color(c));

export class Weather {
  constructor(scene) {
    this.p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.p[i * 3] = (Math.random() - 0.5) * SPAN * 2; this.p[i * 3 + 1] = Math.random() * TOP; this.p[i * 3 + 2] = (Math.random() - 0.5) * SPAN * 2; }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#c3d6ea', transparent: true, opacity: 0, depthWrite: false }));
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3).fill(1), 3));
    this.flakes = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.45, vertexColors: true, transparent: true, opacity: 0, depthWrite: false }));
    this.rain.frustumCulled = this.flakes.frustumCulled = false;
    this.rain.visible = this.flakes.visible = false;
    scene.add(this.rain, this.flakes);
    this.mode = 'clear'; this.k = 0; this.t = 0; this.flakeMode = null;
  }
  setFlakeColors(mode) {
    if (this.flakeMode === mode) return;
    this.flakeMode = mode;
    const c = this.flakes.geometry.attributes.color;
    for (let i = 0; i < N; i++) {
      const col = mode === 'leaves' || mode === 'drift' ? LEAF[i % 4] : mode === 'petals' ? PETAL[i % 4] : new THREE.Color(1, 1, 1);
      c.setXYZ(i, col.r, col.g, col.b);
    }
    c.needsUpdate = true;
    this.flakes.material.size = mode === 'leaves' || mode === 'drift' ? 0.5 : mode === 'petals' ? 0.32 : 0.4;
  }
  update(dt, realDt, mode, center) {
    // Mưa bão: vẫn là chế độ mưa (không tắt/bật lại hạt), chỉ tăng dần độ nặng hạt và gió xiên
    const storm = mode === 'storm';
    if (storm) mode = 'rain';
    this.heavy = (this.heavy || 0) + ((storm ? 1 : 0) - (this.heavy || 0)) * Math.min(1, realDt * 0.6);
    const hv = this.heavy;
    this.t += dt;
    if (mode !== this.mode && this.k <= 0.01) this.mode = mode;
    const target = mode === this.mode && mode !== 'clear' ? 1 : 0;
    this.k += (target - this.k) * Math.min(1, realDt * 0.8);
    const m = this.mode, on = m !== 'clear' && this.k > 0.01;
    this.rain.visible = on && m === 'rain';
    this.flakes.visible = on && m !== 'rain';
    if (!on) return;
    const count = m === 'leaves' ? 260 : m === 'drift' ? 90 : m === 'petals' ? 220 : N; // drift: lá vàng rơi thưa ngày Thu trời quang
    const fall = m === 'rain' ? 28 + 14 * hv : m === 'snow' ? 2.2 : m === 'petals' ? 1.1 : 1.6, p = this.p;
    const gust = m === 'rain' ? hv * (7 + Math.sin(this.t * 0.8) * 2.5) : 0; // gió bão đẩy hạt mưa xiên ngang
    for (let i = 0; i < count; i++) {
      const j = i * 3;
      p[j + 1] -= fall * dt;
      if (gust) { p[j] += gust * dt; if (p[j] > SPAN) p[j] -= SPAN * 2; }
      if (m !== 'rain') { p[j] += Math.sin(this.t * 0.9 + i) * (m === 'leaves' || m === 'drift' || m === 'petals' ? 1.4 : 0.5) * dt + (m === 'leaves' || m === 'drift' || m === 'petals' ? 0.8 * dt : 0); p[j + 2] += Math.cos(this.t * 0.7 + i * 1.3) * 0.4 * dt; }
      if (p[j + 1] < 0) { p[j + 1] += TOP; p[j] = (Math.random() - 0.5) * SPAN * 2; p[j + 2] = (Math.random() - 0.5) * SPAN * 2; }
    }
    const cx = center.x, cz = center.z;
    if (m === 'rain') {
      this.rain.material.opacity = (0.5 + 0.28 * hv) * this.k;
      const a = this.rain.geometry.attributes.position.array, sl = 0.12 - 0.75 * hv, len = 0.9 + 0.5 * hv;
      for (let i = 0; i < N; i++) {
        const j = i * 3, o = i * 6, x = cx + p[j], y = p[j + 1], z = cz + p[j + 2];
        a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = x + sl; a[o + 4] = y + len; a[o + 5] = z;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    } else {
      this.setFlakeColors(m);
      this.flakes.material.opacity = 0.9 * this.k;
      this.flakes.geometry.setDrawRange(0, count);
      const a = this.flakes.geometry.attributes.position.array;
      for (let i = 0; i < count; i++) { const j = i * 3; a[j] = cx + p[j]; a[j + 1] = p[j + 1]; a[j + 2] = cz + p[j + 2]; }
      this.flakes.geometry.attributes.position.needsUpdate = true;
    }
  }
}
