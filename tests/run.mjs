// Chạy toàn bộ bộ kiểm tra headless (Node, không cần trình duyệt): node tests/run.mjs  hoặc  npm test
// Mỗi file in PASS / FAIL từng mục và thoát mã 1 nếu có mục lỗi.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
const only = process.argv[2];
const files = readdirSync(dir).filter(f => f.endsWith('.test.mjs') && (!only || f.includes(only))).sort();
let pass = 0, fail = 0, bad = [];
for (const f of files) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [dir + f], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const out = (r.stdout || '') + (r.stderr || '');
  const p = (out.match(/^PASS /gm) || []).length, q = (out.match(/^FAIL /gm) || []).length;
  pass += p; fail += q;
  const ok = r.status === 0 && q === 0;
  if (!ok) bad.push(f);
  console.log(`${ok ? '✔' : '✘'} ${f}: ${p} đạt, ${q} lỗi (${((Date.now() - t0) / 1000).toFixed(1)} giây)`);
  if (!ok) for (const line of out.split('\n')) if (/^FAIL |Error/.test(line)) console.log('    ' + line);
}
console.log(`\nTổng: ${files.length} bộ, ${pass} mục đạt, ${fail} mục lỗi${bad.length ? ` · bộ lỗi: ${bad.join(', ')}` : ''}`);
process.exit(bad.length ? 1 : 0);
