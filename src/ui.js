// Giao diện HTML: thanh tài nguyên, nhiệm vụ, ngăn xây dựng, dân làng, kho và bảng thông tin.
import { ZONE_COZY, BLESS_COST, CARAVAN, FEST_YEAR_BEDS, SPECIAL, TIERS, CODEX_PERKS, CODEX_JOBS, MAX_LV_MAIN, HOUSE_REST, SURV, DEFS, JOBS, QUESTS, ICON, RES_NAME, PRICES, SEASONS, WEATHER, ACH, PETS, RIVALS, CROPS, GOODS, SEED_CAP, RESERVE, FEST_LEN, RECIPES, QUEUE_MAX, DISHES, rawValue, COZY_TIERS, COZY_R, SKILL, STAR_SPEED, FAVORITES, GIFT, EAGER_LEN, FEST_MILESTONES, festMilestone, CELEB_HAPPY, BUFF_LEN } from './game.js';
import { ROOF_COLORS, PORCH, SHIRTS, HATS } from './models.js';
import { STAGES, stageOf } from './crops.js';
import { ZONES } from './world.js';
import { BANNER_MS, bannerGate, DomPool, replay, setText } from './notify.js';

// Chữ trên huy hiệu đỏ của thanh công cụ: rỗng = ẩn; quá 99 thì gọn thành "99+" cho vừa khung tròn
export const badgeText = n => (n > 99 ? '99+' : n > 0 ? String(n) : '');

const $ = id => document.getElementById(id);
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const costHtml = (game, cost) => {
  const e = Object.entries(cost);
  if (!e.length) return '<span>Miễn phí</span>';
  return e.map(([k, v]) => `<span class="${game.res[k] >= v ? '' : 'no'}">${ICON[k]} ${v}</span>`).join('');
};
const TUT = [
  { text: 'Chào mừng đến Làng Rêu Xanh! Kéo chuột để di chuyển, cuộn chuột để phóng to, chuột phải để xoay.', next: true },
  { text: 'Mở <b>Xây dựng</b> và đặt một <b>Lán Tiều Phu</b> gần bìa rừng.', tab: 'build', done: g => g.buildings.some(b => b.type === 'lumber') },
  { text: 'Dân làng đội mũ cam là <b>Thợ xây</b>, họ sẽ dựng công trình. Chờ một chút nhé!', done: g => g.count('lumber') > 0 },
  { text: 'Mở <b>Dân làng</b> và bấm <b>+</b> để giao thêm một Tiều phu (cần người rảnh rỗi).', tab: 'villagers', done: g => g.jobCount('wood') >= 3 || g.jobCount('idle') === 0 },
  { text: 'Lương thực giảm dần theo thời gian. Xây thêm <b>Ruộng Rau</b> hoặc <b>Chuồng Gà</b>. Bấm vào ruộng để chọn giống: <b>cải</b> quay vòng nhanh, <b>bí ngô</b> lãi cao.', tab: 'build', done: g => g.buildings.filter(b => b.type === 'farm' || b.type === 'coop').length >= 2 },
  { text: 'Bấm vào một công trình trên bản đồ để xem thông tin và <b>nâng cấp</b>. Nâng Nhà Chung để mở khóa công trình mới.', done: (g, ui) => ui.sawBuilding },
  { text: 'Tuyệt vời! Hãy làm theo nhiệm vụ bên trái. Thương nhân và lễ hội sẽ thỉnh thoảng ghé làng. Chúc bạn vui!', next: true, last: true },
];
function setHtml(el, html) {
  const a = document.activeElement;
  if (a && a.tagName === 'INPUT' && el.contains(a)) return;
  if (el._h !== html) { el._h = html; el.innerHTML = html; }
}

export class UI {
  constructor(game, hooks) {
    this.game = game; this.hooks = hooks; this.tab = null; this.sel = null; this.t = 0;
    document.querySelectorAll('#toolbar button').forEach(b => b.addEventListener('click', () => this.openTab(b.dataset.tab)));
    $('merchantBtn').addEventListener('click', () => this.openTab('merchant', true));
    const sb = $('soundBtn'), setSb = on => { sb.textContent = on ? '🔊' : '🔇'; };
    setSb(hooks.soundOn());
    const vp = $('volPanel'), vol = hooks.volumes();
    $('volMusic').value = Math.round(vol.music * 100); $('volSfx').value = Math.round(vol.sfx * 100);
    $('volMusic').addEventListener('input', e => hooks.setVolume('music', e.target.value / 100));
    $('volSfx').addEventListener('input', e => hooks.setVolume('sfx', e.target.value / 100));
    $('volSfxMute').addEventListener('click', () => { const on = hooks.toggleSound(); setSb(on); $('volSfxMute').textContent = on ? 'Tắt' : 'Bật'; });
    $('volSfxMute').textContent = hooks.soundOn() ? 'Tắt' : 'Bật';
    sb.addEventListener('click', () => {
      // Đặt bảng ngay dưới thanh đồng hồ (thanh này xuống dòng ở màn hình hẹp nên chiều cao thay đổi)
      const sp = $('speed'); if (sp) vp.style.top = Math.round(sp.getBoundingClientRect().bottom + 6) + 'px';
      vp.classList.toggle('hidden');
    });
    const mb = $('musicBtn'), setMb = on => { mb.style.opacity = on ? '1' : '0.4'; mb.title = on ? 'Tắt nhạc nền' : 'Bật nhạc nền'; };
    setMb(hooks.musicOn());
    mb.addEventListener('click', () => { const on = hooks.toggleMusic(); setMb(on); $('volMusicMute').textContent = on ? 'Tắt' : 'Bật'; });
    $('volMusicMute').textContent = hooks.musicOn() ? 'Tắt' : 'Bật';
    $('volMusicMute').addEventListener('click', () => mb.click());
    $('photoBtn').addEventListener('click', () => hooks.togglePhoto(true));
    $('info').addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('wardrobe')) this.wardrobeOpen = e.target.open; }, true);
    // Màn hình chào
    const S0 = SEASONS[game.season()];
    $('splashName').textContent = game.villageName;
    $('splashInfo').textContent = game.day() > 1 || game.villagers.length > 4 ? `${S0.icon} Mùa ${S0.name} · Ngày ${game.day()} · ${game.villagers.length} dân làng` : 'Một ngôi làng nhỏ giữa rừng đang chờ bạn xây dựng';
    $('splashPlay').textContent = game.day() > 1 || game.villagers.length > 4 ? '▶ Chơi tiếp' : '▶ Bắt đầu';
    // Trợ giúp
    $('helpBtn').addEventListener('click', () => { $('help').classList.toggle('hidden'); this.renderMode(); });
    $('help').addEventListener('click', e => {
      const a = e.target.dataset.act;
      if (a === 'closehelp') $('help').classList.add('hidden');
      if (a === 'retut') { this.game.tut = 0; $('help').classList.add('hidden'); }
      if (a === 'mode:relax' || a === 'mode:survival') { this.game.setSurvival(a === 'mode:survival'); this.renderMode(); }
    });
    // Đồ họa
    $('gfxSel').value = hooks.gfx();
    $('gfxSel').addEventListener('change', e => hooks.setGfx(e.target.value));
    // Phím tắt
    // W A S D, Q E và mũi tên dành cho camera (main.js) → Trang trí C, Thành tựu U, Sổ tay O
    const KEYS = { b: 'build', c: 'decor', v: 'villagers', k: 'storage', u: 'ach', j: 'log', o: 'codex' };
    addEventListener('keydown', e => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (KEYS[k]) this.openTab(KEYS[k]);
      else if (k === 'h' || k === '?') { $('help').classList.toggle('hidden'); this.renderMode(); }
      else if (k === 'escape') { if (this.tab) this.openTab(null); $('help').classList.add('hidden'); $('volPanel').classList.add('hidden'); }
    });
    // Bảng chỉnh thời gian cho tester
    const tp = $('timePanel');
    $('timeBtn').addEventListener('click', () => { tp.classList.toggle('hidden'); $('timeBtn').classList.toggle('on', !tp.classList.contains('hidden')); });
    $('tHour').addEventListener('input', e => this.game.setHour(+e.target.value));
    tp.addEventListener('click', e => {
      const d = e.target.dataset, g = this.game;
      if (d.h !== undefined) g.setHour(+d.h);
      else if (d.d !== undefined) g.setDay(g.day() + +d.d);
      else if (d.se !== undefined) g.setSeason(+d.se);
      else if (d.w !== undefined) g.setWeather(d.w);
      else if (d.sp !== undefined) this.setSpeed(+d.sp);
      else return;
      this.refresh();
    });
    addEventListener('keydown', e => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 't' || e.key === 'T') $('timeBtn').click();
    });
    // Thu nhỏ / mở bản đồ nhỏ (nhớ lựa chọn)
    const mw = $('mapwrap'), mt = $('mapToggle');
    const setMini = on => { mw.classList.toggle('mini', on); mt.textContent = on ? '🗺️' : '−'; try { localStorage.setItem('lrx-mapmini', on ? '1' : '0'); } catch (e) { /* bỏ qua */ } };
    try { setMini(localStorage.getItem('lrx-mapmini') === '1' || (innerWidth < 700 && localStorage.getItem('lrx-mapmini') === null)); } catch (e) { setMini(false); }
    mt.addEventListener('click', () => setMini(!mw.classList.contains('mini')));
    addEventListener('keydown', e => { if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) && (e.key === 'm' || e.key === 'M')) mt.click(); });
    $('skipBtn').addEventListener('click', () => { if (this.game.sleepTime()) { this.game.skipping = true; $('skipBtn').classList.add('hidden'); } });
    $('quests').querySelector('h3').addEventListener('click', () => $('quests').classList.toggle('collapsed'));
    $('questList').addEventListener('click', e => {
      const el = e.target.closest('[data-claim]');
      if (!el) return;
      const q = this.game.claimQuest(+el.dataset.claim);
      if (q) { const r = el.getBoundingClientRect(); this.flyFrom(r.left + r.width / 2, r.top + r.height / 2, 'coins', q.reward); }
      this.refresh();
    });
    if (innerWidth < 700) $('quests').classList.add('collapsed');
    $('pasteCancel').addEventListener('click', () => $('pasteBox').classList.add('hidden'));
    $('pasteOk').addEventListener('click', () => {
      const err = hooks.importSave($('pasteText').value.trim());
      if (err) this.toast(err);
    });
    $('importFile').addEventListener('change', e => {
      const f = e.target.files[0];
      if (!f) return;
      f.text().then(t => { const err = hooks.importSave(t); if (err) this.toast(err); e.target.value = ''; });
    });
    $('festBtn').addEventListener('click', () => { if (this.game.fest) return; this.openTab('fest', true); });
    // Bảng quà chào mừng quay lại
    const wl = document.createElement('div'); wl.id = 'welcome'; wl.className = 'hidden'; $('hud').appendChild(wl);
    wl.addEventListener('click', e => {
      const b = e.target.closest('[data-act="claimoff"]');
      if (!b) return;
      const got = this.game.claimOffline(), r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top;
      wl.classList.add('hidden');
      if (got) { if (got.coins) this.flyFrom(x, y, 'coins', got.coins); if (got.wood) this.flyFrom(x - 40, y, 'wood', got.wood); if (got.stone) this.flyFrom(x + 40, y, 'stone', got.stone); }
      this.refresh(true);
    });
    $('tut').addEventListener('click', e => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const g = this.game;
      if (el.dataset.act === 'skip') g.tut = -1;
      else g.tut = g.tut + 1 >= TUT.length ? -1 : g.tut + 1;
      this.refresh();
    });
    document.querySelectorAll('#speed button[data-s]').forEach(b => b.addEventListener('click', () => this.setSpeed(+b.dataset.s)));
    $('drawer').addEventListener('click', e => {
      const el = e.target.closest('[data-act]');
      if (!el || el.disabled) return;
      const [act, arg, n] = el.dataset.act.split(':');
      if (act === 'place') { if (!this.game.unlocked(arg)) this.toast(`🔒 Cần nâng Nhà Chung lên cấp ${DEFS[arg].req}.`); else { this.openTab(null); this.hooks.startPlace(arg); } }
      else if (act === 'job') this.game.assign(arg, +n);
      else if (act === 'sell') this.game.sell(arg);
      else if (act === 'sellg' || act === 'sellall') {
        const c = act === 'sellall' ? this.game.sellSurplus() : this.game.sellGoods(arg, n === 'x' ? this.game.surplus(arg) : +n);
        if (c) { const r = el.getBoundingClientRect(); this.flyFrom(r.left + r.width / 2, r.top + r.height / 2, 'coins', c); }
        else this.toast(act === 'sellall' ? `Chưa có nông sản dư (giữ lại ${RESERVE} mỗi loại ăn được).` : 'Không còn hàng để bán.');
      } else if (act === 'seed') { const err = this.game.buySeeds(arg, +n); if (err) this.toast(err); else { const r = el.getBoundingClientRect(); this.flyFrom(r.left + r.width / 2, r.top + r.height / 2, 'seeds', +n, CROPS[arg].icon); } }
      else if (act === 'buy') this.game.buy(arg);
      else if (act === 'trade') { const err = this.game.trade(+arg); if (err) this.toast(err); }
      else if (act === 'festgo') { const err = this.game.startFestival(); if (err) this.toast(err); else this.openTab(null); }
      else if (act === 'deliver') {
        const r = this.game.deliverOrder(+arg);
        if (r.err) this.toast(r.err);
        else { const bx = el.getBoundingClientRect(); this.flyFrom(bx.left + bx.width / 2, bx.top + bx.height / 2, 'coins', r.coins + (r.bonus ? r.bonus.coins : 0)); this.toast(`📋 Giao đơn thành công: +${r.coins} xu, cả làng vui hơn (+3 😊)`); }
      }
      else if (act === 'vname') { if (this.game.rename(null, $('vnameInput').value)) { document.title = this.game.villageName; this.toast(`🏡 Làng giờ tên là ${this.game.villageName}`); } }
      else if (act === 'showsum') this.game.showSummary = true;
      else if (act === 'pet') { const err = this.game.buyPet(arg); if (err) this.toast(err); }
      else if (act === 'creative') { if (this.twice('creative', this.hooks.creative ? 'Bấm lần nữa để về làng thường.' : 'Chế độ sáng tạo dùng bản lưu riêng, không ảnh hưởng làng thường. Bấm lần nữa để vào.')) this.hooks.toggleCreative(); }
      else if (act === 'flowerpaint') { this.openTab(null); this.hooks.startPaint('flower'); }
      else if (act === 'paint') { this.openTab(null); this.hooks.startPaint(); }
      else if (act === 'pickv') this.hooks.select({ kind: 'villager', ref: this.game.villagers.find(v => v.id === +arg) });
      else if (act === 'reset') { if (this.twice('reset', 'Bấm "Làng mới" lần nữa để xóa làng hiện tại.')) this.hooks.reset(); }
      else if (act === 'export') this.hooks.exportSave();
      else if (act === 'copy') this.hooks.copySave().then(() => this.toast('📋 Đã sao chép mã lưu. Dán vào ghi chú để giữ lại.'), () => this.toast('Không sao chép được. Hãy dùng "Tải file lưu".'));
      else if (act === 'import') { if (this.twice('import', 'Nhập file lưu sẽ thay làng hiện tại. Bấm lần nữa để chọn file.')) $('importFile').click(); }
      else if (act === 'paste') { $('pasteBox').classList.remove('hidden'); $('pasteText').value = ''; $('pasteText').focus(); }
      this.refresh(true);
    });
    $('info').addEventListener('click', e => {
      const el = e.target.closest('[data-act]');
      if (!el || el.disabled) return;
      const [act, arg] = el.dataset.act.split(':');
      if (act === 'close') this.hooks.select(null);
      else if (act === 'setjob' && this.sel) {
        if (!this.game.setJob(this.sel.ref, arg)) this.toast('Không còn suất cho nghề này. Hãy xây thêm công trình phù hợp.');
      } else if (act === 'upgrade' && this.sel) {
        const b = this.sel.ref;
        if (this.game.startUpgrade(b)) { if (!this.game.jobCount('build')) this.toast('Cần ít nhất một Thợ xây để nâng cấp.'); }
        else this.toast('Không đủ tài nguyên để nâng cấp!');
      } else if (act === 'crop' && this.sel) { const err = this.game.chooseCrop(this.sel.ref, arg); if (err) this.toast(err); }
      else if (act === 'harvest' && this.sel) { if (!this.game.manualHarvest(this.sel.ref)) this.toast('Ruộng chưa chín.'); }
      else if (act === 'plant' && this.sel) this.game.plant(this.sel.ref, true);
      else if (act === 'roof' && this.sel) this.game.setRoof(this.sel.ref, arg);
      else if (act === 'porch' && this.sel) this.game.setPorch(this.sel.ref, +arg);
      else if ((act === 'shirt' || act === 'hat') && this.sel) { const err = this.game.setOutfit(this.sel.ref, act, arg); if (err) this.toast(err); }
      else if (act === 'rename' && this.sel) { const inp = $('renameInput'); if (inp && this.game.rename(this.sel.ref, inp.value)) this.toast(`✏️ Đã đổi tên thành ${this.sel.ref.name}`); }
      else if (act === 'zone') { const err = this.game.unlockZone(arg); if (err) this.toast(err); else this.hooks.select(null); }
      else if (act === 'expand') { const err = this.game.expand(); if (err) this.toast(err); }
      else if (act === 'cook' && this.sel) { const err = this.game.enqueue(this.sel.ref, arg); if (err) this.toast(err); }
      else if (act === 'uncook' && this.sel) { if (this.game.cancelCook(this.sel.ref, +arg)) this.toast('↩️ Đã huỷ món, nguyên liệu trả về kho.'); }
      else if (act === 'collect' && this.sel) this.hooks.collect(this.sel.ref);
      else if (act === 'hire') { const err = this.game.hireElite(+arg); this.toast(err || '🏕️ Một người Tinh anh đã theo đoàn về làng!'); }
      else if (act === 'bless' && this.sel && this.sel.kind === 'villager') { const err = this.game.bless(this.sel.ref); this.toast(err || `🌠 ${this.sel.ref.name} được chúc phúc, lên ${'★'.repeat(this.game.skill(this.sel.ref))}!`); }
      else if (act === 'campup') { const err = this.game.upgradeCamp(); if (err) this.toast(err); }
      else if (act === 'relight') this.toast(this.game.relightFire());
      else if (act === 'gift') this.giftOpen = !this.giftOpen;
      else if (act === 'givedish' && this.sel) {
        const v = this.sel.ref, r = this.game.giftDish(v, arg);
        if (r.err) this.toast(r.err);
        else { this.giftOpen = false; this.toast(r.fav ? `💗 ${v.name} rất thích món này! +${r.energy} năng lượng, +${r.glad}% hạnh phúc${r.xp ? `, +${r.xp} kinh nghiệm` : ''} · ⚡ Hăng hái cả ngày` : `😋 ${v.name} cảm ơn bạn! +${r.energy} năng lượng, +${r.glad}% hạnh phúc${r.xp ? `, +${r.xp} kinh nghiệm` : ''}`); }
      }
      this.refresh(true);
    });
    game.toast = msg => game.note(msg); // thông báo định kỳ: ghi lặng lẽ vào Nhật ký
    game.alert = (kind, msg) => { this.toast(msg, kind); game.note(msg); }; // 6 loại sự kiện chính: banner + Nhật ký
    $('summary').addEventListener('click', e => { if (e.target.dataset.act === 'closesum') { this.game.showSummary = false; $('summary').classList.add('hidden'); } });
    const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    this.esc = esc;
    document.querySelector('.vname').addEventListener('click', () => this.openTab('storage', true));
    document.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !e.target.dataset || !e.target.dataset.rename) return;
      e.target.closest('div').querySelector('button').click();
    });
  }
  twice(key, msg) {
    const now = performance.now();
    if (this.pending === key && now - this.pendingT < 5000) { this.pending = null; return true; }
    this.pending = key; this.pendingT = now; this.toast(msg);
    return false;
  }
  setSpeed(s) {
    if (!Number.isFinite(s)) return;
    this.game.speed = s;
    document.querySelectorAll('#speed button[data-s]').forEach(b => b.classList.toggle('on', +b.dataset.s === s));
  }
  openTab(tab, force) {
    this.tab = this.tab === tab && !force ? null : tab;
    document.querySelectorAll('#toolbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === this.tab));
    $('drawer').classList.toggle('hidden', !this.tab);
    this.refresh(true);
  }
  select(sel) { if ((sel && sel.ref) !== (this.sel && this.sel.ref)) { $('info').scrollTop = 0; this.giftOpen = false; } this.sel = sel; if (sel && sel.kind === 'building') this.sawBuilding = true; this.refresh(true); }
  hint(text) { $('hint').textContent = text || ''; $('hint').classList.toggle('hidden', !text); }
  // Banner: chỉ 1 thông báo trên màn hình, tự ẩn sau 2,5 giây; cùng loại cảnh báo cách nhau ít nhất 20 giây.
  // kind rỗng = phản hồi trực tiếp thao tác của người chơi (lỗi đặt công trình, xác nhận...): hiện ngay, thay banner cũ.
  toast(msg, kind) {
    if (!msg || !bannerGate(this.cool || (this.cool = {}), kind, performance.now())) return false;
    let b = this.bannerEl;
    if (!b) { b = this.bannerEl = document.createElement('div'); b.className = 'toast'; $('toasts').appendChild(b); }
    setText(b, msg);
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.remove('show'), BANNER_MS);
    return true;
  }
  // ---- Hiệu ứng tài nguyên bay về HUD ----
  pillFor(k) { return document.querySelector(`#res .pill[data-k="${k}"]`) || document.querySelector('#toolbar button[data-tab="storage"]'); }
  bump(k, n, icon) {
    this.bumps = this.bumps || {};
    this.bumps[k] = performance.now();
    const t = this.pillFor(k);
    if (!t) return;
    t.classList.remove('bump'); void t.offsetWidth; t.classList.add('bump');
    if (n > 0) {
      const r = t.getBoundingClientRect(), pool = this.popPool || (this.popPool = new DomPool($('hud'), 'popnum', 4)), it = pool.take(k === 'coins' ? 'gold' : '');
      setText(it.el, `+${Math.round(n)} ${icon || ICON[k] || ''}`);
      it.el.style.left = `${r.left + r.width / 2}px`; it.el.style.top = `${r.bottom + 2}px`;
      replay(it.el);
      clearTimeout(it.tm); it.tm = setTimeout(() => pool.free(it), 1100);
    }
    const now = performance.now();
    if (k === 'coins' && now - (this.pingT || 0) > 150) { this.pingT = now; this.game.sfx('coin'); }
  }
  flyFrom(x, y, k, n, icon) {
    const t = this.pillFor(k);
    if (!t || document.body.classList.contains('photo')) return;
    const pool = this.flyPool || (this.flyPool = new DomPool($('hud'), 'flyicon', 12));
    this.flying = this.flying || 0;
    if (this.flying >= 12) return this.bump(k, n, icon); // bể đầy: chỉ nảy số ở thanh tài nguyên
    const r = t.getBoundingClientRect(), dx = r.left + 16 - x, dy = r.top + r.height / 2 - y;
    const cnt = Math.min(4, 12 - this.flying, 1 + Math.floor(n / 6));
    for (let i = 0; i < cnt; i++) {
      const it = pool.take(), el = it.el, ic = icon || ICON[k];
      setText(el, ic);
      el.style.left = `${x}px`; el.style.top = `${y}px`;
      this.flying++;
      const ox = (Math.random() - 0.5) * 70, lift = -50 - Math.random() * 45;
      const a = el.animate([
        { transform: 'translate(-50%, -50%) scale(.5)', opacity: 0 },
        { transform: `translate(calc(-50% + ${ox}px), calc(-50% + ${lift}px)) scale(1.3)`, opacity: 1, offset: 0.28 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.75)`, opacity: 0.95 },
      ], { duration: 780 + i * 60, delay: i * 80, easing: 'cubic-bezier(.45,0,.7,1)', fill: 'both' });
      a.onfinish = () => { a.cancel(); pool.free(it); this.flying--; if (i === cnt - 1) this.bump(k, n, icon); };
    }
  }
  update(dt) {
    this.t += dt;
    if (this.t > 0.2) { this.t = 0; this.refresh(); }
  }
  // Công tắc Thư giãn / Sinh tồn trong bảng Trợ giúp
  renderMode() {
    const g = this.game, sv = g.survival;
    document.querySelectorAll('#modeRow [data-act]').forEach(b => b.classList.toggle('on', (b.dataset.act === 'mode:survival') === sv));
    const n = $('modeNote');
    if (n) n.textContent = sv
      ? `🔥 Sinh tồn: giữ lửa trại (${SURV.fireDaily} 🪵/ngày), chống lạnh bằng súp nóng, canh cáo đêm, lo đủ lương thực.`
      : '🌿 Thư giãn: không lạnh cóng, sương giá, đói bụng hay cáo phá ruộng. Lửa trại luôn cháy.';
  }
  // Thanh tài nguyên: chỉ dựng khung khi số ô thay đổi; còn lại chỉ đổi đúng con số / lớp CSS vừa thay đổi
  renderPills(el, P) {
    const shape = P.map(p => p.k + (p.sub !== undefined ? '/' : '')).join(',');
    if (el._shape !== shape) {
      el._shape = shape;
      el.innerHTML = P.map(p => `<div class="pill" data-k="${p.k}"><i></i>${p.sub !== undefined ? '<small></small>' : ''}</div>`).join('');
      el._p = [...el.children].map(d => { const t = document.createTextNode(''); d.insertBefore(t, d.querySelector('small')); return { d, i: d.firstChild, t, s: d.querySelector('small') }; });
    }
    P.forEach((p, j) => {
      const r = el._p[j], cls = 'pill' + (p.cls ? ' ' + p.cls.trim() : '');
      if (r.d.className !== cls) r.d.className = cls;
      if (r.d.title !== p.title) r.d.title = p.title;
      setText(r.i, p.icon);
      const v = String(p.val); if (r.t.data !== v) r.t.data = v;
      if (r.s) setText(r.s, p.sub);
    });
  }
  refresh() {
    const g = this.game, cap = g.cap(), hp = g.happiness();
    const bt = performance.now(), B = this.bumps || {};
    const pill = (k, val, sub, warn = false) => ({ k, val, sub, icon: ICON[k] || k, title: RES_NAME[k] || '', cls: (warn ? 'warn' : '') + (bt - (B[k] || -1e9) < 450 ? ' bump' : '') });
    const pt = g.produceTotal(), pc = g.produceCap(), P = this.resSpec || (this.resSpec = []);
    P.length = 0;
    if (g.creative) P.push({ k: 'crea', cls: 'crea', icon: '🎨', val: 'Sáng tạo', title: '' });
    P.push(pill('coins', Math.floor(g.res.coins)));
    for (const k of ['wood', 'stone', 'food']) P.push(pill(k, Math.floor(g.res[k]), `/${cap}`, k === 'food' && g.res.food < 15));
    P.push(pill('produce', pt, `/${pc}`, pt >= pc));
    if (g.survival && !g.fireWarm()) P.push({ k: 'fire', cls: 'warn fire', icon: '🪵', val: 'Lửa tắt', title: `Lửa trại đã tắt: bấm vào đống lửa giữa sân để nhóm lại (${SURV.relight} gỗ). Trời lạnh mà lửa tắt thì dân làng bị lạnh cóng.` });
    if (g.buffOn()) P.push({ k: 'buff', cls: 'buff', icon: '🎉', val: `x2 · ${mmss(g.buffUntil - g.time)}`, title: 'Hưng phấn sau lễ hội: cây lớn x2, sản lượng thu hoạch +20%' });
    if (g.res.shards > 0) P.push({ k: 'shards', cls: '', icon: '🌠', val: g.res.shards, title: 'Mảnh Sao Băng: chúc phúc dân làng (+1★) hoặc chế Đèn Sao Băng' });
    P.push({ k: 'pop', cls: '', icon: '👥', val: g.villagers.length, sub: `/${g.popCap()}`, title: 'Dân số' });
    P.push({ k: 'hp', cls: g.hungry ? 'warn' : '', icon: hp >= 70 ? '😊' : hp >= 40 ? '🙂' : '😟', val: `${hp}%`, title: 'Hạnh phúc: tăng tốc độ làm việc' });
    this.renderPills($('res'), P);
    const h = g.hours(), hh = Math.floor(h), mm = Math.floor((h - hh) * 6) * 10;
    const S = SEASONS[g.season()], W = g.fogAmount() > 0.2 && g.weather === 'clear' ? { icon: '🌫️', name: 'Sương mù' } : WEATHER[g.weather];
    $('skipBtn').classList.toggle('hidden', !g.sleepTime() || !!g.skipping); // !!: skipping chưa gán (undefined) sẽ làm toggle đảo trạng thái mỗi lần → nút nhấp nháy
    if (!$('timePanel').classList.contains('hidden')) {
      if (document.activeElement !== $('tHour')) $('tHour').value = h.toFixed(1);
      $('tHourV').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      $('tDayV').textContent = g.day();
      document.querySelectorAll('#timePanel [data-se]').forEach(b => b.classList.toggle('on', +b.dataset.se === g.season()));
      document.querySelectorAll('#timePanel [data-w]').forEach(b => b.classList.toggle('on', b.dataset.w === g.weather));
      document.querySelectorAll('#timePanel [data-sp]').forEach(b => b.classList.toggle('on', +b.dataset.sp === g.speed));
    }
    setHtml($('clock'), `<span title="Mùa ${S.name}">${S.icon} ${S.name}</span>${W.icon ? ` <span title="${W.name}">${W.icon}</span>` : ''} · Ngày ${g.day()} · ${h >= 6 && h < 19 ? '☀️' : '🌙'} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
    const m = g.merchant;
    $('merchantBtn').classList.toggle('hidden', !m || m.phase !== 'stay' || this.tab === 'merchant');
    if (m && m.phase === 'stay') setHtml($('merchantBtn'), `🧳 Thương nhân ghé làng · 📋 ${m.orders.filter(o => o.done).length}/${m.orders.length} đơn · còn ${Math.ceil(m.left)} giây`);
    const fa = g.festAvailable();
    $('festBtn').classList.toggle('hidden', !fa && !g.fest);
    $('festBtn').classList.toggle('live', !!g.fest);
    $('festBtn').classList.toggle('ready', fa && g.canAfford(g.festCost()) && g.festReq().ok);
    if (g.fest) setHtml($('festBtn'), `🎆 Lễ hội đang diễn ra · còn ${Math.max(0, Math.ceil(FEST_LEN - g.fest.t))} giây`);
    else if (fa) setHtml($('festBtn'), `🎉 Tổ chức Lễ hội mùa ${S.name} · <span class="cost">${costHtml(g, g.festCost())}</span>`);
    this.renderTut();
    this.renderWelcome();
    const sm = $('summary');
    if (g.showSummary && g.summary) {
      sm.classList.remove('hidden');
      const S = g.summary;
      setHtml(sm, `<div class="sumbox panel"><h2>📜 Tổng kết năm ${S.year}</h2><div class="sumtitle">${S.title}</div>
        <div class="sumgrid">${S.rows.map(([ic, l, v]) => `<div><span>${ic} ${l}</span><b>${v}</b></div>`).join('')}</div>
        <button data-act="closesum">Bước vào năm mới 🌱</button></div>`);
    } else sm.classList.add('hidden');
    if (document.querySelector('.vname').textContent !== g.villageName) { document.querySelector('.vname').textContent = g.villageName; document.title = g.villageName; }
    // Huy hiệu Nhật ký: số mục mới chưa xem (thông báo thường giờ chỉ ghi vào đây)
    if (this.logSeen === undefined || this.tab === 'log') this.logSeen = g.logN;
    const lb = this.logBtn || (this.logBtn = document.querySelector('#toolbar button[data-tab="log"]'));
    const un = g.logN - this.logSeen, ut = badgeText(un);
    if (lb && lb.dataset.n !== ut) lb.dataset.n = ut;
    if (this.codexSeen === undefined || this.tab === 'codex') this.codexSeen = g.codexN;
    const cb = this.codexBtn || (this.codexBtn = document.querySelector('#toolbar button[data-tab="codex"]'));
    const cn = g.codexN - this.codexSeen, ct = badgeText(cn);
    if (cb && cb.dataset.n !== ct) cb.dataset.n = ct;
    setHtml($('popSub'), g.hungry ? '⚠️ Dân làng đang đói!' : `Dân số ${g.villagers.length} · Hạnh phúc ${hp}%`);

    const active = g.activeQuests();
    setHtml($('questList'), active.length ? active.map(({ q, i }) => {
      const ready = g.questDone[i] === 'ready', v = ready ? q.goal : Math.min(q.goal, Math.floor(q.val(g)));
      return `<div class="quest${ready ? ' ready' : ''}"><div class="row"><span>${q.icon} ${q.text}</span><span class="rw">${g.rewardText(q)}</span></div>
        <div class="row"><div class="bar"><b style="width:${(v / q.goal) * 100}%"></b></div><small class="qv">${v}/${q.goal}</small></div>
        ${ready ? `<button class="claim" data-claim="${i}">🎁 Nhận thưởng</button>` : ''}</div>`;
    }).join('') : '<div class="quest">🎉 Đã hoàn thành mọi nhiệm vụ!</div>');

    if (this.tab) setHtml($('drawer'), this.drawerHtml());
    this.renderInfo();
  }
  drawerHtml() {
    const g = this.game;
    if (this.tab === 'build' || this.tab === 'decor') {
      const list = Object.entries(DEFS).filter(([, d]) => !d.hidden && (this.tab === 'decor' ? d.decor : !d.decor));
      return `<h3>${this.tab === 'build' ? '🔨 Xây dựng' : '🌷 Trang trí'}</h3>${this.tab === 'decor' ? this.cozyHtml() : ''}<div class="cards">` + list.map(([k, d]) =>
        `<button class="card${g.canAfford(d.cost) && g.unlocked(k) ? '' : ' off'}" data-act="place:${k}">
          <div class="ic">${d.icon}</div><div class="nm">${d.name}</div><div class="ds">${d.desc}</div>${d.cozyPoints ? `<div class="cozy">💗 +${d.cozyPoints} Ấm cúng${d.zone.length ? ` <em>${d.zone.includes('rest') ? '🔥' : ''}${d.zone.includes('farm') ? '🌿' : ''}</em>` : ''}</div>` : ''}
          <div class="cost">${g.unlocked(k) ? costHtml(g, d.cost) : `<span class="no">🔒 Cần Nhà Chung cấp ${d.req}</span>`}</div></button>`).join('') +
        (this.tab === 'decor' ? `<button class="card${g.res.stone >= 1 ? '' : ' off'}" data-act="paint"><div class="ic">🧱</div><div class="nm">Lối đá</div>
          <div class="ds">Kéo chuột để lát đường. Dân làng đi trên lối đá nhanh hơn.</div><div class="cost">${costHtml(g, { stone: 1 })}<span>/ ô</span></div></button>` +
          `<button class="card${g.canAfford({ coins: 2 }) ? '' : ' off'}" data-act="flowerpaint"><div class="ic">🌼</div><div class="nm">Vườn hoa</div>
          <div class="ds">Kéo chuột để trồng hoa từng ô. Thêm điểm làng đẹp và hạnh phúc.</div><div class="cost">${costHtml(g, { coins: 2 })}<span>/ ô</span></div></button>` +
          Object.entries(PETS).map(([k, pt]) => `<button class="card${g.canAfford(pt.cost) ? '' : ' off'}" data-act="pet:${k}"><div class="ic">${pt.icon}</div><div class="nm">${pt.name}</div><div class="ds">${pt.desc}</div><div class="cost">${costHtml(g, pt.cost)}</div></button>`).join('') : '') + '</div>';
    }
    if (this.tab === 'villagers') {
      const idle = g.jobCount('idle');
      const rows = Object.entries(JOBS).filter(([k, j]) => k !== 'idle' && !j.kid).map(([k, j]) => {
        const c = g.jobCount(k), lim = g.jobLimit(k);
        return `<div class="job"><span class="ic">${j.icon}</span><span class="nm">${j.name}</span>
          <button class="rb minus" data-act="job:${k}:-1" ${c ? '' : 'disabled'}>−</button>
          <span class="ct">${c}${lim === Infinity ? '' : ' / ' + lim}</span>
          <button class="rb" data-act="job:${k}:1" ${idle && c < lim ? '' : 'disabled'}>+</button></div>`;
      }).join('');
      const order = Object.keys(JOBS);
      const chips = [...g.villagers].sort((a, b) => order.indexOf(a.job) - order.indexOf(b.job)).map(v => `<button class="vchip" data-act="pickv:${v.id}"><b>${JOBS[v.job].icon} ${this.esc(v.name)}</b><span>${g.statusOf(v)}</span></button>`).join('');
      return `<h3>👥 Dân làng · ${idle} người rảnh rỗi</h3><div class="jobs">${rows}</div>
        <div class="note">Mỗi nghề đi tới đúng khu làm việc: nông dân chăm ruộng (cây lớn nhanh hơn 20–33% và tự thu hoạch), tiều phu vào rừng, người chăn cừu ra đồng cỏ lấy len, thợ xây tới công trường. Người rảnh hoặc hết việc sẽ nghỉ bên lửa trại.</div>
        <div class="vlist">${chips}</div>`;
    }
    if (this.tab === 'log') {
      const SE = ['🌸', '🌻', '🍂', '❄️'];
      const key = g.logN + '|' + g.log.length + '|' + (g.summary ? g.summary.year : '') + '|' + g.villageName;
      if (this.logKey === key) return this.logHtml;
      const items = g.log.slice().reverse();
      let lastDay = null;
      this.logKey = key;
      return this.logHtml = `<h3>📖 Nhật ký ${this.esc(g.villageName)}</h3>${g.summary ? `<div class="iobtns" style="margin:0 0 8px"><button data-act="showsum">📜 Xem tổng kết năm ${g.summary.year}</button></div>` : ''}` + (items.length ? '<div class="log">' + items.map(e => {
        const head = e.d !== lastDay ? `<div class="lday">${SE[e.s] || ''} Ngày ${e.d}</div>` : '';
        lastDay = e.d;
        return head + `<div class="lrow"><span>${e.t}</span>${this.esc(e.text)}</div>`;
      }).join('') + '</div>' : '<div class="note">Chưa có chuyện gì được ghi lại. Hãy tiếp tục xây làng nhé!</div>');
    }
    if (this.tab === 'codex') {
      const key = Object.keys(g.codex).length + '|' + g.season() + '|' + g.day();
      if (this.codexKey === key) return this.codexHtml;
      this.codexKey = key;
      const sec = (group, title, items) => {
        const P = CODEX_PERKS[group], n = g.codexCount(group), all = g.codexKeys(group).length, done = n === all;
        return `<h3 style="margin-top:12px">${P.icon} ${title} · ${n}/${all}</h3>
          <div class="codexperk${done ? ' on' : ''}">${done ? '✅' : '🔒'} Hoàn thành nhóm: ${P.text}${done ? ' (đang có hiệu lực)' : ''}</div>
          <div class="cards codex">${items.join('')}</div>`;
      };
      const card = (key, icon, name, desc, cls = '') => { const d = g.codex[key]; return `<div class="card ${cls}${d ? '' : ' off'}"><div class="ic">${d ? icon : '❔'}</div><div class="nm">${d ? name : '???'}</div><div class="ds">${d ? `${desc} · ngày ${d}` : desc}</div></div>`; };
      const crops = Object.keys(CROPS).flatMap(k => [0, 1, 2].map(t => card(`c:${k}:${t}`, CROPS[k].icon + (t === 1 ? '✨' : t === 2 ? '💜' : ''), g.codexLabel(`c:${k}:${t}`),
        t === 0 ? `${TIERS[0]}: thu hoạch ${CROPS[k].name.toLowerCase()}` : t === 1 ? `${TIERS[1]} (15%): ô Bội thu khi chín` : `${TIERS[2]} (5%): ${SPECIAL[k].hint}`, t === 1 ? 'gold' : t === 2 ? 'special' : '')));
      const dishes = DISHES.map(d => card('d:' + d, RECIPES[d].icon, RECIPES[d].name, 'Nấu ở Xưởng rồi thu về kho'));
      const jobs = CODEX_JOBS.map(j => card('j:' + j, JOBS[j].icon, g.codexLabel('j:' + j), `Một dân làng đạt 5★ nghề ${JOBS[j].name}`));
      return (this.codexHtml = `<h3>📔 Sổ tay Bách khoa · ${Object.keys(g.codex).length}/25</h3><div class="note">Sưu tầm đủ một nhóm để mở lợi ích vĩnh viễn cho cả làng. Biến thể Đặc biệt chỉ xuất hiện khi ruộng thoả điều kiện (mùa hoặc tiểu cảnh cạnh bên).</div>`
        + sec('crops', 'Nông sản', crops) + sec('dishes', 'Món ăn', dishes) + sec('jobs', 'Nghề dân làng', jobs));
    }
    if (this.tab === 'ach') {
      const st = g.stats, n = ACH.filter(a => g.ach[a.id]).length;
      const stat = (ic, label, v) => `<div class="sitem"><span class="ic">${ic}</span><span class="nm">${label}</span><b>${Math.floor(v)}</b></div>`;
      const bt = g.beauty(), board = [...g.rivals(), ['🏡 ' + g.villageName + ' (bạn)', bt.total]].sort((a, b) => b[1] - a[1]);
      const rank = board.findIndex(r => r[0].startsWith('🏡')) + 1;
      const beautyHtml = `<h3>🏅 Điểm làng đẹp: ${bt.total} · hạng ${rank}/${board.length}</h3><div class="rank">` +
        board.map((r, i) => `<div class="${r[0].startsWith('🏡') ? 'me' : ''}"><span>${i + 1}. ${r[0]}</span><b>${r[1]}</b></div>`).join('') +
        `</div><div class="note">Cách tính: ${bt.parts.filter(([, v]) => v).map(([l, v]) => `${l} +${v}`).join(' · ') || 'chưa có điểm'}</div>`;
      return beautyHtml + `<h3 style="margin-top:14px">🏆 Thành tựu · ${n}/${ACH.length}</h3><div class="cards">` + ACH.map(a => {
        const d = g.ach[a.id];
        return `<div class="card${d ? '' : ' off'}"><div class="ic">${d ? a.icon : '🔒'}</div><div class="nm">${a.name}</div><div class="ds">${a.desc}${d ? ` · ngày ${d}` : ''}</div></div>`;
      }).join('') + `</div><h3 style="margin-top:14px">📊 Thống kê làng</h3><div class="store">` +
        stat('📅', 'Số ngày', g.day()) + stat('🪵', 'Gỗ đã thu', st.wood) + stat('🪨', 'Đá đã thu', st.stone) + stat('🥕', 'Vụ rau', st.harvests) +
        stat('🥚', 'Lương thực từ thú nuôi', st.animal) + stat('🥖', 'Mẻ bánh', st.baked) + stat('🏗️', 'Công trình đã xây', st.built) + stat('⭐', 'Lần nâng cấp', st.upgrades) +
        stat('🧳', 'Lần đổi hàng', st.trades) + stat('🎉', 'Lễ hội', st.festivals) + stat('🦊', 'Lần đuổi cáo', st.foxes) + stat('🧱', 'Ô lối đá', g.paths.size) + '</div>';
    }
    if (this.tab === 'fest') {
      const S = SEASONS[g.season()], next = SEASONS[(g.season() + 1) % 4], n = g.stats.festivals || 0, ms = festMilestone(n), cost = g.festCost(), fa = g.festAvailable();
      const list = FEST_MILESTONES.map((m, i) => `<div class="fm${i < n ? ' done' : i === n ? ' next' : ''}"><span>${i < n ? '✅' : m.icon}</span><span><b>Lễ hội lần ${i + 1}</b>: ${m.text}</span></div>`).join('');
      return `<h3>🎉 Lễ hội mùa ${S.name}</h3><div class="festbox">
        <div class="fr big">🎁 Mở khóa vĩnh viễn cho mùa ${next.name}: <b>${ms ? `${ms.icon} ${ms.text}` : 'đã nhận hết phần thưởng cột mốc'}</b></div>
        <div class="fr">🔥 Cả làng tụ họp quanh đống lửa trại ăn mừng · ⚡ hồi đầy 100% năng lượng · 😊 +${CELEB_HAPPY}% hạnh phúc cả làng trong 1 ngày</div>
        <div class="fr">🌱 Hưng phấn ${Math.round(BUFF_LEN / 60)} phút: cây lớn x2, sản lượng thu hoạch +20%</div>
        <div class="fr">Chi phí: <span class="cost">${costHtml(g, cost)}</span></div>
        ${(() => { const R = g.festReq(), mark = ok => `<b style="color:${ok ? '#3f7d2a' : '#c0392b'}">${ok ? '✓' : '✗'}</b>`;
          return `<div class="fr">📅 Điều kiện năm ${R.year}: ${mark(R.okCozy)} 💗 ${R.cozy} điểm Ấm cúng (đang có ${R.cozyHave})${R.dishes ? ` · ${mark(R.okDish)} 🍲 dâng ${R.dishes} món chế biến${R.fancy ? `, ít nhất ${R.fancy} món cao cấp (🥫 🥧 🍹)` : ''} (đang có ${R.dishHave}${R.fancy ? `, cao cấp ${R.fancyHave}` : ''})` : ''}</div>
            <div class="fr">🏠 Lễ hội đầu tiên mỗi năm: +${FEST_YEAR_BEDS} chỗ ở vĩnh viễn · năm ${R.year} ${g.festYearLast >= R.year ? 'đã nhận' : 'chưa nhận'} · đã có +${g.festBeds()} chỗ ở</div>
            <button class="festgo" data-act="festgo" ${fa && g.canAfford(cost) && R.ok ? '' : 'disabled'}>${g.fest ? '🎆 Lễ hội đang diễn ra' : fa ? (!g.canAfford(cost) ? 'Chưa đủ tài nguyên' : !R.ok ? 'Chưa đủ điều kiện của năm' : '🎉 Tổ chức Lễ hội') : 'Mỗi mùa tổ chức 1 lần, từ ngày thứ 2 của mùa'}</button></div>`; })()}
        <h4>🗺️ Cột mốc Lễ hội <small>(${Math.min(n, FEST_MILESTONES.length)}/${FEST_MILESTONES.length})</small></h4><div class="fms">${list}<div class="fm${n >= FEST_MILESTONES.length ? ' next' : ''}"><span>📦</span><span><b>Lễ hội lần 5–8</b>: ${'Kho hàng +50 sức chứa mỗi lần'}</span></div></div>`;
    }
    if (this.tab === 'merchant') {
      const m = g.merchant;
      if (!m || m.phase === 'leave') return `<h3>🧳 Thương nhân</h3><div class="note">${m ? 'Thương nhân đã lên đường rời làng.' : `Thương nhân đã đi. Lần tới sẽ ghé sau khoảng ${Math.ceil(g.merchantTimer / 60)} phút trong game.`}</div>`;
      const fmt = o => Object.entries(o).map(([k, v]) => `${ICON[k]} ${v}`).join(' ');
      const nDone = m.orders.filter(o => o.done).length, stay = m.phase === 'stay';
      const orders = m.orders.map((o, i) => {
        const can = g.canDeliver(o), retail = o.items.reduce((s, [k, n]) => s + n * g.goodsPrice(k), 0);
        const items = o.items.map(([k, n]) => { const have = Math.min(n, g.goods[k] || 0); return `<span class="oit${o.done || have >= n ? ' ok' : ''}">${GOODS[k].icon} ${GOODS[k].name} <b>${o.done ? n : have}/${n}</b></span>`; }).join('');
        return `<div class="order${o.done ? ' done' : can ? ' can' : ''}"><div class="oh">📋 Đơn ${i + 1}${GOODS[o.items[0][0]].dish || o.items.some(([k]) => GOODS[k].dish) ? ' <small class="tag">Món Xưởng</small>' : ''}</div>
          <div class="oits">${items}</div>
          <div class="orw">🪙 <b>${o.done ? o.paid : g.orderReward(o)}</b> <small>bán lẻ 🪙${retail}</small> · 😊 +3</div>
          <button class="sell" data-act="deliver:${i}" ${can ? '' : 'disabled'}>${o.done ? 'Đã giao ✓' : can ? '📦 Giao hàng' : 'Chưa đủ hàng'}</button></div>`;
      }).join('');
      const est = 50 + Math.round(0.4 * m.orders.reduce((s, o) => s + (o.done ? o.paid : g.orderReward(o)), 0));
      const bonus = `<div class="obonus${m.bonusGot ? ' got' : ''}">${m.bonusGot ? '🎁 Đã nhận gói quà đặc biệt! Cảm ơn bạn.' : `🎁 Giao đủ <b>3/3</b> đơn trước khi hết giờ: thưởng thêm 🪙 ~${est} + hạt giống miễn phí`}<div class="cap"><b style="width:${Math.round(nDone / m.orders.length * 100)}%"></b></div></div>`;
      const trades = m.offers.map((o, i) => {
        const can = stay && !o.sold && g.canAfford(o.give);
        return `<button class="card${can ? '' : ' off'}" data-act="trade:${i}" ${o.sold ? 'disabled' : ''}>
          <div class="ic">${o.special === 'seeds' ? '🌱' : o.special === 'settler' ? '🧑‍🌾' : '🔁'}</div>
          <div class="nm">${o.sold ? 'Đã đổi ✓' : o.special ? o.text : `Nhận ${fmt(o.get)}`}</div>
          <div class="ds">Đưa: ${fmt(o.give)}</div></button>`;
      }).join('');
      return `<h3>🧳 Bảng Đơn Hàng · ${nDone}/${m.orders.length} đơn · ${stay ? `⏳ còn ${Math.ceil(m.left)} giây` : '🚶 đang tới làng'}</h3>
        <div class="orders">${orders}</div>${bonus}
        <div class="note">Mỗi đơn trả cao hơn 35% so với bán lẻ ở Kho hàng và làm cả làng vui hơn trong 4 phút. Hàng lấy thẳng từ Kho hàng.${g.count('juicer') ? '' : ' Xây Xưởng Chế Biến để nhận cả đơn món đặc sản.'}</div>
        <h4>🔁 Đổi hàng với Thương nhân</h4><div class="cards">${trades}</div><div class="note">${stay ? 'Mỗi món chỉ đổi được một lần. Giá thường tốt hơn ở chợ.' : 'Đổi hàng được khi Thương nhân đã dừng xe ở làng.'}</div>`;
    }
    if (this.tab === 'storage') {
      const m = g.count('market'), cap = g.cap(), pt = g.produceTotal(), pc = g.produceCap(), sv = g.surplusValue();
      const meter = (v, c) => `<div class="cap"><b style="width:${Math.min(100, v / c * 100)}%" class="${v >= c ? 'full' : v >= c * 0.8 ? 'hi' : ''}"></b></div>`;
      const seedRows = Object.entries(CROPS).map(([k, C]) => {
        const net = C.yield * (C.price - C.seed), open = g.cropUnlocked(k);
        if (!open) return `<div class="seedcard off" title="${this.esc(g.unlockText(k))}"><b>${C.icon} ${C.name}</b><small>🔒 ${g.unlockText(k)}</small></div>`;
        return `<div class="seedcard"><b>${C.icon} ${C.name} <small class="tag">${C.kind}</small></b><small>🌱 ${g.seeds[k]}/${SEED_CAP} · ⏱ ${mmss(C.grow)} · ${C.yield}${C.icon}/ruộng · lãi ~${net} xu${C.juice ? ' · 🧃' : ''}</small>
          ${C.seed ? `<button class="sell buy" data-act="seed:${k}:5" ${g.canAfford({ coins: C.seed * 5 }) && g.seeds[k] + 5 <= SEED_CAP ? '' : 'disabled'}>Mua 5 hạt ← 🪙${C.seed * 5}</button>` : '<small>🌱 Hạt để dành, gieo miễn phí</small>'}</div>`;
      }).join('');
      const goodRows = Object.entries(GOODS).filter(([k, G]) => !G.dish && (g.goods[k] > 0 || (CROPS[k] ? g.cropUnlocked(k) : k === 'wool'))).map(([k, G]) => `<div class="sitem wide"><span class="ic">${G.icon}</span><span class="nm">${G.name}<br><small>${g.goods[k]} trong kho · 🪙${g.goodsPrice(k)}/cái${G.food ? ` · nấu ra ${G.food} 🍲` : ''}</small></span>
          <button class="sell" data-act="sellg:${k}:10" ${g.goods[k] >= 10 ? '' : 'disabled'}>Bán 10 → 🪙${10 * g.goodsPrice(k)}</button>
          <button class="sell" data-act="sellg:${k}:x" ${g.surplus(k) > 0 ? '' : 'disabled'}>Bán dư ${g.surplus(k)}</button></div>`).join('');
      const dishRows = DISHES.filter(k => g.goods[k] > 0 || g.count('juicer')).map(k => { const G = GOODS[k], n = g.goods[k]; return `<div class="sitem wide"><span class="ic">${G.icon}</span><span class="nm">${G.name}<br><small>${n} trong kho · 🪙${g.goodsPrice(k)}/món</small></span>
          <button class="sell" data-act="sellg:${k}:1" ${n >= 1 ? '' : 'disabled'}>Bán 1 → 🪙${g.goodsPrice(k)}</button>
          <button class="sell" data-act="sellg:${k}:${n}" ${n >= 2 ? '' : 'disabled'}>Bán hết${n ? ` ${n}` : ''}</button></div>`; }).join('');
      return `<h3>📦 Kho hàng</h3>
        <div class="capbox"><div><span>🧺 Nông sản ${pt} / ${pc}</span>${meter(pt, pc)}</div><div><span>🪵 Gỗ ${Math.floor(g.res.wood)} / ${cap}</span>${meter(g.res.wood, cap)}</div><div><span>🪨 Đá ${Math.floor(g.res.stone)} / ${cap}</span>${meter(g.res.stone, cap)}</div><div><span>🍲 Lương thực ${Math.floor(g.res.food)} / ${cap}</span>${meter(g.res.food, cap)}</div></div>
        <h4>🌱 Hạt giống · ${Object.keys(CROPS).filter(k => g.cropUnlocked(k)).length}/${Object.keys(CROPS).length} giống đã mở</h4><div class="seeds">${seedRows}</div>
        <div class="note">Nông dân tự lấy hạt trong kho để gieo; hết hạt thì tự mua bằng xu, hết xu thì gieo cải bằng hạt để dành.</div>
        <h4>🧺 Nông sản <button class="sell quick" data-act="sellall" ${sv > 0 ? '' : 'disabled'}>⚡ Bán nhanh phần dư → 🪙${sv}</button></h4><div class="store">${goodRows}</div>
        <div class="note">Bán nông sản ngay tại kho, không cần Sạp Chợ. "Bán dư" giữ lại ${RESERVE} mỗi loại ăn được; khi lương thực sắp cạn, dân làng tự nấu nông sản rẻ nhất.${g.isFair() ? ' 🎪 Chợ phiên: giá nông sản tăng 50%!' : ''}</div>
        <h4>🍽️ Món chế biến</h4>${dishRows ? `<div class="store">${dishRows}</div>` : ''}
        <div class="note">${g.count('juicer') ? 'Bấm vào Xưởng Chế Biến trên bản đồ để nấu món mới. Món chế biến không bị bán khi bấm “Bán nhanh phần dư”, nên bạn có thể để dành cho đơn của Thương nhân.' : 'Xây Xưởng Chế Biến (cần Nhà Chung cấp 2) để nấu món đặc sản, bán giá gấp 2,5–3,5 lần nông sản thô.'}</div>
        <h4>🧱 Nguyên liệu xây dựng &amp; lương thực</h4><div class="store">` +
        ['wood', 'stone', 'food'].map(k => `<div class="sitem"><span class="ic">${ICON[k]}</span><span class="nm">${RES_NAME[k]}<br><small>${Math.floor(g.res[k])} / ${g.cap()}</small></span>
          <span class="pr">${g.price(k) > g.prevPrices[k] * (g.isFair() ? 1.5 : 1) ? '▲' : g.price(k) < g.prevPrices[k] * (g.isFair() ? 1.5 : 1) ? '▼' : '•'}</span>
          <button class="sell" data-act="sell:${k}" ${m && g.res[k] >= 10 ? '' : 'disabled'}>Bán 10 → 🪙${g.price(k)}</button>
          <button class="sell buy" data-act="buy:${k}" ${m && g.res.coins >= g.buyPrice(k) && g.res[k] + 10 <= g.cap() ? '' : 'disabled'}>Mua 10 ← 🪙${g.buyPrice(k)}</button></div>`).join('') +
        `</div><div class="note">${g.isFair() ? '🎪 Hôm nay là chợ phiên: giá bán tăng 50%! ' : ''}Giá thay đổi mỗi ngày (▲ tăng, ▼ giảm so với hôm qua); chợ phiên vào mỗi ngày chia hết cho 7. ${m ? '' : 'Xây Sạp Chợ để mua bán.'}</div>
        <div class="note">💾 Game tự lưu mỗi 15 giây và khi đóng trang.</div>
        <div class="rn">🏡 Tên làng: <input id="vnameInput" data-rename="1" maxlength="24" value="${this.esc(g.villageName)}"><button class="sell" data-act="vname">Lưu tên</button></div>
        <div class="iobtns"><button data-act="export">⬇️ Tải file lưu</button><button data-act="copy">📋 Sao chép mã lưu</button><button data-act="import">📂 Nhập file lưu</button><button data-act="paste">📥 Dán mã lưu</button><button data-act="reset">🔄 Làng mới</button><button data-act="creative">${g.creative ? '🏡 Về làng thường' : '🎨 Chế độ sáng tạo'}</button></div>`;
    }
    return '';
  }
  // Thẻ dân làng: thanh sao, ⚡ Hăng hái, món yêu thích và nút tặng món (số liệu làm tròn để không dựng lại nút liên tục)
  bondHtml(v) {
    const g = this.game, skilled = g.skilled(v.job), st = g.skill(v), x = Math.floor((v.xp && v.xp[v.job]) || 0);
    const xpRow = skilled ? (() => {
      const lo = SKILL[st - 1], hi = SKILL[st], pct = hi === undefined ? 100 : Math.round((x - lo) / (hi - lo) * 100);
      const sp = Math.round(STAR_SPEED[st - 1] * 100);
      const perk = st >= 5 ? `🥇 dụng cụ vàng · +${sp}% tốc độ · 10% thêm +1` : st >= 3 ? `🔩 dụng cụ thép · +${sp}% tốc độ · 5★: dụng cụ vàng` : `${sp ? `+${sp}% tốc độ · ` : ''}3★: dụng cụ thép, +15% tốc độ`;
      return `<div class="xprow"><span class="stars">${'★'.repeat(st)}${'☆'.repeat(5 - st)}</span><div class="xpbar"><b style="width:${pct}%"></b></div><small>${hi === undefined ? 'Tối đa' : `${x}/${hi} KN`}</small></div><div class="perk">${perk}</div>`;
    })() : '';
    const eagerLeft = (v.eagerUntil || 0) - g.time;
    const eager = eagerLeft > 0 ? `<div class="eager">⚡ Hăng hái: +25% tốc độ làm việc · còn ${Math.max(1, Math.ceil(eagerLeft / EAGER_LEN * 24))} giờ</div>` : '';
    const fav = FAVORITES[v.job] || [];
    const favTxt = fav.length ? fav.map(k => `<b>${GOODS[k].icon} ${GOODS[k].name}</b>`).join(' hoặc ') : 'món nào cũng thích';
    const have = Object.keys(RECIPES).filter(k => g.goods[k] > 0);
    const chips = have.length ? have.map(k => `<button class="${fav.includes(k) ? 'fav' : ''}" data-act="givedish:${k}" title="${GOODS[k].name}${fav.includes(k) ? ' (món yêu thích)' : ''}">${GOODS[k].icon}<small>×${g.goods[k]}</small>${fav.includes(k) ? '<i>💗</i>' : ''}</button>`).join('')
      : '<span class="none">Kho chưa có món chế biến. Nấu ở Xưởng Chế Biến nhé!</span>';
    const N = GIFT.normal, F = GIFT.fav;
    return `<div class="bond">${xpRow}${eager}<div class="fav">🍽️ Món yêu thích: ${favTxt}</div>
      ${v.job === 'child' ? '' : g.giftedToday(v) ? '<button class="giftbtn done" disabled>✅ Đã tặng hôm nay <small>(tặng tiếp sau 06:00 sáng mai)</small></button>' : `<button class="giftbtn${this.giftOpen ? ' on' : ''}" data-act="gift">🎁 Tặng món ăn${have.length ? ` <small>(${have.reduce((s, k) => s + g.goods[k], 0)} món trong kho)</small>` : ''}</button>
      ${this.giftOpen ? `<div class="giftrow">${chips}</div><div class="gnote">Món thường: +${N.energy} ⚡, +${N.glad}% 😊${skilled ? `, +${N.xp} KN` : ''} · Món yêu thích 💗: +${F.energy} ⚡, +${F.glad}% 😊${skilled ? `, +${F.xp} KN` : ''}, ⚡ Hăng hái 1 ngày</div>` : ''}`}</div>`;
  }
  // Thanh Độ Ấm Cúng (đặt trên menu Trang trí, không chen vào thanh tài nguyên)
  cozyHtml() {
    const g = this.game, cz = g.cozyInfo(), max = COZY_TIERS[COZY_TIERS.length - 1].pts;
    const farms = [...cz.farm.values()], fert = farms.filter(o => o.pct).length;
    const homes = [...cz.home.values()].filter(o => o.pct).length;
    return `<div class="cozybox"><div class="ch"><span>💗 Độ Ấm Cúng: ${cz.total} điểm · Cấp ${cz.tier}/${COZY_TIERS.length}</span><small>${cz.next ? `còn ${cz.next.pts - cz.total} điểm tới cấp ${cz.tier + 1}` : 'đã đạt cấp cao nhất'}</small></div>
      <div class="cozybar"><b style="width:${Math.min(100, cz.total / max * 100)}%"></b>${COZY_TIERS.map((t, i) => `<i class="${cz.total >= t.pts ? 'on' : ''}" style="left:${t.pts / max * 100}%"><span>Cấp ${i + 1}: ${t.pts}</span></i>`).join('')}</div>
      <div class="cz">😊 ${cz.tier ? `Hạnh phúc làng không tụt dưới <b>${cz.floor}%</b>` : 'Chưa có mốc giữ hạnh phúc'} (${COZY_TIERS.map((t, i) => `cấp ${i + 1} → ${t.floor}%`).join(' · ')})
      <br>🔥 Lửa trại: ${cz.campN} món quanh lửa${cz.camp ? `, hồi sức đêm +${Math.round(cz.camp * 100)}%` : ''} · 🏠 ${homes} nhà ngủ ngon · 🌿 ${fert}/${farms.length} ruộng màu mỡ</div></div>`;
  }
  // Bảng chọn công thức + hàng đợi 3 ô của Xưởng (số giây làm tròn để nút không bị dựng lại liên tục)
  workshopHtml(b) {
    const g = this.game, Q = b.queue || [], ready = g.readyCount(b), cur = Q.find(e => !g.isReady(b, e));
    const QM = g.queueMax(b);
    const slots = Array.from({ length: QM }, (_, i) => {
      const e = Q[i];
      if (!e) return '<div class="qs empty">Trống</div>';
      const R = RECIPES[e.r], T = g.cookTime(b, e.r);
      if (g.isReady(b, e)) return `<div class="qs ready"><b>${R.icon}</b><span>Xong ✓</span></div>`;
      if (e === cur) {
        const left = Math.max(1, Math.ceil(T - e.t));
        return `<div class="qs cook"><b>${R.icon}</b><span>${b.upgrading ? 'Tạm dừng' : `còn ${left} giây`}</span><i style="width:${Math.round((1 - left / Math.ceil(T)) * 100)}%"></i><button data-act="uncook:${i}" title="Huỷ, trả nguyên liệu">✕</button></div>`;
      }
      return `<div class="qs wait"><b>${R.icon}</b><span>Chờ nấu</span><button data-act="uncook:${i}" title="Huỷ, trả nguyên liệu">✕</button></div>`;
    }).join('');
    const full = Q.length >= QM;
    const rows = Object.entries(RECIPES).map(([k, R]) => {
      const open = g.recipeOpen(k), has = g.hasFor(k), price = g.goodsPrice(k);
      const need = Object.entries(R.need).map(([n, c]) => { const have = g.stockOf(n); return `<span class="${have >= c ? 'ok' : 'no'}">${n === 'wood' ? ICON.wood : CROPS[n].icon} ${Math.min(have, 999)}/${c}</span>`; }).join('');
      const lock = open ? '' : Object.keys(R.need).filter(n => n !== 'wood' && !g.cropUnlocked(n)).map(n => `🔒 ${CROPS[n].name}`).join(' · ');
      return `<div class="rcp${open ? '' : ' off'}"><span class="ic">${R.icon}</span><span class="nm">${R.name}<small class="need">${open ? need : lock}</small><small>⏱ ${Math.round(g.cookTime(b, k))} giây · 🪙 ${price} <s>${Math.round(rawValue(R.need))}</s></small></span>
        <button class="sell" data-act="cook:${k}" ${open && has && !full ? '' : 'disabled'}>Nấu</button></div>`;
    }).join('');
    return `<div class="up">🍳 Hàng đợi ${Q.length}/${QM} ô (Xưởng cấp ${b.level || 1})${b.cooking ? ' · <span class="smk">💨 đang nấu</span>' : ''}<div class="qslots">${slots}</div>
      ${ready ? `<button class="upbtn" data-act="collect">🧺 Thu ${ready} món về Kho hàng</button>` : ''}</div>
      <div class="up">📖 Công thức <small>(nguyên liệu có / cần · giá bán, gạch ngang là giá bán thô)</small><div class="rcps">${rows}</div></div>`;
  }
  renderWelcome() {
    const g = this.game, o = g.offlineGift, el = $('welcome'), sp = $('splash');
    if (!o || (sp && !sp.classList.contains('hidden'))) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const h = Math.floor(o.mins / 60), m = o.mins % 60, room = k => Math.max(0, g.cap() - Math.floor(g.res[k]));
    const row = (ic, name, n, k) => `<div><span>${ic} ${name}</span><b>+${n}${k && n > room(k) ? ` <small>(kho còn ${room(k)})</small>` : ''}</b></div>`;
    setHtml(el, `<div class="sumbox panel wbox"><div class="wic">🏡🔥</div><h2>Chào mừng trở lại ${this.esc(g.villageName)}!</h2>
      <div class="sumtitle">Bạn đi vắng ${h ? `${h} giờ ` : ''}${m} phút${o.mins >= 360 ? ' (tính tối đa 6 giờ)' : ''}. Dân làng vẫn chăm chỉ làm việc và để dành quà cho bạn:</div>
      <div class="sumgrid">${o.coins ? row('🪙', 'Xu', o.coins) : ''}${o.wood ? row('🪵', 'Gỗ', o.wood, 'wood') : ''}${o.stone ? row('🪨', 'Đá', o.stone, 'stone') : ''}</div>
      <div class="wnote">Gỗ theo số Tiều phu, đá theo số Thợ đá, xu theo số người đang có nghề. Phần vượt sức chứa kho sẽ không nhận được.</div>
      <button data-act="claimoff">🎁 Nhận quà</button></div>`);
  }
  renderTut() {
    const g = this.game, el = $('tut');
    document.querySelectorAll('#toolbar button').forEach(b => b.classList.remove('pulse'));
    if (g.tut < 0 || g.tut >= TUT.length) { el.classList.add('hidden'); return; }
    const st = TUT[g.tut];
    if (st.done && st.done(g, this)) { g.tut = g.tut + 1 >= TUT.length ? -1 : g.tut + 1; return this.renderTut(); }
    el.classList.remove('hidden');
    if (st.tab && this.tab !== st.tab) document.querySelector(`#toolbar button[data-tab="${st.tab}"]`).classList.add('pulse');
    setHtml(el, `<h3>🧭 Hướng dẫn <small>${g.tut + 1}/${TUT.length}</small></h3><p>${st.text}</p>
      <div class="tb">${st.last ? '' : '<button data-act="skip" class="ghost">Bỏ qua</button>'}${st.next ? `<button data-act="next">${st.last ? 'Bắt đầu chơi' : 'Tiếp'}</button>` : ''}</div>`);
  }
  renderInfo() {
    const el = $('info'), s = this.sel, g = this.game;
    if (!s) { el.classList.add('hidden'); el.classList.remove('vcard'); el._h = ''; return; }
    el.classList.remove('hidden');
    el.classList.toggle('vcard', s.kind === 'villager');
    el.classList.toggle('wshop', s.kind === 'building' && !!s.ref.def.workshop && s.ref.done);
    if (s.kind === 'caravan') {
      const C = s.ref, left = Math.max(0, CARAVAN.leave - g.hours()), beds = g.freeBeds();
      const offers = C.offers.map((o, i) => {
        const err = g.canHire(o), dishes = Object.entries(o.dishes).map(([k, n]) => `<span class="${(g.goods[k] || 0) >= n || g.creative ? '' : 'no'}">${GOODS[k].icon} ${n} (có ${g.goods[k] || 0})</span>`).join(' ');
        return `<div class="up">${JOBS[o.job].icon} <b>${JOBS[o.job].name} ${'★'.repeat(o.stars)}${'☆'.repeat(5 - o.stars)}</b> · Tinh anh: +${Math.round((CARAVAN.eliteSpeed - 1) * 100)}% tốc độ, dụng cụ thép
          <div class="cost" style="margin-top:4px"><span class="${g.res.coins >= o.coins || g.creative ? '' : 'no'}">🪙 ${o.coins}</span> ${dishes}</div>
          <button class="upbtn" data-act="hire:${i}" ${err ? 'disabled' : ''}>${o.taken ? '✓ Đã theo về làng' : C.hired ? 'Đoàn chỉ cho 1 người ở lại' : '🤝 Mời về làng'}</button></div>`;
      }).join('');
      setHtml(el, `<button class="x" data-act="close">×</button><h3>🏕️ Đoàn lữ hành</h3>
        <div class="ds">Rời làng lúc hoàng hôn (còn khoảng ${Math.floor(left)} giờ) · 🛏️ Chỗ ở trống: ${beds}${beds ? '' : ' — cần thêm chỗ ở (xây nhà hoặc nhận thưởng Lễ hội)'}</div>
        <div class="ds">Trong lúc đoàn ở làng, không ai khác chuyển đến để giữ chỗ cho người Tinh anh. Mỗi lần ghé chỉ mời được 1 người.</div>${offers}`);
      return;
    }
    if (s.kind === 'campfire') {
      const L = g.campLevel, cost = g.campUpCost(), lit = g.fireWarm();
      const stars = `<span class="stars">${'★'.repeat(L)}${'☆'.repeat(MAX_LV_MAIN - L)}</span>`;
      const cz = g.cozyInfo();
      setHtml(el, `<button class="x" data-act="close">×</button><h3>🔥 Lửa trại trung tâm <small>Cấp ${L} ${stars}</small></h3>
        <div class="st">${lit ? '🔥 Đang cháy ấm' : '🪵 Đã tắt'}${g.survival ? ` · đốt ${SURV.fireDaily} 🪵 mỗi ngày` : ''}</div>
        <div class="ds">🏮 Vùng ấm cúng: ${g.campR()} ô quanh lửa (${cz.campN} món trang trí) · 🔥 Nghỉ bên lửa hồi sức ${g.campRestMul() > 1 ? `+${Math.round((g.campRestMul() - 1) * 100)}%` : 'bình thường'}</div>
        ${g.survival && !lit ? `<button class="upbtn" data-act="relight">🔥 Nhóm lại lửa (${SURV.relight} 🪵)</button>` : ''}
        <div class="up">${L >= MAX_LV_MAIN ? `Cấp ${L} ${stars} · Đã đạt cấp tối đa` : `Lên cấp ${L + 1}: vùng ấm cúng ${g.campR() + 1} ô, nghỉ bên lửa hồi sức thêm 15%
          <div class="cost" style="margin-top:4px">${costHtml(g, cost)}</div>
          <button class="upbtn" data-act="campup" ${g.canAfford(cost) ? '' : 'disabled'}>⭐ Nâng cấp Lửa trại</button>`}</div>`);
      return;
    }
    if (s.kind === 'zone') {
      const zn = s.ref, open = g.zones.has(zn.id), cost = g.zoneCost(), cz = g.cozyInfo().total, need = g.zoneCozy(), okCz = g.creative || cz >= need, okTh = g.creative || g.thLevel() >= 2;
      setHtml(el, `<button class="x" data-act="close">×</button><h3>${zn.icon} ${zn.name}</h3>
        <div class="ds">Một vùng rừng rộng ngoài làng chính. Mở khoá để dọn rừng ở giữa thành đất xây nhà, ruộng và trang trí; có đường nối về làng, thêm cây để chặt và đá để khai thác.</div>
        ${open ? '<div class="st">✅ Đã mở. Vùng đất này là của làng bạn: tự do xây dựng!</div>' : `<div class="up">🗺️ Mở vùng đất (${g.zones.size + 1}/${ZONE_COZY.length})${okTh ? '' : '<br><span class="no">🔒 Cần Nhà Chung cấp 2</span>'}
          <br><span class="${okCz ? '' : 'no'}">💗 Cần ${need} điểm Ấm cúng (đang có ${cz})</span>
          <div class="cost" style="margin-top:4px">${costHtml(g, cost)}</div>
          <button class="upbtn" data-act="zone:${zn.id}" ${okTh && okCz && g.canAfford(cost) ? '' : 'disabled'}>🗺️ Mở ${zn.name}</button></div>`}`);
      return;
    }
    if (s.kind === 'villager') {
      const v = s.ref;
      const home = (v.home ? `🏠 Ở tại ${v.home.def.name}` : '🏠 Chưa có nhà') + ` · ${v.age} tuổi`;
      const sp = v.spouse && g.villagers.find(o => o.id === v.spouse), bf = g.bestFriend(v);
      const rel = [sp ? `💍 Bạn đời: ${sp.name}` : '', bf ? `🤝 Bạn thân: ${bf.name}` : '', v.child ? `🧒 Sẽ lớn sau ${Math.max(1, 2 - (g.day() - v.child))} ngày` : ''].filter(Boolean).join(' · ');
      const doing = g.statusOf(v);
      const btns = v.job === 'child' ? '' : Object.entries(JOBS).filter(([, j]) => !j.kid).map(([k, j]) => {
        const full = k !== v.job && g.jobCount(k) >= g.jobLimit(k);
        return `<button class="${k === v.job ? 'on' : ''}" data-act="setjob:${k}" ${full ? 'disabled' : ''}>${j.icon} ${j.name}</button>`;
      }).join('');
      setHtml(el, `<button class="x" data-act="close">×</button><h3>${JOBS[v.job].icon} ${v.name} <small>${JOBS[v.job].name}${v.job !== 'idle' ? ` <span class="stars">${'★'.repeat(g.skill(v))}${'☆'.repeat(5 - g.skill(v))}</span>` : ''}</small></h3>
        <div class="st now">${doing}</div><div class="ds">${g.moodIcon(g.mood(v))} ${g.mood(v)}% · ${v.energy < 25 ? '🥵' : '⚡'} ${Math.round(v.energy)}% · ${home}</div>
        ${g.survival && g.warm(v) ? `<div class="ds">🔥 Ấm áp: miễn lạnh thêm ${mmss(v.warmUntil - g.time)}</div>` : g.isCold(v) ? '<div class="ds">❄️ Lạnh cóng: mất sức nhanh hơn 50%. Nhóm lại lửa trại hoặc nấu Súp Rau Củ Ấm.</div>' : ''}
        ${g.starving() ? '<div class="ds">😩 Đói bụng: làm việc chậm 40%, tạm ngưng nhận kinh nghiệm cho tới khi kho có lương thực.</div>' : ''}
        ${this.bondHtml(v)}
        ${v.elite ? `<div class="ds">⭐ Tinh anh: làm việc nhanh hơn ${Math.round((CARAVAN.eliteSpeed - 1) * 100)}%, cầm sẵn dụng cụ thép</div>` : ''}
        ${g.blessCost(v) && (g.res.shards || g.stats.shards) ? `<button class="upbtn" data-act="bless" ${g.res.shards >= g.blessCost(v) ? '' : 'disabled'}>🌠 Chúc phúc lên ${g.skill(v) + 1}★ · ${g.blessCost(v)} Mảnh Sao Băng (đang có ${g.res.shards || 0})</button>` : ''}
        <div class="jobbtns">${btns}</div>
        <details class="wardrobe" ${this.wardrobeOpen ? 'open' : ''}><summary>⋯ Thêm: trang phục, đổi tên${rel ? ', quan hệ' : ''}</summary>${rel ? `<div class="st">${rel}</div>` : ''}<div class="st">👕 Trang phục (10 xu mỗi lần đổi)</div>
        <div class="sw">${SHIRTS.map(c => `<button data-act="shirt:${c}" style="background:${c}" class="${v.outfit && v.outfit.shirt === c ? 'on' : ''}"></button>`).join('')}</div>
        <div class="pc">${Object.entries(HATS).map(([k, n]) => `<button data-act="hat:${k}" class="${((v.outfit && v.outfit.hat) || 'job') === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="rn"><input id="renameInput" data-rename="1" maxlength="24" placeholder="Tên mới"><button class="sell" data-act="rename">✏️ Đổi tên</button></div>${v.lastLine ? `<div class="say">💬 “${v.lastLine}”</div>` : ''}</details>`);
    } else {
      const b = s.ref, d = b.def;
      let st = b.done ? 'Đang hoạt động' : `Đang xây: ${Math.floor(b.progress * 100)}% (${b.builders} thợ xây)`;
      let farmUi = '';
      if (b.done && b.farm) {
        const F = b.farm, C = F.cur && CROPS[F.cur], ten = g.tenders(b), ripe = C && F.growth >= 1, eta = g.etaOf(b);
        const bonus = [ten ? `👩‍🌾 ${ten} người đang chăm: nhanh hơn ${Math.round((1 - 1 / [1, 1.25, 1.4, 1.5][ten]) * 100)}%` : '', g.buffOn() ? '🎉 Hưng phấn x2' : ''].filter(Boolean).join(' · ');
        st = C ? `${C.icon} ${C.name} · giai đoạn ${stageOf(F.growth)}/5: ${STAGES[stageOf(F.growth) - 1]}<br>${ripe ? '✅ Đã chín, thu hoạch được!' : `${Math.floor(F.growth * 100)}% · chín sau ~${eta === Infinity ? '?' : mmss(eta)}`}` : '🟫 Ô ruộng đang trống';
        st += `<br>👩‍🌾 Nông dân phụ trách: ${F.farmers.size}/${g.farmSlots(b)}${bonus ? `<br>${bonus}` : ''}`;
        if (g.survival && g.season() === 3) st += g.frosty(b) ? '<br>❄️ Sương giá: cây lớn chậm thêm 50%. Đặt Đèn Lồng hoặc Đèn Đường trong 4 ô quanh ruộng để sưởi ấm.' : '<br>🏮 Có đèn sưởi ấm: không bị sương giá.';
        if (g.survival && g.farmAura(b).guard) st += '<br>🎎 Có Bù Nhìn canh: cáo không dám lại gần.';
        const opts = Object.entries(CROPS).map(([k, c]) => g.cropUnlocked(k)
          ? `<button class="${F.crop === k ? 'on' : ''}" data-act="crop:${k}" title="${c.kind}: lớn ~${mmss(c.grow)}, ${g.cropYield(b, k)} ${c.icon}/vụ, giá ${c.price} xu/cái, nấu ra ${c.food} 🍲">${c.icon} ${c.name}<small>${mmss(c.grow)} · ${g.cropYield(b, k)}${c.icon} · 🌱${g.seeds[k]}</small></button>`
          : `<button class="lock" data-act="crop:${k}" title="${this.esc(g.unlockText(k))}">${c.icon} ${c.name}<small>🔒 ${g.unlockText(k).replace('Nhận thưởng nhiệm vụ', 'Nhiệm vụ')}</small></button>`).join('');
        farmUi = `<div class="up">🌱 Giống gieo ${F.cur ? 'vụ sau' : 'ngay'}<div class="crops">${opts}</div>
          ${g.ripeCount(b) ? `<button class="upbtn" data-act="harvest">🧺 Thu hoạch ${g.ripeCount(b)} ô chín (tự gieo lại)</button>` : !F.cur ? `<button class="upbtn" data-act="plant">🌱 Gieo ${CROPS[F.crop].name.toLowerCase()}</button>` : ''}
          <div class="note" style="margin-top:6px">👆 Nhấn giữ rồi vuốt qua các ô luống để thu ô chín và gieo ô trống. ✨ Ô Bội thu (15%) cho gấp đôi và +2 xu. Ngắn ngày quay vòng vốn nhanh và nuôi làng tốt; dài ngày lãi cao hơn rõ rệt. Có nông dân phụ trách thì tự thu hoạch và gieo lại.</div></div>`;
      }
      if (b.done && d.workshop) farmUi = this.workshopHtml(b);
      let fert = '';
      if (b.type === 'farm') {
        const o = g.cozyInfo().farm.get(b);
        if (o && o.pct) { fert = `<span class="fert" title="Đất Màu Mỡ: ${o.n} món trang trí cạnh ruộng">🍃 −${Math.round(o.pct * 100)}%</span>`; st += `<br>🍃 Đất Màu Mỡ: ${o.n} món trang trí cạnh ruộng, cây lớn nhanh hơn (giảm ${Math.round(o.pct * 100)}% thời gian)`; }
        else if (b.done) st += `<br><small>🌿 Đặt bụi hoa, bồn hoa, bù nhìn, đèn (và tối đa 2 đoạn hàng rào) trong ${COZY_R.farm} ô quanh ruộng để có Đất Màu Mỡ.</small>`;
      }
      if (b.done && d.pop) { const r = g.restOf(b); st += r ? `<br>🏮 Góc ấm cúng: dân ngủ ở đây hồi sức nhanh hơn ${Math.round(r * 100)}%` : `<br><small>🏮 Đặt đèn lồng, ghế gỗ, bụi hoa trong ${String(COZY_R.rest).replace('.', ',')} ô quanh nhà để dân ngủ hồi sức nhanh hơn.</small>`; }
      if (b.done && d.cozyPoints) st += `<br>💗 +${d.cozyPoints} Ấm cúng${d.zone.includes('rest') ? ' · 🔥 hồi sức cho nhà và lửa trại gần đó' : ''}${d.zone.includes('farm') ? ' · 🌿 làm đất màu mỡ cho ruộng gần đó' : ''}`;
      if (b.done && b.type === 'bakery') { const bs = g.bakersIn(b); st += bs.length ? `<br>🔥 Lò đang nướng · 🧑‍🍳 ${bs.map(o => o.name).join(', ')} đang làm bánh trong tiệm` : '<br>🌑 Lò nguội · chưa có thợ bánh trong tiệm'; }
      if (b.done && (b.type === 'lumber' || b.type === 'quarry')) st += ` · 📦 Kho tạm: ${b.stock || 0} ${b.type === 'lumber' ? 'gỗ' : 'đá'}${b.hauler ? ` (${b.hauler.name} đang chở về kho)` : ''}`;
      if (b.upgrading) st = `${b.repairing ? '🔧 Đang sửa chữa' : 'Đang nâng cấp'}: ${Math.floor(b.progress * 100)}% (${b.builders} thợ xây)`;
      if ((!b.done || b.upgrading) && !g.jobCount('build')) st += '<br>⚠️ Chưa có thợ xây! Giao việc ở mục Dân làng.';
      let up = '';
      if (d.up && b.done) {
        const mx = g.maxLevel(b), stars = `<span class="stars">${'★'.repeat(b.level)}${'☆'.repeat(Math.max(0, mx - b.level))}</span>`;
        if (b.type === 'house' && b.level > 1) st += `<br>🛏️ Nhà cấp ${b.level}: dân ngủ ở đây hồi sức thêm ${Math.round(g.homeLvRest(b) * 100)}%`;
        if (b.type === 'storehouse') st += `<br>📦 Nhà Kho cấp ${b.level}: +${200 + 150 * (b.level - 1)} sức chứa (cả làng ${g.cap()})`;
        if (b.level >= mx) up = `<div class="up">Cấp ${b.level} ${stars} · Đã đạt cấp tối đa</div>`;
        else {
          const cost = g.upCost(b);
          up = `<div class="up">Cấp ${b.level} ${stars} · Lên cấp ${b.level + 1}: ${d.up}
            <div class="cost" style="margin-top:4px">${costHtml(g, cost)}</div>
            <button class="upbtn" data-act="upgrade" ${!b.upgrading && g.canAfford(cost) ? '' : 'disabled'}>⭐ ${b.upgrading ? 'Đang nâng cấp...' : 'Nâng cấp'}</button></div>`;
        }
      }
      if (b.type === 'townhall' && b.done) {
        const e = g.nextExpand();
        up += e ? `<div class="up">🌲 Mở rộng làng (vùng xây dựng rộng hơn)${g.thLevel() < e.req ? `<br><span class="no">🔒 Cần Nhà Chung cấp ${e.req}</span>` : ''}
          <div class="cost" style="margin-top:4px">${costHtml(g, e.cost)}</div>
          <button class="upbtn" data-act="expand" ${g.thLevel() >= e.req && g.canAfford(e.cost) ? '' : 'disabled'}>🌲 Mở rộng</button></div>` : '<div class="up">🌲 Làng đã mở rộng tối đa</div>';
      }
      if (b.type === 'townhall' && b.done) {
        up += `<div class="up">🗺️ Vùng đất mở rộng (${g.zones.size}/${ZONES.length}) · bấm biển gỗ giữa rừng để mở<div class="zl">${ZONES.map(zn => `<span class="zo">${zn.icon} ${zn.name} · ${g.zones.has(zn.id) ? '✅ đã mở' : '🌲 còn rừng'}</span>`).join('')}</div></div>`;
      }
      let cust = '';
      if (b.done && b.model.userData.roof) {
        cust = `<div class="up">🎨 Màu mái<div class="sw">${ROOF_COLORS.map(c => `<button data-act="roof:${c}" style="background:${c}" class="${(b.roofColor || '') === c ? 'on' : ''}"></button>`).join('')}</div>`;
        if (b.type === 'house') cust += `<div style="margin-top:6px">🪴 Trang trí hiên</div><div class="pc">${PORCH.map((n, i) => `<button data-act="porch:${i}" class="${(b.porch || 0) === i ? 'on' : ''}">${n}</button>`).join('')}</div>`;
        cust += '</div>';
      }
      setHtml(el, `<button class="x" data-act="close">×</button><h3>${d.icon} ${d.name}</h3>${fert}<div class="ds">${d.desc}</div><div class="st">${st}</div>${farmUi}${up}${cust}`);
    }
  }
}
