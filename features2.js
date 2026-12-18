/* ==========================================================================
   الامتحانات التفاعلية (من PDF) · الخزنة · المظهر الداكن/الفاتح · الأنيميشن
   بيتحمل بعد features.js وقبل app.js
   ========================================================================== */

/* ---------------- المظهر: داكن ذهبي (افتراضي) وفاتح أبيض وزيتوني ---------------- */
function currentTheme() {
  try { return localStorage.getItem('wc_theme') === 'light' ? 'light' : 'dark'; } catch (e) { return 'dark'; }
}
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('wc_theme', t); } catch (e) { /* مش مشكلة */ }
  const b = document.getElementById('themeBtn');
  if (b) b.textContent = t === 'dark' ? '☀' : '☾';
}
function toggleTheme() { applyTheme(currentTheme() === 'dark' ? 'light' : 'dark'); }
function ensureThemeBtn() {
  if (document.getElementById('themeBtn')) return;
  const b = document.createElement('button');
  b.id = 'themeBtn';
  b.className = 'theme-btn';
  b.setAttribute('aria-label', 'تغيير المظهر');
  b.onclick = toggleTheme;
  document.body.appendChild(b);
  applyTheme(currentTheme());
}
applyTheme(currentTheme());

/* ---------------- أرقام متحركة وأشرطة ---------------- */
function animateCounters() {
  $$('[data-count]').forEach(el => {
    if (el.dataset.done) return;
    el.dataset.done = '1';
    const to = Number(el.dataset.count) || 0;
    const dur = 1000, t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(to * e).toLocaleString('ar-EG');
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/* ---------------- بعد كل رسم ---------------- */
function afterRender() {
  shortsAfterRender();
  animateCounters();
  ensureThemeBtn();
}

/* ==========================================================================
   الأدمن: إضافة امتحان من PDF
   - المدير بيرفع ملف الأسئلة، والمنصة بتقرأ الأسئلة والاختيارات
   - المدير بيدوس على الإجابة الصح لكل سؤال
   ========================================================================== */
let EXV2 = null;   // المسودة: { cid, title, qFile, questions, problems }

function parseExamPdf(text) {
  const norm = String(text || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const lines = norm.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const qRe = /^(\d{1,3})\s*[\).\-:：]\s*(.+)$/;
  const oRe = /^([A-Ha-hأبجدهوز])\s*[\).\-:：]\s*(.+)$/;
  const isTF = t => /(صح|صحيح|خطأ|خطا|غلط|true|false)/i.test(t);
  const raw = [];
  let cur = null;
  lines.forEach(l => {
    const qm = l.match(qRe);
    if (qm) { cur = { n: Number(qm[1]), q: qm[2], opts: [] }; raw.push(cur); return; }
    const om = l.match(oRe);
    if (om && cur) { cur.opts.push(om[2]); return; }
    if (cur && !cur.opts.length) cur.q += ' ' + l;
  });
  const problems = [];
  if (!raw.length) problems.push('مقدرتش ألاقي أسئلة مرقمة في الملف (1) 2) ...)');
  raw.forEach((x, i) => { if (x.n !== i + 1) problems.push('الترقيم مش متسلسل عند السؤال ' + x.n); });
  const questions = raw.map(x => {
    if (x.opts.length >= 2) return { q: x.q, kind: 'choice', opts: x.opts.slice(0, 6), correct: null };
    if (isTF(x.q)) return { q: x.q, kind: 'tf', opts: ['صح', 'غلط'], correct: null };
    return { q: x.q, kind: 'essay', opts: [], correct: null, model: '' };
  });
  return { questions, problems };
}


async function exv2Read(cid) {
  const f = $('#exv2File').files[0];
  if (!f) return;
  toast('جاري قراءة الأسئلة…');
  let text = '';
  try { text = await readPdfText(f); }
  catch (e) { console.error(e); return toast('مش قادر أقرأ الملف · لازم يكون PDF نصي مش صورة'); }
  const parsed = parseExamPdf(text);
  EXV2 = { cid, title: ($('#exv2Title').value || '').trim(), qFile: f, ...parsed };
  render();
}

function exv2Correct(i, k) { EXV2.questions[i].correct = k; render(); }
function exv2Kind(i, kind) {
  const q = EXV2.questions[i];
  q.kind = kind;
  q.opts = kind === 'tf' ? ['صح', 'غلط'] : (kind === 'choice' ? q.opts : []);
  q.correct = null;
  render();
}


/* ==========================================================================
   الطالب: الامتحان التفاعلي
   ========================================================================== */
function studentExamsV2(cid) {
  const exs = DB.exams.filter(e => e.courseId === cid);
  if (!exs.length) return '<div class="card"><p class="muted">مفيش امتحانات لسه.</p></div>';
  return exs.map((ex, i) => {
    const g = DB.grades.find(x => x.examId === ex.id);
    if (g && g.details) return examResultCard(ex, g, i);
    if (g) return `<div class="card ex-card" style="--d:${i * .05}s"><h3>${esc(ex.title)}</h3>
      <p>سلّمت الامتحان · درجتك ${g.score} من ${g.max}</p></div>`;
    return examTakeCard(ex, i);
  }).join('');
}
function examTakeCard(ex, idx) {
  const qs = ex.questions || [];
  const items = qs.map((q, i) => q.type === 'essay'
    ? `<div class="ex-q" style="--d:${i * .04}s"><b>${i + 1}. ${esc(q.q || '')}</b>
        <textarea rows="3" name="ev_${ex.id}_${i}" oninput="exProgress('${ex.id}')"></textarea></div>`
    : `<div class="ex-q" style="--d:${i * .04}s"><b>${i + 1}. ${esc(q.q || '')}</b>
        <div class="ex-opts">${(q.opts || []).map((o, k) => `<label class="ex-opt">
          <input type="radio" name="ev_${ex.id}_${i}" value="${k}" onchange="exProgress('${ex.id}')">
          <span>${esc(o)}</span></label>`).join('')}</div></div>`).join('');
  return `<div class="card ex-card" style="--d:${idx * .05}s" id="ex_${ex.id}">
    <h3>${esc(ex.title)}</h3>
    <div class="ex-bar"><i id="exp_${ex.id}" style="width:0%"></i></div>
    <p class="muted small" id="ext_${ex.id}">0 من ${qs.length} سؤال</p>
    ${items || '<p class="muted">الامتحان فاضي.</p>'}
    <button class="sm" onclick="submitExamV2('${ex.id}')">سلّم الامتحان</button>
  </div>`;
}
function exProgress(exId) {
  const ex = DB.exams.find(e => e.id === exId);
  if (!ex) return;
  const qs = ex.questions || [];
  const done = qs.filter((q, i) => {
    if (q.type === 'essay') return (document.querySelector(`[name="ev_${exId}_${i}"]`) || {}).value;
    return document.querySelector(`input[name="ev_${exId}_${i}"]:checked`);
  }).length;
  const bar = document.getElementById('exp_' + exId);
  const txt = document.getElementById('ext_' + exId);
  if (bar) bar.style.width = (qs.length ? Math.round(done / qs.length * 100) : 0) + '%';
  if (txt) txt.textContent = `${done} من ${qs.length} سؤال`;
}
function examResultCard(ex, g, idx) {
  const pending = !!g.essayPending;
  const objectiveMax = Number(g.objectiveMax ?? (g.details || []).filter(x => x.type !== 'essay').length);
  const autoScore = Number(g.autoScore ?? g.score ?? 0);
  const finalScore = Number(g.score || 0);
  const pct = g.max ? Math.round((finalScore / g.max) * 100) : 0;
  return `<div class="card ex-card" style="--d:${idx * .05}s">
    <h3>${esc(ex.title)}</h3>
    <div class="score-ring" style="--p:${pending ? (objectiveMax ? Math.round(autoScore / objectiveMax * 100) : 0) : pct}"><div><b>${pending ? autoScore : finalScore}</b><small>من ${pending ? objectiveMax : g.max}</small></div></div>
    ${pending ? `<div style="margin-top:14px;padding:14px;border:1px solid var(--line);border-radius:12px;background:var(--card2,rgba(120,130,160,.08))"><b>تم استلام امتحانك بنجاح.</b><p class="small">ظهرت نتيجة الأسئلة الموضوعية، أما الأسئلة المقالية فما زالت قيد التصحيح لدى مدير المنصة. سيتم إضافة درجاتها إلى حسابك فور الانتهاء من التصحيح.</p></div>` : `<p class="muted small" style="text-align:center">درجتك النهائية ${finalScore} من ${g.max} · ${pct}%</p>`}
    ${!pending && g.answersFileUrl ? `<a href="${esc(g.answersFileUrl)}" style="display:inline-flex;margin-top:12px;padding:9px 14px;border-radius:9px;background:var(--acc);color:white;text-decoration:none" target="_blank" rel="noopener">تحميل ملف التصحيح${g.answersFileName ? ' · ' + esc(g.answersFileName) : ''}</a>` : ''}
  </div>`;
}
async function submitExamV2(exId) {
  const ex = DB.exams.find(e => e.id === exId);
  if (!ex) return;
  const answers = (ex.questions || []).map((q, i) => {
    if (q.type === 'essay') return (document.querySelector(`[name="ev_${exId}_${i}"]`) || {}).value || '';
    const r = document.querySelector(`input[name="ev_${exId}_${i}"]:checked`);
    return r ? Number(r.value) : null;
  });
  const missing = (ex.questions || []).filter((q, i) => q.type !== 'essay' && answers[i] === null).length;
  if (missing && !confirm(`فيه ${missing} سؤال مش متجاوب. تسلّم كده؟`)) return;
  try {
    const out = await studentRpc('student_submit_exam', { p_exam: exId, p_answers: answers });
    toast(out.hasEssay ? `نتيجة الأسئلة الموضوعية: ${out.score} من ${out.max} · المقالي قيد التصحيح` : `نتيجتك ${out.score} من ${out.max}`);
    await loadStudent();
    render();
  } catch (e) { console.error(e); toast(rpcErrMsg(e)); }
}

/* ==========================================================================
   الأدمن: الخزنة (فلوس الكورسات اللي اتجمعت من المشتركين)
   ========================================================================== */
const fmtMoney = n => Number(n || 0).toLocaleString('ar-EG') + ' ج.م';
function renderVault() {
  const rows = DB.courses.map(c => {
    const studs = DB.students.filter(s => s.courseId === c.id);
    const paid = studs.filter(s => s.paid);
    return { c, paid: paid.length, all: studs.length, total: paid.length * (Number(c.price) || 0) };
  });
  const grand = rows.reduce((a, r) => a + r.total, 0);
  const paidAll = rows.reduce((a, r) => a + r.paid, 0);
  const unpaid = DB.students.filter(s => !s.paid).length;
  const maxT = Math.max(1, ...rows.map(r => r.total));
  const bars = rows.map((r, i) => `<div class="vrow" style="--d:${i * .08}s">
      <div class="row small"><b class="grow">${esc(r.c.name)}</b><span>${r.paid} مشترك · ${fmtMoney(r.total)}</span></div>
      <div class="vbar"><i style="--w:${Math.round(r.total / maxT * 100)}%"></i></div>
    </div>`).join('') || '<p class="muted">لسه مفيش كورسات.</p>';
  const list = DB.students.filter(s => s.paid).map((s, i) => {
    const c = DB.courses.find(x => x.id === s.courseId);
    return `<tr style="--d:${i * .03}s"><td>${esc(s.name)}</td><td>${esc(c ? c.name : '—')}</td><td>${fmtMoney(c && c.price)}</td></tr>`;
  }).join('');
  $('#app').innerHTML = shell('vault', `
    <section class="vault-hero card">
      <span class="eyebrow">الخزنة</span>
      <div class="vault-total"><b data-count="${grand}">0</b><small>ج.م</small></div>
      <p class="muted">إجمالي اللي اتجمع من الطلاب المشتركين</p>
      <div class="vault-stats">
        <div><b data-count="${paidAll}">0</b><small>مشترك</small></div>
        <div><b data-count="${unpaid}">0</b><small>مش مشترك</small></div>
        <div><b data-count="${DB.courses.length}">0</b><small>كورس</small></div>
      </div>
    </section>
    <div class="card"><h3>الكورسات</h3>${bars}</div>
    <div class="card"><h3>المشتركين</h3>
      ${list ? `<div style="overflow-x:auto"><table class="tbl"><tr><th>الطالب</th><th>الكورس</th><th>السعر</th></tr>${list}</table></div>`
        : '<p class="muted">لسه مفيش مشتركين.</p>'}
    </div>`);
}
