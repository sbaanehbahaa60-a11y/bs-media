// w29: free-live top strip → after 4pm the strip button goes to /go/live (YouTube LIVE_URL). Run in C:\Users\DELL\Desktop\faenal\live
import fs from 'fs';
const R = [
  ['.daystrip.ds-live .ds-row{display:none}', '.daystrip.ds-live .ds-cd{display:none}.daystrip.ds-live .ds-row{display:flex!important}'],
  ["if(r){e.preventDefault();", "if(r&&!el.classList.contains('ds-live')){e.preventDefault();"],
  ["tz.textContent='ادخل الجروب وخذ رابط البث';return}", "tz.textContent='اكبس الزر وادخل البث مباشرة';row.hidden=false;if(go&&go.getAttribute('href')!=='/go/live'){go.setAttribute('href','/go/live');go.textContent='ادخل البث هلأ ←'}return}"],
];
for (const f of ['page/index.html', 'page/learn.html']) {
  let s = fs.readFileSync(f, 'utf8');
  for (const [a, b] of R) { const n = s.split(a).length - 1; if (n !== 1) { console.error('FAIL', f, n, a.slice(0, 50)); process.exit(1); } s = s.replace(a, b); }
  fs.writeFileSync(f + '.w29', s);
}
for (const f of ['page/index.html', 'page/learn.html']) { fs.copyFileSync(f, f + '.bak-w28'); fs.renameSync(f + '.w29', f); }
console.log('ok w29 patched index.html + learn.html');
