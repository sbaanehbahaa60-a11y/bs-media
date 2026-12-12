// w30: staff board /admin/sales/bf → «عرض 175$ - ما بعد البث» (bahaa 12 Dec). Run in C:\Users\DELL\Desktop\faenal\live
// title; only sales since the offer opened (12 Dec 16:30 Mecca) + older pages still waiting; real 35 counter (same rule as /bf);
// price box; sellers without the «course» role (ضياء) save sales as «بانتظار التأكيد» and see only their own buyers;
// رؤى/bahaa confirm (→ course + videos + عز page task + counter) or cancel; «عمولتك» (رؤى 5%, ضياء 10%); «تذكرة اللايف 37$» = challenge_basic
// (challenge_sales row, no counter, no page). Backup: src\sales.js.bak-w30
import fs from 'fs';
const f = 'src/sales.js';
let s = fs.readFileSync(f, 'utf8');
const rep = (a, b, tag) => { const n = s.split(a).length - 1; if (n !== 1) { console.error('FAIL', tag, n); process.exit(1); } s = s.replace(a, () => b); };
// 1 sale types: offer label + the 37$ ticket
rep("  bf_full: { t: 'باقة الجمعة البيضاء', d: 'صفحة مفعّلة + تذكرة VIP للايف + الدورة + 150 فيديو (قبل 26 نوفمبر: 200 فيديو بدون التذكرة)'",
    "  challenge_basic: { t: 'تذكرة اللايف 37$', d: '3 أيام لايف 17/19/20 ديسمبر + التسجيل 7 أيام (بدون صفحة)', tool: true, tk: true },\n  bf_full: { t: 'عرض 175$ - ما بعد البث', d: 'صفحة مفعّلة + الدورة المباشرة 17/19/20 + الدورة المسجّلة + 150 فيديو'", 'types');
rep("const DESK_ORDER = ['bf_full', 'course_tool',", "const DESK_ORDER = ['bf_full', 'challenge_basic', 'course_tool',", 'order');
rep("      else if ((form.type === 'bf_full' || T.c17) && !(amount > 0))", "      else if ((form.type === 'bf_full' || T.c17 || T.tk) && !(amount > 0))", 'amount');
// 2 default + seller-only staff
rep("  let form = { type: '', country: '962', method: 'cliq', videos: '200' }, warn = '';",
    "  let form = { type: 'bf_full', country: '962', method: 'cliq', videos: '200' }, warn = '';\n  // w30: sellers without the «course» role (ضياء): their sales wait for رؤى's confirmation, and they see only their own buyers\n  const PEND = !admin && !can(user, 'course'), CONF = admin || can(user, 'course');\n  const RATE = { 'ضياء': 10, 'روي': 5, 'رؤى': 5 };\n  const afterConfirm = async (sx) => {\n    if (sx.package === 'bf_full') await toBoard(env, sx, true).catch(() => {});\n    if (sx.package === 'challenge_basic') await env.DB.prepare('INSERT OR IGNORE INTO challenge_sales (sale_id, payment, email, tier, paid_usd, src, coupon, base_sale, created_at) VALUES (?,?,?,?,?,?,?,?,?)').bind(sx.id, 'local_' + sx.id, String(sx.email || '').toLowerCase(), 'basic', +sx.usd || 0, sx.src || null, null, null, now()).run().catch(() => {});\n    await ghlSync(env, sx.id).catch(() => {});\n  };", 'default type');
// 3 insert: pending for sellers, confirmed for رؤى/bahaa
rep("            VALUES (?, ?, 'local', 'confirmed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 0, NULL, NULL, NULL, 'pending', ?, ?, ?)`)\n            .bind(id, t, user.name, t,",
    "            VALUES (?, ?, 'local', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 0, NULL, NULL, NULL, 'pending', ?, ?, ?)`)\n            .bind(id, t, PEND ? 'pending' : 'confirmed', PEND ? null : user.name, PEND ? null : t,", 'insert');
rep("          if (pkg === 'bf_full') await toBoard(env, s, true).catch(() => {});\n          // wait for the real calls, so the card after saving shows what really happened\n          await ghlSync(env, id).catch(() => {});",
    "          // wait for the real calls, so the card after saving shows what really happened (sellers' sales wait for confirmation)\n          if (!PEND) await afterConfirm(s);", 'after insert');
// 4 confirm / cancel a waiting sale
rep("      if (act === 'page' && (admin || can(user, 'pages'))) {",
    "      if ((act === 'confirm175' || act === 'reject175') && CONF) {\n        if (s.status !== 'pending') return toRow('هاي البيعة مش بانتظار التأكيد.', '');\n        if (act === 'reject175') { await env.DB.prepare(\"UPDATE sales SET status='rejected', confirmed_by=?, confirmed_at=? WHERE id=? AND status='pending'\").bind(user.name, now(), sid).run(); return toRow('انلغت البيعة ✓', ''); }\n        await env.DB.prepare(\"UPDATE sales SET status='confirmed', confirmed_by=?, confirmed_at=? WHERE id=? AND status='pending'\").bind(user.name, now(), sid).run();\n        await afterConfirm(await env.DB.prepare('SELECT * FROM sales WHERE id=?').bind(sid).first());\n        return toRow(s.package === 'bf_full' ? 'تأكدت ✓ الدورة والفيديوهات انبعتت، وعز وصله تسليم الصفحة.' : 'تأكدت ✓ التذكرة انسجلت والترحيب انبعت.', sid);\n      }\n      if (act === 'page' && (admin || can(user, 'pages'))) {", 'confirm act');
// 5 data window + counter + pending/commission blocks
rep("  const D = await deskData(env, demo);\n", `  const D = await deskData(env, demo);
  // w30: sales since the offer opened (+ older pages still waiting for عز); the owner sees everything with ?all=1
  const O175 = Date.parse('2026-12-12T16:30:00+03:00'), O250 = Date.parse('2026-12-18T00:00:00+03:00');
  if (!demo && !(admin && url.searchParams.get('all') === '1')) D.sales = D.sales.filter(x => +x.created_at >= O175 || (x.status === 'confirmed' && !junkOf(x) && typeDef(x).page && !(D.marks[x.id] || {}).page));
  let top175 = '';
  if (!demo) { try {
    const c = await env.DB.prepare("SELECT COUNT(*) n FROM sales WHERE status='confirmed' AND package='bf_full' AND COALESCE(confirmed_at, created_at) >= ? AND COALESCE(ghl_state,'') != 'dup' AND COALESCE(off_offer,0)=0").bind(O175).first();
    const a = await env.DB.prepare("SELECT value FROM offer_state WHERE key='bf175_adjust'").first();
    const left = Math.max(0, 35 - (c ? c.n : 0) + (a ? +a.value || 0 : 0));
    top175 = \`<div class="o175"><b>صفحات العرض</b><span>باقي <i>\${left}</i> من 35</span></div>\`;
  } catch {} }
  const P250 = Date.now() >= O250;
  const price175 = \`<div class="pbx"><div><b>عرض 175$</b><span>\${P250 ? '250$ · 179 دينار · 930 شيكل · 12,500 جنيه' : '175$ · 125 دينار · 650 شيكل · 8,750 جنيه'}</span>\${P250 ? '' : '<small>من الجمعة 18 ديسمبر: 250$ · 179 دينار · 930 شيكل · 12,500 جنيه</small>'}</div><div><b>تذكرة اللايف 37$</b><span>37$ · 27 دينار · 140 شيكل · 1,850 جنيه</span></div><small>الإيميل لازم، عليه بتوصل الدورة والفيديوهات.</small></div>\`;
  const mny = x => \`\${(+x.amount || 0).toLocaleString('en-US')} \${{ JOD: 'دينار', ILS: 'شيكل', EGP: 'جنيه', USD: '$' }[x.currency] || x.currency || ''}\`;
  const offerPk = x => x.package === 'bf_full' || x.package === 'challenge_basic';
  const waitAll = D.sales.filter(x => x.status === 'pending' && offerPk(x) && (CONF || x.staff_id === user.id));
  const waitBox = !waitAll.length ? '' : \`<section class="grp w175"><div class="gp"><b>بانتظار تأكيد رؤى</b><span>\${waitAll.length}</span></div><div class="rows">\${waitAll.map(x => \`<div class="row" id="b-\${esc(x.id)}"><div class="more" style="padding-top:14px"><div class="l1"><span class="nm">\${bfFlag(x.country)}\${esc(x.name)}</span><span class="amt">\${mny(x)}</span></div><div class="l2"><i>\${esc(typeDef(x).t || x.package)}</i> · \${esc(METHODS[x.method] || x.method || '')} · سجّلها \${esc(x.staff_name || '')} · \${bfWhen(x.created_at)}</div><div class="l2" dir="ltr" style="text-align:right">\${esc(x.phone || '')} · \${esc(x.email || '')}</div>\${x.notes ? \`<div class="l2">\${esc(x.notes)}</div>\` : ''}\${CONF ? \`<div class="acts"><form method="post"><input type="hidden" name="act" value="confirm175"><input type="hidden" name="sid" value="\${esc(x.id)}"><button class="btn">✓ وصلت المصاري، أكّد</button></form><form method="post"><input type="hidden" name="act" value="reject175"><input type="hidden" name="sid" value="\${esc(x.id)}"><button class="btn gh sm">إلغاء</button></form></div>\` : '<p class="mute" style="margin:8px 0 0">بعد ما رؤى تتأكد من الدفع بتنبعت الدورة والفيديوهات تلقائياً.</p>'}</div></div>\`).join('')}</div></section>\`;
  const confAll = D.sales.filter(x => x.status === 'confirmed' && offerPk(x) && !junkOf(x) && +x.created_at >= O175);
  const comm = (rows, r) => rows.reduce((a, x) => a + (+x.usd || 0) * r / 100, 0);
  const myRate = RATE[user.name] || 0, mine175 = confAll.filter(x => x.staff_id === user.id);
  const commBox = admin ? (() => { const by = {}; confAll.forEach(x => { if (RATE[x.staff_name]) (by[x.staff_name] = by[x.staff_name] || []).push(x); }); const ks = Object.keys(by); return ks.length ? \`<section class="grp c175"><div class="gp"><b>عمولات العرض</b><span>رؤى 5% · ضياء 10%</span></div><div class="cm">\${ks.map(k => \`<div><b>\${esc(k)}</b><span>\${by[k].length} بيعة · \${RATE[k]}%</span><i>$\${comm(by[k], RATE[k]).toFixed(2)}</i></div>\`).join('')}</div></section>\` : ''; })()
    : myRate ? \`<section class="grp c175"><div class="gp"><b>عمولتك</b><span>\${myRate}% من كل بيعة مؤكدة</span></div><div class="cmt"><span>\${mine175.length} بيعة مؤكدة</span><i>$\${comm(mine175, myRate).toFixed(2)}</i></div>\${mine175.length ? \`<ul class="cml">\${mine175.map(x => \`<li><span>\${esc(x.name)} · \${esc(typeDef(x).t || '')}</span><b>$\${((+x.usd || 0) * myRate / 100).toFixed(2)}</b></li>\`).join('')}</ul>\` : '<p class="mute" style="margin:6px 0 0">لسا ما في بيعات مؤكدة. بتنحسب العمولة بعد ما رؤى تأكد البيعة.</p>'}</section>\` : '';
  const css175 = '.o175{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0 0 14px;padding:12px 16px;border-radius:14px;background:#1a1405;border:1px solid #6e5212}.o175 b{font-size:15.5px}.o175 span{font:800 18px Alexandria,sans-serif;color:var(--g)}.o175 i{font-style:normal;font-size:24px}.pbx{display:grid;gap:8px;margin:12px 0;padding:12px 14px;border-radius:14px;background:#1a1405;border:1px solid #6e5212}.pbx div{display:grid;gap:2px}.pbx b{color:var(--g)}.pbx small{color:#bbb;font-size:12.5px}.w175 .gp b{color:var(--g)}.w175 .row{border-inline-start:5px solid #E9B949}.c175 .cm{display:grid;gap:8px}.c175 .cm div,.c175 .cmt{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:var(--c,#111);border:1px solid #333}.c175 .cm span,.c175 .cmt span{color:#bbb;font-size:13.5px}.c175 i{font:800 22px Alexandria,sans-serif;font-style:normal;color:var(--g)}.cml{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}.cml li{display:flex;justify-content:space-between;gap:10px;padding:8px 12px;border-radius:10px;background:#0e0e0e;font-size:14px}.cml b{color:var(--g)}';
`, 'deskData filter');
// 6 seller lists: own buyers only; add form: sellers pick offer or ticket only
rep("const mine = D.sales.filter(s => !junkOf(s) && DESK_TYPES[typeOf(s)] && (!typeDef(s).c17 || s.source === 'local'))",
    "const mine = D.sales.filter(s => !junkOf(s) && DESK_TYPES[typeOf(s)] && (!typeDef(s).c17 || s.source === 'local') && (!PEND || s.staff_id === user.id))", 'own sales');
rep("<div class=\"types\">${Object.entries(DESK_TYPES).map(", "<div class=\"types\">${Object.entries(DESK_TYPES).filter(([k]) => !PEND || k === 'bf_full' || k === 'challenge_basic').map(", 'types filter');
rep("body = `<h1>مشتري جديد</h1><p class=\"sub\">١) اختار شو اشترى · ٢) بياناته · ٣) حفظ. بعد الحفظ بيطلعلك شو وصله بالضبط.</p>",
    "body = `<h1>مشتري جديد</h1><p class=\"sub\">١) اختار شو اشترى · ٢) بياناته · ٣) حفظ. ${PEND ? 'بعد الحفظ البيعة بتستنى تأكيد رؤى، وبعدها بيوصل كل شي تلقائياً.' : 'بعد الحفظ بيطلعلك شو وصله بالضبط.'}</p>${price175}", 'price box');
// 7 page frame
rep("  const LB = canLeads && view !== 'add'", "  if (view !== 'add' && view !== 'done') body = top175 + (view === 'pages' ? '' : waitBox + commBox) + body;\n  extraCss += css175;\n  const LB = canLeads && view !== 'add'", 'top blocks');
rep("const good = D.sales.filter(s => !junkOf(s)), junk = D.sales.filter(s => junkOf(s));", "const good = D.sales.filter(s => !junkOf(s)), junk = D.sales.filter(s => junkOf(s) && s.status !== 'pending');", 'admin junk');
rep('<title>لوحة المبيعات</title>', '<title>عرض 175$ - ما بعد البث</title>', 'title');
rep('<b>لوحة المبيعات</b>', '<b>عرض 175$ - ما بعد البث</b>', 'header');
fs.copyFileSync(f, f + '.bak-w30'); fs.writeFileSync(f, s);
console.log('ok w30 patched sales.js');
