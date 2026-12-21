// Applydesk. Shared, deterministic analysis, preference learning and draft preparation.
export const defaults = {
  name:'', email:'', phone:'', role:'DevOps Engineer', years:3,
  targets:'DevOps, Cloud Engineer, Site Reliability, Platform Engineer, AWS Engineer, Linux Administrator, SRE',
  locations:'Noida, Delhi, NCR, Gurugram, Gurgaon, Remote', min:70, skills:'', evidence:'', examples:'',
  template:'', follow:7
};
export const stages=['New','Saved','Draft','Applied','Interview','Offer','Closed','Archived'];
export const stagesInTracker=stages.slice(2,7);
export const trim=(s,max=350)=>String(s??'').replace(/[\u0000-\u001F\u007F]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
export const norm=x=>trim(x,40000).toLowerCase().replace(/[^a-z0-9+#.]+/g,' ').trim();
export const items=s=>[...new Set(String(s||'').split(/[,;\n]/).map(x=>trim(x,100)).filter(Boolean))];
export const emailOk=x=>/^[a-z0-9][a-z0-9._%+\-]{0,63}@[a-z0-9](?:[a-z0-9.-]{0,185}[a-z0-9])?\.[a-z]{2,32}$/i.test(x)&&!x.includes('..')&&!/^(?:no-?reply|donotreply|mailer-daemon)@|@(?:[\w-]+\.)*(?:linkedin\.com|example\.(?:com|net|org)|[\w-]+\.(?:test|invalid|example))$/i.test(x);
export function safeUrl(x) {
  if(!x || x.length>2048)return '';
  try { const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}
}
const skillMap={
 AWS:'aws|amazon web services',Azure:'azure',GCP:'gcp|google cloud(?: platform)?',Docker:'docker',Kubernetes:'kubernetes|k8s|eks|gke|aks',
 Terraform:'terraform',Ansible:'ansible',Jenkins:'jenkins','CI/CD':'ci\\s*[/&-]\\s*cd|cicd|continuous integration|continuous delivery|continuous deployment',
 Linux:'linux|rhel|ubuntu|red hat|debian|centos',Git:'git|github|gitlab|bitbucket',Bash:'bash|shell(?: scripting)?|sh scripts?',
 Python:'python[23]?', 'GitHub Actions':'github actions','GitLab CI':'gitlab ci','Azure DevOps':'azure devops',
 Helm:'helm',GitOps:'gitops',ArgoCD:'argo ?cd',Prometheus:'prometheus',Grafana:'grafana',Zabbix:'zabbix',CloudWatch:'cloudwatch',
 PostgreSQL:'postgres(?:ql)?|pgpool(?:-ii)?',Redis:'redis',MySQL:'mysql|mariadb',MongoDB:'mongo(?:db)?',SQL:'sql',
 EKS:'eks',EC2:'ec2',S3:'s3',IAM:'iam',VPC:'vpc',RDS:'rds',Lambda:'lambda',CloudFormation:'cloudformation',
 'Windows Server':'windows server',PowerShell:'powershell',Nginx:'nginx',ELK:'elk(?: stack)?|elastic(?:search)?|kibana|logstash',
 Vault:'hashicorp vault|vault',SonarQube:'sonarqube',Maven:'maven',Nexus:'nexus',Java:'java',Go:'golang|go programming',
 'Node.js':'node[. ]?js',JavaScript:'javascript',TypeScript:'typescript',React:'react(?:js|\\.js)?',Rust:'rust',Kafka:'kafka',
 'C#':'c#','C++':'c\\+\\+',SAP:'sap',Oracle:'oracle',Datadog:'datadog',Splunk:'splunk',Jira:'jira',VMware:'vmware',
 OpenShift:'openshift',Puppet:'puppet',Chef:'chef',Selenium:'selenium',SSL:'ssl|tls|x\\.509',DNS:'dns','TCP/IP':'tcp(?:/ip)?',
 Networking:'networking|vlan|routing',Wazuh:'wazuh',Monitoring:'monitoring|observability|metrics',Automation:'automation|automated|automate|scripting',
 'Infrastructure as code':'infrastructure as code|iac',SRE:'sre|site reliability',DevSecOps:'devsecops',Airflow:'airflow',
 'Machine learning':'machine learning|mlops',Spark:'apache spark|pyspark',Tableau:'tableau', 'Power BI':'power bi',Salesforce:'salesforce'
};
const skillPatterns=Object.entries(skillMap).map(([key,pattern])=>[key,new RegExp('(?:^|[^a-z0-9])(?:'+pattern+')(?![a-z0-9])','i')]);
export const skillsIn=text=>skillPatterns.filter(([,re])=>re.test(text)).map(([key])=>key);
const tokens=text=>[...new Set(norm(text).split(/\s+/).filter(t=>t.length>1&&!/^(and|for|the|of|with|job|in|to|is|are|we|you|on|as|our|an|at|from|or|have|will|this|by|your|that|you|skills|experience|engineer|years|team|new|role|work|using|can|should|apply|applications|hiring|looking|must|such|be)$/.test(t)).slice(0,180))];
// Bernoulli naive Bayes over explicitly rated jobs, with Laplace smoothing.
// Unrated jobs never train the model. Shrink the effect for very small samples.
const features=j=>tokens([j.title,j.location,...skillsIn(j.description)].join(' '));
export function learn(jobs){
  const pos=jobs.filter(j=>j.vote===1), neg=jobs.filter(j=>j.vote===-1);
  const counts=rows=>{const f=new Map();for(const j of rows)for(const w of features(j))f.set(w,(f.get(w)||0)+1);return f};
  const P=counts(pos),N=counts(neg), n=Math.min(pos.length,neg.length);
  const weights=new Map();let baseline=0;
  for(const w of new Set([...P.keys(),...N.keys()])){
    const p=((P.get(w)||0)+1)/(pos.length+2),q=((N.get(w)||0)+1)/(neg.length+2);
    baseline+=Math.log((1-p)/(1-q)); weights.set(w,Math.log((p*(1-q))/(q*(1-p))));
  }
  return {yes:pos.length,no:neg.length,effect(j){
    if(!n)return 0;
    const logOdds=features(j).reduce((s,w)=>s+(weights.get(w)||0),baseline);
    return Math.round(10*Math.tanh(logOdds/3)*Math.min(n/3,1))
  }}
}
function matchLocation(loc,profile){
  if(!loc||!items(profile.locations).length)return null;
  return items(profile.locations).some(v=>(' '+norm(loc)+' ').includes(' '+norm(v)+' '));
}
export function score(j,p,model){
  const all=j.title+' '+j.description, text=norm(all), want=skillsIn(all), have=new Set(items(p.skills).map(norm));
  for(const s of items(p.skills))if(!skillMap[s]&&(' '+text+' ').includes(' '+norm(s)+' ')&&!want.includes(s))want.push(s);
  const hits=want.filter(x=>have.has(norm(x))),gaps=want.filter(x=>!have.has(norm(x)));
  const title=norm(j.title), ts=items(p.targets).map(norm).filter(Boolean);
  const exact=ts.some(t=>(' '+title+' ').includes(' '+t+' ')), words=tokens(title);
  const partial=ts.some(t=>tokens(t).some(k=>words.includes(k)));
  const loc=matchLocation(j.location,p);
  const exp=all.match(/\b(\d{1,2})(?:\s*[-–to]+\s*\d+)?\s*\+?\s*(?:yrs?|years?)\b/i);
  const minimum=exp?Number(exp[1]):null;const experience=minimum===null?null:minimum<=Number(p.years);
  const hasResume=have.size>0;
  const skillPts=want.length&&hasResume?Math.round(hits.length/want.length*55):0;
  const rolePts=!j.title||!ts.length?12:exact?25:partial?14:0;
  const locPts=loc===null?5:loc?10:0,expPts=experience===null?5:experience?10:Math.max(0,10-(minimum-Number(p.years))*4);
  const adjustment=model?.effect(j)||0;
  const value=hasResume&&want.length&&j.description?.trim().length>=24?Math.max(0,Math.min(100,skillPts+rolePts+locPts+expPts+adjustment)):null;
  return {value,hits,gaps,want,loc,experience,minimum,adjustment,exact,rolePts,skillPts,locPts,expPts}
}
export function infer(text){
  const t=String(text||'').replace(/\r/g,'').slice(0,35000), lines=t.split('\n').map(s=>trim(s)).filter(Boolean);
  const field=re=>trim(lines.find(l=>re.test(l))?.replace(re,'')||'',155);
  const roleRx=/(?:dev\s?ops|platform|cloud|software|data|network|infrastructure|site reliability|linux|cyber ?security|backend|frontend|qa|aws|system[s]?|database|support|full.stack|security|automation|machine learning|kubernetes|azure|sre|web|release|build|product|project)(?:\s+[\w/+#.-]+){0,3}?\s+(?:developer intern|engineer(?:\s+(?:intern|ii|iii|i|l[1-3]))?|developer|administrator|consultant|architect|specialist|analyst|lead|manager|trainee|intern|sre)/i;
  const subject=t.match(/(?:looking for\s+(?:an? )?(?:motivated |experienced |skilled )?|hiring\s+(?:an? )?)((?:senior |junior )?[\w /#.+-]{2,60}?(?:engineer|intern|developer|administrator|architect|specialist))\b/i);
  const initial=lines.find(l=>l.length<85&&roleRx.test(l)&&!/my network|similar jobs|looking for|responsib|search|we are|alerts|your|we're|hiring|qualific|apply now/i.test(l));
  const title=field(/^(?:job title|job role|role|position|title)\s*[:\-–]\s*/i)||trim(subject?.[1])||initial?.split(/\s+[|•@]\s+|\s+at\s+|\s+[–-]\s+/i)[0]||t.match(roleRx)?.[0]||'';
  const rawMail=[...new Set((t.match(/[a-z0-9][\w%+.-]{0,63}@[a-z0-9][a-z0-9.-]*\.[a-z]{2,32}\b/gi)||[]).filter(emailOk))];
  const loc=field(/^(?:job )?location\s*[:\-–]\s*/i)||t.match(/\b(?:Noida|Gurugram|Gurgaon|New Delhi|Delhi(?: NCR)?|Faridabad|Ghaziabad|Bengaluru|Bangalore|Pune|Hyderabad|Mumbai|Chennai|Kolkata|Jaipur|Remote)\b/i)?.[0]||'';
  const company=field(/^(?:company(?: name)?|employer|organisation|organization)\s*[:\-–]\s*/i)||trim(initial?.split(/\s+(?:at|@)\s+/i)?.[1]?.split(/[|•]/)[0]);
  const url=safeUrl(t.match(/https:\/\/[^\s<>"']+/i)?.[0]?.replace(/[).,]+$/,''));
  return {title:trim(title,140),company,email:rawMail.length===1?rawMail[0]:'',location:loc,url,description:t.trim()};
}
export function parseProfile(text){
  const lines=text.split(/\r?\n/).map(x=>trim(x)).filter(Boolean);
  const email=text.match(/[a-z0-9][\w.%+\-]*@[\w.-]+\.[a-z]{2,32}\b/i)?.[0]||'';
  const phone=text.match(/(?:\+91[ -]?)?[6-9]\d{4}[ -]?\d{5}\b/)?.[0]||'';
  let name=lines.find(l=>/^[\p{L}' .-]{4,54}$/u.test(l)&&l.includes(' ')&&!/(?:resum[eé]|profile|curriculum vitae|engineer|developer|summary)/i.test(l))||'';
  if(name&&name.toUpperCase()===name)name=name.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
  const role=lines.find(l=>/engineer|developer|administrator|consultant|analyst|architect|specialist/i.test(l)&&l.length<135)?.split(/[|,–]/)[0]?.trim()||'';
  const years=text.match(/\b([0-9]{1,2})\+?\s*(?:years|yrs)\b/i)?.[1];
  return {name,email,phone,role,years,skills:skillsIn(text).join(', ')}
}
export function canonicalUrl(link){
  const url=safeUrl(link);if(!url)return '';
  const u=new URL(url);
  if(/(^|\.)linkedin\.com$/i.test(u.hostname)){
    const id=u.pathname.match(/\/jobs\/view\/(?:[^/?]*-)?(\d+)/)?.[1]||u.searchParams.get('currentJobId');
    if(id&&/^\d+$/.test(id))return 'linkedin:'+id;
  }
  for(const k of [...u.searchParams.keys()])if(/^(utm_|ref$|trk$|trackingid$|source$|refid$)/i.test(k))u.searchParams.delete(k);
  u.hash='';u.searchParams.sort();return u.href.replace(/\/$/,'')
}
export function duplicate(a,b){
  const link=canonicalUrl(a.url),alt=canonicalUrl(b.url);
  if(link&&alt)return link===alt;
  const co=norm(a.company),c2=norm(b.company),same=norm(a.title)===norm(b.title);
  if(!same)return false;
  if(a.description&&norm(a.description)===norm(b.description)&&(!co||!c2||co===c2))return true;
  const common=co&&c2?co===c2:a.email&&norm(a.email)===norm(b.email);
  return !!common&&(!a.location||!b.location||norm(a.location)===norm(b.location))
}
export function normalizeJob(j){
  return {title:trim(j.title,140),company:trim(j.company,140),location:trim(j.location,140),email:trim(j.email,255),url:safeUrl(String(j.url??'')),description:String(j.description||'').slice(0,35000).trim(),source:trim(j.source,60)||'Manual'}
}
const joinWords=xs=>xs.length<3?xs.join(' and '):xs.slice(0,-1).join(', ')+', and '+xs.at(-1);
// Rank user-approved lines by BM25 so each application can cite a relevant example.
export function bestEvidence(j, examples){
  const lines=String(examples||'').split(/\n/).map(t=>trim(t,420)).filter(Boolean).slice(0,15);
  if(!lines.length)return '';
  const terms=t=>[...tokens(t),...skillsIn(t).map(w=>'skill:'+w)];
  const docs=lines.map(terms),query=terms(j.title+' '+j.description);
  const mean=docs.reduce((n,d)=>n+d.length,0)/docs.length||1;
  let high=0,best='';
  for(let i=0;i<docs.length;i++){
    let points=0;
    for(const term of query){
      if(!docs[i].includes(term))continue;
      const seen=docs.filter(d=>d.includes(term)).length;
      const idf=Math.log(1+(docs.length-seen+.5)/(seen+.5));
      points+=idf*2.2/(1+1.2*(.25+.75*docs[i].length/mean))
    }
    if(points>high){high=points;best=lines[i]}
  }
  return best
}
export function compose(j,p,s=score(j,p)){
  const best=['Jenkins','GitHub Actions','Docker','Kubernetes','AWS','Linux','Azure','GCP','Ansible','Terraform','Python','Bash','Git','Monitoring','CI/CD'];
  const selected=[...best.filter(x=>s.hits.includes(x)),...s.hits.filter(x=>!best.includes(x))].slice(0,4);
  const task=s.hits.includes('CI/CD')?'reliable release pipelines':s.hits.includes('Monitoring')?'infrastructure monitoring':s.hits.includes('Kubernetes')?'running containerized workloads':s.hits.includes('AWS')?'cloud operations':'the work your team is doing';
  const detail=bestEvidence(j,p.examples)||p.evidence?.trim()||(selected.length?'My experience includes '+joinWords(selected)+'.':'');
  const body=['Hi Hiring Team,',('I’m applying for the '+j.title+' role'+(j.company?' at '+j.company:'')+'. '+detail).trim(),
    'I’m particularly interested in '+task+'. I’ve attached my résumé and would welcome a chance to discuss the role.',
    'Best regards,\n'+[p.name,p.phone].filter(Boolean).join('\n')].join('\n\n');
  return {subject:trim(['Application for '+j.title,p.name].filter(Boolean).join(' – '),240),body}
}
export function dateString(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function nextDate(days){const d=new Date();d.setDate(d.getDate()+Number(days));return dateString(d)}
export function changeStage(j,stage,follow=7){
  if(!stages.includes(stage))throw Error('Unknown application stage');
  if(j.stage!==stage){j.history=[...(j.history||[]),{at:Date.now(),stage}].slice(-60);j.stage=stage;j.updated=Date.now()}
  if(stage==='Applied'&&!j.applied){j.applied=dateString();j.due=j.due||nextDate(follow)}
  if(['Closed','Archived','Offer'].includes(stage))j.due='';
}
export function csv(records){
  const quote=v=>{let t=String(v??'');if(/^\s*[=+\-@]/.test(t)||/^[\t\r\n]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'};
  return '\uFEFF'+records.map(row=>row.map(quote).join(',')).join('\r\n')
}
export function encode64(bytes){
  let encoded='';for(let x=0;x<bytes.length;x+=24576)encoded+=btoa(String.fromCharCode(...bytes.subarray(x,x+24576)));return encoded;
}
export function buildMail(d,p,file){
  if(!emailOk(d.email)||!emailOk(p.email)||!file?.data||!trim(d.subject)||!d.body.trim())throw Error('Check sender, recipient, subject, message and PDF.');
  const mimeBoundary='applydesk_'+crypto.randomUUID().replaceAll('-','');
  const subject=trim(d.subject,240).match(/.{1,14}/gu).map(x=>'=?UTF-8?B?'+encode64(new TextEncoder().encode(x))+'?=').join('\r\n ');
  const wrap=s=>s.match(/.{1,76}/g).join('\r\n');
  const filename=file.name.replace(/[^a-z0-9._ -]/gi,'_').slice(0,85).replace(/\.pdf$/i,'')+'.pdf';
  return ['X-Unsent: 1','From: '+p.email,'To: '+d.email,'Subject: '+subject,'MIME-Version: 1','Content-Type: multipart/mixed; boundary="'+mimeBoundary+'"','','--'+mimeBoundary,
    'Content-Type: text/plain; charset="utf-8"','Content-Transfer-Encoding: base64','',wrap(encode64(new TextEncoder().encode(d.body.replace(/\r?\n/g,'\r\n')))),
    '--'+mimeBoundary,'Content-Type: application/pdf; name="'+filename+'"','Content-Transfer-Encoding: base64','Content-Disposition: attachment; filename="'+filename+'"','',
    wrap(encode64(new Uint8Array(file.data))),'--'+mimeBoundary+'--',''].join('\r\n')
}

