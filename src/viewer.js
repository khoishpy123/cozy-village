// Xưởng mô hình: xem từng mô hình 3D trong game, xoay/phóng to, đổi màu mái.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { makeBuilding, makeVillager, dressVillager, makeMerchant, makeChicken, makeCow, makePet, makeFox, makeSnowman, makeBoat, makeBridge, makeRock, makeTreeGeos, makeFestival, setRoofColor, ROOF_COLORS } from './models.js';
import { DEFS, JOBS } from './game.js';
import { cropsConfig, STAGES } from './crops.js';
import { makeCropMesh } from './cropModels.js';
import { mulberry32 } from './world.js';

const BUILDINGS = ['townhall', 'house', 'lumber', 'quarry', 'farm', 'windmill', 'watermill', 'storehouse', 'market', 'bakery', 'juicer', 'coop', 'cowpen', 'sheepfold', 'fishhut', 'orchard', 'school', 'dock', 'tower', 'flowers', 'bush', 'lantern', 'streetlamp', 'bench', 'well', 'fence', 'scarecrow', 'flowerarch', 'rockgarden', 'starlamp'];
// Cây trồng: 5 giai đoạn xếp hàng ngang (mô hình 3D Low-Poly)
function cropRow(id) {
  const g = new THREE.Group();
  for (let st = 1; st <= 5; st++) { const o = makeCropMesh(id, st); o.position.set((st - 3) * 1.1, 0, 0); g.add(o); }
  return g;
}
function cropGrid(v) {
  const g = new THREE.Group(), ids = Object.keys(cropsConfig);
  ids.forEach((id, r) => { const row = cropRow(id); row.position.z = (r - (ids.length - 1) / 2) * 1.2; g.add(row); });
  return g;
}
let treeGeos = null, treeMat = null;
const tree = kind => {
  if (!treeGeos) { treeGeos = makeTreeGeos(); treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }); }
  const m = new THREE.Mesh(treeGeos[kind], treeMat); m.castShadow = true; return m;
};
const villager = job => { const g = makeVillager(); dressVillager(g, job); return g; };
// Nông dân · Thợ đốn gỗ · Thợ mỏ · Thợ xây · Người chăn nuôi đứng thành hàng (giống ảnh mẫu)
const lineup = () => { const g = new THREE.Group(); ['farm', 'wood', 'stone', 'build', 'herd'].forEach((j, i) => { const v = villager(j); v.position.x = (i - 2) * 0.95; v.rotation.y = 0.35; g.add(v); }); return g; };
export const CATALOG = [
  { group: '🏠 Công trình', items: BUILDINGS.map(t => ({ id: t, name: DEFS[t].name, icon: DEFS[t].icon, make: v => makeBuilding(t, v), size: DEFS[t].size, desc: DEFS[t].desc })) },
  { group: '🌱 Cây trồng (5 giai đoạn)', items: [{ id: 'crops-all', name: 'Tất cả 5 loại', icon: '🧺', make: cropGrid, desc: 'Gieo hạt → Nảy mầm → Cây non → Trưởng thành → Ra quả' }, ...Object.entries(cropsConfig).map(([id, c]) => ({ id: 'crop-' + id, name: c.name, icon: c.icon, make: () => cropRow(id), scale: 1.6, desc: STAGES.join(' → ') }))] },
  { group: '👥 Dân làng', items: [{ id: 'v-lineup', name: '5 nghề chính', icon: '🧑‍🌾', make: lineup, scale: 1.6 }, ...Object.entries(JOBS).map(([k, j]) => ({ id: 'v-' + k, name: j.name, icon: j.icon, make: () => villager(k), scale: 2.2 }))] },
  { group: '🐾 Động vật', items: [
    { id: 'chicken', name: 'Gà', icon: '🐔', make: makeChicken, scale: 3 }, { id: 'cow', name: 'Bò', icon: '🐄', make: makeCow, scale: 2 },
    { id: 'dog', name: 'Chó con', icon: '🐶', make: () => makePet('dog'), scale: 3 }, { id: 'cat', name: 'Mèo con', icon: '🐱', make: () => makePet('cat'), scale: 3.4 },
    { id: 'fox', name: 'Cáo', icon: '🦊', make: makeFox, scale: 2.6 },
  ] },
  { group: '🌲 Thiên nhiên', items: [
    { id: 'pine', name: 'Cây thông', icon: '🌲', make: () => tree('pine') }, { id: 'round', name: 'Cây tán tròn', icon: '🌳', make: () => tree('round') },
    { id: 'rock', name: 'Tảng đá', icon: '🪨', make: v => makeRock(mulberry32(7 + v)), scale: 1.6 }, { id: 'snowman', name: 'Người tuyết', icon: '⛄', make: makeSnowman, scale: 1.4 },
  ] },
  { group: '✨ Khác', items: [
    { id: 'merchant', name: 'Xe thương nhân', icon: '🧳', make: makeMerchant }, { id: 'boat', name: 'Thuyền hàng', icon: '⛵', make: makeBoat },
    { id: 'bridge', name: 'Cầu gỗ', icon: '🌉', make: makeBridge }, { id: 'festival', name: 'Lửa trại lễ hội', icon: '🎉', make: () => makeFestival(() => false), scale: 0.8 },
  ] },
];

export class ModelViewer {
  constructor() { this.built = false; this.variant = 0; }
  build() {
    this.built = true;
    const el = this.el = document.createElement('div');
    el.id = 'viewer';
    el.innerHTML = `<div class="vw-side"><h3>🧊 Xưởng mô hình</h3>${CATALOG.map(c => `<div class="vw-g">${c.group}</div>` + c.items.map(i => `<button data-id="${i.id}">${i.icon} ${i.name}</button>`).join('')).join('')}</div>
      <div class="vw-main"><div class="vw-top"><b id="vwName"></b><span id="vwInfo"></span><button id="vwClose">✖ Đóng (Esc)</button></div>
      <div class="vw-stage" id="vwStage"></div>
      <div class="vw-bar"><button id="vwRot" class="on">🔄 Tự xoay</button><button id="vwVar">🎲 Kiểu khác</button><span id="vwRoof"></span><span class="vw-tip">Kéo để xoay · cuộn để phóng to · phím ←/→ chuyển mô hình</span></div></div>`;
    document.body.appendChild(el);
    const stage = el.querySelector('#vwStage');
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true;
    r.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
    stage.appendChild(r.domElement);
    const sc = this.scene = new THREE.Scene(); sc.background = new THREE.Color('#cfe3c4');
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { enableDamping: true, autoRotate: true, autoRotateSpeed: 1.6, maxPolarAngle: 1.45 });
    sc.add(new THREE.HemisphereLight('#fff4d6', '#6c8a4a', 1.3));
    const sun = new THREE.DirectionalLight('#ffe2b0', 2.4); sun.position.set(-6, 12, 8); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
    sc.add(sun);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: '#8cc157', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
    this.holder = new THREE.Group(); sc.add(this.holder);
    el.querySelector('.vw-side').addEventListener('click', e => { const id = e.target.closest('button')?.dataset.id; if (id) { this.variant = 0; this.show(id); } });
    el.querySelector('#vwClose').addEventListener('click', () => this.close());
    el.querySelector('#vwRot').addEventListener('click', e => { this.controls.autoRotate = !this.controls.autoRotate; e.target.classList.toggle('on', this.controls.autoRotate); });
    el.querySelector('#vwVar').addEventListener('click', () => { this.variant++; this.show(this.current, true); });
    el.querySelector('#vwRoof').addEventListener('click', e => { const c = e.target.dataset.c; if (c && this.model) setRoofColor(this.model, c); });
    this.onKey = e => {
      if (!this.open) return;
      if (e.key === 'Escape') { e.stopImmediatePropagation(); this.close(); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const all = CATALOG.flatMap(c => c.items), i = all.findIndex(x => x.id === this.current);
        this.variant = 0; this.show(all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length].id);
      }
    };
    addEventListener('keydown', this.onKey, true);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(stage);
    this.clock = new THREE.Clock();
  }
  resize() {
    const st = this.el.querySelector('#vwStage'), w = st.clientWidth, h = st.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  show(id, keepCam) {
    const item = CATALOG.flatMap(c => c.items).find(x => x.id === id);
    if (!item) return;
    this.current = id;
    this.holder.clear();
    const m = this.model = item.make(this.variant);
    m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const s = item.scale || 1; m.scale.setScalar(s);
    this.holder.add(m);
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), r = Math.max(size.x, size.y, size.z) || 1;
    if (!keepCam) {
      this.controls.target.set(0, size.y * 0.4, 0);
      this.camera.position.set(r * 1.5, r * 1.1 + size.y * 0.4, r * 1.9);
    }
    this.el.querySelectorAll('.vw-side button').forEach(b => b.classList.toggle('on', b.dataset.id === id));
    this.el.querySelector('#vwName').textContent = `${item.icon} ${item.name}`;
    this.el.querySelector('#vwInfo').textContent = item.id.startsWith('crop') ? item.desc : item.size ? `Chân đế ${item.size * 2}×${item.size * 2} ô · ${item.desc || ''}` : `Cao khoảng ${(size.y / s).toFixed(1)} ô`;
    this.el.querySelector('#vwRoof').innerHTML = m.userData.roof ? 'Màu mái: ' + ROOF_COLORS.map(c => `<button data-c="${c}" style="background:${c}"></button>`).join('') : '';
  }
  openViewer() {
    if (!this.built) this.build();
    this.open = true; this.el.style.display = 'flex';
    this.resize();
    if (!this.current) this.show('house');
    const loop = () => {
      if (!this.open) return;
      const dt = this.clock.getDelta();
      if (this.model) {
        const u = this.model.userData;
        if (u.blades) u.blades.rotation.z -= dt * 0.9;
        if (u.wheel) u.wheel.rotation.x -= dt * 0.9;
        if (u.flames) u.flames.scale.y = 1 + Math.sin(performance.now() * 0.015) * 0.15;
      }
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    loop();
  }
  close() { this.open = false; if (this.el) this.el.style.display = 'none'; if (this.onClose) this.onClose(); }
}
