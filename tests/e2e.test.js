/* 網頁版端對端測試（Playwright + Chromium）：node --test tests/e2e.test.js
 * 找不到 playwright 時（本機沒裝）整組略過；CI 一定會裝。 */
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('path'), fs = require('fs'), os = require('os');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { /* skip */ }
const URL = 'file://' + path.join(__dirname, '..', 'web', 'index.html');
const opt = { skip: chromium ? false : '未安裝 playwright' };
let browser;
test.before(async () => { if (chromium) browser = await chromium.launch(); });
test.after(async () => { if (browser) await browser.close(); });

async function open(extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, ...extra });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/vendor|\.wasm|spring3d|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
  await page.goto(URL);
  return { ctx, page, errs };
}
const tab = (page, t) => page.click(`#nav button[data-t="${t}"]`);
const fill = (page, t, id, v) => page.fill(`#p${t} [data-id="${id}"]`, String(v));
const text = (page, sel) => page.$eval(sel, e => e.innerText);

test('載入：無錯誤，四個分頁都有內容與結果', opt, async () => {
  const { ctx, page, errs } = await open();
  for (let t = 0; t < 4; t++) { await tab(page, t); assert.ok((await text(page, `#r${t}`)).length > 20, `分頁 ${t} 沒有結果`); }
  assert.deepEqual(errs, []); await ctx.close();
});

test('壓縮頁：預設規格的負荷與公式一致（k≈7.22 N/mm、F≈144.5 N）', opt, async () => {
  const { ctx, page } = await open();
  const t = await text(page, '#r0');
  assert.match(t, /7\.22/); assert.match(t, /144\.5/);
  await ctx.close();
});

test('新增／刪除工作長度，結果卡片數量跟著變', opt, async () => {
  const { ctx, page } = await open();
  const n0 = await page.$$eval('#r0 .card', c => c.length);
  await page.click('[data-add="0"]'); await page.fill('#m0 .mrow:nth-child(2) input', '30');
  const n1 = await page.$$eval('#r0 .card', c => c.length); assert.ok(n1 > n0, '新增後卡片應增加');
  await page.click('[data-del="0"]'); assert.equal(await page.$$eval('#r0 .card', c => c.length), n0);
  await ctx.close();
});

test('公制⇄英制：切過去再切回來，輸入與結果不變', opt, async () => {
  const { ctx, page } = await open();
  const v0 = await page.inputValue('#p0 [data-id="d"]'), r0 = await text(page, '#r0');
  await page.click('[data-u="i"]'); assert.notEqual(await page.inputValue('#p0 [data-id="d"]'), v0);
  assert.match(await text(page, '#r0'), /lbf|psi/);
  await page.click('[data-u="m"]');
  assert.equal(await page.inputValue('#p0 [data-id="d"]'), v0); assert.equal(await text(page, '#r0'), r0);
  await ctx.close();
});

test('不完整或錯誤輸入：不出錯、欄位標紅', opt, async () => {
  const { ctx, page, errs } = await open();
  await fill(page, 0, 'd', ''); await fill(page, 0, 'od', 'abc');
  assert.ok(await page.$eval('#p0 [data-id="od"]', e => e.classList.contains('bad')));
  await fill(page, 0, 'd', '0'); await fill(page, 0, 'na', '-3');
  assert.deepEqual(errs, []); await ctx.close();
});

test('目標次數＋使用溫度：出現衰減資訊，超溫有警告', opt, async () => {
  const { ctx, page } = await open();
  await fill(page, 0, 'ntar', '1000000'); await fill(page, 0, 'temp', '200');
  const t = await text(page, '#r0'); assert.match(t, /負荷損失|鬆弛|衰減/); assert.match(t, /建議最高/);
  await ctx.close();
});

test('材質切換會更新「建議最高使用溫度」', opt, async () => {
  const { ctx, page } = await open();
  const a = await text(page, '#p0 .tmax');
  await page.selectOption('#p0 [data-id="mat"]', '3'); const b = await text(page, '#p0 .tmax');
  assert.notEqual(a, b); assert.match(b, /100/); await ctx.close();
});

test('扭力、拉伸頁的基本計算有結果', opt, async () => {
  const { ctx, page } = await open();
  await tab(page, 1); assert.match(await text(page, '#r1'), /9\.95|895/);
  await tab(page, 2); assert.match(await text(page, '#r2'), /7\.22/);
  await ctx.close();
});

test('設計頁：切換型式都能列出方案', opt, async () => {
  const { ctx, page, errs } = await open();
  await tab(page, 3);
  for (const ty of ['0', '1', '2']) {
    await page.selectOption('#dz-type', ty);
    const t = await text(page, '#r3'); assert.ok(t.length > 50, '型式 ' + ty + ' 無結果');
  }
  assert.deepEqual(errs, []); await ctx.close();
});

test('工程圖：三種彈簧都能產生 SVG，且含主要標題欄', opt, async () => {
  const { ctx, page, errs } = await open();
  for (let t = 0; t < 3; t++) {
    await tab(page, t); await page.click(`[data-dwg="${t}"]`);
    await page.waitForSelector('#dwgbody svg');
    const svg = await page.$eval('#dwgbody svg', e => e.outerHTML);
    assert.ok(svg.length > 3000, '圖太小'); assert.match(svg, /<svg/); assert.doesNotMatch(svg, /NaN|undefined/);
    await page.click('#dwgclose');
  }
  assert.deepEqual(errs, []); await ctx.close();
});

test('說明書：能開啟，章節齊全', opt, async () => {
  const { ctx, page } = await open();
  await page.click('#manbtn'); await page.waitForSelector('#manbody h2');
  const n = await page.$$eval('#manbody h2', e => e.length); assert.ok(n >= 10, '章節數 ' + n);
  assert.doesNotMatch(await text(page, '#manbody'), /undefined|NaN/);
  await ctx.close();
});

test('存檔→換單位→重開：欄位完整還原，檔名顯示', opt, async () => {
  const { ctx, page } = await open();
  await fill(page, 0, 'd', '2.5'); await fill(page, 0, 'od', '20');
  await page.click('[data-add="0"]'); await page.fill('#m0 .mrow:nth-child(2) input', '33');
  await page.fill('#p0 [data-id="ntar"]', '500000');
  page.removeAllListeners('dialog'); page.on('dialog', d => d.accept('myspec'));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#fsave')]);
  assert.equal(dl.suggestedFilename(), 'myspec.json');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sce2e-')), p = path.join(dir, 'myspec.json'); await dl.saveAs(p);
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  assert.equal(j.format, 'springcalc'); assert.equal(j.tab, 0); assert.equal(j.data.d, 2.5); assert.deepEqual(j.data.lw, [40, 33]);
  // 新頁面開啟（先切英制，確認 SI 存放不受單位影響）
  const b = await open(); await b.page.click('[data-u="i"]');
  await b.page.setInputFiles('#fin', p);
  await b.page.waitForFunction(() => document.querySelector('#fname').textContent.includes('myspec'));
  await b.page.click('[data-u="m"]');
  assert.equal(await b.page.inputValue('#p0 [data-id="d"]'), '2.5'); assert.equal(await b.page.inputValue('#p0 [data-id="od"]'), '20');
  assert.equal(await b.page.inputValue('#p0 [data-id="ntar"]'), '500000');
  assert.equal(await b.page.$$eval('#m0 input', e => e.map(x => x.value).join(',')), '40,33');
  await b.ctx.close(); await ctx.close(); fs.rmSync(dir, { recursive: true });
});

test('開啟壞檔：顯示錯誤、不改現有輸入', opt, async () => {
  const { ctx, page } = await open(); const msgs = [];
  page.removeAllListeners('dialog'); page.on('dialog', d => { msgs.push(d.message()); d.accept(); });
  const bad = path.join(os.tmpdir(), 'bad-' + process.pid + '.json'); fs.writeFileSync(bad, '{"format":"x"}');
  const v = await page.inputValue('#p0 [data-id="d"]');
  await page.setInputFiles('#fin', bad); await page.waitForTimeout(300);
  assert.ok(msgs.some(m => /無法讀取/.test(m))); assert.equal(await page.inputValue('#p0 [data-id="d"]'), v);
  fs.unlinkSync(bad); await ctx.close();
});

test('已存檔後，下載 SVG 直接用該檔名（不再詢問）', opt, async () => {
  const { ctx, page } = await open(); let prompts = 0;
  page.removeAllListeners('dialog'); page.on('dialog', d => { if (d.type() === 'prompt') { prompts++; d.accept('proj1'); } else d.accept(); });
  await page.click('#fsave'); await page.waitForTimeout(200); assert.equal(prompts, 1);
  await page.click('[data-dwg="0"]'); await page.waitForSelector('#dwgbody svg');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dwgsvg')]);
  assert.equal(dl.suggestedFilename(), 'proj1.svg'); assert.equal(prompts, 1);
  await ctx.close();
});

test('手機寬度：不會出現水平捲動', opt, async () => {
  const { ctx, page } = await open({ viewport: { width: 390, height: 800 } });
  for (let t = 0; t < 4; t++) { await tab(page, t); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), '分頁 ' + t); }
  await ctx.close();
});

/* ---------- 專案管理 ---------- */
async function newProject(page, name) {
  page.removeAllListeners('dialog'); page.on('dialog', d => d.accept(name));
  await page.click('#projbtn'); await page.click('[data-pj="new"]');
}
test('專案：建立→存入規格→改值再存（產生版本記錄）→還原', opt, async () => {
  const { ctx, page, errs } = await open();
  await newProject(page, '測試專案'); assert.match(await text(page, '#projbody'), /測試專案/);
  await page.fill('#pjname', '規格A'); await page.click('[data-pj="store"]');
  assert.match(await text(page, '#projbody'), /規格A/); assert.match(await text(page, '#projbody'), /版本記錄（0）/);
  await page.click('#projclose'); await fill(page, 0, 'd', '3');          // 改線徑再存
  await page.click('#projbtn'); await page.fill('#pjname', '規格A'); await page.click('[data-pj="store"]');
  assert.match(await text(page, '#projbody'), /版本記錄（1）/); assert.equal(await page.$$eval('.pji', e => e.length), 1);
  await page.click('[data-pj="hist"]'); await page.click('[data-pj="restore"]');   // dialog 已自動接受
  await page.click('[data-pj="load"]');
  assert.equal(await page.inputValue('#p0 [data-id="d"]'), '2');            // 還原成舊版（d=2）
  assert.match(await text(page, '#fname'), /規格A/);
  assert.deepEqual(errs, []); await ctx.close();
});
test('專案：狀態、備註、複製、刪除，重新整理後仍在', opt, async () => {
  const { ctx, page } = await open();
  await newProject(page, 'P1'); await page.fill('#pjname', 'X'); await page.click('[data-pj="store"]');
  await page.selectOption('[data-pj="status"]', '2'); await page.click('[data-pj="dup"]');
  assert.equal(await page.$$eval('.pji', e => e.length), 2);
  await page.reload(); await page.click('#projbtn'); await page.click('[data-pj="open"]');
  assert.equal(await page.$$eval('.pji', e => e.length), 2); assert.match(await text(page, '#projbody'), /核准/);
  page.removeAllListeners('dialog'); page.on('dialog', d => d.accept());
  await page.click('[data-pj="del"]'); assert.equal(await page.$$eval('.pji', e => e.length), 1);
  await ctx.close();
});
test('專案：匯出後匯入，內容與狀態一致；壞檔被拒絕', opt, async () => {
  const { ctx, page } = await open();
  await tab(page, 2); await fill(page, 2, 'd', '2.2');
  await newProject(page, 'Exp'); await page.fill('#pjname', '拉伸一'); await page.click('[data-pj="store"]');
  await page.selectOption('[data-pj="status"]', '1');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-pj="export"]')]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scpj-')), f = path.join(dir, 'Exp.springproj.json'); await dl.saveAs(f);
  const j = JSON.parse(fs.readFileSync(f, 'utf8')); assert.equal(j.format, 'springproject'); assert.equal(j.project.items[0].tab, 2); assert.equal(j.project.items[0].data.d, 2.2);
  const b = await open(); await b.page.click('#projbtn'); await b.page.setInputFiles('#pjin', f);
  await b.page.waitForSelector('.pji'); assert.match(await text(b.page, '#projbody'), /拉伸一/); assert.match(await text(b.page, '#projbody'), /審核中/);
  await b.page.click('[data-pj="load"]'); assert.equal(await b.page.inputValue('#p2 [data-id="d"]'), '2.2');
  const msgs = []; b.page.removeAllListeners('dialog'); b.page.on('dialog', d => { msgs.push(d.message()); d.accept(); });
  const bad = path.join(dir, 'bad.json'); fs.writeFileSync(bad, '{"format":"springcalc"}');
  await b.page.click('#projbtn'); await b.page.click('[data-pj="back"]'); await b.page.setInputFiles('#pjin', bad); await b.page.waitForTimeout(300);
  assert.ok(msgs.some(m => /無法讀取/.test(m)));
  await b.ctx.close(); await ctx.close(); fs.rmSync(dir, { recursive: true });
});
test('專案：名稱含特殊字元不會破壞畫面（HTML 逸出）', opt, async () => {
  const { ctx, page, errs } = await open();
  await newProject(page, '<img src=x onerror=alert(1)>"&');
  assert.equal(await page.$$eval('#projbody img', e => e.length), 0); assert.deepEqual(errs, []);
  await ctx.close();
});
