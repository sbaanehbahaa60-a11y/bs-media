// /challenge: «تحدي الصفحة الدولارية» — 2-day paid live on Zoom (Mon 14 + Tue 15 Dec 2026, 15:00–17:00 UTC).
// Tickets: basic $47 ($27 for our WhatsApp groups /challenge/g and Telegram buyers /challenge/tg, via a $20 Whop promo code on
// the basic plan only), full $67, upgrade basic→full (+$20 after $47, +$40 after $27) only for e-mails we verify server-side.
// Card checkout: Whop's in-page Payments element + a server-made payment (same pattern as /course one-click); the plan, promo code
// and dates are decided here, never by the page. Sales arrive confirmed from the signed /whop/webhook (board.js → challengeWebhook).
// Config: DEF below (plan ids + editable texts). A JSON var CHALLENGE would override it, but the Worker is at the 64-variable limit.
import PAGE from '../page/challenge.html';
import THANKS from '../page/challenge-thanks.html';
import { whopSale, salesSchema, ghlLead, ghlTags, CH_STARTED_TAG, CH_PARTIAL_TAG } from './sales.js';
import { setSaleSrc } from './coursestats.js';
import { renderV3 } from './challenge-v3.js';

const now = () => Date.now();
const j = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const clip = (v, n = 300) => (v == null ? null : String(v).slice(0, n));
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cookie = (req, n) => ((req.headers.get('cookie') || '').match('(^|; )' + n + '=([^;]*)') || [])[2] || '';
const isPreview = url => url.hostname.endsWith('.workers.dev');
const pid = u => (String(u || '').match(/plan_[A-Za-z0-9]+/) || [])[0] || '';
const WA = '962782561247';          // WhatsApp groups + Telegram buyers (src=groups|tg)
const WA_ADS = '962785334289';      // everyone else (paid ads, direct): bahaa 2026-11-26
const waNum = grp => grp ? WA : WA_ADS;
const swapWa = (html, grp) => grp ? html : html.split(WA).join(WA_ADS);

// editable settings (DRAFTS until bahaa confirms; override any of them in CHALLENGE)
const DEF = {
  account: '', sandbox: false, basic: '', full: '', up20: '', up40: '', coupon: '',
  code: 'GROUP20',                       // discount code typed in the checkout → the groups price for the regular ticket (case-insensitive)
  // Whop plan ids per price window (fill in CHALLENGE). Until a pair is set the page keeps the BF prices + plans; with no plans at all, pay falls back to WhatsApp.
  // created by bahaa on Whop 2026-11-24 (2 products, 8 one-time USD plans, hidden, redirect → /challenge/thanks)
  regular_bf: 'plan_6D6bhmQDUkjQ0', regular_after: 'plan_heBntOxZIVVKx', regular_groups: 'plan_hJwi3TOX3HeDw', vip_bf: 'plan_TNtPlkehZaM10', vip_after: 'plan_7OnTv106Pfj7o',
  up_reg_bf: 'plan_gY7PkQTFCdg2t', up_groups: 'plan_AjpdVDB2rA44I', up_reg_after: 'plan_cvcC7GPOTqtbO',
  // r37g: groups/Telegram VIP price windows (hidden one-time VIP Whop plans → challenge_full). Empty plan = window off.
  // r37c: true = public/ads keep 47/67 (regular_bf / vip_bf plans) after BF; false = 67/97 (after plans)
  pub_low: true,
  grp_vip: [{ end: '2026-12-04T20:59:59Z', price: 47, plan: 'plan_6LdAKYfjvKN2s' }, { end: '2026-12-09T20:59:59Z', price: 57, plan: 'plan_6q3zvx8WqQToP' }, { end: '2026-12-14T15:00:00Z', price: 67, plan: 'plan_TNtPlkehZaM10' }],
  price: { basic: 47, grp: 27, full: 67, up20: 20, up40: 40, up30: 30 },
  // Black-Friday window: until bf.end the page shows the offer bar + timer and the after-BF prices struck through.
  // TODO(bahaa/coordinator): after bf.end the real prices must become bf.after (needs the after-BF Whop plan ids in CHALLENGE); until then the page simply hides the offer after bf.end.
  bf: { end: '2026-11-30T20:59:59Z', label: 'خصم حتى 30% على التذاكر', after: { basic: 67, full: 97 } },
  waGroup: 'https://chat.whatsapp.com/Icp8O9nmL5h3evsULxUx5D', waVipGroup: 'https://chat.whatsapp.com/Gzf77wzq7o2Lbe9KRXAbFE', // WhatsApp groups: regular buyers / VIP + upgraded (empty = thanks page says «on the e-mail»)
  open: '',                              // ticket sales open (empty = open now)
  start: '2026-12-14T15:00:00Z',
  liveEnd: '2026-12-16T17:00:00Z',       // after the VIP day (day 3) the page shows the «after live» state
  vsl: '', vslPoster: '',                  // hero video (empty = slot hidden on the live site)
  more: 'بتقدر تشتري رصيد فيديوهات إضافي على الماكينة، والسعر بنحكيلك ياه على الواتساب.',
  offerKey: 'vipday',                     // vipday = day 3 VIP only · shared = 3 sessions for all (see OFFERS)
  confirmed: ['ref', 'dev'],                     // draft texts bahaa confirmed: any of ref, dev, rec (refund confirmed 2026-11-24)
  dev: 'اللايف بتحضره من الموبايل أو اللابتوب. ربط Claude وChatGPT بدّه لابتوب.',
  close: '2026-12-14T15:00:00Z',          // ticket sales close (server refuses new tickets after this)
  upgradeClose: '2026-12-15T17:00:00Z',   // upgrades stay possible until the end of day 2
  rec: 'مع VIP التسجيلات معك مدى الحياة. وبالعادية تسجيل الجلسات معك 7 أيام.',
  ref: 'ما في استرجاع بعد الدفع. إذا ما قدرت تحضر جلسة، بيوصلك تسجيلها لمدة 7 أيام. ومع VIP التسجيلات الكاملة معك مدى الحياة.',
};
export const chConf = env => {
  let c = {}; try { c = JSON.parse(env.CHALLENGE || '{}') || {}; } catch {}
  let w = {}; try { w = JSON.parse(env.COURSE_WHOP || '{}') || {}; } catch {}
  const x = { ...DEF, ...c, price: { ...DEF.price, ...(c.price || {}) } };
  x.account = x.account || w.account || '';
  x.plans = { basic: pid(x.basic), full: pid(x.full), up20: pid(x.up20), up40: pid(x.up40) };
  const P = k => pid(x[k]);
  x.pl = { regular_bf: P('regular_bf') || x.plans.basic, regular_after: P('regular_after'), regular_groups: P('regular_groups'), vip_bf: P('vip_bf') || x.plans.full, vip_after: P('vip_after'),
    up_reg_bf: P('up_reg_bf') || x.plans.up20, up_groups: P('up_groups') || x.plans.up40, up_reg_after: P('up_reg_after') };
  x.grpVip = (Array.isArray(x.grp_vip) ? x.grp_vip : []).map(w => ({ end: Date.parse(w.end) || 0, price: +w.price || 0, plan: pid(w.plan) })).filter(w => w.plan && w.price);
  x.api = x.sandbox ? 'https://sandbox-api.whop.com/api/v1' : 'https://api.whop.com/api/v1';
  // in-page card checkout needs the API key, the business id and both ticket plans
  x.on = !!env.WHOP_API_KEY && /^biz_\w+$/.test(x.account) && !!x.pl.regular_bf && !!x.pl.vip_bf;
  return x;
};
// the prices and plans in force right now: BF window → BF plans; after BF only once both after-BF plans exist (else BF stays, so price always = plan)
export const active = (c, grp) => {
  const bfOn = now() < (Date.parse(c.bf && c.bf.end) || 0), after = !bfOn && !c.pub_low && !!c.pl.regular_after && !!c.pl.vip_after, A = (c.bf && c.bf.after) || {};
  const regular = grp ? { plan: c.pl.regular_groups || c.pl.regular_bf, price: c.price.grp, coupon: c.pl.regular_groups ? '' : c.coupon }
    : after ? { plan: c.pl.regular_after, price: +A.basic || c.price.basic } : { plan: c.pl.regular_bf, price: c.price.basic };
  const gw = grp ? (c.grpVip || []).find(w => now() < w.end) : null;
  const vip = gw ? { plan: gw.plan, price: gw.price } : grp ? { plan: c.pl.vip_bf, price: c.price.full } // r37: groups VIP = current window, else 67$
    : after ? { plan: c.pl.vip_after, price: +A.full || c.price.full } : { plan: c.pl.vip_bf, price: c.price.full };
  return { bfOn, after, regular, vip };
};
// plan id → sales package
export const challengePlans = env => { const c = chConf(env), p = c.pl; return Object.fromEntries([[c.plans.basic, 'challenge_basic'], [c.plans.full, 'challenge_full'], [c.plans.up20, 'challenge_up'], [c.plans.up40, 'challenge_up'],
  [p.regular_bf, 'challenge_basic'], [p.regular_after, 'challenge_basic'], [p.regular_groups, 'challenge_basic'], [p.vip_bf, 'challenge_full'], [p.vip_after, 'challenge_full'], [p.up_reg_bf, 'challenge_up'], [p.up_groups, 'challenge_up'], [p.up_reg_after, 'challenge_up'], ...(c.grpVip || []).map(w => [w.plan, 'challenge_full'])].filter(([k]) => k)); };
const TIER = { challenge_basic: 'basic', challenge_full: 'full', challenge_up: 'upgrade' };
const closedAt = (c, t) => Date.parse(t === 'upgrade' ? c.upgradeClose : c.close) || 0;
const isClosed = (c, t) => now() >= closedAt(c, t) || (!!c.open && now() < Date.parse(c.open));

// traffic sources: /challenge/g (50 WhatsApp groups) · /tg (Telegram past buyers) · /fb (organic Facebook) · /ig · /challenge?src=ads…
const LINKS = { g: 'groups', tg: 'tg', fb: 'fb', ig: 'ig' };
const GRP = ['groups', 'tg']; // these see the $27 basic price (coupon)
const srcOf = v => String(v || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20);
const srcCk = req => srcOf(cookie(req, 'ch_src'));
const grpOf = (req, url) => cookie(req, 'ch_grp') === '1' || GRP.includes(srcOf(url.searchParams.get('src')));
const codeOk = (c, v) => !!c.code && String(v || '').trim().toUpperCase() === String(c.code).toUpperCase();

export async function chSchema(env) {
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS challenge_events (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, vid TEXT, src TEXT, ev TEXT, d TEXT, country TEXT, test INTEGER DEFAULT 0)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS challenge_events_ts ON challenge_events (ts)'),
    // one row per paid challenge sale: what was actually paid, the source and the coupon kept apart (package price later = $497 − paid)
    env.DB.prepare('CREATE TABLE IF NOT EXISTS challenge_sales (sale_id TEXT PRIMARY KEY, payment TEXT, email TEXT, tier TEXT, paid_usd REAL, src TEXT, coupon TEXT, base_sale TEXT, refunded_usd REAL DEFAULT 0, refunded_at INTEGER, created_at INTEGER)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS challenge_sales_email ON challenge_sales (email)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS challenge_sales_pay ON challenge_sales (payment)'),
    // server-made card charges (one per checkout attempt)
    env.DB.prepare('CREATE TABLE IF NOT EXISTS challenge_try (attempt TEXT PRIMARY KEY, tier TEXT, plan TEXT, payment_id TEXT, status TEXT, err TEXT, at INTEGER)'),
    // checkout leads: saved when the visitor presses «كمّل للدفع» (before paying); status started → paid from the Whop webhook (matched by e-mail)
    env.DB.prepare('CREATE TABLE IF NOT EXISTS challenge_leads (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, email TEXT, wa TEXT, ticket TEXT, price REAL, src TEXT, utm TEXT, status TEXT, payment TEXT, test INTEGER DEFAULT 0, created_at INTEGER, paid_at INTEGER)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS challenge_leads_email ON challenge_leads (email)'),
  ]);
  // GoHighLevel push state per lead (added 24 Nov; additive columns)
  if (!leadCols) { for (const c of ['ghl_state TEXT', 'ghl_tries INTEGER DEFAULT 0', 'ghl_err TEXT', 'ghl_contact TEXT', 'lead_key TEXT', 'grp INTEGER']) await env.DB.prepare('ALTER TABLE challenge_leads ADD COLUMN ' + c).run().catch(() => {}); leadCols = true; }
}
let leadCols = false;
// push one checkout lead to GoHighLevel (contact + «تحدي-بدأ-الدفع»); skipped for test leads and for leads that already paid
// partial (form filled, not pressed) → «تحدي-ترك-الفورم»; started → «تحدي-بدأ-الدفع» + the ticket picked + «كود-مجموعات» when the groups price applied
const TICKET_TAG = { basic: 'تحدي-اختار-أساسية', full: 'تحدي-اختار-VIP' }, GRP_TAG = 'كود-مجموعات';
async function leadToGhl(env, id) {
  const l = await env.DB.prepare('SELECT * FROM challenge_leads WHERE id=?').bind(id).first();
  if (!l || l.test || l.status === 'paid' || l.ghl_state === 'ok') return;
  const started = l.status === 'started', other = TICKET_TAG[l.ticket === 'full' ? 'basic' : 'full'];
  const tags = started ? [CH_STARTED_TAG, TICKET_TAG[l.ticket], l.grp ? GRP_TAG : ''].filter(Boolean) : [CH_PARTIAL_TAG];
  const r = await ghlLead(env, { name: l.name, email: l.email, phone: l.wa, src: l.src, utm: l.utm, tags, remove: started ? [CH_PARTIAL_TAG, other] : [] });
  await env.DB.prepare('UPDATE challenge_leads SET ghl_state=?, ghl_err=?, ghl_tries=COALESCE(ghl_tries,0)+1, ghl_contact=COALESCE(?, ghl_contact) WHERE id=?').bind(r.ok ? 'ok' : r.off ? 'off' : 'failed', r.err || null, r.contact || null, id).run();
}
const PAID_TAGS = { challenge_basic: ['تحدي-ديسمبر', 'تحدي-أساسية'], challenge_full: ['تحدي-ديسمبر', 'تحدي-ذكاء-اصطناعي'], challenge_up: ['تحدي-ديسمبر', 'تحدي-ذكاء-اصطناعي'] };
async function paidLeadTags(env, saleId, lead, pk, grp) {
  // wait (up to ~12 s) for the regular paid sync to find the Whop contact
  let s = null; for (let i = 0; i < 8; i++) { s = await env.DB.prepare('SELECT ghl_contact, ghl_state FROM sales WHERE id=?').bind(saleId).first().catch(() => null); if (s && s.ghl_state && s.ghl_state !== 'wait') break; await new Promise(r => setTimeout(r, 1500)); }
  const drop = [CH_STARTED_TAG, CH_PARTIAL_TAG], extra = grp ? [GRP_TAG] : [];
  if (s && s.ghl_contact) await ghlTags(env, s.ghl_contact, extra, [CH_PARTIAL_TAG]);
  if (lead && lead.ghl_contact && (!s || lead.ghl_contact !== s.ghl_contact)) await ghlTags(env, lead.ghl_contact, [...(PAID_TAGS[pk] || []), ...extra], drop);
}
// cron: retry failed lead pushes (up to 6 times, last 2 days, never after payment)
export async function challengeCron(env) {
  await chSchema(env);
  const todo = (await env.DB.prepare("SELECT id FROM challenge_leads WHERE ghl_state='failed' AND COALESCE(ghl_tries,0)<6 AND status!='paid' AND COALESCE(test,0)=0 AND created_at>? LIMIT 10").bind(now() - 2 * 864e5).all()).results;
  for (const r of todo) await leadToGhl(env, r.id).catch(() => {});
}

// ---------- signed upgrade token (base sale + expiry), HMAC with a key derived from the Whop API key ----------
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hmac = async (env, msg) => b64u(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', new TextEncoder().encode('challenge-up:' + String(env.WHOP_API_KEY || env.ADMIN_KEY || '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), new TextEncoder().encode(msg)));
const makeTok = async (env, saleId) => { const body = `${saleId}.${now() + 30 * 6e4}`; return `${body}.${await hmac(env, body)}`; };
async function readTok(env, tok) {
  const m = /^(w_[\w-]{4,40})\.(\d{13})\.([\w-]{40,50})$/.exec(String(tok || '')); if (!m) return null;
  const want = await hmac(env, `${m[1]}.${m[2]}`); if (want.length !== m[3].length) return null;
  let r = 0; for (let i = 0; i < want.length; i++) r |= want.charCodeAt(i) ^ m[3].charCodeAt(i);
  return r === 0 && +m[2] > now() ? m[1] : null;
}
// what this e-mail can upgrade: its confirmed basic ticket, not yet upgraded, not refunded, and no full ticket
async function upgradeFor(env, c, email) {
  const rows = (await env.DB.prepare("SELECT x.sale_id, x.tier, x.paid_usd, x.refunded_usd FROM challenge_sales x JOIN sales s ON s.id=x.sale_id WHERE s.status='confirmed' AND lower(x.email)=lower(?) ORDER BY x.created_at").bind(email).all()).results || [];
  if (rows.some(r => r.tier === 'full' || r.tier === 'upgrade')) return { error: 'done' };
  const b = rows.find(r => r.tier === 'basic' && !(r.refunded_usd > 0));
  if (!b) return { error: 'none' };
  return upFrom(c, b);
}
const upFrom = (c, b) => { const paid = +b.paid_usd || 0, cheap = paid < (c.price.basic + c.price.grp) / 2, gw = cheap ? (c.grpVip || []).find(w => now() < w.end) : null, gd = gw ? gw.price - c.price.grp : 0, gp = gd === 20 ? c.pl.up_reg_bf : gd === 30 ? c.pl.up_reg_after : gd === 40 ? c.pl.up_groups : '', late = !cheap && paid > (c.price.basic + (+((c.bf || {}).after || {}).basic || c.price.basic)) / 2 && !!c.pl.up_reg_after;
  if (gp) return { sale: b.sale_id, plan: gp, amt: gd + '$' }; // r37g: 27$ + difference = the groups VIP price now
  return { sale: b.sale_id, plan: cheap ? c.pl.up_groups : late ? c.pl.up_reg_after : c.pl.up_reg_bf, amt: (cheap ? c.price.up40 : late ? c.price.up30 : c.price.up20) + '$' }; };
async function upgradeOfSale(env, c, saleId) {
  const b = await env.DB.prepare("SELECT x.sale_id, x.email, x.paid_usd, x.refunded_usd FROM challenge_sales x JOIN sales s ON s.id=x.sale_id WHERE x.sale_id=? AND x.tier='basic' AND s.status='confirmed'").bind(saleId).first();
  if (!b || b.refunded_usd > 0) return null;
  const up = await env.DB.prepare("SELECT 1 FROM challenge_sales WHERE base_sale=? AND tier='upgrade'").bind(saleId).first();
  return up ? null : upFrom(c, b);
}

// ---------- Whop API ----------
const KEY = env => String(env.WHOP_API_KEY || '').replace(/[^!-~]/g, '');
async function whop(env, c, path, body, idem) {
  try {
    const r = await fetch(c.api + path, { method: 'POST', headers: { authorization: `Bearer ${KEY(env)}`, 'content-type': 'application/json', ...(idem ? { 'idempotency-key': idem } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    let b = null; try { b = await r.json(); } catch {}
    if (!r.ok) console.log(JSON.stringify({ whop: path, status: r.status, error: b && (b.error || b.message) || null })); // never the key
    return { ok: r.ok, status: r.status, body: b };
  } catch (e) { return { ok: false, status: 0, body: { error: { message: clip(String(e && e.message || e), 160) } } }; }
}
async function whopGet(env, c, path) {
  try { const r = await fetch(c.api + path, { headers: { authorization: `Bearer ${KEY(env)}` }, signal: AbortSignal.timeout(10000) }); let b = null; try { b = await r.json(); } catch {} return { ok: r.ok, status: r.status, body: b }; }
  catch { return { ok: false, status: 0, body: null }; }
}
const errMsg = r => clip((r.body && r.body.error && (r.body.error.message || r.body.error.type)) || (r.body && r.body.message) || ('http ' + r.status), 200);
const payState = s => ({ paid: 'paid', succeeded: 'paid', requires_action: 'action', canceled: 'failed', void: 'failed', uncollectible: 'failed' }[s] || 'pending');
// shared with /bf (offer.js): the same in-page Whop checkout
export { whop as whopPost, payState };
export const sameOrigin = (req, url) => req.method === 'POST' && (req.headers.get('origin') === url.origin || req.headers.get('sec-fetch-site') === 'same-origin') && req.headers.get('sec-fetch-site') !== 'cross-site';

const waText = (t, grp, c) => {
  const item = t === 'full' ? `تذكرة VIP (${active(c, grp).vip.price}$)` : t === 'upgrade' ? 'ترقية تذكرتي لتذكرة VIP (بدفع الفرق)' : `التذكرة العادية (${grp ? c.price.grp + '$ بخصم الجروبات' : c.price.basic + '$'})`;
  return `مرحبا، بدي أحجز بتحدي الصفحة الدولارية (14–16 ديسمبر)\n${item}\nوبدي أدفع دفع محلي، شو الطرق المتاحة ببلدي؟`;
};
const waUrl = (text, grp) => `https://wa.me/${waNum(grp)}?text=${encodeURIComponent(text)}`;

// ---------- routes ----------
export async function challengeRoutes(req, env, ctx, url) {
  const p = url.pathname;
  // short easy link: /m → the page (query kept)
  if (p === '/m' || p === '/m/') { const to = new URL('/challenge', url.origin); to.search = url.search; return new Response(null, { status: 302, headers: { location: to.toString(), 'cache-control': 'no-store' } }); }
  if (p !== '/challenge' && !p.startsWith('/challenge/') && p !== '/admin/challenge-stats') return null;
  const c = chConf(env), test = isPreview(url) || url.searchParams.get('test') === '1';
  if (p === '/admin/challenge-stats') return Response.redirect(url.origin + '/admin/sales/challenge', 302);

  // short links: keep the first source (90 days) + the groups price eligibility (30 days), then the page
  const m = p.match(/^\/challenge\/([a-z]+)\/?$/);
  if (m && LINKS[m[1]]) {
    const s = LINKS[m[1]], to = new URL('/challenge', url.origin);
    url.searchParams.forEach((v, k) => to.searchParams.set(k, v)); to.searchParams.set('src', s);
    const h = new Headers({ location: to.toString(), 'cache-control': 'no-store' });
    if (!srcCk(req)) h.append('set-cookie', `ch_src=${s}; Path=/; Max-Age=7776000; Secure; SameSite=Lax`);
    if (GRP.includes(s)) h.append('set-cookie', 'ch_grp=1; Path=/; Max-Age=2592000; Secure; SameSite=Lax');
    return new Response(null, { status: 302, headers: h });
  }

  const px = env.META_PIXEL_ID ? `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(env.META_PIXEL_ID)});${env.META_PIXEL_ID_2 ? `fbq('init',${JSON.stringify(env.META_PIXEL_ID_2)});` : ''}fbq('track','PageView');` : '';
  const boot = (cfg, track) => `<script>window.__CFG=${JSON.stringify(cfg).replace(/</g, '\\u003c')};${track ? px : ''}</script>`;

  if (req.method === 'GET' && (p === '/challenge' || p === '/challenge/')) {
    let vid = cookie(req, 'bs_vid'); const fresh = !/^[\w-]{8,64}$/.test(vid); if (fresh) vid = crypto.randomUUID();
    const qs = srcOf(url.searchParams.get('src')), grp = grpOf(req, url);
    const t0 = now(), state = c.open && t0 < Date.parse(c.open) ? 'before' : t0 >= (Date.parse(c.liveEnd) || Infinity) ? 'after' : isClosed(c, 'basic') ? 'closed' : 'open';
    const ok = k => (c.confirmed || []).includes(k);
    const A = active(c, grp);
    const cfg = { grp, state, preview: isPreview(url), noTrack: test, test: url.searchParams.get('test') === '1', price: c.price, vsl: c.vsl || '', vslPoster: c.vslPoster || '', bf: c.bf || null,
      tix: { basic: A.regular.price, full: A.vip.price, coldF: active(c, false).vip.price, fUp: (() => { const L = grp ? (c.grpVip || []) : [], i = L.findIndex(w => now() < w.end); return i >= 0 && L[i + 1] && L[i + 1].price > L[i].price ? { p: L[i + 1].price, t: L[i].end } : 0; })(), after: A.after, wasB: (c.bf && c.bf.after && c.bf.after.basic) || 0, wasF: (c.bf && c.bf.after && c.bf.after.full) || 0, cold: active(c, false).regular.price }, codeName: grp ? c.code : '', cc: /^[A-Z]{2}$/.test((req.cf && req.cf.country) || '') ? req.cf.country : 'JO',
      drafts: { ref: { text: c.ref, ok: ok('ref') }, dev: { text: c.dev, ok: ok('dev') }, rec: { text: c.rec, ok: ok('rec') } },
      oc: c.on ? { account: c.account, sandbox: !!c.sandbox, plans: { basic: A.regular.plan, full: A.vip.plan, upgrade: c.pl.up_reg_bf || A.vip.plan }, amt: { basic: A.regular.price + '$', full: A.vip.price + '$' } } : null };
    const h = new Headers({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    if (fresh) h.append('set-cookie', `bs_vid=${vid}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`);
    if (qs && !srcCk(req)) h.append('set-cookie', `ch_src=${qs}; Path=/; Max-Age=7776000; Secure; SameSite=Lax`);
    if (GRP.includes(qs) && cookie(req, 'ch_grp') !== '1') h.append('set-cookie', 'ch_grp=1; Path=/; Max-Age=2592000; Secure; SameSite=Lax');
    const ok2 = isPreview(url) && OFFERS[url.searchParams.get('offer')] ? url.searchParams.get('offer') : (OFFERS[c.offerKey] ? c.offerKey : 'vipday');
    const html = renderV3(PAGE, OFFERS[ok2], { price: { basic: A.regular.price, full: A.vip.price }, grp, preview: isPreview(url) }) || renderPage(PAGE, OFFERS[ok2], { basic: grp ? c.price.grp : c.price.basic, full: c.price.full, grp, preview: isPreview(url) });
    return new Response(swapWa(html.split('<!--BOOT-->').join(boot(cfg, !test)), grp), { headers: h });
  }

  // page events: visits, ticket section seen, checkout clicks (no personal data)
  if (req.method === 'POST' && p === '/challenge/e') {
    let b = {}; try { b = JSON.parse((await req.text()).slice(0, 2000)) || {}; } catch {}
    const ev = String(b.ev || ''); if (!/^(page_view|tickets_seen|cta_click|checkout_click|checkout_open|local_click|upgrade_open|oc_fallback|oc_fail|code_apply|code_bad|oc_ready|oc_error)$/.test(ev)) return new Response(null, { status: 204 });
    const qs = srcOf(new URL(req.headers.get('referer') || url.origin).searchParams.get('src'));
    ctx.waitUntil(chSchema(env).then(() => env.DB.prepare('INSERT INTO challenge_events (ts, vid, src, ev, d, country, test) VALUES (?,?,?,?,?,?,?)')
      .bind(now(), clip(cookie(req, 'bs_vid'), 64), srcCk(req) || qs || 'direct', ev, clip(String(b.d || ''), 40), (req.cf && req.cf.country) || null, test ? 1 : 0).run()).catch(() => {}));
    return new Response(null, { status: 204 });
  }

  // /challenge/pay?t=basic|full|upgrade[&m=local][&up=tok]: WhatsApp (local) or Whop's hosted checkout when the card form can't load
  if (p === '/challenge/pay') {
    const t = ['basic', 'full', 'upgrade'].includes(url.searchParams.get('t')) ? url.searchParams.get('t') : 'basic', grp = grpOf(req, url) || (t === 'basic' && codeOk(c, url.searchParams.get('code')));
    if (isClosed(c, t)) return Response.redirect(url.origin + '/challenge#tickets', 302);
    if (url.searchParams.get('m') !== 'local') {
      // hosted fallback: never for the groups price (the coupon is applied by our server only) and only verified upgrades
      const A = active(c, grp); let plan = t === 'full' ? A.vip.plan : t === 'basic' && !A.regular.coupon ? A.regular.plan : '';
      if (t === 'upgrade') { await chSchema(env); const sid = await readTok(env, url.searchParams.get('up')); const u = sid && await upgradeOfSale(env, c, sid); plan = u ? u.plan : ''; }
      if (plan) return Response.redirect(`https://whop.com/checkout/${plan}`, 302);
    }
    return Response.redirect(waUrl(waText(t, grp, c), grp), 302);
  }

  // checkout lead: name + e-mail + WhatsApp saved before payment (status started); the price stored is the one in force for this visitor
  if (p === '/challenge/code' && req.method === 'POST') {
    if (!sameOrigin(req, url)) return j({ ok: false, error: 'origin' }, 403);
    let b = {}; try { b = JSON.parse((await req.text()).slice(0, 500)) || {}; } catch {}
    if (!codeOk(c, b.code) || isClosed(c, 'basic')) return j({ ok: false });
    const A = active(c, true); return j({ ok: true, price: A.regular.price, plan: A.regular.coupon ? '' : A.regular.plan });
  }

  if (p === '/challenge/lead' && req.method === 'POST') {
    if (!sameOrigin(req, url)) return j({ ok: false, error: 'origin' }, 403);
    let b = {}; try { b = JSON.parse((await req.text()).slice(0, 3000)) || {}; } catch {}
    const name = String(b.name || '').trim().slice(0, 80), email = String(b.email || '').trim().toLowerCase().slice(0, 120), wa = String(b.wa || '').replace(/[^\d+]/g, '').slice(0, 20), ticket = ['basic', 'full'].includes(b.ticket) ? b.ticket : '', key = /^[\w-]{16,64}$/.test(b.key || '') ? b.key : null;
    const partial = b.stage === 'partial', okEm = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), okWa = /^\+?\d{8,16}$/.test(wa);
    // started: name + e-mail + WhatsApp + ticket (as before). partial: name + (e-mail or WhatsApp) + the visit key
    if (name.length < 2 || (partial ? !(okEm || okWa) || !key : !okEm || !okWa || !ticket)) return j({ ok: false, error: 'bad' }, 400);
    const grp = grpOf(req, url) || (ticket === 'basic' && codeOk(c, b.code)) ? 1 : 0;
    const A = active(c, !!grp), price = ticket === 'full' ? A.vip.price : ticket ? A.regular.price : null;
    let ref = {}; try { ref = new URL(req.headers.get('referer') || url.origin); } catch {}
    const utm = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].map(k => ref.searchParams && ref.searchParams.get(k) ? k.slice(4) + '=' + clip(ref.searchParams.get(k), 60) : '').filter(Boolean).join('&') || null;
    await chSchema(env);
    const src = srcCk(req) || srcOf(ref.searchParams && ref.searchParams.get('src')) || 'direct', st = partial ? 'partial' : 'started';
    // same visit → same row: fill in what is new, move partial → started, never touch a paid row and never go back to partial
    const old = key ? await env.DB.prepare('SELECT id, status FROM challenge_leads WHERE lead_key=? ORDER BY id DESC LIMIT 1').bind(key).first() : null;
    let lid = null;
    if (old && old.status !== 'paid') {
      const ns = old.status === 'started' ? 'started' : st, keep = partial && old.status === 'started', tk = keep ? '' : ticket, pr = keep ? null : price;
      await env.DB.prepare("UPDATE challenge_leads SET name=?, email=CASE WHEN ?<>'' THEN ? ELSE email END, wa=CASE WHEN ?<>'' THEN ? ELSE wa END, ticket=CASE WHEN ?<>'' THEN ? ELSE ticket END, price=COALESCE(?, price), grp=MAX(COALESCE(grp,0),?), status=?, ghl_state=NULL, ghl_tries=0 WHERE id=?")
        .bind(name, okEm ? email : '', email, okWa ? wa : '', wa, tk, tk, pr, grp, ns, old.id).run();
      lid = old.id;
    } else if (!old) {
      const r = await env.DB.prepare("INSERT INTO challenge_leads (name, email, wa, ticket, price, src, utm, status, test, created_at, lead_key, grp) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").bind(name, okEm ? email : null, okWa ? wa : null, ticket || null, price, src, utm, st, test ? 1 : 0, now(), key, grp).run();
      lid = r.meta && r.meta.last_row_id || null;
    }
    if (lid && !test) ctx.waitUntil(leadToGhl(env, lid).catch(() => {}));
    return j({ ok: true, lead: lid, stage: st });
  }

  // upgrade check: e-mail of a confirmed basic ticket → short-lived signed token for the difference
  if (p === '/challenge/upgrade' && req.method === 'POST') {
    if (!sameOrigin(req, url)) return j({ ok: false, error: 'origin' }, 403);
    if (isClosed(c, 'upgrade')) return j({ ok: false, error: 'closed' });
    if (!c.pl.up_reg_bf || !c.pl.up_groups) return j({ ok: false, error: 'off' });
    let b = {}; try { b = await req.json(); } catch {}
    const email = String(b.email || '').trim().slice(0, 120); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return j({ ok: false, error: 'none' });
    await chSchema(env); await salesSchema(env);
    const u = await upgradeFor(env, c, email); if (u.error) return j({ ok: false, error: u.error });
    return j({ ok: true, tok: await makeTok(env, u.sale), amt: u.amt, plan: u.plan });
  }

  // the card charge from the in-page element's confirmation token; plan + promo code decided here
  if (p === '/challenge/charge') {
    if (!sameOrigin(req, url)) return j({ ok: false, error: 'origin' }, 403);
    if (!c.on) return j({ ok: false, error: 'off' }, 404);
    let b = {}; try { b = await req.json(); } catch {}
    const tier = ['basic', 'full', 'upgrade'].includes(b.tier) ? b.tier : '', ctok = String(b.ctok || ''), attempt = String(b.attempt || '');
    if (!tier || !/^ctok_\w+$/.test(ctok) || !/^[\w-]{20,64}$/.test(attempt)) return j({ ok: false, error: 'bad' }, 400);
    if (isClosed(c, tier)) return j({ ok: false, error: 'closed' }, 410);
    await chSchema(env); await salesSchema(env);
    const byCode = tier === 'basic' && !grpOf(req, url) && codeOk(c, b.code);
    const A = active(c, grpOf(req, url) || (tier === 'basic' && byCode)), grp = tier === 'basic' && !!A.regular.coupon;
    let plan = tier === 'full' ? A.vip.plan : A.regular.plan, base = '';
    if (tier === 'upgrade') { const sid = await readTok(env, b.up); const u = sid && await upgradeOfSale(env, c, sid); if (!u || !u.plan) return j({ ok: false, error: 'upgrade' }, 403); plan = u.plan; base = sid; }
    const prev = await env.DB.prepare('SELECT * FROM challenge_try WHERE attempt=?').bind(attempt).first();
    if (prev) return j({ ok: prev.status !== 'error', payment: prev.payment_id, status: prev.status, replay: true });
    await env.DB.prepare('INSERT INTO challenge_try (attempt, tier, plan, status, at) VALUES (?, ?, ?, ?, ?)').bind(attempt, tier, plan, 'creating', now()).run();
    const src = byCode ? 'groups-code' : srcCk(req) || 'direct';
    const r = await whop(env, c, '/payments', { account_id: c.account, variant_id: plan, confirmation_token: ctok, ...(grp ? { promo_code: c.coupon } : {}), return_url: url.origin + '/challenge/thanks',
      metadata: { kind: 'challenge', tier, src, ...(grp ? { coupon: c.coupon } : {}), ...(base ? { base } : {}), ...(/^[\w-]{16,64}$/.test(b.lead || '') ? { lead_id: b.lead } : {}) } }, 'challenge-' + attempt);
    if (!r.ok || !r.body || !r.body.id) { await env.DB.prepare("UPDATE challenge_try SET status='error', err=? WHERE attempt=?").bind(errMsg(r), attempt).run(); return j({ ok: false, error: 'charge' }, 502); }
    const st = payState(r.body.status);
    await env.DB.prepare('UPDATE challenge_try SET payment_id=?, status=? WHERE attempt=?').bind(clip(r.body.id, 64), st, attempt).run();
    return j({ ok: true, payment: r.body.id, status: st, client_secret: st === 'action' ? r.body.client_secret || null : null });
  }

  if (p === '/challenge/status') {
    const pay = url.searchParams.get('payment') || ''; if (!/^pay_\w+$/.test(pay)) return j({ confirmed: false });
    await salesSchema(env);
    const s = await env.DB.prepare("SELECT 1 FROM sales WHERE source='whop' AND status='confirmed' AND whop_payment=? AND package LIKE 'challenge_%' LIMIT 1").bind(pay).first();
    if (s || !c.on) return j({ confirmed: !!s });
    const r = await whopGet(env, c, '/payments/' + pay), b = r.body || {};
    return j({ confirmed: r.ok && !!challengePlans(env)[(b.plan && b.plan.id) || b.plan_id || ''] && payState(b.status) === 'paid' });
  }

  if (p === '/challenge/cal.ics') {
    const days = [['20261214', 'اليوم 1'], ['20261215', 'اليوم 2']].concat(url.searchParams.get('vip') === '1' ? [['20261216', 'يوم VIP']] : []);
    const ev = days.map(d => ['BEGIN:VEVENT', 'UID:fbmc-' + d[0] + '@live.bahaasbaaneh.com', 'DTSTAMP:20261124T000000Z', 'DTSTART:' + d[0] + 'T150000Z', 'DTEND:' + d[0] + 'T170000Z', 'SUMMARY:Facebook Masterclass · ' + d[1], 'DESCRIPTION:بث مباشر على زوم. رابط الزوم بيوصلك على الإيميل والواتساب.', 'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Facebook Masterclass', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
    return new Response(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//bahaasbaaneh//challenge//AR', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR', ''].join('\r\n'), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="facebook-masterclass.ics"', 'cache-control': 'public, max-age=3600' } });
  }
  if (req.method === 'GET' && (p === '/challenge/thanks' || p === '/challenge/thanks/')) {
    const cfg = { offer: isPreview(url) && OFFERS[url.searchParams.get('offer')] ? url.searchParams.get('offer') : c.offerKey, rec: (c.confirmed || []).includes('rec') ? c.rec : '', wa: waUrl('مرحبا، حجزت بتحدي الصفحة الدولارية وعندي سؤال', grpOf(req, url)), groups: { all: /^https:\/\/chat\.whatsapp\.com\//.test(c.waGroup || '') ? c.waGroup : '', vip: /^https:\/\/chat\.whatsapp\.com\//.test(c.waVipGroup || '') ? c.waVipGroup : '' } };
    const demo = isPreview(url) && ['basic', 'full', 'upgrade'].includes(url.searchParams.get('demo')) ? url.searchParams.get('demo') : '';
    if (demo) { cfg.tier = demo; cfg.em = 'n***@gmail.com'; cfg.demo = 1; }
    const ref = ['payment', 'payment_id', 'receipt_id', 'id'].map(k => url.searchParams.get(k)).find(v => /^[\w-]{6,64}$/.test(v || '')) || '';
    if (ref) { try {
      await chSchema(env); await salesSchema(env);
      const s = await env.DB.prepare("SELECT s.id, s.email, s.package, x.paid_usd FROM sales s LEFT JOIN challenge_sales x ON x.sale_id=s.id WHERE s.source='whop' AND s.status='confirmed' AND s.package LIKE 'challenge_%' AND (s.whop_payment=? OR s.whop_membership=?) LIMIT 1").bind(ref, ref).first();
      if (s) { cfg.tier = TIER[s.package]; const em = String(s.email || '').match(/^([^@])[^@]*(@.+)$/); if (em) cfg.em = em[1] + '***' + em[2]; if (+s.paid_usd > 0) cfg.buy = { id: s.id, v: +s.paid_usd, n: s.package }; }
      else if (/^pay_\w+$/.test(ref) && c.on) {
        // no webhook row yet (or a plan the webhook doesn't know): ask Whop directly. Shows the real state; never fires the pixel or delivers.
        const r = await whopGet(env, c, '/payments/' + ref), b = r.body || {}, pk = challengePlans(env)[(b.plan && b.plan.id) || b.plan_id || ''];
        if (r.ok && pk && payState(b.status) === 'paid') {
          cfg.tier = TIER[pk]; cfg.api = 1; const e = String((b.user && b.user.email) || b.email || '').toLowerCase(), em = e.match(/^([^@])[^@]*(@.+)$/); if (em) cfg.em = em[1] + '***' + em[2];
          if (e) ctx.waitUntil(env.DB.prepare("UPDATE challenge_leads SET status='paid', payment=?, paid_at=? WHERE lower(email)=? AND status!='paid'").bind(clip(ref, 64), now(), e).run().catch(() => {}));
        } else if (url.searchParams.get('status') !== 'failed' && (!r.ok || payState(b.status) !== 'failed')) cfg.wait = ref;
        else cfg.none = 1;
      }
      else if (/^pay_/.test(ref) && url.searchParams.get('status') !== 'failed') cfg.wait = ref;
      else cfg.none = 1;
    } catch {} }
    // group links only for a confirmed ticket, and only the one that ticket gets (regular → regular group; VIP / upgraded → VIP group)
    { const g = cfg.groups || {}; cfg.groups = cfg.tier === 'basic' ? { all: g.all } : cfg.tier === 'full' || cfg.tier === 'upgrade' ? { vip: g.vip } : {}; }
    const track = !test && !!cfg.buy;
    return new Response(swapWa(THANKS.replace('<!--BOOT-->', boot(cfg, track)), grpOf(req, url)), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
  }
  return null;
}

// ---------- Whop webhook (board.js, after the signature check and normalizeWhop) ----------
const money = v => (v && typeof v === 'object' ? +v.amount : +v);
const planOf = p => (p.plan && p.plan.id) || p.plan_id || p.variant_id || ((p.line_items || [])[0] || {}).variant_id || '';
export async function challengeWebhook(env, ctx, type, p, raw, telegram) {
  // refunds: a challenge payment refunded (fully or partly) → kept on its row; the ledger row itself stays for the money page
  if (/refund/.test(type || '') || (p.refunded_amount != null && money(p.refunded_amount) > 0)) {
    const pay = p.payment_id || (p.payment && p.payment.id) || (/^pay_/.test(p.id || '') ? p.id : (String(raw).match(/pay_[A-Za-z0-9]+/) || [])[0]) || '';
    if (!pay) return null;
    await chSchema(env);
    const x = await env.DB.prepare('SELECT sale_id, paid_usd FROM challenge_sales WHERE payment=?').bind(pay).first();
    if (!x) return null;
    const amt = money(p.refunded_amount ?? p.amount ?? p.total) || x.paid_usd;
    await env.DB.prepare('UPDATE challenge_sales SET refunded_usd=?, refunded_at=? WHERE sale_id=?').bind(Math.min(+x.paid_usd || amt, amt), now(), x.sale_id).run();
    if (telegram) ctx.waitUntil(telegram(env, `↩️ استرجاع بالتحدي: ${amt}$ (${x.sale_id})`));
    return new Response('ok');
  }
  const CP = challengePlans(env), pk = CP[planOf(p)] || CP[(String(raw).match(/plan_[A-Za-z0-9]+/g) || []).find(x => CP[x])];
  if (!pk) return null;
  if (type !== 'payment.succeeded') return new Response('ok');
  await chSchema(env);
  const md = p.metadata || {}, paid = Math.round((money(p.usd_total ?? p.total ?? p.final_amount ?? p.amount) || 0) * 100) / 100;
  // the checkout lead of this payment (visit key first, then the Whop e-mail)
  const wEmail = String((p.user || {}).email || p.customer_email || '').toLowerCase();
  const lead = (/^[\w-]{16,64}$/.test(md.lead_id || '') ? await env.DB.prepare('SELECT * FROM challenge_leads WHERE lead_key=? ORDER BY id DESC LIMIT 1').bind(md.lead_id).first().catch(() => null) : null)
    || (wEmail ? await env.DB.prepare('SELECT * FROM challenge_leads WHERE lower(email)=? ORDER BY id DESC LIMIT 1').bind(wEmail).first().catch(() => null) : null);
  if (lead && lead.wa && !((p.user || {}).phone || p.phone)) p.phone = lead.wa;
  const r = await whopSale(env, ctx, type, p, 'challenge', telegram, pk);
  const saleId = 'w_' + String(p.id).slice(-24), email = String((p.user || {}).email || p.customer_email || '').toLowerCase();
  // amounts as Whop charged them (after the coupon), the source and the coupon kept apart
  await env.DB.prepare('UPDATE sales SET amount=?, usd=? WHERE id=?').bind(paid, paid, saleId).run().catch(() => {});
  const coupon = clip(md.coupon || (p.promo_code_id ? p.promo_code_id : ''), 40) || null, src = srcOf(md.src) || null;
  let base = clip(md.base || '', 40) || null;
  if (pk === 'challenge_up' && !base && email) { const b = await env.DB.prepare("SELECT sale_id FROM challenge_sales WHERE lower(email)=? AND tier='basic' ORDER BY created_at LIMIT 1").bind(email).first(); base = b ? b.sale_id : null; }
  await env.DB.prepare('INSERT OR IGNORE INTO challenge_sales (sale_id, payment, email, tier, paid_usd, src, coupon, base_sale, created_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(saleId, clip(p.id, 64), clip(email, 120), TIER[pk], paid, src, coupon, base, now()).run();
  if (src) await setSaleSrc(env, saleId, src).catch(() => {});
  const byKey = /^[\w-]{16,64}$/.test(md.lead_id || '') ? await env.DB.prepare("UPDATE challenge_leads SET status='paid', payment=?, paid_at=? WHERE lead_key=? AND status!='paid'").bind(clip(p.id, 64), now(), md.lead_id).run().then(r => r.meta && r.meta.changes).catch(() => 0) : 0;
  if (!byKey && email) await env.DB.prepare("UPDATE challenge_leads SET status='paid', payment=?, paid_at=? WHERE lower(email)=? AND status!='paid'").bind(clip(p.id, 64), now(), email).run().catch(() => {});
  // GHL: the lead's own contact (it may differ from the Whop e-mail contact) gets the paid tags; both contacts lose the two lead tags; «كود-مجموعات» when a coupon applied
  if (r === 'new' && !(lead && lead.test)) ctx.waitUntil(paidLeadTags(env, saleId, lead, pk, !!coupon || !!(lead && lead.grp)).catch(() => {}));
  if (r === 'new') {
    if (telegram) { const u = p.user || {}; ctx.waitUntil(telegram(env, `🎟️ تذكرة تحدي جديدة (Whop): ${{ challenge_basic: 'الأساسية', challenge_full: 'VIP', challenge_up: 'ترقية' }[pk]} · ${paid}$\n${[u.name || u.username, u.email].filter(Boolean).join(' · ')}\nالمصدر: ${src || 'مباشر'}${coupon ? ' · كوبون' : ''}${pk === 'challenge_up' && !base ? '\n⚠️ ترقية بدون تذكرة أساسية مسجلة' : ''}`)); }
    // Meta Purchase from the server: same event_id (the sale id) as the /challenge/thanks pixel, so Meta counts it once
    if (env.META_CAPI_TOKEN && env.META_PIXEL_ID && paid > 0) ctx.waitUntil(capi(env, saleId, paid, email, (p.user || {}).phone, pk));
  }
  return new Response('ok');
}
async function sha(v) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(v).trim().toLowerCase())); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
async function capi(env, id, value, email, phone, pk) {
  try {
    const body = JSON.stringify({ data: [{ event_name: 'Purchase', event_time: Math.floor(now() / 1000), event_id: id, action_source: 'website', event_source_url: (env.PAGE_URL || 'https://live.bahaasbaaneh.com/') + 'challenge',
      user_data: { em: email ? [await sha(email)] : undefined, ph: phone ? [await sha(String(phone).replace(/\D/g, ''))] : undefined }, custom_data: { value, currency: 'USD', content_name: pk } }] });
    await fetch(`https://graph.facebook.com/v21.0/${env.META_PIXEL_ID}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    if (env.META_PIXEL_ID_2 && env.META_CAPI_TOKEN_2) await fetch(`https://graph.facebook.com/v21.0/${env.META_PIXEL_ID_2}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN_2)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
  } catch {}
}

// ---------- /admin/sales/challenge: per channel visits · clicks · tickets · money (amounts for the owner only) ----------
const LBL = { groups: 'جروبات الواتساب', 'groups-code': 'كود خصم الأعضاء (GROUP20)', tg: 'تلغرام (المشترين القدام)', fb: 'فيسبوك (بدون إعلان)', ig: 'إنستغرام', ads: 'الإعلانات', direct: 'مباشر / غير ذلك' };
const chan = s => (LBL[s] ? s : 'direct');
export async function challengeStats(env, user, url, demo) {
  const money = user && user.role === 'admin'; // staff without money rights see counts only
  const test = isPreview(url) ? 1 : 0;
  let ev = [], sl = [];
  if (demo) {
    const d = { groups: [900, 220, 31, 9, 4], tg: [300, 80, 12, 6, 2], fb: [500, 60, 7, 3, 0], ig: [200, 20, 2, 1, 0], ads: [2400, 260, 18, 11, 1], direct: [150, 12, 2, 1, 0] };
    for (const [k, v] of Object.entries(d)) { ev.push({ src: k, v: v[0], clicks: v[1] }); for (let i = 0; i < v[2]; i++) sl.push({ src: k, tier: 'basic', paid_usd: GRP.includes(k) ? 27 : 47, refunded_usd: i === 0 && k === 'ads' ? 47 : 0, coupon: GRP.includes(k) ? 'X' : null }); for (let i = 0; i < v[3]; i++) sl.push({ src: k, tier: 'full', paid_usd: 67, refunded_usd: 0 }); for (let i = 0; i < v[4]; i++) sl.push({ src: k, tier: 'upgrade', paid_usd: GRP.includes(k) ? 40 : 20, refunded_usd: 0 }); }
  } else {
    await chSchema(env); await salesSchema(env);
    ev = (await env.DB.prepare("SELECT src, COUNT(DISTINCT CASE WHEN ev='page_view' THEN vid END) v, SUM(CASE WHEN ev='checkout_click' THEN 1 ELSE 0 END) clicks FROM challenge_events WHERE test=? GROUP BY src").bind(test).all()).results || [];
    sl = (await env.DB.prepare("SELECT x.src, x.tier, x.paid_usd, x.refunded_usd, x.coupon, x.email, x.created_at FROM challenge_sales x JOIN sales s ON s.id=x.sale_id WHERE s.status='confirmed' ORDER BY x.created_at DESC").all()).results || [];
  }
  const rows = Object.fromEntries(Object.keys(LBL).map(k => [k, { v: 0, clicks: 0, basic: 0, full: 0, upgrade: 0, rev: 0, ref: 0, refN: 0 }]));
  for (const e of ev) { const o = rows[chan(e.src)]; o.v += +e.v || 0; o.clicks += +e.clicks || 0; }
  for (const s of sl) { const o = rows[chan(s.src)]; o[s.tier] = (o[s.tier] || 0) + 1; o.rev += +s.paid_usd || 0; if (+s.refunded_usd > 0) { o.ref += +s.refunded_usd; o.refN++; } }
  const tot = { v: 0, clicks: 0, basic: 0, full: 0, upgrade: 0, rev: 0, ref: 0, refN: 0 };
  for (const o of Object.values(rows)) for (const k in tot) tot[k] += o[k];
  const usd = n => '$' + (Math.round(n * 100) / 100).toLocaleString('en-US');
  const cell = (b, l) => `<div class="n"><b>${b}</b><span>${l}</span></div>`;
  const card = (label, o, cls = '') => `<div class="r ${cls}"><h2>${label}</h2>${cell(o.v, 'زيارات')}${cell(o.clicks, 'ضغطات حجز')}${cell(o.basic, 'عادية')}${cell(o.full, 'VIP')}${cell(o.upgrade, 'ترقيات')}${cell(o.refN, 'استرجاع')}${money ? cell(usd(o.rev), 'المدفوع') + cell(usd(o.ref), 'المسترجع') + cell(usd(o.rev - o.ref), 'الصافي') : ''}</div>`;
  const list = Object.keys(LBL).filter(k => Object.values(rows[k]).some(Boolean) || k !== 'direct').map(k => card(LBL[k], rows[k])).join('');
  // paid per e-mail (the later package = $497 minus this), owner only
  let buyers = '';
  if (money && !demo) {
    const per = {}; for (const s of sl) { if (!s.email) continue; const o = per[s.email] = per[s.email] || { paid: 0, tiers: [] }; o.paid += (+s.paid_usd || 0) - (+s.refunded_usd || 0); o.tiers.push(s.tier); }
    const tr = Object.entries(per).map(([e, o]) => `<tr><td dir="ltr">${esc(e)}</td><td>${esc(o.tiers.map(t => ({ basic: 'عادية', full: 'VIP', upgrade: 'ترقية' }[t])).join(' + '))}</td><td dir="ltr">${usd(o.paid)}</td><td dir="ltr">${usd(Math.max(0, 497 - o.paid))}</td></tr>`).join('');
    buyers = `<h2 class="h">المدفوع لكل إيميل</h2><div class="tw"><table><thead><tr><th>الإيميل</th><th>التذاكر</th><th>دفع</th><th>الباكيج بعدها (497$ ناقص المدفوع)</th></tr></thead><tbody>${tr || '<tr><td colspan="4">لسا ما في مبيعات</td></tr>'}</tbody></table></div>`;
  }
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>التحدي · الأرقام</title>
<style>body{margin:0;background:#0B1220;color:#E8EEF7;font:16px/1.5 system-ui,Tahoma,sans-serif;padding:16px}h1{font-size:20px;margin:0 0 4px}.sub{color:#9AA8BD;margin:0 0 14px;font-size:14px}.demo{background:#3b2a05;color:#F4B740;padding:8px;border-radius:10px;margin:0 0 12px;font-size:13px}.demo a{color:#F4B740}
.r{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;background:#121B30;border-radius:14px;padding:12px;margin:0 0 10px;max-width:640px}.r h2{grid-column:1/-1;margin:0;font-size:17px}.n{background:#0E1628;border-radius:10px;padding:10px 6px;text-align:center}.n b{display:block;font-size:22px;direction:ltr}.n span{font-size:12.5px;color:#9AA8BD}.r.t{background:#1B2B52}.r.t .n{background:#14234A}
.h{font-size:17px;margin:22px 0 10px}.tw{overflow-x:auto;max-width:900px}table{border-collapse:collapse;width:100%;min-width:560px}th,td{padding:9px 8px;border-bottom:1px solid #1E2A44;text-align:right}th{color:#9AA8BD;font-weight:600;font-size:13px}a{color:#7FD0FF}</style></head><body>
${demo ? `<div class="demo">أرقام مثال (معاينة) · جرّب كـ: <a href="?demo=1&as=admin">مدير</a> · <a href="?demo=1&as=izz">عز</a></div>` : ''}
<h1>تحدي الصفحة الدولارية · من وين الزيارات والتذاكر${test ? ' (معاينة)' : ''}</h1><p class="sub">الضغطات = ضغطات أزرار الحجز. الاسترجاع بيظهر لما Whop يبعت إشعار الاسترجاع.${money ? '' : ' المبالغ بتظهر للمدير بس.'}</p>
${list}${card('المجموع', tot, 't')}${buyers}<p class="sub" style="margin-top:16px"><a href="/admin/sales">رجوع</a></p></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

// ---------- the offer as data (switch days / recordings / bullets here, the page is rendered from it) ----------
// Structure confirmed by bahaa 2026-11-23 (option B): days 1–2 for everyone, day 3 VIP only; recordings only in VIP.
export const OFFER = {
  topDates: '14–15 ديسمبر + يوم VIP 16',
  heroBadge: 'يومين للكل + يوم VIP',
  heroDates: [['الاثنين 14 + الثلاثاء 15 ديسمبر', 'لكل المشتركين', ''], ['الأربعاء 16 ديسمبر', 'يوم VIP خاص', 'vip'], ['6–8 مساءً بتوقيت مكة', 'أونلاين على زوم', '']],
  heroTrust: ['يومين لايف تطبيق', 'يوم VIP خاص 16 ديسمبر', '200 فيديو على الماكينة'],
  snapLine: 'العادية {basic} · VIP {full} · دفعة وحدة',
  progTitle: 'يومين للكل <span class="hl">+ يوم VIP خاص</span>',
  ticketSummary: 'العادية لليومين والتطبيق، وVIP للتحدي كامل. الفرق بالتفصيل بجدول المقارنة تحت.',
  objTime: 'ساعتين باليوم ليومين بس، من 6 لـ8 المسا.',
  stepAttend: 'بتجهّز حسابك على الماكينة، وبتحضر 14 و15 ديسمبر على زوم. ومع VIP كمان 16 ديسمبر.',
  faqDiff: 'الفرق كامل موجود بجدول المقارنة تحت التذاكر. باختصار: العادية لليومين والتطبيق، وVIP للتحدي كامل.',
  faqRec: 'مع VIP: كل التسجيلات معك مدى الحياة. بالعادية: تسجيل الجلسات معك 7 أيام.',
  day3Name: 'يوم VIP',
  faqDay3: 'الأربعاء 16 ديسمبر من 6 لـ8 مساءً بتوقيت مكة، لحاملي VIP بس: أسئلة مباشرة، ومراجعة حية لصفحات وأفكار المشتركين باستخدام نظام الذكاء الاصطناعي.',
  faqAttend: 'أونلاين على زوم، من الموبايل أو اللابتوب: الاثنين 14 والثلاثاء 15 ديسمبر من 6 لـ8 مساءً بتوقيت مكة. ويوم VIP الأربعاء 16 ديسمبر بنفس الوقت.',
  finalLine: 'الاثنين 14 والثلاثاء 15 ديسمبر للكل، والأربعاء 16 يوم VIP. من 6 لـ8 مساءً بتوقيت مكة، على زوم.',
  days: [
    { tag: 'اليوم 1', date: 'الاثنين 14 ديسمبر', who: 'لكل المشتركين', img: '/assets/tpl/g-niche.webp', alt: 'موبايلين عليهم أمثلة فيديوهات لصفحة أجنبية', title: 'مجالك وجمهورك وأول فيديو',
      items: ['اختيار المجال والجمهور', 'تحليل صفحات ناجحة', 'أفكار أسبوع كامل مع الهوك والكابشن', 'قالب الماكينة الجاهز'],
      out: '<b>بنهاية اليوم الأول بيكون معك:</b> مجال واضح + أفكار أسبوع + أول فيديو كواجب.' },
    { tag: 'اليوم 2', date: 'الثلاثاء 15 ديسمبر', who: 'لكل المشتركين', img: '/assets/tpl/g-machine.webp', alt: 'موبايلين عليهم فيديوهات من الماكينة', title: 'تحسين ونشر وقراءة الأرقام',
      items: ['تحسينات مباشرة على فيديوهات المشتركين', 'إنتاج ومراجعة فيديوهات أكثر', 'خطة النشر وكيف تقرأ الأرقام', 'بالآخر: عرض اختياري منفصل للباكيج'],
      out: '<b>بنهاية اليوم الثاني بيكون معك:</b> فيديوهات راجعناها مع بعض + خطة أول أسبوع + طريقة تقرأ فيها أرقامك.' },
    { tag: 'اليوم 3', date: 'الأربعاء 16 ديسمبر', who: 'يوم VIP خاص', vip: true, img: '/assets/tpl/g-sessions.webp', alt: 'أيقونة جلسة فيديو مباشرة', title: 'أسئلة مباشرة ومراجعة صفحاتكم',
      items: ['جلسة أسئلة مباشرة مع بهاء', 'مراجعة حية لصفحات وأفكار المشتركين', 'تطبيق مباشر بنظام Claude وChatGPT'],
      out: '<b>بنهاية اليوم الثالث بيكون معك:</b> ملاحظات على صفحتك وأفكارك، وطريقة تكمّل فيها لحالك.' },
  ],
  tiers: {
    basic: { name: 'التذكرة العادية', note: 'لليومين والتطبيق المباشر',
      items: [['يومين لايف على زوم: 14 و15 ديسمبر'], ['ماكينة المحتوى الأجنبي: 200 فيديو جاهزين'], ['قالب الماكينة الجاهز لأول فيديو'], ['ملف 20 مجال مع طريقة الاختيار'], ['تسجيل الجلسات معك 7 أيام']], notIn: ['يوم VIP الأربعاء 16 ديسمبر', 'التسجيلات مدى الحياة', 'نظام ربط صفحتك بـClaude وChatGPT'] },
    full: { name: 'تذكرة VIP', note: 'التحدي كامل، مع الأدوات والتسجيلات', ribbon: 'موصى بها',
      items: [['يومين لايف على زوم: 14 و15 ديسمبر'], ['اليوم الثالث: يوم VIP خاص 16 ديسمبر', '+'], ['التسجيلات معك مدى الحياة', '+'], ['نظام ربط صفحتك بـClaude وChatGPT مع شرح الإعداد', '+'], ['مثال حي على صفحة حقيقية', '+'], ['ملف 100 مجال بدل 20', '+'], ['قالب الماكينة الجاهز'], ['200 فيديو على ماكينة المحتوى الأجنبي']], small: 'ربط Claude وChatGPT بدّه لابتوب.' },
  },
  compare: [['يومين لايف 14 و15 ديسمبر', 1, 1], ['ماكينة المحتوى الأجنبي + 200 فيديو', 1, 1], ['قالب الماكينة الجاهز', 1, 1], ['ملف المجالات', '20', '100'], ['التسجيلات', '7 أيام', 'مدى الحياة'], ['يوم VIP الأربعاء 16 ديسمبر', 0, 1], ['ربط Claude وChatGPT مع شرح الإعداد', 0, 1], ['مثال حي على صفحة حقيقية', 0, 1]],
};

// variant «shared»: 3 sessions for everyone, recordings in both tickets, VIP adds the Claude/ChatGPT system (bahaa's message 2026-11-23 20:28)
export const OFFER_SHARED = {
  ...OFFER,
  topDates: '14–16 ديسمبر',
  heroBadge: '3 جلسات تطبيق',
  heroDates: [['الاثنين 14 + الثلاثاء 15 ديسمبر', 'تعليم وتطبيق', ''], ['الأربعاء 16 ديسمبر', 'جلسة الانطلاقة والأسئلة', ''], ['6–8 مساءً بتوقيت مكة', 'أونلاين على زوم', '']],
  heroTrust: ['3 جلسات لايف', 'التسجيلات 90 يوم بالتذكرتين', '200 فيديو على الماكينة'],
  snapLine: 'العادية {basic} · VIP {full}: نفس الجلسات والتسجيلات، وفوقها نظام Claude وChatGPT',
  progTitle: '3 جلسات، <span class="hl">وكل جلسة إلها نتيجة</span>',
  ticketSummary: 'العادية فيها الجلسات الثلاث والتسجيلات. VIP بتضيف نظام ربط صفحتك بـClaude وChatGPT.',
  objTime: 'ساعتين بالجلسة، والتسجيلات معك 90 يوم بالتذكرتين إذا فاتك إشي.',
  stepAttend: 'بتجهّز حسابك على الماكينة، وبتحضر الجلسات 14 و15 و16 ديسمبر على زوم.',
  faqDiff: 'العادية فيها الجلسات الثلاث، التسجيلات 90 يوم، قالب الماكينة، 200 فيديو على الماكينة، وملف 20 مجال. VIP فيها كل هاد، وفوقه نظام ربط صفحتك بـClaude وChatGPT مع شرح الإعداد ومثال حي.',
  faqRec: 'إيه، التسجيلات معك 90 يوم بالتذكرتين.',
  day3Name: 'جلسة الانطلاقة (اليوم الثالث)',
  faqDay3: 'الأربعاء 16 ديسمبر، 60–90 دقيقة لكل المشتركين: الفرق بين إنك تبلّش بصفحتك أو بصفحة جاهزة، حالة حقيقية، شرح التسليم والدعم، وأسئلتكم.',
  faqAttend: 'أونلاين على زوم، من الموبايل أو اللابتوب: الاثنين 14 والثلاثاء 15 والأربعاء 16 ديسمبر، من 6 مساءً بتوقيت مكة.',
  finalLine: 'الاثنين 14 والثلاثاء 15 والأربعاء 16 ديسمبر، من 6 مساءً بتوقيت مكة، على زوم.',
  days: [
    OFFER.days[0],
    { ...OFFER.days[1], items: ['تحسينات مباشرة على أمثلة مختارة', 'إنتاج ومراجعة فيديوهات أكثر', 'خطة النشر وكيف تقرأ الأرقام', 'بالآخر: شرح الباكيج الاختياري وسعره'] },
    { tag: 'اليوم 3', date: 'الأربعاء 16 ديسمبر', who: 'لكل المشتركين', img: '/assets/tpl/g-sessions.webp', title: 'الانطلاقة والأسئلة (60–90 دقيقة)',
      items: ['تبلّش بصفحتك ولا بصفحة جاهزة؟ الفرق بينهم', 'عرض حالة حقيقية', 'شرح التسليم والدعم', 'أسئلتكم وترددكم'],
      out: '<b>بنهاية الجلسة الثالثة بتعرف:</b> شو خطوتك الجاية، وإذا الباكيج بيناسبك ولا لا.' },
  ],
  tiers: {
    basic: { name: 'التذكرة العادية', note: 'الجلسات الثلاث والتسجيلات',
      items: [['3 جلسات لايف على زوم: 14 و15 و16 ديسمبر'], ['التسجيلات لمدة 90 يوم'], ['قالب الماكينة الجاهز'], ['200 فيديو على ماكينة المحتوى الأجنبي'], ['ملف 20 مجال مع طريقة الاختيار'], ['نظام Claude وChatGPT', 'x']] },
    full: { name: 'تذكرة VIP', note: 'كل العادية + نظام الذكاء الاصطناعي', ribbon: 'موصى بها',
      items: [['3 جلسات لايف على زوم: 14 و15 و16 ديسمبر'], ['التسجيلات لمدة 90 يوم'], ['نظام ربط صفحتك بـClaude لتحليلها وتحليل أرقامها', '+'], ['ربط ChatGPT للأفكار والمحتوى', '+'], ['شرح الإعداد خطوة بخطوة ومثال حي', '+'], ['قالب الماكينة الجاهز'], ['200 فيديو على ماكينة المحتوى الأجنبي'], ['ملف 20 مجال مع طريقة الاختيار']] },
  },
  compare: [['3 جلسات لايف 14–16 ديسمبر', 1, 1], ['التسجيلات 90 يوم', 1, 1], ['200 فيديو على الماكينة', 1, 1], ['ملف 20 مجال', 1, 1], ['ربط Claude لتحليل الصفحة', 0, 1], ['ربط ChatGPT للأفكار والمحتوى', 0, 1], ['شرح الإعداد ومثال حي', 0, 1]],
};
export const OFFERS = { vipday: OFFER, shared: OFFER_SHARED };
const CREATORS = [['642697d3-4440-4688-996c-3c0431daa5e7', 'أمير كركار', 'cr-amir.webp'], ['188b7b49-8a8c-40e6-89a9-ddd84e8b6393', 'محمود رجب', 'cr-mahmoud.webp'], ['a18e4e6a-3260-4db1-8d35-0d14456cea65', 'ناظم الشرمان', 'cr-nazem.webp'], ['853d2930-6425-431f-965e-3127014e89ff', 'اسلام فهمي', 'cr-islam.webp'], ['62bc5221-c845-4efa-8b23-56c16497cc0f', 'حيسو العورتاني', 'cr-haisou.webp'], ['d48f8944-1d86-4a68-b469-f4ada1feb73d', 'نور البشير', 'cr-nour.webp'], ['9eda78dd-da1f-4ba3-8374-7b1678d9d233', 'فاروق مناع', 'cr-farouk.webp']];
const CDN = 'https://vz-4e1ca513-c03.b-cdn.net/';
// fills the page template: {{key}} texts, <!--DAYS-->, <!--TIX-->, <!--CMP-->, <!--CREATORS-->
export function renderPage(tpl, o, price) {
  const pb = price.basic + '$', pf = price.full + '$', x = s => String(s).split('{basic}').join(`<bdi class="pb">${pb}</bdi>`).split('{full}').join(`<bdi>${pf}</bdi>`);
  const T = { ...o, heroDates: o.heroDates.map(([a, b, cl]) => `<div class="dt1 ${cl}"><b>${a}</b><span>${b}</span></div>`).join(''), heroTrust: o.heroTrust.map(t => `<li>${t}</li>`).join(''), snapLine: x(o.snapLine) };
  const days = o.days.map(d => `<article class="card day2${d.vip ? ' vip' : ''}"><img src="${d.img}" alt="${d.alt || ''}" width="800" height="600" loading="lazy" decoding="async"><div class="dbody"><div class="dh"><em>${d.tag}</em><span>${d.date}</span></div>${d.vip ? '<span class="vtag">يوم VIP خاص</span>' : `<span class="atag">${d.who}</span>`}<h3>${d.title}</h3><ol>${d.items.map(i => `<li>${i}</li>`).join('')}</ol><div class="out">${d.out}</div></div></article>`).join('');
  const li = ([t, k]) => `<li class="${k === 'x' ? 'x' : k === '+' ? 'plus' : ''}">${t}</li>`;
  const card = (id, t, cls, priceHtml, btn) => `<div class="tk ${cls}" id="tk-${id}">${t.ribbon ? `<span class="rib">${t.ribbon}</span>` : ''}<h3>${t.name}</h3><p class="rec">${t.note}</p><div class="pr"><b>${priceHtml}</b><span>دفعة وحدة</span></div>${id === 'basic' ? '<p class="cpn" hidden id="cpn">خصم أعضاء مجموعاتنا مطبّق: <bdi>20$</bdi></p>' : ''}<ul>${t.items.map(li).join('')}</ul>${t.notIn ? `<p class="notin2">${t.notIn}</p>` : ''}${t.small ? `<p class="notin2">${t.small}</p>` : ''}<div class="go">${btn}</div></div>`;
  const tix = card('basic', o.tiers.basic, 'basic', `<bdi class="pb">${pb}</bdi>`, `<a class="btn dk" id="buyBasic" data-tier="basic" href="/challenge/pay?t=basic"><span>احجز العادية — <bdi class="pb">${pb}</bdi></span></a><a class="loc" data-local="basic" href="/challenge/pay?t=basic&amp;m=local">ادفع محلي (كليك، زين كاش، بال باي…)</a>`)
    + card('full', o.tiers.full, 'pro', `<bdi>${pf}</bdi>`, `<a class="btn" id="buyFull" data-tier="full" href="/challenge/pay?t=full"><span>احجز VIP — <bdi>${pf}</bdi></span></a><a class="loc" data-local="full" href="/challenge/pay?t=full&amp;m=local">ادفع محلي (كليك، زين كاش، بال باي…)</a>`);
  const v = c => c === 1 ? '<i class="ok">✓</i>' : c === 0 ? '<i class="no">✕</i>' : `<i class="tx">${c}</i>`;
  const cmp = `<div class="cr h"><span></span><b>العادية</b><b class="v">VIP</b></div>` + o.compare.map(([l, a, b]) => `<div class="cr"><span>${l}</span>${v(a)}${v(b)}</div>`).join('');
  const creators = CREATORS.map(([g, n, img]) => `<button class="crv" type="button" data-v="${CDN}${g}/play_720p.mp4" aria-label="شغّل فيديو ${n}"><img src="/assets/${img}" alt="صورة من فيديو ${n}" loading="lazy" decoding="async"><span class="pl"></span><b>${n}<small>صانع محتوى</small></b></button>`).join('');
  T.faqPkg = price.grp ? 'اللي دفعته بالتحدي بينخصم من سعر الباكيج (497$): اللي دفع 27$ بيدفع 470$، واللي دفع 67$ بيدفع 430$.' : 'اللي دفعته بالتحدي بينخصم من سعر الباكيج (497$): اللي دفع 47$ بيدفع 450$، واللي دفع 67$ بيدفع 430$.';
  if (!price.preview) tpl = tpl.replace(/<!--PV-->[\s\S]*?<!--\/PV-->/g, '');
  let h = tpl.split('<!--DAYS-->').join(days).split('<!--TIX-->').join(tix).split('<!--CMP-->').join(cmp).split('<!--CREATORS-->').join(creators);
  h = h.replace(/\{\{(\w+)\}\}/g, (m, k) => (T[k] != null ? T[k] : m));
  return h;
}
