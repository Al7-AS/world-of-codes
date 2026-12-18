/* ==========================================================
   عالم الأكواد · World of Codes
   منصة كورسات برمجة · موقع ثابت يعمل بفتح index.html مباشرة
   بدون build step وبدون سيرفر وبدون أي خدمة مدفوعة
   ========================================================== */

const APP_NAME = 'عالم الأكواد';
const APP_NAME_EN = 'World of Codes';
const KEY = 'cp_db2';          // نفس مفتاح النسخة القديمة · بياناتك القديمة تفضل موجودة
const SESS_KEY = 'cp_sess2';
const PREVIEW_KEY = 'woc_preview';

/* ================= أدوات ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const money = n => Number(n || 0).toLocaleString('en-US');
const fmtSec = s => { s = Math.floor(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const fmtDT = t => new Date(t).toLocaleString('ar-EG', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
const fmtDateEn = t => new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

function toast(msg) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = msg;
  document.body.appendChild(d);
  requestAnimationFrame(() => d.classList.add('show'));
  setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 400); }, 2800);
}
function shake(sel) { const el = document.querySelector(sel); if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); } }
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/[\\/:*?"<>|]/g, '_');
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

/* ================= الاتصال بالسيرفر (Supabase) ================= */
const SUPA_URL = 'https://rlethgfslqodcmgguosi.supabase.co';
const SUPA_KEY = 'sb_publishable_XVw17_bTdlkgCvbbrkDiZg_hA8EhRKt';
const BUCKET = 'course-media';
const PRIV_BUCKET = 'exam-private';
const MEDIA = SUPA_URL + '/storage/v1/object/public/' + BUCKET + '/';
const sb = window.supabase.createClient(SUPA_URL, SUPA_KEY);
const SEP = '\u0001';
const COLS = ['courses', 'students', 'lessons', 'exams', 'grades', 'messages', 'inquiries', 'certs', 'paths', 'shorts', 'challenges', 'teams', 'projects', 'dev_tasks', 'income_entries', 'expense_entries', 'project_submissions', 'task_submissions', 'portfolio_items', 'xp_events'];

function blank() {
  return {
    adminHash: null,
    courses: [], students: [], lessons: [], exams: [], grades: [],
    progress: {}, messages: [], inquiries: [], certs: [],
    paths: [], shorts: [], challenges: [], teams: [], chres: [],
    projects: [], dev_tasks: [], income_entries: [], expense_entries: [],
    project_submissions: [], task_submissions: [], portfolio_items: [], xp_events: [],
    mail: { publicKey: '', serviceId: '', adminTemplate: '', studentTemplate: '', adminEmail: '' },
    settings: {
      freePreview: true,
      certs: true,
      certPlatform: APP_NAME_EN,
      certSigner: 'Engineer Ali Ashraf',
      certSignerRole: 'Founder & Director'
    }
  };
}

let DB = blank();          // البيانات اللي الشاشة شايفاها (المدير: كلها · الطالب: بياناته · الزائر: الكورسات)
let IS_ADMIN = false;
let SNAP = new Map();      // آخر نسخة اتحفظت على السيرفر، عشان نرفع التغييرات بس
let SYNC_TIMER = null, SYNC_RUNNING = false, SYNC_QUEUED = false;
let COUNTS = {};           // عدد الدروس والفيديوهات لكل كورس (للزوار)
let PUBLIC_STATS = { courses: 0, students: 0, certs: 0 };

function countsOf(cid) {
  if (!IS_ADMIN && COUNTS[cid]) return COUNTS[cid];
  const ls = DB.lessons.filter(l => l.courseId === cid);
  return { lessons: ls.length, videos: ls.filter(l => l.type === 'video').length };
}
function courseIdOfChannel(ch) { return String(ch || '').startsWith('c:') ? String(ch).slice(2) : null; }

/* تحويل البيانات لصفوف في جدول records */
function rowsOf() {
  const out = new Map();
  const add = (collection, id, course_id, data) =>
    out.set(collection + SEP + id, { collection, id: String(id), course_id: course_id || null, data });
  COLS.forEach(col => (DB[col] || []).forEach(item => {
    let cid = null;
    if (col === 'students' || col === 'lessons' || col === 'exams' || col === 'challenges' || col === 'teams' || col === 'projects' || col === 'dev_tasks' || col === 'project_submissions' || col === 'task_submissions') cid = item.courseId || null;
    if (col === 'messages') cid = courseIdOfChannel(item.channel);
    add(col, item.id, cid, item);
  }));
  Object.keys(DB.progress || {}).forEach(k => {
    const [sid, lid] = k.split('|');
    const st = DB.students.find(x => x.id === sid);
    add('progress', k, st ? st.courseId : null, { ...DB.progress[k], studentId: sid, lessonId: lid });
  });
  return out;
}
function settingsJSON() { return JSON.stringify({ settings: DB.settings, mail: DB.mail || {} }); }
function takeSnap() {
  SNAP = new Map();
  rowsOf().forEach((r, k) => SNAP.set(k, JSON.stringify(r.data)));
  SNAP.set('site' + SEP + 'main', settingsJSON());
}

/* الحفظ: المدير بس. أي تعديل بيتبعت للسيرفر بعد ثانية تقريباً */
function save() {
  if (!IS_ADMIN) return;
  clearTimeout(SYNC_TIMER);
  SYNC_TIMER = setTimeout(flush, 300);
}
async function flush() {
  if (!IS_ADMIN) return;
  if (SYNC_RUNNING) { SYNC_QUEUED = true; return; }
  SYNC_RUNNING = true;
  let failed = false;
  try {
    const cur = rowsOf();
    const ups = [];
    cur.forEach((row, key) => {
      const js = JSON.stringify(row.data);
      if (SNAP.get(key) !== js) ups.push({ row, key, js });
    });
    const dels = [];
    SNAP.forEach((js, key) => {
      if (key.startsWith('site' + SEP)) return;
      if (!cur.has(key)) dels.push(key);
    });
    for (let i = 0; i < ups.length; i += 400) {
      const chunk = ups.slice(i, i + 400);
      const payload = chunk.map(u => ({
        collection: u.row.collection, id: u.row.id, course_id: u.row.course_id,
        data: u.row.data, updated_at: new Date().toISOString()
      }));
      const { error } = await sb.from('records').upsert(payload, { onConflict: 'collection,id' });
      if (error) throw error;
      chunk.forEach(u => SNAP.set(u.key, u.js));
    }
    const byCol = {};
    dels.forEach(k => {
      const at = k.indexOf(SEP);
      const c = k.slice(0, at), id = k.slice(at + 1);
      (byCol[c] = byCol[c] || []).push({ key: k, id });
    });
    for (const c of Object.keys(byCol)) {
      const items = byCol[c];
      for (let i = 0; i < items.length; i += 300) {
        const part = items.slice(i, i + 300);
        const { error } = await sb.from('records').delete().eq('collection', c).in('id', part.map(x => x.id));
        if (error) throw error;
        part.forEach(x => SNAP.delete(x.key));
      }
    }
    const js = settingsJSON();
    if (SNAP.get('site' + SEP + 'main') !== js) {
      const { error } = await sb.from('site_settings').upsert({ key: 'main', value: { settings: DB.settings, mail: DB.mail || {} } });
      if (error) throw error;
      SNAP.set('site' + SEP + 'main', js);
    }
  } catch (e) {
    console.error(e);
    failed = true;
    toast('مش قادر أحفظ على السيرفر · هحاول تاني');
  } finally {
    SYNC_RUNNING = false;
  }
  if (failed) { clearTimeout(SYNC_TIMER); SYNC_TIMER = setTimeout(flush, 4000); }
  else if (SYNC_QUEUED) { SYNC_QUEUED = false; flush(); }
}

/* قراءة كل الصفوف (السيرفر بيرجع 1000 صف في المرة) */
async function fetchRecords() {
  const out = [];
  let from = 0;
  for (;;) {
    const { data, error } = await sb.from('records').select('collection,id,course_id,data')
      .order('collection').order('id').range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
    from += 1000;
  }
  return out;
}
function applyMain(value) {
  if (!value) return;
  DB.settings = { ...blank().settings, ...((value.settings) || {}) };
  DB.mail = { ...blank().mail, ...((value.mail) || {}) };
}

async function loadAdmin() {
  const rows = await fetchRecords();
  const next = blank();
  rows.forEach(r => {
    if (COLS.includes(r.collection)) next[r.collection].push({ ...r.data, id: r.id });
    else if (r.collection === 'progress') next.progress[r.id] = r.data;
    else if (r.collection === 'chres') next.chres.push({ ...r.data, id: r.id });
  });
  DB = next;
  const { data: main, error } = await sb.from('site_settings').select('value').eq('key', 'main').maybeSingle();
  if (error) throw error;
  applyMain(main && main.value);
  IS_ADMIN = true;
  takeSnap();
}

/* الزوار: الكورسات + عدد الدروس + أول 3 فيديوهات بس */
async function loadPublic() {
  IS_ADMIN = false;
  SNAP = new Map();
  DB = blank();
  COUNTS = {};
  const { data: cs, error } = await sb.from('records').select('id,data').eq('collection', 'courses').order('id');
  if (error) throw error;
  DB.courses = (cs || []).map(r => ({ ...r.data, id: r.id }));
  const [pa, sh] = await Promise.all([
    sb.from('records').select('id,data').eq('collection', 'paths'),
    sb.from('records').select('id,data').eq('collection', 'shorts').filter('data->>published', 'neq', 'false')
  ]);
  DB.paths = (pa.data || []).map(r => ({ ...r.data, id: r.id }));
  DB.shorts = (sh.data || []).map(r => ({ ...r.data, id: r.id }));
  const [st, ct, main] = await Promise.all([
    sb.rpc('public_stats'),
    sb.rpc('public_course_counts'),
    sb.from('site_settings').select('value').eq('key', 'main').maybeSingle()
  ]);
  PUBLIC_STATS = (st && st.data) || PUBLIC_STATS;
  COUNTS = (ct && ct.data) || {};
  applyMain(main && main.data && main.data.value);
  await Promise.all(DB.courses.map(async c => {
    const { data: pv } = await sb.rpc('preview_lessons', { p_course: c.id });
    (pv || []).forEach(l => DB.lessons.push({ id: l.id, courseId: c.id, title: l.title, type: 'video', fileId: l.fileId, fileName: l.fileName }));
  }));
}

/* الطالب: بياناته ودروس كورسه (المقفول بدون روابط) */
async function loadStudent() {
  if (!SESSION || SESSION.role !== 'student') return false;
  const { data, error } = await sb.rpc('student_bundle', { p_id: SESSION.id, p_code: SESSION.code });
  if (error || !data || !data.student) return false;
  IS_ADMIN = false;
  const st = { ...data.student.data, id: data.student.id };
  const cid = st.courseId;
  DB = blank();
  applyMain(data.settings);
  DB.students = [st];
  DB.courses = data.course ? [{ ...data.course.data, id: data.course.id }] : [];
  DB.lessons = (data.lessons || []).map(l => ({ ...l.data, id: l.id, courseId: cid }));
  DB.exams = (data.exams || []).map(e => ({ ...e, courseId: cid }));
  DB.grades = data.grades || [];
  DB.progress = { ...(data.progress || {}) };
  DB.messages = data.messages || [];
  DB.certs = data.certs || [];
  if (!st.paid) {
    const { data: pv } = await sb.rpc('preview_lessons', { p_course: cid });
    const map = {};
    (pv || []).forEach(l => { map[l.id] = l; });
    DB.lessons = DB.lessons.map(l => map[l.id] ? { ...l, fileId: map[l.id].fileId, fileName: map[l.id].fileName, locked: false } : l);
  }
  return true;
}
async function studentRpc(name, args) {
  const { data, error } = await sb.rpc(name, { p_id: SESSION.id, p_code: SESSION.code, ...args });
  if (error) throw error;
  return data;
}
function rpcErrMsg(e) {
  const m = String((e && e.message) || '');
  if (m.includes('LOCKED')) return 'الدرس ده لسه مقفول · خلّص اللي قبله الأول';
  if (m.includes('NOT_PAID')) return 'الكورس ده محتاج تفعيل من الإدارة';
  if (m.includes('ALREADY_SUBMITTED')) return 'الامتحان ده اتسلّم قبل كده';
  if (m.includes('INVALID_STUDENT')) return 'الجلسة انتهت · سجّل دخول تاني';
  if (m.includes('CERTS_OFF')) return 'إصدار الشهادات متوقف حاليًا من إدارة المنصة';
  if (m.includes('NOT_COMPLETED')) return 'الشهادة بتفتح لما تخلّص كل الدروس';
  return 'حصلت مشكلة · جرّب تاني';
}

async function putFile(id, blob) {
  const { error } = await sb.storage.from(BUCKET).upload(id, blob, {
    contentType: blob.type || 'application/octet-stream', upsert: false
  });
  if (error) throw error;
}
function delFile(id) {
  if (IS_ADMIN && id) sb.storage.from(BUCKET).remove([id]).catch(() => {});
}
async function fileURL(id) { return id ? MEDIA + id : null; }
async function putFileTo(bucket, id, blob) {
  const { error } = await sb.storage.from(bucket).upload(id, blob, {
    contentType: blob.type || 'application/octet-stream', upsert: false
  });
  if (error) throw error;
}
async function readPdfText(file) {
  if (!window.pdfjsLib) throw new Error('pdf reader missing');
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const doc = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  let out = '';
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    let line = '';
    tc.items.forEach(it => {
      line += it.str;
      if (it.hasEOL) { out += line + '\n'; line = ''; } else line += ' ';
    });
    out += line + '\n';
  }
  return out;
}
async function fetchBlob(id) {
  try { const r = await fetch(MEDIA + id); return r.ok ? await r.blob() : null; } catch (e) { return null; }
}

/* ================= الحالة ================= */
let SESSION = JSON.parse(sessionStorage.getItem(SESS_KEY) || 'null');
let VIEW = 'home';
let ST = {};
let TIMER = null;
let pendingFile = null;
function sess() { sessionStorage.setItem(SESS_KEY, JSON.stringify(SESSION)); }
function stopTimer() { clearInterval(TIMER); TIMER = null; }
async function logout() {
  stopTimer();
  if (IS_ADMIN) { try { await sb.auth.signOut(); } catch (e) {} }
  SESSION = null; sessionStorage.removeItem(SESS_KEY); ST = {};
  try { await loadPublic(); } catch (e) { console.error(e); }
  VIEW = 'home'; render();
}

const getCourse = id => DB.courses.find(c => c.id === id);
const getStudent = id => DB.students.find(s => s.id === id);
const courseStudents = cid => DB.students.filter(s => s.courseId === cid);
const courseLessons = cid => DB.lessons.filter(l => l.courseId === cid);

async function hashOf(s) {
  const txt = 'cp:' + s;
  if (window.crypto && crypto.subtle) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381;
  for (const ch of txt) h = ((h << 5) + h + ch.charCodeAt(0)) | 0;
  return 'x' + h;
}
function nextLetter() {
  const used = DB.courses.map(c => c.letter);
  for (let i = 0; i < 26; i++) { const L = String.fromCharCode(65 + i); if (!used.includes(L)) return L; }
  return 'Z' + used.length;
}
function nextCode(c) {
  let n = courseStudents(c.id).length + 1;
  while (DB.students.some(s => s.code === c.letter + '-' + n)) n++;
  return c.letter + '-' + n;
}

/* ================= الراوتر ================= */
const ADMIN_VIEWS = ['dashboard', 'courses', 'course', 'sprofile', 'dms', 'dm', 'settings', 'inquiries', 'paths', 'shorts', 'challenges', 'teams', 'results', 'vault', 'workspace', 'arena'];
const STUDENT_VIEWS = ['student', 'scourse', 'sdm', 'sprofile_me', 'schallenges', 'sboard', 'splay', 'sroadmap', 'sprojects', 'ssimulator', 'sportfolio', 'sarena'];
const PUBLIC_VIEWS = ['home', 'setup'];

function render() {
  stopTimer();
  if (ADMIN_VIEWS.includes(VIEW) && SESSION?.role !== 'admin') VIEW = 'home';
  if (STUDENT_VIEWS.includes(VIEW) && SESSION?.role !== 'student') VIEW = 'home';
  document.body.dataset.view = VIEW;
  if (PUBLIC_VIEWS.includes(VIEW)) startRain(); else stopRain();
  const V = {
    home: renderHome,
    dashboard: renderDashboard, courses: renderCourses, course: renderCourse, sprofile: renderStudentProfile,
    dms: renderDMs, dm: renderAdminDM, settings: renderSettings, inquiries: renderInquiries,
    student: renderStudent, scourse: renderStudentCourse, sdm: renderStudentDM, sprofile_me: renderMyProfile,
    paths: () => renderPaths(), shorts: () => renderShorts(), challenges: () => renderChallenges(), teams: () => renderTeams(), results: () => renderResults(), vault: () => renderVault(), workspace: () => renderWorkspace(), arena: () => renderAdminArena(),
    schallenges: () => renderSChallenges(), sboard: () => renderSBoard(), splay: () => renderSPlay(), sroadmap: () => renderStudentRoadmap(),
    sprojects: () => renderStudentProjects(), ssimulator: () => renderStudentSimulator(),
    sportfolio: () => renderStudentPortfolio(), sarena: () => renderStudentArena()
  };
  (V[VIEW] || renderHome)();
  if (typeof afterRender === 'function') afterRender();
  window.scrollTo(0, 0);
}
function go(v) { VIEW = v; render(); }

/* ================= خلفية الأكواد المتحركة ================= */
let RAIN = null;
function startRain() {
  const cv = $('#codeRain');
  if (!cv || RAIN) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = cv.getContext('2d');
  const glyphs = '{}<>/=+*#;()[]01';
  let w = 0, h = 0, cols = 0, drops = [];
  const step = 20;
  function resize() {
    w = cv.width = window.innerWidth;
    h = cv.height = window.innerHeight;
    cols = Math.max(8, Math.floor(w / step));
    drops = new Array(cols).fill(0).map(() => Math.random() * h / step);
  }
  resize();
  window.addEventListener('resize', resize);
  ctx.clearRect(0, 0, w, h);
  let last = 0;
  function frame(t) {
    if (t - last > 70) {
      last = t;
      ctx.fillStyle = 'rgba(6,9,17,.13)';
      ctx.fillRect(0, 0, w, h);
      ctx.font = '13px ui-monospace, monospace';
      for (let i = 0; i < cols; i++) {
        const ch = glyphs[Math.floor(Math.random() * glyphs.length)];
        const y = drops[i] * step;
        ctx.fillStyle = Math.random() > .93 ? 'rgba(34,211,238,.75)' : 'rgba(109,94,252,.4)';
        ctx.fillText(ch, i * step, y);
        if (y > h && Math.random() > .975) drops[i] = 0;
        drops[i] += 1;
      }
    }
    RAIN = requestAnimationFrame(frame);
  }
  RAIN = requestAnimationFrame(frame);
}
function stopRain() {
  if (RAIN) { cancelAnimationFrame(RAIN); RAIN = null; }
  const cv = $('#codeRain');
  if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
}

/* ================= كشف العناصر عند التمرير ================= */
let REVEAL_IO = null;
function revealInit() {
  const items = $$('.reveal');
  if (!items.length) return;
  if (!('IntersectionObserver' in window) || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    items.forEach(el => el.classList.add('in'));
    return;
  }
  if (REVEAL_IO) REVEAL_IO.disconnect();
  REVEAL_IO = new IntersectionObserver(entries => {
    entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); REVEAL_IO.unobserve(en.target); } });
  }, { threshold: .12 });
  items.forEach(el => REVEAL_IO.observe(el));
}

/* ================= الصفحة الرئيسية ================= */
function renderHome() {
  const courses = DB.courses;
  const cards = courses.map((c, i) => homeCourseCard(c, i)).join('') ||
    '<p class="muted">الكورسات هتظهر هنا أول ما المدير يضيفها.</p>';
  $('#app').innerHTML = `
  <div class="home">
    <header class="home-top">
      <div class="brand-lg">
        <span class="logo-mark">&lt;/&gt;</span>
        <div class="brand-txt"><b>${APP_NAME}</b><small>WORLD OF CODES</small></div>
      </div>
      <nav class="home-nav">
        <a href="#home-courses">الكورسات</a>
        <a href="#student-entry">دخول الطالب</a>
      </nav>
    </header>

    <section class="hero">
      <div class="hero-copy reveal">
        <span class="eyebrow">LEARN · CODE · BUILD</span>
        <h1>اتعلم البرمجة<br>وابني مشروعك <em>خطوة بخطوة</em></h1>
        <p>منصة <b>${APP_NAME}</b> بتجمع كورسات البرمجة والتطوير في مكان واحد: فيديوهات وملفات كود، امتحانات، متابعة تقدم، وشهادة إتمام معتمدة باسمك لما تخلص الكورس.</p>
        <div class="hero-actions">
          <a href="#student-entry" class="btn-hero">دخول الطالب <span>←</span></a>
          <button class="ghost" onclick="openBot()">اسأل المساعد الذكي</button>
        </div>
        <div class="hero-stats">
          <div><b>${courses.length}</b><small>كورس متاح</small></div>
          <div><b>${IS_ADMIN ? DB.students.length : PUBLIC_STATS.students}</b><small>طالب مسجل</small></div>
          <div><b>${IS_ADMIN ? DB.certs.length : PUBLIC_STATS.certs}</b><small>شهادة صادرة</small></div>
        </div>
      </div>
      <div class="hero-art reveal">
        <div class="code-window">
          <div class="cw-bar"><i></i><i></i><i></i><span>start.js</span></div>
          <pre class="cw-body"><code><span class="tk-c">// رحلتك تبدأ من هنا</span>
<span class="tk-k">const</span> <span class="tk-v">you</span> = <span class="tk-k">new</span> <span class="tk-f">Student</span>(<span class="tk-s">'عالم الأكواد'</span>);

<span class="tk-k">await</span> you.<span class="tk-f">learn</span>([<span class="tk-s">'HTML'</span>, <span class="tk-s">'CSS'</span>, <span class="tk-s">'JS'</span>]);
<span class="tk-k">await</span> you.<span class="tk-f">build</span>(<span class="tk-v">realProjects</span>);

<span class="tk-k">return</span> <span class="tk-b">certificate</span>; <span class="tk-c">// باسمك</span></code></pre>
          <div class="cw-foot"><span class="dot-live"></span> المساعد الذكي متاح دلوقتي</div>
        </div>
      </div>
    </section>

    <div class="marquee"><div class="marquee-track">
      ${'<span>HTML</span><b>·</b><span>CSS</span><b>·</b><span>JavaScript</span><b>·</b><span>React</span><b>·</b><span>Node.js</span><b>·</b><span>Python</span><b>·</b><span>Git</span><b>·</b><span>SQL</span><b>·</b><span>APIs</span><b>·</b>'.repeat(2)}
    </div></div>

    ${homePathsHTML()}${homeShortsHTML()}
    <section class="home-courses" id="home-courses">
      <div class="sec-head"><span class="hash">#</span><h2>الكورسات المتاحة</h2><span class="line"></span></div>
      <div class="grid">${cards}</div>
    </section>

    <section class="preview-wrap" id="previewWrap"></section>

    <section class="home-lower">
      <div class="card glass student-entry" id="student-entry">
        <div class="section-kicker">STUDENT AREA</div>
        <h2>مرحباً بعودتك</h2>
        <p class="muted small">سجّل دخولك لمتابعة الكورسات والتقدم التعليمي.</p>
        <input id="sName" placeholder="اسم الطالب" autocomplete="username" style="margin-bottom:10px">
        <input id="sCode" placeholder="كود الطالب" autocomplete="current-password" style="direction:ltr;text-align:left">
        <button class="full" style="margin-top:14px" onclick="studentLogin()">دخول ←</button>
        <p id="sErr" class="err"></p>
      </div>
      <div class="card glass intro-card">
        <div class="section-kicker">SMART ASSISTANT</div>
        <h2>محتاج تعرف أكتر؟</h2>
        <p class="muted small">المساعد الذكي يجاوبك عن الكورسات والأسعار والمحتوى، يفتحلك معاينة مجانية لأول درس، ويسجّل طلب اشتراكك في دقيقة.</p>
        <div class="suggestions">
          <button onclick="askBot('الكورسات المتاحة والأسعار')">الكورسات والأسعار</button>
          <button onclick="askBot('عايز أشترك في كورس')">عايز أشترك</button>
          <button onclick="askBot('إزاي أستلم الشهادة؟')">الشهادة</button>
        </div>
      </div>
    </section>

    <footer class="home-footer">
      <span>© ${new Date().getFullYear()} ${APP_NAME} · كل الحقوق محفوظة</span>
      <span>تصميم وتطوير: مهندس علي أشرف</span>
    </footer>
  </div>
  ${botPanel()}`;
  refreshPreview();
  revealInit();
  if (!ST.botMsgs || !ST.botMsgs.length) setChips(['الكورسات المتاحة', 'عايز أشترك', 'فيه معاينة مجانية؟']);
}

function homeCourseCard(c, i) {
  const cnt = countsOf(c.id);
  const vids = cnt.videos;
  return `<div class="card course-teaser reveal" style="--d:${(i % 6) * .06}s">
    <div class="row">
      <span class="letter">${esc(c.letter)}</span>
      <div class="grow"><h3>${esc(c.name)}</h3><div class="muted small">${esc(c.desc || 'كورس برمجي')}</div></div>
    </div>
    <div class="teaser-meta">
      <span class="chip-mono">${cnt.lessons} درس</span>
      <span class="chip-mono">${vids} فيديو</span>
      <span class="chip-mono">${money(c.price)} ج.م</span>
    </div>
    <div class="row">
      <button class="sm" onclick="askBotCourse('${c.id}')">اسأل عن الكورس</button>
      <button class="ghost sm" onclick="askBotSubscribe('${c.id}')">عايز أشترك</button>
    </div>
  </div>`;
}

/* ---------- المعاينة المجانية (أول ٣ فيديوهات من الكورس) ---------- */
const PREVIEW_COUNT = 3;
function previewVideos(c) {
  if (!c) return [];
  return courseLessons(c.id).filter(l => l.type === 'video').slice(0, PREVIEW_COUNT);
}
function setPreview(c) {
  if (!DB.settings.freePreview || !c) return false;
  if (!previewVideos(c).length) return false;
  ST.previewCourse = c.id;
  try { sessionStorage.setItem(PREVIEW_KEY, c.id); } catch (e) {}
  refreshPreview();
  const box = $('#previewWrapStudent');
  if (box) { box.innerHTML = previewBlockHTML(c); hydrateVideos(box); }
  return !!($('#previewWrap') || box);
}
function previewBlockHTML(c) {
  const vids = previewVideos(c);
  if (!c || !vids.length) return '';
  const total = countsOf(c.id).lessons;
  return `<div class="card preview-card">
    <div class="row between">
      <div class="grow">
        <span class="badge-free">معاينة مجانية · FREE PREVIEW</span>
        <h3 style="margin:6px 0 4px">أول ${vids.length} فيديو من كورس «${esc(c.name)}»</h3>
        <div class="muted small">اتفرج عليهم كامل قبل ما تشترك · الكورس فيه ${total} ${lessonWord(total)} · الاشتراك الكامل ${money(c.price)} ج.م</div>
      </div>
      <button class="ghost sm" onclick="openBot()">اسأل المساعد</button>
    </div>
    <div class="preview-grid">
      ${vids.map((l, i) => `<div class="pv-item">
        <div class="pv-label"><span class="pv-num">${i + 1}</span><span>${esc(l.title)}</span></div>
        <video controls playsinline preload="metadata" data-file="${l.fileId}" data-name="${esc(l.fileName || '')}"></video>
      </div>`).join('')}
    </div>
    <div class="preview-foot">
      <span class="muted small">باقي الدروس والامتحانات والشهادة تفتح بعد تأكيد الاشتراك.</span>
      <button onclick="askBotSubscribe('${c.id}')">عايز أشترك ←</button>
    </div>
  </div>`;
}
function refreshPreview() {
  const wrap = $('#previewWrap');
  if (!wrap) return;
  let cid = ST.previewCourse;
  if (!cid) { try { cid = sessionStorage.getItem(PREVIEW_KEY); } catch (e) { cid = null; } }
  const c = getCourse(cid);
  if (!c || !DB.settings.freePreview) { wrap.innerHTML = ''; return; }
  wrap.innerHTML = previewBlockHTML(c);
  hydrateVideos(wrap);
}
function hydrateVideos(root) {
  if (!root) return;
  root.querySelectorAll('video[data-file]').forEach(async (v) => {
    const url = await fileURL(v.dataset.file, v.dataset.name || '');
    if (!url) {
      v.insertAdjacentHTML('afterend', '<div class="vid-missing">الفيديو ده مش متاح دلوقتي · كلم الإدارة</div>');
      v.remove();
      return;
    }
    if (v.getAttribute('src') !== url) { v.src = url; try { v.load(); } catch (e) {} }
  });
}
function renderStudentPreview(s) {
  const box = $('#previewWrapStudent');
  if (!box) return;
  const c = getCourse(s && s.courseId);
  if (!DB.settings.freePreview || !c) { box.innerHTML = ''; return; }
  box.innerHTML = previewBlockHTML(c);
  hydrateVideos(box);
}

/* ================= المساعد الذكي ================= */
function botPanel() {
  if (!ST.botMsgs) ST.botMsgs = [];
  if (!ST.botMsgs.length) {
    ST.botMsgs.push({ who: 'bot', text: 'أهلاً بيك في ' + APP_NAME + '\nأنا المساعد الذكي للمنصة. أقدر أعرّفك بالكورسات والأسعار، أفتحلك أول درس مجاني، وأسجّل طلب اشتراكك في دقيقة.\nتحب نبدأ بإيه؟' });
  }
  return `
  <section class="bot-panel" id="botPanel" aria-live="polite">
    <div class="bot-head">
      <div class="bot-avatar">&lt;/&gt;</div>
      <div class="grow"><b>المساعد الذكي</b><small>اسأل عن أي كورس · متاح 24/7</small></div>
      <button class="bot-x" onclick="closeBot()" aria-label="إغلاق">✕</button>
    </div>
    <div class="bot-body" id="botBody">
      ${ST.botMsgs.map(m => `<div class="bot-msg ${m.who === 'me' ? 'me' : 'bot'}">${esc(m.text)}</div>`).join('')}
      <div class="bot-chips" id="botChips"></div>
    </div>
    <div class="bot-compose">
      <input id="leadInput" placeholder="اكتب سؤالك هنا..." autocomplete="off" onkeydown="if(event.key==='Enter'){event.preventDefault();sendLeadMessage();}">
      <button onclick="sendLeadMessage()">إرسال</button>
    </div>
  </section>
  <button class="bot-launch" id="botLaunch" onclick="openBot()"><span class="launch-ico">&lt;/&gt;</span> اسأل المساعد الذكي</button>`;
}
function openBot() {
  const p = $('#botPanel'), l = $('#botLaunch');
  if (!p) return;
  p.classList.add('open');
  if (l) l.classList.add('hidden');
  setTimeout(() => { const i = $('#leadInput'); if (i && window.innerWidth > 720) i.focus(); }, 120);
}
function closeBot() {
  const p = $('#botPanel'), l = $('#botLaunch');
  if (p) p.classList.remove('open');
  if (l) l.classList.remove('hidden');
}
function leadBubble(text, who = 'bot') {
  const body = $('#botBody');
  if (!body) return;
  (ST.botMsgs = ST.botMsgs || []).push({ who, text });
  const d = document.createElement('div');
  d.className = 'bot-msg ' + (who === 'me' ? 'me' : 'bot');
  d.textContent = text;
  body.insertBefore(d, $('#botChips'));
  scrollBot();
}
function scrollBot() {
  const body = $('#botBody');
  if (!body) return;
  requestAnimationFrame(() => { body.scrollTop = body.scrollHeight; });
  setTimeout(() => { body.scrollTop = body.scrollHeight; }, 80);
}
function showTyping() {
  const body = $('#botBody');
  if (!body || $('#typing')) return;
  const d = document.createElement('div');
  d.className = 'bot-msg bot typing';
  d.id = 'typing';
  d.innerHTML = '<i></i><i></i><i></i>';
  body.insertBefore(d, $('#botChips'));
  scrollBot();
}
function hideTyping() { const t = $('#typing'); if (t) t.remove(); }
function setChips(list) {
  ST.chips = (list || []).slice(0, 6);
  const box = $('#botChips');
  if (!box) return;
  box.innerHTML = ST.chips.map((c, i) => `<button onclick="askBotIdx(${i})">${esc(c)}</button>`).join('');
  const body = $('#botBody');
  if (body) body.scrollTop = body.scrollHeight;
}
function askBotIdx(i) { const t = (ST.chips || [])[i]; if (t) askBot(t); }
function askBot(text) {
  openBot();
  const el = $('#leadInput');
  if (!el) return;
  el.value = text;
  sendLeadMessage();
}
function askBotCourse(id) {
  const c = getCourse(id);
  if (c) askBot('عايز أعرف تفاصيل كورس ' + c.name);
}
function askBotSubscribe(id) {
  const c = getCourse(id);
  if (c) askBot('عايز أشترك في كورس ' + c.name);
}
async function sendLeadMessage() {
  const el = $('#leadInput');
  if (!el) return;
  const q = el.value.trim();
  if (!q) return;
  el.value = '';
  leadBubble(q, 'me');
  showTyping();
  await sleep(420 + Math.random() * 320);
  let r;
  try { r = await botReply(q); }
  catch (e) { console.error(e); r = { text: 'حصلت مشكلة صغيرة عندي، جرّب تكتب سؤالك تاني.' }; }
  hideTyping();
  leadBubble(r.text, 'bot');
  if (r.chips) setChips(r.chips);
  if (r.after) { try { r.after(); } catch (e) { console.error(e); } }
}

/* ---------- فهم الكلام العربي ---------- */
function AR_NORM(s) {
  return String(s || '').toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\w\u0600-\u06FF\s]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
const CONTACT_NUMBER = '01204117844';

function matchCourse(text) {
  const t = AR_NORM(text);
  if (!t || !DB.courses.length) return null;
  let best = null, bestScore = 0;
  for (const c of DB.courses) {
    const n = AR_NORM(c.name);
    let score = 0;
    if (n && t.includes(n)) score = 1;
    else {
      const words = n.split(' ').filter(w => w.length > 2);
      if (words.length) {
        const hits = words.filter(w => t.includes(w)).length;
        score = (hits / words.length) * 0.9;
      }
      const letter = AR_NORM(c.letter);
      if (letter && new RegExp('(^|\\s)' + letter + '(\\s|$)').test(t) && t.split(' ').length <= 5) {
        score = Math.max(score, 0.75);
      }
    }
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return bestScore >= 0.6 ? best : null;
}

function courseDetails(c) {
  const ls = courseLessons(c.id);
  const vids = ls.filter(l => l.type === 'video');
  const exs = DB.exams.filter(e => e.courseId === c.id);
  const cnt = countsOf(c.id);
  return { ls, vids, exs, lessons: cnt.lessons, vidCount: cnt.videos, exCount: exs.length, first: vids[0] || ls[0] || null };
}
function courseChips() { return DB.courses.slice(0, 4).map(c => c.name); }
function vary(arr) { ST.vary = (ST.vary || 0) + 1; return arr[ST.vary % arr.length]; }
function lessonWord(n) { return n === 1 ? 'درس' : n === 2 ? 'درسين' : n <= 10 ? 'دروس' : 'درس'; }
function videoWord(n) { return n === 1 ? 'فيديو' : n === 2 ? 'فيديوين' : n <= 10 ? 'فيديوهات' : 'فيديو'; }
function examWord(n) { return n === 1 ? 'امتحان' : n === 2 ? 'امتحانين' : n <= 10 ? 'امتحانات' : 'امتحان'; }

function catalogText() {
  if (!DB.courses.length) return 'لسه مفيش كورسات متاحة على المنصة. سيبلنا اسمك ورقمك وأول ما تنزل كورسات هنكلمك على طول.';
  const lines = DB.courses.map((c, i) => {
    const d = courseDetails(c);
    return `${i + 1}) ${c.name} · ${money(c.price)} ج.م\n   ${d.lessons} ${lessonWord(d.lessons)} · ${d.vidCount} ${videoWord(d.vidCount)} · ${d.exCount} ${examWord(d.exCount)}${c.desc ? '\n   ' + c.desc : ''}`;
  }).join('\n\n');
  return `الكورسات المتاحة دلوقتي (${DB.courses.length} كورس):\n\n${lines}\n\nقولي اسم الكورس أو رقمه، وأنا أشرحلك محتواه وأفتحلك المعاينة المجانية.`;
}
function detailsText(c) {
  const d = courseDetails(c);
  const meta = `• المحتوى: ${d.lessons} ${lessonWord(d.lessons)} (${d.vidCount} ${videoWord(d.vidCount)})\n• الامتحانات: ${d.exCount} ${examWord(d.exCount)}\n• السعر: ${money(c.price)} ج.م شامل كل حاجة والشهادة`;
  const titles = d.ls.slice(0, 5).map((l, i) => `${i + 1}. ${l.title}${l.type === 'video' ? ' · فيديو' : l.type === 'file' ? ' · ملف' : ''}`).join('\n');
  const more = d.lessons > 5 ? `\n... وفاضل ${d.lessons - 5} درس` : '';
  const free = d.vidCount ? `\n\nالمعاينة المجانية: أول ${Math.min(3, d.vidCount)} فيديو بتتفرج عليهم قبل ما تشترك.` : '';
  return `كورس «${c.name}» · ${money(c.price)} ج.م${c.desc ? '\n' + c.desc : ''}\n\n${meta}\n\nمحتوى الكورس:\n${titles}${more}${free}`;
}
function examText(c) {
  const exs = DB.exams.filter(e => e.courseId === c.id);
  if (!exs.length) return `كورس «${c.name}» لسه مفيش فيه امتحانات مضافة. الدروس لوحدها بتكمّل تقدمك، والشهادة بتطلع لما تخلّص كل الدروس.`;
  return `امتحانات كورس «${c.name}»:\n\n${exs.map((e, i) => `${i + 1}) ${e.title} · ${e.questions.length} سؤال`).join('\n')}\n\nالامتحان بتسلّمه من صفحة الكورس ودرجتك بتظهر على طول، وبتتسجل في صفحتك الشخصية عند الإدارة.`;
}

/* ---------- تسجيل الاشتراك ---------- */
function botState() {
  const b = (ST.bot = ST.bot || {});
  if (typeof b.step === 'undefined') b.step = null;
  if (!b.name) b.name = '';
  if (!b.email) b.email = '';
  if (!b.phone) b.phone = '';
  if (!b.courseId) b.courseId = null;
  return b;
}
function subAsk(b) {
  const c = getCourse(b.courseId);
  if (!b.name) {
    b.step = 'name';
    return {
      text: `تمام، نسجّل اشتراكك${c ? ' في كورس «' + c.name + '»' : ''}. محتاج منك 4 حاجات: الاسم، البريد الإلكتروني، رقم الموبايل، واسم الكورس.\n\n1) اكتب اسمك الكامل (اللي هيطلع على الشهادة):`,
      chips: []
    };
  }
  if (!b.email) {
    b.step = 'email';
    return { text: `تسلم يا ${b.name}.\n2) اكتب بريدك الإلكتروني (مثال: name@example.com):`, chips: [] };
  }
  if (!b.phone) {
    b.step = 'phone';
    return { text: '3) اكتب رقم الموبايل (واتساب) اللي الإدارة تكلمك عليه:', chips: [] };
  }
  if (!c) {
    b.step = 'course';
    return { text: '4) آخر حاجة: أنهي كورس تحب تشترك فيه؟ اكتب اسمه أو رقمه:', chips: DB.courses.map(x => x.name) };
  }
  return finishLead(b);
}
async function finishLead(b) {
  const c = getCourse(b.courseId);
  const item = {
    id: uid(), name: b.name, email: b.email, phone: b.phone,
    courseId: c.id, courseName: c.name, price: Number(c.price || 0),
    status: 'new', source: 'assistant', createdAt: Date.now()
  };
  if (IS_ADMIN) { DB.inquiries.unshift(item); save(); }
  else { try { await sb.rpc('public_submit_inquiry', { p_item: item }); } catch (e) { console.error(e); } }
  let sent = false;
  try { sent = await sendLeadEmail(item, false); } catch (e) { sent = false; }
  const name = b.name, email = b.email, phone = b.phone;
  ST.bot = { step: null, courseId: null, name: '', email: '', phone: '' };
  return {
    text: `تم تسجيل طلبك يا ${name} ✔\n\nالاسم: ${name}\nالبريد: ${email}\nالموبايل: ${phone}\nالكورس: ${c.name} · ${money(c.price)} ج.م\n\nعشان نفعّل اشتراكك، تواصل مع الرقم ده: ${CONTACT_NUMBER}\n(واتساب أو اتصال) وقولهم إنك سجّلت طلب على المنصة باسمك، وهما يأكدوا الدفع ويفتحوا الكورس على طول.${sent ? '\n\nووصل إشعار للإدارة على البريد كمان.' : ''}`,
    chips: ['تمام هتواصل', 'الكورسات المتاحة']
  };
}
function startSubscribe(c) {
  const b = botState();
  b.name = ''; b.email = ''; b.phone = '';
  b.courseId = c ? c.id : null;
  b.step = null;
  const r = subAsk(b);
  if (c) {
    const preview = setPreview(c);
    const extra = preview ? `\n\n★ وأهو أول فيديوهات الكورس متاحة لك مجانًا في الصفحة الرئيسية (فوق) قبل ما تشترك.` : '';
    r.text = r.text + extra;
  }
  return r;
}

/* ---------- ردود المواضيع ---------- */
function pickRecommend(q) {
  const t = AR_NORM(q);
  const pool = DB.courses;
  const hit = (re) => pool.find(c => re.test(AR_NORM(c.name + ' ' + (c.nameEn || '') + ' ' + (c.desc || ''))));
  if (/(ويب|موقع|ويبسايت|html|css|جافاسكريبت|javascript|فرونت|front|web)/.test(t)) return hit(/ويب|web|html|front|جافا/);
  if (/(بايثون|python|بيانات|data|اتمته)/.test(t)) return hit(/بايثون|python|بيانات|data/);
  if (/(موبايل|تطبيق|ابلكيشن|اندرويد|ايفون|app|mobile)/.test(t)) return hit(/موبايل|تطبيق|app|mobile/);
  return null;
}

function botIntents() {
  return [
    {
      id: 'greet', w: 2.2,
      re: /(السلام عليكم|سلام عليكم|^سلام$|اهلا|هلا|هاي|هاى|hello|\bhi\b|صباح الخير|مساء الخير|ازيك|اخبارك|عامل ايه)/,
      run: () => {
        const h = new Date().getHours();
        const when = h < 12 ? 'صباح الخير' : 'مساء الخير';
        return {
          text: `${when} 👋\nأنا مساعد ${APP_NAME}. أقدر أشرحلك أي كورس بالتفصيل، أقولك الأسعار والامتحانات، أفتحلك معاينة مجانية، وأسجّل طلب اشتراكك.\n\nتحب نبدأ بإيه؟`,
          chips: ['الكورسات المتاحة', 'عايز أشترك', 'فيه معاينة مجانية؟']
        };
      }
    },
    {
      id: 'thanks', w: 2.2,
      re: /(شكرا|شكرًا|تسلم|ميرسي|thanks|thank)/,
      run: () => ({ text: 'العفو، تحت أمرك في أي وقت. لو حابب نكمّل، أقدر أفتحلك معاينة مجانية أو أسجّل اشتراكك في دقيقة.', chips: ['عايز أشترك', 'الكورسات المتاحة'] })
    },
    {
      id: 'subscribe', w: 2.4,
      re: /(اشترك|اشتراك|اسجل|سجلني|التسجيل|انضم|احجز|حابب ادخل الكورس|عايز ادخل الكورس)/,
      run: (q, t, mc) => {
        if (!DB.courses.length) return { text: 'لسه مفيش كورسات مفتوحة للاشتراك. سيب اسمك ورقمك وأول ما تنزل كورسات هنكلمك على طول.', chips: [] };
        return startSubscribe(mc || null);
      }
    },
    {
      id: 'preview', w: 2.0,
      re: /(معاينه|معاينة|تجربه|تجربة|فيديو مجاني|مجانا|مجانًا|preview|اتفرج)/,
      run: (q, t, mc) => {
        if (!DB.settings.freePreview) return { text: 'المعاينة المجانية متوقفة دلوقتي من إدارة المنصة. تقدر تشترك وتشوف الكورس كامل على طول.', chips: ['عايز أشترك'] };
        const c = mc || getCourse(botState().courseId) || DB.courses[0];
        if (!c) return { text: 'لسه مفيش كورسات عليها معاينة.' };
        const vids = previewVideos(c);
        if (!vids.length) return { text: `كورس «${c.name}» لسه مفيش فيه فيديوهات مرفوعة، فمفيش معاينة عليه دلوقتي.`, chips: DB.courses.map(x => x.name) };
        setPreview(c);
        return {
          text: `فتحتلك معاينة كورس «${c.name}» في الصفحة الرئيسية: أول ${vids.length} فيديو بتتفرج عليهم كامل من غير اشتراك.\n\nلو عجبك، اضغط «عايز أشترك» وأنا أسجّل بياناتك.`,
          chips: ['عايز أشترك', 'السعر كام؟']
        };
      }
    },
    {
      id: 'catalog', w: 2.0,
      re: /(الكورسات المتاحه|الكورسات|كورسات|قائمه|list|courses|ايه عندكم|عندكم ايه|المتاح)/,
      run: () => ({ text: catalogText(), chips: courseChips() })
    },
    {
      id: 'price', w: 1.9,
      re: /(بكام|سعر|اسعار|تمن|price|cost|(^|\s)كام(?!\s*(درس|دروس|فيديو|امتحان|ساعه|ساعة))(\s|$))/,
      run: (q, t, mc) => {
        if (!DB.courses.length) return { text: 'لسه مفيش كورسات متاحة، فمفيش أسعار أعرضها دلوقتي.' };
        if (mc) {
          const d = courseDetails(mc);
          return {
            text: `كورس «${mc.name}» بـ ${money(mc.price)} ج.م.\nالسعر شامل ${d.lessons} ${lessonWord(d.lessons)} و${d.exCount} ${examWord(d.exCount)} والشهادة، ومفيش أي مصاريف تانية.`,
            chips: ['عايز أشترك', 'فيه معاينة مجانية؟']
          };
        }
        return {
          text: 'الأسعار الحالية:\n\n' + DB.courses.map(c => `• ${c.name}: ${money(c.price)} ج.م`).join('\n') + '\n\nكل سعر شامل دروس الكورس والامتحانات والشهادة. تحب نبدأ في واحد منهم؟',
          chips: ['عايز أشترك', 'الكورسات المتاحة']
        };
      }
    },
    {
      id: 'details', w: 1.9,
      re: /(تفاصيل|محتوي|محتوى|دروس|منهج|هتعلم|بتعلم|بيدرس|content|داخل الكورس|الكورس ده)/,
      run: (q, t, mc) => {
        const c = mc || getCourse(botState().courseId);
        if (c) return { text: detailsText(c), chips: ['عايز أشترك', 'فيه معاينة مجانية؟'] };
        return { text: 'أنهي كورس تحب تعرف محتواه؟ اكتب اسمه أو اختار من دول:', chips: DB.courses.map(x => x.name) };
      }
    },
    {
      id: 'exams', w: 1.8,
      re: /(امتحان|امتحانات|اختبار|exam|درجات|درجه|تقييم|تست)/,
      run: (q, t, mc) => {
        const c = mc || getCourse(botState().courseId);
        if (c) return { text: examText(c), chips: ['عايز أشترك', 'تفاصيل الكورس'] };
        if (!DB.exams.length) return { text: 'كل كورس فيه امتحانات قصيرة بتتحل من صفحة الكورس، ودرجتك بتظهرلك على طول. قولي الكورس اللي يهمك وأنا أقولك امتحاناته.' };
        return { text: `عندنا ${DB.exams.length} امتحان على المنصة. اختار كورس وأنا أقولك امتحاناته:\n\n` + DB.courses.map(c => `• ${c.name}`).join('\n'), chips: DB.courses.map(x => x.name) };
      }
    },
    {
      id: 'certificate', w: 1.8,
      re: /(شهاده|شهادة|سيرتيفيكيت|certificate|شهادات|verify|اعتماد)/,
      run: () => ({
        text: `الشهادة بتطلع أوتوماتيك لما تخلّص كل دروس الكورس.\n\n• بالإنجليزي وباسمك المسجّل في المنصة\n• فيها اسم الكورس وتاريخ الإتمام ورقم شهادة (WOC-سنة-رقم)\n• عليها اسم المنصة وختم جودة وختم اعتماد\n• بتنزّلها PNG من صفحة الكورس وتطبعها براحتك\n\nعايز تبدأ في كورس يوصلك للشهادة؟`,
        chips: ['عايز أشترك', 'الكورسات المتاحة']
      })
    },
    {
      id: 'payment', w: 1.7,
      re: /(دفع|فودافون|فوري|انستاباي|instapay|محفظه|محفظة|تحويل|pay|فيزا|ادفع)/,
      run: () => ({
        text: 'الدفع بيتم مع إدارة المنصة (فودافون كاش، تحويل بنكي، إنستاباي).\nسجّل بياناتك هنا وأنا أطلعلك رقم التواصل على طول، وهما يأكدوا الدفع ويفتحوا الكورس في نفس اليوم.',
        chips: ['عايز أشترك']
      })
    },
    {
      id: 'contact', w: 1.7,
      re: /(تواصل|رقم|واتساب|اتصل|اداره|إدارة|support|كلم حد|حد يكلمني)/,
      run: () => {
        const b = botState();
        if (b.step) return subAsk(b);
        return {
          text: 'أوصلك بالإدارة في خطوتين: سجّل اسمك وبريدك ورقمك واسم الكورس، وأنا أطلعلك رقم التواصل اللي تكلمهم عليه على طول.',
          chips: ['عايز أشترك']
        };
      }
    },
    {
      id: 'duration', w: 1.7,
      re: /(مده|مدة|كام ساعه|كام ساعة|هخلص امتي|هياخد وقت|duration|ساعات|وقت الكورس)/,
      run: (q, t, mc) => {
        const c = mc || getCourse(botState().courseId) || DB.courses[0];
        if (!c) return { text: 'لسه مفيش كورسات، فمفيش مدة أقولها.' };
        const d = courseDetails(c);
        return {
          text: `كورس «${c.name}» فيه ${d.vidCount} ${videoWord(d.vidCount)} و${d.lessons} ${lessonWord(d.lessons)}. المدة بتعتمد على إيقاعك: لو فرّغت ساعة كل يوم تخلصه في أيام قليلة، وتقدر ترجع لأي درس في أي وقت من غير حد زمني.`,
          chips: ['عايز أشترك', 'تفاصيل الكورس']
        };
      }
    },
    {
      id: 'level', w: 1.7,
      re: /(مبتد[اي]|خبره|خبرة|محتاج اعرف|متطلبات|صعب|سهل|ينفع ليا|من الصفر)/,
      run: (q, t, mc) => {
        const c = mc || getCourse(botState().courseId) || DB.courses[0];
        if (!c) return { text: 'لسه مفيش كورسات مضافة.' };
        const d = courseDetails(c);
        return {
          text: `كورس «${c.name}» مرتب من الأساسيات لفوق${c.desc ? ' (' + c.desc + ')' : ''}.\nمش لازم تكون خبير: ${d.lessons} ${lessonWord(d.lessons)} بيبدأوا من أول خطوة، وأول ${Math.min(3, d.vidCount || 0)} فيديو متاحين مجانًا تجرب بيهم قبل ما تدفع.`,
          chips: ['فيه معاينة مجانية؟', 'عايز أشترك']
        };
      }
    },
    {
      id: 'recommend', w: 1.8,
      re: /(تنصحني|تنصحنى|اختار ايه|اختار انهي|انهي كورس|ابدأ بايه|ابدء بايه|مناسب ليا|انسب|مش عارف اختار|اسهل كورس)/,
      run: (q, t, mc) => {
        if (!DB.courses.length) return { text: 'لسه مفيش كورسات متاحة.' };
        const c = pickRecommend(q) || mc;
        if (c) {
          const d = courseDetails(c);
          return {
            text: `على حسب اللي كتبته، أنسب حاجة عندنا ليك: كورس «${c.name}» بـ ${money(c.price)} ج.م.\n${c.desc ? c.desc + '\n' : ''}${d.lessons} ${lessonWord(d.lessons)} · ${d.exCount} ${examWord(d.exCount)}، وأول ${Math.min(3, d.vidCount)} ${videoWord(Math.min(3, d.vidCount))} متاحين مجانًا تجرب بيهم.`,
            chips: ['عايز أشترك', 'فيه معاينة مجانية؟']
          };
        }
        return {
          text: 'قولي إنت بتحب إيه وأنا أرشحلك: مواقع ويب، بايثون وبيانات، ولا تطبيقات موبايل؟',
          chips: ['مواقع ويب', 'بايثون وبيانات', 'تطبيقات موبايل']
        };
      }
    },
    {
      id: 'files', w: 1.6,
      re: /(ملفات|كود|سورس|source|github|ملف الدرس|تنزيل الملف)/,
      run: () => ({
        text: 'جوه الكورس فيه ملفات كود بتتحمّل من صفحة الدرس بضغطة، وكل فيديو ليه درسه وملفاته.\nملفات الكود بتفتح بعد الاشتراك، وأول فيديوهات الكورس مفتوحة مجانًا للمعاينة.',
        chips: ['فيه معاينة مجانية؟', 'عايز أشترك']
      })
    },
    {
      id: 'progress', w: 1.6,
      re: /(تقدمي|نسبه|نسبة|progress|كملت|فاضل|وصلت فين)/,
      run: () => ({
        text: 'لو عندك حساب طالب: ادخل من «دخول الطالب» وهتلاقي في صفحتك نسبة إتمام الكورس، عدد الدروس اللي خلصتها، درجات الامتحانات، وحالة الشهادة.\nولو لسه مش مشترك، سجّل بياناتك وأنا أظبطك.',
        chips: ['عايز أشترك', 'الكورسات المتاحة']
      })
    },
    {
      id: 'login', w: 1.7,
      re: /(نسيت|الكود|مش عارف ادخل|مش قادر ادخل|login|كود الطالب|مش لاقي كودي|دخول الطالب)/,
      run: () => ({
        text: 'الدخول للطالب بالاسم نفسه اللي اتسجل بيه + كود الطالب (زي A-1) اللي وصلك من الإدارة.\nلو الكود مش معاك، سجّل بياناتك هنا وأنا أوصّلك بالإدارة ترجّعلك الكود.',
        chips: ['عايز أشترك']
      })
    },
    {
      id: 'refund', w: 2.1,
      re: /(استرداد|استرد|ارجاع|إرجاع|ارجع فلوسي|فلوسي ترجع|الغاء|الغي|refund|cancel)/,
      run: () => ({
        text: 'الاشتراك بيتفعّل بعد تأكيد الدفع من الإدارة. أي حالة استرداد أو إلغاء بتتكلم فيها مع الإدارة نفسها، وبتحتاج بيانات طلبك.\nسجّل بياناتك هنا وأنا أطلعلك رقم التواصل.',
        chips: ['عايز أشترك']
      })
    },
    {
      id: 'offline', w: 1.6,
      re: /(انترنت|إنترنت|اوبلاين|offline|بدون نت|نزله علي|تحميل الفيديو|(^|\s)نت(\s|$))/,
      run: () => ({
        text: 'المنصة بتفتح من الملف نفسه على أي جهاز، وكل حاجة محفوظة على جهازك. تشغيل الفيديوهات نفسها محتاج تحمّل الفيديو من صفحة الدرس لو عايز تشوفه بدون نت.',
        chips: ['تفاصيل الكورس', 'عايز أشترك']
      })
    },
    {
      id: 'app', w: 1.5,
      re: /(تطبيق|ابلكيشن|أبلكيشن|app|موبايل|فون|اندرويد|ايفون|ios|android)/,
      run: () => ({
        text: 'المنصة شغالة على الموبايل والكمبيوتر من المتصفح، ومش محتاجة تحميل تطبيق. لو حابب، افتحها من موبايلك وأضفها للشاشة الرئيسية وهتشتغل زي التطبيق.',
        chips: ['الكورسات المتاحة', 'فيه معاينة مجانية؟']
      })
    },
    {
      id: 'discount', w: 1.6,
      re: /(خصم|تخفيض|عرض|كوبون|discount|offer|ارخص|أرخص)/,
      run: () => ({
        text: 'الأسعار المعروضة هي أسعار المنصة الحالية، ومفيش كوبونات على الموقع. أي عرض خاص بيتفق عليه مع الإدارة مباشرة، وسجّل بياناتك وأنا أطلعلك رقم التواصل.',
        chips: ['عايز أشترك', 'الكورسات المتاحة']
      })
    },
    {
      id: 'live', w: 1.5,
      re: /(لايف|محاضره|محاضرة|بث|ميعاد|مواعيد|schedule|حصه|حصة)/,
      run: () => ({
        text: 'الكورسات مسجلة، بتتفرج في أي وقت ومن أي جهاز، ومفيش مواعيد ثابتة تفوتك. الامتحانات كمان بتحلها وقت ما تجهز من صفحة الكورس.',
        chips: ['تفاصيل الكورس', 'عايز أشترك']
      })
    },
    {
      id: 'about', w: 1.5,
      re: /(مين عمل|مين صاحب|عن المنصه|المنصه دي|بتعملوا ايه|who made|مين ورا)/,
      run: () => ({
        text: `${APP_NAME} منصة عربية لتعليم البرمجة، معمولة بأيدي مهندس علي أشرف.\nفيها كورسات فيديو وملفات كود وامتحانات ومتابعة تقدم، وشهادة إتمام معتمدة باسمك في آخر الكورس.`,
        chips: ['الكورسات المتاحة', 'عايز أشترك']
      })
    },
    {
      id: 'help', w: 1.4,
      re: /(مش فاهم|مساعده|مساعدة|ساعدني|help|بتعرف تعمل ايه|بتعرف ايه)/,
      run: () => ({
        text: 'أقدر أساعدك في:\n1) الكورسات المتاحة والأسعار\n2) تفاصيل أي كورس ومحتواه وامتحاناته\n3) معاينة مجانية لأول ٣ فيديوهات\n4) تسجيل طلب اشتراك كامل (اسم، بريد، موبايل، كورس)\n5) الشهادة والدفع والوصول للإدارة\n\nاكتب أي حاجة من دول وأنا معاك.',
        chips: ['الكورسات المتاحة', 'عايز أشترك', 'إزاي أستلم الشهادة؟']
      })
    }
  ];
}

function botFallback(q) {
  const words = String(q).replace(/[؟?!.،,]/g, ' ').trim().split(/\s+/).filter(w => w.length > 2);
  const word = words.slice(-2).join(' ') || String(q).trim();
  const templates = [
    `معلش، مفيش عندي تفاصيل عن «${word}». بس أقدر أقولك الكورسات وأسعارها، أشرحلك محتوى أي كورس، أفتحلك معاينة مجانية، أو أسجّل اشتراكك.`,
    `«${word}» ده مش من الحاجات اللي عندي بياناتها. تحب نتكلم عن كورس معيّن؟ اكتب اسمه أو اختار من تحت.`,
    `سؤالك عن «${word}» محتاج معلومة مش موجودة عندي. أقدر أفيدك في المحتوى والأسعار والمعاينة والشهادة.`,
    `مش لاقي إجابة جاهزة لـ «${word}»، ومش هخترع لك معلومة. أقدر أساعدك في الكورسات والأسعار أو أسجّل طلب اشتراكك.`
  ];
  return { text: vary(templates), chips: ['الكورسات المتاحة', 'عايز أشترك', 'فيه معاينة مجانية؟'] };
}

async function botReply(raw) {
  const q = String(raw || '').trim();
  const t = AR_NORM(q);
  const b = botState();
  const courses = DB.courses;
  const num = /^\d+$/.test(t) ? Number(t) : 0;

  /* ---- خطوات تسجيل الاشتراك ---- */
  if (b.step === 'name') {
    if (q.length < 3 || /^\d+$/.test(t)) return { text: 'اكتب الاسم الكامل بالحروف من فضلك، لأنه هو اللي هيطلع على الشهادة.' };
    b.name = q; b.step = null;
    return subAsk(b);
  }
  if (b.step === 'email') {
    if (!EMAIL_RE.test(q)) return { text: 'البريد شكله مش مظبوط. اكتبه بالشكل ده: name@example.com' };
    b.email = q.trim(); b.step = null;
    return subAsk(b);
  }
  if (b.step === 'phone') {
    const p = q.replace(/[^\d+]/g, '');
    if (!/^\+?\d{8,15}$/.test(p)) return { text: 'رقم الموبايل لازم أرقام (من 8 لـ 15 رقم). جرّب تاني.' };
    b.phone = p; b.step = null;
    return subAsk(b);
  }
  if (b.step === 'course') {
    const c = matchCourse(q) || (num && courses[num - 1]) || null;
    if (!c) return { text: 'محتاج أعرف الكورس بالظبط. اختار من القائمة أو اكتب اسمه زي ما هو:', chips: courses.map(x => x.name) };
    b.courseId = c.id; b.step = null;
    return subAsk(b);
  }

  const mc = matchCourse(q);
  if (num && courses[num - 1]) return { text: detailsText(courses[num - 1]), chips: ['عايز أشترك', 'فيه معاينة مجانية؟'] };

  /* ---- اختيار أفضل موضوع بالتنقيط ---- */
  let best = null, bestScore = 0;
  for (const it of botIntents()) {
    const hits = t.match(new RegExp(it.re.source, 'g'));
    if (!hits) continue;
    let sc = it.w + Math.min(0.6, (hits.length - 1) * 0.2);
    if (mc && (it.id === 'details' || it.id === 'price' || it.id === 'exams' || it.id === 'preview')) sc += 0.4;
    if (sc > bestScore) { bestScore = sc; best = it; }
  }
  if (!best && mc) best = botIntents().find(it => it.id === 'details') || null;
  if (best) {
    let r = best.run(q, t, mc);
    if (r && typeof r.then === 'function') r = await r;
    ST.lastTopic = best.id;
    r = r || { text: '' };
    if (mc && best.id !== 'subscribe' && best.id !== 'preview' && DB.settings.freePreview && previewVideos(mc).length) {
      if (setPreview(mc)) {
        const n = previewVideos(mc).length;
        r.text = r.text + `\n\n★ وعرضتلك أول ${n} ${videoWord(n)} من كورس «${mc.name}» في الصفحة الرئيسية، تقدر تتفرج عليهم دلوقتي قبل ما تشترك.`;
      }
    }
    return r;
  }
  return botFallback(q);
}

/* ================= الدخول والتسجيل ================= */
async function studentLogin() {
  const n = ($('#sName').value || '').trim();
  const cRaw = ($('#sCode').value || '').trim();
  const errEl = $('#sErr');
  if (!n || !cRaw) { errEl.textContent = 'اكتب بيانات الدخول أولاً'; return; }

  // المدير يستخدم نفس حقلي الدخول: البريد الإلكتروني + كلمة مرور Supabase Auth.
  // الطالب يستمر في الدخول بالطريقة الحالية: الاسم + كود الطالب.
  const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(n);
  if (looksLikeEmail) {
    const btn = document.querySelector('.student-entry button.full');
    if (btn) btn.disabled = true;
    errEl.textContent = '';
    try {
      const { error } = await sb.auth.signInWithPassword({ email: n, password: cRaw });
      if (error) throw error;
      try {
        await loadAdmin();
      } catch (loadError) {
        await sb.auth.signOut();
        throw loadError;
      }
      SESSION = { role: 'admin' };
      sess();
      ST = {};
      VIEW = 'dashboard';
      toast('تم تسجيل دخول المدير بنجاح');
      render();
    } catch (e) {
      console.error(e);
      if (btn) btn.disabled = false;
      errEl.textContent = 'بيانات الدخول غير صحيحة أو تعذر فتح الحساب';
      shake('.student-entry');
    }
    return;
  }

  const c = cRaw.toUpperCase();
  const { data, error } = await sb.rpc('student_login', { p_name: n, p_code: c });
  if (error || !data) { errEl.textContent = 'الاسم أو الكود غير صحيح · راجع البيانات مع إدارة المنصة'; shake('.student-entry'); return; }
  SESSION = { role: 'student', id: data.id, code: c };
  sess();
  ST = {};
  const ok = await loadStudent();
  if (!ok) { SESSION = null; sess(); errEl.textContent = 'مش قادر أفتح حسابك دلوقتي · جرّب تاني'; return; }
  const s = getStudent(SESSION.id);
  if (s.paid) {
    ST.courseId = s.courseId;
    ST.stab = 'lessons';
    VIEW = 'scourse';
    toast('أهلاً ' + s.name + ' · الكورس مفتوح لك');
  } else {
    VIEW = 'student';
  }
  render();
}
function adminEntry() { /* تم إلغاء مدخل المدير المنفصل؛ الدخول من نموذج الدخول الرئيسي. */ }
function authPage(inner) {
  return `<div class="auth-page"><div class="card glass auth-card">
    <div class="auth-logo"><span class="logo-mark">&lt;/&gt;</span>
      <div class="brand-txt"><b>${APP_NAME}</b><small>WORLD OF CODES</small></div></div>
    ${inner}</div></div>`;
}
function renderAlogin() {
  $('#app').innerHTML = authPage(`<h2>لوحة المدير</h2>
    <p class="muted small">ادخل بالإيميل والباسورد بتوعك.</p>
    <input id="alE" type="email" placeholder="الإيميل" autocomplete="username" style="margin:12px 0;direction:ltr;text-align:left">
    <input id="al" type="password" placeholder="الباسورد" autocomplete="current-password" onkeydown="if(event.key==='Enter')adminLogin()">
    <button class="full" style="margin-top:12px" onclick="adminLogin()">دخول</button>
    <p id="alErr" class="err"></p>
    <button class="ghost full" style="margin-top:8px" onclick="VIEW='home';render()">رجوع</button>`);
}
async function adminLogin() {
  const email = ($('#alE').value || '').trim(), pass = $('#al').value || '';
  const btn = document.querySelector('.auth-card button.full');
  if (btn) btn.disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email, password: pass });
  if (error) {
    if (btn) btn.disabled = false;
    $('#alErr').textContent = 'الإيميل أو الباسورد غلط';
    shake('.auth-card');
    return;
  }
  try { await loadAdmin(); } catch (e) { console.error(e); toast('مش قادر أحمّل البيانات من السيرفر'); if (btn) btn.disabled = false; return; }
  SESSION = { role: 'admin' };
  sess();
  VIEW = 'dashboard';
  render();
}

/* ================= هيكل المدير ================= */
function shell(active, body) {
  const nav = [
    ['dashboard', '~', 'لوحة التحكم'],
    ['courses', '{}', 'الكورسات'],
    ['dms', '@', 'رسائل الطلاب'],
    ['inquiries', '!', 'طلبات الاشتراك'],
    ['settings', '#', 'الإعدادات'],
    ['paths', '/', 'المسارات'],
    ['shorts', '>', 'الشورتس'],
    ['challenges', '*', 'التحديات'],
    ['teams', '+', 'الفرق'],
    ['results', '%', 'نتايج التحديات'],
    ['vault', '$', 'الخزنة'],
    ['workspace', '⌘', 'المشاريع والمهام'],
    ['arena', '⚡', 'ساحة المطورين']
  ];
  return `<div class="app-shell">
    <aside class="side">
      <div class="brand-lg">
        <span class="logo-mark">&lt;/&gt;</span>
        <div class="brand-txt"><b>${APP_NAME}</b><small>ADMIN PANEL</small></div>
      </div>
      ${nav.map(([k, g, l]) => `<button class="nav ${active === k ? 'on' : ''}" onclick="go('${k}')"><span class="glyph">${g}</span>${l}</button>`).join('')}
      <button class="ghost nav nav-out" onclick="logout()"><span class="glyph">x</span>خروج</button>
    </aside>
    <main class="main"><div class="page">${body}</div></main>
  </div>`;
}

/* ================= حساب حالة الطالب ================= */
function lessonDone(sid, l) {
  const p = DB.progress[sid + '|' + l.id];
  if (!p) return false;
  if (l.type === 'video') return (p.pct || 0) >= 100;
  return !!p.done;
}
function courseProgress(sid, cid) {
  const ls = courseLessons(cid).filter(l => l.type !== 'book');
  const done = ls.filter(l => lessonDone(sid, l)).length;
  return { total: ls.length, done, pct: ls.length ? Math.round(done / ls.length * 100) : 0, complete: ls.length > 0 && done === ls.length };
}
function studentStats(sid) {
  const s = getStudent(sid);
  if (!s) return null;
  const lessons = courseLessons(s.courseId);
  const vids = lessons.filter(l => l.type === 'video');
  const pcts = vids.map(l => (DB.progress[sid + '|' + l.id] || {}).pct || 0);
  const avgWatch = vids.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / vids.length) : 0;
  const doneLessons = lessons.filter(l => lessonDone(sid, l)).length;
  const exams = DB.exams.filter(e => e.courseId === s.courseId);
  const grades = DB.grades.filter(g => g.studentId === sid);
  const examAvg = grades.length ? Math.round(grades.reduce((a, g) => a + (g.max ? g.score / g.max * 100 : 0), 0) / grades.length) : 0;
  const started = pcts.some(p => p > 0) || grades.length > 0 || doneLessons > 0;
  const acts = Object.keys(DB.progress).filter(k => k.startsWith(sid + '|')).map(k => DB.progress[k].at || 0)
    .concat(grades.map(g => g.date || 0), [s.createdAt || 0]);
  const lastAt = Math.max.apply(null, acts.length ? acts : [0]);
  const cert = DB.certs.find(x => x.studentId === sid && x.courseId === s.courseId) || null;
  const missedExams = exams.filter(e => !grades.some(g => g.examId === e.id));
  return {
    s, lessons, vids, avgWatch, doneLessons, exams, grades, examAvg, started, lastAt, cert, missedExams,
    progress: courseProgress(sid, s.courseId)
  };
}

/* ================= لوحة التحكم ================= */
function renderDashboard() {
  const all = DB.students.map(s => studentStats(s.id)).filter(Boolean);
  const paid = all.filter(x => x.s.paid).length;
  const avgWatchAll = all.length ? Math.round(all.reduce((a, x) => a + x.avgWatch, 0) / all.length) : 0;
  const perCourse = DB.courses.map(c => {
    const rows = all.filter(x => x.s.courseId === c.id);
    const w = rows.length ? Math.round(rows.reduce((a, x) => a + x.avgWatch, 0) / rows.length) : 0;
    return { c, count: rows.length, paid: rows.filter(x => x.s.paid).length, avgWatch: w };
  });
  const byCount = [...perCourse].sort((a, b) => b.count - a.count || b.avgWatch - a.avgWatch);
  const byWatch = [...perCourse].filter(x => x.c.letter).sort((a, b) => b.avgWatch - a.avgWatch || b.count - a.count);
  const idle = all.filter(x => !x.started);
  const noExam = all.filter(x => x.started && x.missedExams.length > 0);

  const barList = (rows, key) => rows.length ? rows.map(r => `
    <div class="lesson-item">
      <span class="letter sm-l">${esc(r.c.letter)}</span>
      <div class="grow">
        <div class="row between" style="gap:6px"><b class="small">${esc(r.c.name)}</b><span class="muted small">${key === 'count' ? r.count + ' طالب' : r.avgWatch + '%'}</span></div>
        <div class="bar"><div style="width:${key === 'count' ? (r.count ? Math.max(6, Math.round(r.count / Math.max(1, byCount[0].count) * 100)) : 0) : r.avgWatch}%"></div></div>
      </div>
    </div>`).join('') : '<p class="muted small">لسه مفيش بيانات.</p>';

  const followRows = all.slice().sort((a, b) => (a.started - b.started) || (b.missedExams.length - a.missedExams.length) || (a.avgWatch - b.avgWatch)).slice(0, 12).map(x => `
    <tr>
      <td><span class="code">${esc(x.s.code)}</span> ${esc(x.s.name)}</td>
      <td class="muted small">${esc(getCourse(x.s.courseId)?.name || '-')}</td>
      <td style="min-width:120px"><div class="bar" style="margin:0"><div style="width:${x.avgWatch}%"></div></div><small class="muted">${x.avgWatch}%</small></td>
      <td>${x.grades.length}/${x.exams.length}</td>
      <td>${!x.started ? '<span class="pill bad">لسه مابدأش</span>' : x.missedExams.length ? '<span class="pill bad">ماحضرش امتحان</span>' : '<span class="pill ok">منتظم</span>'}</td>
      <td><button class="ghost sm" onclick="openProfile('${x.s.id}')">ملف الطالب</button></td>
    </tr>`).join('');

  $('#app').innerHTML = shell('dashboard', `
    <div class="row between" style="margin-bottom:16px">
      <h2 class="ph" style="margin:0"><span class="hash">#</span> لوحة التحكم</h2>
      <div class="top-actions">
        <button class="ghost sm" onclick="VIEW='home';render()">معاينة المنصة</button>
        <button class="sm" onclick="go('courses')">إدارة الكورسات</button>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat"><small>إجمالي الطلاب</small><b>${all.length}</b><span class="spark">${paid} دافع · ${all.length - paid} لسه</span></div>
      <div class="stat"><small>الكورسات</small><b>${DB.courses.length}</b><span class="spark">${DB.lessons.length} درس مرفوع</span></div>
      <div class="stat"><small>متوسط المشاهدة</small><b>${avgWatchAll}%</b><span class="spark">على مستوى المنصة</span></div>
      <div class="stat"><small>الشهادات الصادرة</small><b>${DB.certs.length}</b><span class="spark">${all.filter(x => x.progress.complete).length} طالب خلّص</span></div>
      <div class="stat"><small>طلبات اشتراك جديدة</small><b>${DB.inquiries.filter(i => i.status === 'new').length}</b><span class="spark">${DB.inquiries.length} طلب إجمالي</span></div>
    </div>

    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
      <div class="card">
        <h3>أكتر كورس فيه طلاب</h3>
        ${byCount.length && byCount[0].count ? `<p class="muted small" style="margin-top:-4px">الأول: <b style="color:var(--acc2)">${esc(byCount[0].c.name)}</b> · ${byCount[0].count} طالب</p>` : ''}
        ${barList(byCount, 'count')}
      </div>
      <div class="card">
        <h3>أعلى نسبة مشاهدة</h3>
        ${byWatch.length && byWatch[0].avgWatch ? `<p class="muted small" style="margin-top:-4px">الأول: <b style="color:var(--acc2)">${esc(byWatch[0].c.name)}</b> · ${byWatch[0].avgWatch}%</p>` : ''}
        ${barList(byWatch, 'watch')}
      </div>
    </div>

    <div class="card">
      <div class="row between" style="margin-bottom:10px">
        <h3 style="margin:0">طلاب محتاجين متابعة</h3>
        <span class="muted small">${idle.length} لسه مابدأوش · ${noExam.length} ماحضروش امتحانات</span>
      </div>
      <div class="tbl"><table>
        <tr><th>الطالب</th><th>الكورس</th><th>المشاهدة</th><th>امتحانات</th><th>الحالة</th><th></th></tr>
        ${followRows || '<tr><td colspan="6" class="muted">لسه مفيش طلاب مسجلين.</td></tr>'}
      </table></div>
    </div>

    <div class="card">
      <h3>آخر طلبات الاشتراك</h3>
      ${DB.inquiries.slice(0, 5).map(i => `<div class="lesson-item">
        <div class="grow"><b>${esc(i.name)}</b> <span class="muted small">· ${esc(i.courseName || '')}</span>
          <div class="muted small">${esc(i.phone || '')} · ${esc(i.email || '')}</div></div>
        <span class="pill ${i.status === 'replied' ? 'ok' : 'bad'}">${i.status === 'replied' ? 'تم الرد' : 'جديد'}</span>
        <button class="ghost sm" onclick="go('inquiries')">فتح</button>
      </div>`).join('') || '<p class="muted small">مفيش طلبات لسه.</p>'}
    </div>`);
}

/* ================= الكورسات ================= */
function renderCourses() {
  const cards = DB.courses.map((c, i) => {
    const sts = courseStudents(c.id);
    const paidCount = sts.filter(s => s.paid).length;
    const rows = sts.map(s => studentStats(s.id)).filter(Boolean);
    const avg = rows.length ? Math.round(rows.reduce((a, x) => a + x.avgWatch, 0) / rows.length) : 0;
    return `<div class="card course-card reveal" style="--d:${(i % 6) * .05}s">
      <div class="row"><span class="letter">${esc(c.letter)}</span>
        <div class="grow"><h3>${esc(c.name)}</h3><div class="muted small">${esc(c.desc || '')}</div></div></div>
      <div class="stats">
        <div><b>${sts.length}</b><small>طالب</small></div>
        <div><b>${paidCount}</b><small>دفعوا</small></div>
        <div><b>${money(c.price)}</b><small>ج.م</small></div>
        <div><b>${avg}%</b><small>مشاهدة</small></div>
      </div>
      <div class="row"><button onclick="openCourse('${c.id}')">إدارة الكورس</button>
        <button class="ghost sm danger-txt" onclick="delCourse('${c.id}')">حذف</button></div>
    </div>`;
  }).join('');
  $('#app').innerHTML = shell('courses', `
    <h2 class="ph"><span class="hash">#</span> الكورسات</h2>
    <div class="card">
      <h3>كورس جديد</h3>
      <div class="row">
        <input id="cName" class="grow" placeholder="اسم الكورس">
        <input id="cPrice" type="number" min="0" placeholder="السعر ج.م" style="max-width:150px">
        <input id="cDesc" class="grow" placeholder="وصف مختصر (اختياري)">
        <input id="cNameEn" class="grow" placeholder="Course name in English (for the certificate)" style="direction:ltr;text-align:left">
        <button onclick="addCourse()">+ إضافة</button>
      </div>
      <p class="muted small" style="margin:10px 0 0">كل كورس بياخد حرف مميز (A, B, C...) وأكواد طلابه بتبدأ بيه.</p>
    </div>
    <div class="grid">${cards || '<p class="muted">ابدأ بإضافة أول كورس.</p>'}</div>`);
  revealInit();
}
function addCourse() {
  const name = $('#cName').value.trim();
  if (!name) return toast('اكتب اسم الكورس');
  DB.courses.push({ id: uid(), name, nameEn: ($('#cNameEn').value || '').trim(), price: Number($('#cPrice').value) || 0, desc: $('#cDesc').value.trim(), letter: nextLetter(), createdAt: Date.now() });
  save(); toast('تم إنشاء الكورس'); render();
}
function delCourse(id) {
  if (!confirm('حذف الكورس وكل طلابه ومحتواه وامتحاناته وشاته؟')) return;
  const sIds = courseStudents(id).map(s => s.id);
  courseLessons(id).forEach(l => delFile(l.fileId));
  DB.messages.filter(m => m.fileId && (m.channel === 'c:' + id || sIds.some(sid => m.channel === 'd:' + sid))).forEach(m => delFile(m.fileId));
  const exIds = DB.exams.filter(e => e.courseId === id).map(e => e.id);
  DB.courses = DB.courses.filter(c => c.id !== id);
  DB.students = DB.students.filter(s => s.courseId !== id);
  DB.lessons = DB.lessons.filter(l => l.courseId !== id);
  DB.exams = DB.exams.filter(e => e.courseId !== id);
  DB.grades = DB.grades.filter(g => !exIds.includes(g.examId) && !sIds.includes(g.studentId));
  DB.messages = DB.messages.filter(m => m.channel !== 'c:' + id && !sIds.some(sid => m.channel === 'd:' + sid));
  DB.certs = DB.certs.filter(x => x.courseId !== id);
  sIds.forEach(sid => Object.keys(DB.progress).forEach(k => { if (k.startsWith(sid + '|')) delete DB.progress[k]; }));
  save(); render();
}
function openCourse(id) { ST.courseId = id; ST.ctab = 'students'; VIEW = 'course'; render(); }
function setPrice(cid) {
  const c = getCourse(cid);
  c.price = Number($('#price').value) || 0;
  const en = $('#cNameEn');
  if (en) c.nameEn = en.value.trim();
  save(); toast('تم حفظ بيانات الكورس'); render();
}

function renderCourse() {
  const c = getCourse(ST.courseId);
  if (!c) { VIEW = 'courses'; return render(); }
  const t = ST.ctab || 'students';
  const tabs = [['students', 'الطلاب'], ['content', 'المحتوى'], ['exams', 'الامتحانات'], ['progress', 'التقدم'], ['chat', 'الشات']];
  const bodies = { students: studentsTab, content: contentTab, exams: examsTab, progress: progressTab };
  const body = t === 'chat' ? '<div class="card"><div id="chatBox"></div></div>' : bodies[t](c);
  $('#app').innerHTML = shell('courses', `
    <div class="row"><button class="ghost sm" onclick="go('courses')">← كل الكورسات</button></div>
    <div class="card course-head" style="margin-top:14px">
      <span class="letter">${esc(c.letter)}</span>
      <div class="grow"><h2 style="margin:0">${esc(c.name)}</h2>
        <div class="muted small">${courseStudents(c.id).length} طالب · ${courseLessons(c.id).length} درس${c.desc ? ' · ' + esc(c.desc) : ''}</div></div>
      <div class="row">
        <input id="cNameEn" value="${esc(c.nameEn || '')}" placeholder="English course name" style="direction:ltr;text-align:left;max-width:230px">
        <input id="price" type="number" min="0" value="${c.price}" style="max-width:120px">
        <button class="sm" onclick="setPrice('${c.id}')">حفظ</button></div>
    </div>
    <div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${t === k ? 'on' : ''}" onclick="ST.ctab='${k}';render()">${l}</button>`).join('')}</div>
    ${body}`);
  if (t === 'chat') startChat('c:' + c.id, true);
}

/* --- طلاب الكورس --- */
function studentsTab(c) {
  const sts = courseStudents(c.id);
  const rows = sts.map((s, i) => {
    const st = studentStats(s.id);
    return `<tr class="rowin" style="--d:${(i % 10) * .03}s">
      <td><span class="code">${esc(s.code)}</span></td>
      <td><a href="javascript:void(0)" onclick="openProfile('${s.id}')" style="text-decoration:none;color:var(--txt)"><b>${esc(s.name)}</b></a>
        <div class="muted small">${esc(s.phone || 'بدون موبايل')}</div></td>
      <td>${st.avgWatch}%<div class="bar" style="margin-top:4px"><div style="width:${st.avgWatch}%"></div></div></td>
      <td>${st.grades.length}/${st.exams.length}</td>
      <td><button class="pill click ${s.paid ? 'ok' : 'bad'}" onclick="togglePaid('${s.id}')">${s.paid ? '✔ دفع' : '✖ لم يدفع'}</button></td>
      <td><div class="row" style="gap:6px">
        <button class="ghost sm" onclick="openProfile('${s.id}')">الملف</button>
        <button class="ghost sm" onclick="dlCard('${s.id}')">بطاقة</button>
        <button class="ghost sm danger-txt" onclick="delStudent('${s.id}')">حذف</button>
      </div></td>
    </tr>`;
  }).join('');
  return `<div class="card"><h3>تسجيل طالب في ${esc(c.name)}</h3>
      <div class="row">
        <input id="nName" class="grow" placeholder="اسم الطالب">
        <input id="nPhone" placeholder="الموبايل (اختياري)" style="max-width:180px">
        <input id="nNameEn" placeholder="Name in English (certificate)" style="direction:ltr;text-align:left;max-width:250px">
        <button onclick="addStudent('${c.id}')">+ إضافة وتوليد الكود</button>
      </div></div>
    <div class="card">
      <div class="row between" style="margin-bottom:10px">
        <h3 style="margin:0">الطلاب (${sts.length})</h3>
        ${sts.length ? `<button class="ghost sm" onclick="zipCards('${c.id}')">↓ كل البطاقات ZIP</button>` : ''}
      </div>
      <div class="tbl"><table>
        <tr><th>الكود</th><th>الاسم</th><th>المشاهدة</th><th>امتحانات</th><th>الدفع</th><th></th></tr>
        ${rows || '<tr><td colspan="6" class="muted">لا يوجد طلاب في الكورس بعد.</td></tr>'}
      </table></div>
    </div>`;
}
function addStudent(cid) {
  const name = $('#nName').value.trim();
  if (!name) return toast('اكتب اسم الطالب');
  const c = getCourse(cid);
  const code = nextCode(c);
  const nameEn = ($('#nNameEn') && $('#nNameEn').value || '').trim();
  DB.students.push({ id: uid(), name, nameEn, phone: $('#nPhone').value.trim(), courseId: cid, code, paid: false, createdAt: Date.now() });
  save(); toast('تم تسجيل ' + name + ' · الكود ' + code); render();
}
function togglePaid(id) {
  const s = getStudent(id);
  s.paid = !s.paid;
  if (s.paid) s.paidAt = Date.now();
  save();
  toast(s.paid ? 'تم تأكيد الدفع ✔ · الكورس اتفتح للطالب' : 'تم إلغاء الدفع');
  render();
}
function delStudent(id) {
  if (!confirm('حذف الطالب وكل بياناته؟')) return;
  const s = getStudent(id);
  DB.students = DB.students.filter(x => x.id !== id);
  DB.grades = DB.grades.filter(g => g.studentId !== id);
  DB.messages = DB.messages.filter(m => m.channel !== 'd:' + id);
  DB.certs = DB.certs.filter(x => x.studentId !== id);
  Object.keys(DB.progress).forEach(k => { if (k.startsWith(id + '|')) delete DB.progress[k]; });
  save(); toast('تم حذف ' + (s?.name || 'الطالب')); render();
}
function cardText(s, c) {
  return `بطاقة الطالب · ${APP_NAME}
━━━━━━━━━━━━━━━━━━
الاسم: ${s.name}
الكود: ${s.code}
الكورس: ${c ? c.name : '-'}
الموبايل: ${s.phone || '-'}

لتسجيل الدخول: اكتب اسمك والكود في الصفحة الرئيسية للمنصة.
`;
}
function dlCard(id) {
  const s = getStudent(id);
  const c = getCourse(s.courseId);
  download(new Blob(['\ufeff' + cardText(s, c)], { type: 'text/plain;charset=utf-8' }), `${s.code} - ${s.name}.txt`);
}
function zipCards(cid) {
  const c = getCourse(cid);
  const entries = courseStudents(cid).map(s => ({ name: `${s.code} - ${s.name}.txt`, data: new TextEncoder().encode('\ufeff' + cardText(s, c)) }));
  download(makeZip(entries), `${c.letter}-cards.zip`);
}
/* --- المحتوى (فيديوهات / ملفات / نصوص) --- */
function contentTab(c) {
  const ls = courseLessons(c.id);
  return `
    <label class="drop" id="dropV" ondragover="dragOn(event,'dropV')" ondragleave="dragOff('dropV')" ondrop="dropVideos(event,'${c.id}')">
      <input type="file" accept="video/*" multiple hidden onchange="uploadVideos(this.files,'${c.id}')">
      <div class="drop-ico">▶</div>
      <div><b>اسحب الفيديوهات هنا</b> أو <span class="link-txt" style="color:var(--acc2)">اختار من جهازك</span></div>
      <small class="muted">تقدر ترفع أكتر من فيديو مرة واحدة · أول فيديو هو اللي يظهر كمعاينة مجانية</small>
      <div class="bar" style="width:min(420px,100%)"><div id="upBar"></div></div>
      <div id="upTxt" class="muted small"></div>
    </label>
    <div class="card"><h3>إضافة ملف أو نص</h3>
      <div class="row">
        <input id="lTitle" class="grow" placeholder="العنوان">
        <select id="lType" style="max-width:180px" onchange="lTypeChange(this.value)">
          <option value="file">ملف (PDF / كود)</option>
          <option value="book">كتاب شرح (PDF)</option>
          <option value="text">نص / شرح</option>
        </select>
      </div>
      <div class="row" style="margin-top:10px" id="lExtra"><input type="file" id="lFile" class="grow"></div>
      <div class="row" style="margin-top:12px"><button onclick="addLesson('${c.id}')">إضافة</button></div>
    </div>
    <div class="grid">${ls.map((l, i) => lessonCard(l, i)).join('') || '<p class="muted">لا توجد محتويات بعد.</p>'}</div>`;
}
function lessonCard(l, i) {
  const icon = l.type === 'video' ? '▶' : l.type === 'file' ? '▤' : l.type === 'book' ? '📕' : '✎';
  const kind = l.type === 'video' ? 'فيديو' : l.type === 'file' ? 'ملف' : l.type === 'book' ? 'كتاب' : 'نص';
  return `<div class="card lesson" style="--d:${(i % 8) * .04}s">
    <div class="lic">${icon}</div>
    <div class="grow"><b>${esc(l.title)}</b>
      <div class="muted small"><span class="chip-mono">${kind}</span> ${l.fileName ? esc(l.fileName) : ''}</div></div>
    <button class="ghost sm" onclick="renameLesson('${l.id}')">تعديل الاسم</button>
    <button class="ghost sm danger-txt" onclick="delLesson('${l.id}')">حذف</button>
  </div>`;
}
function renameLesson(id) {
  const l = DB.lessons.find(x => x.id === id);
  if (!l) return;
  openModal(`<div class="row between"><h3 style="margin:0">تعديل اسم الدرس</h3>
      <button class="ghost sm" onclick="closeModal()">✕</button></div>
    <input id="lesName" value="${esc(l.title)}" style="margin-top:14px">
    <div class="row" style="margin-top:12px"><button onclick="saveLessonName('${id}')">حفظ</button>
      <button class="ghost" onclick="closeModal()">إلغاء</button></div>`, 'narrow');
  setTimeout(() => { const el = $('#lesName'); if (el) { el.focus(); el.select(); } }, 120);
}
function saveLessonName(id) {
  const l = DB.lessons.find(x => x.id === id);
  if (!l) return;
  const v = ($('#lesName').value || '').trim();
  if (!v) return toast('اكتب اسم الدرس');
  l.title = v;
  save();
  closeModal();
  toast('تم تعديل اسم الدرس');
  render();
}

function dragOn(e, id) { e.preventDefault(); const el = document.getElementById(id); if (el) el.classList.add('over'); }
function dragOff(id) { const el = document.getElementById(id); if (el) el.classList.remove('over'); }
function dropVideos(e, cid) { e.preventDefault(); dragOff('dropV'); uploadVideos(e.dataTransfer.files, cid); }
function setUp(txt, pct) {
  const t = $('#upTxt'), b = $('#upBar');
  if (t) t.textContent = txt;
  if (b) b.style.width = pct + '%';
}
async function uploadVideos(files, cid) {
  const list = Array.from(files).filter(f => f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/i.test(f.name));
  if (!list.length) return toast('اختار ملفات فيديو');
  let i = 0;
  for (const f of list) {
    i++;
    setUp(`جاري رفع ${i} من ${list.length}: ${f.name}`, Math.round((i - .5) / list.length * 100));
    const l = { id: uid(), courseId: cid, type: 'video', title: f.name.replace(/\.[^.]+$/, ''), fileId: uid(), fileName: f.name, createdAt: Date.now() };
    try { await putFile(l.fileId, f); } catch (e) { toast('مش قادر أرفع ' + f.name); continue; }
    DB.lessons.push(l);
    save();
    setUp(`تم ${i} من ${list.length}`, Math.round(i / list.length * 100));
  }
  toast('تم رفع ' + list.length + ' فيديو');
  render();
}
function lTypeChange(v) {
  $('#lExtra').innerHTML = v === 'text'
    ? '<textarea id="lText" rows="4" placeholder="اكتب المحتوى"></textarea>'
    : '<input type="file" id="lFile" class="grow">';
}
async function addLesson(cid) {
  const title = $('#lTitle').value.trim(), type = $('#lType').value;
  if (!title) return toast('اكتب العنوان');
  const l = { id: uid(), courseId: cid, title, type, createdAt: Date.now() };
  if (type === 'text') {
    l.text = $('#lText') ? $('#lText').value : '';
    if (!l.text.trim()) return toast('اكتب المحتوى');
  } else {
    const f = $('#lFile').files[0];
    if (!f) return toast('اختار الملف');
    l.fileId = uid();
    l.fileName = f.name;
    try { await putFile(l.fileId, f); } catch (e) { return toast('مش قادر أرفع الملف'); }
  }
  DB.lessons.push(l);
  save(); toast('تمت الإضافة'); render();
}
function delLesson(id) {
  if (!confirm('حذف المحتوى؟')) return;
  const l = DB.lessons.find(x => x.id === id);
  if (l) delFile(l.fileId);
  DB.lessons = DB.lessons.filter(x => x.id !== id);
  Object.keys(DB.progress).forEach(k => { if (k.endsWith('|' + id)) delete DB.progress[k]; });
  save(); render();
}

/* --- الامتحانات --- */
function parseQuestions(text) {
  return String(text || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const p = l.split('|').map(s => s.trim());
    return { type: 'mcq', q: p[0], opts: p.slice(1, 5).filter(Boolean), correct: Math.max(0, (parseInt(p[5]) || 1) - 1) };
  }).filter(q => q.q && q.opts.length >= 2 && q.correct < q.opts.length);
}
function parseExam(text) {
  const t = String(text || '').trim();
  if (t.startsWith('[')) {
    try {
      return JSON.parse(t).map(x => ({
        q: String(x.q || x.question || ''),
        opts: (x.opts || x.options || []).map(String),
        correct: Math.max(0, (Number(x.correct) || 1) - 1)
      })).filter(q => q.q && q.opts.length >= 2 && q.correct < q.opts.length);
    } catch (e) { return []; }
  }
  return parseQuestions(text);
}
function examsTab(c) {
  const exs = DB.exams.filter(e => e.courseId === c.id);
  const grades = ST.gradeExam && exs.some(e => e.id === ST.gradeExam) ? gradesCard(c, ST.gradeExam) : '';
  const d = ST.exDraft && ST.exDraft.cid === c.id ? ST.exDraft : null;
  return `
    ${examBuilderV2(c)}
    <div class="card">
      <details class="fmt"><summary class="muted" style="cursor:pointer">أو اكتب امتحان اختيار من متعدد يدوي</summary>
        <input id="exTitle" placeholder="عنوان الامتحان" style="margin:12px 0">
        <textarea id="exQ" rows="6" placeholder="ما هو ناتج 2+2؟ | 3 | 4 | 5 | 6 | 2"></textarea>
        <button style="margin-top:12px" onclick="addExamManual('${c.id}')">حفظ الامتحان</button>
      </details>
    </div>
    <div class="grid">${exs.map((ex, i) => `<div class="card" style="--d:${(i % 6) * .04}s">
      <h3>${esc(ex.title)}</h3><p class="muted small">${ex.questions.length} سؤال · ${DB.grades.filter(g => g.examId === ex.id).length} تسليم</p>
      <div class="row"><button class="sm" onclick="ST.gradeExam='${ex.id}';render()">الدرجات</button>
        <button class="ghost sm danger-txt" onclick="delExam('${ex.id}')">حذف</button></div></div>`).join('') || '<p class="muted">لا توجد امتحانات.</p>'}</div>
    ${grades}`;
}

function parseAnswerKey(text) {
  const norm = String(text || '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const found = {};
  const bad = [];
  norm.split('\n').map(l => l.trim()).filter(Boolean).forEach(line => {
    const m = line.match(/^(\d{1,3})\s*[\).\-:：]\s*(.+)$/);
    if (!m) return;
    const n = Number(m[1]);
    const v = m[2].trim();
    const mod = v.match(/^الإجابة النموذجية\s*[:：]?\s*([\s\S]*)$/);
    let item = null;
    if (mod) item = { type: 'essay', model: mod[1].trim() };
    else if (/^[A-Ea-e]$/.test(v)) {
      const c = v.toUpperCase().charCodeAt(0) - 65;
      item = { type: 'mcq', correct: c, opts: Array.from({ length: Math.max(4, c + 1) }, (_, k) => String.fromCharCode(65 + k)) };
    }
    else if (/^(صح|صحيح|true|t)$/i.test(v)) item = { type: 'mcq', correct: 0, opts: ['صح', 'غلط'] };
    else if (/^(غلط|خطأ|خطا|false|f)$/i.test(v)) item = { type: 'mcq', correct: 1, opts: ['صح', 'غلط'] };
    if (item) found[n] = item; else bad.push(line);
  });
  const nums = Object.keys(found).map(Number);
  const N = nums.length ? Math.max(...nums) : 0;
  const questions = [];
  const problems = [];
  for (let n = 1; n <= N; n++) {
    if (!found[n]) { problems.push('رقم ' + n + ' مش موجود في الملف'); questions.push(null); }
    else questions.push(found[n]);
  }
  if (bad.length) problems.push('سطور مش مفهومة: ' + bad.join(' | '));
  if (!N) problems.push('ملف الإجابات فاضي أو مش بالصيغة الصح');
  return { questions, problems };
}
async function readAnswerKey(cid) {
  const title = ($('#exPdfTitle').value || '').trim();
  const qFile = $('#exQFile').files[0];
  const aFile = $('#exAFile').files[0];
  if (!title) return toast('اكتب عنوان الامتحان');
  if (!qFile || !aFile) return toast('اختار ملف الأسئلة وملف الإجابات');
  toast('جاري قراءة ملف الإجابات…');
  let text = '';
  try { text = await readPdfText(aFile); }
  catch (e) { console.error(e); return toast('مش قادر أقرأ ملف الإجابات · اتأكد إنه PDF نصي مش صورة'); }
  const key = parseAnswerKey(text);
  ST.exDraft = { cid, title, qFile, aFile, ...key };
  render();
}
function examDraftPreview(d) {
  const rows = d.questions.map((q, i) => {
    if (!q) return `<tr><td>${i + 1}</td><td>-</td><td style="color:#e5484d">ناقص</td></tr>`;
    if (q.type === 'essay') return `<tr><td>${i + 1}</td><td>مقالي</td><td>${esc((q.model || '-').slice(0, 140))}</td></tr>`;
    return `<tr><td>${i + 1}</td><td>اختيار</td><td>${esc(q.opts[q.correct])}</td></tr>`;
  }).join('');
  const problems = d.problems.length ? `<p style="color:#e5484d">${esc(d.problems.join(' · '))}</p>` : '';
  const ok = d.problems.length === 0 && d.questions.length > 0;
  return `<div style="margin-top:16px"><h3>معاينة الإجابات المقروءة (${d.questions.length} سؤال)</h3>
    ${problems}
    <div class="tbl"><table><tr><th>#</th><th>النوع</th><th>الإجابة</th></tr>${rows}</table></div>
    <div class="row" style="margin-top:12px"><button ${ok ? '' : 'disabled'} onclick="saveExamDraft()">احفظ الامتحان</button>
      <button class="ghost sm" onclick="ST.exDraft=null;render()">إلغاء</button></div>
    ${ok ? '<p class="muted small">راجع الإجابات. لو صح اضغط احفظ.</p>' : '<p class="muted small">صلّح الملف واقرأه تاني قبل الحفظ.</p>'}</div>`;
}
async function saveExamDraft() {
  const d = ST.exDraft;
  if (!d || d.problems.length) return toast('صلّح المشاكل الأول');
  const id = uid(), qId = uid(), aId = uid();
  try {
    await putFile(qId, d.qFile);
    await putFileTo(PRIV_BUCKET, aId, d.aFile);
  } catch (e) { console.error(e); return toast('مش قادر أرفع الملفات'); }
  const questions = d.questions.map(q => q.type === 'essay' ? { type: 'essay' } : { type: 'mcq', opts: q.opts, correct: q.correct });
  const model = {};
  d.questions.forEach((q, i) => { if (q.type === 'essay') model[i + 1] = q.model; });
  DB.exams.push({ id, courseId: d.cid, title: d.title, questionsFileId: qId, questionsFileName: d.qFile.name,
    answersFileId: aId, questions, model });
  ST.exDraft = null;
  save(); toast('تم حفظ الامتحان'); render();
}
function delExam(id) {
  if (!confirm('حذف الامتحان ودرجاته وملفاته؟')) return;
  const ex = DB.exams.find(e => e.id === id);
  if (ex) {
    if (ex.questionsFileId) delFile(ex.questionsFileId);
    if (ex.answersFileId && IS_ADMIN) sb.storage.from(PRIV_BUCKET).remove([ex.answersFileId]).catch(() => {});
  }
  DB.exams = DB.exams.filter(e => e.id !== id);
  DB.grades = DB.grades.filter(g => g.examId !== id);
  if (ST.gradeExam === id) ST.gradeExam = null;
  save(); render();
}
function gradesCard(c, exId) {
  const ex = DB.exams.find(e => e.id === exId);
  if (!ex) return '';
  const essayCount = ex.questions.filter(q => q.type === 'essay').length;
  const objectiveCount = ex.questions.length - essayCount;
  const rows = courseStudents(c.id).map(s => {
    const g = DB.grades.find(x => x.studentId === s.id && x.examId === exId);
    const detailRows = g && Array.isArray(g.details) ? g.details.map(d => {
      if (d.type === 'essay') return `<div style="margin:8px 0;padding:8px;border:1px solid var(--line);border-radius:9px"><b>${d.n}. ${esc(d.q || 'سؤال مقالي')}</b><p class="small" style="white-space:pre-wrap">إجابة الطالب: ${esc(d.yours || 'لم يكتب إجابة')}</p></div>`;
      const opts = d.opts || [];
      const chosen = d.yours == null ? 'لم يختر إجابة' : (opts[d.yours] || 'إجابة غير معروفة');
      const correct = d.correct == null ? 'غير محددة' : (opts[d.correct] || '');
      return `<div style="margin:8px 0;padding:8px;border:1px solid var(--line);border-radius:9px"><b>${d.n}. ${esc(d.q || '')}</b><p class="small">إجابة الطالب: ${esc(chosen)} · ${d.ok ? 'صحيحة' : 'غير صحيحة'}</p><p class="small muted">الإجابة الصحيحة: ${esc(correct)}</p></div>`;
    }).join('') : (g && g.essays ? g.essays.map(e => `<div style="margin:6px 0"><b>${e.n}.</b> ${esc(e.text || '-')}</div>`).join('') : '<span class="muted small">لم يتم التسليم</span>');
    const essays = g ? (g.essays || []).map(e => `<div style="margin:6px 0"><b>${e.n}.</b> ${esc(e.text || '-')}</div>`).join('') : '';
    return `<tr><td>${esc(s.name)}<div class="muted small">${esc(s.email || s.code || '')}</div></td>
      <td>${g ? `<b>${g.score}</b> / ${g.max}<small class="muted"> · موضوعي ${g.autoScore ?? g.score}/${g.objectiveMax ?? objectiveCount} · ${g.essayPending ? 'المقالي قيد التصحيح' : 'تم التصحيح'}</small>` : '<span class="muted">لم يسلّم</span>'}</td>
      <td><input type="number" min="0" max="${essayCount}" class="gIn" data-sid="${s.id}" value="${g && g.essayScore != null ? g.essayScore : ''}" placeholder="من ${essayCount}" style="max-width:110px" ${essayCount && g ? '' : 'disabled'}></td>
      <td style="min-width:260px">${detailRows}</td>
      <td style="min-width:190px"><input type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" data-feedback-file="${s.id}" ${g ? '' : 'disabled'} style="max-width:190px"><div class="small muted">${g && g.answersFileName ? 'الملف الحالي: ' + esc(g.answersFileName) : (g && g.answersFileUrl ? 'تم إرسال ملف سابق' : 'اختياري: ملف التصحيح')}</div></td></tr>`;
  }).join('');
  return `<div class="card"><h3>مراجعة وتصحيح: ${esc(ex.title)}</h3>
    <p class="muted small">كل التسليمات محفوظة هنا. راجع إجابات الاختياري والصح والغلط والمقالي، ثم أدخل درجة المقالي. يمكنك إرفاق ملف التصحيح لإتاحته للطالب من حسابه.</p>
    <div class="tbl"><table><tr><th>الطالب</th><th>النتيجة</th><th>درجة المقالي</th><th>كل الإجابات</th><th>ملف التصحيح للطالب</th></tr>
    ${rows || '<tr><td colspan="5" class="muted">لا يوجد طلاب</td></tr>'}</table></div>
    <div class="row" style="margin-top:12px"><button onclick="saveGrades('${exId}')">حفظ التصحيح وإرسال الملفات</button></div></div>`;
}
async function saveGrades(exId) {
  const ex = DB.exams.find(e => e.id === exId);
  if (!ex) return;
  const max = ex.questions.length;
  const essayCount = ex.questions.filter(q => q.type === 'essay').length;
  const inputs = $$('.gIn');
  for (const inp of inputs) {
    const sid = inp.dataset.sid;
    let g = DB.grades.find(x => x.studentId === sid && x.examId === exId);
    if (!g) continue;
    if (inp.value !== '' && !inp.disabled) {
      const pts = Math.max(0, Math.min(essayCount, Number(inp.value)));
      const base = Number(g.autoScore != null ? g.autoScore : g.score || 0);
      g.autoScore = base;
      g.essayScore = pts;
      g.score = base + pts;
      g.max = max;
      g.essayPending = false;
      g.reviewedAt = Date.now();
      g.source = 'manual';
      g.date = Date.now();
    }
    const fileInput = document.querySelector(`[data-feedback-file="${sid}"]`);
    const file = fileInput && fileInput.files && fileInput.files[0];
    if (file) {
      try {
        const safeName = file.name.replace(/[^\w.\-\u0600-\u06FF]/g, '_').slice(-100);
        const path = `${sid}/${exId}/${uid()}_${safeName}`;
        const { error: upErr } = await sb.storage.from('exam-feedback').upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' });
        if (upErr) throw upErr;
        const { data } = sb.storage.from('exam-feedback').getPublicUrl(path);
        g.answersFileUrl = data.publicUrl;
        g.answersFileName = file.name;
        g.feedbackSentAt = Date.now();
      } catch (e) { console.error(e); toast('تعذر رفع ملف التصحيح للطالب ' + (getStudent(sid)?.name || '')); return; }
    }
  }
  save();
  await flush();
  toast('تم حفظ التصحيح وإرسال الملفات للطلاب');
  render();
}
/* --- التقدم --- */
function progressTab(c) {
  const vids = courseLessons(c.id).filter(l => l.type === 'video');
  const sts = courseStudents(c.id);
  if (!sts.length) return '<div class="card muted">لا يوجد طلاب في الكورس.</div>';
  if (!vids.length) return '<div class="card muted">ارفع فيديوهات الأول عشان تتابع المشاهدة.</div>';
  const head = vids.map(v => `<th>${esc(v.title)}</th>`).join('');
  const rows = sts.map(s => `<tr>
    <td><a href="javascript:void(0)" onclick="openProfile('${s.id}')" style="text-decoration:none;color:var(--txt)"><span class="code">${esc(s.code)}</span> ${esc(s.name)}</a></td>
    ${vids.map(v => {
      const p = DB.progress[s.id + '|' + v.id];
      if (!p) return '<td class="muted">لم يشاهد</td>';
      return `<td><div class="bar"><div style="width:${p.pct}%"></div></div><small class="muted"><span dir="ltr">${fmtSec(p.sec)} / ${fmtSec(p.dur)} · ${p.pct}%</span></small></td>`;
    }).join('')}
    <td>${(() => { const st = studentStats(s.id); return st.progress.complete ? `<button class="ghost sm" onclick="openCert('${s.id}')">★ الشهادة</button>` : '<span class="muted small">' + st.progress.pct + '%</span>'; })()}</td>
  </tr>`).join('');
  return `<div class="card"><div class="row between" style="margin-bottom:8px"><h3 style="margin:0">تقدم المشاهدة</h3>
    <button class="ghost sm" onclick="render()">تحديث</button></div>
    <div class="tbl"><table><tr><th>الطالب</th>${head}<th>الشهادة</th></tr>${rows}</table></div></div>`;
}

function saveStudentEn(id) {
  const s = getStudent(id);
  if (!s) return;
  s.nameEn = ($('#enName').value || '').trim();
  save();
  toast('تم حفظ الاسم الإنجليزي');
  render();
}

/* ================= ملف الطالب (للمدير) ================= */
function openProfile(id) { ST.profileId = id; VIEW = 'sprofile'; render(); }

function renderStudentProfile() {
  const st = studentStats(ST.profileId);
  if (!st) { VIEW = 'dashboard'; return render(); }
  const s = st.s, c = getCourse(s.courseId);
  const gradeRows = st.exams.map(ex => {
    const g = DB.grades.find(x => x.studentId === s.id && x.examId === ex.id);
    const pct = g ? Math.round(g.score / (g.max || 1) * 100) : 0;
    return `<tr><td>${esc(ex.title)}</td><td>${ex.questions.length}</td>
      <td>${g ? `<b>${g.score}</b> / ${g.max}` : '<span class="muted">لم يحضر</span>'}</td>
      <td>${g ? pct + '%' : '-'}</td>
      <td>${g ? (g.source === 'auto' ? 'تلقائي' : 'يدوي') + ' · ' + fmtDT(g.date) : '-'}</td></tr>`;
  }).join('') || '<tr><td colspan="5" class="muted">لا توجد امتحانات في الكورس.</td></tr>';

  const lessonRows = st.lessons.map(l => {
    const p = DB.progress[s.id + '|' + l.id] || {};
    const done = lessonDone(s.id, l);
    return `<tr><td>${l.type === 'video' ? '▶' : l.type === 'file' ? '▤' : l.type === 'book' ? '📕' : '✎'} ${esc(l.title)}</td>
      <td class="muted small">${l.type === 'video' ? 'فيديو' : l.type === 'file' ? 'ملف' : l.type === 'book' ? 'كتاب' : 'نص'}</td>
      <td>${l.type === 'video' ? (p.pct || 0) + '%' : (p.done ? 'تم الاطلاع' : 'لم يُفتح')}</td>
      <td>${done ? '<span class="done-tick">✔ مكتمل</span>' : '<span class="muted small">—</span>'}</td></tr>`;
  }).join('') || '<tr><td colspan="4" class="muted">الكورس لسه مفيش فيه دروس.</td></tr>';

  $('#app').innerHTML = shell('courses', `
    <div class="row between" style="margin-bottom:14px">
      <button class="ghost sm" onclick="go('courses')">← رجوع للكورسات</button>
      <div class="row">
        <button class="ghost sm" onclick="dlCard('${s.id}')">↓ بطاقة الطالب</button>
        <button class="ghost sm" onclick="openDM('${s.id}')">@ فتح الشات</button>
        ${st.progress.complete ? `<button class="gold-btn sm" onclick="openCert('${s.id}')">★ الشهادة</button>` : ''}
      </div>
    </div>

    <div class="card course-head">
      <span class="letter">${esc(s.name.trim().charAt(0) || '?')}</span>
      <div class="grow">
        <h2 style="margin:0">${esc(s.name)}</h2>
        <div class="muted small"><span class="code">${esc(s.code)}</span> · ${esc(c ? c.name : 'بدون كورس')} · ${esc(s.phone || 'بدون موبايل')}</div>
      </div>
      <div class="ring" style="--p:${st.avgWatch}"><b>${st.avgWatch}%</b></div>
      <span class="pill ${s.paid ? 'ok' : 'bad'}">${s.paid ? 'مشترك مدفوع' : 'لم يدفع'}</span>
    </div>

    <div class="stat-grid">
      <div class="stat"><small>المشاهدة</small><b>${st.avgWatch}%</b><span class="spark">${st.vids.length} فيديو</span></div>
      <div class="stat"><small>الدروس المكتملة</small><b>${st.doneLessons}/${st.lessons.length}</b><span class="spark">${st.progress.pct}% من الكورس</span></div>
      <div class="stat"><small>متوسط الامتحانات</small><b>${st.examAvg}%</b><span class="spark">${st.grades.length} من ${st.exams.length}</span></div>
      <div class="stat"><small>آخر نشاط</small><b style="font-size:15px">${st.lastAt ? fmtDT(st.lastAt) : '—'}</b><span class="spark">${!st.started ? 'لسه مابدأش' : st.missedExams.length ? 'ماحضرش ' + st.missedExams.length + ' امتحان' : 'منتظم'}</span></div>
    </div>

    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
      <div class="card">
        <h3>بيانات الطالب</h3>
        <div class="lesson-item"><span class="muted small" style="min-width:110px">الاسم</span><b>${esc(s.name)}</b></div>
        <div class="lesson-item"><span class="muted small" style="min-width:110px">الاسم بالإنجليزي</span>
          <input id="enName" value="${esc(s.nameEn || '')}" placeholder="Name on certificate" style="direction:ltr;text-align:left;max-width:230px;padding:7px 10px">
          <button class="ghost sm" onclick="saveStudentEn('${s.id}')">حفظ</button></div>
        <div class="lesson-item"><span class="muted small" style="min-width:110px">الكود</span><span class="code">${esc(s.code)}</span></div>
        <div class="lesson-item"><span class="muted small" style="min-width:110px">الموبايل</span><span style="direction:ltr">${esc(s.phone || '—')}</span></div>
        <div class="lesson-item"><span class="muted small" style="min-width:110px">الكورس</span><b>${esc(c ? c.name : '—')}</b></div>
        <div class="lesson-item"><span class="muted small" style="min-width:110px">تاريخ التسجيل</span><span>${s.createdAt ? fmtDT(s.createdAt) : '—'}</span></div>
        <div class="lesson-item"><span class="muted small" style="min-width:110px">حالة الدفع</span><span class="pill ${s.paid ? 'ok' : 'bad'}">${s.paid ? 'مدفوع' : 'غير مدفوع'}</span></div>
        <div class="lesson-item"><span class="muted small" style="min-width:110px">الشهادة</span>${st.cert ? `<span class="code">${esc(st.cert.serial)}</span>` : '<span class="muted small">لم تُصدر بعد</span>'}</div>
      </div>
      <div class="card">
        <h3>سجل الكورس</h3>
        <div class="tbl"><table><tr><th>الدرس</th><th>النوع</th><th>التقدم</th><th>الحالة</th></tr>${lessonRows}</table></div>
      </div>
    </div>

    <div class="card">
      <h3>درجات الامتحانات</h3>
      <div class="tbl"><table><tr><th>الامتحان</th><th>عدد الأسئلة</th><th>الدرجة</th><th>النسبة</th><th>التفاصيل</th></tr>${gradeRows}</table></div>
      ${st.exams.length ? `<div class="row" style="margin-top:12px"><button class="ghost sm" onclick="ST.ctab='exams';ST.gradeExam='${st.exams[0].id}';openCourse('${s.courseId}')">تعديل الدرجات يدويًا</button></div>` : ''}
    </div>`);
}
/* ================= الإعدادات ================= */
function renderSettings() {
  const m = DB.mail || {};
  const s = DB.settings || {};
  $('#app').innerHTML = shell('settings', `
    <h2 class="ph"><span class="hash">#</span> الإعدادات</h2>

    <div class="card" style="max-width:760px">
      <div class="row between">
        <div class="grow">
          <h3 style="margin-bottom:4px">المعاينة المجانية (أول فيديو في الكورس)</h3>
          <p class="muted small" style="margin:0">لما طالب يسأل المساعد الذكي عن كورس معيّن عايز يشترك فيه، أول فيديو في الكورس يظهرله مجانًا في الصفحة الرئيسية.</p>
        </div>
        <label class="row" style="gap:8px;cursor:pointer">
          <input type="checkbox" id="setFreePreview" ${s.freePreview ? 'checked' : ''} style="width:auto">
          <span class="small">${s.freePreview ? 'مفعّلة' : 'متوقفة'}</span>
        </label>
      </div>
      <p class="muted small" style="margin:12px 0 0">المعاينة بتظهر تلقائيًا في قسم «معاينة مجانية» في الصفحة الرئيسية، وباقي الدروس تفضل مقفولة لحد تأكيد الاشتراك.</p>
    </div>

    <div class="card" style="max-width:760px">
      <h3>بيانات الشهادة</h3>
      <p class="muted small">الشهادة بتتولد داخل المتصفح بالإنجليزي وتتحمل PNG · من غير أي خدمة خارجية.</p>
      <label class="row" style="gap:8px;cursor:pointer;margin:10px 0 4px">
        <input type="checkbox" id="setCerts" ${s.certs ? 'checked' : ''} style="width:auto">
        <span class="small">إصدار الشهادات للطلاب</span>
      </label>
      <label class="fld">اسم المنصة على الشهادة (English)</label>
      <input id="setCertPlatform" value="${esc(s.certPlatform || APP_NAME_EN)}" placeholder="World of Codes" style="direction:ltr;text-align:left">
      <label class="fld">اسم الموقّع</label>
      <input id="setCertSigner" value="${esc(s.certSigner || '')}" placeholder="Eng. Ali Ashraf">
      <label class="fld">المسمى الوظيفي للموقّع</label>
      <input id="setCertRole" value="${esc(s.certSignerRole || '')}" placeholder="Founder & Director">
      <div class="row" style="margin-top:14px"><button onclick="saveSettings()">حفظ الإعدادات</button></div>
    </div>

    <div class="card" style="max-width:760px">
      <h3>إعدادات البريد الإلكتروني</h3>
      <p class="muted small">اختياري: اربط المنصة بـ EmailJS لإرسال طلبات الاشتراك للإدارة وتفاصيل الاشتراك للطالب. المنصة شغالة عادي من غيرها.</p>
      <label class="fld">Public Key</label><input id="mailPublic" value="${esc(m.publicKey || '')}" placeholder="EmailJS Public Key" style="direction:ltr;text-align:left">
      <label class="fld">Service ID</label><input id="mailService" value="${esc(m.serviceId || '')}" placeholder="service_xxxxx" style="direction:ltr;text-align:left">
      <label class="fld">Template ID · إشعار الإدارة</label><input id="mailAdminTpl" value="${esc(m.adminTemplate || '')}" placeholder="template_admin" style="direction:ltr;text-align:left">
      <label class="fld">Template ID · تفاصيل الطالب</label><input id="mailStudentTpl" value="${esc(m.studentTemplate || '')}" placeholder="template_student" style="direction:ltr;text-align:left">
      <label class="fld">بريد الإدارة المستلم</label><input id="mailAdmin" type="email" value="${esc(m.adminEmail || '')}" placeholder="admin@example.com" style="direction:ltr;text-align:left">
      <div class="row" style="margin-top:14px"><button onclick="saveMailSettings()">حفظ إعدادات البريد</button></div>
      <details style="margin-top:14px"><summary class="muted small" style="cursor:pointer">متغيرات قوالب EmailJS</summary>
        <p class="small muted">قالب الإدارة: {{to_email}} · {{student_name}} · {{student_email}} · {{student_phone}} · {{course_name}} · {{course_price}} · {{request_date}}</p>
        <p class="small muted">قالب الطالب: {{to_email}} · {{to_name}} · {{course_name}} · {{course_price}} · {{admin_email}} · {{reply}}</p>
      </details>
    </div>

    <div class="card" style="max-width:460px">
      <h3>تغيير رمز المدير</h3>
      <input id="oc" type="password" placeholder="الرمز الحالي" style="margin-bottom:10px">
      <input id="nc" type="password" placeholder="الرمز الجديد (4 على الأقل)">
      <div class="row" style="margin-top:14px"><button onclick="changeCode()">تغيير الرمز</button></div>
    </div>`);
}
function saveSettings() {
  DB.settings = DB.settings || {};
  DB.settings.freePreview = $('#setFreePreview').checked;
  DB.settings.certs = $('#setCerts').checked;
  DB.settings.certPlatform = $('#setCertPlatform').value.trim() || APP_NAME_EN;
  DB.settings.certSigner = $('#setCertSigner').value.trim();
  DB.settings.certSignerRole = $('#setCertRole').value.trim();
  save();
  toast('تم حفظ الإعدادات');
  render();
}
function saveMailSettings() {
  DB.mail = {
    publicKey: $('#mailPublic').value.trim(),
    serviceId: $('#mailService').value.trim(),
    adminTemplate: $('#mailAdminTpl').value.trim(),
    studentTemplate: $('#mailStudentTpl').value.trim(),
    adminEmail: $('#mailAdmin').value.trim()
  };
  save(); toast('تم حفظ إعدادات البريد');
}
async function changeCode() {
  const o = $('#oc').value, n = $('#nc').value;
  if (n.length < 6) return toast('الباسورد الجديد لازم يكون 6 حروف على الأقل');
  const { data: u } = await sb.auth.getUser();
  const email = u && u.user && u.user.email;
  if (!email) return toast('سجّل دخول تاني');
  const check = await sb.auth.signInWithPassword({ email, password: o });
  if (check.error) return toast('الباسورد الحالي غلط');
  const { error } = await sb.auth.updateUser({ password: n });
  if (error) return toast('مش قادر أغيّر الباسورد: ' + error.message);
  toast('تم تغيير الباسورد');
}

/* ================= طلبات الاشتراك ================= */
async function sendLeadEmail(item, toStudent) {
  const m = DB.mail || {};
  if (!m.publicKey || !m.serviceId || !(toStudent ? m.studentTemplate : m.adminTemplate)) return false;
  const templateId = toStudent ? m.studentTemplate : m.adminTemplate;
  const params = toStudent
    ? { to_email: item.email, to_name: item.name, course_name: item.courseName, course_price: item.price, admin_email: m.adminEmail || '', reply: item.reply || '' }
    : { to_email: m.adminEmail, to_name: 'إدارة المنصة', student_name: item.name, student_email: item.email, student_phone: item.phone || '', course_name: item.courseName, course_price: item.price, request_date: new Date(item.createdAt).toLocaleString('ar-EG') };
  try {
    const r = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service_id: m.serviceId, template_id: templateId, user_id: m.publicKey, template_params: params })
    });
    return r.ok;
  } catch (e) { return false; }
}
function renderInquiries() {
  const arr = DB.inquiries || [];
  const cards = arr.map(x => `<div class="card inquiry-card" style="max-width:860px">
    <div class="row between">
      <div class="grow"><h3 style="margin:0">${esc(x.name)}</h3>
        <div class="muted small">${esc(x.email || '')}${x.phone ? ' · ' + esc(x.phone) : ''} · ${fmtDT(x.createdAt)}</div></div>
      <span class="pill ${x.status === 'replied' ? 'ok' : 'bad'}">${x.status === 'replied' ? 'تم الرد' : 'طلب جديد'}</span>
    </div>
    <p style="margin:12px 0">الكورس: <b>${esc(x.courseName || '-')}</b> · ${money(x.price)} ج.م</p>
    ${x.reply ? `<div class="prewrap muted small" style="border-inline-start:3px solid var(--acc);padding-inline-start:10px">الرد: ${esc(x.reply)}</div>` : ''}
    <div class="row" style="margin-top:12px">
      <button class="sm" onclick="openReply('${x.id}')">${x.status === 'replied' ? 'تحديث الرد' : 'إرسال تفاصيل الاشتراك'}</button>
      ${x.phone ? `<a class="ghost sm" style="text-decoration:none;display:inline-block;padding:8px 12px;border-radius:10px;border:1px solid var(--line)" href="https://wa.me/${esc(x.phone.replace(/[^\d]/g, ''))}" target="_blank" rel="noopener">واتساب</a>` : ''}
      <button class="ghost sm danger-txt" onclick="delInquiry('${x.id}')">حذف</button>
    </div>
  </div>`).join('');
  $('#app').innerHTML = shell('inquiries', `
    <h2 class="ph"><span class="hash">#</span> طلبات الاشتراك <span class="pill ok">${arr.filter(x => x.status === 'new').length} جديد</span></h2>
    ${cards || '<div class="card muted">لا توجد طلبات اشتراك حتى الآن.</div>'}`);
}
function openReply(id) {
  const x = DB.inquiries.find(v => v.id === id);
  if (!x) return;
  openModal(`<div class="row between"><h3 style="margin:0">تفاصيل الاشتراك لـ ${esc(x.name)}</h3>
      <button class="ghost sm" onclick="closeModal()">✕</button></div>
    <p class="muted small">الكورس: ${esc(x.courseName || '-')} · ${esc(x.email || '')}${x.phone ? ' · ' + esc(x.phone) : ''}</p>
    <textarea id="replyTxt" rows="5" placeholder="اكتب تفاصيل الدفع والاشتراك اللي تتبعت للطالب">${esc(x.reply || '')}</textarea>
    <div class="row" style="margin-top:12px"><button onclick="saveReply('${x.id}')">حفظ وإرسال</button>
      <button class="ghost" onclick="closeModal()">إلغاء</button></div>`, 'narrow');
}
async function saveReply(id) {
  const x = DB.inquiries.find(v => v.id === id);
  if (!x) return;
  const msg = $('#replyTxt').value.trim();
  if (!msg) return toast('اكتب نص الرد الأول');
  x.reply = msg;
  x.status = 'replied';
  x.repliedAt = Date.now();
  save();
  closeModal();
  const ok = await sendLeadEmail({ ...x, reply: msg }, true);
  toast(ok ? 'تم إرسال التفاصيل لبريد الطالب' : 'تم حفظ الرد داخل المنصة');
  renderInquiries();
}
function delInquiry(id) {
  if (!confirm('حذف الطلب؟')) return;
  DB.inquiries = DB.inquiries.filter(x => x.id !== id);
  save(); renderInquiries();
}

/* ================= رسائل المدير ================= */
function renderDMs() {
  const groups = DB.courses.map(c => {
    const sts = courseStudents(c.id);
    if (!sts.length) return '';
    return `<div class="card"><h3><span class="letter sm-l">${esc(c.letter)}</span> ${esc(c.name)}</h3>
      ${sts.map(s => `<div class="row list-row" style="padding:9px 0;border-bottom:1px solid var(--line)">
        <span class="code">${esc(s.code)}</span><div class="grow">${esc(s.name)}</div>
        <button class="sm" onclick="openDM('${s.id}')">فتح الشات</button></div>`).join('')}</div>`;
  }).join('');
  $('#app').innerHTML = shell('dms', `<h2 class="ph"><span class="hash">#</span> رسائل الطلاب</h2>${groups || '<p class="muted">لا يوجد طلاب بعد.</p>'}`);
}
function openDM(id) { ST.dmStudent = id; VIEW = 'dm'; render(); }
function renderAdminDM() {
  const s = getStudent(ST.dmStudent);
  if (!s) { VIEW = 'dms'; return render(); }
  $('#app').innerHTML = shell('dms', `
    <div class="row"><button class="ghost sm" onclick="go('dms')">← الرسائل</button>
      <h2 class="ph" style="margin:0">${esc(s.name)}</h2><span class="code">${esc(s.code)}</span>
      <button class="ghost sm" onclick="openProfile('${s.id}')">ملف الطالب</button></div>
    <div class="card" style="margin-top:14px"><div id="chatBox"></div></div>`);
  startChat('d:' + s.id, true);
}

/* ================= الشات ================= */
function chatUI(channel, canSend) {
  return `<div class="msgs" id="msgs"></div>
  ${canSend ? `<div class="row" style="margin-top:10px">
      <input id="chatTxt" class="grow" placeholder="اكتب رسالة..." onkeydown="if(event.key==='Enter')sendChat('${channel}')">
      <button class="ghost" onclick="$('#chatFile').click()">▤</button>
      <input type="file" id="chatFile" hidden accept="image/*,video/*,.pdf,.zip,.doc,.docx,.txt,.js,.py,.html,.css" onchange="pickChat(this)">
      <button onclick="sendChat('${channel}')">إرسال</button>
    </div><div id="pend" class="muted small" style="margin-top:6px"></div>` : ''}
  <div class="row" style="margin-top:12px"><button class="ghost sm" onclick="exportChat('${channel}')">↓ تحميل الشات ZIP</button></div>`;
}
function startChat(channel, canSend) {
  const box = $('#chatBox');
  if (!box) return;
  box.innerHTML = chatUI(channel, canSend);
  drawChat(channel, true);
  TIMER = setInterval(() => drawChat(channel), SESSION && SESSION.role === 'student' ? 5000 : 3000);
}
function pickChat(input) {
  pendingFile = input.files[0] || null;
  const p = $('#pend');
  if (p) p.textContent = pendingFile ? '▤ ' + pendingFile.name : '';
}
function senderName() { return SESSION.role === 'admin' ? 'المدير' : (getStudent(SESSION.id)?.name || 'طالب'); }
async function sendChat(channel) {
  const el = $('#chatTxt');
  const txt = el.value.trim();
  if (SESSION.role === 'student') {
    if (pendingFile) { toast('المرفقات من الإدارة بس · ابعت رسالة نصية'); pendingFile = null; }
    if (!txt) return;
    try {
      await studentRpc('student_send_message', { p_channel: channel, p_text: txt });
      el.value = '';
      await loadStudent();
      drawChat(channel, true);
    } catch (e) { console.error(e); toast(rpcErrMsg(e)); }
    return;
  }
  if (!txt && !pendingFile) return;
  const m = { id: uid(), channel, role: SESSION.role, senderId: SESSION.id || 'admin', senderName: senderName(), text: txt, t: Date.now() };
  if (pendingFile) {
    m.fileId = uid();
    m.fileName = pendingFile.name;
    m.fileType = pendingFile.type || '';
    try { await putFile(m.fileId, pendingFile); } catch (e) { toast('مش قادر أرفع المرفق'); }
  }
  DB.messages.push(m);
  save();
  el.value = '';
  pendingFile = null;
  const p = $('#pend'); if (p) p.textContent = '';
  const f = $('#chatFile'); if (f) f.value = '';
  drawChat(channel, true);
}
async function drawChat(channel, force) {
  const box = $('#msgs');
  if (!box) return;
  if (!force && SESSION && SESSION.role === 'student') { await loadStudent(); }
  const list = DB.messages.filter(m => m.channel === channel);
  const sig = list.length + ':' + (list[list.length - 1]?.id || '');
  if (!force && box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  let html = '';
  for (const m of list) {
    const me = SESSION.role === m.role && (m.role === 'admin' || m.senderId === SESSION.id);
    let media = '';
    if (m.fileId) {
      const url = await fileURL(m.fileId);
      if (url) {
        if ((m.fileType || '').startsWith('image/')) media = `<img src="${url}" alt="">`;
        else if ((m.fileType || '').startsWith('video/')) media = `<video src="${url}" controls></video>`;
        else media = `<a href="${url}" download="${esc(m.fileName)}" style="color:#9fb4ff">▤ ${esc(m.fileName)}</a>`;
      }
    }
    html += `<div class="msg ${me ? 'me' : ''}"><div class="who">${esc(m.senderName)} · ${fmtDT(m.t)}</div>
      ${m.text ? `<div>${esc(m.text)}</div>` : ''}${media}</div>`;
  }
  box.innerHTML = html || '<p class="muted" style="margin:auto">لا توجد رسائل بعد.</p>';
  if (near || force) box.scrollTop = box.scrollHeight;
}

/* ================= ZIP ================= */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function makeZip(entries) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  for (const e of entries) {
    const nameB = enc.encode(e.name), crc = crc32(e.data), size = e.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true);
    lh.setUint16(26, nameB.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), nameB, e.data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true); cd.setUint16(12, 0, true); cd.setUint16(14, 0x21, true);
    cd.setUint32(16, crc, true); cd.setUint32(20, size, true); cd.setUint32(24, size, true);
    cd.setUint16(28, nameB.length, true); cd.setUint16(30, 0, true); cd.setUint16(32, 0, true);
    cd.setUint16(34, 0, true); cd.setUint16(36, 0, true); cd.setUint32(38, 0, true); cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), nameB);
    offset += 30 + nameB.length + size;
  }
  const cdSize = central.reduce((a, p) => a + p.length, 0);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true); eocd.setUint16(8, entries.length, true); eocd.setUint16(10, entries.length, true);
  eocd.setUint32(12, cdSize, true); eocd.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(eocd.buffer)], { type: 'application/zip' });
}
async function exportChat(channel) {
  const list = DB.messages.filter(m => m.channel === channel);
  if (!list.length) return toast('مفيش رسائل في الشات ده');
  const entries = [];
  let txt = '', i = 0;
  for (const m of list) {
    let line = `[${new Date(m.t).toLocaleString('ar-EG')}] ${m.senderName}: ${m.text || ''}`;
    if (m.fileId) {
      const b = await fetchBlob(m.fileId);
      if (b) {
        i++;
        const name = `media/${String(i).padStart(3, '0')}_${(m.fileName || 'file').replace(/[\\/:*?"<>|]/g, '_')}`;
        entries.push({ name, data: new Uint8Array(await b.arrayBuffer()) });
        line += ` [مرفق: ${name}]`;
      }
    }
    txt += line + '\n';
  }
  entries.unshift({ name: 'chat.txt', data: new TextEncoder().encode('\ufeff' + txt) });
  download(makeZip(entries), 'chat-' + channel.replace(/:/g, '-') + '.zip');
}

/* ================= مودال ================= */
function openModal(html, cls) {
  $('#modalRoot').innerHTML = `<div class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal ${cls || ''}">${html}</div></div>`;
  document.body.classList.add('modal-open');
}
function closeModal() {
  $('#modalRoot').innerHTML = '';
  document.body.classList.remove('modal-open');
}
/* ================= منطقة الطالب ================= */
function studentShell(active, body) {
  const s = getStudent(SESSION.id);
  const items = [['student', 'لوحتي'], ['scourse', 'الكورس'], ['schallenges', 'التحديات'], ['sboard', 'الترتيب'], ['splay', 'الملعب'], ['sprofile_me', 'ملفي'], ['sarena', 'ساحة المطورين'], ['sroadmap', 'مساري التعليمي'], ['sprojects', 'مشاريعي'],
    ['ssimulator', 'محاكاة المطور'], ['sportfolio', 'ملف أعمالي'], ['sdm', 'الرسائل']];
  return `<header class="stu-top">
    <div class="brand-lg"><span class="logo-mark">&lt;/&gt;</span>
      <div class="brand-txt"><b>${APP_NAME}</b><small>STUDENT</small></div></div>
    <nav class="stu-nav">
      ${items.map(([k, l]) => `<button class="${active === k ? 'on' : ''}" onclick="${k === 'scourse' ? 'openStudentCourse()' : `VIEW='${k}';render()`}">${l}</button>`).join('')}
    </nav>
    <button class="ghost sm" onclick="logout()">خروج</button>
  </header>
  <main class="wrap"><div class="page">${body}</div></main>
  ${botPanel()}`;
}
function openStudentCourse() {
  const s = getStudent(SESSION.id);
  if (!s) return logout();
  ST.courseId = s.courseId;
  ST.stab = ST.stab || 'lessons';
  VIEW = 'scourse';
  render();
}

function renderStudent() {
  const s = getStudent(SESSION.id);
  if (!s) return logout();
  const c = getCourse(s.courseId);
  const st = studentStats(s.id);
  const pr = st.progress;
  $('#app').innerHTML = studentShell('student', `
    <div class="card course-head">
      <span class="letter">${esc(s.name.trim().charAt(0) || '?')}</span>
      <div class="grow">
        <h2 style="margin:0">أهلاً ${esc(s.name)}</h2>
        <div class="muted small"><span class="code">${esc(s.code)}</span> · ${esc(c ? c.name : 'مش مسجل في كورس')}</div>
      </div>
      <div class="ring" style="--p:${pr.pct}"><b>${pr.pct}%</b></div>
      <span class="pill ${s.paid ? 'ok' : 'bad'}">${s.paid ? 'مفعّل' : 'غير مفعّل'}</span>
    </div>

    ${c ? `<div class="card course-card">
      <div class="row between">
        <div class="grow"><h3 style="margin:0">${esc(c.name)}</h3>
          <div class="muted small">${st.lessons.length} درس · ${st.exams.length} امتحان · ${st.doneLessons} درس مكتمل</div></div>
        ${s.paid
          ? `<button onclick="openStudentCourse()">ادخل الكورس ←</button>`
          : `<button onclick="openStudentCourse()">معاينة الكورس</button>`}
      </div>
      <div class="bar" style="margin-top:12px"><div style="width:${pr.pct}%"></div></div>
      ${s.paid ? '' : `<p class="muted small" style="margin:12px 0 0">السعر ${money(c.price)} ج.م · كلم الإدارة لتأكيد الدفع، وبعدها الكورس يفتح على طول.</p>`}
    </div>` : '<div class="card muted">مش مسجل في كورس.</div>'}

    ${(!s.paid && DB.settings.freePreview) ? '<div id="previewWrapStudent"></div>' : ''}

    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">
      <div class="card">
        <h3>درجاتي</h3>
        ${st.grades.length ? st.exams.map(ex => {
          const g = DB.grades.find(x => x.studentId === s.id && x.examId === ex.id);
          return `<div class="lesson-item"><div class="grow">${esc(ex.title)}</div>
            ${g ? `<b>${g.score}/${g.max}</b> <span class="pill ok">${Math.round(g.score / (g.max || 1) * 100)}%</span>` : '<span class="pill bad">لم تحضر</span>'}</div>`;
        }).join('') : '<p class="muted small">لسه محضرش امتحانات.</p>'}
      </div>
      <div class="card ${pr.complete ? 'cert-card' : ''}">
        <h3>${pr.complete ? 'شهادتك جاهزة' : 'الشهادة'}</h3>
        ${pr.complete
          ? `<p class="muted small">مبروك! خلّصت كل دروس الكورس.</p><button class="gold-btn" onclick="ST.stab='cert';openStudentCourse()">استلم شهادتك ←</button>`
          : `<p class="muted small">بتفتح لما تخلّص كل الدروس · فاضل ${pr.total - pr.done} درس.</p><div class="bar"><div style="width:${pr.pct}%"></div></div>`}
      </div>
    </div>`);
  if (!s.paid) renderStudentPreview(s);
  if (!ST.botMsgs || !ST.botMsgs.length) setChips(['الكورسات المتاحة', 'عايز أشترك', 'فيه معاينة مجانية؟']);
}

function renderStudentCourse() {
  const s = getStudent(SESSION.id);
  const cid = ST.courseId || (s && s.courseId);
  const c = getCourse(cid);
  if (!s || !c || s.courseId !== cid) { VIEW = 'student'; return render(); }
  const back = `<button class="ghost sm" onclick="VIEW='student';render()">← رجوع</button>`;

  if (!s.paid) {
    $('#app').innerHTML = studentShell('scourse', `${back}
      <div class="card lock" style="margin-top:14px">
        <svg class="lockic" viewBox="0 0 24 24" width="46" height="46" fill="none" stroke="#8c99bd" stroke-width="1.5" aria-hidden="true"><rect x="4" y="10.5" width="16" height="9.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15" r="1.4" fill="#8c99bd" stroke="none"/></svg>
        <h3>الكورس مقفول</h3>
        <p class="muted">بعد تأكيد دفع <b>${money(c.price)} ج.م</b> من الإدارة هيفتح المحتوى والامتحانات والشات على طول.</p>
        <div class="row" style="justify-content:center"><button class="ghost" onclick="VIEW='sdm';render()">راسل الإدارة</button></div>
      </div>`);
    return;
  }

  const t = ST.stab || 'lessons';
  const tabs = [['lessons', 'المحتوى'], ['exams', 'الامتحانات'], ['cert', 'الشهادة'], ['chat', 'الشات']];
  const body = t === 'lessons' ? studentLessons(cid)
    : t === 'exams' ? studentExamsV2(cid)
      : t === 'cert' ? studentCertTab(c)
        : '<div class="card"><div id="chatBox"></div></div>';
  const st = studentStats(s.id);
  $('#app').innerHTML = studentShell('scourse', `${back}
    <div class="card course-head" style="margin-top:14px">
      <span class="letter">${esc(c.letter)}</span>
      <div class="grow"><h2 style="margin:0">${esc(c.name)}</h2>
        <div class="muted small">${st.doneLessons} من ${st.lessons.length} درس مكتمل</div></div>
      <div class="ring" style="--p:${st.progress.pct}"><b>${st.progress.pct}%</b></div>
    </div>
    <div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${t === k ? 'on' : ''}" onclick="ST.stab='${k}';render()">${l}</button>`).join('')}</div>
    ${body}`);
  if (t === 'chat') startChat('c:' + cid, true);
  if (t === 'lessons' || t === 'exams') hydrate();
  if (t === 'cert' && DB.settings.certs) {
    const cv = $('#certCanvas');
    if (cv) drawCertificate(cv, certData(s.id));
  }
}

function studentLessons(cid) {
  const s = getStudent(SESSION.id);
  const ls = courseLessons(cid).slice().sort((a, b) => (b.type === 'book') - (a.type === 'book'));
  if (!ls.length) return '<div class="card muted">لم يُضف المدير محتوى بعد.</div>';
  return `<div class="grid wide">${ls.map((l, i) => {
    const p = DB.progress[s.id + '|' + l.id] || {};
    if (l.locked) return `<div class="card" style="--d:${(i % 8) * .04}s"><div class="row between"><h3 style="margin:0">${esc(l.title)}</h3><span class="chip-mono">🔒 مقفول</span></div><p class="muted small" style="margin:8px 0 0">${s.paid ? 'خلّص الدرس اللي قبله لآخره (100%) عشان يتفتح ده' : 'الكورس محتاج تفعيل من الإدارة عشان تفتح الدروس'}</p></div>`;
    if (l.type === 'book') {
      return `<div class="card" style="--d:${(i % 8) * .04}s"><div class="row between"><h3 style="margin:0">${esc(l.title)}</h3><span class="chip-mono">كتاب الشرح</span></div>
        <iframe data-file="${l.fileId}" title="${esc(l.title)}" style="width:100%;height:70vh;min-height:420px;border:0;border-radius:12px;margin-top:10px;background:#fff"></iframe>
        <a class="ghost sm" style="display:inline-flex;margin-top:10px" data-file="${l.fileId}" target="_blank" rel="noopener">فتح الكتاب في تبويب جديد</a></div>`;
    }
    const done = lessonDone(s.id, l);
    const head = `<div class="row between"><h3 style="margin:0">${esc(l.title)}</h3>
      ${done ? '<span class="pill ok">✔ مكتمل</span>' : '<span class="chip-mono">' + (l.type === 'video' ? 'فيديو' : l.type === 'file' ? 'ملف' : l.type === 'book' ? 'كتاب' : 'نص') + '</span>'}</div>`;
    if (l.type === 'video') {
      return `<div class="card" style="--d:${(i % 8) * .04}s">${head}
        <video data-file="${l.fileId}" data-lesson="${l.id}" controls preload="metadata" playsinline style="width:100%;border-radius:12px;margin-top:10px;background:#000;max-height:380px"></video>
        <div class="bar"><div style="width:${p.pct || 0}%"></div></div>
        <p class="muted small" style="margin:6px 0 0">${p.pct ? 'شاهدت ' + fmtSec(p.sec) + ' · <span dir="ltr">' + p.pct + '%</span>' : 'لم تبدأ المشاهدة بعد'}</p></div>`;
    }
    if (l.type === 'file') {
      return `<div class="card" style="--d:${(i % 8) * .04}s">${head}
        <a class="btn-hero" style="display:inline-flex;margin-top:10px" data-file="${l.fileId}" download="${esc(l.fileName || 'file')}">↓ تحميل ${esc(l.fileName || 'الملف')}</a>
        <div class="row" style="margin-top:12px"><button class="ghost sm" onclick="markDone('${l.id}')">${done ? 'إلغاء الإكمال' : 'خلّصت الدرس ✓'}</button></div></div>`;
    }
    return `<div class="card" style="--d:${(i % 8) * .04}s">${head}
      <div class="prewrap" style="margin-top:10px">${esc(l.text || '')}</div>
      <div class="row" style="margin-top:12px"><button class="ghost sm" onclick="markDone('${l.id}')">${done ? 'إلغاء الإكمال' : 'خلّصت الدرس ✓'}</button></div></div>`;
  }).join('')}</div>`;
}
async function hydrate() {
  for (const el of $$('[data-file]')) {
    const url = await fileURL(el.dataset.file);
    if (!url) continue;
    if (el.tagName === 'VIDEO') { el.src = url; trackVideo(el, el.dataset.lesson, SESSION.id); }
    else if (el.tagName === 'IFRAME') el.src = url;
    else el.href = url;
  }
}
function checkCourseDone(sid, cid) {
  const pr = courseProgress(sid, cid);
  if (pr.complete) toast('مبروك! خلّصت الكورس · شهادتك جاهزة');
}
async function markDone(lid) {
  const s = getStudent(SESSION.id);
  if (!s) return;
  const cur = (DB.progress[s.id + '|' + lid] || {}).done;
  try {
    await studentRpc('student_mark_done', { p_lesson: lid, p_done: !cur });
    await loadStudent();
    render();
  } catch (e) { console.error(e); toast(rpcErrMsg(e)); }
}
function trackVideo(v, lid, sid) {
  const key = sid + '|' + lid;
  let last = 0;
  let w = (DB.progress[key] || {}).sec || 0;
  let lastSave = 0;
  const put = () => {
    const dur = Number.isFinite(v.duration) ? v.duration : ((DB.progress[key] || {}).dur || 0);
    const full = dur && w >= dur - 1.5;
    const pct = full ? 100 : (dur ? Math.min(99, Math.floor(w / dur * 100)) : 0);
    const prev = DB.progress[key] || {};
    DB.progress[key] = { ...prev, sec: Math.round(w), dur: Math.round(dur), pct: Math.max(pct, prev.pct || 0), at: Date.now() };
    if (SESSION && SESSION.role === 'student') {
      studentRpc('student_save_progress', { p_lesson: lid, p_sec: Math.round(w), p_dur: Math.round(dur) })
        .catch(e => console.warn('progress', e));
    }
  };
  v.addEventListener('timeupdate', () => {
    const now = v.currentTime;
    const d = now - last;
    if (d > 0 && d < 3) w += d;
    last = now;
    if (Date.now() - lastSave > 4000) { lastSave = Date.now(); put(); }
  });
  v.addEventListener('seeked', () => { last = v.currentTime; });
  v.addEventListener('pause', put);
  v.addEventListener('ended', async () => {
    put();
    await sleep(500);
    const s = getStudent(sid);
    if (!s) return;
    if (await loadStudent() && VIEW === 'scourse') render();
    checkCourseDone(sid, s.courseId);
  });
}
function studentCertTab(c) {
  const s = getStudent(SESSION.id);
  const pr = courseProgress(s.id, c.id);
  if (!DB.settings.certs) return '<div class="card muted">إصدار الشهادات متوقف حاليًا من إدارة المنصة.</div>';
  if (!pr.complete) {
    return `<div class="card"><h3>الشهادة</h3>
      <p class="muted">الشهادة بتفتح لما تخلّص كل دروس الكورس. فاضل <b>${pr.total - pr.done}</b> درس من ${pr.total}.</p>
      <div class="bar"><div style="width:${pr.pct}%"></div></div>
      <div class="row" style="margin-top:14px"><button class="ghost sm" onclick="ST.stab='lessons';render()">كمّل الدروس</button></div></div>`;
  }
  if (!DB.certs.find(x => x.studentId === s.id && x.courseId === c.id)) {
    if (ST.certFail) return '<div class="card"><h3>الشهادة</h3><p class="muted">مش قادر أجهز الشهادة دلوقتي · جرّب تحدّث الصفحة بعد شوية.</p></div>';
    if (!ST.certTried) { ST.certTried = true; setTimeout(ensureStudentCert, 0); }
    return '<div class="card"><h3>الشهادة</h3><p class="muted">جاري تجهيز شهادتك…</p></div>';
  }
  return `<div class="cert-card card">
    <h3>مبروك! خلّصت الكورس</h3>
    <p class="muted small">شهادتك جاهزة باسمك وباسم الكورس · مكتوبة بالإنجليزي وعليها ختم الجودة وختم الاعتماد.</p>
    <div class="cert-shell cert-preview" style="margin-top:14px"><canvas id="certCanvas"></canvas></div>
    <div class="row" style="justify-content:center;margin-top:16px">
      <button class="gold-btn" onclick="downloadCertFor('${s.id}')">↓ تحميل الشهادة (PNG)</button>
    </div>
  </div>`;
}
function renderStudentDM() {
  const s = getStudent(SESSION.id);
  if (!s) return logout();
  $('#app').innerHTML = studentShell('sdm', `
    <button class="ghost sm" onclick="VIEW='student';render()">← رجوع</button>
    <h2 class="ph" style="margin-top:14px">رسائل الإدارة</h2>
    <div class="card"><div id="chatBox"></div></div>`);
  startChat('d:' + s.id, true);
}
function renderMyProfile() {
  const s = getStudent(SESSION.id);
  if (!s) return logout();
  const st = studentStats(s.id);
  const c = getCourse(s.courseId);
  const gradeRows = st.exams.map(ex => {
    const g = DB.grades.find(x => x.studentId === s.id && x.examId === ex.id);
    return `<tr><td>${esc(ex.title)}</td><td>${g ? `<b>${g.score}</b> / ${g.max}` : '<span class="muted">لم تحضر</span>'}</td>
      <td>${g ? Math.round(g.score / (g.max || 1) * 100) + '%' : '-'}</td><td>${g ? fmtDT(g.date) : '-'}</td></tr>`;
  }).join('') || '<tr><td colspan="4" class="muted">لا توجد امتحانات.</td></tr>';
  $('#app').innerHTML = studentShell('sprofile_me', `
    <div class="card course-head">
      <span class="letter">${esc(s.name.trim().charAt(0) || '?')}</span>
      <div class="grow"><h2 style="margin:0">${esc(s.name)}</h2>
        <div class="muted small"><span class="code">${esc(s.code)}</span> · ${esc(c ? c.name : '-')} · ${esc(s.phone || 'بدون موبايل')}</div></div>
      <div class="ring" style="--p:${st.avgWatch}"><b>${st.avgWatch}%</b></div>
    </div>
    <div class="stat-grid">
      <div class="stat"><small>الدروس المكتملة</small><b>${st.doneLessons}/${st.lessons.length}</b><span class="spark">${st.progress.pct}%</span></div>
      <div class="stat"><small>متوسط الامتحانات</small><b>${st.examAvg}%</b><span class="spark">${st.grades.length} امتحان</span></div>
      <div class="stat"><small>حالة الحساب</small><b style="font-size:16px">${s.paid ? 'مفعّل' : 'غير مفعّل'}</b><span class="spark">${s.paid ? 'الكورس مفتوح' : 'بانتظار الدفع'}</span></div>
      <div class="stat"><small>الشهادة</small><b style="font-size:16px">${st.progress.complete ? 'جاهزة' : 'لسه'}</b><span class="spark">${st.cert ? st.cert.serial : '—'}</span></div>
    </div>
    <div class="card"><h3>درجاتي</h3>
      <div class="tbl"><table><tr><th>الامتحان</th><th>الدرجة</th><th>النسبة</th><th>التاريخ</th></tr>${gradeRows}</table></div>
    </div>`);
}

/* ================= الشهادة ================= */
async function ensureStudentCert() {
  try {
    const c = await studentRpc('student_certificate', {});
    if (c) { DB.certs = DB.certs.filter(x => x.id !== c.id); DB.certs.push(c); }
    ST.certFail = false;
  } catch (e) {
    console.error(e);
    ST.certFail = true;
    toast(rpcErrMsg(e));
  }
  if (VIEW === 'scourse' && ST.stab === 'cert') render();
}
function certData(sid) {
  const st = studentStats(sid);
  if (!st || !st.progress.complete) return null;
  let cert = DB.certs.find(x => x.studentId === sid && x.courseId === st.s.courseId);
  if (!cert && SESSION && SESSION.role === 'student') return null;
  if (!cert) {
    const serial = 'WOC-' + new Date().getFullYear() + '-' + String(DB.certs.length + 1).padStart(4, '0');
    cert = {
      id: uid(), serial, studentId: sid, courseId: st.s.courseId,
      studentName: st.s.nameEn || st.s.name,
      courseName: (getCourse(st.s.courseId) || {}).nameEn || (getCourse(st.s.courseId) || {}).name || '',
      platform: DB.settings.certPlatform || APP_NAME_EN,
      signer: DB.settings.certSigner || '', signerRole: DB.settings.certSignerRole || '',
      issuedAt: Date.now()
    };
    DB.certs.push(cert);
    save();
  }
  return cert;
}
function openCert(sid) {
  if (!DB.settings.certs) return toast('إصدار الشهادات متوقف من الإعدادات');
  const cert = certData(sid);
  if (!cert) return toast('الطالب لسه ماخلصش الكورس');
  openModal(`<div class="row between"><h3 style="margin:0">شهادة إتمام</h3>
      <button class="ghost sm" onclick="closeModal()">✕</button></div>
    <div class="cert-shell" style="margin-top:12px"><canvas id="certCanvas"></canvas></div>
    <div class="row between" style="margin-top:14px">
      <span class="muted small">رقم الشهادة: <b class="mono">${esc(cert.serial)}</b></span>
      <button class="gold-btn" onclick="downloadCert('${cert.id}')">↓ تحميل PNG</button>
    </div>`);
  drawCertificate($('#certCanvas'), cert);
}
function downloadCert(certId) {
  const cert = DB.certs.find(c => c.id === certId);
  if (!cert) return;
  const cv = document.createElement('canvas');
  drawCertificate(cv, cert);
  cv.toBlob(b => { if (b) download(b, `Certificate-${cert.studentName}-${cert.serial}.png`); else toast('مش قادر أعمل الشهادة'); }, 'image/png');
}
function downloadCertFor(sid) {
  const cert = certData(sid);
  if (!cert) return toast('الشهادة لسه مش جاهزة');
  downloadCert(cert.id);
}

function drawCertificate(cv, d) {
  const W = 1754, H = 1240;
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const navy = '#101b33', navy2 = '#1d2c4d', gold = '#c19a3c', goldL = '#e9cf8d', ink = '#18213a', mut = '#6f7789';

  /* خلفية ورقية */
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#fefcf6'); g.addColorStop(.45, '#fbf7ec'); g.addColorStop(1, '#f6f0df');
  x.fillStyle = g; x.fillRect(0, 0, W, H);

  /* ووترمارك رموز برمجية */
  x.save();
  x.globalAlpha = .045;
  x.fillStyle = navy;
  x.font = '700 52px ui-monospace, Consolas, monospace';
  const glyphs = ['{ }', '< / >', '( )', ';', '=>', '[ ]', '#', '</>'];
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 6; c++) {
      x.fillText(glyphs[(r * 6 + c) % glyphs.length], 70 + c * 300 + (r % 2 ? 70 : 0), 190 + r * 160);
    }
  }
  x.restore();

  /* إطار */
  x.strokeStyle = gold; x.lineWidth = 9; x.strokeRect(32, 32, W - 64, H - 64);
  x.strokeStyle = 'rgba(16,27,51,.75)'; x.lineWidth = 1.6; x.strokeRect(56, 56, W - 112, H - 112);
  x.strokeStyle = 'rgba(193,154,60,.5)'; x.lineWidth = 1; x.strokeRect(66, 66, W - 132, H - 132);

  /* زوايا ذهبية */
  const diamond = (cx, cy, s) => {
    x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4);
    x.fillStyle = gold; x.fillRect(-s / 2, -s / 2, s, s);
    x.restore();
  };
  [[66, 66], [W - 66, 66], [66, H - 66], [W - 66, H - 66]].forEach(([cx, cy]) => diamond(cx, cy, 16));

  /* شعار المنصة */
  const lx = W / 2, ly = 158;
  const lg = x.createLinearGradient(lx - 34, ly - 34, lx + 34, ly + 34);
  lg.addColorStop(0, '#6d5efc'); lg.addColorStop(1, '#22a3c9');
  const rr = (px, py, w, h, r) => {
    x.beginPath();
    x.moveTo(px + r, py);
    x.arcTo(px + w, py, px + w, py + h, r);
    x.arcTo(px + w, py + h, px, py + h, r);
    x.arcTo(px, py + h, px, py, r);
    x.arcTo(px, py, px + w, py, r);
    x.closePath();
  };
  rr(lx - 34, ly - 34, 68, 68, 18);
  x.fillStyle = lg; x.fill();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.font = '700 26px ui-monospace, Consolas, monospace';
  x.fillText('</>', lx, ly + 10);

  /* اسم المنصة */
  const T = (txt, y, font, color, spacing) => {
    x.font = font; x.fillStyle = color; x.textAlign = 'center';
    try { x.letterSpacing = (spacing || 0) + 'px'; } catch (e) {}
    x.fillText(txt, W / 2, y);
    try { x.letterSpacing = '0px'; } catch (e) {}
  };
  T(String(d.platform || APP_NAME_EN).toUpperCase(), 262, '700 34px Georgia, "Times New Roman", serif', navy, 7);
  T('ACADEMY OF PROGRAMMING & TECHNOLOGY', 292, '600 14px Georgia, serif', gold, 3.6);

  /* عنوان الشهادة */
  T('CERTIFICATE', 400, '700 88px Georgia, "Times New Roman", serif', navy, 10);
  T('OF COMPLETION', 440, '700 24px Georgia, serif', gold, 7);

  /* فاصل */
  x.strokeStyle = gold; x.lineWidth = 2;
  x.beginPath(); x.moveTo(W / 2 - 250, 470); x.lineTo(W / 2 - 26, 470); x.stroke();
  x.beginPath(); x.moveTo(W / 2 + 26, 470); x.lineTo(W / 2 + 250, 470); x.stroke();
  diamond(W / 2, 470, 12);

  /* نص الشهادة */
  T('This certificate is proudly presented to', 528, '400 21px Georgia, serif', mut, 0);

  /* اسم الطالب */
  const name = String(d.studentName || '');
  let size = 64;
  const fontFor = s => '700 ' + s + 'px Georgia, "Times New Roman", Tahoma, serif';
  x.font = fontFor(size);
  while (x.measureText(name).width > W - 420 && size > 30) { size -= 2; x.font = fontFor(size); }
  T(name, 610, fontFor(size), navy, 0);

  /* خط تحت الاسم */
  x.strokeStyle = 'rgba(193,154,60,.85)'; x.lineWidth = 2.4;
  x.beginPath(); x.moveTo(W / 2 - 330, 634); x.lineTo(W / 2 + 330, 634); x.stroke();

  T('for successfully completing the course', 694, '400 21px Georgia, serif', mut, 0);

  /* اسم الكورس */
  const course = String(d.courseName || '');
  let csize = 42;
  const cf = s => '700 ' + s + 'px Georgia, "Times New Roman", Tahoma, serif';
  x.font = cf(csize);
  while (x.measureText(course).width > W - 460 && csize > 22) { csize -= 2; x.font = cf(csize); }
  T(course, 758, cf(csize), navy2, 0);

  T('Completed on ' + fmtDateEn(d.issuedAt) + '   ·   Certificate No. ' + d.serial, 812, '400 18px Georgia, serif', '#4d5566', 0);

  /* ختم الجودة (يسار) */
  drawQualitySeal(x, 430, 962, 84, gold, goldL, navy);
  /* ختم الاعتماد (يمين) */
  drawAccreditedSeal(x, W - 430, 962, 84, gold, navy);

  /* التوقيع */
  const sx = W / 2;
  x.strokeStyle = 'rgba(16,27,51,.55)'; x.lineWidth = 1.6;
  x.beginPath(); x.moveTo(sx - 190, 1004); x.lineTo(sx + 190, 1004); x.stroke();
  x.textAlign = 'center';
  x.fillStyle = navy; x.font = 'italic 700 34px Georgia, "Times New Roman", serif';
  x.fillText(d.signer || '', sx, 986);
  x.fillStyle = gold; x.font = '600 13px Georgia, serif';
  try { x.letterSpacing = '1.6px'; } catch (e) {}
  x.fillText(String(d.signerRole || '').toUpperCase(), sx, 1032);
  try { x.letterSpacing = '0px'; } catch (e) {}
  x.fillStyle = mut; x.font = '400 13px Georgia, serif';
  x.fillText('Authorized Signature', sx, 1056);

  /* تذييل */
  x.fillStyle = 'rgba(24,33,58,.75)'; x.font = '400 13px Georgia, serif'; x.textAlign = 'center';
  x.fillText('This certificate confirms that the holder completed all lessons and assessments of the course.', W / 2, 1148);
  x.fillStyle = mut; x.font = '400 12px ui-monospace, Consolas, monospace';
  x.fillText('Verification code: ' + d.serial + '   |   ' + String(d.platform || APP_NAME_EN).toUpperCase(), W / 2, 1172);
}
function starPath(x, cx, cy, spikes, outer, inner) {
  let rot = -Math.PI / 2;
  const step = Math.PI / spikes;
  x.beginPath();
  x.moveTo(cx, cy - outer);
  for (let i = 0; i < spikes; i++) {
    x.lineTo(cx + Math.cos(rot) * outer, cy + Math.sin(rot) * outer);
    rot += step;
    x.lineTo(cx + Math.cos(rot) * inner, cy + Math.sin(rot) * inner);
    rot += step;
  }
  x.closePath();
}
function ringText(x, text, cx, cy, radius, color, font, spacing) {
  const chars = [...text];
  x.save();
  x.font = font; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  const widths = chars.map(c => x.measureText(c).width + spacing);
  const total = widths.reduce((a, b) => a + b, 0);
  let angle = -Math.PI / 2 - (total / radius) / 2;
  chars.forEach((c, i) => {
    const w = widths[i];
    angle += w / 2 / radius;
    x.save();
    x.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    x.rotate(angle + Math.PI / 2);
    x.fillText(c, 0, 0);
    x.restore();
    angle += w / 2 / radius;
  });
  x.restore();
}
function drawQualitySeal(x, cx, cy, r, gold, goldL, navy) {
  x.save();
  /* حلقة خارجية مزدوجة مع نقط */
  x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = gold; x.fill();
  x.beginPath(); x.arc(cx, cy, r - 5, 0, Math.PI * 2); x.fillStyle = goldL; x.fill();
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    x.beginPath(); x.arc(cx + Math.cos(a) * (r - 2.5), cy + Math.sin(a) * (r - 2.5), 1.4, 0, Math.PI * 2);
    x.fillStyle = navy; x.fill();
  }
  /* الوجه الداخلي */
  const g = x.createRadialGradient(cx - r / 3, cy - r / 3, 6, cx, cy, r - 14);
  g.addColorStop(0, '#fffaf0'); g.addColorStop(1, goldL);
  x.beginPath(); x.arc(cx, cy, r - 14, 0, Math.PI * 2); x.fillStyle = g; x.fill();
  x.beginPath(); x.arc(cx, cy, r - 14, 0, Math.PI * 2); x.strokeStyle = gold; x.lineWidth = 2; x.stroke();
  /* نص على الحلقة */
  ringText(x, 'QUALITY ASSURED · VERIFIED ·', cx, cy, r - 24, navy, '700 9px Georgia, serif', 1.6);
  /* نجمة وخطوط */
  starPath(x, cx, cy - 12, 5, 22, 9);
  const sg = x.createLinearGradient(cx, cy - 34, cx, cy + 10);
  sg.addColorStop(0, '#22345a'); sg.addColorStop(1, navy);
  x.fillStyle = sg; x.fill();
  x.strokeStyle = gold; x.lineWidth = 1; x.stroke();
  x.textAlign = 'center';
  x.fillStyle = navy; x.font = '700 14px Georgia, serif';
  x.fillText('QUALITY', cx, cy + 30);
  x.font = '700 11px Georgia, serif';
  x.fillStyle = gold;
  x.fillText('ASSURED', cx, cy + 45);
  x.restore();
}
function drawAccreditedSeal(x, cx, cy, r, gold, navy) {
  x.save();
  /* شرائط الذيل */
  x.fillStyle = navy;
  x.beginPath(); x.moveTo(cx - 28, cy + r - 14); x.lineTo(cx - 44, cy + r + 66); x.lineTo(cx - 14, cy + r + 48); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(cx + 28, cy + r - 14); x.lineTo(cx + 44, cy + r + 66); x.lineTo(cx + 14, cy + r + 48); x.closePath(); x.fill();
  /* حلقة مسننة (ختم) */
  const teeth = 36;
  x.beginPath();
  for (let i = 0; i <= teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r - 6;
    const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
    i === 0 ? x.moveTo(px, py) : x.lineTo(px, py);
  }
  x.closePath(); x.fillStyle = gold; x.fill();
  x.beginPath(); x.arc(cx, cy, r - 9, 0, Math.PI * 2); x.fillStyle = navy; x.fill();
  x.beginPath(); x.arc(cx, cy, r - 13, 0, Math.PI * 2); x.strokeStyle = gold; x.lineWidth = 1.4; x.stroke();
  const g = x.createRadialGradient(cx - r / 3, cy - r / 3, 6, cx, cy, r - 14);
  g.addColorStop(0, '#2b4170'); g.addColorStop(1, navy);
  x.beginPath(); x.arc(cx, cy, r - 16, 0, Math.PI * 2); x.fillStyle = g; x.fill();
  /* نص على الحلقة */
  ringText(x, 'ACCREDITED PROGRAM · OFFICIAL ·', cx, cy, r - 25, '#f3e6c4', '700 9px Georgia, serif', 1.6);
  /* نجمة */
  starPath(x, cx, cy - 12, 5, 19, 7.6);
  x.fillStyle = gold; x.fill();
  x.textAlign = 'center';
  x.fillStyle = '#f3e6c4'; x.font = '700 13px Georgia, serif';
  x.fillText('ACCREDITED', cx, cy + 30);
  x.font = '700 10px Georgia, serif';
  x.fillStyle = gold;
  x.fillText('PROGRAM', cx, cy + 44);
  x.restore();
}

/* ================= التشغيل ================= */
(async function init() {
  try { ST.previewCourse = sessionStorage.getItem(PREVIEW_KEY) || null; } catch (e) {}
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (session) {
      await loadAdmin();
      SESSION = { role: 'admin' };
      sess();
      VIEW = 'dashboard';
    } else if (SESSION && SESSION.role === 'student' && await loadStudent()) {
      const s = getStudent(SESSION.id);
      if (s.paid) { ST.courseId = s.courseId; ST.stab = 'lessons'; VIEW = 'scourse'; }
      else VIEW = 'student';
    } else {
      SESSION = null; sessionStorage.removeItem(SESS_KEY);
      await loadPublic();
    }
  } catch (e) {
    console.error(e);
    toast('مش قادر أتصل بالسيرفر · اتأكد من النت');
    try { await loadPublic(); } catch (e2) { console.error(e2); }
  }
  render();
})();
