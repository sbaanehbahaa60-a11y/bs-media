// w31: «متابعة العرض» only for رؤى (course role) + admins; leads since $175 open (12 Dec 16:30), deduped, newest first; texts for the $175 offer.
import fs from 'node:fs';
const F = process.argv[2] || 'src/sales.js';
let s = fs.readFileSync(F, 'utf8');
const once = (tag, a, b) => { const i = s.indexOf(a); if (i < 0 || s.indexOf(a, i + 1) >= 0) { console.log('FAIL ' + tag); process.exit(1); } s = s.slice(0, i) + b + s.slice(i + a.length); };
once('canLeads', "const canLeads = admin || can(user, 'sales');", "const canLeads = admin || can(user, 'course');");
once('rows', "const rows = leads.map(l => ({ ...l, sale: paidOf(l), mark: marks[l.id] || null }));",
  "const O175L = Date.parse('2026-12-12T16:30:00+03:00'), seenL = new Set();\n  const rows = leads.filter(l => (l.created_at || 0) >= O175L).sort((a, b) => (b.created_at || 0) - (a.created_at || 0)).filter(l => { const k = digits(l.wa).slice(-9) || String(l.email || '').toLowerCase() || 'id' + l.id; if (seenL.has(k)) return false; seenL.add(k); return true; }).map(l => ({ ...l, sale: paidOf(l), mark: marks[l.id] || null }));");
once('sort', ".sort((a, b) => RANK[a.st] - RANK[b.st] || (b.stage_at || b.updated_at || 0) - (a.stage_at || a.updated_at || 0));",
  ".sort((a, b) => (b.created_at || 0) - (a.created_at || 0));");
// texts inside the leads view only
const A = "} else if (view === 'leads') {", B = "} else if (view === 'sum') {";
const ia = s.indexOf(A), ib = s.indexOf(B, ia);
if (ia < 0 || ib < 0) { console.log('FAIL block'); process.exit(1); }
let blk = s.slice(ia, ib);
const rep = (tag, a, b, all) => { if (!blk.includes(a)) { console.log('FAIL ' + tag); process.exit(1); } blk = all ? blk.split(a).join(b) : blk.replace(a, () => b); };
rep('deadline', "DEADLINE = 'العرض بيخلص آخر يوم الإثنين 30 نوفمبر، الساعة 11:59 بالليل بتوقيت مكة 🙏'",
  "DEADLINE = (now() < Date.parse('2026-12-18T00:00:00+03:00') ? 'سعر 175$ بيخلص الخميس 17 ديسمبر الساعة 11:59 بالليل بتوقيت مكة، وبعدها بيصير 250$' : 'العرض بيسكّر الأحد 20 ديسمبر الساعة 11:59 بالليل بتوقيت مكة') + ' 🙏'");
rep('follow', "العرض بيخلص آخر يوم الإثنين 30 نوفمبر، الساعة 11:59 بالليل بتوقيت مكة.", "${DEADLINE}");
rep('offer', "عرض الجمعة البيضاء (صفحة فيسبوك مفعّلة + تذكرة VIP للايف)", "عرض ما بعد البث (صفحة فيسبوك مفعّلة + الدورة المباشرة 17/19/20 + الدورة المسجّلة)", true);
rep('pack', "باقة الجمعة البيضاء", "عرض 175$", true);
rep('name', "عرض الجمعة البيضاء", "عرض ما بعد البث", true);
rep('hint', "الأحمر أول (البطاقة انرفضت)، بعده الأصفر (وصل لخطوة الدفع وما كمّل)، بعده الرمادي (سجّل اسمه ورقمه وما وصل للدفع).",
  "الأحدث فوق. اللون بيحكيلك وين وقف: أحمر = البطاقة انرفضت، أصفر = وصل للدفع وما كمّل، رمادي = سجّل اسمه ورقمه بس.");
s = s.slice(0, ia) + blk + s.slice(ib);
if (!process.argv[2]) fs.copyFileSync(F, F + '.bak-w31');
fs.writeFileSync(F, s);
console.log('ok w31 patched sales.js');
