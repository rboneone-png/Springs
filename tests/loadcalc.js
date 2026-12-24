/* 從 web/index.html 取出 <script id="calc"> 在 vm 中執行，回傳計算核心（測試專用） */
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
function scriptOf(id) {
  const m = html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'));
  if (!m) throw new Error('找不到 script#' + id);
  return m[1];
}
function loadCalc() {
  const src = scriptOf('calc') + `
;globalThis.__calc={MATS,ENDS,relaxLoss,compression,fatigue,fatigueBending,torsion,extension,extensionFatigue,
 designCompression,designExtension,designTorsion,pickDesign,allowableLoad,initialTension,strengthShear,strengthBending,
 htSuggest,treatCheck,wahl,shear,rate,sut}`;
  const ctx = { console, module: undefined, globalThis: null };
  ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'calc(index.html)' });
  return ctx.__calc;
}
module.exports = { loadCalc, scriptOf, html };
