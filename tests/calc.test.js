/* 計算核心單元測試（node --test tests/）：基準數值＋物理不變式 */
const test = require('node:test'), assert = require('node:assert/strict');
const { loadCalc } = require('./loadcalc.js');
const C = loadCalc(), M = C.MATS;
const near = (a, b, tol = 1e-6, msg) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${msg || ''} 得到 ${a}，預期 ${b}`);

test('壓縮彈簧：基準案例（琴鋼線 d2 OD16 Na8 L0=60 L=40 閉端磨平）', () => {
  const r = C.compression(2, 16, 8, 60, 40, M[0], 'cg');
  near(r.D, 14); near(r.c, 7); near(r.k, 7.224854227405248); near(r.nt, 10); near(r.ls, 20);
  near(r.F, 144.49708454810497); near(r.tau, 780.992562108019); near(r.Fs, 288.99416909620993);
});
test('壓縮彈簧：F=k×變形量、旋繞比過大/過小有警告', () => {
  const r = C.compression(2, 16, 8, 60, 40, M[0], 'cg');
  near(r.F, r.k * 20);
  assert.ok(C.compression(2, 6, 8, 60, 40, M[0], 'cg').w.some(s => s.includes('C<4')));
  assert.ok(C.compression(1, 16, 8, 60, 40, M[0], 'cg').w.some(s => s.includes('C>12')));
  assert.ok(C.compression(2, 16, 8, 60, 70, M[0], 'cg').w.some(s => s.includes('大於自由長度')));
});
test('端部型式：總圈數與密合高度', () => {
  const E = C.ENDS; near(E.cg.nt(8), 10); near(E.cg.ls(8, 2), 20); near(E.c.ls(8, 2), 22); near(E.o.nt(8), 8); near(E.og.nt(8), 9);
});
test('壓縮彈簧：線徑越大剛性越高、圈數越多剛性越低', () => {
  const k = (d, na) => C.compression(d, 16, na, 60, 40, M[0], 'cg').k;
  assert.ok(k(2.5, 8) > k(2, 8)); assert.ok(k(2, 10) < k(2, 8));
});
test('疲勞：基準案例與單調性', () => {
  const f = C.fatigue(400, 100, 2, M[0], false);
  near(f.sut, 1999.5828037875656); near(f.sse, 261.96491774258936); near(f.nf, 1.5922529354104051);
  assert.equal(f.N, Infinity);                       // 安全係數>1 ⇒ 無限壽命
  const hi = C.fatigue(900, 100, 2, M[0], false), lo = C.fatigue(700, 100, 2, M[0], false);
  assert.ok(hi.N <= lo.N, '應力越大壽命越短');
  assert.ok(C.fatigue(900, 100, 2, M[0], true).N >= hi.N, '珠擊不應縮短壽命');
  assert.ok(C.fatigue(500, 500, 2, M[0], false).w.some(s => s.includes('幅為 0')));
});
test('扭力彈簧：基準案例', () => {
  const t = C.torsion(2, 16, 6, 30, 30, 90, 30, M[0]);
  near(t.na, 6.4547284088339865); near(t.kd, 9.946499929958438); near(t.M, 895.1849936962594);
  near(t.F, t.M / 30); near(t.sig, 1275.4736164260958); near(t.dc, 15.44);
  assert.ok(C.torsion(2, 16, 6, 30, 30, 90, 30, M[0]).M < C.torsion(2, 16, 6, 30, 30, 180, 30, M[0]).M);
});
test('拉伸彈簧：基準案例與初張力', () => {
  const e = C.extension(2, 16, 8, 60, 80, 10, 200, M[0], 7, 4);
  near(e.k, 7.224854227405248); near(e.F, 10 + e.k * 20); near(e.tau, 835.0415807820265); near(e.hb, 1590.0870305429246);
  const it = C.initialTension(2, 14); assert.ok(it.lo < it.fi && it.fi < it.hi);
  assert.ok(C.extension(2, 16, 8, 60, 50, 10, 200, M[0], 7, 4).w.some(s => s.includes('無拉力')));
  assert.ok(C.extension(2, 16, 8, 60, 80, 10, 200, M[0], 0.5, 4).w.some(s => s.includes('鉤環半徑')));
});
test('鬆弛（衰減）模型：基準值、單調性與上限', () => {
  const b = C.relaxLoss(0, 0.45, 1e6, 20);
  near(b.loss, 0.02); near(b.tf, 1); assert.equal(b.hot, false);
  assert.ok(C.relaxLoss(0, .6, 1e6, 20).loss > b.loss, '應力比越高損失越大');
  assert.ok(C.relaxLoss(0, .45, 1e7, 20).loss > b.loss, '次數越多損失越大');
  assert.ok(C.relaxLoss(0, .45, 1e6, 100).loss > b.loss, '溫度越高損失越大');
  assert.ok(C.relaxLoss(0, .45, 1e6, 200).hot, '超過建議最高使用溫度要標示');
  assert.equal(C.relaxLoss(0, 5, 1e9, 400).loss, 0.6);  // 上限
  assert.ok(C.relaxLoss(3, .45, 1e6, 20).loss > b.loss, '磷青銅基準損失大於琴鋼線');
  assert.ok(Number.isFinite(C.relaxLoss(0, .3, 5, NaN).loss));
});
test('每種材質都有建議最高使用溫度、G、E、A、m', () => {
  assert.equal(M.length, 5);
  for (const m of M) for (const k of ['G', 'E', 'A', 'm', 'tmax']) assert.ok(m[k] > 0, `${m.n}.${k}`);
});
test('設計：壓縮彈簧候選都滿足力量容許誤差，且依壽命排序', () => {
  const sp = { mat: M[0], peen: false, tol: .05, nTarget: 0, odMax: 20, idMin: 0, l0Max: 0, end: 'cg', l1: 50, f1: 20, l2: 30, f2: 100 };
  const r = C.designCompression(sp);
  assert.ok(r.ok && r.cands.length > 0 && r.cands.length <= 6);
  near(r.kreq, 80 / 20);
  for (const c of r.cands) { assert.equal(c.fails.length, 0); assert.ok(Math.abs(c.v.F2 / 100 - 1) <= .05 + 1e-9); assert.ok(c.v.OD <= 20 + 1e-9); }
  const ds = r.cands.map(c => c.d); assert.equal(new Set(ds).size, ds.length, '同線徑只列一個');
});
test('設計：拉伸／扭力有解，且無解時回報失敗原因', () => {
  const e = C.designExtension({ mat: M[0], peen: false, tol: .1, nTarget: 0, odMax: 25, idMin: 0, hookF: 1, l1: 60, f1: 15, l2: 90, f2: 90 });
  assert.ok(e.total > 0);
  const t = C.designTorsion({ mat: M[0], peen: false, tol: .1, nTarget: 0, odMax: 30, shaftD: 0, lenMax: 0, armR: 30, l1: 30, l2: 30, th1: 20, f1: 2, th2: 90, f2: 10 });
  assert.ok(t.total > 0);
  const bad = C.designCompression({ mat: M[0], peen: false, tol: .001, nTarget: 1e12, odMax: 6, idMin: 0, l0Max: 0, end: 'cg', l1: 50, f1: 20, l2: 30, f2: 500 });
  assert.equal(bad.ok, false);
  if (bad.cands.length) assert.ok(bad.cands.every(c => c.fails.length > 0));
});
test('應力判定：0.45／0.65 Sut 邊界', () => {
  assert.equal(C.strengthShear(449, 1000).v, 0); assert.equal(C.strengthShear(500, 1000).v, 1); assert.equal(C.strengthShear(700, 1000).v, 2);
  assert.equal(C.strengthBending(650, 1000).v, 0); assert.equal(C.strengthBending(700, 1000).v, 1); assert.equal(C.strengthBending(800, 1000).v, 2);
});
test('表面／熱處理檢核：電鍍高強度鋼無去氫烘烤要警告', () => {
  const r = C.treatCheck({ surf: 2, ht: 0, htT: null, htt: null }, 0);
  assert.ok(r.warns.some(s => s.includes('氫脆')));
  const ok = C.treatCheck({ surf: 2, ht: 2, htT: 200, htt: 240 }, 0);
  assert.ok(!ok.warns.some(s => s.includes('氫脆')));
  assert.ok(C.treatCheck({ surf: 11, ht: 0 }, 0).warns.some(s => s.includes('不鏽鋼')));
  assert.ok(C.htSuggest(0, 1) && C.htSuggest(0, 1).T > 0);
});
