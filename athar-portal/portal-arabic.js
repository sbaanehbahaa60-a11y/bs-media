(function(){
  if (window.__atharAr) return; window.__atharAr = true;
  var d = document.documentElement;
  d.setAttribute('dir','rtl'); d.setAttribute('lang','ar');
  var f = document.createElement('link'); f.rel='stylesheet';
  f.href='https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap';
  document.head.appendChild(f);
  var st = document.createElement('style');
  st.textContent = [
    'html,body{direction:rtl}',
    'body,body *:not(i):not(svg):not(svg *):not([class*="icon"]):not([class*="Icon"]):not(code){font-family:"Tajawal",system-ui,sans-serif!important}',
    'video,iframe,[class*="player"],[class*="Player"],.plyr,.vjs-control-bar{direction:ltr!important}',
    'h1,h2,h3{font-weight:800!important}',
    '[class*="progress"] *{transition:width .3s}'
  ].join('\n');
  document.head.appendChild(st);
  var M = {
    'Home':'الرئيسية','Courses':'الكورسات','Products':'الكورسات','Products /':'الكورسات /','Memberships':'أكاديمية أثر',
    'Login':'دخول','Sign Up':'حساب جديد','Sign up':'حساب جديد','Log in':'دخول','Logout':'خروج','Log out':'خروج',
    'About this Lesson':'عن هالدرس','Mark as complete':'خلّصت الدرس ✓','Mark as Complete':'خلّصت الدرس ✓',
    'Completed':'مكتمل ✓','Complete':'مكتمل','Course Contents':'محتوى الكورس','Course Content':'محتوى الكورس',
    'Previous Category':'القسم السابق','Next Category':'القسم التالي','Previous Lesson':'الدرس السابق','Next Lesson':'الدرس التالي',
    'Previous':'السابق','Next':'التالي','Continue':'كمّل','Resume':'كمّل من وين وقفت','Start':'ابدأ','Start Course':'ابدأ الكورس',
    'Start Learning':'ابدأ التعلّم','Continue Learning':'كمّل التعلّم','Continue Watching':'كمّل المشاهدة','Resume Course':'كمّل الكورس',
    'My Courses':'كورساتي','My courses':'كورساتي','Your activity':'نشاطك','Your Activity':'نشاطك','In Progress':'عم تتابعه','In progress':'عم تتابعه','Total enrolled':'كل كورساتك','Total Enrolled':'كل كورساتك','Discover courses':'كورسات تانية','Discover Courses':'كورسات تانية','Not Started':'لسا ما بلّشت','Not started':'لسا ما بلّشت','View Course':'افتح الكورس','View course':'افتح الكورس','Lessons completed':'دروس خلّصتها','All Courses':'كل الكورسات','Search':'بحث','Search courses':'دوّر على كورس','Progress':'التقدّم',
    'Profile':'حسابي','Settings':'الإعدادات','Dashboard':'الرئيسية','Instructor':'المدرّب','Comments':'التعليقات','Comment':'علّق',
    'Cancel':'إلغاء','Save':'حفظ','Lessons':'دروس','Lesson':'درس','Modules':'أجزاء','Module':'جزء','Coming Soon':'قريباً',
    'Show More':'عرض المزيد','Show Less':'عرض أقل','Download':'تحميل','Resources':'ملفات الدرس','Downloads':'ملفات الدرس',
    'Email':'الإيميل','Password':'كلمة السر','Send code':'ابعت الكود','Verify':'تأكيد','Forgot password?':'نسيت كلمة السر؟',
    'Log in with secure code':'دخول بكود على الإيميل','Continue with Google':'كمّل بحساب جوجل','Welcome back':'أهلاً فيك من جديد',
    'Locked':'مقفل','Unlock':'افتح','Buy Now':'اشترِ الآن','Enroll':'سجّل','Enroll Now':'سجّل الآن','Free':'مجاني'
  };
  function tr(s){
    var t = s.trim(); if(!t) return null;
    if (M[t]) return s.replace(t, M[t]);
    var m;
    if ((m = t.match(/^(\d+)\s+Lessons?$/))) return s.replace(t, m[1]+' دروس');
    if ((m = t.match(/^(\d+)\s+Modules?$/))) return s.replace(t, m[1]+' أجزاء');
    if ((m = t.match(/^(\d+)%\s*Complete(d)?$/i))) return s.replace(t, 'خلّصت '+m[1]+'%');
    if ((m = t.match(/^(\d+)\s*\/\s*(\d+)\s+Lessons?\s+Completed?$/i))) return s.replace(t, m[1]+' من '+m[2]+' دروس');
    return null;
  }
  function walk(root){
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) { var r = tr(n.nodeValue); if (r !== null && r !== n.nodeValue) n.nodeValue = r; }
    if (root.querySelectorAll) root.querySelectorAll('input[placeholder],textarea[placeholder]').forEach(function(i){
      var r = tr(i.placeholder); if (r) i.placeholder = r; });
  }
  walk(document.body);
  new MutationObserver(function(ms){ ms.forEach(function(m){
    m.addedNodes.forEach(function(x){ if (x.nodeType===3){ var r=tr(x.nodeValue); if(r) x.nodeValue=r; } else if (x.nodeType===1) walk(x); });
    if (m.type==='characterData'){ var r=tr(m.target.nodeValue); if(r && r!==m.target.nodeValue) m.target.nodeValue=r; }
  }); }).observe(document.body,{childList:true,subtree:true,characterData:true});
})();
