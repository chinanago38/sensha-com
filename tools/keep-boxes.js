'use strict';
// keep-boxes.js — 作り直した面から、印つきの箱（検索の語への答え CTR・短い答え SHORT_ANSWER／SA_LD・今日の箱 TR:day）が消えた時、前の版から同じ場所へ写す（2026-12-23）
//   keep(前の版, 新しい版) → 新しい版。印が新しい版にある物・場所が決まらない物は触らない。
//   fromGit(リポ, 出力のフォルダ, 前の版の名=HEAD)：作り直しの最後に呼ぶ
const fs = require('fs'), path = require('path'), cp = require('child_process');
const RE = /<!-- (CTR:[\w-]+|SHORT_ANSWER|SA_LD):start -->[\s\S]*?<!-- \1:end -->|<!-- CTR:css --><style>[\s\S]*?<\/style>|<!--TR:day-->[\s\S]*?<!--\/TR:day-->/g;
const name = (s) => (/^<!-- ?([\w:-]+?)(?::start)? ?-->/.exec(s) || [])[1];
const has = (h, n) => h.includes('<!-- ' + n + ':start -->') || h.includes('<!-- ' + n + ' -->') || h.includes('<!--' + n + '-->');
function spot(h, after, before) { // 箱のすぐ後ろ・すぐ前の文字で場所を決める（1か所だけの時）
  for (const n of [160, 80, 40]) { const a = after.slice(0, n); if (a.length >= 12 && h.split(a).length === 2) return h.indexOf(a); }
  for (const n of [160, 80, 40]) { const b = before.slice(-n); if (b.length >= 12 && h.split(b).length === 2) return h.indexOf(b) + b.length; }
  return -1;
}
function keep(old, now, log = () => {}) {
  if (/\r\n/.test(now) !== /\r\n/.test(old)) { const lf = (x) => x.replace(/\r\n/g, '\n'), r = keep(lf(old), lf(now), log); return r === lf(now) ? now : /\r\n/.test(now) ? r.replace(/\n/g, '\r\n') : r; } // 改行の形がちがう時
  const segs = [...old.matchAll(RE)]; let h = now;
  for (const m of segs.reverse()) { const n = name(m[0]); if (!n || has(h, n)) continue;
    const at = n === 'CTR:css' ? h.indexOf('</head>') : spot(h, old.slice(m.index + m[0].length), old.slice(0, m.index));
    if (at < 0) { log('場所が決まらない ' + n); continue; } h = h.slice(0, at) + m[0] + h.slice(at); }
  if (h !== now && /<!-- CTR:q/.test(h)) h = faq(old, h); return h;
}
// 箱と一緒に入れた「よくある質問」の構造化データ：箱の問いが新しい版に無い時だけ、前の版の問いを足す
const LD = /(<script\b[^>]*application\/ld\+json[^>]*>)([\s\S]*?)(<\/script>)/g;
const find = (o) => (Array.isArray(o) ? o : o['@graph'] || [o]).find((x) => x && x['@type'] === 'FAQPage');
function faq(old, h) {
  let src = null; for (const m of old.replace(/<!-- SA_LD:start -->[\s\S]*?<!-- SA_LD:end -->/g, '').matchAll(LD)) { try { const o = JSON.parse(m[2]), f = find(o); if (f) { src = { tag: m[0], f }; break; } } catch {} }
  if (!src) return h; let done = false;
  h = h.replace(LD, (m, a, j, z) => { if (done) return m; let o; try { o = JSON.parse(j); } catch { return m; } const f = find(o); if (!f) return m; done = true; f.mainEntity = f.mainEntity || []; const add = src.f.mainEntity.filter((q) => !f.mainEntity.some((x) => x.name === q.name) && h.includes(q.name)); if (!add.length) return m; f.mainEntity.unshift(...add); return a + JSON.stringify(o).replace(/</g, '\\u003c') + z; });
  return done ? h : h.replace('</head>', () => src.tag + '</head>');
}
function fromGit(root, out = '.', ref = 'HEAD') {
  const sh = (a) => cp.execFileSync('git', ['-c', 'core.quotePath=false', ...a], { cwd: root, encoding: 'utf8', maxBuffer: 1e9 }); let n = 0;
  for (const f of sh(['diff', '--name-only', '--diff-filter=M', ref, '--', out]).split('\n').filter((x) => x.endsWith('.html'))) {
    const p = path.join(root, f), now = fs.readFileSync(p, 'utf8'), h = keep(sh(['show', ref + ':' + f]), now, (m) => console.log('keep-boxes', f, m)); if (h !== now) { fs.writeFileSync(p, h); n++; } }
  console.log('keep-boxes：' + n + '面');
}
module.exports = { keep, fromGit };
