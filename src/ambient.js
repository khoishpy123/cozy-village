// Chuyển động nhỏ tạo cảm giác ấm cúng: cừu gặm cỏ, chim bay, khói ống khói.
// Chậm và ngẫu nhiên, không chạy lặp liên tục.
import * as THREE from 'three';
import { box, ball, cone, lampMat, makePet } from './models.js';
import { MEADOW, POND, RIVER } from './world.js';

export class Ambient {
  constructor(scene, game) {
    this.scene = scene; this.game = game; this.t = 0; this.night = 0;
    this.sheep = []; this.birds = []; this.puffs = []; this.flies = []; this.ducks = []; this.glows = [];
    this.birdTimer = 5 + Math.random() * 8;
    for (let i = 0; i < 6; i++) this.addSheep();
    this.puffGeo = new THREE.IcosahedronGeometry(0.3, 0); // dùng cho đèn hoa đăng; khói đã chuyển sang bể hạt chung (particles.js)
    this.particles = null; this.tmpV = new THREE.Vector3(); this.sparkT = 0; this.roofs = []; this.roofKey = -1;
    for (let i = 0; i < 3; i++) this.addDuck(i);
    this.lanterns = []; this.skyL = [];
    this.roofCat = null;
    this.leaves = [];
    for (let i = 0; i < 10; i++) {
      const m = box(0.32, 0.02, 0.2, ['#7cb342', '#c9772b', '#5f9e45'][i % 3]);
      m.castShadow = false; this.scene.add(m);
      this.leaves.push({ m, s: Math.random() * (RIVER.length - 1), off: (Math.random() - 0.5) * 2, sp: 2.2 + Math.random() * 1.2, rot: Math.random() * 6 });
    }
    for (const [x, z] of [[-8, 14], [12, -14], [-14, -2], [20, 8]]) this.addButterfly(x, z);
    const flyGeo = new THREE.IcosahedronGeometry(0.07, 0);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(flyGeo, new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0, fog: false }));
      const a = Math.random() * 6.28, home = i % 2 ? POND : MEADOW, r = home.r + 1 + Math.random() * 4;
      this.glows.push({ m, ax: home.x + Math.cos(a) * r, az: home.z + Math.sin(a) * r, ph: Math.random() * 20 });
      this.scene.add(m);
    }
  }
  addDuck(i) {
    const g = new THREE.Group();
    const body = ball(0.28, 0, i ? '#f4f1ea' : '#9a7a55', 0, 0.12, 0); body.scale.set(1, 0.75, 1.4);
    g.add(body, ball(0.16, 0, i ? '#f4f1ea' : '#3f7d4a', 0, 0.38, 0.28), box(0.12, 0.05, 0.16, '#f0a03c', 0, 0.36, 0.45), box(0.14, 0.08, 0.14, i ? '#e8e4da' : '#7a5f40', 0, 0.22, -0.4));
    g.traverse(o => { o.castShadow = false; });
    this.scene.add(g);
    this.ducks.push({ g, th: i * 2.1, sp: 0.12 + Math.random() * 0.08, ph: Math.random() * 6 });
  }
  addButterfly(x, z) {
    const g = new THREE.Group();
    const col = ['#ffd166', '#f28cb1', '#9ad0f5', '#ffffff', '#c39bd3'][Math.floor(Math.random() * 5)];
    const wl = new THREE.Group(), wr = new THREE.Group();
    wl.add(box(0.2, 0.01, 0.16, col, -0.1, 0, 0)); wr.add(box(0.2, 0.01, 0.16, col, 0.1, 0, 0));
    g.add(box(0.03, 0.03, 0.16, '#3a2a1e'), wl, wr);
    g.traverse(o => { o.castShadow = false; });
    this.scene.add(g);
    this.flies.push({ g, wl, wr, x, z, ph: Math.random() * 20 });
  }
  addSheep() {
    const g = new THREE.Group();
    const body = ball(0.55, 0, '#f4f1ea', 0, 0.7, 0); body.scale.set(1, 0.85, 1.3);
    const head = new THREE.Group(); head.position.set(0, 0.82, 0.68);
    head.add(box(0.3, 0.32, 0.36, '#3d3430', 0, 0, 0.08), box(0.34, 0.07, 0.1, '#3d3430', 0, 0.1, -0.02), ball(0.16, 0, '#fbfaf5', 0, 0.2, -0.04));
    g.add(body, ball(0.36, 0, '#fbfaf5', 0, 0.98, -0.1), head);
    for (const [x, z] of [[-0.25, -0.38], [0.25, -0.38], [-0.25, 0.38], [0.25, 0.38]]) g.add(box(0.1, 0.42, 0.1, '#3d3430', x, 0.21, z));
    const a = Math.random() * 6.28, r = Math.random() * MEADOW.r;
    const s = { g, head, x: MEADOW.x + Math.cos(a) * r, z: MEADOW.z + Math.sin(a) * r, tx: 0, tz: 0, wait: Math.random() * 6, ph: Math.random() * 6 };
    g.rotation.y = Math.random() * 6.28;
    this.scene.add(g);
    this.sheep.push(s);
  }
  spawnFlock() {
    const dir = Math.random() * 6.28, dx = Math.cos(dir), dz = Math.sin(dir);
    const n = 3 + Math.floor(Math.random() * 4), y = 16 + Math.random() * 6, off = (Math.random() - 0.5) * 40;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      const body = ball(0.18, 0, '#3b3b46'); body.scale.set(1, 0.8, 1.8);
      const wl = new THREE.Group(), wr = new THREE.Group();
      wl.add(box(0.6, 0.04, 0.26, '#4a4a56', -0.3, 0, 0)); wr.add(box(0.6, 0.04, 0.26, '#4a4a56', 0.3, 0, 0));
      g.add(body, wl, wr);
      const side = i % 2 ? 1 : -1, row = Math.ceil(i / 2);
      const bx = -dx * 85 - dz * off - dx * row * 1.6 - dz * side * row * 1.4;
      const bz = -dz * 85 + dx * off - dz * row * 1.6 + dx * side * row * 1.4;
      g.position.set(bx, y + Math.random() * 0.6, bz);
      g.rotation.y = Math.atan2(dx, dz);
      this.scene.add(g);
      this.birds.push({ g, wl, wr, dx, dz, life: 0, ph: Math.random() * 6 });
    }
  }
  puff(pos) { if (this.particles) this.particles.smoke(pos.x, pos.y, pos.z); } // khói: bể hạt chung, tối đa 30 hạt
  update(dt, realDt) {
    this.t += dt;
    // Cừu
    for (const s of this.sheep) {
      if (s.wait > 0) {
        s.wait -= dt;
        s.head.rotation.x = 0.55 + Math.sin(this.t * 1.5 + s.ph) * 0.1;
        if (s.wait <= 0) {
          // Có người chăn cừu trên đồng cỏ thì đàn cừu quây quanh người đó
          const h = this.game.villagers.find(v => v.job === 'herd' && v.task === 'herd' && v.state === 'work' && Math.hypot(v.x - MEADOW.x, v.z - MEADOW.z) < MEADOW.r + 1);
          const a = Math.random() * 6.28, r = h ? 1.2 + Math.random() * 1.8 : Math.random() * MEADOW.r;
          s.tx = (h ? h.x : MEADOW.x) + Math.cos(a) * r; s.tz = (h ? h.z : MEADOW.z) + Math.sin(a) * r;
          if (h) s.wait = 0;
        }
      } else {
        s.head.rotation.x = 0;
        const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz);
        if (d < 0.1) s.wait = 3 + Math.random() * 9;
        else {
          const st = Math.min(d, 0.7 * dt);
          s.x += dx / d * st; s.z += dz / d * st;
          s.g.rotation.y = Math.atan2(dx, dz);
        }
      }
      s.g.position.set(s.x, s.wait > 0 ? 0 : Math.abs(Math.sin(this.t * 7 + s.ph)) * 0.05, s.z);
    }
    // Chim
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) { this.birdTimer = 18 + Math.random() * 30; this.spawnFlock(); }
    for (let i = this.birds.length - 1; i >= 0; i--) {
      const b = this.birds[i];
      b.life += dt;
      b.g.position.x += b.dx * 5 * dt; b.g.position.z += b.dz * 5 * dt;
      const glide = Math.sin(b.life * 0.8 + b.ph) > -0.2 ? 1 : 0.15;
      const f = Math.sin(b.life * 10 + b.ph) * 0.6 * glide;
      b.wl.rotation.z = f; b.wr.rotation.z = -f;
      if (b.life > 36) { this.scene.remove(b.g); this.birds.splice(i, 1); }
    }
    // Mèo của làng: ngủ trên mái, thỉnh thoảng nhảy sang mái khác
    // Danh sách mái nhà chỉ tính lại khi có công trình mới đặt / xây xong (không lọc mảng mỗi khung hình)
    if (this.roofKey !== this.game.auraVer) { this.roofKey = this.game.auraVer; this.roofs = this.game.buildings.filter(b => b.done && b.model.userData.roof); }
    const roofs = this.roofs;
    // Đỉnh mái theo toạ độ thế giới: cập nhật ma trận trước khi đo (lúc mới vào game ma trận chưa tính, đo ra ~0,07 làm mèo
    // nằm lọt trong nhà sát mặt đất); đo lại khi đổi cấp hoặc đổi mô hình
    // roofC: tâm nóc mái (khung bao của cả phần mái: mái hai mảng / mái lệch tâm như Xưởng Chế Biến)
    const roofTop = b => {
      if (b.roofY === undefined || b.roofLvl !== b.level || b.roofM !== b.model) {
        const ud = b.model.userData, bx = new THREE.Box3(), tmp = new THREE.Box3();
        b.model.updateWorldMatrix(true, true);
        b.roofY = bx.setFromObject(ud.roof).max.y;
        for (const p of ud.roofParts || []) bx.union(tmp.setFromObject(p.m));
        b.roofC = { x: (bx.min.x + bx.max.x) / 2, y: bx.max.y, z: (bx.min.z + bx.max.z) / 2 }; b.roofLvl = b.level; b.roofM = b.model;
      }
      return b.roofY;
    };
    // Chỗ mèo nằm: trên nóc mái, lệch 0,9 dọc theo nóc về phía trước (giữa nóc có tháp đồng hồ Nhà Chung / ống khói)
    // nằm trên cùng của cả phần mái (kể cả thanh nóc), không bị vùi trong nóc mái
    const perch = b => { roofTop(b); const r = b.model.rotation.y; return { x: b.roofC.x + Math.sin(r) * 0.9, y: b.roofC.y - 0.03, z: b.roofC.z + Math.cos(r) * 0.9 }; };
    if (!this.roofCat && roofs.length) {
      const g = makePet('cat'); const b = roofs[Math.floor(Math.random() * roofs.length)], pp = perch(b);
      g.position.set(pp.x, pp.y, pp.z); this.scene.add(g);
      this.roofCat = { g, on: b, t: 0, nap: 20 + Math.random() * 30, jump: null, state: 'nap', x: b.x, z: b.z };
      g.userData.pick = { kind: 'roofcat', ref: this.roofCat };
    }
    const rc = this.roofCat;
    if (rc) {
      rc.t += dt;
      if (rc.jump) {
        const j = rc.jump; j.k = Math.min(1, j.k + dt / 1.6);
        const x = j.a.x + (j.b.x - j.a.x) * j.k, z = j.a.z + (j.b.z - j.a.z) * j.k, y = j.a.y + (j.b.y - j.a.y) * j.k + Math.sin(j.k * Math.PI) * 4;
        rc.g.position.set(x, y, z); rc.g.rotation.y = Math.atan2(j.b.x - j.a.x, j.b.z - j.a.z); rc.g.scale.y = 1;
        if (j.k >= 1) { rc.jump = null; rc.nap = 25 + Math.random() * 40; rc.t = 0; }
      } else {
        rc.g.scale.y = 0.6; rc.state = 'nap';
        if (!roofs.includes(rc.on)) rc.t = rc.nap;
        if (rc.t > rc.nap && roofs.length > 1) {
          const next = roofs.filter(b => b !== rc.on)[Math.floor(Math.random() * (roofs.length - 1))];
          rc.jump = { a: { x: rc.g.position.x, y: rc.g.position.y, z: rc.g.position.z }, b: perch(next), k: 0 };
          rc.on = next; rc.state = 'jump';
        }
      }
      rc.x = rc.g.position.x; rc.z = rc.g.position.z;
      rc.g.userData.parts.tail.rotation.y = Math.sin(this.t * 1.5) * 0.3;
    }
    // Đèn lồng thả sông và đèn trời khi có lễ hội ban đêm
    const festNight = this.game.fest && this.night > 0.3;
    if (festNight && !this.lanterns.length) {
      for (let i = 0; i < 22; i++) {
        const g = new THREE.Group();
        g.add(box(0.34, 0.06, 0.34, '#a8733f'), new THREE.Mesh(this.puffGeo, lampMat()));
        g.children[1].scale.set(0.5, 0.7, 0.5); g.children[1].position.y = 0.2;
        this.scene.add(g);
        this.lanterns.push({ g, s: Math.random() * (RIVER.length - 1), off: (Math.random() - 0.5) * 2.2, sp: 0.8 + Math.random() * 0.6 });
      }
    }
    if (!this.game.fest && this.lanterns.length) { for (const l of this.lanterns) this.scene.remove(l.g); this.lanterns = []; }
    for (const l of this.lanterns) {
      l.s += l.sp * dt / 0.84;
      if (l.s >= RIVER.length - 1) l.s = 0;
      const i = Math.floor(l.s), f = l.s - i, a = RIVER[i], b = RIVER[i + 1], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
      l.g.position.set(a.x + dx * f - dz / len * l.off, -0.03 + Math.sin(this.t * 2 + l.s) * 0.02, a.z + dz * f + dx / len * l.off);
      l.g.visible = festNight;
    }
    if (festNight && Math.random() < dt * 0.6 && this.skyL.length < 14) {
      const m = new THREE.Group();
      m.add(new THREE.Mesh(this.puffGeo, lampMat()), cone(0.22, 0.25, 6, '#d9603b', 0, 0.28, 0));
      m.children[0].scale.set(0.8, 1.1, 0.8);
      const fx = this.game.fest.x, fz = this.game.fest.z;
      m.position.set(fx + (Math.random() - 0.5) * 3, 1.5, fz + (Math.random() - 0.5) * 3);
      this.scene.add(m); this.skyL.push({ m, t: 0, ph: Math.random() * 6 });
    }
    for (let i = this.skyL.length - 1; i >= 0; i--) {
      const L = this.skyL[i]; L.t += dt;
      L.m.position.y += 0.9 * dt; L.m.position.x += Math.sin(this.t * 0.5 + L.ph) * 0.3 * dt + 0.15 * dt;
      if (L.t > 40 || !this.game.fest) { this.scene.remove(L.m); this.skyL.splice(i, 1); }
    }
    // Lửa trại bập bùng
    { const cf = this.game.world.campfire; if (cf && cf.visible) { const fl = cf.userData.flames, cs = this.game.campScale ? this.game.campScale() : 1; fl.scale.set(cs * (1 + Math.sin(this.t * 13) * 0.08), cs * (1 + Math.sin(this.t * 17) * 0.16), cs * (1 + Math.cos(this.t * 11) * 0.08)); // lửa to dần theo cấp Lửa trại fl.rotation.y += dt * 1.5;
      // Tia lửa bay lên khi lửa đang cháy (dày hơn về đêm)
      if (this.particles && fl.visible && dt > 0) { this.sparkT -= dt; if (this.sparkT <= 0) { this.sparkT = this.night > 0.3 ? 0.14 : 0.4; this.particles.spark(cf.position.x, 0.75, cf.position.z); } } } }
    // Bọt nước dưới chân thác
    // Bọt nước nhấp nhô: chỉ cập nhật ma trận của 1 InstancedMesh (không đổi đỉnh)
    const F = this.game.world.foam, o = this.tmpO || (this.tmpO = new THREE.Object3D());
    if (F && F.mesh) {
      F.items.forEach((f, i) => { const k = Math.sin(this.t * 3.2 + f.ph); o.position.set(f.x, f.y + Math.abs(k) * 0.1, f.z); o.scale.set(f.s * (1 + k * 0.15), f.s * 0.55 * (1 + k * 0.1), f.s * (1 + k * 0.15)); o.updateMatrix(); F.mesh.setMatrixAt(i, o.matrix); });
      F.mesh.instanceMatrix.needsUpdate = true;
    }
    // Lá trôi trên sông
    for (const l of this.leaves) {
      l.s += l.sp * dt / 0.82;
      if (l.s >= RIVER.length - 1) { l.s = 0; l.off = (Math.random() - 0.5) * 2; }
      const i = Math.floor(l.s), f = l.s - i, a = RIVER[i], b = RIVER[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
      l.rot += dt * 0.6;
      l.m.position.set(a.x + dx * f - dz / len * l.off, -0.02 + Math.sin(this.t * 2 + l.rot) * 0.01, a.z + dz * f + dx / len * l.off);
      l.m.rotation.y = l.rot;
    }
    // Vịt trên ao
    for (const d of this.ducks) {
      const prev = d.th;
      d.th += d.sp * dt;
      const r = (POND.r - 1.3) * (0.65 + 0.35 * Math.sin(d.th * 1.7 + d.ph));
      const x = POND.x + Math.cos(d.th) * r, z = POND.z + Math.sin(d.th) * r;
      const px = d.g.position.x, pz = d.g.position.z;
      if (prev !== d.th && (x !== px || z !== pz)) d.g.rotation.y = Math.atan2(x - px, z - pz);
      d.g.position.set(x, 0.05 + Math.sin(this.t * 2 + d.ph) * 0.02, z);
    }
    // Bướm (ban ngày) bay quanh bồn hoa
    for (const b of this.game.buildings) if (b.type === 'flowers' && b.done && !b.bfly) { b.bfly = true; this.addButterfly(b.x, b.z); }
    const dayVis = this.night < 0.6;
    for (const f of this.flies) {
      const k = this.t * 0.6 + f.ph;
      f.g.visible = dayVis;
      const nx = f.x + Math.sin(k) * 1.3 + Math.sin(k * 2.3) * 0.4, nz = f.z + Math.cos(k * 0.8) * 1.3;
      f.g.rotation.y = Math.atan2(nx - f.g.position.x, nz - f.g.position.z);
      f.g.position.set(nx, 0.9 + Math.sin(k * 3.1) * 0.3, nz);
      const w = Math.sin(this.t * 22 + f.ph) * 0.9;
      f.wl.rotation.z = w; f.wr.rotation.z = -w;
    }
    // Đom đóm (ban đêm)
    for (const g of this.glows) {
      const k = this.t * 0.35 + g.ph;
      g.m.position.set(g.ax + Math.sin(k) * 1.5, 0.6 + Math.sin(k * 1.9) * 0.4, g.az + Math.cos(k * 1.3) * 1.5);
      g.m.material.opacity = this.night * (0.35 + 0.65 * Math.max(0, Math.sin(this.t * 2.2 + g.ph)));
      g.m.visible = this.night > 0.05;
    }
    // Khói
    const v = this.tmpV;
    for (const b of this.game.buildings) {
      const sp = b.done && b.model.userData.smoke;
      if (!sp) continue;
      if (b.def.workshop && !b.cooking) continue; // Xưởng: chỉ có khói khi đang nấu
      if (b.type === 'bakery' && !b.ovenOn) continue; // Tiệm Bánh: chỉ có khói khi lò đang nướng (có Thợ bánh trong tiệm)
      b.smokeT -= dt;
      if (b.smokeT <= 0) { b.smokeT = b.def.workshop || b.ovenOn ? 0.45 + Math.random() * 0.4 : 1.2 + Math.random() * 2.2; this.puff(b.root.localToWorld(v.copy(sp))); }
    }
  }
}
