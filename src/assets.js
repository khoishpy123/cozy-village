// AssetManager: lấy mô hình 3D cho cây trồng / công trình / trang trí.
// - Cây trồng: CropMeshFactory (cropModels.js), geometry + material dùng chung theo (giống, giai đoạn).
// - Công trình: có file .glb trong assetsConfig và đã tải xong → dùng; đang tải / lỗi (404, hỏng file) → mô hình Low-Poly dựng sẵn.
// - Tải xong thì tăng `version`; game thấy version đổi sẽ thay mô hình công trình đang có.
// - Mô hình .glb được căn: đáy chạm y = 0, tâm chân đế ở (0, 0), co theo kích thước công trình; bật đổ bóng.
import * as THREE from 'three';
import { assetsConfig } from './assetsConfig.js';
import { makeCropMesh } from './cropModels.js';
import { makeBuilding } from './models.js';
import { DEFS } from './game.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';

export class AssetManager {
  constructor(cfg = assetsConfig) {
    this.cfg = cfg;
    this.models = new Map(); // src → { state, scene }
    this.version = 0;
  }
  url(p) { return /^(https?:|data:|blob:|\/)/.test(p) ? p : BASE + p; }
  preload() { for (const c of Object.values(this.cfg.buildings)) if (c.model) this.model(c.model); }

  // ---- Cây trồng: luôn là mô hình 3D dựng sẵn ----
  cropObject(id, st, special) { return makeCropMesh(id, st, special); } // special: biến thể Đặc biệt (vật liệu ánh tím dùng chung)

  // ---- Công trình / trang trí ----
  model(src) {
    let m = this.models.get(src);
    if (m) return m;
    m = { state: 'loading', scene: null };
    this.models.set(src, m);
    import('three/examples/jsm/loaders/GLTFLoader.js').then(({ GLTFLoader }) => new GLTFLoader().load(this.url(src), g => { m.scene = g.scene; m.state = 'ok'; this.version++; },
      undefined, () => { m.state = 'fail'; console.warn('[assets] Không tải được mô hình, dùng mô hình dựng sẵn:', src); }))
      .catch(() => { m.state = 'fail'; });
    return m;
  }
  customReady(type) {
    const c = this.cfg.buildings[type];
    return !!(c && c.model && this.model(c.model).state === 'ok');
  }
  building(type, variant = 0) {
    if (!this.customReady(type)) return makeBuilding(type, variant);
    const c = this.cfg.buildings[type], size = (DEFS[type] ? DEFS[type].size : 1) * 2 * (c.fit || 0.92), g = new THREE.Group();
    const o = this.model(c.model).scene.clone(true);
    o.rotation.y = c.rotY || 0;
    const box = new THREE.Box3().setFromObject(o), sz = box.getSize(new THREE.Vector3());
    o.scale.multiplyScalar(size / Math.max(sz.x, sz.z, 0.001));
    box.setFromObject(o);
    o.position.set(-(box.min.x + box.max.x) / 2, -box.min.y + (c.y || 0), -(box.min.z + box.max.z) / 2);
    o.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
    g.add(o);
    g.userData.custom = true;
    return g;
  }
}
