// Lớp dữ liệu địa hình + kiểm tra vị trí xây (tách khỏi phần vẽ và giao diện).
// Mỗi ô 1x1 trên bản đồ được gán một loại vùng: grass, path, water, bridge, blocked, camp_zone.
import { FLAT_R, POND, riverDist, onBridge, heightAt } from './world.js';

export const TERRAIN = ['grass', 'path', 'water', 'bridge', 'blocked', 'camp_zone'];
const [GRASS, PATH, WATER, BRIDGE, BLOCKED, CAMP] = [0, 1, 2, 3, 4, 5];
export const REASON = {
  path: 'Đè lên đường đi',
  water: 'Không thể xây trên sông hay ao',
  bridge: 'Không thể xây trên cầu',
  blocked: 'Vướng rừng, đá hoặc vách dốc',
  outside: 'Ngoài vùng xây dựng (rừng)',
  camp_zone: 'Đè lên khu lều trại / lửa trại',
  occupied: 'Vướng công trình khác',
  rock: 'Vướng tảng đá',
  grass: 'Công trình này phải đặt trên mặt sông',
};
const N = 260, H = 130;

export class Terrain {
  constructor(world, game) {
    this.world = world; this.game = game;
    this.base = new Uint8Array(N * N);   // lớp tĩnh: cỏ, nước, cầu, rừng/dốc, khu trại
    this.path = new Uint8Array(N * N);   // lớp động: đường mòn, sân, lối đá
    this.pathVer = -1;
    this.rebuild();
  }
  cell(v) { return Math.max(0, Math.min(N - 1, Math.floor(v + H))); }
  rebuild() {
    const camps = this.world.camps || [];
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
      const x = ix - H + 0.5, z = iz - H + 0.5;
      let t = GRASS;
      const rv = riverDist(x, z);
      if (rv < 2.0) t = onBridge(x, z) ? BRIDGE : WATER;
      else if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.6) t = WATER;
      else if (!this.game.inBuildArea(x, z)) t = BLOCKED;
      else if (Math.abs(heightAt(x + 0.5, z) - heightAt(x - 0.5, z)) + Math.abs(heightAt(x, z + 0.5) - heightAt(x, z - 0.5)) > 0.9) t = BLOCKED;
      else if (camps.some(c => Math.hypot(x - c.x, z - c.z) < c.r)) t = CAMP;
      this.base[iz * N + ix] = t;
    }
  }
  refreshPaths() {
    if (this.pathVer === this.world.pathVersion) return;
    this.pathVer = this.world.pathVersion;
    this.path.fill(0);
    const mark = (x, z, r) => {
      for (let iz = this.cell(z - r); iz <= this.cell(z + r); iz++) for (let ix = this.cell(x - r); ix <= this.cell(x + r); ix++)
        if (Math.hypot(ix - H + 0.5 - x, iz - H + 0.5 - z) < r) this.path[iz * N + ix] = 1;
    };
    for (const pts of this.world.roads) for (const q of pts) mark(q.x, q.z, 1.25);
    for (const pl of this.world.plazas || []) {
      for (let iz = this.cell(pl.z - pl.rz - 1.5); iz <= this.cell(pl.z + pl.rz + 1.5); iz++) for (let ix = this.cell(pl.x - pl.rx - 1.5); ix <= this.cell(pl.x + pl.rx + 1.5); ix++) {
        const x = ix - H + 0.5, z = iz - H + 0.5;
        if (Math.abs(Math.hypot((x - pl.x) / pl.rx, (z - pl.z) / pl.rz) - 1) * Math.min(pl.rx, pl.rz) < 1.3) this.path[iz * N + ix] = 1;
      }
    }
    for (const k of this.game.paths) { const [x, z] = k.split(',').map(Number); this.path[this.cell(z + 0.5) * N + this.cell(x + 0.5)] = 1; }
  }
  // Loại vùng tại một điểm
  at(x, z) {
    this.refreshPaths();
    const i = this.cell(z) * N + this.cell(x), b = this.base[i];
    return TERRAIN[b === GRASS && this.path[i] ? PATH : b];
  }
  // Kiểm tra toàn bộ chân đế: trả về { ok, reason }
  validate(def, cx, cz) {
    const g = this.game, allowed = def.allowedTerrain || ['grass'];
    const [w, h] = def.foot || [def.size * 2, def.size * 2];
    for (let z = cz - h / 2 + 0.5; z < cz + h / 2; z += 1) for (let x = cx - w / 2 + 0.5; x < cx + w / 2; x += 1) {
      const t = this.at(x, z);
      if (!allowed.includes(t)) return { ok: false, reason: t === 'blocked' && Math.hypot(x, z) > FLAT_R - 1.5 ? REASON.outside : REASON[t] || 'Không hợp lệ' };
      if (g.occupied.has(`${Math.floor(x / 2)},${Math.floor(z / 2)}`)) return { ok: false, reason: REASON.occupied };
    }
    if (g.world.rocks.some(r => Math.abs(r.x - cx) < w / 2 + 0.9 && Math.abs(r.z - cz) < h / 2 + 0.9)) return { ok: false, reason: REASON.rock };
    return { ok: true, reason: '' };
  }
}
