// Khởi tạo cảnh, camera, ánh sáng, đặt công trình, chọn đối tượng và vòng lặp chính.
import * as THREE from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createWorld, FLAT_R, RIVER } from './world.js';
import { Game, DEFS, SEASONS, COZY_R, CAMP, CROPS } from './game.js';
import { STAGES, stageOf } from './crops.js';
import { specialCropMat } from './cropModels.js';
import { Weather } from './weather.js';
import { Sound } from './sound.js';
import { ModelViewer } from './viewer.js';
import { Ambient } from './ambient.js';
import { UI } from './ui.js';
import { makeBuilding, glow, glowLit, lampMat, ovenMat } from './models.js';
import { Minimap } from './minimap.js';
import { AssetManager } from './assets.js';
import { Particles } from './particles.js';
import { Fireflies } from './fireflies.js';
import { DomPool, replay, place, setText } from './notify.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // bóng đổ lọc PCF: three 0.187 đã bỏ PCFSoftShadowMap và tự chuyển về PCFShadowMap, nên đặt thẳng để khỏi cảnh báo
renderer.shadowMap.autoUpdate = false; // không vẽ lại bản đồ bóng mỗi khung hình: chỉ khi cảnh thực sự đổi (updateShadows)
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#a8d0a0');
scene.fog = new THREE.Fog('#a8d0a0', 100, 200);

const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 1, 500);
const controls = new MapControls(camera, renderer.domElement);
controls.target.set(2, 0, 6);
camera.position.set(2, 31, 35); // góc nghiêng ~47° (3/4 isometric), gần hơn để thấy rõ mặt tiền nhà và dụng cụ
Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 14, maxDistance: 120, minPolarAngle: 0.45, maxPolarAngle: 1.05, screenSpacePanning: false });
// Chạm: 1 ngón kéo bản đồ, 2 ngón chụm / mở để phóng to và xoay (dolly theo tỉ lệ khoảng cách 2 ngón)
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
// Chuột (PC): kéo trái hoặc phải để di chuyển bản đồ, giữ chuột giữa để xoay (Q / E cũng xoay)
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
controls.update();
// Không để trình duyệt phóng to cả trang khi chụm 2 ngón lên giao diện (Safari iOS bỏ qua user-scalable)
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
// ---- Nút (+) (−): đổi khoảng cách camera mượt dần tới đích ----
let zoomGoal = null;
const camOff = new THREE.Vector3();
function zoomBy(f) {
  const d = camera.position.distanceTo(controls.target);
  zoomGoal = THREE.MathUtils.clamp((zoomGoal ?? d) * f, controls.minDistance, controls.maxDistance);
}
function stepZoom(dt) {
  if (zoomGoal === null) return;
  camOff.copy(camera.position).sub(controls.target);
  const d = camOff.length(), nd = d + (zoomGoal - d) * Math.min(1, dt * 9);
  camera.position.copy(controls.target).add(camOff.setLength(nd));
  if (Math.abs(nd - zoomGoal) < 0.05) zoomGoal = null;
}
document.getElementById('app').addEventListener('wheel', e => {
  if (!controls.enabled) return;
  e.preventDefault(); e.stopPropagation();
  const dy = THREE.MathUtils.clamp(e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1), -240, 240);
  zoomBy(Math.exp(dy * 0.0013));
}, { capture: true, passive: false });
renderer.domElement.addEventListener('pointerdown', () => { zoomGoal = null; });

const hemi = new THREE.HemisphereLight('#fff4d6', '#5d8a3a', 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffe2b0', 2.3);
const sunOffset = new THREE.Vector3(-35, 60, 28);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 5, far: 200 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const world = createWorld(scene);
// Tài nguyên đồ hoạ (sprite / mô hình ngoài); thiếu file thì tự dùng mô hình dựng sẵn
const assets = new AssetManager();
assets.preload();
const CREATIVE = location.hash === '#creative';
const SAVE_KEY = 'lang-reu-xanh-v1' + (new URLSearchParams(location.search).has('test') ? '-test' : '') + (CREATIVE ? '-creative' : '');
let save = null;
try { save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { save = null; }
let game;
// Không bao giờ xóa bản lưu: nếu tải lỗi thì cất bản cũ sang khóa dự phòng rồi mở làng mới
let loadFailed = false;
try { if (sessionStorage.getItem('lrx-skip-load') === SAVE_KEY) { sessionStorage.removeItem('lrx-skip-load'); loadFailed = true; save = null; } } catch (e) { /* bỏ qua */ }
try { game = new Game(scene, world, save, { creative: CREATIVE, assets }); }
catch (e) {
  console.error('Không tải được bản lưu, đã cất bản dự phòng', e);
  try { localStorage.setItem(SAVE_KEY + '-backup-' + Date.now(), JSON.stringify(save)); sessionStorage.setItem('lrx-skip-load', SAVE_KEY); } catch (e2) { /* bỏ qua */ }
  location.reload();
}
let saving = true;
let lastBackupDay = 0;
const saveNow = () => {
  if (!saving) return;
  try {
    if (game.day() !== lastBackupDay) { const old = localStorage.getItem(SAVE_KEY); if (old) localStorage.setItem(SAVE_KEY + '-prev', old); lastBackupDay = game.day(); }
    localStorage.setItem(SAVE_KEY, game.serialize());
  } catch (e) { /* bộ nhớ đầy */ }
};
setInterval(saveNow, 15000);
addEventListener('beforeunload', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
function reset() { saving = false; try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* bỏ qua */ } location.reload(); }
function toggleCreative() { saveNow(); location.hash = CREATIVE ? '' : 'creative'; location.reload(); }
function copySave() { return navigator.clipboard.writeText(game.serialize()); }
function exportSave() {
  const blob = new Blob([game.serialize()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `lang-reu-xanh-ngay-${game.day()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function importSave(text) {
  let s;
  try { s = JSON.parse(text); } catch (e) { return 'File không hợp lệ.'; }
  if (!s || !Array.isArray(s.buildings) || !Array.isArray(s.villagers) || !s.res) return 'Đây không phải file lưu của Làng Rêu Xanh.';
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { return 'Trình duyệt không cho lưu dữ liệu ở trang này.'; }
  saving = false;
  location.reload();
  return null;
}

// ---- Chế độ chụp ảnh ----
let photo = false;
function togglePhoto(on = !photo) {
  photo = on;
  document.body.classList.toggle('photo', photo);
  controls.autoRotate = photo; controls.autoRotateSpeed = 0.35;
  if (photo) { cancelPlace(); stopPaint(); select(null); }
}
function savePhoto() {
  ring.visible = false; tileHL.visible = false;
  draw();
  renderer.domElement.toBlob(b => {
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url; a.download = `lang-reu-xanh-${Date.now()}.png`; a.click();
    const pv = document.getElementById('photoView');
    pv.querySelector('img').src = url;
    pv.classList.remove('hidden');
  });
}
document.getElementById('photoExit').addEventListener('click', () => togglePhoto(false));
document.getElementById('photoView').addEventListener('click', e => { if (e.target.tagName !== 'IMG') e.currentTarget.classList.add('hidden'); });
document.getElementById('photoSave').addEventListener('click', savePhoto);
document.getElementById('photoRot').addEventListener('click', e => { controls.autoRotate = !controls.autoRotate; e.target.classList.toggle('on', controls.autoRotate); });

// ---- Ngày và đêm ----
// Nguồn sáng điểm: luôn có đống lửa trại trung tâm (lễ hội thì dời sang đống lửa lễ hội).
// Mức đồ họa Cao (PC) bật thêm bể 7 đèn điểm cố định (không đổ bóng) gán cho đèn lồng, đèn đường, cửa sổ sáng gần camera nhất.
// Số đèn chỉ đổi khi đổi mức đồ họa (biên dịch lại shader một lần); trong lúc chơi chỉ đổi vị trí / cường độ, không bật tắt .visible.
const fireLight = new THREE.PointLight('#ff9a45', 0, 10, 1.4);
fireLight.position.set(CAMP.x, 1.0, CAMP.z); scene.add(fireLight);
const LIGHT_N = 7, LIGHT_R = 42;
const lampLights = Array.from({ length: LIGHT_N }, (_, i) => {
  const L = new THREE.PointLight('#ffb35c', 0, 8, 1.6); L.visible = false; scene.add(L);
  return { L, src: null, ph: i * 1.7, want: 0, kind: 0 };
});
const C1 = new THREE.Color(), C2 = new THREE.Color(), MOON = new THREE.Vector3(30, 60, 20);
const SKY = { day: new THREE.Color('#a8d0a0'), night: new THREE.Color('#243250'), dusk: new THREE.Color('#e9a77a') };
let night = 0, wet = 0, dusk = 0, seasonInit = false;
// ---- Bầu trời đêm: sao và trăng ----
const starGeo = new THREE.BufferGeometry(), sp = [];
for (let i = 0; i < 700; i++) {
  const a = Math.random() * Math.PI * 2, e = 0.12 + Math.random() * 1.3, r = 230;
  sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
}
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#fff8e0', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
const moon = new THREE.Mesh(new THREE.SphereGeometry(9, 20, 14), new THREE.MeshBasicMaterial({ color: '#fff4d0', transparent: true, opacity: 0, fog: false }));
moon.position.set(-90, 120, -150);
const sky = new THREE.Group(); sky.add(stars, moon); scene.add(sky);
// ---- Cầu vồng ----
const rainbow = new THREE.Group();
['#e8534a', '#f0a03c', '#f2d14b', '#7cc45a', '#4fa3d9', '#5b6cc9', '#9a6cc9'].forEach((c, i) => {
  const m = new THREE.Mesh(new THREE.TorusGeometry(70 - i * 1.6, 0.85, 6, 64, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  rainbow.add(m);
});
rainbow.visible = false; scene.add(rainbow);
const weather = new Weather(scene);
const FOGC = new THREE.Color('#dfe7e4'), GRAY = new THREE.Color('#8d9aa6'), SC = new THREE.Color(), GC = new THREE.Color();
function updateSeason(dt) {
  const S = SEASONS[game.season()], U = world.uniforms, k = seasonInit ? Math.min(1, dt * 0.15) : 1;
  seasonInit = true;
  U.uSeasonColor.value.lerp(SC.set(S.leaf), k);
  U.uSeasonAmt.value += (S.amt - U.uSeasonAmt.value) * k;
  U.uPineAmt.value += (S.pine - U.uPineAmt.value) * k;
  U.uGroundColor.value.lerp(GC.set(S.ground), k);
  U.uGroundAmt.value += (S.gamt - U.uGroundAmt.value) * k;
  wet += ((game.weather === 'storm' ? 1.3 : game.weather === 'rain' || game.weather === 'snow' ? 1 : 0) - wet) * Math.min(1, dt * 0.5);
}
function updateLighting(dt) {
  const h = game.hours();
  const elev = Math.sin((h - 6) / 12 * Math.PI);
  const day = THREE.MathUtils.smoothstep(elev, -0.2, 0.35);
  dusk = Math.exp(-(elev * elev) / 0.03);
  night = 1 - day;
  C1.copy(SKY.night).lerp(SKY.day, day).lerp(SKY.dusk, dusk * 0.45);
  C1.lerp(GRAY, wet * 0.45);
  scene.background.copy(C1); scene.fog.color.copy(C1);
  const fogA = game.fogAmount();
  C1.lerp(FOGC, fogA * 0.65); scene.background.copy(C1); scene.fog.color.copy(C1);
  scene.fog.near = 100 - wet * 15 - fogA * 55; scene.fog.far = 200 - wet * 30 - fogA * 85;
  sun.intensity = (0.45 + 2.0 * day) * (1 - 0.45 * wet);
  sun.color.set('#9fb4ff').lerp(C2.set('#ffd79e'), day).lerp(C2.set('#ffa565'), dusk * 0.5);
  hemi.intensity = 0.6 + 0.55 * day + game.flash * 2.5;
  hemi.color.set('#8193c9').lerp(C2.set('#fff4d6'), day);
  hemi.groundColor.set('#2c3d2a').lerp(C2.set('#5d8a3a'), day);
  const ang = (h - 6) / 12 * Math.PI;
  sunOffset.set(-Math.cos(ang) * 55, Math.max(0.3, Math.sin(ang)) * 60 + 8, 28).lerp(MOON, night);
  glow().emissiveIntensity = 0.3 + 0.35 * night;      // cửa sổ thường: chỉ hơi ấm về đêm
  glowLit().emissiveIntensity = 0.5 + 2.1 * night;    // nhà đang có người ngủ: sáng ấm rõ (game.js đổi vật liệu)
  sky.position.copy(controls.target);
  stars.material.opacity = Math.max(0, night - 0.2) * (1 - wet) * 1.1; moon.material.opacity = Math.max(0, night - 0.1) * (1 - wet * 0.8);
  stars.visible = moon.visible = night > 0.12;
  const rb = game.rainbowT > 0 ? Math.min(1, game.rainbowT / 6, (50 - game.rainbowT) / 4) : 0;
  rainbow.visible = rb > 0.01;
  document.getElementById('rainbowSky').style.opacity = String(photo ? 0 : rb);
  if (rainbow.visible) { rainbow.position.set(controls.target.x, -5, controls.target.z - 95); rainbow.children.forEach(m => { m.material.opacity = rb * 0.45; }); }
  lampMat().emissiveIntensity = 0.4 + 2.6 * night + dusk * 0.6; // đèn lồng, đèn đường, đèn bờ ao: tự sáng khi chiều tối
  const now = performance.now(), flick = Math.sin(now * 0.013) * 0.5 + Math.sin(now * 0.031) * 0.3, fw = game.fwLight;
  if (game.fest) {
    // Lễ hội: đèn trung tâm đổi màu lung linh theo nhịp, loé theo màu pháo hoa
    fireLight.position.set(game.fest.x, 1.6, game.fest.z);
    fireLight.intensity = 6 + night * 14 + Math.sin(now * 0.02) * 2 + (fw ? fw.intensity * 0.25 : 0);
    fireLight.color.setHSL((now * 0.00015) % 1, 0.75, 0.62);
    if (fw && fw.intensity > 1) fireLight.color.lerp(fw.color, Math.min(1, fw.intensity / 60));
  } else {
    fireLight.position.set(CAMP.x, 1.0, CAMP.z);
    fireLight.intensity = game.fireWarm() ? (2.2 + night * 9 + flick * (1 + night * 2)) * (0.9 + 0.1 * game.campLevel) : 0.25 + night * 0.9 + flick * 0.15;
    fireLight.color.set('#ff9a45');
  }
}
const ambient = new Ambient(scene, game);
const particles = new Particles(scene); // bể 30 hạt: khói, tia lửa trại, hạt đất / hạt vàng
game.particles = ambient.particles = particles;
const fireflies = new Fireflies(scene, world, game); // đom đóm ban đêm: bể 30 con, 1 lệnh vẽ
world.campfire.userData.pick = { kind: 'campfire' }; // bấm vào lửa trại (Sinh tồn: nhóm lại lửa)
window.game = game; // tiện gỡ lỗi trong console
window.renderer = renderer; // gỡ lỗi hiệu năng: renderer.info (số lệnh vẽ, shader)

// ---- Vòng chọn đối tượng ----
const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 40), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.9, depthWrite: false }));
ring.rotation.x = -Math.PI / 2; ring.visible = false;
scene.add(ring);
let selected = null;
function select(sel) {
  if (sel && sel.kind === 'merchant') { ui.openTab('merchant', true); sel = null; }
  if (sel && sel.kind === 'fox') { game.shooFox(); sel = null; }
  if (sel && sel.kind === 'shard') { game.pickShard(sel.ref); sel = null; } // chạm tinh thể: nhặt luôn
  if (sel && sel.kind === 'campfire') { if (game.survival && !game.fireWarm()) ui.toast(game.relightFire()); sel = { kind: 'campfire', ref: game.campRef }; } // mở thẻ Lửa trại (nâng cấp)
  if (sel && sel.kind === 'roofcat') { say(sel.ref, sel.ref.state === 'nap' ? 'Meo... zzz 💤' : 'Meo!'); sel = null; }
  if (sel && sel.kind === 'pet') { say(sel.ref, sel.ref.type === 'dog' ? ['Gâu gâu!', 'Gâu! 🐾', 'Ư ử...'][Math.floor(Math.random() * 3)] : ['Meo~', 'Meo meo!', 'Rừ rừ...'][Math.floor(Math.random() * 3)]); sel = null; }
  if (sel && sel.kind === 'villager' && sel.ref.state !== 'sleep') say(sel.ref, game.lineFor(sel.ref));
  if (sel && sel.kind === 'building' && sel.ref.def.workshop && game.readyCount(sel.ref)) collectWorkshop(sel.ref); // bấm Xưởng (hoặc huy hiệu) để thu món
  selected = sel && sel.ref ? sel : null;
  ui.select(selected);
}

function collectWorkshop(b) {
  const r = game.collectWorkshop(b);
  if (r.left) ui.toast(`📦 Kho nông sản đã đầy: còn ${r.left} món chờ ở Xưởng. Bán bớt hàng rồi thu tiếp nhé.`);
  return r;
}

// ---- Vòng phạm vi Độ Ấm Cúng khi đặt đồ trang trí: mesh dựng một lần, chỉ đổi vị trí / tỉ lệ ----
const auraMat = (c, op) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false });
const AURA_M = { warmRing: auraMat('#ffb36b', 0.6), warmDisc: auraMat('#ffcf8a', 0.1), greenRing: auraMat('#8be07a', 0.6), greenDisc: auraMat('#b8f0a0', 0.1), warmHi: auraMat('#ffc070', 0.75), greenHi: auraMat('#9df08a', 0.75) };
const AURA_G = { ring: new THREE.RingGeometry(0.95, 1, 56), disc: new THREE.CircleGeometry(1, 56), square: new THREE.RingGeometry(Math.SQRT2 * 0.93, Math.SQRT2, 4, 1, Math.PI / 4) };
const flatMesh = (geo, m) => { const o = new THREE.Mesh(geo, m); o.rotation.x = -Math.PI / 2; o.renderOrder = 2; return o; };
const auraGrp = new THREE.Group(); auraGrp.visible = false; scene.add(auraGrp);
const auraRest = [flatMesh(AURA_G.ring, AURA_M.warmRing), flatMesh(AURA_G.disc, AURA_M.warmDisc)];
const auraFarm = [flatMesh(AURA_G.ring, AURA_M.greenRing), flatMesh(AURA_G.disc, AURA_M.greenDisc)];
auraGrp.add(...auraRest, ...auraFarm);
const hiPool = [], hiGrp = new THREE.Group(); scene.add(hiGrp);
function hiMesh(i, geo, m) { let o = hiPool[i]; if (!o) { o = flatMesh(geo, m); hiPool.push(o); hiGrp.add(o); } o.geometry = geo; o.material = m; o.visible = true; return o; }
// Gọi khi bóng công trình đổi ô (không gọi mỗi khung hình)
function showAura(type, x, z) {
  const a = type ? game.cozyAura(type, x, z) : null;
  auraGrp.visible = !!(a && (a.rest || a.farm));
  let n = 0;
  if (a) {
    auraGrp.position.set(x, 0.08, z);
    for (const o of auraRest) { o.visible = a.rest; o.scale.setScalar(COZY_R.rest); }
    for (const o of auraFarm) { o.visible = a.farm; o.scale.setScalar(COZY_R.farm); }
    for (const f of a.farms) { const o = hiMesh(n++, AURA_G.square, AURA_M.greenHi); o.position.set(f.x, 0.1, f.z); o.scale.setScalar(f.def.size + 0.2); }
    for (const h of a.homes) { const o = hiMesh(n++, AURA_G.square, AURA_M.warmHi); o.position.set(h.x, 0.1, h.z); o.scale.setScalar(h.def.size + 0.25); }
    if (a.camp) { const o = hiMesh(n++, AURA_G.ring, AURA_M.warmHi); o.position.set(CAMP.x, 0.1, CAMP.z); o.scale.setScalar(2.7); }
  }
  for (let i = n; i < hiPool.length; i++) hiPool[i].visible = false;
  return a;
}

// ---- Đặt công trình ----
const ghostOk = new THREE.MeshStandardMaterial({ color: '#7ddc6a', transparent: true, opacity: 0.55, depthWrite: false });
const ghostBad = new THREE.MeshStandardMaterial({ color: '#e2574c', transparent: true, opacity: 0.55, depthWrite: false });
let placing = null;
// ---- Lát lối đá ----
let painting = null;
const brush = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }));
brush.rotation.x = -Math.PI / 2; brush.visible = false; scene.add(brush);
function startPaint(kind = 'path') {
  cancelPlace(); select(null);
  painting = { drag: false, kind };
  controls.enabled = false;
  ui.hint(kind === 'flower' ? 'Trồng hoa: giữ chuột trái và kéo để trồng (2 xu mỗi ô) · chuột phải hoặc Esc để dừng' : 'Lát lối đá: giữ chuột trái và kéo để lát (1 đá mỗi ô) · chuột phải hoặc Esc để dừng');
}
function stopPaint() {
  if (!painting) return;
  painting = null; brush.visible = false; controls.enabled = true; ui.hint(null);
}
function paintAt(e) {
  setMouse(e);
  if (!ray.ray.intersectPlane(plane, hit)) return;
  const ix = Math.floor(hit.x), iz = Math.floor(hit.z);
  brush.visible = true; brush.position.set(ix + 0.5, 0.08, iz + 0.5);
  const fl = painting.kind === 'flower', enough = fl ? game.canAfford({ coins: 2 }) : game.res.stone >= 1;
  brush.material.color.set(game.canPath(ix, iz) && enough ? '#7ddc6a' : '#e2574c');
  if (painting.drag && game.canPath(ix, iz)) {
    const ok = fl ? game.plantFlower(ix, iz) : game.paintPath(ix, iz);
    if (!ok && !enough && !painting.warned) { painting.warned = true; ui.toast(fl ? 'Hết xu để trồng hoa!' : 'Hết đá để lát lối!'); }
  }
}
function startPlace(type) {
  cancelPlace(); stopPaint();
  const model = makeBuilding(type);
  const size = DEFS[type].size * 2;
  const foot = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }));
  foot.rotation.x = -Math.PI / 2; foot.position.y = 0.07;
  const root = new THREE.Group(); root.add(model, foot); root.visible = false;
  scene.add(root);
  placing = { type, root, model, foot, valid: null, x: 0, z: 0, hint: `Đặt ${DEFS[type].name}: bấm chuột trái để xây · giữ Shift để đặt tiếp · chuột phải hoặc Esc để hủy` };
  setGhost(false);
  ui.hint(`Đặt ${DEFS[type].name}: bấm chuột trái để xây · giữ Shift để đặt tiếp · chuột phải hoặc Esc để hủy`);
  select(null);
}
function orientGhost() {
  if (!placing || !DEFS[placing.type].onRiver) return;
  let i = 0, bd = Infinity;
  RIVER.forEach((r, k) => { const d = Math.hypot(r.x - placing.x, r.z - placing.z); if (d < bd) { bd = d; i = k; } });
  const a = RIVER[Math.max(0, i - 1)], c = RIVER[Math.min(RIVER.length - 1, i + 1)];
  placing.model.rotation.y = Math.atan2(-(c.z - a.z), c.x - a.x);
}
function setGhost(valid) {
  if (placing.valid === valid) return;
  placing.valid = valid;
  placing.model.traverse(o => { if (o.isMesh) { o.material = valid ? ghostOk : ghostBad; o.castShadow = false; } });
  if (placing.foot) { placing.foot.material.color.set(valid ? '#7ddc6a' : '#e2574c'); placing.foot.material.opacity = 0.5; }
}
// Xem trước: kiểm tra địa hình dưới chân đế, tô xanh/đỏ và hiện lý do
function previewCheck() {
  const chk = game.checkPlace(placing.type, placing.x, placing.z), afford = game.canAfford(DEFS[placing.type].cost);
  setGhost(chk.ok && afford);
  const a = showAura(placing.type, placing.x, placing.z);
  const zone = a ? [a.farms.length ? `🌿 ${a.farms.length} ruộng` : '', a.camp ? '🔥 lửa trại' : '', a.homes.length ? `🏠 ${a.homes.length} nhà` : ''].filter(Boolean).join(', ') : '';
  ui.hint(chk.ok ? (afford ? placing.hint + (a ? ` · 💗 +${a.pts} Ấm cúng${zone ? ` · trong tầm: ${zone}` : ''}${a.fenceFull ? ' (ruộng đã đủ 2 đoạn hàng rào tính màu mỡ, thêm hoa, đèn hoặc bù nhìn)' : ''}` : '') : '🚫 Không đủ tài nguyên') : `🚫 ${chk.reason}`);
}
function cancelPlace() {
  if (!placing) return;
  scene.remove(placing.root);
  placing = null;
  showAura(null);
  ui.hint(null);
}

// ---- Chuột ----
// ---- Mưa sao băng: bể 6 vệt sáng trên trời đêm (dựng sẵn một lần, chỉ ẩn / hiện; biến tạm dùng chung) ----
const METEOR_GEO = new THREE.CylinderGeometry(0.07, 0.01, 6, 4); METEOR_GEO.rotateX(Math.PI / 2); // đầu sáng hướng +z, đuôi thon
const METEOR_MAT = new THREE.MeshBasicMaterial({ color: '#fff4c8', transparent: true, opacity: 0.85, depthWrite: false, fog: false });
const meteors = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(METEOR_GEO, METEOR_MAT); m.visible = false; m.frustumCulled = false; scene.add(m); return { m, t: 1, life: 1, vx: 0, vy: 0, vz: 0 }; });
const MDIR = new THREE.Vector3();
let meteorT = 0;
function updateMeteors(dt) {
  const on = game.meteorOn() && night > 0.5 && !photo;
  meteorT -= dt;
  if (on && meteorT <= 0) {
    meteorT = 0.5 + Math.random() * 1.3;
    let f = null; for (const o of meteors) if (o.t >= o.life) { f = o; break; }
    if (f) {
      const T = controls.target, a = Math.random() * 6.28;
      f.t = 0; f.life = 0.9 + Math.random() * 0.6; f.vx = Math.cos(a) * 32; f.vz = Math.sin(a) * 10 - 4; f.vy = -16;
      f.m.position.set(T.x + (Math.random() - 0.5) * 90, 48 + Math.random() * 18, T.z - 30 - Math.random() * 40);
      f.m.lookAt(MDIR.set(f.vx, f.vy, f.vz).add(f.m.position)); f.m.visible = true;
    }
  }
  for (const o of meteors) {
    if (o.t >= o.life) { if (o.m.visible) o.m.visible = false; continue; }
    o.t += dt;
    o.m.position.x += o.vx * dt; o.m.position.y += o.vy * dt; o.m.position.z += o.vz * dt;
    const k = Math.max(0.01, 1 - o.t / o.life); o.m.scale.set(k, k, 0.3 + k);
  }
}
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
// ---- Vuốt canh tác ----
const farmPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.26); // mặt luống
const cellHL = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 2.3), new THREE.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0.42, depthWrite: false }));
cellHL.visible = false; scene.add(cellHL);
let farmSwipe = null, farmConsumed = false;
function pickCell(e) {
  if (placing || painting || photo) return null;
  mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera);
  return ray.ray.intersectPlane(farmPlane, hit) ? game.cellAt(hit.x, hit.z) : null;
}
function showCell(c) {
  if (!c) { cellHL.visible = false; cellHL.userData.key = null; return; }
  const p = game.cellPos(c.b, c.i), key = c.b.id + ':' + c.i;
  cellHL.visible = true; cellHL.position.set(p.x, 0.3, p.z);
  if (cellHL.userData.key !== key) { cellHL.userData.key = key; cellHL.scale.set(1.18, 1, 1.08); } // nảy nhẹ khi lướt sang ô mới
}
function swipeCell(c) {
  const key = c.b.id + ':' + c.i;
  if (farmSwipe.last === key) return;
  farmSwipe.last = key;
  const r = game.touchCell(c.b, c.i, farmSwipe.noSow);
  if (r === 'harvest' || r === 'plant') farmSwipe.did++;
  if (r === 'nosow' && !farmSwipe.noSow) { farmSwipe.noSow = true; ui.toast('🌱 Hết hạt giống và không đủ xu mua thêm.'); }
}
renderer.domElement.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  const c = pickCell(e);
  if (!c) return;
  farmSwipe = { last: null, did: 0, noSow: false };
  controls.enabled = false; // ngón tay / chuột bắt đầu trên luống: không kéo bản đồ
  showCell(c); swipeCell(c);
});
renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' || farmSwipe) { const c = pickCell(e); showCell(c); if (farmSwipe && c) swipeCell(c); }
});
const endSwipe = () => { if (!farmSwipe) return; controls.enabled = true; farmConsumed = farmSwipe.did > 0; farmSwipe = null; if (!matchMedia('(hover: hover)').matches) showCell(null); };
renderer.domElement.addEventListener('pointerup', endSwipe, true); // chạy trước bộ xử lý bấm chọn
renderer.domElement.addEventListener('pointercancel', endSwipe);
renderer.domElement.addEventListener('pointerleave', () => { if (!farmSwipe) showCell(null); });
function setMouse(e) { mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera); }
renderer.domElement.addEventListener('pointermove', e => {
  if (painting) return paintAt(e);
  if (!placing) return;
  setMouse(e);
  if (!ray.ray.intersectPlane(plane, hit)) return;
  const p = game.snap(placing.type, hit.x, hit.z);
  if (placing.root.visible && p.x === placing.x && p.z === placing.z) return; // chỉ kiểm tra lại / vẽ lại vòng khi đổi ô
  placing.x = p.x; placing.z = p.z;
  placing.root.position.set(p.x, 0, p.z); placing.root.visible = true;
  orientGhost();
  previewCheck();
});
// ---- Rê chuột (PC): khung sáng trên ô đất dưới con trỏ + tooltip gọn cạnh con trỏ ----
const tileHL = flatMesh(AURA_G.square, new THREE.MeshBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0.75, depthWrite: false }));
tileHL.scale.setScalar(0.5); tileHL.visible = false; scene.add(tileHL);
const tipEl = document.getElementById('hoverTip');
let hoverOn = false, hoverX = 0, hoverY = 0, hoverDirty = false, hoverT = 0, tipText = '';
renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  hoverOn = true; hoverX = e.clientX; hoverY = e.clientY; hoverDirty = true;
  if (!tipEl.classList.contains('hidden')) placeTip();
});
renderer.domElement.addEventListener('pointerleave', () => { hoverOn = false; hideHover(); });
function hideHover() { tileHL.visible = false; if (!tipEl.classList.contains('hidden')) tipEl.classList.add('hidden'); tipText = ''; }
function placeTip() {
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  tipEl.style.left = Math.min(innerWidth - w - 6, hoverX + 16) + 'px';
  tipEl.style.top = Math.min(innerHeight - h - 6, hoverY + 18) + 'px';
}
function tipFor(pk) {
  if (pk.kind === 'villager') {
    const v = pk.ref, m = game.mood(v);
    return `${v.name}\n${game.moodIcon(m)} Tâm trạng ${m}% · ${game.statusOf(v)}`;
  }
  if (pk.kind !== 'building') return '';
  const b = pk.ref, d = b.def;
  if (!b.done) return `${d.icon} ${d.name}\n🔨 Đang xây ${Math.floor(b.progress * 100)}%`;
  if (b.farm) {
    const c = ray.ray.intersectPlane(farmPlane, hit) ? game.cellAt(hit.x, hit.z) : null, cell = c && c.b === b ? b.farm.cells[c.i] : null;
    if (cell && cell.k && CROPS[cell.k]) {
      const C = CROPS[cell.k], st = stageOf(cell.g, true);
      return `${C.icon} ${C.name}${cell.sp ? ' ✨ Đặc biệt' : cell.gold ? ' ⭐ Bội thu' : ''}\n${STAGES[st - 1]} · ${cell.g >= 1 ? 'đã chín' : Math.floor(cell.g * 100) + '%'}`;
    }
    return `${d.icon} ${d.name}\n${b.farm.cur && CROPS[b.farm.cur] ? `${CROPS[b.farm.cur].icon} ${CROPS[b.farm.cur].name} · ${Math.floor(Math.min(1, b.farm.growth) * 100)}%` : '🟫 Ô ruộng đang trống'}`;
  }
  const lv = d.up ? ` · cấp ${b.level || 1}` : '';
  let more = d.cozyPoints ? `\n💗 +${d.cozyPoints} Ấm cúng` : '';
  if (d.pop) {
    let n = 0; for (const v of game.villagers) if (v.home === b) n++;
    const r = game.restOf(b);
    more += `\n🛏️ ${n}/${game.bedsOf(b)} chỗ ở${r ? ` · 🏮 ấm cúng: ngủ hồi sức +${Math.round(r * 100)}%` : ''}`;
  }
  if (b.type === 'bakery') { const bs = game.bakersIn(b); more += bs.length ? `\n🔥 Lò đang nướng · 🧑‍🍳 ${bs.map(o => o.name).join(', ')}` : '\n🌑 Lò nguội · chưa có thợ bánh trong tiệm'; }
  return `${d.icon} ${d.name}${lv}${more}`;
}
function updateHover(dt) {
  hoverT -= dt;
  if (!hoverOn || hoverT > 0) return;
  hoverT = 1 / 15;
  if (!started || placing || painting || photo || farmSwipe || viewer.open) return hideHover();
  setMouse({ clientX: hoverX, clientY: hoverY });
  // Ô đất dưới con trỏ (ẩn khi đang sáng ô luống)
  if (!cellHL.visible && ray.ray.intersectPlane(plane, hit)) { tileHL.visible = true; tileHL.position.set(Math.floor(hit.x) + 0.5, 0.07, Math.floor(hit.z) + 0.5); }
  else tileHL.visible = false;
  if (!hoverDirty && tipText === '') return;
  hoverDirty = false;
  const targets = hoverTargets; targets.length = 0;
  for (const v of game.villagers) if (v.g.visible) targets.push(v.g);
  for (const b of game.buildings) targets.push(b.root);
  let text = '';
  for (const h of ray.intersectObjects(targets, true)) {
    if (!visibleUp(h.object)) continue; // dân đang ngủ (ẩn) không hiện tooltip
    let o = h.object; while (o && !o.userData.pick) o = o.parent;
    if (o) { text = tipFor(o.userData.pick); break; }
  }
  if (text !== tipText) { tipText = text; tipEl.textContent = text; tipEl.classList.toggle('hidden', !text); }
  if (text) placeTip();
}
const hoverTargets = [];
let down = null;
renderer.domElement.addEventListener('pointerdown', e => {
  down = { x: e.clientX, y: e.clientY };
  if (painting && e.button === 0) { painting.drag = true; painting.warned = false; paintAt(e); }
});
addEventListener('pointerdown', () => sound.ensure());
renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
renderer.domElement.addEventListener('pointerup', e => {
  if (farmConsumed) { farmConsumed = false; down = null; return; } // vừa gieo / thu bằng chạm-vuốt: không mở bảng thông tin
  if (painting) { painting.drag = false; if (e.button === 2 && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) stopPaint(); down = null; return; }
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
  down = null;
  if (placing) {
    if (e.button === 2) return cancelPlace();
    if (e.pointerType === 'touch') {
      setMouse(e);
      if (ray.ray.intersectPlane(plane, hit)) {
        const q = game.snap(placing.type, hit.x, hit.z);
        if (!placing.root.visible || q.x !== placing.x || q.z !== placing.z) {
          placing.x = q.x; placing.z = q.z; placing.root.position.set(q.x, 0, q.z); placing.root.visible = true; orientGhost();
          placing.valid = null; previewCheck();
          ui.hint('Chạm lần nữa vào cùng chỗ để xây · chạm chỗ khác để dời');
          return;
        }
      }
    }
    if (e.button !== 0 || !placing.root.visible) return;
    const { type, x, z } = placing, def = DEFS[type];
    if (!game.canAfford(def.cost)) return ui.toast('Không đủ tài nguyên!');
    { const chk = game.checkPlace(type, x, z); if (!chk.ok) return ui.toast(`🚫 ${chk.reason}`); }
    game.spend(def.cost);
    game.place(type, x, z);
    if (def.cozyPoints) game.fx(x, 1.6, z, `+${def.cozyPoints} Ấm cúng`, 'cozy');
    if (!game.jobCount('build')) ui.toast('Cần ít nhất một Thợ xây để hoàn thành công trình.');
    if (e.shiftKey && game.canAfford(def.cost)) { placing.valid = null; setGhost(game.canPlace(type, x, z)); }
    else cancelPlace();
    return;
  }
  if (e.button !== 0) return;
  setMouse(e);
  const targets = [...game.villagers.map(v => v.g), ...game.buildings.map(b => b.root), ...(game.merchant ? [game.merchant.group] : []), ...(game.fox ? [game.fox.g] : []), ...(world.campfire.visible ? [world.campfire] : []), ...(game.caravan ? [game.caravan.g] : []), ...game.shards.map(o => o.m), ...game.pets.map(p => p.g), ...(ambient.roofCat ? [ambient.roofCat.g] : []), ...world.signs.filter(s => s.visible)];
  const hits = ray.intersectObjects(targets, true);
  for (const h of hits) {
    let o = h.object;
    while (o && !o.userData.pick) o = o.parent;
    if (o) return select(o.userData.pick);
  }
  // Tinh thể nhỏ khó chạm trúng: chạm xuống đất gần đó (1,6 ô) cũng nhặt được
  if (game.shards.length && ray.ray.intersectPlane(plane, hit) && game.pickShardNear(hit.x, hit.z, 1.6)) return select(null);
  select(null);
});
addEventListener('keydown', e => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.key === 'Escape') { if (photo) togglePhoto(false); cancelPlace(); stopPaint(); select(null); }
  if (e.key === 'p' || e.key === 'P') togglePhoto();
  if ((e.key === 'n' || e.key === 'N') && game.sleepTime()) game.skipping = true;
  if (['1', '2', '3'].includes(e.key)) ui.setSpeed(+e.key);
  if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey && started && !viewer.open) { e.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); setPaused(!paused); }
  if (e.key === '+' || e.key === '=') zoomBy(0.75);
  if (e.key === '-' || e.key === '_') zoomBy(1.33);
});
const CAM_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']), held = new Set();
addEventListener('keydown', e => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || !CAM_KEYS.has(e.code)) return;
  held.add(e.code); zoomGoal = null;
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());
const KF = new THREE.Vector3(), KR = new THREE.Vector3(), KUP = new THREE.Vector3(0, 1, 0);
function stepKeys(dt) {
  if (!held.size || viewer.open) return;
  const H = k => held.has(k) ? 1 : 0;
  const f = H('KeyW') + H('ArrowUp') - H('KeyS') - H('ArrowDown'), r = H('KeyD') + H('ArrowRight') - H('KeyA') - H('ArrowLeft'), rot = H('KeyQ') - H('KeyE');
  if (f || r) {
    camera.getWorldDirection(KF); KF.y = 0; KF.normalize(); KR.crossVectors(KF, KUP);
    const sp = camera.position.distanceTo(controls.target) * 0.9 * dt, len = Math.hypot(f, r);
    KF.multiplyScalar(f * sp / len).addScaledVector(KR, r * sp / len);
    controls.target.add(KF); camera.position.add(KF);
  }
  if (rot) { camOff.copy(camera.position).sub(controls.target).applyAxisAngle(KUP, rot * 1.6 * dt); camera.position.copy(controls.target).add(camOff); }
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

const sound = new Sound();
// ---- Chất lượng đồ họa ----
// Bậc 2 = PC (bóng cập nhật liên tục, đèn điểm, tỏa sáng), 1 = thường (bóng theo yêu cầu), 0 = nhẹ.
// "Tự động": máy có chuột và màn hình rộng → bậc 2, còn lại bậc 1; máy chậm thì tự hạ từng bậc.
let gfx = 'auto', tier = 1, fpsT = 0, fpsN = 0, fpsWarm = 4, lowWin = 0;
try { gfx = localStorage.getItem('lrx-gfx') || 'auto'; } catch (e) { /* mặc định */ }
const isDesktop = () => matchMedia('(hover: hover) and (pointer: fine)').matches && Math.max(screen.width, screen.height) >= 1000;
// Hậu kỳ: dựng một lần, render target có khử răng cưa (MSAA 4 mẫu); OutputPass áp tone mapping đúng một lần
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.4, 0.5, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const draw = () => { if (tier === 2) composer.render(); else renderer.render(scene, camera); };
function applyGfx(t) {
  tier = t;
  const pr = t === 0 ? 1 : Math.min(devicePixelRatio, t === 2 ? 1.5 : 1.25); // Cao 1,5 > Thường 1,25 > Thấp 1: tự hạ cấu hình thì luôn nhẹ hơn
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight);
  const size = t === 0 ? 1024 : 2048;
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  renderer.shadowMap.autoUpdate = t === 2; // PC: bóng cây đung đưa, bóng cửa mở / đóng theo từng khung hình
  renderer.shadowMap.needsUpdate = true; // bản đồ bóng mới cần vẽ lại
  for (const m of Object.values(world.forest)) m.castShadow = true; // giữ bóng đổ cả ở chế độ nhẹ
  for (const o of lampLights) { o.L.visible = t === 2; o.L.intensity = 0; o.src = null; }
  lightT = 0; lampScanT = 0;
}
const tierOf = mode => mode === 'low' ? 0 : mode === 'high' ? 2 : isDesktop() ? 2 : 1;
function setGfx(mode) {
  gfx = mode;
  try { localStorage.setItem('lrx-gfx', mode); } catch (e) { /* không có bộ nhớ */ }
  applyGfx(tierOf(mode));
  fpsWarm = 4; fpsT = 0; fpsN = 0; lowWin = 0;
}
function watchFps(dt) {
  if (gfx !== 'auto' || tier === 0 || document.hidden) return;
  if (fpsWarm > 0) { fpsWarm -= dt; return; }
  fpsT += dt; fpsN++;
  if (fpsT >= 4) {
    const slow = tier === 2 ? 45 : 28;
    if (fpsN / fpsT < slow) {
      if (++lowWin >= 2) {
        applyGfx(tier - 1); lowWin = 0; fpsWarm = 4;
        ui.toast(tier === 1 ? '🖥️ Máy hơi chậm, đã tắt bớt hiệu ứng ánh sáng cho mượt hơn (chọn lại ở bảng 🔊 › Đồ họa).' : '🖥️ Máy hơi chậm, đã tự giảm độ phân giải cho mượt hơn (vẫn giữ bóng đổ).');
      }
    } else lowWin = 0;
    fpsT = 0; fpsN = 0;
  }
}
// ---- Bể đèn điểm (PC): gán cho nguồn sáng gần camera nhất, giữ chỗ cũ nếu nguồn vẫn còn trong nhóm gần nhất ----
let lightT = 0, lampScanT = 0;
const lampMeshes = [], cands = [], LP = new THREE.Vector3(), LAMP_C = new THREE.Color('#ffb35c'), WIN_C = new THREE.Color('#ffc46b');
// Đang hiện và còn nằm trong cảnh (đèn đã dỡ / đèn lồng lễ hội đã gỡ thì không giữ đèn điểm)
const visibleUp = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === scene) return true; } return false; };
function scanLamps() {
  lampMeshes.length = 0;
  const lm = lampMat(), om = ovenMat(true); // đèn lồng + miệng lò Tiệm Bánh đang nướng (nguồn sáng thật cho bể đèn điểm)
  scene.traverse(o => { if (o.isMesh && (o.material === lm || o.material === om)) lampMeshes.push(o); });
}
function pickLights() {
  const T = controls.target, R2 = LIGHT_R * LIGHT_R;
  let n = 0;
  const add = (src, x, y, z, kind) => {
    const d = (x - T.x) ** 2 + (z - T.z) ** 2; if (d > R2) return;
    const c = cands[n] || (cands[n] = {}); c.src = src; c.x = x; c.y = y; c.z = z; c.d = d; c.kind = kind; n++;
  };
  const lm = lampMat(), om = ovenMat(true);
  for (const m of lampMeshes) { if (!visibleUp(m) || (m.material !== lm && m.material !== om)) continue; m.getWorldPosition(LP); add(m, LP.x, LP.y - 0.1, LP.z, 0); } // lò vừa nguội: nhả đèn ngay, không chờ lần quét sau
  for (const b of game.buildings) if (b.lit && b.done) add(b, b.x, 1.4, b.z + b.def.size * 0.95, 1);
  const list = cands.slice(0, n).sort((a, b) => a.d - b.d).slice(0, LIGHT_N);
  const keep = new Set(list.map(c => c.src));
  for (const o of lampLights) if (o.src && !keep.has(o.src)) o.src = null; // nguồn đã ra khỏi nhóm gần nhất: tắt dần rồi nhường chỗ
  for (const c of list) {
    let o = lampLights.find(p => p.src === c.src);
    if (!o) { o = lampLights.find(p => !p.src && p.L.intensity < 0.05); if (!o) continue; o.src = c.src; o.L.position.set(c.x, c.y, c.z); o.kind = c.kind; o.L.color.copy(c.kind ? WIN_C : LAMP_C); }
    else o.L.position.set(c.x, c.y, c.z); // đèn lồng lễ hội trôi theo dòng sông
    o.want = 1 - Math.max(0, (Math.sqrt(c.d) - LIGHT_R * 0.7) / (LIGHT_R * 0.3)); // mờ dần ở rìa vùng chọn
  }
}
function updateLampLights(dt) {
  if (tier !== 2) return;
  lampScanT -= dt; if (lampScanT <= 0) { lampScanT = 3; scanLamps(); }
  lightT -= dt; if (lightT <= 0) { lightT = 0.5; pickLights(); }
  const glowK = Math.min(1, night * 1.1 + dusk * 0.35), now = performance.now() * 0.001;
  for (const o of lampLights) {
    const flick = 1 + Math.sin(now * 7.3 + o.ph) * 0.06 + Math.sin(now * 13.1 + o.ph * 2) * 0.04; // nhấp nháy nhẹ như lửa nến
    const goal = o.src ? o.want * glowK * (o.kind ? 2.2 : 3.2) * flick : 0;
    o.L.intensity += (goal - o.L.intensity) * Math.min(1, dt * 4);
  }
}
// Cây Đặc biệt: ở mức PC phát sáng tím nhạt hơn về đêm để hiệu ứng tỏa sáng bắt được
const SPC_BASE = new THREE.Color('#6b3fd1'), SPC_PC = new THREE.Color('#c9a6ff');
function updateSpecialGlow() {
  const m = specialCropMat(); if (!m) return;
  if (tier === 2) { m.emissive.copy(SPC_PC); m.emissiveIntensity = 0.35 + night * (0.9 + 0.25 * Math.sin(performance.now() * 0.003)); }
  else if (m.emissiveIntensity !== 0.35 || !m.emissive.equals(SPC_BASE)) { m.emissive.copy(SPC_BASE); m.emissiveIntensity = 0.35; }
}
// Tỏa sáng: dịu ban ngày (cỏ, tuyết không bị lóa), rõ dần khi chiều tối
function updateBloom() {
  if (tier !== 2) return;
  bloom.strength = 0.08 + 0.5 * Math.min(1, night + dusk * 0.4);
}

applyGfx(tierOf(gfx));

// ---- Xưởng mô hình 3D (game tạm dừng khi xem) ----
const viewer = new ModelViewer();
function openViewer() { cancelPlace(); stopPaint(); document.getElementById('help').classList.add('hidden'); viewer.openViewer(); }
document.getElementById('viewerBtn').addEventListener('click', openViewer);
addEventListener('keydown', e => { if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) && (e.key === 'g' || e.key === 'G') && !viewer.open) openViewer(); });

// ---- Màn hình chào ----
let started = false;
document.getElementById('splashPlay').addEventListener('click', () => {
  started = true; sound.ensure();
  document.getElementById('splash').classList.add('hidden');
});

let paused = false;
const pauseBtn = document.getElementById('pauseBtn'), pauseBadge = document.getElementById('pauseBadge');
function setPaused(on) {
  paused = on;
  pauseBtn.classList.toggle('on', on); pauseBtn.textContent = on ? '▶' : '⏸';
  pauseBadge.classList.toggle('hidden', !on);
}
pauseBtn.addEventListener('click', () => setPaused(!paused));
const ui = new UI(game, { setGfx, gfx: () => gfx, startPlace, select, collect: b => collectWorkshop(b), reset, startPaint, exportSave, importSave, copySave, togglePhoto, toggleCreative, creative: CREATIVE, toggleSound: () => { sound.ensure(); return sound.toggle(); }, soundOn: () => sound.on, toggleMusic: () => { sound.ensure(); return sound.toggleMusic(); }, musicOn: () => sound.musicOn, volumes: () => sound.vol, setVolume: (k, v) => { sound.ensure(); sound.setVolume(k, v); } });
game.sfx = (type, x, z) => sound.play(type, x, z, controls.target);
{ const ss = ui.setSpeed.bind(ui); ui.setSpeed = sp => { setPaused(false); ss(sp); }; } // chọn tốc độ (nút / phím 1 2 3) thì chơi tiếp
// Chiều cao thực của thanh HUD trên cùng (có thể xuống 2 hàng) → các khung bên dưới tự dời theo
{ const hudTop = document.getElementById('hudtop'); const setH = () => document.documentElement.style.setProperty('--hudH', hudTop.offsetHeight + 'px'); new ResizeObserver(setH).observe(hudTop); setH(); }
// Khoảng cách từ mép dưới màn hình tới đỉnh thanh menu dưới → bảng Xưởng / Kho / Đơn hàng luôn nằm trên thanh menu
{ const tb = document.getElementById('toolbar'); const setT = () => document.documentElement.style.setProperty('--tbTop', Math.ceil(innerHeight - tb.getBoundingClientRect().top + 8) + 'px'); new ResizeObserver(setT).observe(tb); addEventListener('resize', setT); setT(); }
const minimap = new Minimap(game, camera, controls);
game.onExpand = () => { minimap.drawBg(); renderer.shadowMap.needsUpdate = true; };
// ---- Bóng đổ theo yêu cầu: chỉ vẽ lại bản đồ bóng khi xây / xoá công trình, cây đổ / mọc, mỗi 15 phút giờ game, hoặc khi camera dời xa ----
const SUN_STEP = 8, sunAnchor = new THREE.Vector3(1e9, 0, 1e9);
let shadowQ = -1, wasBusy = false, wasFest = false, sceneKids = -1, moverT = 0;
const MOVER_HZ = 5; // có người / vật đang di chuyển trong vùng bóng: vẽ lại bóng 5 lần mỗi giây để bóng không bị bỏ lại
// Dân làng đang đi / trượt băng, cáo, du khách, thương nhân đang đến / rời đi, thuyền hàng — trong vùng phủ bóng của mặt trời
function moversInShadow() {
  const inZone = (x, z) => Math.abs(x - sunAnchor.x) < 60 && Math.abs(z - sunAnchor.z) < 60;
  for (const v of game.villagers) if ((v.state === 'walk' || v.state === 'skate') && inZone(v.x, v.z)) return true;
  if (game.fox || game.tourist || game.boat) return true;
  return !!(game.merchant && game.merchant.phase !== 'stay');
}
const markShadow = () => { renderer.shadowMap.needsUpdate = true; };
game.shadowDirty = markShadow;
function updateShadows(dt) {
  // Giàn bóng của mặt trời bám camera theo từng bước 8 ô (không trượt mỗi khung hình) → chỉ vẽ lại khi bước sang ô mới
  const ax = Math.round(controls.target.x / SUN_STEP) * SUN_STEP, az = Math.round(controls.target.z / SUN_STEP) * SUN_STEP;
  if (ax !== sunAnchor.x || az !== sunAnchor.z) { sunAnchor.set(ax, 0, az); markShadow(); }
  sun.target.position.copy(sunAnchor); sun.position.copy(sunAnchor).add(sunOffset);
  const q = Math.floor(game.hours() * 4); if (q !== shadowQ) { shadowQ = q; markShadow(); } // mỗi 15 phút giờ game: góc mặt trời đổi
  if (!!game.fest !== wasFest) { wasFest = !!game.fest; markShadow(); } // dựng / dỡ sân lễ hội
  if (scene.children.length !== sceneKids) { sceneKids = scene.children.length; markShadow(); } // có vật thể mới vào / rời bản đồ
  // Đang xây, cây đang đổ / mọc, hoặc có người / vật đang đi: chung một nhịp, tối đa 5 lần mỗi giây
  moverT -= dt;
  if (moverT <= 0) { moverT = 1 / MOVER_HZ; if (game.shadowBusy || moversInShadow()) markShadow(); }
  if (wasBusy && !game.shadowBusy) markShadow(); // vừa xong: vẽ trạng thái cuối cùng
  wasBusy = game.shadowBusy;
}
const fv = new THREE.Vector3(), hudEl = document.getElementById('hud');
// Chữ nổi (+1, +2 Bội thu, +X Ấm cúng...): bể 12 phần tử, đầy thì dùng lại chữ cũ nhất; không tạo / xoá DOM khi vuốt thu hoạch
const floatPool = new DomPool(hudEl, 'ftext', 12), floats = [];
game.fx = (x, y, z, text, cls) => {
  if (photo) return;
  const f = floatPool.take(cls);
  setText(f.el, text);
  replay(f.el);
  f.x = x; f.y = y; f.z = z; f.t = 0;
  if (!f.listed) { f.listed = true; floats.push(f); }
};
// Icon tài nguyên bay từ vị trí trong làng về thanh HUD
game.fly = (x, y, z, k, n, icon) => {
  if (photo || !started) return;
  fv.set(x, y, z).project(camera);
  if (fv.z > 1 || Math.abs(fv.x) > 1.05 || Math.abs(fv.y) > 1.05) return ui.bump(k, n, icon);
  ui.flyFrom((fv.x * 0.5 + 0.5) * innerWidth, (-fv.y * 0.5 + 0.5) * innerHeight, k, n, icon);
};
// ---- Nhãn trạng thái trên đầu dân làng ----
const labels = new Map(), bLabels = new Map();
let labelsOn = true;
try { labelsOn = localStorage.getItem('lrx-labels') !== '0'; } catch (e) { /* mặc định bật */ }
const labelBtn = document.getElementById('labelBtn');
const setLabels = on => { labelsOn = on; labelBtn.style.opacity = on ? '1' : '0.4'; try { localStorage.setItem('lrx-labels', on ? '1' : '0'); } catch (e) { /* bỏ qua */ } };
setLabels(labelsOn);
labelBtn.addEventListener('click', () => setLabels(!labelsOn));
addEventListener('keydown', e => { if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) && (e.key === 'l' || e.key === 'L')) setLabels(!labelsOn); });
const labelNear = [], badgeOn = [];
let labelT = 0, labelStamp = 0, frameId = 0, hasTower = false;
const showEl = (it, on) => { if (it.shown !== on) { it.shown = on; it.el.style.display = on ? '' : 'none'; } };
const labelOf = (map, key, cls) => { let it = map.get(key); if (!it) { const el = document.createElement('div'); el.className = cls; hudEl.prepend(el); it = { el, shown: true }; map.set(key, it); } return it; };
// 4 lần/giây: ai cần nhãn, nội dung nhãn (trạng thái, ❄️ lạnh, 😩 đói), huy hiệu công trình
function refreshLabels() {
  const T = controls.target, show = labelsOn && !photo && started, alert = !photo && started && game.survival, st = ++labelStamp;
  hasTower = game.count('tower') > 0;
  labelNear.length = 0;
  if (show || alert) {
    const starving = game.starving();
    for (const v of game.villagers) {
      if (v.state === 'sleep' || !v.g.visible || !(show || starving || game.isCold(v))) continue; // ngủ / làm trong tiệm (ẩn): không hiện nhãn
      const d = Math.hypot(v.x - T.x, v.z - T.z);
      if (d < 28) { v._ld = d; labelNear.push(v); }
    }
    labelNear.sort((p, q) => p._ld - q._ld);
    const cap = game.fest ? 5 : 16; if (labelNear.length > cap) labelNear.length = cap;
  }
  for (const v of labelNear) {
    v._ls = st;
    const it = labelOf(labels, v, 'vlabel'), txt = game.statusOf(v).split(' ')[0]; // chỉ lấy icon: 🔥 nghỉ, 🪓 đốn gỗ, ❄️ lạnh cóng...
    if (it.t !== txt) { it.t = txt; it.el.textContent = txt; }
  }
  for (const [v, it] of labels) {
    if (v._ls === st) continue;
    showEl(it, false);
    if (!game.villagers.includes(v)) { it.el.remove(); labels.delete(v); } // dân rời làng: bỏ hẳn nhãn
  }
  // Huy hiệu trên công trình: ruộng chín 🧺, công trường 🔨
  badgeOn.length = 0;
  if (show) for (const b of game.buildings) if (Math.hypot(b.x - T.x, b.z - T.z) < 30 && ((b.farm && b.farm.cur && b.farm.growth >= 1) || !b.done || b.upgrading)) badgeOn.push(b);
  for (const b of badgeOn) {
    b._ls = st;
    const it = labelOf(bLabels, b, 'vlabel blabel'), ic = b.farm && b.farm.cur && b.farm.growth >= 1 && b.done ? '🧺' : '🔨';
    if (it.t !== ic) { it.t = ic; it.el.textContent = ic; }
  }
  for (const [b, it] of bLabels) if (b._ls !== st) showEl(it, false);
}
function updateLabels(dt) {
  labelT -= dt;
  if (labelT <= 0) { labelT = 0.25; refreshLabels(); }
  for (const b of badgeOn) {
    const it = bLabels.get(b);
    fv.set(b.x, (b.farm ? 1.6 : b.def.size + 2.2), b.z).project(camera);
    showEl(it, fv.z <= 1);
    if (fv.z <= 1) place(it, (fv.x * 0.5 + 0.5) * innerWidth, (-fv.y * 0.5 + 0.5) * innerHeight);
  }
  const far = camera.position.distanceTo(controls.target) > 75;
  for (const v of labelNear) {
    const it = labels.get(v);
    if (!it) continue;
    fv.set(v.x, v.g.position.y + 2.05, v.z).project(camera);
    const vis = fv.z <= 1 && v._bub !== frameId && v.state !== 'sleep';
    showEl(it, vis);
    if (!vis) continue;
    place(it, (fv.x * 0.5 + 0.5) * innerWidth, (-fv.y * 0.5 + 0.5) * innerHeight);
    if (it.far !== far) { it.far = far; it.el.classList.toggle('far', far); }
  }
}
const bubblePool = new DomPool(hudEl, 'bubble', 6), bubbles = [];
let chatT = 6;
function say(v, text) {
  let b = null;
  for (const o of bubbles) if (o.v === v) b = o;
  if (!b) { b = bubblePool.take(); if (!b.listed) { b.listed = true; bubbles.push(b); } }
  else replay(b.el);
  setText(b.el, text);
  b.v = v; b.t = 0; b.po = undefined;
  v.lastLine = text;
}
function updateBubbles(dt) {
  chatT -= dt;
  if (chatT <= 0) {
    chatT = 8 + Math.random() * 8;
    const near = game.villagers.filter(v => v.state !== 'sleep' && Math.hypot(v.x - controls.target.x, v.z - controls.target.z) < 25);
    if (near.length) { const v = near[Math.floor(Math.random() * near.length)]; say(v, game.lineFor(v)); }
  }
  frameId++;
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.t += dt;
    fv.set(b.v.x, 2.1, b.v.z).project(camera);
    if (b.t > 4 || fv.z > 1 || b.v.state === 'sleep' || !b.v.g.visible || photo || !b.on) { bubblePool.free(b); b.listed = false; bubbles.splice(i, 1); continue; }
    b.v._bub = frameId; // nhãn trên đầu tạm ẩn khi đang nói
    place(b, (fv.x * 0.5 + 0.5) * innerWidth, (-fv.y * 0.5 + 0.5) * innerHeight, Math.min(1, b.t * 5, (4 - b.t) * 2));
  }
}
function updateFloats(dt) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.t += dt;
    fv.set(f.x, f.y + f.t * 1.2, f.z).project(camera);
    if (f.t > 1.6 || fv.z > 1 || !f.on) { floatPool.free(f); f.listed = false; floats.splice(i, 1); continue; }
    place(f, (fv.x * 0.5 + 0.5) * innerWidth, (-fv.y * 0.5 + 0.5) * innerHeight, Math.min(1, 2.2 - f.t * 1.4));
  }
}
ui.toast('Chào mừng đến Làng Rêu Xanh! 🌲');
if (loadFailed) { const m = '⚠️ Bản lưu cũ không tải được nên đã được cất vào bản dự phòng (không bị xóa).'; ui.toast(m); game.note(m); } // ghi cả Nhật ký: banner chỉ hiện 2,5 giây

// ---- Vòng lặp ----
const clock = new THREE.Clock();
const before = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1); // biến dùng chung, không tạo mới mỗi khung hình
renderer.setAnimationLoop(() => {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.1), gdt = started && !viewer.open && !paused ? dt * game.speed : 0;
  watchFps(Math.min(raw, 2));
  world.uniforms.uTime.value += dt;
  stepZoom(dt);
  stepKeys(dt);
  if (auraGrp.visible) { const k = 0.5 + 0.5 * Math.sin(world.uniforms.uTime.value * 3); AURA_M.warmRing.opacity = AURA_M.greenRing.opacity = 0.45 + 0.25 * k; AURA_M.warmHi.opacity = AURA_M.greenHi.opacity = 0.55 + 0.3 * k; }
  if (game.skipping && paused) setPaused(false); // bấm ⏭ Sáng khi đang tạm dừng: chơi tiếp
  if (game.skipping) {
    // tua theo thời gian thật: khoảng 60 giây trong game mỗi giây thật, không phụ thuộc số khung hình
    let left = Math.min(raw, 0.5) * 60;
    while (left > 0 && game.skipping) {
      const st = Math.min(0.5, left); game.update(st, st / 60); left -= st;
      if (!game.sleepTime()) { game.skipping = false; ui.toast('☀️ Chào buổi sáng!'); }
    }
  } else game.update(gdt, dt);
  if (world.flush()) markShadow();
  updateSeason(dt);
  updateLighting(dt);
  weather.update(gdt, dt, game.weather === 'clear' && night < 0.5 && game.season() === 0 ? 'petals' : game.weather === 'clear' && night < 0.5 && game.season() === 2 ? 'drift' : game.weather, controls.target);
  sound.update(dt, game, controls.target, wet, night);
  world.uniforms.uFrozen.value += ((game.season() === 3 ? 1 : 0) - world.uniforms.uFrozen.value) * Math.min(1, dt * 0.3);
  for (const l of world.lilies) l.visible = world.uniforms.uFrozen.value < 0.5;
  controls.maxDistance = hasTower ? 165 : 120;
  controls.maxPolarAngle = photo ? 1.42 : 1.05;
  if (game.fogAmount() < 0.05) scene.fog.far = Math.max(scene.fog.far, controls.maxDistance + 70);
  world.uniforms.uWind.value += ((game.weather === 'storm' ? 3.5 : 1) - world.uniforms.uWind.value) * Math.min(1, dt * 0.5);
  ambient.night = night;
  ambient.update(gdt, dt);
  fireflies.update(dt, night, dusk, controls.target, camera.position.distanceTo(controls.target));
  ui.update(dt);
  minimap.update(dt);
  updateFloats(dt);
  updateBubbles(dt);
  updateLabels(dt);
  particles.update(dt);
  updateMeteors(dt);
  updateLampLights(dt);
  updateSpecialGlow();
  updateBloom();
  updateHover(dt);
  if (cellHL.visible) cellHL.scale.lerp(ONE, Math.min(1, dt * 12));
  controls.update();
  before.copy(controls.target);
  controls.target.x = THREE.MathUtils.clamp(controls.target.x, -115, 115);
  controls.target.z = THREE.MathUtils.clamp(controls.target.z, -115, 115);
  camera.position.add(before.sub(controls.target).negate());
  updateShadows(dt);
  if (selected && !photo) {
    const r = selected.ref;
    const isV = selected.kind === 'villager';
    ring.visible = true;
    ring.position.set(r.x, 0.08, r.z);
    ring.scale.setScalar(isV ? 0.7 : selected.kind === 'zone' ? r.r * 0.95 : r.def.size * 1.45);
    ring.material.opacity = 0.65 + Math.sin(world.uniforms.uTime.value * 4) * 0.25;
  } else ring.visible = false;
  draw();
});
