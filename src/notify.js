// Thông báo: một banner duy nhất trên màn hình (tự ẩn sau 2,5 giây, mỗi loại cảnh báo cách nhau ít nhất 20 giây)
// và bể phần tử DOM dùng lại cho chữ nổi, icon bay, bong bóng thoại (không tạo / xoá DOM liên tục).
export const BANNER_MS = 2500, BANNER_CD = 20000; // tính theo thời gian thật nên không dồn lại khi tua x2 / x3
// Chỉ các tình huống khẩn cấp / sự kiện chính mới lên banner; mọi thông báo khác của làng chỉ ghi vào Nhật ký
export const BANNER_KINDS = ['fire', 'food', 'fox', 'storm', 'merchant', 'fest', 'caravan', 'meteor'];

// Cổng cooldown thuần (kiểm thử được không cần DOM). kind rỗng = phản hồi trực tiếp thao tác của người chơi: không cooldown.
export function bannerGate(cool, kind, now, cd = BANNER_CD) {
  if (!kind) return true;
  if (now - (cool[kind] ?? -Infinity) < cd) return false;
  cool[kind] = now;
  return true;
}

// Đổi chữ ngay trên nút văn bản sẵn có (không thay nút DOM như textContent)
export function setText(el, t) {
  const n = el.firstChild;
  if (n && n.nodeType === 3 && !n.nextSibling) { if (n.data !== t) n.data = t; }
  else if (el.textContent !== t) el.textContent = t;
}
// Khởi động lại hoạt ảnh CSS của một phần tử dùng lại
export function replay(el) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }

// Bể DOM cố định: tạo dần tới `max` phần tử rồi dùng lại phần tử cũ nhất. Phần tử rảnh chỉ bị ẩn, không bị xoá.
export class DomPool {
  constructor(parent, cls, max) { this.parent = parent; this.cls = cls; this.max = max; this.items = []; this.stamp = 0; }
  take(extra) {
    let it = null;
    for (const o of this.items) if (!o.on) { it = o; break; }
    if (!it && this.items.length < this.max) {
      const el = document.createElement('div');
      el.style.display = 'none';
      this.parent.appendChild(el);
      it = { el, on: false, s: 0 };
      this.items.push(it);
    }
    if (!it) for (const o of this.items) if (!it || o.s < it.s) it = o; // đầy: lấy phần tử cũ nhất
    const cls = this.cls + (extra ? ' ' + extra : '');
    if (it.el.className !== cls) it.el.className = cls;
    it.on = true; it.s = ++this.stamp;
    it.el.style.display = '';
    return it;
  }
  free(it) { if (!it.on) return; it.on = false; it.el.style.display = 'none'; }
}

// Ghi style chỉ khi giá trị đổi đáng kể (tránh ghi DOM mỗi khung hình)
export function place(it, x, y, op) {
  if (Math.abs(x - (it.px ?? -1e9)) > 0.5 || Math.abs(y - (it.py ?? -1e9)) > 0.5) { it.px = x; it.py = y; it.el.style.left = `${x}px`; it.el.style.top = `${y}px`; }
  if (op !== undefined) { const q = Math.round(op * 20) / 20; if (q !== it.po) { it.po = q; it.el.style.opacity = String(q); } }
}
