(function(){
'use strict';
const nav=document.getElementById('mainNav');if(!nav||document.getElementById('v-mentari-aktivitas'))return;
const link=document.createElement('button');link.type='button';link.className='nl';link.dataset.view='mentari-aktivitas';link.textContent='Aktivitas Mentari';link.hidden=true;nav.insertBefore(link,document.getElementById('navAdmin')||null);
const view=document.createElement('section');view.className='view';view.id='v-mentari-aktivitas';view.hidden=true;view.innerHTML='<div class="inner gut"><h2 class="title">Aktivitas Mentari</h2><p class="lede">Pilih mata kuliah, jenis aktivitas, dan pertemuan untuk melihat rekap partisipasi.</p><div id="mentariActivityRoot" aria-live="polite"></div><div id="mentariAdminRoot"></div></div>';document.querySelector('main').appendChild(view);
const style=document.createElement('style');style.textContent='.ma-tools,.ma-detail{border:1px solid var(--line,#444);border-radius:14px;padding:16px;margin:14px 0;background:var(--panel,rgba(128,128,128,.06))}.ma-muted{color:var(--muted,#888)}.ma-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.ma-actions button,.ma-course-option{border:1px solid var(--line,#777);border-radius:9px;padding:10px 13px;background:var(--panel,rgba(128,128,128,.06));color:inherit;cursor:pointer}.ma-error{color:#d45b5b}.ma-status{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.ma-status span{border:1px solid var(--line,#555);border-radius:20px;padding:4px 9px;font-size:.85rem}.ma-course-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin:14px 0}.ma-course-option{display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;min-height:54px}.ma-course-option[aria-pressed=true]{border-color:var(--accent,#e10600);box-shadow:inset 0 0 0 1px var(--accent,#e10600)}.ma-course-code{font-size:.78rem;color:var(--muted,#888);white-space:nowrap}.ma-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:18px 0}.ma-filter label{display:block;font-size:.85rem;color:var(--muted,#888);margin-bottom:6px}.ma-filter select{width:100%;min-height:42px;padding:9px 11px;border:1px solid var(--line,#777);border-radius:9px;background:var(--panel,#222);color:inherit}.ma-table{width:100%;border-collapse:collapse}.ma-table th,.ma-table td{padding:8px;border-bottom:1px solid var(--line,#444);text-align:left;font-size:.9rem}.ma-table-wrap{overflow:auto}.ma-detail h3{margin:0 0 8px}.ma-note{margin-top:8px}';document.head.appendChild(style);
const root=view.querySelector('#mentariActivityRoot'),adminRoot=view.querySelector('#mentariAdminRoot');let me=null,pending=null,activityData=null,selectedCourse='',selectedType='',selectedMeeting='';
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function req(url,options){const r=await fetch(url,Object.assign({credentials:'same-origin',headers:{'X-Requested-With':'gk'}},options||{}));const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message||d.error||'Permintaan gagal ('+r.status+').');return d;}
const typeLabels={PRETEST:'Pre-test',PRE_TEST:'Pre-test',FORUM:'Forum Diskusi',POSTTEST:'Post-test',POST_TEST:'Post-test',QUESTIONNAIRE:'Kuesioner',KUESIONER:'Kuesioner'};
const typeLabel=value=>typeLabels[String(value||'').toUpperCase()]||String(value||'').replace(/_/g,' ');
function courseList(items){
 const fromTab=Array.from(document.querySelectorAll('#cgrid .course')).map(el=>{
  const code=el.querySelector('.ctop .badge')?.textContent?.trim()||'';
  const name=el.querySelector('.ctop h3')?.textContent?.trim()||code;
  return code?{code,name}:null;
 }).filter(Boolean);
 const seen=new Set(fromTab.map(x=>x.code));
 (items||[]).forEach(a=>{if(a.course_code&&!seen.has(a.course_code)){fromTab.push({code:a.course_code,name:a.course_code});seen.add(a.course_code);}});
 return fromTab;
}
function renderDetail(){
 const items=(activityData&&activityData.activities)||[];
 const matches=items.filter(a=>a.course_code===selectedCourse&&String(a.activity_type)===selectedType&&String(a.meeting_number)===String(selectedMeeting));
 if(!selectedType||!selectedMeeting)return '<p class="ma-muted">Pilih Aktivitas dan Pertemuan untuk menampilkan hasil Collector.</p>';
 if(!matches.length)return '<p class="ma-muted">Belum ada data untuk kombinasi aktivitas dan pertemuan ini.</p>';
 const labels={participated:'Sudah berpartisipasi',not_started:'Belum mulai',unknown:'Belum teridentifikasi'};
 return matches.map(a=>{
  const rows=a.participants||[],mine=rows.find(x=>Number(x.account_no)===Number(me.no));
  const counts={participated:Number(a.participated_count)||0,not_started:Number(a.not_started_count)||0,unknown:Number(a.unknown_count)||0};
  let detail='';
  if(me.admin){
   const byNo=new Map(rows.map(x=>[Number(x.account_no),x]));
   const tableRows=Array.from({length:32},(_,i)=>{const no=i+1,x=byNo.get(no),status=x&&labels[x.status]?x.status:'unknown';return '<tr><td>'+no+'</td><td>'+esc(x&&x.student_name||('Mahasiswa '+no))+'</td><td>'+esc(labels[status])+'</td><td>'+esc(x?x.reply_count||0:0)+'</td></tr>';}).join('');
   detail='<div class="ma-table-wrap"><table class="ma-table"><thead><tr><th>No. Absen</th><th>Nama Mahasiswa</th><th>Status</th><th>Balasan</th></tr></thead><tbody>'+tableRows+'</tbody></table></div>'+(rows.length!==32?'<p class="ma-muted ma-note">Detail peserta dari server baru tersedia '+esc(rows.length)+'/32 baris. Baris yang tidak tersedia ditandai Belum teridentifikasi.</p>':'');
  }else if(mine){
   detail='<div class="ma-table-wrap"><table class="ma-table"><thead><tr><th>Data</th><th>Status</th><th>Balasan</th></tr></thead><tbody><tr><td>Status kamu</td><td>'+esc(labels[mine.status]||mine.status)+'</td><td>'+esc(mine.reply_count||0)+'</td></tr></tbody></table></div>';
  }else detail='<p class="ma-muted">Status kamu belum tersedia pada snapshot ini.</p>';
  return '<article class="ma-detail"><h3>'+esc(a.title||typeLabel(a.activity_type))+'</h3><div class="ma-status"><span>'+counts.participated+' berpartisipasi</span><span>'+counts.not_started+' belum mulai</span><span>'+counts.unknown+' belum teridentifikasi</span></div>'+(a.activity_type==='FORUM'?'<p class="ma-muted">Minimal 2 komentar/balasan · '+(a.data_complete?'snapshot terverifikasi':'data belum lengkap')+'</p>':'')+detail+'</article>';
 }).join('');
}
function renderActivities(data){
 activityData=data||{activities:[]};
 const items=activityData.activities||[],courses=courseList(items);
 if(!courses.some(c=>c.code===selectedCourse)){selectedCourse='';selectedType='';selectedMeeting='';}
 const availableTypes=Array.from(new Set(items.filter(a=>a.course_code===selectedCourse).map(a=>String(a.activity_type)))).sort();
 if(!availableTypes.includes(selectedType)){selectedType='';selectedMeeting='';}
 const meetings=Array.from(new Set(items.filter(a=>a.course_code===selectedCourse&&String(a.activity_type)===selectedType).map(a=>String(a.meeting_number)))).sort((a,b)=>Number(a)-Number(b));
 if(!meetings.includes(selectedMeeting))selectedMeeting='';
 root.innerHTML='<h3 class="ph3">Mata Kuliah</h3><div class="ma-course-list">'+courses.map(c=>'<button type="button" class="ma-course-option" data-course="'+esc(c.code)+'" aria-pressed="'+(selectedCourse===c.code)+'"><span>'+esc(c.name)+'</span><span class="ma-course-code">'+esc(c.code)+'</span></button>').join('')+'</div>'+
 (selectedCourse?'<div class="ma-filters"><div class="ma-filter"><label for="ma-activity-type">Aktivitas</label><select id="ma-activity-type"><option value="">Pilih aktivitas</option>'+availableTypes.map(t=>'<option value="'+esc(t)+'" '+(selectedType===t?'selected':'')+'>'+esc(typeLabel(t))+'</option>').join('')+'</select></div><div class="ma-filter"><label for="ma-meeting">Pertemuan</label><select id="ma-meeting" '+(!selectedType?'disabled':'')+'><option value="">Pilih pertemuan</option>'+meetings.map(n=>'<option value="'+esc(n)+'" '+(selectedMeeting===n?'selected':'')+'>Pertemuan '+esc(n)+'</option>').join('')+'</select></div></div>'+renderDetail():'<p class="ma-muted">Pilih mata kuliah untuk melihat daftar aktivitas dan pertemuannya.</p>')+
 (!items.length?'<p class="ma-muted">Belum ada data aktivitas Mentari yang disinkronkan.</p>':'');
}
root.addEventListener('click',e=>{const button=e.target.closest('[data-course]');if(!button)return;selectedCourse=button.dataset.course;selectedType='';selectedMeeting='';renderActivities(activityData);});
root.addEventListener('change',e=>{if(e.target.id==='ma-activity-type'){selectedType=e.target.value;selectedMeeting='';renderActivities(activityData);}else if(e.target.id==='ma-meeting'){selectedMeeting=e.target.value;renderActivities(activityData);}});
async function load(){root.innerHTML='<p class="ma-muted">Memuat aktivitas…</p>';try{me=await req('/api/me');if(!me.no){root.textContent='Silakan masuk untuk melihat aktivitas.';return;}renderActivities(await req('/api/mentari/activities'));if(me.admin)renderAdmin();}catch(e){root.innerHTML='<p class="ma-error">'+esc(e.message)+'</p>';}}
function renderAdmin(){const box=document.createElement('section');box.className='ma-tools';box.innerHTML='<h3>Sinkronkan data Mentari</h3><p class="ma-muted">Unggah JSON hasil ekspor Collector v2.3.7 atau lebih baru. Sistem memvalidasi 32 mahasiswa per aktivitas sebelum preview.</p><input type="file" id="ma-file" accept=".json,application/json"><div class="ma-actions"><button type="button" id="ma-preview">Validasi & Preview</button></div><div id="ma-result" aria-live="polite"></div>';adminRoot.replaceChildren(box);const file=box.querySelector('#ma-file'),result=box.querySelector('#ma-result'),actions=box.querySelector('.ma-actions');box.querySelector('#ma-preview').addEventListener('click',async()=>{if(!file.files||!file.files[0]){result.textContent='Pilih file JSON terlebih dahulu.';return;}try{const payload=JSON.parse(await file.files[0].text()),d=await req('/api/mentari/activities/import/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'gk'},body:JSON.stringify(payload)});pending=d.batchId;const s=d.summary||{};result.innerHTML='<p><b>Preview siap.</b> '+esc(s.courses)+' mata kuliah · '+esc(s.activities)+' aktivitas · '+esc(s.participants)+' status mahasiswa.</p><div class="ma-status"><span>'+esc(s.participated)+' berpartisipasi</span><span>'+esc(s.not_started)+' belum mulai</span><span>'+esc(s.unknown)+' belum teridentifikasi</span></div><p class="ma-muted">Batch berlaku 30 menit. Data belum masuk rekap aktif.</p>'+(d.warnings||[]).map(w=>'<p class="ma-muted">'+esc(w.code)+' · '+esc(w.activity||'')+'</p>').join('');actions.querySelectorAll('[data-confirm]').forEach(x=>x.remove());const confirm=document.createElement('button');confirm.dataset.confirm='1';confirm.textContent='Konfirmasi & Simpan';confirm.addEventListener('click',async()=>{confirm.disabled=true;try{const saved=await req('/api/mentari/activities/import/confirm',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'gk'},body:JSON.stringify({batchId:pending})});pending=null;result.textContent='Integrasi tersimpan: '+saved.result.activities+' aktivitas dan '+saved.result.participant_rows+' status mahasiswa.';await load();}catch(e){confirm.disabled=false;result.textContent=e.message;}});actions.appendChild(confirm);}catch(e){pending=null;result.innerHTML='<p class="ma-error">'+esc(e.message)+'</p>';}});}
async function init(){try{me=await req('/api/me');link.hidden=!me.admin;await load();}catch(e){root.textContent=e.message;}}
link.addEventListener('click',()=>load());document.addEventListener('click',e=>{if(e.target.closest('[data-view="mentari-aktivitas"]'))setTimeout(load,0);});init();
})();