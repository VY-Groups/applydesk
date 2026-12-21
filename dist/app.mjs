import icons from './icons.mjs';
import {defaults,stages,stagesInTracker,trim,norm,items,emailOk,safeUrl,learn,score,infer,parseProfile,duplicate,normalizeJob,compose,dateString,nextDate,changeStage,csv,buildMail} from './engine.mjs';
import {readPDF,recognize,alertText,dbOpen,dbGet,dbSave,download} from './files.mjs';
import {sampleProfile,samples} from './demo.mjs';
const $=s=>document.querySelector(s),root=$('#app'),modal=$('#modal');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const icon=(n,size=18)=>`<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]||''}</svg>`;
const btn=(action,label,ic='',cl='light',attr='')=>`<button type="button" class="btn ${cl}" data-act="${action}" ${attr}>${ic?icon(ic):''}${label?`<span>${esc(label)}</span>`:''}</button>`;
const ib=(act,ic,label,more='')=>btn(act,'',ic,'iconbtn',`aria-label="${esc(label)}" title="${esc(label)}" ${more}`);
const idAttr=j=>`data-id="${esc(j.id)}"`;
const fmt=(t,detail=false)=>new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short',...(detail?{year:'numeric'}:{})});
const ago=t=>{const h=(Date.now()-t)/3600000;return h<1?'Just now':h<24?Math.floor(h)+'h ago':h<168?Math.floor(h/24)+'d ago':fmt(t)};
const formVal=f=>Object.fromEntries(new FormData(f));
const input=(name,label,value='',options='')=>`<label class="field"><span>${esc(label)}</span><input name="${name}" value="${esc(value)}" ${options}></label>`;
const area=(name,label,value='',rows=4,attr='')=>`<label class="field"><span>${esc(label)}</span><textarea name="${name}" rows="${rows}" ${attr}>${esc(value)}</textarea></label>`;
const options=(values,selected)=>values.map(v=>`<option ${v===selected?'selected':''}>${esc(v)}</option>`).join('');
const select=(name,label,values,selected)=>`<label class="field"><span>${esc(label)}</span><select name="${name}">${options(values,selected)}</select></label>`;
const notice=(s,ic='Info',cl='')=>`<div class="hint ${cl}">${icon(ic,18)}<span>${esc(s)}</span></div>`;
const footer=(title,ic='Check',other='')=>`<footer>${other||btn('dismiss','Cancel','','ghost')}<button class="btn primary" type="submit">${icon(ic)}${esc(title)}</button></footer>`;
let timer,db,state,resume,model,profile,jobs,byId,matches,current,selected,desktop=false,config={},demoJobs=samples(),menu=false,mobileDetail=false;
let page='inbox',tab='Overview',query='',filter='All',sort='Best match',place='',seenBackup=0,bridgeBusy=false;
const pages={inbox:'Job inbox',saved:'Saved jobs',tracker:'Applications',archived:'Archive',profile:'My profile',auto:'Automation',data:'Data & backup'};
let draftCache=new Map(),pendingFile,jobBuffer=[],activeVersion='',pCache=null;
function notify(s,err=false){
 const n=$('#toast');n.textContent=s;n.className='toast visible'+(err?' error':'');
 clearTimeout(timer);timer=setTimeout(()=>n.className='toast',err?7000:3700)
}
function error(err){const msg=err?.message||'Unable to finish this action.';if(modal.open&&$('#modalMessage'))$('#modalMessage').innerHTML=notice(msg,'TriangleAlert','warn');else notify(msg,true)}
function dialog(title,markup,wide=false){
 modal.className=wide?'wide':'';modal.innerHTML=`<header><h2 id="modalTitle">${esc(title)}</h2>${ib('dismiss','X','Close')}</header><div id="modalMessage"></div>${markup}`;
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function confirmAction(title,msg,action,text,cl='primary'){
 dialog(title,`<div class="pad"><p>${esc(msg)}</p><footer>${btn('dismiss','Cancel','','ghost')}${btn(action,text,'',cl)}</footer></div>`)
}
function closeDialog(){modal.close();jobBuffer=[]}
const fresh=()=>({demo:true,profile:{...defaults},jobs:[],seen:[],lastSync:null});
async function persist(fileChanged=false){
 if(!db)throw Error('Local storage is unavailable. Open in a regular browser window.');
 const rev=crypto.randomUUID();
 const tx=async()=>{
  const previous=await dbGet(db,'state');
  if((previous?.rev||'')!==activeVersion)throw Error('Data changed in another tab. Refresh this tab before continuing.');
  const changes={state:{...state,rev}};if(fileChanged)changes.file=resume;
  await dbSave(db,changes);state.rev=activeVersion=rev
 };
 if(navigator.locks)await navigator.locks.request('applydesk-write',tx);else await tx()
}
async function api(endpoint,payload={}){
 const res=await fetch('/api/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Applydesk':'desktop-v1'},body:JSON.stringify(payload),cache:'no-store'});
 const v=await res.json();if(!res.ok)throw Error(v.error||'Unable to access the desktop service.');return v
}
function priority(s){return s.value??(-52+s.rolePts+s.locPts+s.adjustment)}
function updateIndex(){
 jobs=state.demo?demoJobs:state.jobs;profile=state.demo?sampleProfile:state.profile;
 model=learn(jobs);matches=new Map(jobs.map(j=>[j.id,score(j,profile,model)]));byId=new Map(jobs.map(j=>[j.id,j]))
}
function pageJobs(k){
 return jobs.filter(j=>k==='saved'?j.stage==='Saved':k==='archived'?j.stage==='Archived':k==='tracker'?stagesInTracker.includes(j.stage):['New','Saved'].includes(j.stage))
}
function move(k,focus=''){
 if(page==='profile'&&k!=='profile'){pendingFile=null;pCache=null}
 page=k;selected=focus;mobileDetail=!!focus;tab='Overview';menu=false;query=place='';filter='All';sort=k==='tracker'?'Last updated':'Best match';render();
}
function getList(){
 let list=pageJobs(page).filter(j=>{
  const s=matches.get(j.id);
  return (filter==='All'||(filter==='Top matches'?s.value!==null&&s.value>=profile.min:filter==='Follow-up due'?j.due&&j.due<=dateString():j.stage===filter))&&
  (!place||j.location===place)&&(!query||[j.title,j.company,j.location,j.description,j.email].join(' ').toLowerCase().includes(query.toLowerCase().trim()))
 });
 if(sort==='Best match')list.sort((a,b)=>priority(matches.get(b.id))-priority(matches.get(a.id))||b.created-a.created);
 else list.sort((a,b)=>sort==='Newest'?b.created-a.created:sort==='Follow-up'?(a.due||'9999').localeCompare(b.due||'9999'):b.updated-a.updated);
 return list;
}
function logo(j){
 const list=[
 ['#ebe8ff','#5b45e7','<g transform="rotate(-34 20 20)" fill="none" stroke="currentColor" stroke-width="3.5"><ellipse cx="20" cy="20" rx="17" ry="8"/><ellipse cx="20" cy="20" rx="8" ry="17"/></g>'],
 ['#152836','#6affd0','<path d="M5 28 13 9h6l-8 19zm10 0 8-19h6l-8 19zm10 0 5-12 5 12z"/>'],
 ['#fff0df','#f06d1c','<path d="M6 32V8h8l12 13V8h8v24h-7L14 19v13z"/><circle cx="29" cy="8" r="4"/>'],
 ['#e3f1ff','#1971ed','<path d="m3 18 17-13 17 13-17 12zm3 5 14 11 14-11 2.5 3L20 39 3.5 26z"/>'],
 ['#ffdeeb','#d02977',Array.from({length:6},(_,n)=>`<ellipse cx="20" cy="12" rx="5" ry="9" transform="rotate(${60*n} 20 20)"/>`).join('')],
 ['#d5f4e4','#0b865c','<path d="M34 15A15 15 0 1 0 34 25l-8-3a7 7 0 1 1 0-4z"/>']
 ];
 const ix=j.demo?Number(j.id.slice(6))%6:(j.company||j.title).charCodeAt(0)%6;
 const [bg,fg,svg]=list[ix]||list[0];
 return `<span class="logo" style="background:${bg};color:${fg}">${j.demo?`<svg viewBox="0 0 40 40" fill="currentColor">${svg}</svg>`:esc((j.company||j.title).split(/[\s-]+/).map(w=>w[0]).join('').slice(0,2).toUpperCase())}</span>`
}
function sidebar(){
 const nav=(k,symbol)=>`<button class="navitem ${page===k?'active':''}" data-page="${k}" ${page===k?'aria-current="page"':''}>${icon(symbol,19)}<span>${pages[k]}</span>${['inbox','saved','tracker'].includes(k)?`<b>${pageJobs(k).length}</b>`:''}</button>`;
 return `<aside class="sidebar ${menu?'shown':''}"><div class="wordmark"><img src="mark.svg" alt="" width="35" height="35">Applydesk${ib('menu','X','Close navigation')}</div>
 <nav><div class="navtitle">Workspace</div>${nav('inbox','Inbox')}${nav('saved','Bookmark')}${nav('tracker','BriefcaseBusiness')}${nav('archived','Archive')}
 <div class="navtitle">Settings</div>${nav('profile','UserRound')}${nav('auto','Workflow')}${nav('data','Database')}</nav>
 <div class="sideFoot">
 ${state.demo?`<section class="sample"><strong>${icon('Layers2')}Sample workspace</strong><p>Try the tools with fictional jobs and a sample profile.</p>${btn('start','Use my résumé','FileUp','lime')}</section>`:
 `<button data-page="auto" class="sync">${icon(desktop?'Laptop':'HardDrive')}<span><b>${desktop?'Desktop edition':'Browser storage'}</b><small>${desktop&&config.connected?'Gmail connected':'On this device'}</small></span></button>`}
 <button data-page="profile" class="identity"><span>${esc((profile.name||'My profile').split(' ').map(x=>x[0]).slice(0,2).join(''))}</span>
 <span><b>${esc(profile.name||'Set up profile')}</b><small>${esc(profile.role||'Add a résumé')}</small></span>${icon('ChevronRight',16)}</button></div>
 </aside>${menu?'<button aria-label="Close menu" class="veil" data-act="menu"></button>':''}`
}
function header(){
 const board=['inbox','saved','tracker','archived'].includes(page);
 return `<header class="top"><div>${ib('menu','Menu','Open navigation')}<h1>${pages[page]}</h1>${board?`<span class="total">${pageJobs(page).length}</span>`:''}</div>
 <div class="actions">${state.demo?'<button data-act="start" class="demoFlag">Sample</button>':''}
 ${board?btn(page==='tracker'?'csv':'import',page==='tracker'?'Export CSV':'Import alerts',page==='tracker'?'FileDown':'Mail','light import')+btn('add','Add job','Plus','primary'):btn('home','Job inbox','Inbox','light')}</div></header>`
}
function listFrame(){
 const tracker=page==='tracker',top=pageJobs(page).filter(j=>matches.get(j.id).value!==null&&matches.get(j.id).value>=profile.min).length;
 return `<section class="inbox">
 <div class="searchrow"><label class="searchbox">${icon('Search',19)}<input id="query" type="search" autocomplete="off" aria-label="Search jobs" placeholder="Search roles, companies, skills" value="${esc(query)}"></label>${ib('filter','SlidersHorizontal','Sort and filter')}</div>
 <div class="listtools">${tracker?`<select id="stagefilter" aria-label="Filter by stage">${options(['All','Follow-up due',...stagesInTracker],filter)}</select>`:
 `<button data-act="all" class="seg ${filter==='All'?'current':''}">All jobs</button><button data-act="top" class="seg ${filter==='Top matches'?'current':''}">${icon('Sparkles',15)}Top matches <span>${top}</span></button>`}
 <button class="order" data-act="filter">${esc(place?'Filtered':sort)}${icon('ChevronDown',15)}</button></div>
 <div id="joblist"></div></section><section id="detail"></section>`
}
function card(j){
 const s=matches.get(j.id),isSaved=j.stage==='Saved';
 return `<article class="job ${j.id===current?.id?'chosen':''}">
 <button class="openjob" data-act="view" ${idAttr(j)}>${logo(j)}
 <span class="cardcopy"><strong>${esc(j.title)}</strong><span class="company">${esc(j.company||'Company not listed')}</span>
 <span class="meta">${icon('MapPin',14)}${esc(j.location||'Location open')}${j.mode?`<i></i>${esc(j.mode)}`:''}</span></span>
 <span class="cardbase">${page==='tracker'?`<span class="stage">${j.stage}</span>`:''}
 ${s.value!==null?`<span class="fit ${s.value<profile.min?'soft':''}">${icon('Sparkles',14)}${s.value}% match</span>`:(s.exact&&s.loc!==false?'<span class="fit">Target role</span>':'<span class="soft fit">Unscored</span>')}
 <span class="age">${page==='tracker'&&j.due?'Due '+esc(j.due):ago(j.created)}</span></span></button>
 ${['New','Saved'].includes(j.stage)?ib('bookmark','Bookmark',isSaved?'Unsave job':'Save job',idAttr(j)+` aria-pressed="${isSaved}"`):''}
 </article>`
}
function drawList(reset=false){
 const rows=getList();current=rows.find(j=>j.id===selected)||rows[0];
 if(selected!==current?.id)tab='Overview';
 selected=current?.id;
 const list=$('#joblist');if(!list)return;
 list.innerHTML=rows.map(card).join('')||`<div class="empty">${icon('Inbox',32)}<h3>${query||filter!=='All'||place?'No matches':'Nothing here yet'}</h3>
 <p>${query||filter!=='All'||place?'Try a different search or clear your filters.':page==='inbox'?'Add a job post or import your first alert.':'Change a job’s stage to see it here.'}</p>${query||place||filter!=='All'?btn('reset','Clear filters'):page==='inbox'?btn('add','Add job','Plus'):btn('home','Job inbox','Inbox')}</div>`;
 if(reset)list.scrollTop=0;
 drawDetail()
}
const section=(title,content,cl='')=>`<section class="block ${cl}"><h3>${title}</h3>${content}</section>`;
const chipList=(xs,cl='')=>`<div class="chips">${xs.map(x=>`<span class="chip ${cl}">${cl==='good'?icon('Check',14):''}${esc(x)}</span>`).join('')}</div>`;
function overview(j,s){
 const detail=s.value!==null?`<div class="matchhead"><h3>${icon('Sparkles')}Skill match</h3><button data-act="explain" class="link">How it’s scored ${icon('CircleHelp',15)}</button></div>
 <div class="matchline"><strong>${s.hits.length} of ${s.want.length} skills</strong> in your profile</div>
 ${chipList(s.hits,'good')}${s.gaps.length?`<div class="missing">Missing from profile</div>${chipList(s.gaps,'gap')}`:''}
 <div class="votes"><span>Improve future matches</span>${btn('yes','Relevant','Check',j.vote===1?'voted':'tiny')}${btn('no','Skip','X',j.vote===-1?'voted':'tiny')}</div>`:
 notice(profile.skills?'Add the full job description to compare skills.':'Add your résumé or skills in My profile to get a match score.','FileSearch')+btn(profile.skills?'edit':'profile',profile.skills?'Edit details':'Set up profile','Pencil','ghost');
 const jobMeta=[j.years||(s.minimum!==null?s.minimum+'+ years':''),j.salary].filter(Boolean);
 return `<section class="block fitblock">${detail}</section>
 ${s.experience===false?notice('This posting mentions '+s.minimum+' years. Your profile lists '+profile.years+'. Verify the requirement.','Info','warn'):''}
 ${section('Job description',`${jobMeta.length?chipList(jobMeta):''}<p class="pre">${esc(j.description||'This alert has a title and link only. Open the listing and paste the description to complete the match.')}</p>`)}
 <div class="contact"><span>${icon('Mail',16)} ${esc(j.email||'Application email not listed')}</span><span>${icon('Inbox',16)} ${esc(j.source)}</span></div>`
}
function application(j,s){
 const d=draftCache.get(j.id)||j.draft||{...compose(j,profile,s),email:j.email};
 return `<form id="draftForm" class="sheet">
 ${j.demo?notice('Sample application. Add your own job and PDF to export an email.'):''}
 ${j.draftRemote?notice('A Gmail draft already exists for this job. Review and send it from Gmail.','MailCheck'):''}
 ${j.applied?notice('Recorded as applied on '+j.applied+'. Review the timeline before preparing another message.','Info','warn'):''}
 ${input('email','Application email',d.email,'type="email" placeholder="Only use an address listed by the employer" maxlength="254"')}
 ${input('subject','Subject',d.subject,'required maxlength="240"')}
 ${area('body','Message',d.body,10,'maxlength="5000" required')}
 <div class="row wrap">${btn('rewrite','Refresh from profile','RotateCcw','tiny')}${desktop?btn('ollama','Rewrite with local AI','Sparkles','tiny'):''}${btn('copy','Copy message','Copy','tiny')}</div>
 <div class="filebar">${icon('Paperclip')}<span>${esc(j.demo?'Sample attachment':resume?resume.name:'No PDF attached')}</span>${!j.demo?btn('profile',resume?'Change':'Upload','','ghost'):''}</div>
 <p class="small">${j.demo?'No emails leave the sample workspace.':'Confirm the recipient, skills and attachment before exporting. Mark Applied after sending.'}</p>
 </form>`
}
function activity(j){
 return `<form id="trackForm" class="sheet">${select('stage','Application stage',stages,j.stage)}
 <div class="pair">${input('applied','Application date',j.applied||'','type="date" max="'+dateString()+'"')}${input('due','Next follow-up',j.due||'','type="date"')}</div>
 ${area('notes','Private notes',j.notes||'',4,'placeholder="Contact, next interview, reminders…" maxlength="6000"')}
 <button class="btn primary" type="submit">${icon('Check')}Update application</button></form>
 ${section('History',`<div class="timeline">${[...j.history].reverse().map(h=>`<div>${icon('CircleCheck',17)}<strong>${esc(h.stage)}</strong><span>${fmt(h.at,true)}</span></div>`).join('')}</div>`)}`
}
function detailActions(j,s){
 if(tab==='Activity')return '';
 if(tab==='Application')return `<div class="dock">${btn('saveDraft','Save draft','Save','light')}${btn('review','Review email','Mail','primary',j.demo?'disabled':'')}</div>`;
 const saved=j.stage==='Saved';
 return `<div class="dock">${j.stage==='Archived'?btn('restore','Restore','ArchiveRestore'):['New','Saved'].includes(j.stage)?btn('bookmark',saved?'Saved':'Save job',saved?'BookmarkCheck':'Bookmark','light',idAttr(j)):btn('activity','Update stage','CalendarClock')}
 ${j.stage!=='Archived'?btn('application',j.draft?'Open draft':'Prepare application','Sparkles','primary'):btn('delete','Delete','Trash2','danger')}</div>`
}
function drawDetail(){
 const panel=$('#detail');if(!panel)return;
 if(!current){panel.innerHTML=`<div class="empty">${icon('FileSearch',38)}<h3>Select a job to review</h3><p>Compare skills and prepare your application here.</p></div>`;return}
 const j=current,s=matches.get(j.id);
 const ring=`<button data-act="explain" class="ring ${s.value===null?'blank':''}" aria-label="Match breakdown" style="--progress:${s.value??0}"><strong>${s.value===null?'—':s.value+'%'}</strong><small>Match</small></button>`;
 panel.innerHTML=`<div class="detail-scroll">
 <div class="hero"><div class="heroactions">${ib('back','ChevronLeft','Back to jobs')}<span class="label">${esc(j.stage==='New'?'New job':j.stage)}</span><span class="ago">${ago(j.created)}</span><span class="spacer"></span>
 ${safeUrl(j.url)?`<a class="btn iconbtn" aria-label="Open original job" title="Open original job" href="${esc(safeUrl(j.url))}" rel="noopener noreferrer" target="_blank">${icon('ExternalLink')}</a>`:''}
 ${ib('edit','Pencil','Edit job')}${ib('more','Ellipsis','More options')}</div>
 <div class="hero-body"><div class="hero-main"><div class="companyname">${logo(j)}${esc(j.company||'Company not listed')}</div>
 <h2>${esc(j.title)}</h2>
 <div class="meta">${icon('MapPin',16)}${esc(j.location||'Location open')}${j.mode?`<i></i>${esc(j.mode)}`:''}${j.demo?'<i></i>Full-time':''}</div></div>${ring}</div>
 </div>
 <div class="tabs">${['Overview','Application','Activity'].map(n=>`<button data-tab="${n}" class="${tab===n?'active':''}">${n}</button>`).join('')}</div>
 <div class="detailpad">${tab==='Overview'?overview(j,s):tab==='Application'?application(j,s):activity(j)}</div>
 </div>${detailActions(j,s)}`;
 if($('#draftForm'))$('#draftForm').oninput=e=>draftCache.set(j.id,formVal(e.currentTarget))
}
function render(){
 const prev=$('#joblist')?.scrollTop||0;
 updateIndex();const board=['inbox','saved','tracker','archived'].includes(page);
 document.title=pages[page]+' · Applydesk';
 root.innerHTML=`<div class="shell ${mobileDetail&&board?'showDetail':''}">${sidebar()}<main>${header()}${board?`<div class="board">${listFrame()}</div>`:`<div class="settings"><div class="settinginner">${page==='profile'?profileView():page==='auto'?autoView():dataView()}</div></div>`}</main>
 <nav class="mobilebar">${[['inbox','Inbox','Inbox'],['saved','Bookmark','Saved'],['tracker','BriefcaseBusiness','Tracker'],['auto','Workflow','Automate'],['profile','UserRound','Profile']].map(([k,i,l])=>`<button data-page="${k}" class="${page===k?'active':''}">${icon(i,20)}${l}</button>`).join('')}</nav></div>`;
 if(board){
  drawList();$('#joblist').scrollTop=prev;
  $('#query').oninput=e=>{query=e.target.value;drawList(true)};
  if($('#stagefilter'))$('#stagefilter').onchange=e=>{filter=e.target.value;drawList(true)}
 }
}

function panel(title,ic,sub,body){
 return `<section class="settingsCard"><div class="heading"><span>${icon(ic,22)}</span><div><h2>${esc(title)}</h2><p>${esc(sub)}</p></div></div>${body}</section>`
}
function profileView(){
 const p=pCache||state.profile,f=pendingFile||resume;
 return `<form id="profileForm">${panel('Your résumé','FileText','Upload a PDF to fill the fields below. Check the extracted details before saving.',`
 <label class="upload"><input type="file" id="profileFile" accept=".pdf,application/pdf"><span>${icon(f?'FileText':'CloudUpload',26)}</span>
 <strong>${esc(f?f.name:'Select résumé PDF')}</strong><small>${f?Math.ceil(f.size/1024)+' KB · '+f.pages+' pages · Select to replace':'Up to 6 MB · Processed on this device'}</small></label>
 <div id="fileStatus" role="status"></div>
 ${f?`<div class="row">${btn('getPDF','Download PDF','FileDown','ghost')}${btn('removePDF','Remove','Trash2','ghost')}</div>`:''}
 <div class="pair">${input('name','Full name',p.name,'required maxlength="120" autocomplete="name"') }${input('role','Current role',p.role,'maxlength="130"')}</div>
 <div class="pair">${input('email','Email',p.email,'type="email" required maxlength="254" autocomplete="email"')}${input('phone','Phone (optional)',p.phone,'maxlength="30" autocomplete="tel"')}</div>
 ${area('skills','Verified skills, separated by commas',p.skills,4,'required maxlength="2500" placeholder="AWS, Docker, Linux, Jenkins…"')}
 ${area('evidence','Default experience sentence (optional)',p.evidence,3,'maxlength="600" placeholder="I maintain CI/CD pipelines with Jenkins and automate Linux deployments with Ansible."')}
 ${area('examples','Experience examples for matching (optional)',p.examples,4,'maxlength="3000" placeholder="Enter one verified first-person sentence per line."')}
 <p class="small">Applydesk selects the most relevant example for each job. When none matches, it uses the default sentence or shared skills.</p>`)}
 ${panel('Job preferences','Target','New matches use these preferences immediately after you save.',`
 ${area('targets','Target roles',p.targets,2,'required maxlength="850"')}${area('locations','Locations, separated by commas',p.locations,2,'maxlength="650"')}
 <div class="trio">${input('years','Years of experience',p.years,'type="number" min="0" max="60" required')}${input('min','Top match minimum (%)',p.min,'type="number" min="0" max="100" required')}${input('follow','Follow-up after (days)',p.follow,'type="number" min="1" max="180" required')}</div>`)}
 <div class="formdock"><p>Saved in this browser only</p><button class="btn primary" type="submit">${icon('Check')}Save profile</button></div></form>`
}
function autoView(){
 const d=desktop,c=config;
 const sync=d?`<div class="row wrap">${c.connected?btn('sync','Sync now','RefreshCw','primary')+btn('disconnect','Disconnect','LogOut'):btn('connect','Connect Gmail','Mail','primary')}</div>
 ${c.connected?`<div class="syncstatus"><b>${esc(c.email)}</b><p>${c.last?'Last check '+esc(new Date(c.last*1000).toLocaleString()):'No checks yet'} · ${c.count||0} listings in the local queue</p>
 ${c.warning?notice(c.warning,'Info','warn'):''}</div>
 <form id="scheduleForm">${select('minutes','Check for new alerts while desktop is running',['Manual','15 minutes','30 minutes','60 minutes','180 minutes'],c.minutes?c.minutes+' minutes':'Manual')}<button class="btn light">Save schedule</button></form>`:
 notice('Place your Google Desktop OAuth file in your home folder as .applydesk/google-desktop.json. Sign in again after restarting the desktop service. See START-HERE.md in the desktop package.','KeyRound')}`:
 `<ol><li>Extract the Applydesk desktop ZIP supplied with this app on your computer.</li><li>Open Start-Windows.cmd or run python3 start.py.</li><li>Use Automation in the desktop app to connect Gmail.</li></ol><p>Use Data & backup to move jobs between devices. Upload your PDF again on the other device.</p>`;
 return `${panel('LinkedIn job alerts','Mail','Use email notifications to collect job links without a LinkedIn password.',`
 <ol><li>In LinkedIn Jobs, search for a role and location, then turn on the job alert.</li><li>Choose daily email notifications. For the desktop importer, use the Gmail account that receives them.</li><li>Open a match and paste its full description when the alert only provides a title and link.</li></ol>
 <div class="row wrap">${btn('import','Paste an alert','ClipboardList','primary')}<a class="btn light" href="https://www.linkedin.com/jobs/" target="_blank" rel="noopener noreferrer">${icon('ExternalLink')}LinkedIn Jobs</a></div>`)}
 ${panel(d?'Gmail on this computer':'Gmail automation on desktop','Laptop',d?'Read recent LinkedIn job alerts and create individual drafts after review. Sending stays in Gmail.':'The desktop edition adds scheduled imports, Gmail drafts with attachments and optional local AI writing.',sync)}
 ${panel('Personalized matching','Sparkles','Use Relevant and Skip to train a small preference model on this device.',`
 <p>${model.yes} relevant · ${model.no} skipped${state.demo?' · Sample workspace':''}</p>
 <p>Scores combine skill coverage, preferred roles, location and experience. Feedback begins influencing rankings after both types of rating. It can change a score by up to 10 points.</p>
 ${btn('profile','Edit preferences','SlidersHorizontal')}`)}
 ${d?panel('Optional Ollama writer','Cpu','Choose a model already installed on this computer. Rewriting runs only when you request it.',`<form id="modelForm">${input('model','Local model name',c.model||'','placeholder="e.g. llama3.2:3b" maxlength="90"')}<button class="btn light">Save model</button></form>`):''}`
}
function dataView(){
 return `${panel('Personal workspace','Database','Jobs, preferences and attachments stay in this browser profile. Clearing browser data deletes them.',`<p>${state.jobs.length} jobs · ${resume?'1 PDF stored':'No PDF stored'}</p>
 <div class="row wrap">${btn('backup','Download backup','Download','primary')}${btn('loadBackup','Restore backup','Upload')}${btn('csv','Export CSV','FileSpreadsheet')}</div>
 <input id="restoreFile" type="file" hidden accept=".json,application/json">
 ${notice('The JSON backup includes contact information, job details, notes and drafts. Keep it private. The PDF and Google credentials are excluded.','ShieldCheck')}`)}
 ${panel('Sample workspace','Layers2','Fictional jobs are kept separate. Sample changes reset when you reload.',btn(state.demo?'personal':'demo',state.demo?'Open my workspace':'View sample jobs','Layers2'))}
 ${panel('Clear this browser','Trash2','Deletes your personal workspace and résumé here. Gmail drafts and your desktop connection are separate.',btn('clear','Clear personal data','Trash2','danger'))}`
}
function editor(j={},edit=false){
 dialog(edit?'Edit job':'Add job',`<form class="pad sheet" id="jobForm" data-edit="${edit?'yes':'no'}">
 ${!edit?`<div class="row wrap"><label class="btn light filebtn">${icon('ScanText')}Read screenshot<input type="file" accept="image/png,image/jpeg,image/webp" id="scanfile"></label>${btn('import','Import alerts','Mail','ghost')}</div>`:''}
 <div id="scanStatus" role="status"></div>
 ${area('description','Job description',j.description,6,'placeholder="Paste a job post, or import a screenshot above…" maxlength="35000"')}
 <div class="row split">${btn('extract','Extract details','Sparkles','tiny')}<small>Verify the employer’s email</small></div>
 <div class="pair">${input('title','Job title',j.title,'required maxlength="140" placeholder="DevOps Engineer"')}${input('company','Company',j.company,'maxlength="140"')}</div>
 <div class="pair">${input('location','Location',j.location,'maxlength="140"')}${input('email','Application email (optional)',j.email,'type="email" maxlength="254"')}</div>
 ${input('url','Original job URL (optional)',j.url,'type="url" maxlength="2048" placeholder="https://…"')}
 <input type="hidden" name="source" value="${esc(j.source||'Manual')}">
 ${!edit&&state.demo?notice('Your first real job opens a separate personal workspace.'):''}
 ${footer(edit?'Save changes':'Add to inbox',edit?'Check':'Plus')}</form>`,true)
}
function extract(text,replace=false){
 const form=$('#jobForm');if(!form)return;
 const fields=infer(text);
 for(const k of ['title','email','url','location','company'])if(fields[k]&&(replace||!form.elements[k].value))form.elements[k].value=fields[k];
 $('#scanStatus').innerHTML=notice('Check the extracted fields. Complete any missing details before saving.','CircleCheck')
}
async function capture(file){
 const form=$('#jobForm');if(!form||!file)return;
 const progress=$('#scanStatus'), submit=form.querySelector('button[type=submit]');
 submit.disabled=true;$('#scanfile').disabled=true;
 try{
 progress.textContent='Loading English text recognition…';
 const t=await recognize(file,n=>progress.textContent=n?'Reading screenshot · '+n+'%':'Reading screenshot…');
 if(form!==$('#jobForm')||!modal.open)return;
 form.elements.description.value=t;form.elements.source.value='Screenshot';extract(t,true)
 }finally{submit.disabled=false;const f=form.querySelector('#scanfile');f.disabled=false;f.value=''}
}
function showImport(){
 dialog('Import job alerts',`<form id="batchForm" class="pad sheet"><p>Paste LinkedIn alert text with job links, or separate complete job posts with a line containing three dashes (---).</p>
 ${area('posts','Alert or job posts','',10,'required maxlength="170000" placeholder="Job title: DevOps Engineer\\nCompany: …"')}
 ${footer('Review jobs','FileSearch')}</form>`,true)
}
function reviewBatch(rows){
 jobBuffer=rows.map(normalizeJob).filter(j=>j.title&&!state.jobs.some(a=>duplicate(a,j))).filter((j,k,all)=>all.findIndex(a=>duplicate(a,j))===k);
 if(!jobBuffer.length){throw Error('No new jobs with a recognizable title. Check for duplicates or use Add job to enter a title.')}
 dialog('Review imported jobs',`<form class="pad sheet" id="batchCheck">${notice(jobBuffer.length+' new jobs. Skipped '+(rows.length-jobBuffer.length)+' duplicate or incomplete records.')}
 ${jobBuffer.map((j,i)=>`<label class="choice"><input type="checkbox" name="pick" checked value="${i}"><span><b>${esc(j.title)}</b><small>${esc([j.company,j.location,j.email].filter(Boolean).join(' · ')||'Details needed')}</small></span></label>`).join('')}
 ${footer('Import selected','Inbox')}</form>`)
}
function createJob(fields){
 const t=Date.now();return {...normalizeJob(fields),id:crypto.randomUUID(),created:t,updated:t,stage:'New',history:[{at:t,stage:'New'}],notes:'',due:''}
}
async function addRows(rows,silent=false){
 let first='',n=0;const originalSize=state.jobs.length;
 for(const row of rows){
  if(!row.title||state.jobs.some(a=>duplicate(a,row)))continue;
  if(state.jobs.length>=2000){state.jobs.splice(0,state.jobs.length-originalSize);throw Error('This workspace supports 2,000 jobs. Back up and remove old jobs before importing.')}
  const j=createJob(row);first=first||j.id;state.jobs.unshift(j);n++
 }
 if(n&&!silent)state.demo=false;
 if(n&&!silent)await persist();
 if(!silent){closeDialog();move('inbox',n===1?first:'');notify(n?n+' job'+(n===1?'':'s')+' added':'No new jobs to add')}
 return n
}
function more(){
 const j=current;
 dialog('Job options',`<div class="pad actionsMenu">${btn('edit','Edit job','Pencil')}${btn('activity','Change stage or follow-up','CalendarClock')}
 ${btn(j.stage==='Archived'?'restore':'archive',j.stage==='Archived'?'Restore to inbox':'Archive job',j.stage==='Archived'?'ArchiveRestore':'Archive')}
 ${btn('delete','Delete job','Trash2','danger')}</div>`)
}
function explain(){
 const s=matches.get(current.id);
 dialog('Match breakdown',`<div class="pad"><p>${s.value===null?'Upload your skills and add a description with identifiable tools to get a score.':'This measures fit with your profile. Hiring decisions depend on the employer.'}</p>
 ${s.value===null?'':`<div class="scores">${[['Skills found',s.skillPts,55],['Preferred role',s.rolePts,25],['Location',s.locPts,10],['Experience',s.expPts,10]].map(([k,v,n])=>`<div><span>${k}</span><progress value="${v}" max="${n}"></progress><b>${v} / ${n}</b></div>`).join('')}<div>Feedback adjustment<b>${s.adjustment>0?'+':''}${s.adjustment}</b></div><div>Total<b>${s.value} / 100</b></div></div>`}
 ${notice('Unknown location and years receive half credit. Skills include tools listed as optional. Check the full posting.')}
 </div>`)
}
function filterView(){
 dialog('Sort and filter',`<form class="pad sheet" id="filterForm">
 ${select('sort','Order by',['Best match','Newest','Last updated','Follow-up'],sort)}
 ${select('place','Location',['All locations',...new Set(pageJobs(page).map(j=>j.location).filter(Boolean))],place||'All locations')}
 ${select('filter','Show',page==='tracker'?['All','Follow-up due',...stagesInTracker]:['All','Top matches'],filter)}
 ${footer('Apply filters','SlidersHorizontal',btn('reset','Clear filters','','ghost'))}</form>`)
}

async function changed(redraw=true){
 if(!state.demo)await persist();if(redraw)render()
}
function readDraft(){
 const f=$('#draftForm');if(!f?.reportValidity())throw Error('Check the application fields.');
 const d=formVal(f);d.subject=trim(d.subject,240);d.email=d.email.trim();d.body=d.body.trim();
 if(!d.subject||!d.body)throw Error('Add your subject and message.');
 if(d.email&&!emailOk(d.email))throw Error('Use one application email from the employer. LinkedIn alert senders cannot receive applications.');
 return d
}
async function saveDraft(){
 const j=current,d=readDraft();
 j.draft=d;j.email=d.email;j.updated=Date.now();draftCache.delete(j.id);
 if(['Saved','New'].includes(j.stage))changeStage(j,'Draft');
 await changed(false);move('tracker',j.id);tab='Application';drawDetail();notify('Draft saved in Applications')
}
let review;
function reviewEmail(){
 const d=readDraft();
 if(state.demo||current.demo)throw Error('Use your personal workspace for real applications.');
 if(!emailOk(d.email))throw Error('Enter the recruiter’s address as listed in the original job post.');
 if(!resume||!emailOk(profile.email)||!profile.name)throw Error('Save your name, email and résumé PDF in My profile first.');
 review={...d,id:current.id};
 const online=desktop&&config.connected&&!current.draftRemote&&!current.applied;
 dialog('Review application',`<div class="pad sheet">
 <h3>${esc(current.title)} · ${esc(current.company||'Company not listed')}</h3>
 <dl><dt>From</dt><dd>${esc(profile.email)}</dd><dt>To</dt><dd>${esc(d.email)}</dd><dt>Subject</dt><dd>${esc(d.subject)}</dd></dl>
 <p class="pre msg">${esc(d.body)}</p><div class="filebar">${icon('Paperclip')}${esc(resume.name)} · ${Math.ceil(resume.size/1024)} KB</div>
 ${notice('Verify the address against the original post. An .eml file contains the PDF and opens in compatible mail clients. Nothing is sent automatically.','ShieldCheck')}
 ${online&&profile.email.toLowerCase()!==config.email?.toLowerCase()?notice('Your connected Gmail address differs from the profile email. Match them before creating a Gmail draft.','Info','warn'):''}
 <footer>${btn('eml','Download .eml','FileDown',online?'light':'primary')}
 ${online?btn('gmailDraft','Create Gmail draft','Mail','primary',profile.email.toLowerCase()!==config.email?.toLowerCase()?'disabled':''):''}</footer></div>`,true)
}
async function exportEmail(gmail){
 if(!review||state.demo||current.id!==review.id||!resume)throw Error('Please review your application again.');
 const d=review;
 if((await dbGet(db,'state'))?.rev!==activeVersion)throw Error('Another tab changed this workspace. Refresh and check the attachment again.');
 const raw=buildMail(d,profile,resume);
 if(gmail){
  if(current.draftRemote||current.applied)throw Error('Check Gmail for the existing application.');
  const response=await api('draft',{id:current.id,raw});
  current.draftRemote=String(response.id);
 }else download('Application-'+current.title.replace(/[^a-z0-9_-]/gi,'-')+'.eml',raw,'message/rfc822');
 review=null;closeDialog();await saveDraft();notify(gmail?'Draft created. Review and send it in Gmail.':'Email file prepared with PDF. No message sent.')
}
async function rewriteAI(){
 const form=$('#draftForm'),j=current;
 if(!config.model)throw Error('Choose an installed Ollama model in Automation first.');
 const value=form.elements.body.value;const d=readDraft();
 const r=await api('rewrite',{title:j.title,company:j.company,skills:matches.get(j.id).hits,body:d.body});
 if(current?.id!==j.id||form!==$('#draftForm')||form.elements.body.value!==value)return;
 form.elements.body.value=r.text;form.dispatchEvent(new Event('input'));notify('Review the local AI rewrite before using it.')
}
function exportCSV(){
 const js=state.jobs,ranking=learn(js),row=j=>[j.title,j.company,j.location,j.stage,score(j,state.profile,ranking).value,j.email,j.url,j.applied,j.due,j.notes,j.source,new Date(j.created).toISOString()];
 const table=[['Role','Company','Location','Stage','Match','Email','Link','Applied','Next follow-up','Notes','Source','Added'],...js.map(row)];
 download('Applydesk-jobs-'+dateString()+'.csv',csv(table),'text/csv;charset=utf-8')
}
function cleanedBackup(data){
 if(data?.schema!=='applydesk-1'||!Array.isArray(data.jobs)||data.jobs.length>2000||!data.profile)throw Error('Invalid Applydesk backup.');
 const restored=fresh();restored.demo=false;
 for(const [k,v] of Object.entries(defaults)){
  const val=data.profile[k]??v;
  if(typeof v==='number'){if(!Number.isFinite(+val)||val<0||val>180)throw Error('Invalid profile setting.');restored.profile[k]=+val}
  else restored.profile[k]=String(val).slice(0,3000)
 }
 const ids=new Set();
 for(const v of data.jobs){
  const j=createJob(v);
  if(!j.title||!/^[a-f0-9-]{36}$/.test(v.id)||ids.has(v.id)||!stages.includes(v.stage))throw Error('Invalid or repeated application in backup.');
  ids.add(v.id);j.id=v.id;j.stage=v.stage;j.vote=[1,-1].includes(v.vote)?v.vote:0;
  for(const k of ['created','updated'])if(Number.isFinite(v[k])&&v[k]>0&&v[k]<8e13)j[k]=v[k];
  for(const k of ['applied','due'])j[k]=/^\d{4}-\d\d-\d\d$/.test(v[k])?v[k]:'';
  j.notes=String(v.notes||'').slice(0,6000);
  j.history=(Array.isArray(v.history)?v.history:[]).filter(h=>stages.includes(h.stage)&&Number.isFinite(h.at)).slice(-60).map(h=>({stage:h.stage,at:h.at}));
  if(v.draft)j.draft={subject:trim(v.draft.subject,240),body:String(v.draft.body||'').slice(0,5000),email:trim(v.draft.email,254)};
  if(v.draftRemote)j.draftRemote=trim(v.draftRemote,180);
  restored.jobs.push(j)
 }
 return restored
}
async function fileEvent(e){
 const f=e.target.files?.[0];if(!f)return;
 if(e.target.id==='scanfile')await capture(f);
 if(e.target.id==='profileFile'){
  const form=$('#profileForm');$('#fileStatus').textContent='Reading PDF…';const b=form.querySelector('[type=submit]');b.disabled=true;
  try{
   const {file,text}=await readPDF(f);if($('#profileForm')!==form)return;
   const fields=parseProfile(text);pCache=formVal(form);
   for(const [k,v] of Object.entries(fields))if(v||['name','email','phone','skills'].includes(k))pCache[k]=v;
   if(resume){pCache.evidence='';pCache.examples=''}
   pendingFile=file;render();$('#fileStatus').innerHTML=notice(text.trim().length<40?'This looks like a scanned PDF. Enter your profile details manually.':'PDF ready. Check the extracted fields and save your profile.','FileText')
  }catch(err){if($('#profileForm')===form)$('#fileStatus').textContent='PDF not loaded. Use an unencrypted text PDF.';throw err}
  finally{b.disabled=false}
 }
 if(e.target.id==='restoreFile'){
  e.target.value='';if(f.size>25000000)throw Error('Backup exceeds 25 MB.');
  seenBackup=cleanedBackup(JSON.parse(await f.text()));
  confirmAction('Restore backup?','This replaces the personal workspace with '+seenBackup.jobs.length+' jobs and removes the current PDF. Add the matching PDF after restoring.','restoreNow','Restore','danger')
 }
}
async function submitForm(f){
 const row=formVal(f);
 switch(f.id){
 case 'jobForm':{
  if(row.email&&!emailOk(row.email))throw Error('Verify the employer address, or leave it empty.');
  if(row.url&&!safeUrl(row.url))throw Error('Only valid HTTPS job links are allowed.');
  const edit=f.dataset.edit==='yes',j=normalizeJob(row);
  if(!j.title)throw Error('Please enter a job title.');
  if((edit?jobs:state.jobs).some(a=>(!edit||a.id!==current.id)&&duplicate(a,j)))throw Error('This job already exists. Check the inbox, applications and archive.');
  if(edit){
    if(current.draft&&current.draft.email!==j.email)current.draft.email=j.email;
    Object.assign(current,j,{updated:Date.now()});draftCache.delete(current.id);closeDialog();await changed();notify('Job details updated. Recheck any existing draft.')
  }else await addRows([j]); break
 }
 case 'batchForm':reviewBatch(alertText(row.posts));break;
 case 'batchCheck':{
  const rows=new FormData(f).getAll('pick').map(i=>jobBuffer[Number(i)]);if(!rows.length)throw Error('Choose at least one job.');await addRows(rows);break
 }
 case 'filterForm':({filter,sort,place}=row);if(place==='All locations')place='';closeDialog();render();$('#joblist').scrollTop=0;break;
 case 'trackForm':{
  const j=current;if(row.applied&&['New','Saved','Draft'].includes(row.stage))throw Error('Choose an applied or later stage for an application date.');
  if(row.due&&row.applied&&row.due<row.applied)throw Error('Follow-up must be on or after application.');
  Object.assign(j,{applied:row.applied,due:row.due,notes:row.notes,updated:Date.now()});
  changeStage(j,row.stage,profile.follow);
  await changed(false);move(stagesInTracker.includes(j.stage)?'tracker':j.stage==='Archived'?'archived':'inbox',j.id);tab='Activity';drawDetail();notify('Application updated');break
 }
 case 'draftForm':await saveDraft();break;
 case 'profileForm':{
  if(!emailOk(row.email)||!trim(row.name)||!items(row.skills).length)throw Error('Enter your name, a valid email and your skills.');
  const usingDemo=state.demo;state.profile={...defaults,...row,years:+row.years,min:+row.min,follow:+row.follow};
  state.demo=false;if(pendingFile)resume=pendingFile;await persist(!!pendingFile);pendingFile=pCache=null;
  draftCache.clear();move('inbox');notify(usingDemo?'Profile ready. Add your first job.':'Profile saved and matches updated');break
 }
 case 'scheduleForm':config=await api('settings',{minutes:parseInt(row.minutes)||0});render();notify('Schedule saved');break;
 case 'modelForm':config=await api('settings',{model:row.model});render();notify('Local model preference saved');break;
 }
}
async function sync(manual=false){
 if(!desktop||bridgeBusy)return;
 bridgeBusy=true;
 try{
  const data=await api(manual?'sync':'queue');config=data.status;
  const seen=new Set(state.seen),freshRows=data.jobs.filter(j=>!seen.has(j.key));
  let n=0;
  if(freshRows.length){
   n=await addRows(freshRows,true);
   state.seen=[...new Set([...state.seen,...freshRows.map(j=>j.key)])].slice(-5000);
   if(manual)state.demo=false;
   await persist()
  }
  if(manual){state.demo=false;await persist();move('inbox');notify(n+' new alerts added. '+(config.warning||'Duplicates skipped.'))}
  else if(n){if(!modal.open&&['inbox','saved','tracker'].includes(page)&&tab==='Overview'&&!query)render();notify(n+' new jobs added to your personal inbox')}
 }finally{bridgeBusy=false}
}
function gotoTab(name){
 tab=name;if(modal.open)closeDialog();drawDetail();const div=$('.detail-scroll');if(div&&innerWidth<=760&&tab!=='Overview')div.scrollTop=$('.hero').clientHeight-45
}
async function act(a,b){
 const j=byId.get(b.dataset.id)||current;
 switch(a){
 case 'menu':menu=!menu;$('.sidebar').classList.toggle('shown',menu);if(menu){const v=document.createElement('button');v.className='veil';v.dataset.act='menu';v.ariaLabel='Close navigation';root.appendChild(v)}else $('.veil')?.remove();break;
 case 'dismiss':closeDialog();break;
 case 'home':move('inbox');break;
 case 'start':case 'profile':move('profile');break;
 case 'all':case 'top':filter=a==='top'?'Top matches':'All';render();$('#joblist').scrollTop=0;break;
 case 'filter':filterView();break;
 case 'reset':closeDialog();move(page);break;
 case 'view':if(selected!==j.id)tab='Overview';selected=j.id;mobileDetail=true;$('.shell').classList.add('showDetail');drawList();break;
 case 'back':mobileDetail=false;$('.shell').classList.remove('showDetail');break;
 case 'bookmark':changeStage(j,j.stage==='Saved'?'New':'Saved');if(page==='saved')mobileDetail=false;await changed();notify(j.stage==='Saved'?'Added to Saved jobs':'Removed from Saved jobs');break;
 case 'yes':case 'no':{const v=a==='yes'?1:-1;j.vote=j.vote===v?0:v;await changed();notify('Preference updated');break}
 case 'explain':explain();break;
 case 'add':editor();break;
 case 'edit':editor(j,true);break;
 case 'more':more();break;
 case 'import':showImport();break;
 case 'extract':extract($('#jobForm').elements.description.value);break;
 case 'activity':gotoTab('Activity');break;
 case 'application':gotoTab('Application');break;
 case 'rewrite':{
   const d=compose(j,profile,matches.get(j.id));draftCache.set(j.id,{...d,email:$('#draftForm').elements.email.value});drawDetail();break
 }
 case 'ollama':await rewriteAI();break;
 case 'copy':{
  const field=$('#draftForm').elements.body;
  try{await navigator.clipboard.writeText(field.value);notify('Message copied')}
  catch{field.focus();field.select();notify('Text selected. Use Copy to copy it.')}
  break;
 }
 case 'saveDraft':await saveDraft();break;
 case 'review':reviewEmail();break;
 case 'eml':case 'gmailDraft':await exportEmail(a==='gmailDraft');break;
 case 'archive':case 'restore':changeStage(j,a==='archive'?'Archived':'New');closeDialog();mobileDetail=false;await changed();notify(a==='archive'?'Job archived':'Job restored to inbox');break;
 case 'delete':confirmAction('Delete job?','This removes the job, private notes and local draft. Gmail is unchanged.','deleteNow','Delete job','danger');break;
 case 'deleteNow':jobs.splice(jobs.indexOf(j),1);closeDialog();draftCache.delete(j.id);mobileDetail=false;await changed();notify('Job deleted');break;
 case 'getPDF':{const file=pendingFile||resume;download(file.name,file.data,'application/pdf');break}
 case 'removePDF':confirmAction('Remove résumé?','Remove the stored PDF and any pending replacement. Profile fields and drafts are kept.','removeNow','Remove','danger');break;
 case 'removeNow':const prevForm=formVal($('#profileForm'));closeDialog();pCache=prevForm;pendingFile=null;resume=null;await persist(true);render();notify('PDF removed');break;
 case 'csv':if(page==='tracker'&&state.demo){confirmAction('Sample workspace','CSV export uses your own jobs. You can try this after adding a real job.','personal','Open my workspace');break}exportCSV();break;
 case 'backup':download('Applydesk-backup-'+dateString()+'.json',JSON.stringify({schema:'applydesk-1',profile:state.profile,jobs:state.jobs}),'application/json');break;
 case 'loadBackup':$('#restoreFile').click();break;
 case 'restoreNow':state=seenBackup;seenBackup=null;resume=null;draftCache.clear();closeDialog();await persist(true);move('inbox');notify('Backup restored. Upload your PDF again.');break;
 case 'personal':case 'demo':closeDialog();state.demo=a==='demo';await persist();move('inbox');break;
 case 'clear':confirmAction('Clear personal data?','Your local jobs, feedback, profile and PDF will be removed. Disconnect Gmail first to stop importing new jobs.','clearNow','Clear personal data','danger');break;
 case 'clearNow':if(config.connected)throw Error('Disconnect Gmail in Automation before clearing the workspace.');state=fresh();resume=null;draftCache.clear();closeDialog();await persist(true);move('inbox');notify('Browser workspace cleared');break;
 case 'sync':await sync(true);break;
 case 'connect':notify('Complete Google sign-in in the browser window.');config=await api('connect');state.demo=false;await persist();render();await sync(true);break;
 case 'disconnect':confirmAction('Disconnect Gmail?','This removes the local authorization and pending alert queue. Imported jobs and Gmail drafts are retained.','disconnectNow','Disconnect','danger');break;
 case 'disconnectNow':config=await api('disconnect');closeDialog();render();notify('Gmail disconnected');break;
 }
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-page],[data-act],[data-tab]');if(!b||b.disabled)return;
 const a=b.dataset.act;
 try{
  if(b.dataset.page){if(page==='profile'){pendingFile=null;pCache=null}move(b.dataset.page);return}
  if(b.dataset.tab){gotoTab(b.dataset.tab);return}
  const long=['connect','gmailDraft','ollama','sync','eml'].includes(a);const previous=b.innerHTML;
  if(long){b.disabled=true;b.textContent='Working…'}
  try{await act(a,b)}finally{if(long){b.disabled=false;b.innerHTML=previous}}
 }catch(err){error(err)}
});
document.addEventListener('submit',async e=>{e.preventDefault();const b=e.submitter;if(b)b.disabled=true;try{await submitForm(e.target)}catch(err){error(err)}finally{if(b)b.disabled=false}});
document.addEventListener('paste',e=>{if(e.target.name==='description'&&e.target.form?.id==='jobForm')setTimeout(()=>{if(e.target.form===$('#jobForm'))extract(e.target.value)},20)});
document.addEventListener('change',e=>{if(e.target.type==='file')fileEvent(e).catch(error)});
modal.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.open&&mobileDetail){mobileDetail=false;$('.shell')?.classList.remove('showDetail')}});
async function boot(){
 db=await dbOpen();state=await dbGet(db,'state')||fresh();activeVersion=state.rev||'';resume=await dbGet(db,'file');
 if(location.hostname==='127.0.0.1'&&location.port==='8765'){
  try{config=await api('status');desktop=config.edition==='applydesk'}catch{}
 }
 render();
 if(desktop){
  const poll=()=>{if(!document.hidden&&!modal.open)sync(false).catch(error)};
  if(config.connected)poll();
  setInterval(()=>{if(config.connected)poll()},60000);
  document.addEventListener('visibilitychange',()=>{if(config.connected)poll()})
 }
}
boot().catch(e=>{root.innerHTML='<div class="empty"><h2>Applydesk could not open</h2><p>'+esc(e.message)+'</p><p>Enable browser storage and reload.</p></div>'});

