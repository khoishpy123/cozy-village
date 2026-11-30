// Bản đồ nhỏ: công trình, dân làng, đá, vùng camera đang nhìn. Bấm để di chuyển camera.
import * as THREE from 'three';
import { FLAT_R, POND, fbm, RIVER, BRIDGE, ZONES, inZone } from './world.js';

const R = 125, S = 170;
const COL = {
  townhall: '#e5ac36', house: '#c9493b', farm: '#a0703f', lumber: '#8a5a33', quarry: '#9a9a94',
  windmill: '#f3e4c3', storehouse: '#b5553f', market: '#e07a5f', coop: '#e8d24a', cowpen: '#f7f4ec', bakery: '#d9a05b',
  fishhut: '#4f86a8', orchard: '#6fb043', school: '#d98a4b', dock: '#7a5232', bridge: '#9a7a55', tower: '#8a7a6a', watermill: '#5a8fb8',
  sheepfold: '#e9e2cf', juicer: '#c0583f',
};
const w2p = v => (v / R * 0.5 + 0.5) * S;

export class Minimap {
  constructor(game, camera, controls) {
    this.game = game; this.camera = camera; this.controls = controls; this.t = 0;
    this.cv = document.getElementById('minimap');
    this.cv.width = this.cv.height = S;
    this.ctx = this.cv.getContext('2d');
    this.bg = document.createElement('canvas');
    this.bg.width = this.bg.height = S;
    this.drawBg();
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.cv.addEventListener('pointerdown', e => {
      const r = this.cv.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width * 2 - 1) * R, z = ((e.clientY - r.top) / r.height * 2 - 1) * R;
      const d = new THREE.Vector3(x - controls.target.x, 0, z - controls.target.z);
      controls.target.add(d); camera.position.add(d);
    });
  }
  drawBg() {
    const b = this.bg.getContext('2d');
    for (let py = 0; py < S; py += 2) for (let px = 0; px < S; px += 2) {
      const x = (px / S * 2 - 1) * R, z = (py / S * 2 - 1) * R;
      const zn = inZone(x, z, 2), forest = Math.hypot(x, z) > FLAT_R - 6 + fbm(x * 0.08, z * 0.08) * 14 && !(zn && this.game.zones.has(zn.id)); // vùng đất chưa mở: rừng
      const n = fbm(x * 0.3, z * 0.3);
      b.fillStyle = forest ? (n > 0.5 ? '#3f7c3b' : '#4a8a40') : (n > 0.55 ? '#93c45a' : '#86b94f');
      b.fillRect(px, py, 2, 2);
    }
    b.fillStyle = '#69b3d4';
    b.beginPath(); b.arc(w2p(POND.x), w2p(POND.z), POND.r / R * S / 2, 0, 7); b.fill();
    b.strokeStyle = '#d6b47c'; b.lineWidth = 2.5;
    b.beginPath(); b.moveTo(w2p(1), w2p(4)); b.lineTo(w2p(0), w2p(40)); b.lineTo(w2p(-1), w2p(R)); b.stroke();
    b.strokeStyle = '#69b3d4'; b.lineWidth = 3;
    b.beginPath(); RIVER.forEach((q, i) => (i ? b.lineTo : b.moveTo).call(b, w2p(q.x), w2p(q.z))); b.stroke();
    b.fillStyle = '#a8733f'; b.fillRect(w2p(BRIDGE.x) - 2, w2p(BRIDGE.z) - 3, 4, 6);
  }
  update(dt) {
    this.t += dt;
    if (this.t < 0.15) return;
    this.t = 0;
    const c = this.ctx, g = this.game;
    c.drawImage(this.bg, 0, 0);
    c.fillStyle = '#8f8e88';
    for (const r of g.world.rocks) c.fillRect(w2p(r.x) - 1.5, w2p(r.z) - 1.5, 3, 3);
    for (const b of g.buildings) {
      const s = b.def.size * 2 / R * S / 2;
      c.globalAlpha = b.done ? 1 : 0.5;
      c.fillStyle = b.def.decor ? '#f28cb1' : COL[b.type];
      c.fillRect(w2p(b.x) - s / 2, w2p(b.z) - s / 2, s, s);
    }
    c.globalAlpha = 1;
    for (const zn of ZONES) {
      const open = g.zones.has(zn.id); // vùng đất của người chơi: viền liền khi đã mở, nét đứt khi còn khoá
      c.strokeStyle = open ? '#79b84a' : 'rgba(255,248,231,.8)'; c.lineWidth = open ? 2 : 1.2;
      c.setLineDash(open ? [] : [3, 3]);
      c.beginPath(); c.arc(w2p(zn.x), w2p(zn.z), zn.r / R * S / 2, 0, 7); c.stroke();
      c.setLineDash([]);

    }
    c.fillStyle = '#fff8e7';
    for (const v of g.villagers) { c.beginPath(); c.arc(w2p(v.x), w2p(v.z), 1.6, 0, 7); c.fill(); }
    // vùng camera đang nhìn
    const pts = [];
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.ray.setFromCamera({ x, y }, this.camera);
      const hit = new THREE.Vector3();
      if (this.ray.ray.intersectPlane(this.plane, hit)) pts.push(hit);
    }
    if (pts.length === 4) {
      c.fillStyle = 'rgba(255,255,255,0.07)'; c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 0.8;
      c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo : c.moveTo).call(c, w2p(p.x), w2p(p.z))); c.closePath(); c.fill(); c.stroke();
    }
  }
}
