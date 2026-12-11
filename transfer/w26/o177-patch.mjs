// w26 ($175 → $250): live-attendee price $175 until Thu 17 Dec 23:59:59 Mecca, then the regular $250 (JO 179 JOD, PS 930 ILS, EG 12,500 EGP) until Sun 20 Dec 23:59:59 Mecca.
// Reuses the BF_FLASH price window. While the $250 Whop plan id is a TBD placeholder, card checkout is off in that window (local/WhatsApp only).
// Run from the live folder: node o177-patch.mjs. Writes *.bak-w26 backups. Fails without writing if an anchor is missing.
import fs from 'node:fs'; import path from 'node:path';
const files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (f.name !== 'node_modules') walk(p); } else if (/\.(m?js)$/.test(f.name) && !/\.bak/.test(f.name)) files.push(p); } })('src');
const T = Object.fromEntries(files.map(f => [f, fs.readFileSync(f, 'utf8')])), O = { ...T };
const one = (re, fn, label) => { const hits = files.filter(f => re.test(T[f])); if (hits.length !== 1) throw new Error(label + ': expected 1 file, got ' + hits.length + ' ' + hits.join(',')); const f = hits[0]; const n = (T[f].match(new RegExp(re.source, 'g')) || []).length; if (n !== 1) throw new Error(label + ': expected 1 match, got ' + n); T[f] = T[f].replace(re, fn); console.log('OK', label, f); return f; };
one(/BF_CLOSE = (['"])2026-12-17T23:59:59\+03:00\1/, (m, q) => `BF_CLOSE = ${q}2026-12-20T23:59:59+03:00${q}`, 'close sun 20 (end of $250 phase)');
one(/BF_FLASH = \{[\s\S]*?amount: \{[^}]*\},?\s*\}/, () => `BF_FLASH = {
  // $250 regular price after the live-attendee $175 (bahaa 11 Dec). Replace plan with the real hidden $250 Whop plan id to turn card payment on.
  from: '2026-12-18T00:00:00+03:00',
  to: '2026-12-20T23:59:59+03:00',
  plan: 'plan_BF250_TBD',
  usd: '250',
  prices: { JO: '179 دينار', PS: '930 شيكل', EG: '12,500 جنيه', default: '250$' },
  amount: { JOD: 179, ILS: 930, USD: 250, EGP: 12500 }
}`, 'flash = $250 window');
// keep the 27 Nov $147 Friday plan mapped to bf_full (late webhooks / plan sets) now that BF_FLASH.plan changes
one(/plan === BF_FLASH\.plan/, () => `(plan === BF_FLASH.plan || plan === 'plan_t24rmNBhqgmU0')`, 'keep old 147 plan in sales');
one(/BF_FLASH\.plan,/, () => `BF_FLASH.plan, 'plan_t24rmNBhqgmU0',`, 'keep old 147 plan in board set');
let FL = 'fl'; one(/(\w+) \? bfFlashHtml\((\w+), (\w+), \1\) : \2/, (m, fl, tpl, pr) => { FL = fl; return `${fl} && ${fl}.usd !== '250' ? bfFlashHtml(${tpl}, ${pr}, ${fl}) : ${tpl}`; }, 'no friday banner for $250');
one(/noCard: (\w+)\.noCard,/, (m, pr) => `noCard: ${pr}.noCard || !!(${FL} && /TBD/.test(${FL}.plan)),`, 'no card while $250 plan TBD');
one(/return plan && env\.WHOP_API_KEY/, () => `return plan && !/TBD/.test(plan) && env.WHOP_API_KEY`, 'no checkout for TBD plan');
for (const f of files) if (T[f] !== O[f]) { fs.writeFileSync(f + '.bak-w26', O[f]); fs.writeFileSync(f, T[f]); console.log('wrote', f); }
