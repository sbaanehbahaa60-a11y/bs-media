// $175 post-live offer: patch bs-live src (run from the live folder: node o175-patch.mjs). Writes *.bak-o175 backups. Fails without writing if an anchor is missing.
import fs from 'node:fs'; import path from 'node:path';
const files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (f.name !== 'node_modules') walk(p); } else if (/\.(m?js)$/.test(f.name) && !/\.bak/.test(f.name)) files.push(p); } })('src');
const T = Object.fromEntries(files.map(f => [f, fs.readFileSync(f, 'utf8')])), O = { ...T };
const one = (re, fn, label) => { const hits = files.filter(f => re.test(T[f])); if (hits.length !== 1) throw new Error(label + ': expected 1 file, got ' + hits.length + ' ' + hits.join(',')); const f = hits[0]; const n = (T[f].match(new RegExp(re.source, 'g')) || []).length; if (n !== 1) throw new Error(label + ': expected 1 match, got ' + n); T[f] = T[f].replace(re, fn); console.log('OK', label, f); return f; };
// 1 offer window
one(/BF_OPEN = (['"])2026-11-26T00:00:00\+03:00\1/, (m, q) => `BF_OPEN = ${q}2026-12-12T16:30:00+03:00${q}`, 'open');
one(/BF_CLOSE = (['"])2026-11-30T23:59:00\+03:00\1/, (m, q) => `BF_CLOSE = ${q}2026-12-16T23:59:00+03:00${q}`, 'close');
// 2 seller stamping on card sales + leads
const cf = one(/(src = )(\w+\(String\(b\.src \|\| (['"])\3\), 30\))/, (m, a, b) => `${a}(bfSeller(req) || ${b})`, 'charge src');
T[cf] += `\n// $175 post-live offer (Dec 2026): a visitor who came through a seller link (/s/roaa|diaa|batool) is credited to that seller.\nfunction bfSeller(req) { const m = (req.headers.get('cookie') || '').match(/(?:^|;\\s*)bs_seller=([a-z]+)/); return m && ['roaa', 'diaa', 'batool'].includes(m[1]) ? 'seller_' + m[1] : ''; }\n`;
one(/(\w+)\(String\(b\.src \|\| (['"])\2\), 40\)/, (m) => `(bfSeller(req) || ${m})`, 'lead src');
one(/(if \(\(?await whopSale\(env, ctx, ev\.type, p, product, \w+\)\)? === (['"])second\2\)\s*return new Response\((['"])ok\3\);?)/, (m) => `${m}\n  { const md = p.metadata || {}; if (md.kind === 'bf' && md.src && p.id) await setSaleSrc(env, 'w_' + String(p.id).slice(-24), md.src).catch(() => {}); }`, 'webhook src');
// 3 buyer/staff texts of the offer
let n = 0;
for (const f of files) T[f] = T[f].split('\n').map(l => { if (!l.includes('الجمعة البيضاء') || !l.includes('عرض الجمعة البيضاء')) return l; n++; return l.replaceAll('تذكرة VIP للايف', 'الدورة المباشرة').replaceAll('عرض الجمعة البيضاء', 'عرض ما بعد البث'); }).join('\n');
console.log('text lines changed', n);
for (const f of files) if (T[f] !== O[f]) { fs.writeFileSync(f + '.bak-o175', O[f]); fs.writeFileSync(f, T[f]); console.log('wrote', f); }
