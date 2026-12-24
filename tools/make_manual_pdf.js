#!/usr/bin/env node
/* 由網頁版的說明書（MAN）產生 docs/SpringCalc-操作說明書.pdf（A4 橫向，含封面與目錄）。
 * 用法：NODE_PATH=$(npm root -g) node tools/make_manual_pdf.js <版本號，例如 1.0.17>  */
const path = require('path'), { chromium } = require('playwright');
const ver = process.argv[2] || '';
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1123, height: 794 } });
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'index.html'));
  await p.evaluate(v => {
    openManual();
    document.querySelectorAll('body > *:not(#manual)').forEach(e => { if (e.id !== 'manual') e.style.display = 'none' });
    const m = document.getElementById('manual'); m.style.cssText = 'position:static;overflow:visible;background:#fff';
    m.querySelector('.mantop').style.display = 'none';
    document.body.style.cssText = 'background:#fff;overflow:visible;padding:0';
    const st = document.createElement('style');
    st.textContent = '@page{size:A4 landscape;margin:12mm}.cover{height:170mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;break-after:page}.cover h1{font-size:44px;color:#0b7285;margin:0 0 16px}.cover p{margin:6px 0;font-size:16px}.man{break-inside:auto}.card{break-inside:avoid-page}tr{break-inside:avoid}';
    document.head.appendChild(st);
    const c = document.createElement('div'); c.className = 'cover';
    c.innerHTML = '<h1>彈簧計算器</h1><p style="font-size:24px">操作說明書</p><p>壓縮／扭力／拉伸彈簧計算與規格設計</p><p>對應版本 v' + v + '（APP 與網頁版內容相同）</p><p style="margin-top:28px;font-size:13px">本程式為估算工具，結果不是保證值；重要用途請以實測為準。</p>';
    m.prepend(c);
  }, ver);
  await p.pdf({ path: path.join(__dirname, '..', 'docs', 'SpringCalc-操作說明書.pdf'), format: 'A4', landscape: true, printBackground: true,
    displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="width:100%;font-size:8px;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    margin: { top: '12mm', bottom: '14mm', left: '12mm', right: '12mm' } });
  await b.close(); console.log('ok');
})();
