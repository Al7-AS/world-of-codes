/* ==========================================================================
   الإضافات: المسارات · الشورتس · التحديات البرمجية · الفرق · الترتيب · الملعب
   الملف ده بيتحمل بعد app.js ويستخدم متغيراته (DB, VIEW, save, render ...)
   ========================================================================== */

const CH_RUN_TIMEOUT = 3000;     // وقت أقصى للكود الواحد (JavaScript)
const CH_FRAME_TIMEOUT = 4000;   // وقت أقصى لصفحة HTML/CSS
let CH_CACHE = null;             // رد السيرفر: التحديات ونتايج الطالب والفريق
let CH_OPEN = null;              // التحدي المفتوح حالياً عند الطالب
let CH_DRAFT = {};               // الكود اللي الطالب كتبه في كل تحدي (عشان ما يضيعش مع إعادة الرسم)
let PLAY = { lang: 'js', code: 'console.log("مرحبا يا عالم");' };

const fidNew = () => uid();

/* ------------------------------------------------------------------
   تشغيل الكود في المتصفح
   JavaScript بيتشغل في Web Worker منفصل، وHTML/CSS بيتشغل في iframe معزول
------------------------------------------------------------------ */
const WORKER_SRC = `
self.onmessage = function (e) {
  var d = e.data, logs = [], results = [];
  console.log = function () { logs.push(Array.prototype.map.call(arguments, String).join(' ')); };
  self.check = function (c, m) { if (!c) throw new Error(m || 'الشرط مش متحقق'); };
  try { (0, eval)(d.code); }
  catch (err) { self.postMessage({ fatal: String((err && err.message) || err), logs: logs, results: [] }); return; }
  for (var i = 0; i < d.tests.length; i++) {
    var t = d.tests[i];
    try { (0, eval)(t.code); results.push({ ok: true, name: t.name }); }
    catch (err) { results.push({ ok: false, name: t.name, msg: String((err && err.message) || err) }); }
  }
  self.postMessage({ logs: logs, results: results });
};`;

function runJs(code, tests) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
    const w = new Worker(url);
    let timer = null;
    const done = out => {
      clearTimeout(timer);
      w.terminate();
      URL.revokeObjectURL(url);
      resolve(out);
    };
    timer = setTimeout(() => done({ fatal: 'الكود بياخد وقت طويل، غالباً فيه حلقة مش بتخلص', logs: [], results: [] }), CH_RUN_TIMEOUT);
    w.onmessage = e => done(e.data);
    w.onerror = e => done({ fatal: (e && e.message) || 'في خطأ في الكود', logs: [], results: [] });
    w.postMessage({ code: String(code || ''), tests: tests || [] });
  });
}

function runHtml(src, tests, box) {
  return new Promise(resolve => {
    const nonce = uid();
    const payload = JSON.stringify(tests || []).replace(/</g, '\\u003c');
    const tail = `<script>(function(){var N=${JSON.stringify(nonce)};var T=${payload};` +
      `window.check=function(c,m){if(!c)throw new Error(m||'الشرط مش متحقق')};` +
      `window.addEventListener('load',function(){var R=[];for(var i=0;i<T.length;i++){` +
      `try{(0,eval)(T[i].code);R.push({ok:true,name:T[i].name})}catch(e){R.push({ok:false,name:T[i].name,msg:String(e&&e.message||e)})}}` +
      `parent.postMessage({nonce:N,results:R},'*')})})();<\/script>`;
    box.innerHTML = '';
    const fr = document.createElement('iframe');
    fr.className = 'ch-frame';
    fr.setAttribute('sandbox', 'allow-scripts');
    fr.srcdoc = String(src || '') + tail;
    box.appendChild(fr);
    let timer = null;
    const finish = out => {
      clearTimeout(timer);
      window.removeEventListener('message', onMsg);
      resolve(out);
    };
    const onMsg = e => {
      if (e.source === fr.contentWindow && e.data && e.data.nonce === nonce) finish({ results: e.data.results || [], logs: [] });
    };
    window.addEventListener('message', onMsg);
    timer = setTimeout(() => finish({ results: [], logs: [], fatal: 'الصفحة ماخدتش وقت كفاية، أو فيها خطأ' }), CH_FRAME_TIMEOUT);
  });
}

/* تحويل نص الاختبارات: كل اختبار في بلوك، والبلوكات بتتفصل بسطر فيه --- */
function parseTests(txt) {
  return String(txt || '').split(/^---\s*$/m).map(b => b.trim()).filter(Boolean).map((b, i) => {
    const lines = b.split('\n');
    if (lines.length === 1) return { name: 'اختبار ' + (i + 1), code: lines[0] };
    return { name: lines[0].trim() || ('اختبار ' + (i + 1)), code: lines.slice(1).join('\n') };
  });
}

/* ==========================================================================
   الأدمن: المسارات
========================================================================== */
function renderPaths() {
  const courses = DB.courses;
  const picks = courses.map((c, i) => `
    <label class="row small">
      <input type="checkbox" class="pCh" value="${c.id}">
      <input type="number" class="pOrd" data-for="${c.id}" value="${i + 1}" style="width:64px">
      <span>${esc(c.name)}</span>
    </label>`).join('') || '<p class="muted small">ضيف كورسات الأول.</p>';
  const list = (DB.paths || []).map(p => {
    const cs = (p.courseIds || []).map(id => courses.find(c => c.id === id)).filter(Boolean);
    return `<div class="card">
      <div class="row"><b class="grow">${esc(p.name)}</b>
        <button class="ghost sm danger-txt" onclick="delPath('${p.id}')">حذف</button></div>
      <ol class="small">${cs.map(c => `<li>${esc(c.name)}</li>`).join('') || '<li class="muted">مفيش كورسات</li>'}</ol>
    </div>`;
  }).join('') || '<p class="muted">مفيش مسارات لسه.</p>';
  $('#app').innerHTML = shell('paths', `
    <div class="card">
      <h2>المسارات</h2>
      <p class="muted small">المسار مجموعة كورسات بترتيب معين (زي Front End). اختار الكورسات وحدد ترتيبها.</p>
      <div class="row"><input id="pName" placeholder="اسم المسار" class="grow"></div>
      <div style="margin-top:10px">${picks}</div>
      <button class="sm" style="margin-top:10px" onclick="addPath()">إضافة المسار</button>
    </div>${list}`);
}
function addPath() {
  const name = ($('#pName').value || '').trim();
  const picked = $$('.pCh:checked').map(cb => {
    const ord = Number((document.querySelector(`.pOrd[data-for="${cb.value}"]`) || {}).value) || 0;
    return { id: cb.value, ord };
  }).sort((a, b) => a.ord - b.ord).map(x => x.id);
  if (!name || !picked.length) return toast('اكتب اسم المسار واختار كورس واحد على الأقل');
  DB.paths.push({ id: fidNew(), name, courseIds: picked, createdAt: Date.now() });
  save(); toast('تم إنشاء المسار'); render();
}
function delPath(id) {
  DB.paths = DB.paths.filter(p => p.id !== id);
  save(); render();
}

/* ==========================================================================
   الأدمن: الشورتس
========================================================================== */
function renderShorts() {
  const list = (DB.shorts || []).map(s => `
    <div class="card short-row">
      <div class="row">
        <b class="grow">${esc(s.title)}</b>
        <label class="small"><input type="checkbox" ${s.published !== false ? 'checked' : ''} onchange="toggleShort('${s.id}', this.checked)"> ظاهر للزوار</label>
        <button class="ghost sm danger-txt" onclick="delShort('${s.id}')">حذف</button>
      </div>
      ${s.fileId ? `<video class="short-thumb" src="${MEDIA}${esc(s.fileId)}" controls playsinline preload="metadata"></video>` : ''}
    </div>`).join('') || '<p class="muted">مفيش شورتس لسه.</p>';
  $('#app').innerHTML = shell('shorts', `
    <div class="card">
      <h2>الشورتس</h2>
      <p class="muted small">فيديوهات قصيرة بتكلم فيها الطلاب عن الجديد. بتظهر في الصفحة الرئيسية بنظام السحب لأعلى.</p>
      <div class="row"><input id="shTitle" placeholder="عنوان الفيديو" class="grow"></div>
      <div class="row" style="margin-top:8px"><input type="file" id="shFile" accept="video/*"></div>
      <button class="sm" style="margin-top:10px" onclick="addShort()">رفع الشورت</button>
    </div>${list}`);
}
async function addShort() {
  const title = ($('#shTitle').value || '').trim();
  const f = $('#shFile').files[0];
  if (!title || !f) return toast('اكتب العنوان واختار الفيديو');
  if (f.size > 50 * 1024 * 1024) return toast('الحد الأقصى 50 ميجا للفيديو');
  const fileId = fidNew();
  toast('جاري رفع الشورت...');
  try {
    await putFile(fileId, f);
    DB.shorts.push({ id: fidNew(), title, fileId, fileName: f.name, published: true, createdAt: Date.now() });
    save(); toast('تم رفع الشورت'); render();
  } catch (e) { console.error(e); toast('فشل الرفع: ' + (e.message || e)); }
}
function toggleShort(id, on) {
  const s = DB.shorts.find(x => x.id === id);
  if (!s) return;
  s.published = !!on;
  save();
}
function delShort(id) {
  const s = DB.shorts.find(x => x.id === id);
  if (!s) return;
  DB.shorts = DB.shorts.filter(x => x.id !== id);
  delFile(s.fileId);
  save(); render();
}

/* ==========================================================================
   الأدمن: التحديات
========================================================================== */
function renderChallenges() {
  const courses = DB.courses;
  const courseName = id => (courses.find(c => c.id === id) || {}).name || '—';
  const list = (DB.challenges || []).map(c => `
    <div class="card">
      <div class="row">
        <b class="grow">${esc(c.title)}</b>
        <span class="pill">${c.lang === 'html' ? 'HTML/CSS' : 'JavaScript'}</span>
        <span class="pill">${c.scope === 'platform' ? 'كل المنصة' : 'كورس: ' + esc(courseName(c.courseId))}</span>
        <span class="pill">${c.mode === 'team' ? 'فريق' : 'فردي'}</span>
        <button class="ghost sm danger-txt" onclick="delChallenge('${c.id}')">حذف</button>
      </div>
      <p class="small muted">${esc(c.desc || '')}</p>
      <p class="small">الاختبارات: ${(c.tests || []).length} · النقاط: ${c.points} · خصم المحاولة: ${c.penalty} · أقل نقاط: ${c.minPoints} · الترتيب: ${c.order}</p>
    </div>`).join('') || '<p class="muted">مفيش تحديات لسه.</p>';
  const courseOpts = courses.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  $('#app').innerHTML = shell('challenges', `
    <div class="card">
      <h2>التحديات البرمجية</h2>
      <div class="grid">
        <label>العنوان<input id="chT"></label>
        <label>النطاق
          <select id="chScope"><option value="course">كورس معين</option><option value="platform">كل طلاب المنصة</option></select>
        </label>
        <label>الكورس<select id="chC">${courseOpts}</select></label>
        <label>اللغة
          <select id="chL"><option value="js">JavaScript</option><option value="html">HTML/CSS</option></select>
        </label>
        <label>النوع
          <select id="chMode"><option value="solo">فردي</option><option value="team">فريق (داخل الكورس)</option></select>
        </label>
        <label>النقاط الكاملة<input id="chP" type="number" value="100"></label>
        <label>خصم كل محاولة فاشلة<input id="chPen" type="number" value="10"></label>
        <label>أقل نقاط<input id="chMin" type="number" value="10"></label>
        <label>الترتيب<input id="chO" type="number" value="${(DB.challenges || []).length + 1}"></label>
      </div>
      <label>السؤال<textarea id="chD" rows="3"></textarea></label>
      <label>الكود المبدئي اللي هيظهر للطالب<textarea id="chS" rows="4" class="code-area"></textarea></label>
      <label>الاختبارات
        <textarea id="chTests" rows="7" class="code-area" placeholder="اختبار الجمع
if (sum(2, 3) !== 5) throw new Error('2 + 3 لازم تطلع 5')"></textarea>
      </label>
      <p class="muted small">افصل بين الاختبارات بسطر فيه ---. أول سطر في كل اختبار اسمه، والباقي كود JavaScript. الكود بيتعمل له تشغيل، ولو الحل غلط يرمي خطأ. ممكن تستخدم check(شرط, رسالة).</p>
      <button class="sm" onclick="addChallenge()">حفظ التحدي</button>
    </div>${list}`);
}
function addChallenge() {
  const title = ($('#chT').value || '').trim();
  const scope = $('#chScope').value;
  const tests = parseTests($('#chTests').value);
  if (!title) return toast('اكتب عنوان التحدي');
  if (!tests.length) return toast('لازم اختبار واحد على الأقل عشان الحل يتقيّم');
  DB.challenges.push({
    id: fidNew(), title,
    desc: ($('#chD').value || '').trim(),
    lang: $('#chL').value,
    starter: $('#chS').value || '',
    scope,
    courseId: scope === 'course' ? $('#chC').value : null,
    mode: $('#chMode').value,
    points: Number($('#chP').value) || 100,
    penalty: Number($('#chPen').value) || 0,
    minPoints: Number($('#chMin').value) || 0,
    order: Number($('#chO').value) || 0,
    tests, published: true, createdAt: Date.now()
  });
  save(); toast('تم حفظ التحدي'); render();
}
function delChallenge(id) {
  DB.challenges = DB.challenges.filter(c => c.id !== id);
  save(); render();
}

/* ==========================================================================
   الأدمن: الفرق
========================================================================== */
function renderTeams() {
  const body = DB.courses.map(c => {
    const studs = DB.students.filter(s => s.courseId === c.id);
    const teams = (DB.teams || []).filter(t => t.courseId === c.id);
    const teamRows = teams.map(t => {
      const names = (t.memberIds || []).map(id => (studs.find(s => s.id === id) || {}).name || '').filter(Boolean);
      return `<div class="row small">
        <b class="grow">${esc(t.name)}</b>
        <span class="muted">${names.map(esc).join('، ')}</span>
        <button class="ghost sm danger-txt" onclick="delTeam('${t.id}')">حذف</button>
      </div>`;
    }).join('') || '<p class="muted small">مفيش فرق في الكورس ده.</p>';
    const picks = studs.map(s => `<label class="row small"><input type="checkbox" class="tm_${c.id}" value="${s.id}"> ${esc(s.name)}</label>`).join('')
      || '<span class="muted small">مفيش طلاب في الكورس ده</span>';
    return `<div class="card">
      <h3>${esc(c.name)}</h3>
      ${teamRows}
      <div class="row" style="margin-top:8px"><input id="tn_${c.id}" placeholder="اسم الفريق" class="grow"></div>
      <div style="margin-top:8px">${picks}</div>
      <button class="sm" style="margin-top:8px" onclick="addTeam('${c.id}')">إنشاء فريق</button>
    </div>`;
  }).join('') || '<p class="muted">ضيف كورس الأول.</p>';
  $('#app').innerHTML = shell('teams', `
    <div class="card"><h2>الفرق</h2>
      <p class="muted small">الفريق بيكون داخل كورس واحد. التحديات الجماعية بتتحسب نقاطها على الفريق كله.</p>
    </div>${body}`);
}
function addTeam(cid) {
  const name = ($(`#tn_${cid}`).value || '').trim();
  const memberIds = $$(`.tm_${cid}:checked`).map(x => x.value);
  if (!name || !memberIds.length) return toast('اكتب اسم الفريق واختار الأعضاء');
  DB.teams.push({ id: fidNew(), courseId: cid, name, memberIds, createdAt: Date.now() });
  save(); toast('تم إنشاء الفريق'); render();
}
function delTeam(id) {
  DB.teams = DB.teams.filter(t => t.id !== id);
  save(); render();
}

/* ==========================================================================
   الأدمن: نتايج التحديات (كل محاولة مع الكود)
========================================================================== */
function renderResults() {
  const nameOf = id => (DB.students.find(s => s.id === id) || {}).name || id;
  const titleOf = id => (DB.challenges.find(c => c.id === id) || {}).title || id;
  const rows = (DB.chres || []).slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const body = rows.map(r => `
    <tr>
      <td>${esc(nameOf(r.studentId))}</td>
      <td>${esc(titleOf(r.challengeId))}</td>
      <td>${r.solved ? '✔' : '✘'}</td>
      <td>${r.attempts || 0}</td>
      <td>${r.points || 0}</td>
      <td><details><summary>الكود</summary><pre class="code-out">${esc(r.src || '')}</pre></details></td>
    </tr>`).join('');
  $('#app').innerHTML = shell('results', `
    <div class="card"><h2>نتايج التحديات</h2>
      <p class="muted small">كل محاولة طالب مسجلة هنا، ومعاها الكود اللي كتبه.</p>
      ${rows.length ? `<div style="overflow-x:auto"><table class="tbl">
        <tr><th>الطالب</th><th>التحدي</th><th>حل؟</th><th>المحاولات</th><th>النقاط</th><th>الكود</th></tr>${body}
      </table></div>` : '<p class="muted">لسه مفيش محاولات.</p>'}
    </div>`);
}

/* ==========================================================================
   الطالب: التحديات
========================================================================== */
function renderSChallenges() {
  $('#app').innerHTML = studentShell('schallenges', '<div class="card"><h2>التحديات</h2><p class="muted">جاري التحميل...</p></div>');
  loadSChallenges();
}
async function loadSChallenges() {
  try {
    CH_CACHE = await studentRpc('student_challenges', {});
  } catch (e) { console.error(e); toast(rpcErrMsg(e)); CH_CACHE = { challenges: [], myResults: [], team: null }; }
  drawSChallenges();
}
function challengeOf() { return ((CH_CACHE && CH_CACHE.challenges) || []).find(x => x.id === CH_OPEN); }
function draftOf(c) { return Object.prototype.hasOwnProperty.call(CH_DRAFT, c.id) ? CH_DRAFT[c.id] : (c.starter || ''); }
function drawSChallenges() {
  const d = CH_CACHE || { challenges: [], myResults: [], team: null };
  const res = {};
  (d.myResults || []).forEach(r => { res[r.challengeId] = r; });
  const cards = (d.challenges || []).map(c => {
    const r = res[c.id];
    const st = r && r.solved ? `<span class="pill">حليته · ${r.points} نقطة</span>`
      : r ? `<span class="pill">محاولات: ${r.attempts}</span>` : '<span class="pill">جديد</span>';
    return `<div class="card ch-card">
      <div class="row"><b class="grow">${esc(c.title)}</b>${st}</div>
      <p class="small muted">${esc(c.desc || '')}</p>
      <div class="row small muted">
        <span>${c.lang === 'html' ? 'HTML/CSS' : 'JavaScript'}</span>
        <span>${c.scope === 'platform' ? 'عام للمنصة' : 'كورس'}</span>
        <span>${c.mode === 'team' ? 'تحدي فريق' : 'فردي'}</span>
        <span>${c.points} نقطة</span>
      </div>
      <button class="sm" style="margin-top:8px" onclick="openChallenge('${c.id}')">افتح التحدي</button>
    </div>`;
  }).join('') || '<p class="muted">مفيش تحديات متاحة دلوقتي.</p>';
  const team = d.team ? `<p class="small">فريقك: <b>${esc(d.team.name)}</b></p>` : '';
  $('#app').innerHTML = studentShell('schallenges', `
    <div class="card"><h2>التحديات</h2>${team}
      <p class="muted small">اكتب الحل واضغط "سلّم الحل". النظام بيجرب الكود على الاختبارات، ولو صح بتاخد النقاط. كل محاولة فاشلة قبل الحل بتقلل النقاط.</p>
    </div>
    ${CH_OPEN ? '<div id="chEditor"></div>' : ''}
    <div class="grid">${cards}</div>`);
  if (CH_OPEN) drawEditor();
}
function openChallenge(id) {
  CH_OPEN = id;
  drawSChallenges();
  const ed = $('#chEditor');
  if (ed) ed.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function closeChallenge() { CH_OPEN = null; drawSChallenges(); }
function drawEditor() {
  const c = challengeOf();
  if (!c) return;
  $('#chEditor').innerHTML = `<div class="card ch-editor">
    <div class="row"><b class="grow">${esc(c.title)}</b><button class="ghost sm" onclick="closeChallenge()">إغلاق</button></div>
    <p class="small">${esc(c.desc || '')}</p>
    <textarea id="chCode" class="code-area" rows="12" spellcheck="false" oninput="CH_DRAFT['${c.id}']=this.value">${esc(draftOf(c))}</textarea>
    <div class="row" style="margin-top:8px">
      <button class="ghost sm" onclick="runChallenge()">شغّل الكود</button>
      <button class="sm" onclick="submitChallenge()">سلّم الحل</button>
    </div>
    <div id="chPreview" class="ch-preview"></div>
    <div id="chOut" class="ch-out"></div>
  </div>`;
}
async function checkChallenge() {
  const c = challengeOf();
  if (!c) return null;
  const code = draftOf(c);
  $('#chOut').innerHTML = '<p class="muted small">جاري التشغيل...</p>';
  const r = c.lang === 'html'
    ? await runHtml(code, c.tests || [], $('#chPreview'))
    : await runJs(code, c.tests || []);
  if (c.lang !== 'html') $('#chPreview').innerHTML = (r.logs || []).length ? `<pre class="code-out">${esc(r.logs.join('\n'))}</pre>` : '';
  return { c, code, r };
}
function showResults(r) {
  const rows = (r.results || []).map(x => `<li class="${x.ok ? 'ok' : 'bad'}">${x.ok ? '✔' : '✘'} ${esc(x.name)}${x.ok ? '' : ' — ' + esc(x.msg || '')}</li>`).join('');
  $('#chOut').innerHTML = (r.fatal ? `<p class="bad">${esc(r.fatal)}</p>` : '') + (rows ? `<ul class="tests">${rows}</ul>` : '');
}
async function runChallenge() {
  const pr = await checkChallenge();
  if (pr) showResults(pr.r);
}
async function submitChallenge() {
  const pr = await checkChallenge();
  if (!pr) return;
  const { c, code, r } = pr;
  showResults(r);
  const passed = !r.fatal && (r.results || []).length > 0 && r.results.every(x => x.ok);
  try {
    const out = await studentRpc('student_challenge_attempt', { p_challenge: c.id, p_passed: passed, p_src: code });
    toast(out.solved ? `ممتاز! كسبت ${out.points} نقطة` : `المحاولة رقم ${out.attempts} · لسه فيه اختبارات بتفشل`);
    await loadSChallenges();
  } catch (e) { console.error(e); toast(rpcErrMsg(e)); }
}

/* ==========================================================================
   الطالب: الترتيب (الكورس · المنصة · الفرق)
========================================================================== */
async function renderSBoard() {
  $('#app').innerHTML = studentShell('sboard', '<div class="card"><h2>الترتيب</h2><p class="muted">جاري التحميل...</p></div>');
  let b;
  try { b = await studentRpc('student_leaderboards', {}); }
  catch (e) { console.error(e); return toast(rpcErrMsg(e)); }
  const table = rows => rows && rows.length
    ? `<table class="tbl"><tr><th>#</th><th>الاسم</th><th>النقاط</th></tr>${rows.map((r, i) =>
        `<tr class="${(r.me || r.mine) ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.points}</td></tr>`).join('')}</table>`
    : '<p class="muted small">لسه مفيش نقاط.</p>';
  $('#app').innerHTML = studentShell('sboard', `
    <div class="card"><h2>الترتيب</h2><p class="muted small">النقاط بتتجمع من التحديات اللي بتحلها.</p></div>
    <div class="grid">
      <div class="card"><h3>ترتيب الكورس</h3>${table(b.course)}</div>
      <div class="card"><h3>ترتيب المنصة</h3>${table(b.platform)}</div>
      <div class="card"><h3>ترتيب الفرق</h3>${table(b.teams)}</div>
    </div>`);
}

/* ==========================================================================
   الطالب: الملعب (تجربة حرة، مش بتأثر على النقاط)
========================================================================== */
function renderSPlay() {
  $('#app').innerHTML = studentShell('splay', `
    <div class="card">
      <h2>الملعب</h2>
      <p class="muted small">جرّب الكود زي ما تحب. التجربة دي مش بتتسجل ومش بتأثر على نقاطك.</p>
      <div class="row"><select id="plLang"><option value="js">JavaScript</option><option value="html">HTML/CSS</option></select></div>
      <textarea id="plCode" class="code-area" rows="12" spellcheck="false" style="margin-top:8px">${esc(PLAY.code)}</textarea>
      <div class="row" style="margin-top:8px"><button class="sm" onclick="runPlay()">شغّل</button></div>
      <div id="plOut" class="ch-preview"></div>
    </div>`);
  $('#plLang').value = PLAY.lang;
  $('#plLang').onchange = e => { PLAY.lang = e.target.value; };
  $('#plCode').oninput = e => { PLAY.code = e.target.value; };
}
async function runPlay() {
  const out = $('#plOut');
  if (PLAY.lang === 'html') { await runHtml(PLAY.code, [], out); return; }
  out.innerHTML = '<p class="muted small">جاري التشغيل...</p>';
  const r = await runJs(PLAY.code, []);
  out.innerHTML = (r.fatal ? `<p class="bad">${esc(r.fatal)}</p>` : '')
    + `<pre class="code-out">${esc((r.logs || []).join('\n') || '(مفيش مخرجات)')}</pre>`;
}

/* ==========================================================================
   الصفحة الرئيسية: المسارات + الشورتس (نظام تيك توك)
========================================================================== */
function homePathsHTML() {
  const paths = (DB.paths || []).filter(p => (p.courseIds || []).length);
  if (!paths.length) return '';
  const cards = paths.map(p => {
    const cs = (p.courseIds || []).map(id => DB.courses.find(c => c.id === id)).filter(Boolean);
    return `<div class="card path-card">
      <b>${esc(p.name)}</b>
      <ol class="small">${cs.map(c => `<li>${esc(c.name)}</li>`).join('')}</ol>
      <small class="muted">${cs.length} كورس</small>
    </div>`;
  }).join('');
  return `<section class="home-paths" id="home-paths"><h2 class="sec-title">المسارات</h2><div class="grid">${cards}</div></section>`;
}
function homeShortsHTML() {
  const shorts = (DB.shorts || []).filter(s => s.published !== false && s.fileId);
  if (!shorts.length) return '';
  const items = shorts.map(s => `<div class="short">
      <video src="${MEDIA}${esc(s.fileId)}" controls playsinline preload="metadata"></video>
      <div class="short-cap">${esc(s.title)}</div>
    </div>`).join('');
  return `<section class="home-shorts" id="home-shorts"><h2 class="sec-title">شورتس</h2><div class="shorts-feed">${items}</div></section>`;
}

/* بيتنده بعد كل رسم: بيشغّل الفيديو اللي ظاهر بس ويوقف الباقي */
function shortsAfterRender() {
  $$('[data-exam-load]').forEach(el => {
    if (el.dataset.loaded) return;
    el.dataset.loaded = '1';
    loadExamInto(el, el.dataset.examLoad);
  });
  const vids = $$('.shorts-feed video');
  if (!vids.length || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    const v = en.target;
    if (en.isIntersecting && en.intersectionRatio >= 0.6) v.play().catch(() => {});
    else v.pause();
  }), { threshold: [0, 0.6] });
  vids.forEach(v => io.observe(v));
}

/* ==========================================================================
   الامتحانات التفاعلية (v4)
   الأدمن: يرفع PDF الأسئلة → الكود يقرأ الأسئلة والاختيارات → الأدمن يختار الإجابة الصح
   الطالب: يشوف الأسئلة كفورم تفاعلي → يسلّم → النتيجة فوراً + الإجابة الصح للأسئلة الغلط
========================================================================== */
const EXAM_QS = {};   // أسئلة الامتحان اللي الطالب فاتحه (عشان التسليم)

/* ---------- قراءة الأسئلة من نص الـ PDF ---------- */
function parseExamText(text) {
  const norm = String(text || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const lines = norm.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const qRe = /^(\d{1,3})\s*[\).\-:：]\s*(.+)$/;
  const oRe = /^([A-Ea-eأبجدهـ])\s*[\).\-:：]\s*(.+)$/;
  const out = [];
  let cur = null;
  lines.forEach(line => {
    const q = line.match(qRe);
    if (q) { cur = { q: q[2].trim(), opts: [], correct: -1, type: 'mcq' }; out.push(cur); return; }
    if (!cur) return;                              // كلام قبل أول سؤال (عنوان مثلاً) بيتجاهل
    const o = line.match(oRe);
    if (o) { cur.opts.push(o[2].trim()); return; }
    if (cur.opts.length) cur.opts[cur.opts.length - 1] += ' ' + line;   // سطر تكملة لاختيار
    else cur.q += ' ' + line;                                           // سطر تكملة للسؤال
  });
  out.forEach(q => {
    if (!q.opts.length && /صح|خطأ|غلط/.test(q.q)) q.opts = ['صح', 'غلط'];
    if (q.opts.length < 2) { q.type = 'essay'; q.opts = []; }
  });
  return out;
}

/* ---------- الأدمن: بناء الامتحان ---------- */
function examBuilderCard(c) {
  const d = ST.exDraft && ST.exDraft.cid === c.id ? ST.exDraft : null;
  if (!d) {
    return `<div class="card"><h3>إضافة امتحان من ملف PDF</h3>
      <p class="muted small">ارفع ملف الأسئلة. الكود بيقرأ الأسئلة والاختيارات، وبعدين انت تختار الإجابة الصح لكل سؤال. الطالب بيشوف الامتحان تفاعلي من غير ملف الإجابات.</p>
      <input id="exPdfTitle" placeholder="عنوان الامتحان" style="margin:10px 0">
      <input type="file" id="exQFile" accept="application/pdf,.pdf">
      <div class="row" style="margin-top:12px"><button onclick="examReadPdf('${c.id}')">اقرأ الملف</button></div>
    </div>`;
  }
  const qs = d.questions.map((q, i) => examQHTML(q, i)).join('') ||
    '<p class="muted">مقدرتش أقرأ أسئلة من الملف. ضيف الأسئلة يدوي بزرار + سؤال، أو جرّب PDF نصي مش صورة.</p>';
  return `<div class="card">
    <h3>مراجعة الامتحان: ${esc(d.title)}</h3>
    <p class="muted small">اختار الإجابة الصح بالدائرة جنب كل اختيار. لو القراءة مش دقيقة عدّل النص.</p>
    ${qs}
    <div class="row" style="margin-top:12px"><button class="ghost sm" onclick="examAddQ()">+ سؤال</button></div>
    <div class="row" style="margin-top:14px"><button onclick="examSave()">احفظ الامتحان</button>
      <button class="ghost sm" onclick="ST.exDraft=null;render()">إلغاء</button></div>
  </div>`;
}
function examQHTML(q, i) {
  const isEssay = q.type === 'essay';
  const opts = isEssay ? '<p class="muted small">سؤال مقالي: بيتصحح يدوي من المدير.</p>'
    : `<div class="small muted" style="margin-top:6px">الاختيارات (اختار الصح):</div>` +
      q.opts.map((o, j) => `<div class="row" style="margin:4px 0">
        <input type="radio" name="exc_${i}" ${q.correct === j ? 'checked' : ''} onchange="examPick(${i},${j})" style="width:auto">
        <input value="${esc(o)}" class="grow" oninput="examOpt(${i},${j},this.value)"></div>`).join('') +
      `<button class="ghost sm" onclick="examAddOpt(${i})">+ اختيار</button>`;
  return `<div class="card" style="margin-top:10px">
    <div class="row">
      <b>${i + 1}.</b>
      <select onchange="examType(${i},this.value)">
        <option value="mcq" ${isEssay ? '' : 'selected'}>اختيار</option>
        <option value="essay" ${isEssay ? 'selected' : ''}>مقالي</option>
      </select>
      <button class="ghost sm danger-txt" onclick="examDelQ(${i})">حذف</button>
    </div>
    <textarea rows="2" style="width:100%;margin-top:6px" oninput="examQ(${i},this.value)">${esc(q.q)}</textarea>
    ${opts}
  </div>`;
}
async function examReadPdf(cid) {
  const title = ($('#exPdfTitle').value || '').trim();
  const qFile = $('#exQFile').files[0];
  if (!title) return toast('اكتب عنوان الامتحان');
  if (!qFile) return toast('اختار ملف الأسئلة');
  toast('جاري قراءة الملف...');
  let text = '';
  try { text = await readPdfText(qFile); }
  catch (e) { console.error(e); return toast('مش قادر أقرأ الملف · اتأكد إنه PDF نصي مش صورة'); }
  const questions = parseExamText(text);
  ST.exDraft = { cid, title, qFile, questions };
  toast(questions.length ? `اتقرأ ${questions.length} سؤال · راجعهم واختار الإجابات` : 'مفيش أسئلة اتقرت · ضيفهم يدوي');
  render();
}
function examPick(i, j) { ST.exDraft.questions[i].correct = j; }
function examOpt(i, j, v) { ST.exDraft.questions[i].opts[j] = v; }
function examQ(i, v) { ST.exDraft.questions[i].q = v; }
function examType(i, t) {
  const q = ST.exDraft.questions[i];
  q.type = t;
  if (t === 'essay') { q.opts = []; q.correct = -1; }
  else if (!q.opts.length) { q.opts = ['', '']; q.correct = -1; }
  render();
}
function examAddOpt(i) { ST.exDraft.questions[i].opts.push(''); render(); }
function examAddQ() { ST.exDraft.questions.push({ type: 'mcq', q: '', opts: ['', ''], correct: -1 }); render(); }
function examDelQ(i) { ST.exDraft.questions.splice(i, 1); render(); }
async function examSave() {
  const d = ST.exDraft;
  if (!d) return;
  if (!d.questions.length) return toast('ضيف سؤال واحد على الأقل');
  for (let i = 0; i < d.questions.length; i++) {
    const q = d.questions[i];
    if (!String(q.q || '').trim()) return toast(`السؤال ${i + 1} فاضي`);
    if (q.type === 'mcq') {
      if (q.opts.some(o => !String(o).trim())) return toast(`في اختيار فاضي في السؤال ${i + 1}`);
      if (q.opts.length < 2 || q.correct < 0 || q.correct >= q.opts.length) return toast(`اختار الإجابة الصح للسؤال ${i + 1}`);
    }
  }
  const qId = uid();
  try { await putFile(qId, d.qFile); }
  catch (e) { console.error(e); return toast('مش قادر أرفع ملف الأسئلة'); }
  const questions = d.questions.map(q => q.type === 'essay'
    ? { type: 'essay', q: q.q.trim() }
    : { type: 'mcq', q: q.q.trim(), opts: q.opts.map(o => o.trim()), correct: q.correct });
  DB.exams.push({ id: uid(), courseId: d.cid, title: d.title, questionsFileId: qId, questionsFileName: d.qFile.name, questions });
  ST.exDraft = null;
  save(); toast('تم حفظ الامتحان'); render();
}

/* ---------- الطالب: الامتحانات ---------- */
function studentExams(cid) {
  const exs = DB.exams.filter(e => e.courseId === cid);
  if (!exs.length) return '<div class="card muted">لا توجد امتحانات في الكورس.</div>';
  return exs.map((ex, i) => {
    const style = `--d:${(i % 6) * .04}s`;
    const g = DB.grades.find(x => x.studentId === SESSION.id && x.examId === ex.id);
    if (g) return examResultCard(ex, g, style);
    return `<div class="card" style="${style}">
      <h3>${esc(ex.title)}</h3>
      <div data-exam-load="${ex.id}" class="exam-box"><p class="muted small">جاري تحميل الامتحان...</p></div>
    </div>`;
  }).join('');
}
function examResultCard(ex, g, style) {
  const review = g.review || [];
  const rows = review.map(r => {
    if (r.type === 'essay') return `<li class="muted"><b>${r.n}.</b> ${esc(r.q || '')} · مقالي، بيتصحح من المدير</li>`;
    const picked = r.picked != null && r.opts ? r.opts[r.picked] : null;
    if (r.ok) return `<li class="ok"><b>${r.n}.</b> ${esc(r.q || '')} ✔ ${esc(picked || '')}</li>`;
    return `<li class="bad"><b>${r.n}.</b> ${esc(r.q || '')} ✘ إجابتك: ${esc(picked || 'ما اخترتش')} · <b>الصح: ${esc(r.correctText || '')}</b></li>`;
  }).join('');
  return `<div class="card" style="${style}">
    <div class="row"><h3 style="margin:0" class="grow">${esc(ex.title)}</h3>
      <span class="pill ok">${Math.round((g.score / (g.max || 1)) * 100)}%</span></div>
    <p style="margin:10px 0 0">درجتك: <b style="font-size:22px">${g.score}</b> / ${g.max}</p>
    ${rows ? `<ol class="review">${rows}</ol>` : ''}
  </div>`;
}
async function loadExamInto(el, exId) {
  let qs;
  try { qs = await studentRpc('student_exam_questions', { p_exam: exId }); }
  catch (e) { console.error(e); el.innerHTML = `<p class="bad">${esc(rpcErrMsg(e))}</p>`; return; }
  EXAM_QS[exId] = qs;
  const ex = DB.exams.find(e => e.id === exId) || {};
  const pdf = ex.questionsFileId
    ? `<details class="small" style="margin-bottom:12px"><summary style="cursor:pointer">عرض ملف الامتحان الأصلي</summary>
         <iframe id="pdf_${exId}" title="${esc(ex.title)}" style="width:100%;height:50vh;min-height:300px;border:0;border-radius:12px;margin-top:8px;background:#fff"></iframe></details>`
    : '';
  const items = qs.map(q => {
    const name = `eq_${exId}_${q.n}`;
    const head = `<div style="margin-bottom:6px"><b>${q.n}.</b> ${esc(q.q || ('سؤال ' + q.n))}</div>`;
    if (q.type === 'essay') return `<div class="eq">${head}<textarea name="${name}" rows="4" style="width:100%" placeholder="اكتب إجابتك"></textarea></div>`;
    return `<div class="eq">${head}${(q.opts || []).map((o, j) => `<label class="opt">
      <input type="radio" name="${name}" value="${j}" style="width:auto"> ${esc(o)}</label>`).join('')}</div>`;
  }).join('');
  el.innerHTML = `${pdf}${items}
    <button style="margin-top:12px" onclick="submitExamNow('${exId}')">سلّم الامتحان</button>`;
  const fr = el.querySelector(`#pdf_${exId}`);
  if (fr && ex.questionsFileId) fr.src = MEDIA + ex.questionsFileId;
}
async function submitExamNow(exId) {
  const box = document.querySelector(`[data-exam-load="${exId}"]`);
  const qs = EXAM_QS[exId] || [];
  if (!box || !qs.length) return;
  const answers = [], missing = [];
  qs.forEach(q => {
    const name = `eq_${exId}_${q.n}`;
    if (q.type === 'essay') {
      const t = ((box.querySelector(`textarea[name="${name}"]`) || {}).value || '').trim();
      answers.push(t); if (!t) missing.push(q.n);
    } else {
      const r = box.querySelector(`input[name="${name}"]:checked`);
      answers.push(r ? Number(r.value) : null); if (!r) missing.push(q.n);
    }
  });
  if (missing.length && !confirm(`فيه أسئلة مش متجاوب عليها (${missing.join('، ')}). تسلّم برضه؟`)) return;
  try {
    const res = await studentRpc('student_submit_exam', { p_exam: exId, p_answers: answers });
    await loadStudent();
    toast(`درجتك ${res.score} / ${res.max}`);
    render();
  } catch (e) { console.error(e); toast(rpcErrMsg(e)); }
}
