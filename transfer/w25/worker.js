// BS Academy live page: serves the page, counts every step of the funnel, saves leads first and delivers them
// to GoHighLevel + Meta CAPI with retries, and watches its own health (Telegram alerts + /admin dashboard).
import PAGE from '../page/index.html';
import LEARN from '../page/learn.html'; // ads-only clean page (no earnings/prices), served at /learn
import TICKET from '../page/t.html'; // DM-only $37 live-course ticket (bahaa 11 Dec), served at /t, not linked anywhere public
import { DM_TICKET_PLAN } from './challenge.js';
import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { renderAdmin } from './admin.js';
import { waCron, waRun, waWebhook, waAdminHtml } from './wa.js';
import { offerRoutes } from './offer.js';
import { boardRoutes, adminPurchase, purchasesAdminHtml } from './board.js';
import { salesRoutes, salesCron } from './sales.js';
import { challengeRoutes, challengeCron } from './challenge.js';

const BOT_RE = /bot|crawl|spider|facebookexternalhit|facebookcatalog|meta-externalagent|slurp|preview|headless|lighthouse|pingdom|uptime/i;
const STAGES = ['js', 'ready', 'form_seen', 'form_start', 'submit', 'lead', 'step2', 'confirm', 'wa'];
const now = () => Date.now();
// new WhatsApp group round for the free live of Sat 12 Dec 2026: older wa_assign rows (5 Nov live) are not counted
const WA_ROUND = Date.parse('2026-12-05T18:55:00Z'); // new groups from bahaa 5 Dec
const SY_GROUP_IDX = 99; // group 2 = Syria group (free live 12 Dec)
const dayOf = ts => new Date(ts + 3 * 3600e3).toISOString().slice(0, 10); // Makkah day
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const clip = (v, n = 300) => (v == null ? null : String(v).slice(0, n));
const cookie = (req, n) => ((req.headers.get('cookie') || '').match('(^|; )' + n + '=([^;]*)') || [])[2] || '';
const newId = () => crypto.randomUUID();

function client(req) {
  const ua = req.headers.get('user-agent') || '';
  const inapp = /Instagram/i.test(ua) ? 'instagram' : /FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(ua) ? 'facebook' : /Messenger/i.test(ua) ? 'messenger' : /WhatsApp/i.test(ua) ? 'whatsapp' : /TikTok|musical_ly/i.test(ua) ? 'tiktok' : '';
  const os = /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) ? 'ios' : /Windows/i.test(ua) ? 'windows' : /Mac OS/i.test(ua) ? 'mac' : 'other';
  const device = /Mobi|iPhone|Android/i.test(ua) ? 'mobile' : /iPad|Tablet/i.test(ua) ? 'tablet' : 'desktop';
  const cf = req.cf || {};
  return { ua, inapp, os, device, country: cf.country || '', city: cf.city || '', asn: cf.asOrganization || String(cf.asn || ''), ip: req.headers.get('cf-connecting-ip') || '' };
}

// ---------- the page: count the hit on the server, then hand the visitor an id ----------
async function servePage(req, env, page = PAGE) {
  const url = new URL(req.url), c = client(req), t = now();
  const purpose = (req.headers.get('sec-purpose') || req.headers.get('purpose') || req.headers.get('x-purpose') || req.headers.get('x-moz') || '').toLowerCase();
  const prefetch = /prefetch|preview|prerender/.test(purpose) ? 1 : 0;
  const bot = BOT_RE.test(c.ua) ? 1 : 0;
  let vid = cookie(req, 'bs_vid');
  if (!/^[\w-]{8,64}$/.test(vid)) vid = newId();
  const q = k => clip(url.searchParams.get(k), 200);
  await env.DB.prepare(`INSERT INTO visits (vid,hit_ts,day,bot,prefetch,inapp,device,os,country,city,asn,utm_source,utm_medium,utm_campaign,utm_content,utm_term,fbclid,referrer,ua)
    VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19)
    ON CONFLICT(vid) DO UPDATE SET hits=hits+1, prefetch=MIN(prefetch,?5),
      utm_campaign=COALESCE(?14,utm_campaign), utm_content=COALESCE(?15,utm_content), fbclid=COALESCE(?17,fbclid)`)
    .bind(vid, t, dayOf(t), bot, prefetch, c.inapp, c.device, c.os, c.country, c.city, clip(c.asn, 80), q('utm_source'), q('utm_medium'), q('utm_campaign'), q('utm_content'), q('utm_term'), q('fbclid'), clip(req.headers.get('referer'), 300), clip(c.ua, 400))
    .run().catch(e => console.log('hit insert failed', e));
  const cfg = { vid, start: env.EVENT_START, minutes: +env.EVENT_MINUTES || 90, wa: '/go/wa', confirm: env.WHATSAPP_CONFIRM_NUMBER ? '/go/confirm' : '', booking: env.WHATSAPP_BOOKING_URL || '', pixel: env.META_PIXEL_ID || '', pixel2: env.META_PIXEL_ID_2 || '', t0: t, geo: (req.cf && req.cf.country) || '' };
  const boot = `<script>window.__CFG=${JSON.stringify(cfg).replace(/</g, '\\u003c')};window.__GEO__=window.__CFG.geo</script>`;
  return new Response(page.replace('<!--BOOT-->', boot), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': `bs_vid=${vid}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`, 'x-robots-tag': 'noindex' },
  });
}

// ---------- beacons: one batched UPDATE per beacon ----------
async function track(req, env) {
  let b; try { b = JSON.parse(await req.text()); } catch { return new Response(null, { status: 204 }); }
  const vid = String(b.vid || '').slice(0, 64); if (!/^[\w-]{8,64}$/.test(vid)) return new Response(null, { status: 204 });
  const ev = b.ev || {}, m = b.m || {}, c = client(req), t = now();
  const ts = k => (ev[k] ? t : null);
  const n = v => (Number.isFinite(+v) && v !== null && v !== '' ? Math.round(+v) : null);
  await env.DB.prepare(`INSERT INTO visits (vid,hit_ts,day,inapp,device,os,country,ua,js_ts,ready_ts,form_seen_ts,form_start_ts,submit_ts,step2_ts,
      ttfb,fcp,lcp,load_ms,max_scroll,time_ms,errors,field_errors,conn,vw,hits)
    VALUES (?1,NULL,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,0)
    ON CONFLICT(vid) DO UPDATE SET
      js_ts=COALESCE(js_ts,?8), ready_ts=COALESCE(ready_ts,?9), form_seen_ts=COALESCE(form_seen_ts,?10), form_start_ts=COALESCE(form_start_ts,?11),
      submit_ts=COALESCE(submit_ts,?12), step2_ts=COALESCE(step2_ts,?13),
      ttfb=COALESCE(ttfb,?14), fcp=COALESCE(fcp,?15), lcp=MAX(COALESCE(lcp,0),COALESCE(?16,0)), load_ms=COALESCE(load_ms,?17),
      max_scroll=MAX(COALESCE(max_scroll,0),COALESCE(?18,0)), time_ms=MAX(COALESCE(time_ms,0),COALESCE(?19,0)),
      errors=errors+COALESCE(?20,0), field_errors=field_errors+COALESCE(?21,0), conn=COALESCE(conn,?22), vw=COALESCE(vw,?23)`)
    .bind(vid, dayOf(t), c.inapp, c.device, c.os, c.country, clip(c.ua, 400), ts('js'), ts('ready'), ts('form_seen'), ts('form_start'), ts('submit'), ts('step2'),
      n(m.ttfb), n(m.fcp), n(m.lcp), n(m.load), n(m.scroll), n(m.time), n((b.issues || []).filter(i => i.k === 'js_error').length), n((b.issues || []).filter(i => i.k === 'field_error').length), clip(m.conn, 20), n(m.vw))
    .run();
  const iss = (b.issues || []).slice(0, 10);
  if (iss.length) await env.DB.batch(iss.map(i => env.DB.prepare('INSERT INTO issues (ts,vid,kind,detail,inapp,device) VALUES (?,?,?,?,?,?)').bind(t, vid, clip(i.k, 30), clip(i.d, 500), c.inapp, c.device)));
  const md = (b.md || []).slice(0, 40).filter(x => x && x.i && x.e);
  if (md.length) await env.DB.batch(md.map(x => env.DB.prepare('INSERT INTO media (ts,vid,item,ev,val,inapp,device,os,country) VALUES (?,?,?,?,?,?,?,?,?)').bind(t, vid, clip(x.i, x.e === 'seen_list' ? 400 : 40), clip(x.e, 16), n(x.v), c.inapp, c.device, c.os, c.country)));
  return new Response(null, { status: 204 });
}

// common typos in big mail providers (gmil.com, gmail.con, hotmial.com …) fixed before saving, so the welcome email does not bounce
const fixEmail = e => { const m = /^([^@\s]+)@([^@\s]+)$/.exec(e); if (!m) return e; let [, user, dom] = m;
  const base = dom.split('.')[0], tld = dom.slice(base.length + 1);
  const known = [['gmail', /^(gmial|gmaill|gmeil|gimal|gamil|mgail|gmai|gmal|gnail|gmil|gmail)$/], ['hotmail', /^(hotmial|hotmal|hotmil|hotmai|hotmaill|hotamil|hotmail)$/], ['yahoo', /^(yaho|yahho|yhoo|yahooo|yahoo)$/], ['outlook', /^(outlok|outllok|outook|outlool|outlook)$/], ['icloud', /^(iclod|icoud|iclould|icloud)$/], ['ymail', /^(ymial|ymal|ymail)$/]];
  const k = known.find(([, re]) => re.test(base));
  if (k && (/^c/.test(tld) || tld === 'om' || tld === '')) dom = k[0] + '.com';
  return user + '@' + dom; };
// ---------- leads: save first, answer, then deliver in the background ----------
async function lead(req, env, ctx) {
  let p; try { p = await req.json(); } catch { return json({ ok: false, error: 'bad_json' }, 400); }
  const c = client(req), t = now();
  const id = /^[\w-]{8,64}$/.test(p.id || '') ? p.id : newId();
  // strip invisible direction/zero-width marks (pasted from WhatsApp or RTL keyboards) so GHL doesn't reject the email
  const hidden = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
  // the phone number is checked here with libphonenumber: impossible numbers are refused, unusual-but-possible ones are kept (phone_valid=0)
  const pn = parsePhoneNumberFromString('+' + String(p.phone || '').replace(hidden, '').replace(/\D/g, ''));
  if (!pn || !pn.isPossible()) {
    await env.DB.prepare('INSERT INTO issues (ts,vid,kind,detail,inapp,device) VALUES (?,?,?,?,?,?)').bind(t, clip(p.vid, 64), 'lead_rejected', clip(JSON.stringify({ phone: p.phone, country: p.country }), 300), c.inapp, c.device).run();
    return json({ ok: false, error: 'invalid_phone', message: 'اكتب رقم الواتساب صح، بدون رمز الدولة' }, 400);
  }
  const phone = pn.number, country = pn.country || clip(p.country, 2), phoneValid = pn.isValid() ? 1 : 0;
  const email = fixEmail(String(p.email || '').replace(hidden, '').trim().toLowerCase()) || null;
  const name = String(p.name || '').trim().slice(0, 80);
  if (name.length < 2 || phone.length < 9 || phone.length > 16) {
    await env.DB.prepare('INSERT INTO issues (ts,vid,kind,detail,inapp,device) VALUES (?,?,?,?,?,?)').bind(t, clip(p.vid, 64), 'lead_rejected', clip(JSON.stringify({ name, phone }), 300), c.inapp, c.device).run();
    return json({ ok: false, error: 'invalid' }, 422);
  }
  const step = p.step === 2 ? 2 : 1;
  const spam = p.hp ? 'spam' : null; // honeypot field filled
  const dup = await env.DB.prepare('SELECT id FROM leads WHERE phone=? AND id<>? AND created_ts>? LIMIT 1').bind(phone, id, t - 7 * 864e5).first();
  const status = spam || (dup ? 'dup' : 'ok');
  const s = v => clip(v, 200);
  await env.DB.prepare(`INSERT INTO leads (id,vid,created_ts,updated_ts,step,name,phone,country,email,has_page,daily_time,qualified,waitlist,event_start,
      utm_source,utm_medium,utm_campaign,utm_content,utm_term,fbclid,fbc,fbp,ip,ua,geo_country,timezone,status,ghl_status,capi_status,phone_valid)
    VALUES (?1,?2,?3,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25,?26,?27,?28,?29)
    ON CONFLICT(id) DO UPDATE SET updated_ts=?3, step=MAX(step,?4), email=COALESCE(?8,email), has_page=COALESCE(?9,has_page), daily_time=COALESCE(?10,daily_time),
      qualified=COALESCE(?11,qualified), ghl_status=CASE WHEN ?4>step THEN 'pending' ELSE ghl_status END, ghl_tries=CASE WHEN ?4>step THEN 0 ELSE ghl_tries END, phone_valid=?29`)
    .bind(id, s(p.vid), t, step, name, phone, s(country), s(email) || null, s(p.has_page) || null, s(p.daily_time) || null, p.qualified == null ? null : (p.qualified ? 1 : 0), p.waitlist ? 1 : 0, s(p.event_start),
      s(p.utm_source), s(p.utm_medium), s(p.utm_campaign), s(p.utm_content), s(p.utm_term), s(p.fbclid), s(p.fbc), s(p.fbp), c.ip, clip(c.ua, 400), c.country, s(p.timezone),
      status, (env.GHL_WEBHOOK_URL || (env.GHL_TOKEN && env.GHL_LOCATION_ID)) && status !== 'spam' ? 'pending' : 'off', env.META_CAPI_TOKEN && env.META_PIXEL_ID && status === 'ok' ? 'pending' : 'off', phoneValid)
    .run();
  if (p.vid) await env.DB.prepare(`UPDATE visits SET lead_ts=COALESCE(lead_ts,?2)${step === 2 ? ', step2_ts=COALESCE(step2_ts,?2)' : ''} WHERE vid=?1`).bind(String(p.vid).slice(0, 64), t).run();
  ctx.waitUntil(deliver(env, id));
  return json({ ok: true, id, status });
}

// ---------- delivery to GoHighLevel and Meta, retried by the cron ----------
async function sha256(v) {
  if (!v) return undefined;
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(v).trim().toLowerCase()));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function deliver(env, id) {
  const l = await env.DB.prepare('SELECT * FROM leads WHERE id=?').bind(id).first();
  if (!l) return;
  if (l.ghl_status === 'pending' || l.ghl_status === 'failed') {
    try {
      const tags = ['live-registered', `live-${(l.event_start || '').slice(0, 10)}`, l.step === 2 ? 'live-step2' : 'live-step1'];
      if (l.qualified) tags.push('live-qualified'); if (l.waitlist) tags.push('live-waitlist'); if (l.status === 'dup') tags.push('live-repeat');
      if (/^[A-Z]{2}$/.test(l.country || '')) tags.push('country-' + l.country.toLowerCase());
      let r;
      if (env.GHL_TOKEN && env.GHL_LOCATION_ID) {
        // GHL API (Private Integration): upsert the contact by phone/email, then ADD the tags.
        // Tags are not sent with the upsert, because there they replace the contact's existing tags (and drop them out of other automations).
        const headers = { 'content-type': 'application/json', accept: 'application/json', authorization: `Bearer ${env.GHL_TOKEN}`, version: '2021-07-28' };
        r = await fetch('https://services.leadconnectorhq.com/contacts/upsert', { method: 'POST', headers,
          body: JSON.stringify({ locationId: env.GHL_LOCATION_ID, firstName: l.name.split(/\s+/)[0], lastName: l.name.split(/\s+/).slice(1).join(' ') || undefined, name: l.name, phone: l.phone, email: l.email || undefined, country: l.country || undefined,
            source: 'bs-live' + (l.utm_campaign ? ' · ' + l.utm_campaign : '') }) });
        if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
        const cid = ((await r.json()).contact || {}).id;
        if (!cid) throw new Error('upsert returned no contact id');
        r = await fetch(`https://services.leadconnectorhq.com/contacts/${cid}/tags`, { method: 'POST', headers,
          body: JSON.stringify({ tags: [...tags, ...(l.utm_campaign ? ['camp-' + l.utm_campaign.slice(0, 40)] : [])] }) });
      } else r = await fetch(env.GHL_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        lead_id: l.id, first_name: l.name, full_name: l.name, phone: l.phone, email: l.email || '', country: l.country, step: l.step,
        has_page: l.has_page || '', daily_time: l.daily_time || '', qualified: !!l.qualified, waitlist: !!l.waitlist, event_start: l.event_start,
        utm_source: l.utm_source || '', utm_medium: l.utm_medium || '', utm_campaign: l.utm_campaign || '', utm_content: l.utm_content || '', utm_term: l.utm_term || '',
        tags: tags.join(','), source: 'bs-live', created_at: new Date(l.created_ts).toISOString(),
      }) });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
      await env.DB.prepare("UPDATE leads SET ghl_status='sent', ghl_ts=?, ghl_tries=ghl_tries+1, ghl_error=NULL WHERE id=?").bind(now(), id).run();
    } catch (e) {
      await env.DB.prepare("UPDATE leads SET ghl_status='failed', ghl_tries=ghl_tries+1, ghl_error=? WHERE id=?").bind(clip(e.message, 300), id).run();
    }
  }
  if (l.capi_status === 'pending' || l.capi_status === 'failed') {
    try {
      const body = { data: [{
        event_name: 'Lead', event_time: Math.floor(l.created_ts / 1000), event_id: l.id, action_source: 'website',
        event_source_url: env.PAGE_URL || undefined,
        user_data: { ph: [await sha256(l.phone.replace(/\D/g, ''))], fn: [await sha256(l.name.split(/\s+/)[0])], em: l.email ? [await sha256(l.email)] : undefined,
          country: [await sha256((l.country || l.geo_country || '').toLowerCase())], external_id: [await sha256(l.id)],
          fbc: l.fbc || undefined, fbp: l.fbp || undefined, client_ip_address: l.ip || undefined, client_user_agent: l.ua || undefined },
        custom_data: { content_name: 'live-webinar', utm_campaign: l.utm_campaign || undefined },
      }], ...(env.META_TEST_EVENT_CODE ? { test_event_code: env.META_TEST_EVENT_CODE } : {}) };
      const r = await fetch(`https://graph.facebook.com/v21.0/${env.META_PIXEL_ID}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      // same event (same event_id) to the second pixel; never affects the first pixel's status
      if (env.META_PIXEL_ID_2 && env.META_CAPI_TOKEN_2) await fetch(`https://graph.facebook.com/v21.0/${env.META_PIXEL_ID_2}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN_2)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
      if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
      await env.DB.prepare("UPDATE leads SET capi_status='sent', capi_ts=?, capi_tries=capi_tries+1, capi_error=NULL WHERE id=?").bind(now(), id).run();
    } catch (e) {
      await env.DB.prepare("UPDATE leads SET capi_status='failed', capi_tries=capi_tries+1, capi_error=? WHERE id=?").bind(clip(e.message, 300), id).run();
    }
  }
}

// ---------- health: the same numbers the dashboard shows, checked every 5 minutes ----------
export async function health(env, since) {
  const db = env.DB;
  const f = await db.prepare(`SELECT COUNT(*) hits, COUNT(js_ts) js, COUNT(ready_ts) ready, COUNT(form_seen_ts) form_seen, COUNT(form_start_ts) form_start,
      COUNT(submit_ts) submit, COUNT(lead_ts) lead, SUM(errors) errors FROM visits WHERE hit_ts>=? AND bot=0 AND prefetch=0`).bind(since).first();
  const lcps = (await db.prepare('SELECT lcp FROM visits WHERE hit_ts>=? AND lcp>0 AND bot=0').bind(since).all()).results.map(r => r.lcp).sort((a, b) => a - b);
  const p75 = lcps.length ? lcps[Math.floor(lcps.length * 0.75)] : null;
  const stuck = await db.prepare("SELECT COUNT(*) n, MAX(ghl_error) e FROM leads WHERE ghl_status IN ('pending','failed') AND created_ts<?").bind(now() - 10 * 6e4).first();
  const capi = await db.prepare("SELECT COUNT(*) n, MAX(capi_error) e FROM leads WHERE capi_status='failed' AND created_ts>=?").bind(since).first();
  const fails = await db.prepare("SELECT COUNT(*) n FROM issues WHERE ts>=? AND kind IN ('lead_send_failed','lead_rejected')").bind(since).first();
  const wa = (await db.prepare('SELECT idx, COUNT(*) n FROM wa_assign WHERE ts>=? GROUP BY idx ORDER BY idx').bind(WA_ROUND).all()).results.map(r => ({ group: r.idx + 1, sent: r.n }));
  return { ...f, lcp_p75: p75, ghl_stuck: stuck.n, ghl_error: stuck.e, capi_failed: capi.n, capi_error: capi.e, send_failed: fails.n, wa_groups: wa };
}

async function telegram(env, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, disable_web_page_preview: true }) }).catch(() => {});
}

async function alertOnce(env, key, msg, everyMs = 3 * 3600e3) {
  const a = await env.DB.prepare('SELECT ts FROM alerts WHERE key=?').bind(key).first();
  if (a && now() - a.ts < everyMs) return;
  await env.DB.prepare('INSERT INTO alerts (key,ts,msg) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET ts=excluded.ts, msg=excluded.msg').bind(key, now(), msg).run();
  await telegram(env, '⚠️ صفحة اللايف\n' + msg);
}

async function cron(env, event) {
  // 1. re-send whatever did not arrive (each lead up to 12 times over ~1 hour, then it waits for a manual look)
  const todo = (await env.DB.prepare("SELECT id FROM leads WHERE (ghl_status IN ('pending','failed') AND ghl_tries<12) OR (capi_status IN ('pending','failed') AND capi_tries<12) LIMIT 50").all()).results;
  for (const r of todo) await deliver(env, r.id);
  // 2. WhatsApp templates that are due (does nothing until WA_TOKEN and WA_PHONE_ID are set)
  try { await waCron(env); } catch (e) { console.log('wa cron', e && e.stack); await alertOnce(env, 'wa', 'إرسال الواتساب وقف بسبب خطأ: ' + String(e && e.message).slice(0, 200)); }
  // sales: retry GoHighLevel syncs, move overdue installments
  try { await salesCron(env); } catch (e) { console.log('sales cron', e && e.stack); }
  // /challenge: retry checkout leads that did not reach GoHighLevel
  try { await challengeCron(env); } catch (e) { console.log('challenge cron', e && e.stack); }
  // 3. health over the last hour
  const h = await health(env, now() - 3600e3);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  if (h.ghl_stuck > 0) await alertOnce(env, 'ghl', `${h.ghl_stuck} حجز محفوظين بس ما وصلوا GoHighLevel. آخر خطأ: ${h.ghl_error || '—'}`, 3600e3);
  if (h.capi_failed > 0) await alertOnce(env, 'capi', `${h.capi_failed} حجز ما انبعتوا لميتا (CAPI). الخطأ: ${h.capi_error || '—'}`);
  if (h.send_failed >= 3) await alertOnce(env, 'send', `${h.send_failed} محاولة تسجيل فشلت من المتصفح بآخر ساعة. افتح اللوحة وشوف قسم المشاكل.`, 3600e3);
  if (h.hits >= 40 && pct(h.js, h.hits) < 60) await alertOnce(env, 'load', `بس ${pct(h.js, h.hits)}% من الزيارات بآخر ساعة وصلوا لتحميل الصفحة (${h.js} من ${h.hits}). في بطء أو مشكلة تحميل.`);
  if (h.js >= 40 && (h.errors || 0) / h.js > 0.05) await alertOnce(env, 'jserr', `أخطاء جافاسكربت عند ${h.errors} زيارة من ${h.js} بآخر ساعة.`);
  if (h.lcp_p75 && h.lcp_p75 > 4000 && h.js >= 30) await alertOnce(env, 'slow', `الصفحة بطيئة: 75% من الزوار بيشوفوها خلال ${(h.lcp_p75 / 1000).toFixed(1)} ثانية (المطلوب أقل من 2.5).`);
  if (h.form_seen >= 80 && h.lead === 0) await alertOnce(env, 'nolead', `${h.form_seen} شخص شافوا الفورم بآخر ساعة وولا حجز. تأكد إنه التسجيل شغّال.`, 2 * 3600e3);
  // 4. daily summary at 09:00 Makkah
  const d = new Date(event.scheduledTime);
  if (d.getUTCHours() === 6 && d.getUTCMinutes() < 5) {
    const y = await health(env, now() - 864e5);
    await telegram(env, `📊 آخر 24 ساعة\nزيارات: ${y.hits}\nالصفحة فتحت: ${y.js} (${pct(y.js, y.hits)}%)\nشافوا الفورم: ${y.form_seen}\nبلّشوا يعبّوا: ${y.form_start}\nحجزوا: ${y.lead} (${pct(y.lead, y.hits)}% من الزيارات)\nسرعة (75%): ${y.lcp_p75 ? (y.lcp_p75 / 1000).toFixed(1) + ' ث' : '—'}`);
  }
}

// Big videos (over the 25 MB asset limit) live in R2 bucket bs-live-media; Range support so phones can seek and start fast.
async function media(req, env, key) {
  if (!/^[\w.-]+$/.test(key)) return new Response('not found', { status: 404 });
  const obj = await env.MEDIA.get(key, { range: req.headers, onlyIf: req.headers });
  if (!obj) return new Response('not found', { status: 404 });
  const h = new Headers({ 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=86400', etag: obj.httpEtag });
  obj.writeHttpMetadata(h);
  if (!('body' in obj)) return new Response(null, { status: 304, headers: h });
  let status = 200;
  if (obj.range && req.headers.has('range')) {
    const off = obj.range.offset ?? (obj.size - obj.range.suffix), len = obj.range.length ?? (obj.size - off);
    h.set('content-range', `bytes ${off}-${off + len - 1}/${obj.size}`); h.set('content-length', len); status = 206;
  } else h.set('content-length', obj.size);
  return new Response(req.method === 'HEAD' ? null : obj.body, { status, headers: h });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), p = url.pathname;
    try {
      if (req.method === 'GET' && (p === '/' || p === '/index.html')) return await servePage(req, env);
      if (req.method === 'GET' && (p === '/learn' || p === '/learn/')) return await servePage(req, env, LEARN);
      if (p === '/t' || p === '/t/' || p === '/t/card' || p === '/t/wa') {
        // DM-only ticket: 3-day live course 17/19/20 Dec, recordings 7 days, $37 (Whop plan → challenge_basic). Seller from the bs_seller cookie goes into the WhatsApp text.
        const noCard = DM_TICKET_PLAN.includes('TBD'); // until the $37 Whop plan exists, card buttons are hidden and /t/card goes to WhatsApp
        if (p === '/t/card') return Response.redirect(noCard ? new URL('/t/wa', req.url).toString() : 'https://whop.com/checkout/' + DM_TICKET_PLAN, 302);
        if (p === '/t/wa') {
          const sl = ((req.headers.get('cookie') || '').match(/(?:^|;\s*)bs_seller=([a-z]+)/) || [])[1] || '';
          const who = { roaa: 'رؤى', diaa: 'ضياء', batool: 'بتول' }[sl];
          const text = 'مرحبا، بدي تذكرة الدورة المباشرة 37$ (Claude وChatGPT، 17 و19 و20 ديسمبر) وبدي أدفع بطريقة محلية.' + (who ? '\n(عن طريق ' + who + ')' : '');
          return Response.redirect('https://wa.me/' + (env.WA_PAY_NUMBER || '962782561247') + '?text=' + encodeURIComponent(text), 302);
        }
        return new Response(noCard ? TICKET.replace(/<a class="btn" href="\/t\/card"[^]*?<\/a>/g, '') : TICKET, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
      }
      if ((req.method === 'GET' || req.method === 'HEAD') && p.startsWith('/media/') && env.MEDIA) return await media(req, env, p.slice(7));
      if (p === '/fb' || p === '/fb/') {
        // short link for the Facebook page/bio/posts: the page with utm_source=fb_page, keeping anything Facebook adds (fbclid…).
        const to = new URL('/', url.origin); url.searchParams.forEach((v, k) => to.searchParams.set(k, v));
        to.searchParams.set('utm_source', 'fb_page');
        return Response.redirect(to.toString(), 302);
      }
      if (p === '/ig' || p === '/ig/') {
        // short link for the Instagram bio (free live): the page with utm_source=ig&utm_content=bio, keeping anything else (not /c/ig = $17 course).
        const to = new URL('/', url.origin); url.searchParams.forEach((v, k) => to.searchParams.set(k, v));
        to.searchParams.set('utm_source', 'ig'); if (!to.searchParams.get('utm_content')) to.searchParams.set('utm_content', 'bio');
        return Response.redirect(to.toString(), 302);
      }
      if (/^\/photo[12]?\/?$/.test(p)) {
        // short links for the big FB page trend post (photos $89): post link, pinned comment, DM. utm_source=fb_post (NOT fb_page, which routes to the old FB WhatsApp group).
        const tag = { '/photo': 'photos89', '/photo1': 'photos89_pin', '/photo2': 'photos89_dm' }[p.replace(/\/$/, '')];
        const to = new URL('/', url.origin); url.searchParams.forEach((v, k) => to.searchParams.set(k, v));
        to.searchParams.set('utm_source', 'fb_post'); to.searchParams.set('utm_content', tag);
        return Response.redirect(to.toString(), 302);
      }
      if (/^\/r[123p]\/?$/.test(p)) {
        // short links for the 3 big FB reels (ads 7 Dec): /r1 qabarna, /r2 changed, /r3 platform, /rp pinned comment. utm_source=fb_post (NOT fb_page).
        const tag = { '/r1': 'reel_qabarna', '/r2': 'reel_changed', '/r3': 'reel_platform', '/rp': 'reel_pin' }[p.replace(/\/$/, '')];
        const to = new URL('/', url.origin); url.searchParams.forEach((v, k) => to.searchParams.set(k, v));
        to.searchParams.set('utm_source', 'fb_post'); to.searchParams.set('utm_content', tag);
        return Response.redirect(to.toString(), 302);
      }
      if (req.method === 'POST' && p === '/t') return await track(req, env);
      if (req.method === 'POST' && p === '/lead') return await lead(req, env, ctx);
      if (p === '/go/wa') {
        const vid = cookie(req, 'bs_vid') || url.searchParams.get('vid');
        if (vid) ctx.waitUntil(env.DB.prepare('UPDATE visits SET wa_ts=COALESCE(wa_ts,?) WHERE vid=?').bind(now(), vid).run());
        // visitors who came from the Facebook page (utm_source=fb_page, on the visit or the lead) get their own group, outside the fill order.
        if (vid && env.WHATSAPP_GROUP_URL_FB) {
          const fb = await env.DB.prepare(`SELECT 1 FROM visits WHERE vid=?1 AND LOWER(utm_source)='fb_page'
            UNION ALL SELECT 1 FROM leads WHERE vid=?1 AND LOWER(utm_source)='fb_page' LIMIT 1`).bind(vid).first();
          if (fb) return Response.redirect(env.WHATSAPP_GROUP_URL_FB, 302);
        }
        // several groups, filled in order: a group takes new people until it reaches WA_GROUP_CAP, then the next one opens.
        // A visitor keeps the group they were first sent to.
        const groups = (env.WHATSAPP_GROUP_URLS || '').split('|').map(s => s.trim()).filter(Boolean);
        let target = env.WHATSAPP_GROUP_URL;
        if (groups.length) {
          const cap = +env.WA_GROUP_CAP || 1000;
          let idx = null;
          // bahaa 8 Dec: everyone joining from Syria goes to group 2 (it works again), whatever the fill order says.
          if (SY_GROUP_IDX < groups.length && ((req.cf && req.cf.country) || '').toUpperCase() === 'SY') {
            if (vid) await env.DB.prepare('INSERT OR REPLACE INTO wa_assign (vid, idx, ts) VALUES (?, ?, ?)').bind(vid, SY_GROUP_IDX, now()).run();
            return Response.redirect(groups[SY_GROUP_IDX], 302);
          }
          if (vid) { const a = await env.DB.prepare('SELECT idx FROM wa_assign WHERE vid=? AND ts>=?').bind(vid, WA_ROUND).first(); if (a) idx = a.idx; }
          if (idx == null) {
            const rows = (await env.DB.prepare('SELECT idx, COUNT(*) n FROM wa_assign WHERE ts>=? GROUP BY idx').bind(WA_ROUND).all()).results;
            const used = i => (rows.find(r => r.idx === i) || {}).n || 0;
            idx = groups.findIndex((_, i) => used(i) < cap);
            if (idx < 0) idx = groups.length - 1;
            if (vid) await env.DB.prepare('INSERT OR REPLACE INTO wa_assign (vid, idx, ts) VALUES (?, ?, ?)').bind(vid, idx, now()).run();
          }
          target = groups[Math.min(idx, groups.length - 1)];
        }
        return Response.redirect(target || url.origin + '/', 302);
      }
      if (p === '/go/live') {
        // the stream link for the WhatsApp reminders; set LIVE_URL to the YouTube link on the day. Until then it opens the page.
        const vid = cookie(req, 'bs_vid') || url.searchParams.get('vid');
        if (vid) ctx.waitUntil(env.DB.prepare('UPDATE visits SET live_ts=COALESCE(live_ts,?) WHERE vid=?').bind(now(), vid).run().catch(() => {}));
        return Response.redirect(env.LIVE_URL || url.origin + '/', 302);
      }
      if (p === '/go/confirm') {
        const vid = cookie(req, 'bs_vid') || url.searchParams.get('vid');
        if (vid) ctx.waitUntil(env.DB.prepare('UPDATE visits SET confirm_ts=COALESCE(confirm_ts,?) WHERE vid=?').bind(now(), vid).run());
        const code = clip(url.searchParams.get('c'), 12) || '';
        const text = `مرحبا، بدي أثبّت حجزي باللايف ✅${code ? ' (رمز: ' + code + ')' : ''}`;
        return Response.redirect(env.WHATSAPP_CONFIRM_NUMBER ? `https://wa.me/${env.WHATSAPP_CONFIRM_NUMBER}?text=${encodeURIComponent(text)}` : env.WHATSAPP_GROUP_URL || url.origin + '/', 302);
      }
      // purchases: /whop/webhook, /board, /board/data, /offer/joined; /admin/purchase is the manual entry for verified local payments
      // sales system for staff and the owner: /admin/sales/*
      // /challenge (paid 2-day live): page, short links, checkout, thanks
      // Apple Pay domain verification for the in-page Whop element: Whop's platform-integrator file, served unmodified (docs.whop.com/payments/apple-pay)
      if (url.pathname === '/.well-known/apple-developer-merchantid-domain-association') {
        const r = await fetch('https://whop.com/.well-known/apple-platform-integrator/apple-developer-merchantid-domain-association', { cf: { cacheTtl: 86400, cacheEverything: true } }).catch(() => null);
        return r && r.ok ? new Response(r.body, { headers: { 'content-type': 'text/plain', 'cache-control': 'public, max-age=86400' } }) : new Response('unavailable', { status: 502 });
      }
      const ch = await challengeRoutes(req, env, ctx, url); if (ch) return ch;
      const sr = await salesRoutes(req, env, ctx); if (sr) return sr;
      const bp = await boardRoutes(req, env, ctx, telegram); if (bp) return bp;
      if (req.method === 'POST' && p === '/admin/purchase') {
        const ck = ((req.headers.get('cookie') || '').match(/(?:^|; )bs_admin=([^;]*)/) || [])[1];
        if (!env.ADMIN_KEY || ck !== env.ADMIN_KEY) return new Response('Forbidden', { status: 403 });
        return await adminPurchase(req, env);
      }
      // post-live pages: /offer, /vip, /replay, /go/pay, /ot, /vip/apply, /admin/seats
      const op = await offerRoutes(req, env, ctx, PAGE, telegram); if (op) return op;
      if (p === '/wa/webhook') return await waWebhook(req, env);
      if (p === '/wa/run' && req.method === 'POST') {
        if (!env.WA_TOKEN || req.headers.get('x-wa-run') !== env.WA_TOKEN.slice(-12)) return new Response('Forbidden', { status: 403 });
        return json(await waRun(env, ((await req.json().catch(() => ({}))) || {}).kind));
      }
      if (p === '/health') { const h = await health(env, now() - 3600e3); return json({ ok: true, last_hour: h }); }
      if (p === '/admin/ghl-check') {
        // read-only: for each live sign-up, was the GHL contact already there before they signed up? (counts only, no personal data)
        const ck = ((req.headers.get('cookie') || '').match(/(?:^|; )bs_admin=([^;]*)/) || [])[1];
        if (!env.ADMIN_KEY || ck !== env.ADMIN_KEY) return new Response('Forbidden', { status: 403 });
        const since = +url.searchParams.get('since') || 0, off = +url.searchParams.get('offset') || 0; // page through with &offset=0,45,90…
        const leads = (await env.DB.prepare("SELECT phone, email, MIN(created_ts) ts, MIN(utm_campaign) camp FROM leads WHERE created_ts>=? AND status<>'spam' AND id NOT LIKE 'test-%' GROUP BY phone ORDER BY ts, phone LIMIT 45 OFFSET ?").bind(since, off).all()).results;
        const H = { accept: 'application/json', authorization: `Bearer ${env.GHL_TOKEN}`, version: '2021-07-28' };
        const out = { checked: 0, existed_before: 0, new: 0, not_found: 0, errors: 0, old_tags: {}, by_camp: {}, old_webinar: 0, old_course: 0, old_group: 0 };
        for (const l of leads) {
          const r = await fetch(`https://services.leadconnectorhq.com/contacts/search/duplicate?locationId=${env.GHL_LOCATION_ID}&number=${encodeURIComponent(l.phone)}`, { headers: H });
          out.checked++;
          if (!r.ok) { out.errors++; continue; }
          const c = ((await r.json()) || {}).contact;
          if (!c) { out.not_found++; continue; }
          const bc = (out.by_camp[l.camp || '(none)'] ||= { n: 0, before: 0 }); bc.n++;
          if (Date.parse(c.dateAdded) < l.ts - 120e3) { out.existed_before++; bc.before++; const tg = (c.tags || []).join('|'); out.old_webinar += /bs webinar/.test(tg); out.old_course += /free course|lead-free/.test(tg); out.old_group += / - group - |group opened|whatsapp opened/.test(tg); for (const t of c.tags || []) if (!/^(live-|country-|camp-)/.test(t)) out.old_tags[t] = (out.old_tags[t] || 0) + 1; }
          else out.new++;
        }
        return json(out);
      }      if (p === '/admin') return await renderAdmin(req, env, { health, STAGES, dayOf, waAdminHtml, purchasesAdminHtml });
      return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Not found', { status: 404 });
    } catch (e) {
      console.log('error', p, e && e.stack);
      if (p === '/lead') return json({ ok: false, error: 'server' }, 500);
      if (p === '/') return new Response(PAGE.replace('<!--BOOT-->', ''), { headers: { 'content-type': 'text/html; charset=utf-8' } }); // never show an error page to an ad click
      return new Response('error', { status: 500 });
    }
  },
  async scheduled(event, env, ctx) { ctx.waitUntil(cron(env, event)); },
};
