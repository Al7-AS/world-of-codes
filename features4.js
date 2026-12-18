/* عالم الأكواد · الإصدار الاحترافي 10
   ساحة المطورين · المشاريع العملية · محاكاة المهام · الملف الشخصي · الخزنة التحليلية
*/
const WC_MONEY = n => (Number(n)||0).toLocaleString('ar-EG',{maximumFractionDigits:2})+' ج.م';
const WC_DATE = t => t ? new Date(t).toLocaleDateString('ar-EG') : '—';
const WC_ID = () => uid();
const WC_LINK = value => { try { const u=new URL(String(value||'')); return ['http:','https:'].includes(u.protocol)?u.href:null; } catch(e) { return null; } };
const WC_COURSE_OPTS = (selected='') => DB.courses.map(c=>`<option value="${esc(c.id)}" ${c.id===selected?'selected':''}>${esc(c.name)}</option>`).join('');
const WC_STUDENT = () => getStudent(SESSION.id);
const WC_XP = sid => (DB.xp_events||[]).filter(x=>x.studentId===sid).reduce((a,x)=>a+(Number(x.points)||0),0);
const WC_LEVEL = xp => ({level:Math.floor(Math.max(0,xp)/250)+1, next:(Math.floor(Math.max(0,xp)/250)+1)*250, current:Math.max(0,xp)%250});

function renderWorkspace(){
  const projects=(DB.projects||[]).slice().sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  const tasks=(DB.dev_tasks||[]).slice().sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  const psubs=DB.project_submissions||[], tsubs=DB.task_submissions||[];
  const xpBoard=(DB.students||[]).map(st=>({student:st,points:WC_XP(st.id)})).sort((a,b)=>b.points-a.points).slice(0,10);
  const portfolioRows=(DB.portfolio_items||[]).slice().sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).map(x=>`<tr><td>${esc((DB.students.find(s=>s.id===x.studentId)||{}).name||'طالب')}</td><td>${esc(x.title||'—')}</td><td>${esc(x.description||'')}</td><td>${WC_LINK(x.url)?`<a href="${esc(WC_LINK(x.url))}" target="_blank" rel="noopener noreferrer">فتح العمل ↗</a>`:'—'}</td></tr>`).join('');
  const pRows=projects.map(p=>`<div class="wc-item"><div class="wc-item-main"><b>${esc(p.title)}</b><small>${esc((DB.courses.find(c=>c.id===p.courseId)||{}).name||'كل الكورسات')} · ${Number(p.points)||0} XP · ${esc(p.dueDate||'بدون موعد')}</small><p>${esc(p.description||'')}</p></div><span class="wc-chip">${psubs.filter(x=>x.projectId===p.id).length} تسليم</span><button class="ghost sm danger-txt" onclick="wcDelete('projects','${p.id}')">حذف</button></div>`).join('')||'<p class="muted">لم تضف مشاريع بعد.</p>';
  const tRows=tasks.map(t=>`<div class="wc-item"><div class="wc-item-main"><b>${esc(t.title)}</b><small>${esc((DB.courses.find(c=>c.id===t.courseId)||{}).name||'كل الكورسات')} · ${Number(t.points)||0} XP</small><p>${esc(t.description||'')}</p></div><span class="wc-chip">${tsubs.filter(x=>x.taskId===t.id).length} محاولة</span><button class="ghost sm danger-txt" onclick="wcDelete('dev_tasks','${t.id}')">حذف</button></div>`).join('')||'<p class="muted">لم تضف مهام بعد.</p>';
  const subRows=psubs.slice().sort((a,b)=>(b.submittedAt||0)-(a.submittedAt||0)).map(x=>`<tr><td>${esc((DB.students.find(s=>s.id===x.studentId)||{}).name||'طالب')}</td><td>${esc((projects.find(p=>p.id===x.projectId)||{}).title||'مشروع محذوف')}</td><td>${WC_LINK(x.url)?`<a href="${esc(WC_LINK(x.url))}" target="_blank" rel="noopener noreferrer">فتح التسليم</a>`:'بدون رابط'}</td><td>${esc(x.status||'قيد المراجعة')}</td><td><input id="wcscore_${esc(x.id)}" type="number" min="0" max="100" value="${Number(x.score)||0}" style="width:76px"></td><td><button class="sm" onclick="wcReviewProject('${x.id}')">حفظ التقييم</button></td></tr>`).join('');
  const taskRows=tsubs.slice().sort((a,b)=>(b.submittedAt||0)-(a.submittedAt||0)).map(x=>`<tr><td>${esc((DB.students.find(s=>s.id===x.studentId)||{}).name||'طالب')}</td><td>${esc((tasks.find(t=>t.id===x.taskId)||{}).title||'مهمة محذوفة')}</td><td>${esc(x.answer||'')}</td><td>${esc(x.status||'قيد المراجعة')}</td><td><input id="wctscore_${esc(x.id)}" type="number" min="0" max="100" value="${Number(x.score)||0}" style="width:76px"></td><td><button class="sm" onclick="wcReviewTask('${x.id}')">حفظ التقييم</button></td></tr>`).join('');
  $('#app').innerHTML=shell('workspace',`
    <div class="wc-heading"><div><span class="eyebrow">DEVELOPER WORKSPACE</span><h2>المشاريع والمهام العملية</h2><p class="muted">أنت تحدد المطلوب، والطالب ينفذ ويرفع التسليم من حسابه.</p></div><div class="wc-heading-mark">&lt;/&gt;</div></div>
    <div class="wc-admin-grid">
      <section class="card wc-form"><h3>＋ إضافة مشروع عملي</h3>
        <label>اسم المشروع<input id="wcp_title" placeholder="مثال: بناء صفحة شركة تقنية"></label>
        <label>الكورس<select id="wcp_course"><option value="">كل الكورسات</option>${WC_COURSE_OPTS()}</select></label>
        <label>وصف المشروع<textarea id="wcp_desc" rows="3" placeholder="اشرح فكرة المشروع والهدف منه"></textarea></label>
        <label>المتطلبات التفصيلية<textarea id="wcp_req" rows="4" placeholder="1- تصميم متجاوب&#10;2- استخدام HTML وCSS&#10;3- تنظيم الملفات"></textarea></label>
        <div class="wc-form-row"><label>النقاط<input id="wcp_points" type="number" min="0" value="100"></label><label>آخر موعد<input id="wcp_due" type="date"></label></div>
        <button onclick="wcAddProject()">نشر المشروع</button>
      </section>
      <section class="card wc-form"><h3>⌘ إنشاء مهمة محاكاة مطور</h3>
        <label>عنوان المهمة<input id="wct_title" placeholder="مثال: إصلاح مشكلة في نموذج تسجيل"></label>
        <label>الكورس<select id="wct_course"><option value="">كل الكورسات</option>${WC_COURSE_OPTS()}</select></label>
        <label>سيناريو العمل<textarea id="wct_desc" rows="3" placeholder="أنت مطور ضمن فريق، وصلتك المهمة التالية..."></textarea></label>
        <label>المطلوب من الطالب<textarea id="wct_req" rows="4" placeholder="حدد المطلوب تسليمه ومعايير النجاح"></textarea></label>
        <div class="wc-form-row"><label>النقاط<input id="wct_points" type="number" min="0" value="50"></label><label>مستوى الصعوبة<select id="wct_level"><option>مبتدئ</option><option>متوسط</option><option>متقدم</option></select></label></div>
        <button onclick="wcAddTask()">إسناد المهمة</button>
      </section>
    </div>
    <section class="card"><div class="wc-section-head"><h3>المشاريع المنشورة</h3><span class="wc-chip">${projects.length} مشروع</span></div>${pRows}</section>
    <section class="card"><div class="wc-section-head"><h3>مهام محاكاة المطور</h3><span class="wc-chip">${tasks.length} مهمة</span></div>${tRows}</section>
    <section class="card"><h3>تسليمات المشاريع ومراجعتها</h3><p class="muted small">أدخل الدرجة من 100 ثم احفظ المراجعة. نقاط المشروع تُضاف مرة واحدة عند اعتماد التسليم.</p>
      ${subRows?`<div class="wc-table-wrap"><table class="tbl"><tr><th>الطالب</th><th>المشروع</th><th>التسليم</th><th>الحالة</th><th>الدرجة</th><th></th></tr>${subRows}</table></div>`:'<p class="muted">لا توجد تسليمات حتى الآن.</p>'}
    </section>
    <section class="card"><h3>نقاط ومستويات الطلاب</h3>${xpBoard.length?`<div class="wc-table-wrap"><table class="tbl"><tr><th>الترتيب</th><th>الطالب</th><th>النقاط</th><th>المستوى</th></tr>${xpBoard.map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.student.name)}</td><td>${x.points} XP</td><td>${WC_LEVEL(x.points).level}</td></tr>`).join('')}</table></div>`:'<p class="muted">لا توجد نقاط مسجلة بعد.</p>'}</section>
    <section class="card"><h3>ملفات أعمال الطلاب</h3>${portfolioRows?`<div class="wc-table-wrap"><table class="tbl"><tr><th>الطالب</th><th>العمل</th><th>الوصف</th><th>الرابط</th></tr>${portfolioRows}</table></div>`:'<p class="muted">لم يضف الطلاب أعمالاً إلى ملفاتهم بعد.</p>'}</section>
    <section class="card"><h3>إجابات مهام المحاكاة</h3>${taskRows?`<div class="wc-table-wrap"><table class="tbl"><tr><th>الطالب</th><th>المهمة</th><th>الإجابة</th><th>الحالة</th><th>الدرجة</th><th></th></tr>${taskRows}</table></div>`:'<p class="muted">لا توجد إجابات بعد.</p>'}</section>`);
}
function wcAddProject(){
  const title=$('#wcp_title').value.trim(), description=$('#wcp_desc').value.trim(), requirements=$('#wcp_req').value.trim();
  if(!title||!description||!requirements)return toast('أكمل اسم المشروع والوصف والمتطلبات');
  DB.projects.push({id:WC_ID(),title,description,requirements,courseId:$('#wcp_course').value||null,points:Math.max(0,Number($('#wcp_points').value)||0),dueDate:$('#wcp_due').value||null,createdAt:Date.now(),published:true});
  save();toast('تم نشر المشروع للطلاب');render();
}
function wcAddTask(){
  const title=$('#wct_title').value.trim(), description=$('#wct_desc').value.trim(), requirements=$('#wct_req').value.trim();
  if(!title||!description||!requirements)return toast('أكمل بيانات المهمة');
  DB.dev_tasks.push({id:WC_ID(),title,description,requirements,courseId:$('#wct_course').value||null,points:Math.max(0,Number($('#wct_points').value)||0),level:$('#wct_level').value,createdAt:Date.now(),published:true});
  save();toast('تم نشر مهمة المحاكاة');render();
}
function wcDelete(col,id){if(!confirm('هل تريد حذف هذا العنصر؟'))return;DB[col]=DB[col].filter(x=>x.id!==id);save();render();}
function wcReviewTask(id){
  const row=DB.task_submissions.find(x=>x.id===id);if(!row)return;
  const task=DB.dev_tasks.find(t=>t.id===row.taskId);
  const score=Math.max(0,Math.min(100,Number($('#wctscore_'+id).value)||0));
  row.score=score;row.status='معتمد';row.reviewedAt=Date.now();
  if(!row.xpAwarded){
    const points=Math.round((Number(task?.points)||0)*score/100);
    if(points>0)DB.xp_events.push({id:WC_ID(),studentId:row.studentId,points,reason:'اعتماد مهمة: '+(task?.title||''),createdAt:Date.now()});
    row.xpAwarded=true;row.awardedPoints=points;
  }
  save();toast('تم اعتماد المهمة وتحديث نقاط الطالب');render();
}
function wcReviewProject(id){
  const row=DB.project_submissions.find(x=>x.id===id);if(!row)return;
  const score=Math.max(0,Math.min(100,Number($('#wcscore_'+id).value)||0));
  const project=DB.projects.find(p=>p.id===row.projectId);
  row.score=score;row.status='معتمد';row.reviewedAt=Date.now();
  if(!row.xpAwarded){
    const points=Math.round((Number(project?.points)||0)*score/100);
    if(points>0)DB.xp_events.push({id:WC_ID(),studentId:row.studentId,points,reason:'اعتماد مشروع: '+(project?.title||''),createdAt:Date.now()});
    row.xpAwarded=true;row.awardedPoints=points;
  }
  save();toast('تم اعتماد المشروع وتحديث نقاط الطالب');render();
}

/* بيانات الطالب الإضافية لا تُقرأ مباشرة من records؛ تمر عبر دوال SQL التي تتحقق من كود الطالب. */
let WC_STUDENT_DATA=null;
async function wcLoadStudentData(){
  WC_STUDENT_DATA=await studentRpc('student_workspace',{});
  return WC_STUDENT_DATA||{};
}
async function renderStudentRoadmap(){
  $('#app').innerHTML=studentShell('sroadmap','<section class="card"><h2>خريطة تعلمك</h2><p class="muted">جاري تجهيز مسارك...</p></section>');
  try{
    const d=await wcLoadStudentData(), paths=d.paths||[];
    const s=WC_STUDENT(), c=getCourse(s.courseId), prog=courseProgress(s.id,s.courseId);
    const chosen=paths.find(p=>(p.courseIds||[]).includes(s.courseId));
    const steps=(chosen?.courseIds||[s.courseId]).map((id,i)=>{
      const course=(d.courses||[]).find(x=>x.id===id)||DB.courses.find(x=>x.id===id)||{id,name:id};
      const current=id===s.courseId;
      return `<div class="wc-road-step ${current?'active':''} ${current&&prog.complete?'done':''}"><span class="wc-road-no">${current&&prog.complete?'✓':i+1}</span><div><b>${esc(course.name)}</b><small>${current?`${prog.done} من ${prog.total} درس · ${prog.pct}%`: 'مرحلة في المسار'}</small>${current?`<div class="wc-progress"><i style="width:${prog.pct}%"></i></div>`:''}</div></div>`;
    }).join('');
    $('#app').innerHTML=studentShell('sroadmap',`<section class="wc-heading"><div><span class="eyebrow">YOUR LEARNING PATH</span><h2>خريطة تعلمك</h2><p class="muted">${esc(chosen?.name||'مسار الكورس الحالي')}</p></div><div class="wc-heading-mark">⌁</div></section><section class="card"><div class="wc-roadmap">${steps||'<p class="muted">لم يتم إعداد مسار لهذا الكورس بعد.</p>'}</div></section><section class="card"><h3>تقدم الكورس الحالي</h3><div class="wc-progress big"><i style="width:${prog.pct}%"></i></div><b>${prog.pct}%</b><p class="muted small">${prog.done} درس مكتمل من ${prog.total}</p><button onclick="openStudentCourse()">متابعة التعلم ←</button></section>`);
  }catch(e){console.error(e);$('#app').innerHTML=studentShell('sroadmap',`<section class="card"><h2>خريطة تعلمك</h2><p class="muted">تعذر تحميل المسار. تأكد من تطبيق تحديث قاعدة البيانات رقم 10.</p></section>`);}
}
async function renderStudentProjects(){
  $('#app').innerHTML=studentShell('sprojects','<section class="card"><h2>مشاريعي العملية</h2><p class="muted">جاري التحميل...</p></section>');
  try{
    const d=await wcLoadStudentData(), projects=d.projects||[], subs=d.projectSubmissions||[];
    const cards=projects.map(p=>{
      const sub=subs.find(x=>x.projectId===p.id);
      return `<article class="card wc-project-card"><div class="wc-section-head"><span class="wc-chip">مشروع عملي</span><span class="muted small">${p.dueDate?'آخر موعد: '+esc(p.dueDate):'مفتوح'}</span></div><h3>${esc(p.title)}</h3><p>${esc(p.description||'')}</p><div class="wc-requirements">${esc(p.requirements||'')}</div><div class="wc-project-foot"><span>⭐ ${Number(p.points)||0} XP</span><span>${sub?esc(sub.status||'تم التسليم'):'لم يتم التسليم'}</span></div>
      ${sub?`<p class="muted small">آخر تسليم: ${WC_DATE(sub.submittedAt)} · ${sub.score!=null?'الدرجة: '+sub.score+'/100':'بانتظار المراجعة'}</p>`:`<label>رابط المشروع أو GitHub<input id="wcprojurl_${p.id}" type="url" placeholder="https://..."></label><label>ملاحظات التسليم<textarea id="wcprojnote_${p.id}" rows="2" placeholder="اشرح ما نفذته"></textarea></label><button onclick="wcSubmitProject('${p.id}')">إرسال المشروع</button>`}</article>`;
    }).join('')||'<section class="card"><h3>لا توجد مشاريع متاحة حالياً</h3><p class="muted">سيظهر هنا أي مشروع يحدده مدير المنصة لك.</p></section>';
    $('#app').innerHTML=studentShell('sprojects',`<section class="wc-heading"><div><span class="eyebrow">PRACTICAL LAB</span><h2>مشاريعي العملية</h2><p class="muted">نفّذ المشاريع التي حددتها الإدارة وأرسلها للمراجعة.</p></div><div class="wc-heading-mark">⌘</div></section><div class="wc-project-grid">${cards}</div>`);
  }catch(e){console.error(e);$('#app').innerHTML=studentShell('sprojects','<section class="card"><h2>مشاريعي العملية</h2><p class="muted">تعذر تحميل المشاريع. يلزم تطبيق تحديث قاعدة البيانات رقم 10.</p></section>');}
}
async function wcSubmitProject(id){
  const url=$('#wcprojurl_'+id)?.value.trim()||'',notes=$('#wcprojnote_'+id)?.value.trim()||'';
  if(!url&&!notes)return toast('أضف رابط المشروع أو اكتب ملاحظات التسليم');
  try{await studentRpc('student_submit_project',{p_project:id,p_url:url,p_notes:notes});toast('تم إرسال المشروع بنجاح');renderStudentProjects();}
  catch(e){console.error(e);toast(rpcErrMsg(e));}
}
async function renderStudentSimulator(){
  $('#app').innerHTML=studentShell('ssimulator','<section class="card"><h2>محاكاة مهام المطور</h2><p class="muted">جاري تحميل المهام...</p></section>');
  try{
    const d=await wcLoadStudentData(),tasks=d.tasks||[],subs=d.taskSubmissions||[];
    const cards=tasks.map(t=>{
      const sub=subs.find(x=>x.taskId===t.id);
      return `<article class="card wc-project-card"><div class="wc-section-head"><span class="wc-chip">${esc(t.level||'مهمة')}</span><span class="muted small">${Number(t.points)||0} XP</span></div><h3>${esc(t.title)}</h3><p>${esc(t.description||'')}</p><div class="wc-requirements">${esc(t.requirements||'')}</div>${sub?`<div class="wc-success">${esc(sub.status||'تم التسليم')} · ${WC_DATE(sub.submittedAt)} ${sub.score!=null?'· الدرجة: '+sub.score+'/100':''}</div>`:`<label>الحل / تقرير التنفيذ<textarea id="wctask_${t.id}" rows="5" placeholder="اكتب خطوات الحل أو رابط المستودع أو ملخص التنفيذ"></textarea></label><button onclick="wcSubmitTask('${t.id}')">تسليم المهمة</button>`}</article>`;
    }).join('')||'<section class="card"><h3>لا توجد مهام حالياً</h3><p class="muted">ستظهر هنا مهام العمل التي يحددها المدير.</p></section>';
    $('#app').innerHTML=studentShell('ssimulator',`<section class="wc-heading"><div><span class="eyebrow">DEVELOPER SIMULATOR</span><h2>محاكاة مهام المطور</h2><p class="muted">تعامل مع سيناريوهات تشبه المهام اليومية داخل فريق برمجي.</p></div><div class="wc-heading-mark">⌘</div></section><div class="wc-project-grid">${cards}</div>`);
  }catch(e){console.error(e);$('#app').innerHTML=studentShell('ssimulator','<section class="card"><h2>محاكاة مهام المطور</h2><p class="muted">تعذر تحميل المهام. يلزم تطبيق تحديث قاعدة البيانات رقم 10.</p></section>');}
}
async function wcSubmitTask(id){
  const answer=$('#wctask_'+id)?.value.trim()||'';if(!answer)return toast('اكتب إجابتك قبل التسليم');
  try{await studentRpc('student_submit_task',{p_task:id,p_answer:answer});toast('تم تسليم المهمة وإضافة نقاطها');renderStudentSimulator();}
  catch(e){console.error(e);toast(rpcErrMsg(e));}
}
async function renderStudentPortfolio(){
  $('#app').innerHTML=studentShell('sportfolio','<section class="card"><h2>ملف أعمالي</h2><p class="muted">جاري التحميل...</p></section>');
  try{
    const d=await wcLoadStudentData(),items=d.portfolio||[],approved=(d.projectSubmissions||[]).filter(x=>x.status==='معتمد');
    const all=[...items,...approved.map(x=>({id:x.id,title:x.projectTitle||'مشروع عملي',description:x.notes||'',url:x.url,source:'project'}))];
    const s=WC_STUDENT(),xp=(d.xpEvents||[]).reduce((a,x)=>a+(Number(x.points)||0),0),lv=WC_LEVEL(xp);
    $('#app').innerHTML=studentShell('sportfolio',`<section class="wc-heading"><div><span class="eyebrow">STUDENT DEVELOPER PROFILE</span><h2>ملف أعمالي</h2><p class="muted">${esc(s.name)} · ${esc(s.code)}</p></div><div class="wc-xp-badge"><b>${xp}</b><small>XP</small></div></section>
      <section class="card wc-level-card"><div class="wc-section-head"><h3>المستوى ${lv.level}</h3><b>${xp} XP</b></div><div class="wc-progress"><i style="width:${Math.round((xp%250)/250*100)}%"></i></div><small class="muted">${xp%250} / 250 نقطة للمستوى التالي</small></section>
      <section class="card"><h3>＋ أضف عملاً إلى ملفك</h3><div class="wc-form-row"><label>اسم المشروع<input id="wcport_title" placeholder="اسم المشروع"></label><label>رابط المشروع<input id="wcport_url" type="url" placeholder="https://..."></label></div><label>وصف مختصر<textarea id="wcport_desc" rows="2" placeholder="ما الذي بنيته؟ وما التقنيات المستخدمة؟"></textarea></label><button onclick="wcAddPortfolio()">إضافة إلى ملف الأعمال</button></section>
      <div class="wc-project-grid">${all.map(x=>`<article class="card wc-project-card"><span class="wc-chip">${x.source==='project'?'مشروع معتمد':'عمل شخصي'}</span><h3>${esc(x.title)}</h3><p>${esc(x.description||'')}</p>${WC_LINK(x.url)?`<a href="${esc(WC_LINK(x.url))}" target="_blank" rel="noopener noreferrer">عرض المشروع ↗</a>`:''}</article>`).join('')||'<section class="card"><p class="muted">ملف أعمالك فارغ حالياً. أضف أول مشروع أنجزته.</p></section>'}</div>`);
  }catch(e){console.error(e);$('#app').innerHTML=studentShell('sportfolio','<section class="card"><h2>ملف أعمالي</h2><p class="muted">تعذر تحميل ملف الأعمال. يلزم تطبيق تحديث قاعدة البيانات رقم 10.</p></section>');}
}
async function wcAddPortfolio(){
  const title=$('#wcport_title').value.trim(),url=$('#wcport_url').value.trim(),description=$('#wcport_desc').value.trim();
  if(!title||(!url&&!description))return toast('أدخل اسم العمل ورابطه أو وصفه');
  try{await studentRpc('student_add_portfolio',{p_title:title,p_url:url,p_description:description});toast('تمت إضافة العمل إلى ملفك');renderStudentPortfolio();}
  catch(e){console.error(e);toast(rpcErrMsg(e));}
}

/* ساحة المطورين: تجمع التحديات والفرق والترتيب والمحرر في مساحة موحدة */
function renderStudentArena(){
  $('#app').innerHTML=studentShell('schallenges',`<section class="wc-heading"><div><span class="eyebrow">DEVELOPER ARENA</span><h2>ساحة المطورين</h2><p class="muted">تحديات برمجية، منافسة عادلة، وتقدم قابل للقياس.</p></div><div class="wc-heading-mark">⚡</div></section><div class="wc-arena-grid"><button class="wc-arena-card" onclick="VIEW='schallenges';render()"><b>⚡</b><strong>التحديات البرمجية</strong><small>اختبر مهاراتك واكسب النقاط</small></button><button class="wc-arena-card" onclick="VIEW='sboard';render()"><b>🏆</b><strong>لوحة المتصدرين</strong><small>تابع ترتيبك بين المطورين</small></button><button class="wc-arena-card" onclick="VIEW='ssimulator';render()"><b>⌘</b><strong>محاكاة المطور</strong><small>نفذ مهام تشبه سوق العمل</small></button><button class="wc-arena-card" onclick="VIEW='splay';render()"><b>‹/›</b><strong>محرر الأكواد</strong><small>اكتب وشغّل أفكارك مباشرة</small></button></div>`);
}

/* خزنة فعلية: سجل إيرادات ومصروفات منفصل، وصافي ربح مبني على القيود المسجلة */
function renderVault(){
  const income=DB.income_entries||[],expenses=DB.expense_entries||[];
  const totalIn=income.reduce((a,x)=>a+(Number(x.amount)||0),0),totalOut=expenses.reduce((a,x)=>a+(Number(x.amount)||0),0),net=totalIn-totalOut;
  const monthKey=t=>{const d=new Date(t||Date.now());return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');};
  const months=[];for(let i=5;i>=0;i--){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);months.push(monthKey(d.getTime()));}
  const monthly=months.map(k=>({k,inc:income.filter(x=>monthKey(x.date)===k).reduce((a,x)=>a+Number(x.amount||0),0),out:expenses.filter(x=>monthKey(x.date)===k).reduce((a,x)=>a+Number(x.amount||0),0)}));
  const max=Math.max(1,...monthly.flatMap(x=>[x.inc,x.out]));
  const chart=monthly.map(x=>`<div class="wc-month"><div class="wc-bars"><i class="income" style="height:${x.inc/max*100}%"></i><i class="expense" style="height:${x.out/max*100}%"></i></div><small>${esc(x.k.slice(5))}</small></div>`).join('');
  const rows=[...income.map(x=>({...x,kind:'إيراد'})),...expenses.map(x=>({...x,kind:'مصروف'}))].sort((a,b)=>(b.date||0)-(a.date||0));
  const table=rows.map(x=>`<tr><td>${WC_DATE(x.date)}</td><td>${esc(x.kind)}</td><td>${esc(x.title||'—')}</td><td>${x.kind==='إيراد'?'<span class="wc-positive">+':'<span class="wc-negative">−'}${WC_MONEY(x.amount)}</span></td><td>${esc(x.note||'')}</td></tr>`).join('');
  const expected=DB.students.filter(s=>s.paid).reduce((a,s)=>a+(Number((DB.courses.find(c=>c.id===s.courseId)||{}).price)||0),0);
  $('#app').innerHTML=shell('vault',`<section class="wc-heading"><div><span class="eyebrow">FINANCE OVERVIEW</span><h2>الخزنة والتحليلات المالية</h2><p class="muted">سجل مالي فعلي للإيرادات والمصروفات وصافي الربح.</p></div><div class="wc-heading-mark">₤</div></section>
    <div class="wc-finance-grid"><div class="card wc-finance-card"><small>إجمالي الإيرادات المسجلة</small><b class="wc-positive">${WC_MONEY(totalIn)}</b></div><div class="card wc-finance-card"><small>إجمالي المصروفات</small><b class="wc-negative">${WC_MONEY(totalOut)}</b></div><div class="card wc-finance-card"><small>صافي الربح</small><b>${WC_MONEY(net)}</b></div><div class="card wc-finance-card"><small>قيمة اشتراكات الطلاب المفعّلين</small><b>${WC_MONEY(expected)}</b><small>قيمة تقديرية من أسعار الكورسات وليست قيداً مالياً</small></div></div>
    <section class="card"><div class="wc-section-head"><h3>الأداء المالي خلال آخر 6 أشهر</h3><div class="wc-legend"><span>الإيرادات</span><span>المصروفات</span></div></div><div class="wc-chart">${chart}</div></section>
    <div class="wc-admin-grid"><section class="card wc-form"><h3>＋ تسجيل إيراد</h3><label>البيان<input id="wci_title" placeholder="اشتراك كورس / دفعة طالب"></label><div class="wc-form-row"><label>المبلغ بالجنيه<input id="wci_amount" type="number" min="0.01" step=".01"></label><label>التاريخ<input id="wci_date" type="date" value="${new Date().toISOString().slice(0,10)}"></label></div><label>ملاحظات<input id="wci_note"></label><button onclick="wcAddFinance('income_entries','wci')">حفظ الإيراد</button></section>
    <section class="card wc-form"><h3>－ تسجيل مصروف</h3><label>البيان<input id="wce_title" placeholder="استضافة / أدوات / تسويق"></label><div class="wc-form-row"><label>المبلغ بالجنيه<input id="wce_amount" type="number" min="0.01" step=".01"></label><label>التاريخ<input id="wce_date" type="date" value="${new Date().toISOString().slice(0,10)}"></label></div><label>ملاحظات<input id="wce_note"></label><button onclick="wcAddFinance('expense_entries','wce')">حفظ المصروف</button></section></div>
    <section class="card"><h3>سجل العمليات المالية</h3>${table?`<div class="wc-table-wrap"><table class="tbl"><tr><th>التاريخ</th><th>النوع</th><th>البيان</th><th>المبلغ</th><th>ملاحظات</th></tr>${table}</table></div>`:'<p class="muted">لم تسجل عمليات مالية بعد.</p>'}</section>`);
}
function wcAddFinance(col,prefix){
  const title=$('#'+prefix+'_title').value.trim(),amount=Number($('#'+prefix+'_amount').value),date=$('#'+prefix+'_date').value,note=$('#'+prefix+'_note').value.trim();
  if(!title||!Number.isFinite(amount)||amount<=0||!date)return toast('أدخل البيان والمبلغ والتاريخ بشكل صحيح');
  DB[col].push({id:WC_ID(),title,amount,date:new Date(date+'T12:00:00').getTime(),note,createdAt:Date.now()});
  save();toast('تم تسجيل العملية المالية');renderVault();
}

/* تطوير محرر الأكواد: ملفات HTML/CSS/JS، تشغيل معاينة متكاملة، حفظ محلي للمسودة */
if(PLAY){
  PLAY.files=PLAY.files||{js:'console.log("مرحبا يا عالم");',html:'<main class="app"><h1>مرحباً بك</h1><p>ابدأ بناء مشروعك.</p></main>',css:'body{font-family:Arial;background:#101827;color:#fff;padding:32px}.app{max-width:760px;margin:auto;padding:28px;border:1px solid #334155;border-radius:18px}'};
  if(!PLAY.files.css)PLAY.files.css='body{font-family:Arial;background:#101827;color:#fff;padding:32px}';
}
const WC_PLAY_BASE=typeof renderSPlay==='function'?renderSPlay:null;
function playSwitch(lang){PLAY.lang=lang;renderSPlay();}
function renderSPlay(){
  try{const saved=localStorage.getItem('wc_editor_'+SESSION.id);if(saved){const parsed=JSON.parse(saved);if(parsed&&typeof parsed==='object')PLAY.files={...PLAY.files,...parsed};}}catch(e){}
  const cur=PLAY.lang||'js';
  const file=cur==='html'?'index.html':cur==='css'?'style.css':'main.js';
  $('#app').innerHTML=studentShell('splay',`<div class="wc-editor-wrap"><div class="wc-editor-head"><div><span class="eyebrow">LIVE CODE WORKSPACE</span><h2>محرر الأكواد</h2></div><div class="wc-editor-actions"><button class="ghost sm" onclick="wcResetEditor()">إعادة ضبط</button><button class="sm" onclick="runPlay()">▶ تشغيل المشروع</button></div></div><div class="vsc" id="vsc"><div class="vsc-titlebar"><i></i><i></i><i></i><span>world-codes / ${file}</span></div><div class="vsc-body"><div class="vsc-explorer"><div class="vsc-exh">EXPLORER</div><div class="vsc-folder">▾ MY PROJECT</div><button class="vsc-file ${cur==='html'?'on':''}" onclick="playSwitch('html')"><em>H</em> index.html</button><button class="vsc-file ${cur==='css'?'on':''}" onclick="playSwitch('css')"><em>C</em> style.css</button><button class="vsc-file ${cur==='js'?'on':''}" onclick="playSwitch('js')"><em>JS</em> main.js</button></div><div class="vsc-main"><div class="vsc-tabs"><button class="vsc-tab ${cur==='html'?'on':''}" onclick="playSwitch('html')">index.html</button><button class="vsc-tab ${cur==='css'?'on':''}" onclick="playSwitch('css')">style.css</button><button class="vsc-tab ${cur==='js'?'on':''}" onclick="playSwitch('js')">main.js</button></div><div class="vsc-editor"><div class="vsc-gutter" id="vscGut"></div><div class="vsc-codewrap"><pre class="vsc-hl" id="vscHl" aria-hidden="true"><code></code></pre><textarea id="vscCode" class="vsc-ta" spellcheck="false" wrap="off" aria-label="محرر الكود"></textarea></div></div><div class="vsc-out"><div class="vsc-outbar"><span>LIVE PREVIEW / CONSOLE</span><button class="vsc-clear" onclick="$('#vscLog').innerHTML=''">مسح</button></div><div id="vscLog" class="vsc-log"><div class="vsc-hint">شغّل المشروع لعرض النتيجة.</div></div><div id="vscPrev" class="vsc-prev"></div></div></div></div><div class="vsc-status"><span>${cur.toUpperCase()}</span><span id="vscPos">Ln 1, Col 1</span><span class="grow"></span><span>HTML · CSS · JavaScript</span></div></div></div>`);
  const ta=$('#vscCode');ta.value=PLAY.files[cur]||'';ta.addEventListener('input',()=>{PLAY.files[PLAY.lang]=ta.value;try{localStorage.setItem('wc_editor_'+SESSION.id,JSON.stringify(PLAY.files));}catch(e){}paintEditor();});ta.addEventListener('scroll',syncScroll);ta.addEventListener('keydown',playKey);ta.addEventListener('keyup',updatePos);ta.addEventListener('click',updatePos);paintEditor();
}
function runPlay(){
  const code=$('#vscCode')?$('#vscCode').value:PLAY.files[PLAY.lang];PLAY.files[PLAY.lang]=code;
  try{localStorage.setItem('wc_editor_'+SESSION.id,JSON.stringify(PLAY.files));}catch(e){}
  if(PLAY.lang==='js'){
    $('#vscPrev').hidden=true;$('#vscLog').innerHTML='<div class="vsc-hint">جاري تنفيذ JavaScript...</div>';
    runJs(code,[]).then(r=>{const lines=(r.logs||[]).map(l=>`<div class="vsc-line"><span class="vsc-arrow">›</span>${esc(l)}</div>`).join('');const err=r.fatal?`<div class="vsc-line err">${esc(r.fatal)}</div>`:'';$('#vscLog').innerHTML=lines+err||'<div class="vsc-hint">تم التنفيذ دون أخطاء ظاهرة.</div>';});
  }else{
    const html=PLAY.files.html||'',css=PLAY.files.css||'';
    const src=html.replace('</head>',`<style>${css.replace(/<\/style/gi,'<\\/style')}</style></head>`).replace('</body>',`<script>${PLAY.files.js.replace(/<\/script/gi,'<\\/script')}<\/script></body>`);
    const srcdoc=src.includes('</head>')?src:`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${html}<script>${PLAY.files.js}<\/script></body></html>`;
    $('#vscLog').innerHTML='<div class="vsc-hint">تم تحديث المعاينة. HTML وCSS وJavaScript تعمل داخل إطار معزول.</div>';
    $('#vscPrev').hidden=false;runHtml(srcdoc,[],$('#vscPrev'));
  }
}
function wcResetEditor(){
  if(!confirm('إعادة ملفات المحرر إلى البداية؟'))return;
  PLAY.files={html:'<!doctype html>\n<html lang="ar" dir="rtl">\n<head>\n  <meta charset="UTF-8">\n  <title>مشروعي</title>\n</head>\n<body>\n  <h1>مرحباً بعالم الأكواد</h1>\n</body>\n</html>',css:'body { font-family: Arial; background: #101827; color: white; padding: 32px; }',js:'console.log("بدأ المشروع");'};
  PLAY.lang='html';renderSPlay();
}

function renderAdminArena(){
  const cards=[
    ['challenges','⚡','إدارة التحديات','إنشاء تحديات برمجية وتحديد الاختبارات والنقاط.'],
    ['teams','♟','إدارة الفرق','تكوين فرق الطلاب وتنظيم المنافسات الجماعية.'],
    ['results','🏆','النتائج والترتيب','مراجعة محاولات الطلاب وأكواد الحلول والنقاط.'],
    ['workspace','⌘','المشاريع والمهام','إضافة المشاريع العملية ومهام محاكاة المطور.']
  ];
  $('#app').innerHTML=shell('arena',`<section class="wc-heading"><div><span class="eyebrow">COMPETITIVE PROGRAMMING</span><h2>ساحة المطورين</h2><p class="muted">مركز إدارة المنافسات والتحديات والمهام العملية.</p></div><div class="wc-heading-mark">⚡</div></section><div class="wc-arena-grid">${cards.map(c=>`<button class="wc-arena-card" onclick="go('${c[0]}')"><b>${c[1]}</b><strong>${c[2]}</strong><small>${c[3]}</small></button>`).join('')}</div>`);
}


/* تحسين تجربة التحرير: تلوين CSS، إكمال الأقواس، المسافات البادئة والاختصارات */
const WC_HL_CSS=/(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|([.#]?[A-Za-z_][\w-]*)(?=\s*\{)|(--?[A-Za-z_][\w-]*)(?=\s*:)|(:\s*)(#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw)?\b)/g;
function wcHighlight(code,lang){
  if(lang==='css')return hlWith(code,WC_HL_CSS,(m,g)=>g[0]?'tc':g[1]?'ts':g[2]?'tf':g[3]?'tk':g[5]?'tn':'');
  return highlight(code,lang);
}
function paintEditor(){
  const ta=$('#vscCode');if(!ta)return;
  const lines=ta.value.split('\\n').length;
  $('#vscGut').innerHTML=Array.from({length:lines},(_,i)=>`<div>${i+1}</div>`).join('');
  $('#vscHl code').innerHTML=wcHighlight(ta.value,PLAY.lang)+'\\n';
  syncScroll();
}
function playKey(e){
  const ta=e.target;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();PLAY.files[PLAY.lang]=ta.value;try{localStorage.setItem('wc_editor_'+SESSION.id,JSON.stringify(PLAY.files));}catch(err){}toast('تم حفظ المسودة على هذا الجهاز');return;}
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();PLAY.files[PLAY.lang]=ta.value;runPlay();return;}
  const pairs={'(':')','[':']','{':'}','"':'"',"'" : "'"};
  if(pairs[e.key]&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    e.preventDefault();const a=ta.selectionStart,b=ta.selectionEnd,insert=pairs[e.key];
    ta.setRangeText(e.key+insert,a,b,'end');ta.selectionStart=ta.selectionEnd=a+1;
    PLAY.files[PLAY.lang]=ta.value;paintEditor();return;
  }
  if(e.key==='Tab'){
    e.preventDefault();const a=ta.selectionStart,b=ta.selectionEnd;
    ta.setRangeText('  ',a,b,'end');PLAY.files[PLAY.lang]=ta.value;paintEditor();return;
  }
  if(e.key==='Enter'){
    const a=ta.selectionStart,line=ta.value.slice(0,a).split('\n').pop(),indent=(line.match(/^\s*/)||[''])[0];
    const extra=/[{\[]\s*$/.test(line)?'  ':'';
    e.preventDefault();ta.setRangeText('\n'+indent+extra,a,ta.selectionEnd,'end');
    PLAY.files[PLAY.lang]=ta.value;paintEditor();
  }
}
