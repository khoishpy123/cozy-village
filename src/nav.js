// Tìm đường A* trên lưới 1x1: tránh nhà, ao, đá; ưu tiên đi trên lối đất.
import { POND, riverDist, onBridge } from './world.js';

const N = 260, H = 130, ROAD = 0.45;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

export class Nav {
  constructor(world) {
    this.block = new Uint8Array(N * N);
    this.cost = new Float32Array(N * N).fill(1);
    this.g = new Float32Array(N * N); this.came = new Int32Array(N * N);
    this.stamp = new Uint32Array(N * N); this.closed = new Uint32Array(N * N); this.run = 0;
    this.heapI = []; this.heapF = [];
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const wx = x - H + 0.5, wz = z - H + 0.5;
      if (Math.hypot(wx - POND.x, wz - POND.z) < POND.r + 0.4) this.block[z * N + x] = 1;
      if (riverDist(wx, wz) < 2.1) { if (onBridge(wx, wz)) this.cost[z * N + x] = ROAD; else this.block[z * N + x] = 1; }
    }
    for (const pts of world.roads) this.markRoad(pts);
    world.onRoad = pts => this.markRoad(pts);
    for (const r of world.rocks) this.rock(r, 1);
  }
  cell(v) { return Math.max(0, Math.min(N - 1, Math.floor(v + H))); }
  rect(minx, minz, maxx, maxz, d) {
    for (let z = this.cell(minz + 0.01); z <= this.cell(maxz - 0.01); z++)
      for (let x = this.cell(minx + 0.01); x <= this.cell(maxx - 0.01); x++) this.block[z * N + x] += d;
  }
  // Mở đường qua sông cho một cây cầu (tâm x,z; t = hướng dọc sông; n = hướng ngang sông)
  openBridge(x, z, tx, tz, nx, nz) {
    for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
      const dx = gx - H + 0.5 - x, dz = gz - H + 0.5 - z;
      if (Math.abs(dx * tx + dz * tz) < 0.9 && Math.abs(dx * nx + dz * nz) < 3.6) { this.block[gz * N + gx] = 0; this.cost[gz * N + gx] = ROAD; }
    }
  }
  rock(r, d) { this.rect(r.x - 0.9, r.z - 0.9, r.x + 0.9, r.z + 0.9, d); }
  markRoad(pts) {
    for (const p of pts) {
      const cx = this.cell(p.x), cz = this.cell(p.z);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, z = cz + dz;
        if (x < 0 || z < 0 || x >= N || z >= N) continue;
        if (Math.hypot(x - H + 0.5 - p.x, z - H + 0.5 - p.z) < 1.15) this.cost[z * N + x] = ROAD;
      }
    }
  }
  nearestFree(gx, gz) {
    for (let r = 1; r < 8; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const x = gx + dx, z = gz + dz;
      if (x >= 0 && z >= 0 && x < N && z < N && !this.block[z * N + x]) return [x, z];
    }
    return null;
  }
  push(i, f) {
    const I = this.heapI, F = this.heapF;
    let k = I.length; I.push(i); F.push(f);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (F[p] <= f) break;
      I[k] = I[p]; F[k] = F[p]; k = p;
    }
    I[k] = i; F[k] = f;
  }
  pop() {
    const I = this.heapI, F = this.heapF, top = I[0];
    const li = I.pop(), lf = F.pop();
    if (I.length) {
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= I.length) break;
        if (c + 1 < I.length && F[c + 1] < F[c]) c++;
        if (F[c] >= lf) break;
        I[k] = I[c]; F[k] = F[c]; k = c;
      }
      I[k] = li; F[k] = lf;
    }
    return top;
  }
  // Trả về danh sách điểm {x, z}; điểm cuối là đích chính xác.
  path(ax, az, bx, bz) {
    let gx = this.cell(bx), gz = this.cell(bz), end = { x: bx, z: bz };
    if (this.block[gz * N + gx]) {
      const f = this.nearestFree(gx, gz);
      if (f) { [gx, gz] = f; end = { x: gx - H + 0.5, z: gz - H + 0.5 }; }
    }
    const start = this.cell(az) * N + this.cell(ax), goal = gz * N + gx;
    if (start === goal) return [end];
    const run = ++this.run, g = this.g, came = this.came, stamp = this.stamp, closed = this.closed, block = this.block, cost = this.cost;
    this.heapI.length = 0; this.heapF.length = 0;
    const h = i => { const dx = Math.abs(i % N - gx), dz = Math.abs(((i / N) | 0) - gz); return (dx + dz - 0.586 * Math.min(dx, dz)) * 0.8; };
    g[start] = 0; stamp[start] = run; came[start] = -1;
    this.push(start, h(start));
    let found = false, expanded = 0;
    while (this.heapI.length) {
      const cur = this.pop();
      if (closed[cur] === run) continue;
      closed[cur] = run;
      if (cur === goal) { found = true; break; }
      if (++expanded > 70000) break;
      const cx = cur % N, cz = (cur / N) | 0, inside = block[cur] > 0;
      for (const [dx, dz, dl] of DIRS) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        const ni = nz * N + nx;
        if (closed[ni] === run) continue;
        if (!inside && ni !== goal && (block[ni] || (dx && dz && (block[cz * N + nx] || block[nz * N + cx])))) continue;
        const ng = g[cur] + dl * (cost[ni] + cost[cur]) * 0.5 * (inside ? 2 : 1);
        if (stamp[ni] !== run || ng < g[ni]) { stamp[ni] = run; g[ni] = ng; came[ni] = cur; this.push(ni, ng + h(ni)); }
      }
    }
    if (!found) return [end];
    const cells = [];
    for (let c = goal; c !== start && c !== -1; c = came[c]) cells.push(c);
    cells.reverse();
    const pts = [];
    let prev = start, pdx = 99, pdz = 99;
    for (const c of cells) {
      const dx = (c % N) - (prev % N), dz = ((c / N) | 0) - ((prev / N) | 0);
      if (pts.length && dx === pdx && dz === pdz) pts[pts.length - 1] = c; else pts.push(c);
      pdx = dx; pdz = dz; prev = c;
    }
    const out = pts.map(c => ({ x: (c % N) - H + 0.5, z: ((c / N) | 0) - H + 0.5 }));
    out[out.length - 1] = end;
    return out;
  }
}
