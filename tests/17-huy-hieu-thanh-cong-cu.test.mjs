// Kiểm tra headless: huy hiệu đỏ trên thanh công cụ (Nhật ký, Sổ tay) — mỗi nút một huy hiệu nằm đúng góc nút đó, quá 99 thì hiện "99+"
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.document = { createElement: () => ({ getContext: () => noop, width: 0, height: 0, style: {} }) };
globalThis.window = globalThis;
const { readFileSync } = await import('node:fs');
const { badgeText } = await import(new URL('../src/ui.js', import.meta.url).href);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

ok(badgeText(0) === '' && badgeText(-3) === '', 'Không có mục mới: huy hiệu ẩn (chữ rỗng)');
ok(badgeText(1) === '1' && badgeText(99) === '99', 'Từ 1 tới 99: hiện đúng số');
ok(badgeText(100) === '99+' && badgeText(5000) === '99+', 'Quá 99: gọn thành "99+"');

// CSS: mọi nút trên thanh công cụ đều là mốc định vị, để huy hiệu Sổ tay không trôi sang đè lên Nhật ký
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
ok(/#toolbar button\s*\{\s*position:\s*relative;?\s*\}/.test(css), 'Mọi nút thanh công cụ có position: relative');
ok(!/#toolbar button\[data-tab="log"\]\s*\{\s*position/.test(css), 'Không còn mốc định vị riêng cho mỗi nút Nhật ký');
ok((css.match(/::after\s*\{\s*content:\s*attr\(data-n\)/g) || []).length === 1, 'Huy hiệu chỉ vẽ bằng một quy tắc ::after (một phần tử mỗi nút, không tạo thẻ DOM mới)');

console.log(fails ? `\n${fails} kiểm tra lỗi` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
