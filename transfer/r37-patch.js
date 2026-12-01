// r37: groups/Telegram visitors get VIP at 67$ (vip_bf plan) after Black Friday; public VIP stays 97$.
// Usage: node r37-patch.js <live folder>   (exact replacements, aborts if any text is missing)
const fs = require('fs'), path = require('path'), root = process.argv[2] || '.';
function edit(rel, pairs) {
  const f = path.join(root, rel); let h = fs.readFileSync(f, 'utf8'); const crlf = h.includes('\r\n'); if (crlf) h = h.replace(/\r\n/g, '\n');
  for (const [a, b] of pairs) { const n = h.split(a).length - 1; if (n !== 1) { console.error('ABORT', rel, n, a.slice(0, 80)); process.exit(1); } h = h.replace(a, () => b); }
  return () => fs.writeFileSync(f, crlf ? h.replace(/\n/g, '\r\n') : h, 'utf8');
}
const w1 = edit('src/challenge.js', [
  ["  const vip = after ? { plan: c.pl.vip_after, price: +A.full || c.price.full } : { plan: c.pl.vip_bf, price: c.price.full };",
   "  const vip = grp ? { plan: c.pl.vip_bf, price: c.price.full } // r37: groups/Telegram keep VIP at 67$ after BF\n    : after ? { plan: c.pl.vip_after, price: +A.full || c.price.full } : { plan: c.pl.vip_bf, price: c.price.full };"],
  ["tix: { basic: A.regular.price, full: A.vip.price, after: A.after,",
   "tix: { basic: A.regular.price, full: A.vip.price, coldF: active(c, false).vip.price, after: A.after,"],
  ["const A = active(c, tier === 'basic' && (grpOf(req, url) || byCode))",
   "const A = active(c, grpOf(req, url) || (tier === 'basic' && byCode))"],
]);
const w2 = edit('page/challenge.html', [
  ["  const COLD = (C.tix && C.tix.cold) || 0;\n",
   "  const COLD = (C.tix && C.tix.cold) || 0, COLDF = (C.tix && C.tix.coldF) || 0; // r37: public VIP price, shown struck for groups\n"],
  ["    $$('[data-disc]').forEach(x => { x.hidden = !(disc && COLD > PX.basic); x.textContent = discLine(); });\n",
   "    $$('[data-was=\"full\"]').forEach(x => { if (disc === 'link' && COLDF > PX.full) { x.innerHTML = '<bdi>' + COLDF + '$</bdi>'; x.classList.remove('bfo'); x.hidden = false; } });\n    $$('[data-disc]').forEach(x => { x.hidden = !(disc && COLD > PX.basic); x.textContent = discLine(); });\n"],
  ["      if (k === 'basic' && disc && was > now) { x.textContent = 'خصم الأعضاء'; x.hidden = false; return; }\n",
   "      if (k === 'basic' && disc && was > now) { x.textContent = 'خصم الأعضاء'; x.hidden = false; return; }\n      if (k === 'full' && disc === 'link' && COLDF > now) { x.textContent = 'خصم الأعضاء'; x.hidden = false; return; }\n"],
]);
w1(); w2(); console.log('r37 patch OK');
