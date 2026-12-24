#!/usr/bin/env python3
"""由網頁版 web/index.html 的 MAN（說明書資料）重新產生 APP 的 ui/Manual.kt 內的 MANUAL 清單，確保兩邊文字一致。
用法：python3 tools/gen_manual_kt.py"""
import json, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'web/index.html').read_text(encoding='utf-8')
m = re.search(r'const MAN=(\[[\s\S]*?\]);\s*\n', html)
if not m: sys.exit('找不到 MAN')
man = json.loads(m.group(1))
def k(s): return '"' + s.replace('\\', '\\\\').replace('"', '\\"').replace('$', '\\$').replace('\n', '\\n') + '"'
def lst(a): return 'emptyList()' if not a else 'listOf(' + ', '.join(k(x) for x in a) + ')'
def lst2(a): return 'emptyList()' if not a else 'listOf(' + ', '.join(lst(r) for r in a) + ')'
rows = []
for s in man:
    rows.append('    ManSection(%s, %s, %s, %s, %s, %s, %s, %s, %s, %s),' % (
        k(s['id']), k(s['title']), lst(s.get('figs', [])), k(s.get('intro', '')), k(s.get('steps_title', '')),
        lst(s.get('steps', [])), lst(s.get('head', [])), lst2(s.get('rows', [])), lst2(s.get('qa', [])), lst(s.get('notes', []))))
f = root / 'app/src/main/java/com/springs/calc/ui/Manual.kt'
src = f.read_text(encoding='utf-8')
new = re.sub(r'val MANUAL = listOf\(\n[\s\S]*?\n\)\n', lambda _: 'val MANUAL = listOf(\n' + '\n'.join(rows) + '\n)\n', src, count=1)
if new == src: print('Manual.kt 無變動')
f.write_text(new, encoding='utf-8'); print('wrote', f, len(man), 'sections')
