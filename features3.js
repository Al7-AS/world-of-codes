/* ==========================================================================
   الملعب بشكل محرر أكواد (VS Code) · امتحان يدوي بالأسئلة والاختيارات
   بيتحمل آخر حاجة قبل app.js
   ========================================================================== */

/* ---------------- تلوين الكود ---------------- */
const HL_JS = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\b(const|let|var|function|return|if|else|for|while|class|new|await|async|import|from|export|try|catch|finally|throw|of|in|switch|case|break|continue|default|this|null|true|false|undefined|typeof|extends)\b|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_$][\w$]*)(?=\s*\()/g;
const HL_HTML = /(<!--[\s\S]*?-->)|(<\/?[A-Za-z][^>]*>)|("[^"]*"|'[^']*')/g;

function hlWith(s, re, pick) {
  let out = '', last = 0;
  s.replace(re, (m, ...a) => {
    const off = a[a.length - 2];
    out += esc(s.slice(last, off));
    const cls = pick(m, a);
    out += cls ? `<span class="${cls}">${esc(m)}</span>` : esc(m);
    last = off + m.length;
    return m;
  });
  return out + esc(s.slice(last));
}
function highlight(code, lang) {
  if (lang === 'html') return hlWith(code, HL_HTML, (m, g) => g[0] ? 'tc' : g[1] ? 'tk' : 'ts');
  return hlWith(code, HL_JS, (m, g) => g[0] ? 'tc' : g[1] ? 'ts' : g[2] ? 'tk' : g[3] ? 'tn' : g[4] ? 'tf' : '');
}

/* ---------------- الملعب ---------------- */
PLAY = PLAY && PLAY.files ? PLAY : { lang: 'js', files: { js: 'console.log("مرحبا يا عالم");', html: '<h1>مرحبا</h1>\n<p>اكتب HTML وشوف النتيجة هنا</p>' } };

function renderSPlay() {
  const cur = PLAY.lang;
  $('#app').innerHTML = studentShell('splay', `
    <div class="vsc" id="vsc">
      <div class="vsc-titlebar"><i></i><i></i><i></i><span>playground — ${cur === 'html' ? 'index.html' : 'main.js'} — Visual Studio Code</span></div>
      <div class="vsc-body">
      <div class="vsc-activity"><span class="on">▤</span><span>⌕</span><span>⎇</span><span>▷</span><span>⚙</span></div>
      <div class="vsc-explorer">
        <div class="vsc-exh">EXPLORER</div>
        <div class="vsc-folder">▾ PLAYGROUND</div>
        <button class="vsc-file ${cur === 'js' ? 'on' : ''}" onclick="playSwitch('js')"><em>JS</em> main.js</button>
        <button class="vsc-file ${cur === 'html' ? 'on' : ''}" onclick="playSwitch('html')"><em>H</em> index.html</button>
      </div>
      <div class="vsc-main">
      <div class="vsc-tabs">
        <button class="vsc-tab ${cur === 'js' ? 'on' : ''}" onclick="playSwitch('js')"><em>JS</em> main.js</button>
        <button class="vsc-tab ${cur === 'html' ? 'on' : ''}" onclick="playSwitch('html')"><em>HTML</em> index.html</button>
        <span class="grow"></span>
        <button class="vsc-run" onclick="runPlay()">▶ شغّل <small>Ctrl+Enter</small></button>
      </div>
      <div class="vsc-crumb">playground › ${cur === 'html' ? 'index.html' : 'main.js'}</div>
      <div class="vsc-editor">
        <div class="vsc-gutter" id="vscGut"></div>
        <div class="vsc-codewrap">
          <pre class="vsc-hl" id="vscHl" aria-hidden="true"><code></code></pre>
          <textarea id="vscCode" class="vsc-ta" spellcheck="false" wrap="off" aria-label="محرر الكود"></textarea>
        </div>
      </div>
      <div class="vsc-out">
        <div class="vsc-outbar"><span>الناتج</span><button class="vsc-clear" onclick="$('#vscLog').innerHTML=''">مسح</button></div>
        <div id="vscLog" class="vsc-log"><div class="vsc-hint">اضغط "شغّل" عشان تشوف الناتج هنا</div></div>
        <div id="vscPrev" class="vsc-prev" ${cur === 'html' ? '' : 'hidden'}></div>
      </div>
      </div>
      </div>
      <div class="vsc-status">
        <span>${cur === 'html' ? 'HTML' : 'JavaScript'}</span>
        <span id="vscPos">Ln 1, Col 1</span>
        <span class="grow"></span>
        <span>UTF-8 · مش بيتسجل ولا بيأثر على نقاطك</span>
      </div>
    </div>`);
  const ta = $('#vscCode');
  ta.value = PLAY.files[cur];
  ta.addEventListener('input', () => { PLAY.files[PLAY.lang] = ta.value; paintEditor(); });
  ta.addEventListener('scroll', syncScroll);
  ta.addEventListener('keydown', playKey);
  ta.addEventListener('keyup', updatePos);
  ta.addEventListener('click', updatePos);
  paintEditor();
}
function paintEditor() {
  const ta = $('#vscCode');
  if (!ta) return;
  const lines = ta.value.split('\n').length;
  $('#vscGut').innerHTML = Array.from({ length: lines }, (_, i) => `<div>${i + 1}</div>`).join('');
  $('#vscHl code').innerHTML = highlight(ta.value, PLAY.lang) + '\n';
  syncScroll();
}
function syncScroll() {
  const ta = $('#vscCode'), hl = $('#vscHl'), g = $('#vscGut');
  if (!ta || !hl) return;
  hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft;
  g.scrollTop = ta.scrollTop;
}
function updatePos() {
  const ta = $('#vscCode');
  if (!ta) return;
  const before = ta.value.slice(0, ta.selectionStart).split('\n');
  const pos = $('#vscPos');
  if (pos) pos.textContent = `Ln ${before.length}, Col ${before[before.length - 1].length + 1}`;
}
function playSwitch(lang) {
  PLAY.lang = lang;
  renderSPlay();
}
function playKey(e) {
  const ta = e.target;
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runPlay(); return; }
  if (e.key === 'Tab') {
    e.preventDefault();
    const s = ta.selectionStart, en = ta.selectionEnd;
    ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(en);
    ta.selectionStart = ta.selectionEnd = s + 2;
    PLAY.files[PLAY.lang] = ta.value;
    paintEditor();
  }
}
async function runPlay() {
  const code = $('#vscCode') ? $('#vscCode').value : PLAY.files[PLAY.lang];
  PLAY.files[PLAY.lang] = code;
  const log = $('#vscLog');
  if (PLAY.lang === 'html') {
    $('#vscPrev').hidden = false;
    await runHtml(code, [], $('#vscPrev'));
    log.innerHTML = '<div class="vsc-hint">الصفحة اتعرضت تحت ↓</div>';
    return;
  }
  $('#vscPrev').hidden = true;
  log.innerHTML = '<div class="vsc-hint">جاري التشغيل…</div>';
  const r = await runJs(code, []);
  const lines = (r.logs || []).map(l => `<div class="vsc-line"><span class="vsc-arrow">›</span>${esc(l)}</div>`).join('');
  const err = r.fatal ? `<div class="vsc-line err"><span class="vsc-arrow">✖</span>${esc(r.fatal)}</div>` : '';
  log.innerHTML = (lines + err) || '<div class="vsc-hint">تمام · الكود اشتغل من غير مخرجات (جرّب console.log)</div>';
}

/* ==========================================================================
   الأدمن: امتحان يدوي (المدير بيكتب السؤال والاختيارات ويحدد الصح)
   + اختياري: قراءة الأسئلة من PDF
   ========================================================================== */
function examBuilderV2(c) {
  const d = EXV2 && EXV2.cid === c.id ? EXV2 : null;
  if (!d) {
    return `<div class="card exv2">
      <h3>إضافة امتحان</h3>
      <p class="muted small">اكتب الأسئلة والاختيارات بنفسك، وحدد الإجابة الصح بالضغط على الدائرة. أو ارفع PDF والمنصة تقرأ الأسئلة.</p>
      <div class="row">
        <button class="sm" onclick="exv2Manual('${c.id}')">+ امتحان يدوي</button>
        <label class="ghost sm exv2-pick">أو ارفع PDF<input type="file" id="exv2File" accept="application/pdf,.pdf" hidden onchange="exv2Read('${c.id}')"></label>
      </div>
    </div>`;
  }
  return `<div class="card exv2">
    <div class="row"><h3 class="grow">${d.qFile ? 'امتحان من PDF' : 'امتحان جديد'}</h3>
      <button class="ghost sm" onclick="EXV2=null;render()">إلغاء</button></div>
    <div class="row" style="margin-top:8px"><input id="exv2Title" placeholder="عنوان الامتحان" class="grow" value="${esc(d.title)}" oninput="EXV2.title=this.value"></div>
    ${examV2Editor(d)}
  </div>`;
}
function exv2Manual(cid) {
  EXV2 = { cid, title: '', qFile: null, problems: [], questions: [{ kind: 'choice', q: '', opts: ['', '', '', ''], correct: null, model: '' }] };
  render();
}
async function exv2Read(cid) {
  const f = $('#exv2File').files[0];
  if (!f) return;
  toast('جاري قراءة الأسئلة…');
  let text = '';
  try { text = await readPdfText(f); }
  catch (e) { console.error(e); return toast('مش قادر أقرأ الملف · لازم يكون PDF نصي مش صورة'); }
  const parsed = parseExamPdf(text);
  EXV2 = { cid, title: EXV2 && EXV2.cid === cid ? EXV2.title : '', qFile: f, ...parsed };
  render();
}

function examV2Editor(d) {
  const blocks = d.questions.map((q, i) => {
    const kind = `<select class="kind" onchange="exv2Kind(${i},this.value)">
      <option value="choice" ${q.kind === 'choice' ? 'selected' : ''}>اختيار</option>
      <option value="tf" ${q.kind === 'tf' ? 'selected' : ''}>صح / غلط</option>
      <option value="essay" ${q.kind === 'essay' ? 'selected' : ''}>مقالي</option></select>`;
    let body;
    if (q.kind === 'essay') {
      body = `<textarea rows="2" placeholder="الإجابة النموذجية (للمدير بس)" oninput="EXV2.questions[${i}].model=this.value">${esc(q.model || '')}</textarea>`;
    } else {
      const opts = q.opts.map((o, k) => {
        const letter = String.fromCharCode(65 + k);
        const isOk = q.correct === k;
        const edit = q.kind === 'tf'
          ? `<span class="mq-fixed">${esc(o)}</span>`
          : `<input value="${esc(o)}" placeholder="الاختيار ${letter}" oninput="EXV2.questions[${i}].opts[${k}]=this.value" class="mq-input">`;
        const del = q.kind === 'choice' && q.opts.length > 2 ? `<button class="mq-del" title="امسح الاختيار" onclick="exv2DelOpt(${i},${k})">×</button>` : '';
        return `<div class="mq-opt ${isOk ? 'ok' : ''}" style="--d:${k * .05}s">
          <span class="mq-letter">${letter}</span>${edit}${del}
          <button class="mq-pick ${isOk ? 'on' : ''}" title="الإجابة الصح" onclick="exv2Correct(${i},${k})">${isOk ? '✔' : ''}</button>
        </div>`;
      }).join('');
      const add = q.kind === 'choice' && q.opts.length < 6 ? `<button class="ghost sm" onclick="exv2AddOpt(${i})">+ اختيار</button>` : '';
      body = `<div class="mq-opts">${opts}</div>${add}`;
    }
    return `<div class="mq-q" style="--d:${i * .03}s">
      <div class="mq-head">
        <span class="mq-num">${i + 1}</span>
        <input class="mq-qtext" value="${esc(q.q)}" placeholder="اكتب السؤال هنا" oninput="EXV2.questions[${i}].q=this.value">
        ${kind}
        <button class="mq-del" title="امسح السؤال" onclick="exv2DelQ(${i})">🗑</button>
      </div>
      ${body}
      ${q.kind !== 'essay' && q.correct == null ? '<p class="small bad">اختار الإجابة الصح</p>' : ''}
    </div>`;
  }).join('');
  const missing = d.questions.filter(q => q.kind !== 'essay' && q.correct == null).length;
  const probs = (d.problems || []).length ? `<p class="bad small">${esc(d.problems.join(' · '))}</p>` : '';
  return `<div class="mq-list">
    ${probs}${blocks || '<p class="muted">مفيش أسئلة. اضغط "+ سؤال"</p>'}
    <div class="row" style="margin-top:12px">
      <button class="ghost" onclick="exv2AddQ()">+ سؤال</button>
      <button onclick="exv2Save()">حفظ الامتحان</button>
    </div>
    <p class="muted small">${missing ? `فيه ${missing} سؤال لسه معندوش إجابة صح` : `${d.questions.length} سؤال · كله جاهز للحفظ`}</p>
  </div>`;
}
function exv2AddQ() { EXV2.questions.push({ kind: 'choice', q: '', opts: ['', '', '', ''], correct: null, model: '' }); render(); }
function exv2DelQ(i) { EXV2.questions.splice(i, 1); render(); }
function exv2AddOpt(i) { const q = EXV2.questions[i]; if (q.opts.length < 6) q.opts.push(''); render(); }
function exv2DelOpt(i, k) {
  const q = EXV2.questions[i];
  q.opts.splice(k, 1);
  if (q.correct === k) q.correct = null; else if (q.correct > k) q.correct--;
  render();
}
function exv2Correct(i, k) { EXV2.questions[i].correct = k; render(); }
function exv2Kind(i, kind) {
  const q = EXV2.questions[i];
  q.kind = kind;
  q.opts = kind === 'tf' ? ['صح', 'غلط'] : (q.opts.length >= 2 ? q.opts : ['', '', '', '']);
  q.correct = null;
  render();
}

async function exv2Save() {
  const d = EXV2;
  if (!d) return;
  const title = (d.title || '').trim();
  if (!title) return toast('اكتب عنوان الامتحان');
  const qs = d.questions.filter(q => (q.q || '').trim());
  if (!qs.length) return toast('ضيف سؤال واحد على الأقل');
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i];
    if (q.kind === 'essay') continue;
    const opts = q.kind === 'tf' ? ['صح', 'غلط'] : q.opts.map(o => (o || '').trim());
    const filled = q.kind === 'tf' ? opts : opts.filter(Boolean);
    if (filled.length < 2) return toast(`السؤال ${i + 1} محتاج اختيارين على الأقل`);
    if (q.correct == null || !opts[q.correct]) return toast(`حدد الإجابة الصح للسؤال ${i + 1}`);
  }
  let sourceFileId = null, sourceFileName = null;
  if (d.qFile) {
    sourceFileId = uid();
    try { await putFile(sourceFileId, d.qFile); }
    catch (e) { console.error(e); return toast('مش قادر أرفع ملف الامتحان'); }
    sourceFileName = d.qFile.name;
  }
  const questions = qs.map(q => {
    if (q.kind === 'essay') return { type: 'essay', q: q.q.trim(), model: q.model || '' };
    const opts = q.kind === 'tf' ? ['صح', 'غلط'] : q.opts.map(o => (o || '').trim());
    // لو فيه اختيارات فاضية في النص، بنشيلها ونحافظ على الإجابة الصح
    const keep = opts.map((o, k) => ({ o, k })).filter(x => x.o);
    const correct = keep.findIndex(x => x.k === q.correct);
    return { type: 'mcq', q: q.q.trim(), opts: keep.map(x => x.o), correct };
  });
  const ex = { id: uid(), courseId: d.cid, title, questions, model: {} };
  if (sourceFileId) { ex.sourceFileId = sourceFileId; ex.sourceFileName = sourceFileName; }
  DB.exams.push(ex);
  EXV2 = null;
  save(); toast('تم حفظ الامتحان'); render();
}
