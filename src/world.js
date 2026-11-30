// Địa hình, rừng (instanced), cây chặt được, đá, ao và lối đi.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeTreeGeos, makeRock, makeBridge, ball, cyl, box, cone, C, lampMat } from './models.js';

export const WORLD = 260;
const OLD_WORLD = 170; // vùng bản đồ gốc: giữ nguyên cách sinh ngẫu nhiên để không xáo trộn làng cũ
// 4 vùng đất mở rộng của người chơi (chưa mở: rừng tự nhiên; mở bằng xu, gỗ, đá và Điểm Ấm cúng)
export const ZONES = [
  { id: 'east', name: 'Xóm Đông', icon: '🌅', x: 84, z: 8, r: 17 },
  { id: 'south', name: 'Xóm Nam', icon: '🌾', x: 6, z: 86, r: 17 },
  { id: 'west', name: 'Xóm Tây', icon: '🌄', x: -84, z: 10, r: 17 },
  { id: 'north', name: 'Xóm Bắc', icon: '🏔️', x: 8, z: -84, r: 17 },
];
export const inZone = (x, z, pad = 0) => ZONES.find(zn => Math.hypot(x - zn.x, z - zn.z) < zn.r + pad);
export let FLAT_R = 38;
export const POND = { x: -19, z: 17, r: 4.5 };
export const MEADOW = { x: 18, z: 19, r: 6 };
export const ROCKZONE = { x: -21, z: -13, r: 8 };

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, z) => vnoise(x, z) * 0.6 + vnoise(x * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3) * 0.1;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// ---- Dòng sông phía bắc làng ----
const RIVER_PTS = [[-140, -18], [-90, -24], [-60, -30], [-35, -27], [-15, -31], [3, -34], [20, -31], [40, -37], [65, -33], [90, -40], [140, -44]];
export const RIVER = new THREE.CatmullRomCurve3(RIVER_PTS.map(([x, z]) => new THREE.Vector3(x, 0, z))).getSpacedPoints(330).map(v => ({ x: v.x, z: v.z }));
export function riverDist(x, z) {
  if (z > -14 || z < -52) return 99;
  let best = 1e9;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const a = RIVER[i], b = RIVER[i + 1], vx = b.x - a.x, vz = b.z - a.z;
    let t = ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz);
    t = Math.max(0, Math.min(1, t));
    const dx = x - (a.x + vx * t), dz = z - (a.z + vz * t), d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
export const BRIDGE = (() => {
  let i = 0;
  RIVER.forEach((p, k) => { if (Math.abs(p.x - 1) < Math.abs(RIVER[i].x - 1)) i = k; });
  const a = RIVER[i - 1], b = RIVER[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
  const tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
  let nx = -tz, nz = tx;
  if (nz < 0) { nx = -nx; nz = -nz; }
  return { x: RIVER[i].x, z: RIVER[i].z, tx, tz, nx, nz };
})();
export function onBridge(x, z) {
  const dx = x - BRIDGE.x, dz = z - BRIDGE.z;
  return Math.abs(dx * BRIDGE.tx + dz * BRIDGE.tz) < 0.9 && Math.abs(dx * BRIDGE.nx + dz * BRIDGE.nz) < 3.4;
}
// Thác nước: dòng suối từ cao nguyên phía tây bắc đổ xuống vách đá rồi chảy ra sông
export const FALLS = { x: -52, z: -47.6 };
const BROOK = [[-52, -46.4], [-50.5, -38], [-51.5, -29]];
const UPSTREAM = [[-60, -78], [-56, -64], [-52, -50.5]];
function segDist(pts, x, z) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], vx = bx - ax, vz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
    const dx = x - ax - vx * t, dz = z - az - vz * t; best = Math.min(best, dx * dx + dz * dz);
  }
  return Math.sqrt(best);
}
// Núi: vành núi quanh rìa bản đồ và một khối cao nguyên có vách đá ở tây bắc
// Dáng ao uốn lượn bất đối xứng, luôn nằm trong vòng POND.r (vùng cấm xây giữ nguyên theo vòng tròn)
export function pondR(a) { return POND.r * (0.86 + 0.08 * Math.sin(3 * a + 0.7) + 0.06 * Math.sin(5 * a + 2.1)); }
const cliffZ = x => -47.5 + ((fbm(x * 0.045 + 2, 1.3) - 0.5) * 16 + Math.sin(x * 0.1 + 0.6) * 3.2) * smooth(3, 12, Math.abs(x - FALLS.x));
function mountain(x, z) {
  const r = Math.hypot(x, z);
  const edge = smooth(92, 128, r) * (12 + fbm(x * 0.03 + 3, z * 0.03 + 7) * 18);
  const wx = smooth(-110, -94, x) * (1 - smooth(-30, -14, x));
  // Mép núi uốn lượn (nhô ra / lùi vào theo cliffZ); xa thác thì chia hai bậc thềm: bậc thấp ~45% ở mép, bậc cao lùi vào 5–10 ô
  const zc = cliffZ(x), H = 13 + fbm(x * 0.06 + 5, z * 0.06) * 5;
  const terr = smooth(3, 10, Math.abs(x - FALLS.x)), back = 5 + fbm(x * 0.05 + 9, 4.2) * 5;
  const low = smooth(zc + 2.2, zc - 2.6, z), high = smooth(zc - back + 2, zc - back - 2.4, z);
  const mass = wx * H * (low * (1 - 0.55 * terr) + high * 0.55 * terr);
  return Math.max(edge, mass);
}
export function heightAt(x, z) {
  let t = smooth(FLAT_R, FLAT_R + 28, Math.hypot(x, z));
  for (const zn of ZONES) { const d = Math.hypot(x - zn.x, z - zn.z); if (d < zn.r + 16) t = Math.min(t, smooth(zn.r - 2, zn.r + 14, d)); }
  let h = t * (fbm(x * 0.045 + 10, z * 0.045) * 8 - 1);
  const zf = Math.min(1, ...ZONES.map(zn => smooth(zn.r - 2, zn.r + 14, Math.hypot(x - zn.x, z - zn.z))));
  if (x < -10 || Math.hypot(x, z) > 85) h = Math.max(h, mountain(x, z) * zf);
  if (z < -20 && z > -90 && x < -40 && x > -70) {
    const bd = segDist(BROOK, x, z);
    if (bd < 3.5) { const m = 1 - smooth(0.9, 3.5, bd); h = h * (1 - m) - 0.25 * m; }
    const ud = segDist(UPSTREAM, x, z);
    if (ud < 3) { const m = 1 - smooth(0.8, 3, ud); h -= 0.5 * m; }
  }
  const d = riverDist(x, z);
  if (d < 6.5) { const m = 1 - smooth(2.15, 6.5, d); h = h * (1 - m) - 0.4 * m; } // cả bề rộng mặt nước (≤ 2.05) nằm trên đáy sông, bờ vát thoải
  return h;
}
const slopeAt = (x, z) => Math.hypot(heightAt(x + 0.8, z) - heightAt(x - 0.8, z), heightAt(x, z + 0.8) - heightAt(x, z - 0.8));
const noTree = (x, z) => riverDist(x, z) < 4 || Math.hypot(x - POND.x, z - POND.z) < POND.r + 2.5 || Math.hypot(x - FALLS.x, z - FALLS.z) < 6
  || (x < -38 && x > -72 && z < -18 && z > -92 && Math.min(segDist(BROOK, x, z), segDist(UPSTREAM, x, z)) < 3.5)
  || Math.max(slopeAt(x, z), slopeAt(x + 1.6, z), slopeAt(x - 1.6, z), slopeAt(x, z + 1.6), slopeAt(x, z - 1.6)) > 0.75;
const steep = (x, z) => Math.hypot(heightAt(x + 0.8, z) - heightAt(x - 0.8, z), heightAt(x, z + 0.8) - heightAt(x, z - 0.8)) > 1.7;

// Nước động: sông có vệt chảy, ao có sóng lăn tăn (mode 0 = sông, 1 = ao)
function makeWater(uniforms, mode) {
  const m = new THREE.MeshStandardMaterial({ color: '#69b3d4', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uFrozen = mode === 1 ? uniforms.uFrozen : { value: 0 };
    const NL = String.fromCharCode(10);
    sh.vertexShader = 'varying vec2 vFlow;' + NL + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + String.fromCharCode(10) + 'vFlow = uv;');
    const body = mode === 2
      ? 'float w1 = sin(vFlow.y * 16.0 + uTime * 7.0 + sin(vFlow.x * 11.0) * 1.6); float w2 = sin(vFlow.y * 29.0 + uTime * 10.0 + vFlow.x * 8.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.97, 1.0), 0.6);'
      : mode === 0
      ? 'float w1 = 0.0; float w2 = sin(vFlow.y * 1.3 - uTime * 0.9 + vFlow.x * 2.0) * 0.4;'
        + ' float e = abs(vFlow.x * 2.0 - 1.0); diffuseColor.rgb = mix(vec3(0.10, 0.47, 0.56), vec3(0.52, 0.85, 0.79), smoothstep(0.1, 1.0, e * e));'
        + ' float f1 = sin(vFlow.y * 1.6 - uTime * 1.4 + vFlow.x * 3.1); float f2 = sin(vFlow.y * 2.9 - uTime * 2.2 - vFlow.x * 4.3 + 1.7);'
        + ' float foam = smoothstep(0.45, 1.0, f1 * f2) * (1.0 - e * 0.7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 0.97), foam * 0.4 * (1.0 - uFrozen));'
        + ' diffuseColor.a *= smoothstep(1.02, 0.8, e);'
      : 'float r = length(vFlow - 0.5); float w1 = sin(r * 14.0 - uTime * 1.2) * 0.9; float w2 = sin((vFlow.x + vFlow.y) * 6.0 + uTime * 0.7) * 0.6;'
        + ' float e = clamp(r * 2.0, 0.0, 1.0); diffuseColor.rgb = mix(vec3(0.13, 0.48, 0.58), vec3(0.58, 0.87, 0.80), smoothstep(0.3, 1.0, e)); diffuseColor.a *= smoothstep(1.02, 0.86, e);';
    sh.fragmentShader = 'uniform float uTime; uniform float uFrozen; varying vec2 vFlow;' + NL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + String.fromCharCode(10) + body +
      ' float spark = smoothstep(0.82, 1.0, w1 * 0.65 + w2 * 0.35); diffuseColor.rgb *= 0.94 + 0.08 * w2; diffuseColor.rgb += spark * 0.2 * (1.0 - uFrozen); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.88, 0.94) + 0.03 * w2, uFrozen);');
  };
  return m;
}

function addWind(material, uniforms) {
  material.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTime: uniforms.uTime, uSeasonColor: uniforms.uSeasonColor, uSeasonAmt: uniforms.uSeasonAmt, uPineAmt: uniforms.uPineAmt });
    sh.fragmentShader = 'uniform vec3 uSeasonColor; uniform float uSeasonAmt; uniform float uPineAmt;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float leaf = step(vColor.r * 1.4, vColor.g);
      float isRound = step(0.3, vColor.r / max(vColor.g, 0.001));
      float vr = fract(sin(dot(vColor.rgb, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      diffuseColor.rgb = mix(diffuseColor.rgb, uSeasonColor * (0.75 + 0.5 * vr), leaf * mix(uPineAmt, uSeasonAmt, isRound));`);
    sh.uniforms.uWind = uniforms.uWind;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', SWAY_GLSL);
  };
}
// Cây lắc theo gió: dùng chung cho vật liệu cây và vật liệu bóng của cây (để bóng đung đưa cùng tán lá)
const SWAY_GLSL = `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 wp = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
      #else
        vec2 wp = vec2(modelMatrix[3][0], modelMatrix[3][2]);
      #endif
      float gust = 0.55 + 0.45 * sin(uTime * 0.33 + wp.x * 0.03);
      float sway = sin(uTime * 1.2 + wp.x * 0.25 + wp.y * 0.18) * 0.03 * uWind * gust * max(position.y - 0.6, 0.0);
      transformed.x += sway; transformed.z += sway * 0.5;`;
// Vật liệu chiều sâu cho bản đồ bóng của cây (một vật liệu dùng chung cho cả rừng và cây chặt được)
function windDepth(uniforms) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = uniforms.uTime; sh.uniforms.uWind = uniforms.uWind;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', SWAY_GLSL);
  };
  return m;
}

export function createWorld(scene) {
  const rand = mulberry32(816);
  const uniforms = {
    uTime: { value: 0 }, uWind: { value: 1 }, uFrozen: { value: 0 }, uSeasonColor: { value: new THREE.Color('#77b850') }, uSeasonAmt: { value: 0 }, uPineAmt: { value: 0 },
    uGroundColor: { value: new THREE.Color('#86b94f') }, uGroundAmt: { value: 0 },
  };

  // ---- Kết cấu mặt đất vẽ bằng canvas (cỏ, lối đi, bờ ao) ----
  const TEX = 2560, U = TEX / WORLD;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEX;
  const ctx = canvas.getContext('2d');
  const px = v => (v + WORLD / 2) * U;
  ctx.fillStyle = '#86b94f'; ctx.fillRect(0, 0, TEX, TEX);
  const blot = ['#7db049', '#8dc056', '#96c75e', '#78a845'];
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = blot[i % 4]; ctx.beginPath();
    ctx.arc(rand() * TEX, rand() * TEX, 20 + rand() * 90, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 0.45;
  for (let i = 0; i < 16000; i++) { ctx.fillStyle = rand() < 0.5 ? '#6e9f3e' : '#a6d16c'; ctx.fillRect(rand() * TEX, rand() * TEX, 2, 4); }
  ctx.globalAlpha = 1;
  const grd = ctx.createRadialGradient(TEX / 2, TEX / 2, (FLAT_R - 6) * U, TEX / 2, TEX / 2, (FLAT_R + 14) * U);
  grd.addColorStop(0, 'rgba(50,90,35,0)'); grd.addColorStop(1, 'rgba(50,90,35,0.45)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, TEX, TEX);
  for (const zn of ZONES) {
    const zg = ctx.createRadialGradient(px(zn.x), px(zn.z), 0, px(zn.x), px(zn.z), (zn.r + 8) * U);
    zg.addColorStop(0, 'rgba(134,185,79,0.75)'); zg.addColorStop(0.7, 'rgba(134,185,79,0.55)'); zg.addColorStop(1, 'rgba(134,185,79,0)');
    ctx.fillStyle = zg; ctx.fillRect(0, 0, TEX, TEX);
  }
  {
    // Viền cát quanh ao: đậm ẩm sát nước, nhạt dần và hoà vào cỏ
    const ring = (k, col) => { ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i <= 64; i++) { const a = i / 64 * 6.2832, r = pondR(a) + k; const X = px(POND.x + Math.cos(a) * r), Y = px(POND.z + Math.sin(a) * r); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); } ctx.fill(); };
    ring(2.4, 'rgba(216,197,142,0.18)'); ring(1.8, 'rgba(216,197,142,0.3)'); ring(1.25, 'rgba(214,195,140,0.55)'); ring(0.7, 'rgba(206,186,132,0.85)'); ring(0.25, 'rgba(178,160,112,0.9)');
  }
  for (const [w, c] of [[6.6, 'rgba(78,118,56,0.22)'], [4.8, 'rgba(112,98,70,0.38)']]) {
    ctx.strokeStyle = c; ctx.lineWidth = w * U; ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath(); RIVER.forEach((q, i) => (i ? ctx.lineTo(px(q.x), px(q.z)) : ctx.moveTo(px(q.x), px(q.z)))); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;

  // ---- Mạng lưới đường đất ----
  // Mọi đoạn đường được gom lại (dạng Bézier) rồi vẽ lại cả mạng một lần trên nền cỏ sạch:
  // cùng một màu đặc nên các ngã ba/ngã tư nối liền, không chồng nét, độ rộng đồng đều.
  const base = document.createElement('canvas'); base.width = base.height = TEX;
  const bctx = base.getContext('2d');
  bctx.drawImage(canvas, 0, 0);
  const paths = [], stones = [];
  const plazas = [{ x: 1, z: 9.5, rx: 3.7, rz: 3.1 }];
  const hubPts = [[]];
  const OUT = 3.0, IN = 2.4;
  let dirty = true;
  const hsh = (a, b, c = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };
  const bez = (q, t) => { const u = 1 - t; return { x: u * u * u * q.ax + 3 * u * u * t * q.c1x + 3 * u * t * t * q.c2x + t * t * t * q.bx, z: u * u * u * q.az + 3 * u * u * t * q.c1z + 3 * u * t * t * q.c2z + t * t * t * q.bz }; };
  const tangent = (q, t) => { const a2 = bez(q, Math.max(0, t - 0.01)), b2 = bez(q, Math.min(1, t + 0.01)), l = Math.hypot(b2.x - a2.x, b2.z - a2.z) || 1; return { nx: -(b2.z - a2.z) / l, nz: (b2.x - a2.x) / l }; };
  function drawPath(ax, az, bx, bz, hub = -1, ctrl = null) {
    const len = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / len, nz = (bx - ax) / len;
    const h = k => { const v = Math.sin(ax * 12.9 + az * 78.2 + bx * 3.1 + bz * 7.7 + k * 19.3) * 43758.5; return (v - Math.floor(v)) - 0.5; };
    const amp = Math.min(len * 0.12, 0.9), w1 = h(1) * amp * 2, w2 = h(2) * amp * 2;
    const q = ctrl ? { ax, az, bx, bz, len, ...ctrl } : { ax, az, bx, bz, len,
      c1x: ax + (bx - ax) * 0.33 + nx * w1, c1z: az + (bz - az) * 0.33 + nz * w1,
      c2x: ax + (bx - ax) * 0.66 + nx * w2, c2z: az + (bz - az) * 0.66 + nz * w2 };
    paths.push(q);
    const n = Math.max(2, Math.ceil(len)), pts = [];
    for (let i = 0; i <= n; i++) pts.push(bez(q, i / n));
    roads.push(pts);
    if (hub >= 0) hubPts[hub].push(...pts);
    world.pathVersion++;
    if (world.onRoad) world.onRoad(pts);
    dirty = true;
    return pts;
  }
  // Thêm một sân (trung tâm xóm) và trả về chỉ số của nó
  function addPlaza(x, z, rx, rz) {
    plazas.push({ x, z, rx, rz }); hubPts.push([]);
    const pts = [];
    for (let i = 0; i < 32; i++) { const a = i / 32 * 6.283; pts.push({ x: x + Math.cos(a) * rx, z: z + Math.sin(a) * rz }); }
    roads.push(pts); if (world.onRoad) world.onRoad(pts);
    dirty = true; world.pathVersion++;
    return plazas.length - 1;
  }
  // Nối một công trình vào mạng đường bằng một nhánh ngắn (bỏ qua nếu ở quá xa trung tâm)
  function connect(bx, bz, size, hub = 0, maxLen = 13) {
    const pl = plazas[hub];
    const e = size + 0.35;
    const sx = Math.max(bx - e, Math.min(bx + e, pl.x)), sz = Math.max(bz - e, Math.min(bz + e, pl.z));
    const a = Math.atan2((sz - pl.z) / pl.rz, (sx - pl.x) / pl.rx);
    let best = { x: pl.x + Math.cos(a) * pl.rx, z: pl.z + Math.sin(a) * pl.rz }, bd = Math.hypot(best.x - sx, best.z - sz), bdir = null;
    const list = hubPts[hub];
    list.forEach((q, i) => {
      const d = Math.hypot(q.x - sx, q.z - sz);
      if (d < bd - 0.5 && Math.abs(q.x - bx) + Math.abs(q.z - bz) > size + 1.5) { bd = d; best = q; const o = list[Math.max(0, i - 1)], n2 = list[Math.min(list.length - 1, i + 1)]; bdir = { x: n2.x - o.x, z: n2.z - o.z }; }
    });
    if (bd > maxLen || bd < 0.6) return null;
    // hướng rời công trình: vuông góc với cạnh gần nhất
    let ox = sx - bx, oz = sz - bz; if (Math.abs(ox) > Math.abs(oz)) { ox = Math.sign(ox); oz = 0; } else { oz = Math.sign(oz) || 1; ox = 0; }
    // hướng nhập vào mạng: hướng ra khỏi tâm sân, hoặc vuông góc với nhánh đang nối
    let ix = best.x - pl.x, iz = best.z - pl.z;
    if (bdir) { ix = -bdir.z; iz = bdir.x; if (ix * (sx - best.x) + iz * (sz - best.z) < 0) { ix = -ix; iz = -iz; } }
    const il = Math.hypot(ix, iz) || 1, k = bd * 0.38;
    return drawPath(sx, sz, best.x, best.z, hub, { c1x: sx + ox * k, c1z: sz + oz * k, c2x: best.x + ix / il * k, c2z: best.z + iz / il * k });
  }
  function drawStone(ix, iz) {
    const x = px(ix), z = px(iz), s2 = U, hh = s2 / 2;
    ctx.globalAlpha = 1; ctx.fillStyle = '#9d978a'; ctx.fillRect(x, z, s2, s2);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const v = 165 + Math.floor(hsh(ix + i * 0.5, iz + j * 0.5, 4) * 35);
      ctx.fillStyle = `rgb(${v},${v - 4},${v - 14})`;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x + i * hh + 1, z + j * hh + 1, hh - 2, hh - 2, 2); else ctx.rect(x + i * hh + 1, z + j * hh + 1, hh - 2, hh - 2);
      ctx.fill();
    }
  }
  function composite() {
    ctx.globalAlpha = 1; ctx.filter = 'none';
    ctx.drawImage(base, 0, 0);
    const main = ctx;
    if (!tmp) { tmp = document.createElement('canvas'); tmp.width = tmp.height = TEX; tctx = tmp.getContext('2d'); }
    tctx.clearRect(0, 0, TEX, TEX);
    { const ctx = tctx;
    ctx.lineCap = ctx.lineJoin = 'round';
    const pass = (w, color, grow) => {
      ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = w * U;
      for (const q of paths) { ctx.beginPath(); ctx.moveTo(px(q.ax), px(q.az)); ctx.bezierCurveTo(px(q.c1x), px(q.c1z), px(q.c2x), px(q.c2z), px(q.bx), px(q.bz)); ctx.stroke(); }
      for (const pl of plazas) { ctx.beginPath(); ctx.ellipse(px(pl.x), px(pl.z), pl.rx * U, pl.rz * U, 0, 0, 7); ctx.stroke(); }
    };
    pass(OUT, '#9b7b4a', 0.3);                          // viền đất sẫm (lún nhẹ so với cỏ)
    pass(IN, '#c99d62', 0);                             // lòng đường nâu vàng ấm
    pass(IN * 0.5, '#d4ad73', -0.6);                    // dải sáng giữa đường (đất nén)
    // hạt đất li ti trong lòng đường
    paths.forEach((q, i) => {
      for (let k = 0, n = Math.ceil(q.len * 16); k < n; k++) {
        const t = hsh(i, k, 1), o = (hsh(i, k, 2) - 0.5) * IN * 0.92, c = bez(q, t), tg = tangent(q, t);
        ctx.globalAlpha = 0.35 + hsh(i, k, 3) * 0.3;
        ctx.fillStyle = hsh(i, k, 5) < 0.5 ? '#a9824f' : '#e2c48f';
        ctx.fillRect(px(c.x + tg.nx * o) - 1, px(c.z + tg.nz * o) - 1, 2, 2);
      }
    });
    for (const pl of plazas) for (let k = 0; k < 140; k++) {
      const a = hsh(k, 7) * 6.283, o = (hsh(k, 8) - 0.5) * IN * 0.9;
      ctx.globalAlpha = 0.35 + hsh(k, 9) * 0.3; ctx.fillStyle = hsh(k, 10) < 0.5 ? '#a9824f' : '#e2c48f';
      ctx.fillRect(px(pl.x + Math.cos(a) * (pl.rx + o)) - 1, px(pl.z + Math.sin(a) * (pl.rz + o)) - 1, 2, 2);
    }
    ctx.globalAlpha = 1;
    }
    main.filter = 'blur(3px)'; main.drawImage(tmp, 0, 0); main.filter = 'none';
    for (const [ix, iz] of stones) drawStone(ix, iz);
    tex.needsUpdate = true;
  }
  let tmp = null, tctx = null;
  // ---- Đồ trang trí ven đường: sỏi, đá cuội dẹt, cụm cỏ dại (instanced) ----
  const CAP = 2600;
  const tuftGeo = mergeGeometries([0, 1, 2].map(i => { const c = new THREE.ConeGeometry(0.05, 0.38 - i * 0.06, 4); c.rotateZ((i - 1) * 0.35); c.translate((i - 1) * 0.07, 0.17, (i % 2) * 0.05); return c; }));
  const props = {
    pebble: new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 0), new THREE.MeshStandardMaterial({ color: '#a8a49b', flatShading: true, roughness: 0.9 }), CAP),
    flat: new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.27, 0.07, 7), new THREE.MeshStandardMaterial({ color: '#b2ab9e', flatShading: true, roughness: 0.9 }), CAP),
    tuft: new THREE.InstancedMesh(tuftGeo, new THREE.MeshStandardMaterial({ color: '#5f9a3a', flatShading: true, roughness: 0.9 }), CAP),
  };
  for (const m of Object.values(props)) { m.count = 0; m.castShadow = false; m.receiveShadow = true; m.frustumCulled = true; scene.add(m); } // hộp bao tính lại mỗi lần dựng (buildProps)
  props.pebble.castShadow = props.flat.castShadow = true;
  function onRoadSurface(x, z) {
    for (const pts of roads) for (const q of pts) if (Math.abs(q.x - x) < 2 && Math.abs(q.z - z) < 2 && Math.hypot(q.x - x, q.z - z) < IN / 2 + 0.35) return true;
    for (const pl of plazas) { const r = Math.hypot((x - pl.x) / pl.rx, (z - pl.z) / pl.rz); if (Math.abs(r - 1) * Math.min(pl.rx, pl.rz) < IN / 2 + 0.35 || r < 0.75) return true; }
    return false;
  }
  function buildProps() {
    const blocked = world.propBlocked || (() => false), d2 = new THREE.Object3D(), cnt = { pebble: 0, flat: 0, tuft: 0 };
    const put = (kind, x, z, s, ry) => {
      if (cnt[kind] >= CAP) return;
      d2.position.set(x, heightAt(x, z) + (kind === 'flat' ? 0.02 : 0), z); d2.rotation.set(0, ry, 0); d2.scale.set(s, kind === 'pebble' ? s * 0.7 : s, s); d2.updateMatrix();
      props[kind].setMatrixAt(cnt[kind]++, d2.matrix);
    };
    paths.forEach((q, i) => {
      const n = Math.ceil(q.len / 0.8);
      for (let k = 0; k <= n; k++) for (const side of [-1, 1]) {
        const r = hsh(i, k * 2 + (side > 0 ? 1 : 0), 11);
        let kind = null, off = 0;
        if (r < 0.16) { kind = 'tuft'; off = OUT / 2 + 0.2 + hsh(i, k, 12) * 0.45; }
        else if (r < 0.27) { kind = 'pebble'; off = OUT / 2 - 0.1 + hsh(i, k, 13) * 0.35; }
        else if (r < 0.32) { kind = 'flat'; off = OUT / 2 + 0.3 + hsh(i, k, 14) * 0.3; }
        if (!kind) continue;
        const t = k / n, c = bez(q, t), tg = tangent(q, t);
        const x = c.x + tg.nx * off * side, z = c.z + tg.nz * off * side;
        if (onRoadSurface(x, z) || blocked(x, z) || riverDist(x, z) < 2.2 || Math.hypot(x - POND.x, z - POND.z) < POND.r + 1) continue;
        put(kind, x, z, 0.75 + hsh(i, k, 15) * 0.6, hsh(i, k, 16) * 6.28);
        if (kind === 'pebble' && hsh(i, k, 17) < 0.5) put('pebble', x + 0.18, z - 0.12, 0.55, hsh(i, k, 18) * 6.28);
      }
    });
    for (const [kind, m] of Object.entries(props)) { m.count = cnt[kind]; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
  }
  // Đống lửa trại giữa sân làng
  const campfire = new THREE.Group();
  {
    campfire.add(cyl(0.72, 0.75, 0.03, 12, '#4a403a', 0, 0.02, 0));
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, s = 0.17 + ((i * 7) % 5) * 0.018; const st = ball(s, 0, [C.stone, C.stoneDark, '#b9b4aa'][i % 3], Math.cos(a) * 0.88, s * 0.55, Math.sin(a) * 0.88); st.scale.y = 0.7; st.rotation.y = i; campfire.add(st); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.3; campfire.add(ball(0.06, 0, '#ff7a2a', Math.cos(a) * 0.35, 0.06, Math.sin(a) * 0.35)); }
    for (let i = 0; i < 5; i++) { const l = cyl(0.1, 0.1, 1.1, 6, C.trunk, 0, 0.2, 0); l.rotation.set(Math.PI / 2, i * 1.26, 0.35); campfire.add(l); }
    const fl = new THREE.Group();
    fl.add(place2(new THREE.ConeGeometry(0.4, 1.0, 6), '#ff8a2a', 1.3, 0, 0.6, 0), place2(new THREE.ConeGeometry(0.24, 0.7, 6), '#ffd34a', 1.7, 0.08, 0.5, 0.06));
    campfire.add(fl); campfire.userData.flames = fl;
    campfire.position.set(1, 0, 9.5);
    campfire.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(campfire);
  }
  // Băng ghế khúc gỗ quanh lửa trại (luôn hiện, kể cả khi lễ hội) + chỗ ngồi cho dân làng nghỉ
  const campSeats = [];
  {
    const seatsG = new THREE.Group(); seatsG.position.set(1, 0, 9.5);
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * 6.283 + 0.4, r = 2.55, ca = Math.cos(a), sa = Math.sin(a), b = new THREE.Group();
      b.position.set(ca * r, 0, sa * r); b.rotation.y = -a;
      const log = cyl(0.21, 0.23, 1.5, 8, C.wood, 0, 0.24, 0); log.rotation.x = Math.PI / 2;
      const c1 = cyl(0.19, 0.19, 0.03, 8, '#d9b07a', 0, 0.24, 0.76), c2 = cyl(0.19, 0.19, 0.03, 8, '#d9b07a', 0, 0.24, -0.76);
      c1.rotation.x = c2.rotation.x = Math.PI / 2;
      b.add(log, c1, c2, box(0.16, 0.1, 0.12, C.woodDark, 0.12, 0.05, 0.45), box(0.16, 0.1, 0.12, C.woodDark, 0.12, 0.05, -0.45));
      seatsG.add(b);
      for (const t of [-0.4, 0.4]) campSeats.push({ x: 1 + ca * r - sa * t, z: 9.5 + sa * r + ca * t });
    }
    seatsG.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(seatsG);
  }
  function place2(geo, color, ei, x, y, z) { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: ei, flatShading: true })); m.position.set(x, y, z); return m; }
  function flush() { if (!dirty) return false; dirty = false; composite(); buildProps(); return true; } // true: vừa dựng lại sỏi, cỏ, lối đi
  function markDirty() { dirty = true; }
  const roads = [];
  const world = { roads, plazas, onRoad: null, propBlocked: null, pathVersion: 0, camps: [{ x: 1, z: 9.5, r: 2.2 }] };
  // Khu lều trại ven sông, gần đầu cầu phía làng
  const tents = new THREE.Group();
  for (const [x, z, ry, c] of [[-5.5, -27.5, 0.5, '#efe3c4'], [-1.8, -25.2, -0.2, '#e9d8b0'], [4.8, -26.4, -0.6, '#efe3c4']]) {
    const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = ry;
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 2.4, 3, 1, false), new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.95 }));
    shell.rotation.set(Math.PI / 2, 0, Math.PI / 2); shell.position.y = 0.62; shell.castShadow = shell.receiveShadow = true;
    t.add(shell, box(0.08, 1.6, 0.08, C.woodDark, 0, 0.8, 1.25), box(0.08, 1.6, 0.08, C.woodDark, 0, 0.8, -1.25), box(0.55, 0.85, 0.05, '#7a5c3a', 0, 0.42, 1.21));
    tents.add(t); world.camps.push({ x, z, r: 2.1 });
  }
  scene.add(tents);
  roads.push(Array.from({ length: 32 }, (_, i) => { const a = i / 32 * 6.283; return { x: 1 + Math.cos(a) * 3.7, z: 9.5 + Math.sin(a) * 3.1 }; }));

  const g = new THREE.PlaneGeometry(WORLD, WORLD, 260, 260);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
  groundMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uGroundColor: uniforms.uGroundColor, uGroundAmt: uniforms.uGroundAmt });
    sh.fragmentShader = 'uniform vec3 uGroundColor; uniform float uGroundAmt;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float slope = 1.0 - abs(dot(normalize(vNormal), upV)); float rk = smoothstep(0.3, 0.52, slope); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.52, 0.42) * (0.82 + 0.36 * diffuseColor.g), rk);\n diffuseColor.rgb = mix(diffuseColor.rgb, uGroundColor * (0.92 + 0.16 * diffuseColor.g), uGroundAmt);');
  };
  const ground = new THREE.Mesh(g, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);

  // ---- Ao nước ----
  const pondGeo = (() => {
    const sh = new THREE.Shape();
    for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832, r = pondR(a) + 0.15; i ? sh.lineTo(Math.cos(a) * r, -Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, -Math.sin(a) * r); }
    const gg = new THREE.ShapeGeometry(sh, 2), pos = gg.attributes.position, uv = gg.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (POND.r * 2.1), 0.5 + pos.getY(i) / (POND.r * 2.1));
    return gg;
  })();
  const water = new THREE.Mesh(pondGeo, makeWater(uniforms, 1));
  water.rotation.x = -Math.PI / 2; water.position.set(POND.x, 0.05, POND.z); water.receiveShadow = true;
  scene.add(water);
  // Cầu gỗ nhỏ nhô ra mép ao (bờ nam) + đèn lồng ở đầu cầu tự phát sáng khi chiều tối (vật liệu emissive, không dùng PointLight)
  const pondLight = null;
  {
    const a = Math.PI / 2 + 0.35, ca = Math.cos(a), sa = Math.sin(a), pier = new THREE.Group();
    const r0 = POND.r + 0.45, r1 = pondR(a) - 1.6; // bờ (trong vùng cấm xây) → giữa nước
    pier.position.set(POND.x + ca * r0, 0, POND.z + sa * r0); pier.rotation.y = Math.atan2(-ca, -sa);
    const len = r0 - r1;
    for (let k = 0; k < Math.round(len / 0.32); k++) pier.add(box(1.05 + (k % 2) * 0.05, 0.07, 0.28, k % 2 ? C.wood : C.woodLight, 0, 0.24, k * 0.32 + 0.16));
    for (const x of [-0.48, 0.48]) { pier.add(box(0.08, 0.1, len, C.woodDark, x, 0.17, len / 2)); for (const z of [0.2, len / 2, len - 0.15]) pier.add(cyl(0.06, 0.07, 0.6, 6, C.woodDark, x, 0.0, z)); }
    // Đèn lồng: cột gỗ, tay treo, lồng đèn phát sáng
    pier.add(cyl(0.05, 0.06, 1.5, 6, C.woodDark, 0.42, 0.98, len - 0.2), box(0.42, 0.05, 0.05, C.woodDark, 0.26, 1.7, len - 0.2));
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.2), lampMat()); lamp.position.set(0.1, 1.5, len - 0.2); pier.add(lamp);
    pier.add(cone(0.17, 0.12, 4, C.woodDark, 0.1, 1.68, len - 0.2));
    pier.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(pier);
  }
  const lilies = [];
  // Cụm cảnh ven nước dùng InstancedMesh: mỗi loại chỉ 1 draw call
  const inst = (geo, color, items, y, extra = {}) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, ...extra }), items.length), o = new THREE.Object3D();
    items.forEach(([x, z, s, ry, sy = s, yy = null, tilt = 0], i) => { o.position.set(x, yy ?? heightAt(x, z) + y * sy, z); o.rotation.set(tilt, ry, tilt * 0.6); o.scale.set(s, sy, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  };
  const BLADE = new THREE.ConeGeometry(0.06, 1, 3).scale(1, 1, 0.35).translate(0, 0.5, 0), PLUME = new THREE.IcosahedronGeometry(0.05, 0).scale(1, 0.22, 1).translate(0, 0.97, 0);
  const reedClumps = blades => {
    inst(BLADE, '#4f8a3a', blades.filter((_, i) => i % 3 !== 2), 0);
    inst(BLADE, '#c9bd78', blades.filter((_, i) => i % 3 === 2), 0);
    inst(PLUME, '#efe6c8', blades.filter((_, i) => i % 2 === 0), 0);
  };
  {
    const pads = [], pinks = [], reeds = [], heads = [], peb = [], lotus = [];
    for (let i = 0; i < 11; i++) { const a = rand() * 6.28, r = 0.6 + rand() * (pondR(a) - 1.4), x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r; pads.push([x, z, 0.8 + rand() * 0.5, rand() * 6.28, 1, 0.08]); if (i % 3 === 0) pinks.push([x + 0.1, z, 1, 0, 1, 0.14]); else if (i % 3 === 1) lotus.push([x - 0.05, z + 0.05, 1, rand() * 6, 1, 0.1]); }
    const reedCluster = (cx, cz, n) => { for (let k = 0; k < n; k++) { const x = cx + (rand() - 0.5) * 0.35, z = cz + (rand() - 0.5) * 0.35, h = 0.7 + rand() * 0.7; reeds.push([x, z, 1, rand() * 6.28, h, null, (rand() - 0.5) * 0.6]); } };
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28 + rand() * 0.4, r = pondR(a) + 0.3 + rand() * 0.45; reedCluster(POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r, 3 + Math.floor(rand() * 3)); }
    for (let i = 0; i < 34; i++) { const a = rand() * 6.28, r = pondR(a) + 0.8 + rand() * 1.4; peb.push([POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r, 0.6 + rand() * 0.9, rand() * 6, 0.45 + rand() * 0.4]); }
    // Chân vách núi tây bắc: đá cuội, tảng đá và lau sậy dọc mép dưới
    for (let i = 0; i < 14; i++) {
      const x = -92 + rand() * 62, z = cliffZ(x) + 3.6 + rand() * 2.4;
      if (riverDist(x, z) < 2.4 || steep(x, z)) continue;
      if (i % 3 === 0) reedCluster(x, z, 3); else peb.push([x, z, 0.5 + rand() * 0.6, rand() * 6, 0.4 + rand() * 0.3]);
    }
    lilies.push(inst(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 9), '#5f9e45', pads, 0));
    lilies.push(inst(new THREE.IcosahedronGeometry(0.09, 0), '#f6a6c8', pinks, 0));
    lilies.push(inst(new THREE.ConeGeometry(0.13, 0.16, 6).translate(0, 0.08, 0), '#f3a0c4', lotus, 0)); // hoa sen nhỏ
    reedClumps(reeds);
    inst(new THREE.IcosahedronGeometry(0.16, 0), '#9e9a92', peb, 0.05);
  }

  // ---- Mặt nước sông và cây cầu ----
  {
    const vs = [], idx = [], uvs = [];
    let run = 0;
    RIVER.forEach((q, i) => {
      const a = RIVER[Math.max(0, i - 1)], b = RIVER[Math.min(RIVER.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z);
      const w = 1.75 * (1 + 0.1 * Math.sin(i * 0.11) + 0.06 * Math.sin(i * 0.29 + 1.3)), nx = -(b.z - a.z) / l * w, nz = (b.x - a.x) / l * w;
      if (i) run += Math.hypot(q.x - RIVER[i - 1].x, q.z - RIVER[i - 1].z);
      vs.push(q.x + nx, -0.05, q.z + nz, q.x - nx, -0.05, q.z - nz);
      uvs.push(0, run / 3, 1, run / 3);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(vs, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); rg.setIndex(idx); rg.computeVertexNormals();
    const river = new THREE.Mesh(rg, makeWater(uniforms, 0));
    river.receiveShadow = true;
    scene.add(river);
    const br = makeBridge();
    br.position.set(BRIDGE.x, 0, BRIDGE.z); br.rotation.y = Math.atan2(BRIDGE.nx, BRIDGE.nz);
    scene.add(br);
  }

  // ---- Thác nước, suối và đá tảng trên núi ----
  const foam = [];
  {
    const strip = (pts, w, yOff) => {
      const vs = [], idx = [], uvs = [];
      let run = 0, prev = null;
      const dense = [];
      for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 12; k++) { const t = k / 12; dense.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]); }
      dense.push(pts[pts.length - 1]);
      dense.forEach(([x, z], i) => {
        const a = dense[Math.max(0, i - 1)], b = dense[Math.min(dense.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / l * w, nz = (b[0] - a[0]) / l * w;
        if (prev) run += Math.hypot(x - prev[0], z - prev[1]); prev = [x, z];
        vs.push(x + nx, heightAt(x + nx, z + nz) + yOff, z + nz, x - nx, heightAt(x - nx, z - nz) + yOff, z - nz);
        uvs.push(0, run / 3, 1, run / 3);
        if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      });
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(vs, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); gg.setIndex(idx); gg.computeVertexNormals();
      const m = new THREE.Mesh(gg, makeWater(uniforms, 0)); m.receiveShadow = true; scene.add(m);
    };
    strip(BROOK, 1.0, 0.22);
    strip(UPSTREAM, 0.9, 0.35);
    const top = heightAt(FALLS.x, FALLS.z - 2.6) + 0.3, bottom = 0;
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(2.4, top - bottom, 1, 10), makeWater(uniforms, 2));
    fall.material.emissive.set('#6fb2d0'); fall.material.emissiveIntensity = 0.45;
    fall.position.set(FALLS.x, (top + bottom) / 2, FALLS.z + 0.15); scene.add(fall);
    const fall2 = fall.clone(); fall2.scale.set(0.7, 1, 1); fall2.position.z += 0.25; scene.add(fall2);
    const foamItems = [];
    const fr = mulberry32(77);
    // Chỉ 6 cụm đá vừa phải, lún nhẹ xuống đất: kẹp hai bên mép trên và chân thác, điểm thưa ở chân vách
    const cr = mulberry32(4242), rockGeo = new THREE.IcosahedronGeometry(1, 0), rocksA = [], rocksB = [];
    const groundY = (x, z, s) => Math.min(heightAt(x, z), heightAt(x + s * 0.7, z), heightAt(x - s * 0.7, z), heightAt(x, z + s * 0.7), heightAt(x, z - s * 0.7));
    const cluster = (cx, cz, n, s0) => {
      for (let k = 0; k < n; k++) {
        const a = k * 2.3 + cr(), d = k ? 0.55 + cr() * 0.5 : 0, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, sz = s0 * (k ? 0.5 + cr() * 0.3 : 1);
        (k % 2 ? rocksA : rocksB).push([x, z, sz, cr() * 6.28, sz * (0.6 + cr() * 0.25), groundY(x, z, sz) - sz * 0.3, (cr() - 0.5) * 0.25]);
      }
    };
    cluster(FALLS.x - 2.0, FALLS.z - 2.3, 3, 0.75); cluster(FALLS.x + 2.1, FALLS.z - 2.1, 3, 0.7);
    cluster(FALLS.x - 2.7, FALLS.z + 1.5, 4, 0.9); cluster(FALLS.x + 2.8, FALLS.z + 1.3, 3, 0.85);
    for (const x of [-80, -36]) cluster(x, cliffZ(x) + 4.2, 3, 0.95);
    inst(rockGeo, '#8a8b8c', rocksA, 0); inst(rockGeo, '#a09f9b', rocksB, 0);
    {
      // Mỗi mảng là một khối đa giác dẹt, mặt rộng quay theo pháp tuyến sườn núi, tâm chìm vào trong đất nên chỉ lộ mặt cắt
      const slabs = [], sr = mulberry32(5151), N = new THREE.Vector3(), o = new THREE.Object3D();
      const slabGeo = new THREE.DodecahedronGeometry(1, 0), SP = slabGeo.attributes.position, V3 = new THREE.Vector3();
      for (let x = FALLS.x - 16; x <= FALLS.x + 16; x += 1.25) {
        if (Math.abs(x - FALLS.x) < 1.5) continue; // chừa lòng thác
        const zc = cliffZ(x);
        for (let r = 0; r < 4; r++) {
          const xx = x + (sr() - 0.5) * 0.9, zz = zc + 1.8 - r * 1.35 + (sr() - 0.5) * 0.6, h = heightAt(xx, zz);
          const gx = (heightAt(xx + 0.5, zz) - heightAt(xx - 0.5, zz)), gz = (heightAt(xx, zz + 0.5) - heightAt(xx, zz - 0.5));
          if (Math.hypot(gx, gz) < 0.7 || riverDist(xx, zz) < 2.5) continue; // chỉ trên phần dốc
          N.set(-gx, 1, -gz).normalize();
          const sx = 1.3 + sr() * 1.2, sy = 1.1 + sr() * 1.0, sz = 0.55 + sr() * 0.35;
          o.position.set(xx, h, zz).addScaledVector(N, -sz * 0.45);
          o.lookAt(o.position.x + N.x, o.position.y + N.y, o.position.z + N.z); o.rotateZ(sr() * 6.28);
          o.scale.set(sx, sy, sz); o.updateMatrix();
          // Găm chắc: nếu đỉnh thấp nhất của khối còn hở trên mặt đất thì hạ khối xuống
          let low = null; for (let k = 0; k < SP.count; k++) { V3.fromBufferAttribute(SP, k).applyMatrix4(o.matrix); if (!low || V3.y < low.y) low = V3.clone(); }
          const gap = low.y - heightAt(low.x, low.z);
          if (gap > -0.06) { o.position.y -= gap + 0.1; o.updateMatrix(); }
          slabs.push(o.matrix.clone());
        }
      }
      for (const [col, part] of [['#8f8981', 0], ['#a39b90', 1]]) {
        const list = slabs.filter((_, i) => i % 2 === part);
        const m = new THREE.InstancedMesh(slabGeo, new THREE.MeshStandardMaterial({ color: col, flatShading: true, roughness: 0.95 }), list.length);
        list.forEach((mx, i) => m.setMatrixAt(i, mx));
        m.castShadow = true; m.receiveShadow = true; scene.add(m);
      }
    }
    const midY = heightAt(FALLS.x, FALLS.z - 2.6) * 0.5;
    // Thác tầng dưới: lớp nước thứ hai chồng phía trước nửa dưới
    const fall3 = new THREE.Mesh(new THREE.PlaneGeometry(2.0, midY + 0.2, 1, 6), fall.material);
    fall3.position.set(FALLS.x + 0.1, (midY + 0.2) / 2, FALLS.z + 0.55); scene.add(fall3);
    // Hồ xoáy chân thác: nối mềm thác với suối, xoá chỗ giao chữ T
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.3, 20), makeWater(uniforms, 1));
    pool.rotation.x = -Math.PI / 2; pool.position.set(FALLS.x, 0.12, FALLS.z + 1.3); scene.add(pool);
    // Bọt trắng nhấp nhô: mép trên đỉnh thác, ghềnh giữa và vòng quanh hồ chân thác
    const foamMat = new THREE.MeshStandardMaterial({ color: '#f4f8fb', transparent: true, opacity: 0.88, roughness: 0.6, flatShading: true });
    const addFoam = (x, y, z, s, ph) => foamItems.push({ x, y, z, s, ph });
    // Chân thác: hai hàng bọt to nhỏ xen kẽ ngay chỗ màn nước chạm mặt hồ, thêm vài cụm nhỏ loang ra mặt hồ
    for (let i = 0; i < 9; i++) addFoam(FALLS.x + (i - 4) * 0.3, 0.18 + (i % 2) * 0.06, FALLS.z + 0.45 + (i % 3) * 0.08, [0.5, 0.3, 0.42, 0.24, 0.55, 0.28, 0.45, 0.32, 0.4][i], i * 0.8);
    for (let i = 0; i < 6; i++) addFoam(FALLS.x + (i - 2.5) * 0.42, 0.16, FALLS.z + 0.95 + (i % 2) * 0.12, 0.22 + (i % 3) * 0.08, i * 1.3 + 0.5);
    for (let i = 0; i < 5; i++) { const a = 0.4 + i * 0.55; addFoam(FALLS.x + Math.cos(a) * 1.7 - 0.3, 0.14, FALLS.z + 1.3 + Math.sin(a) * 1.1, 0.14 + (i % 2) * 0.06, i * 1.9); }
    foam.mesh = new THREE.InstancedMesh(rockGeo, foamMat, foamItems.length); foam.items = foamItems;
    foam.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(foam.mesh);
    // Ven sông: đá cuội, sỏi, khóm cỏ và lau sậy rải hai bên mép nước (không đặt trên cầu)
    const bank = { peb: [], tuft: [], reed: [], head: [] }, br2 = mulberry32(9090);
    for (let i = 2; i < RIVER.length - 2; i += 3) {
      const q = RIVER[i], a = RIVER[i - 1], b = RIVER[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      if (Math.hypot(q.x - BRIDGE.x, q.z - BRIDGE.z) < 5) continue;
      for (const side of [-1, 1]) {
        const d = 2.05 + br2() * 0.6, x = q.x + nx * d * side + (br2() - 0.5), z = q.z + nz * d * side + (br2() - 0.5), r = br2();
        if (riverDist(x, z) < 1.95) continue;
        if (r < 0.45) bank.peb.push([x, z, 0.5 + br2() * 1.1, br2() * 6, 0.4 + br2() * 0.4]);
        else if (r < 0.8) for (let k = 0; k < 4; k++) bank.tuft.push([x + (br2() - 0.5) * 0.5, z + (br2() - 0.5) * 0.5, 1, br2() * 6, 0.25 + br2() * 0.25, null, (br2() - 0.5) * 0.5]);
        else { const n = 3 + Math.floor(br2() * 3); for (let k = 0; k < n; k++) bank.reed.push([x + (br2() - 0.5) * 0.35, z + (br2() - 0.5) * 0.35, 1, br2() * 6.28, 0.7 + br2() * 0.6, null, (br2() - 0.5) * 0.6]); }
      }
    }
    inst(new THREE.IcosahedronGeometry(0.16, 0), '#9e9a92', bank.peb, 0.05);
    inst(new THREE.ConeGeometry(0.06, 1, 4).translate(0, 0.5, 0), '#6fae4a', bank.tuft, 0);
    reedClumps(bank.reed);
  }

  // ---- Chi tiết thiên nhiên: ven hồ, hoa dại, bụi thấp, đá dưới chân rìa rừng ----
  const deco = { bush: [], rock: [], flower: [], pebble: [] };
  {
    const dr = mulberry32(2024);
    // ven hồ: đá cuội và bụi cỏ làm mép hồ bớt tròn đều
    for (let i = 0; i < 26; i++) {
      const a = dr() * 6.283, r = POND.r + 0.6 + dr() * 1.3, x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r;
      deco[i % 3 === 0 ? 'bush' : i % 3 === 1 ? 'pebble' : 'rock'].push([x, z, 0.5 + dr() * 0.6, dr() * 6]);
    }
    // dải rìa rừng (ngoài vùng xây): bụi thấp, đá nhỏ, hoa dại, sỏi li ti
    for (let i = 0, n = 0; i < 3000 && n < 520; i++) {
      const a = dr() * 6.283, r = FLAT_R + 0.5 + dr() * 16, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (riverDist(x, z) < 3 || inZone(x, z, 1) || Math.hypot(x - POND.x, z - POND.z) < POND.r + 2 || steep(x, z)) continue;
      const k = dr(); n++;
      deco[k < 0.32 ? 'bush' : k < 0.5 ? 'rock' : k < 0.82 ? 'flower' : 'pebble'].push([x, z, 0.6 + dr() * 0.8, dr() * 6]);
    }
    const geos = {
      bush: new THREE.IcosahedronGeometry(0.6, 0), rock: new THREE.DodecahedronGeometry(0.45, 0),
      flower: new THREE.IcosahedronGeometry(0.11, 0), pebble: new THREE.IcosahedronGeometry(0.12, 0),
    };
    const mats = {
      bush: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: false, flatShading: true, roughness: 0.95 }),
      rock: new THREE.MeshStandardMaterial({ color: '#a19d94', flatShading: true, roughness: 0.95 }),
      flower: new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 0.8 }),
      pebble: new THREE.MeshStandardMaterial({ color: '#b9b4aa', flatShading: true, roughness: 0.9 }),
    };
    const dd = new THREE.Object3D(), cc = new THREE.Color(), FL = ['#f6f2e6', '#ffd166', '#f28cb1', '#c39bd3', '#9ad0f5'];
    world.deco = {};
    for (const k of Object.keys(deco)) {
      const list = deco[k], m = new THREE.InstancedMesh(geos[k], mats[k], list.length);
      list.forEach(([x, z, sc, ry], i) => {
        const y = heightAt(x, z);
        dd.position.set(x, y + (k === 'bush' ? 0.15 : k === 'flower' ? 0.16 : 0.03), z); dd.rotation.set(0, ry, 0);
        dd.scale.set(sc, k === 'bush' ? sc * 0.6 : k === 'rock' ? sc * 0.7 : sc * 0.6, sc); dd.updateMatrix(); m.setMatrixAt(i, dd.matrix);
        if (k === 'bush') m.setColorAt(i, cc.set(i % 3 ? '#4f8f3a' : '#3f7a35').multiplyScalar(0.85 + (i % 5) * 0.06));
        if (k === 'flower') m.setColorAt(i, cc.set(FL[i % FL.length]));
      });
      m.castShadow = k === 'bush' || k === 'rock'; m.receiveShadow = true;
      scene.add(m); world.deco[k] = { m, list };
    }
  }

  // ---- Rừng instanced (không tương tác, rất nhẹ) ----
  const tg = makeTreeGeos();
  const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
  addWind(treeMat, uniforms);
  const treeDepth = windDepth(uniforms);
  const lists = { pine: [], round: [] }, corridor = [];
  for (let i = 0; i < 3600; i++) {
    const x = (rand() - 0.5) * OLD_WORLD * 0.98, z = (rand() - 0.5) * OLD_WORLD * 0.98;
    const edge = FLAT_R - 6 + fbm(x * 0.08, z * 0.08) * 14;
    if (Math.hypot(x, z) < edge) continue;
    if (z > 20 && Math.abs(x + (z - 40) * 0.05) < 3.5) { corridor.push([x, z]); continue; } // (trước đây là con đường phía nam)
    const kind = rand() < 0.6 ? 'pine' : 'round';
    const item = { x, z, s: 0.8 + rand() * 0.7, ry: rand() * 6.28, tint: 0.82 + rand() * 0.3 };
    if (riverDist(x, z) < 3.6 || noTree(x, z) || (x < -40 && x > -70 && z < -20 && z > -90 && Math.min(segDist(BROOK, x, z), segDist(UPSTREAM, x, z)) < 3)) item.s = 0;
    item.k = kind;
    lists[kind].push(item);
  }
  // Rừng phần bản đồ mới (dùng bộ ngẫu nhiên riêng)
  const rand2 = mulberry32(4242), half = OLD_WORLD * 0.49;
  for (let i = 0; i < 5200; i++) {
    const x = (rand2() - 0.5) * WORLD * 0.98, z = (rand2() - 0.5) * WORLD * 0.98;
    const kind = rand2() < 0.6 ? 'pine' : 'round';
    const item = { x, z, s: 0.8 + rand2() * 0.7, ry: rand2() * 6.28, tint: 0.82 + rand2() * 0.3, k: kind };
    if (Math.abs(x) < half && Math.abs(z) < half) continue;
    if (z > 20 && Math.abs(x + (z - 40) * 0.05) < 3.5) { corridor.push([x, z]); continue; }
    if (riverDist(x, z) < 3.6 || noTree(x, z) || (x < -40 && x > -70 && z < -20 && z > -90 && Math.min(segDist(BROOK, x, z), segDist(UPSTREAM, x, z)) < 3)) item.s = 0;
    lists[kind].push(item);
  }
  { const cr = mulberry32(555);
    for (const [x, z] of corridor) { const kind = cr() < 0.6 ? 'pine' : 'round'; const item = { x, z, s: 0.8 + cr() * 0.7, ry: cr() * 6.28, tint: 0.82 + cr() * 0.3, k: kind }; if (riverDist(x, z) < 3.6 || noTree(x, z) || Math.hypot(x, z) < 40) item.s = 0; lists[kind].push(item); } }
  const d = new THREE.Object3D(), col = new THREE.Color(), forest = {};
  for (const k of ['pine', 'round']) {
    const list = lists[k];
    const m = new THREE.InstancedMesh(tg[k], treeMat, list.length);
    list.forEach((t, i) => {
      d.position.set(t.x, heightAt(t.x, t.z) - 0.05, t.z); d.rotation.set(0, t.ry, 0); d.scale.setScalar(t.s); d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      const hh = Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453, f = hh - Math.floor(hh);
      m.setColorAt(i, col.setRGB(t.tint * (0.9 + f * 0.2), t.tint * (0.95 + (1 - f) * 0.12), t.tint * (0.86 + ((f * 7) % 1) * 0.22)));
    });
    m.castShadow = m.receiveShadow = true; m.customDepthMaterial = treeDepth;
    scene.add(m);
    forest[k] = m;
  }

  // ---- Cây chặt được (mesh riêng) ----
  const cuttables = [];
  const near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) < p.r + r;
  function spawnCuttable(x, z, r = rand) {
    const kind = r() < 0.55 ? 'pine' : 'round';
    const s = 0.85 + r() * 0.35;
    const mesh = new THREE.Mesh(tg[kind], treeMat);
    const y = heightAt(x, z);
    mesh.position.set(x, y, z); mesh.scale.setScalar(s); mesh.rotation.y = r() * 6.28;
    mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = treeDepth;
    const stump = new THREE.Mesh(tg.stump, treeMat);
    stump.position.set(x, y, z); stump.scale.setScalar(s); stump.visible = false; stump.castShadow = true;
    scene.add(mesh, stump);
    const t = { mesh, stump, x, z, s, state: 'standing', t: 0, shake: 0, reserved: null };
    cuttables.push(t);
    return t;
  }
  for (let tries = 0; cuttables.length < 64 && tries < 4000; tries++) {
    const a = rand() * Math.PI * 2, r = 15 + rand() * 17;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (near(POND, x, z, 2) || near(MEADOW, x, z, 2) || near(ROCKZONE, x, z, 2)) continue;
    if (z > 4 && Math.abs(x) < 3.5) continue;
    if (cuttables.some(t => Math.hypot(t.x - x, t.z - z) < 2.3)) continue;
    spawnCuttable(x, z);
  }
  for (const t of cuttables) if (riverDist(t.x, t.z) < 3) { t.river = true; t.state = 'removed'; t.mesh.visible = t.stump.visible = false; }

  // Dọn cây dọc một con đường mới (rừng instanced và cây chặt được)
  function clearAlong(pts, w) {
    const near = (x, z) => pts.some(q => Math.abs(q.x - x) < w && Math.abs(q.z - z) < w && Math.hypot(q.x - x, q.z - z) < w);
    for (const k of ['pine', 'round']) {
      const m = forest[k];
      let dirty = false;
      lists[k].forEach((t, i) => {
        if (t.s > 0 && near(t.x, t.z)) {
          t.s = 0; dirty = true;
          d.position.set(t.x, -5, t.z); d.scale.setScalar(0.0001); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
        }
      });
      if (dirty) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
    }
    for (const t of cuttables) if (t.state !== 'removed' && near(t.x, t.z)) { t.road = true; t.state = 'removed'; t.mesh.visible = t.stump.visible = false; }
  }
  // Mở vùng đất: dọn rừng nền ở giữa vùng (chừa một vòng cây ở mép)
  function clearZone(zn) {
    for (const k of ['pine', 'round']) {
      const m = forest[k];
      let dirty = false;
      lists[k].forEach((t, i) => {
        if (t.s > 0 && Math.hypot(t.x - zn.x, t.z - zn.z) < zn.r - 1) {
          t.s = 0; dirty = true;
          d.position.set(t.x, -5, t.z); d.scale.setScalar(0.0001); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
        }
      });
      if (dirty) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
    }
  }
  // Mở một khu: thêm cây chặt được và đá (sinh cố định theo thứ tự mở)
  function unlockZone(zn, order) {
    const zr = mulberry32(7000 + order * 31);
    let n = 0;
    for (let tries = 0; n < 14 && tries < 400; tries++) {
      const a = zr() * 6.28, r = zn.r * (0.55 + zr() * 0.4), x = zn.x + Math.cos(a) * r, z = zn.z + Math.sin(a) * r;
      if (cuttables.some(t => Math.hypot(t.x - x, t.z - z) < 2.3) || riverDist(x, z) < 3) continue;
      spawnCuttable(x, z, zr); n++;
    }
    const placed = [];
    for (let tries = 0; placed.length < 3 && tries < 100; tries++) {
      const a = zr() * 6.28, r = zn.r * (0.3 + zr() * 0.5), x = zn.x + Math.cos(a) * r, z = zn.z + Math.sin(a) * r;
      if (placed.some(o => Math.hypot(o.x - x, o.z - z) < 3) || cuttables.some(t => t.state === 'standing' && Math.hypot(t.x - x, t.z - z) < 2)) continue;
      placed.push(spawnRock(x, z));
    }
    return placed;
  }
  // Biển gỗ ở giữa mỗi khu chưa mở
  const signs = ZONES.map(zn => {
    const g = new THREE.Group();
    g.add(box(0.14, 2.0, 0.14, C.woodDark, 0, 1.0, 0), box(1.6, 0.8, 0.1, C.woodLight, 0, 1.7, 0.05), box(0.5, 0.5, 0.12, '#c9493b', 0, 1.7, 0.12));
    g.add(cyl(0.05, 0.05, 1.6, 4, C.woodDark, 0.8, 2.6, 0), box(0.6, 0.35, 0.03, '#e5ac36', 1.1, 3.2, 0));
    g.position.set(zn.x, heightAt(zn.x, zn.z), zn.z);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.userData.pick = { kind: 'zone', ref: zn };
    scene.add(g);
    return g;
  });

  // Mở rộng vùng xây dựng: làm phẳng đất, dọn rừng, thêm cây chặt được
  function expand(newR, lvl) {
    FLAT_R = newR;
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    pos.needsUpdate = true; g.computeVertexNormals();
    const er = mulberry32(5000 + lvl);
    let added = 0;
    for (const k of ['pine', 'round']) {
      const m = forest[k];
      lists[k].forEach((t, i) => {
        const r = Math.hypot(t.x, t.z);
        if (t.s > 0 && r < newR - 3 + fbm(t.x * 0.08, t.z * 0.08) * 6) {
          t.s = 0;
          if (added < 30 && er() < 0.15 && r < newR - 2 && riverDist(t.x, t.z) > 3) { spawnCuttable(t.x, t.z, er); added++; }
        }
        d.position.set(t.x, heightAt(t.x, t.z) - 0.05, t.z); d.rotation.set(0, t.ry, 0); d.scale.setScalar(t.s || 0.0001); d.updateMatrix();
        m.setMatrixAt(i, d.matrix);
      });
      m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
    }
    for (const { m, list } of Object.values(world.deco || {})) {
      list.forEach(([x, z], i) => { if (Math.hypot(x, z) < newR) { d.position.set(0, -50, 0); d.scale.setScalar(0.0001); d.rotation.set(0, 0, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); } });
      m.instanceMatrix.needsUpdate = true;
    }
    const grd2 = bctx.createRadialGradient(TEX / 2, TEX / 2, (newR - 12) * U, TEX / 2, TEX / 2, (newR + 2) * U);
    grd2.addColorStop(0, 'rgba(134,185,79,0)'); grd2.addColorStop(0.6, 'rgba(134,185,79,0.35)'); grd2.addColorStop(1, 'rgba(134,185,79,0)');
    bctx.fillStyle = grd2; bctx.fillRect(0, 0, TEX, TEX); dirty = true;
  }

  // ---- Đá ----
  const rocks = [];
  function spawnRock(x, z) {
    const group = makeRock(rand);
    group.position.set(x, 0, z); group.rotation.y = rand() * 6.28;
    scene.add(group);
    const r = { group, x, z, stone: 40, max: 40, workers: 0 };
    rocks.push(r);
    return r;
  }
  function rockSpot() {
    for (let i = 0; i < 40; i++) {
      const a = rand() * 6.28, r = Math.sqrt(rand()) * ROCKZONE.r;
      const x = ROCKZONE.x + Math.cos(a) * r, z = ROCKZONE.z + Math.sin(a) * r;
      if (!rocks.some(o => Math.hypot(o.x - x, o.z - z) < 2.6) && riverDist(x, z) > 3) return { x, z };
    }
    return null;
  }
  for (let i = 0; i < 9; i++) { const p = rockSpot(); if (p) spawnRock(p.x, p.z); }

  // vài bụi hoa dại cho sinh động
  const wild = ['#f6f2e6', '#ffd166', '#f28cb1', '#c39bd3'];
  for (let i = 0; i < 70; i++) {
    const a = rand() * 6.28, r = 8 + rand() * 28;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (near(POND, x, z, 1)) continue;
    const f = ball(0.09, 0, wild[i % 4], x, 0.12, z); f.castShadow = false;
    scene.add(f);
  }

  // Lối đá do người chơi lát: mỗi ô 1x1
  function paintStone(ix, iz) {
    stones.push([ix, iz]); drawStone(ix, iz); tex.needsUpdate = true; world.pathVersion++;
  }
  function paintStoneOld(ix, iz) {
    const x = px(ix), z = px(iz), s = U;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#9d978a'; ctx.fillRect(x, z, s, s);
    const h = s / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const v = 165 + Math.floor(Math.random() * 35);
      ctx.fillStyle = `rgb(${v},${v - 4},${v - 14})`;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x + i * h + 1, z + j * h + 1, h - 2, h - 2, 2); else ctx.rect(x + i * h + 1, z + j * h + 1, h - 2, h - 2);
      ctx.fill();
    }
    tex.needsUpdate = true;
  }
  return Object.assign(world, { flush, markDirty, connect, addPlaza, campfire, campSeats, pondLight, paintStone, expand, lilies, forest, foam, clearAlong, clearZone, unlockZone, signs, ground, uniforms, drawPath, cuttables, rocks, spawnRock, rockSpot, rand, treeMat });
}
