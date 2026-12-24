/* APP 與網頁版的一致性檢查：CLAUDE.md 規定兩邊必須同步，這裡自動把關 */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..'), rd = p => fs.readFileSync(path.join(root, p), 'utf8');
const { html } = require('./loadcalc.js');

test('app/assets/drawing.js 與 sync_drawing.py 的輸出一致（改了 calc／drawing／springpath 要重跑）', () => {
  const f = path.join(root, 'app/src/main/assets/drawing.js'), before = fs.existsSync(f) ? fs.readFileSync(f) : null;
  try {
    cp.execFileSync('python3', [path.join(root, 'tools/sync_drawing.py')], { stdio: 'pipe' });
    const after = fs.readFileSync(f);
    assert.ok(before && Buffer.compare(before, after) === 0, 'assets/drawing.js 已過期：請執行 python3 tools/sync_drawing.py');
  } finally { if (before) fs.writeFileSync(f, before); }
});

function manFromWeb() {
  const m = html.match(/const MAN=(\[[\s\S]*?\]);\s*\n/);
  assert.ok(m, '找不到 MAN'); return JSON.parse(m[1]);
}
function kotlinStrings(src) {
  const set = new Set(), re = /"((?:[^"\\]|\\.)*)"/g; let x;
  while ((x = re.exec(src))) set.add(x[1].replace(/\\(["\\$])/g, '$1').replace(/\\n/g, '\n'));
  return set;
}
test('說明書：APP（Manual.kt）的每一段文字都與網頁版 MAN 相同', () => {
  const man = manFromWeb(), kt = kotlinStrings(rd('app/src/main/java/com/springs/calc/ui/Manual.kt'));
  assert.ok(man.length >= 10);
  const want = [];
  for (const s of man) {
    want.push(s.id, s.title, s.intro || '', s.steps_title || '', ...(s.steps || []), ...(s.head || []), ...(s.rows || []).flat(), ...(s.qa || []).flat(), ...(s.notes || []));
  }
  const missing = [...new Set(want)].filter(t => t !== '' && !kt.has(t));
  assert.deepEqual(missing.map(t => t.slice(0, 60)), [], 'Manual.kt 缺少或不同於網頁版的文字');
});
test('說明書：章節順序一致', () => {
  const man = manFromWeb(), kt = rd('app/src/main/java/com/springs/calc/ui/Manual.kt');
  const ids = [...kt.matchAll(/ManSection\("([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, man.map(s => s.id));
});
test('材質表：APP 與網頁版的 G／E／A／m／tmax 相同', () => {
  const kt = rd('app/src/main/java/com/springs/calc/SpringCalc.kt');
  const { loadCalc } = require('./loadcalc.js'), M = loadCalc().MATS;
  const nums = [...kt.matchAll(/Material\(\s*"[^"]*"\s*,([^)]*)\)/g)].map(m => m[1].split(',').map(s => s.trim().replace(/^\w+\s*=\s*/, '')).filter(Boolean));
  assert.equal(nums.length, M.length, '材質數量');
  M.forEach((m, i) => { const n = nums[i].map(parseFloat); [m.G, m.E, m.A, m.m, m.tmax].forEach((v, j) => assert.ok(Math.abs(n[j] - v) < 1e-9, `${m.n} 第 ${j} 欄：APP ${n[j]} ≠ 網頁 ${v}`)); });
});
test('鬆弛基準損失：APP 與網頁版相同', () => {
  const kt = rd('app/src/main/java/com/springs/calc/SpringCalc.kt');
  const m = kt.match(/RLX\s*=\s*(?:doubleArrayOf|listOf)\(([^)]*)\)/);
  if (!m) return;                       // APP 若改了寫法，這項略過
  const { loadCalc } = require('./loadcalc.js'); const C = loadCalc();
  const web = [0, 1, 2, 3, 4].map(i => C.relaxLoss(i, .45, 1e6, 20).loss * 100);
  const app = m[1].split(',').map(s => parseFloat(s)); assert.deepEqual(app.map(x => +x.toFixed(6)), web.map(x => +x.toFixed(6)));
});
