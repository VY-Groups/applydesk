import test from 'node:test';
import assert from 'node:assert/strict';
import {infer,score,learn,canonicalUrl,duplicate,parseProfile,changeStage,compose,csv,buildMail,emailOk,safeUrl,skillsIn} from '../dist/engine.mjs';
import {alertText} from '../dist/files.mjs';
import {samples,sampleProfile} from '../dist/demo.mjs';

test('a screenshot header must not replace the actual posting',()=>{
 const p=infer('DevOps Developer Intern in my network\nWe are looking for a motivated DevOps Intern who is\neager to learn.\nSend your resume to: work@firm.co.in\nDevOps Engineer, India');
 assert.equal(p.title,'DevOps Intern');assert.equal(p.email,'work@firm.co.in');assert.equal(p.company,'')
});
test('multiple potential addresses leave recipient blank',()=>{
 assert.equal(infer('jobs@firm.in or hr@firm.co.in').email,'');
 assert.equal(infer('From: jobs-noreply@linkedin.com').email,'')
});
test('untrusted schemes, multiple addresses and line breaks rejected',()=>{
 for(const s of ['file:///bad','javascript:void(0)','data:,bad','https://user@domain.in'])assert.equal(safeUrl(s),'');
 for(const s of ['a@a.in\nCc: x@y.in','jobs@linkedin.com','a@a.in, b@b.in','no-reply@a.in','a@example.org'])assert.equal(emailOk(s),false)
});
test('skills and aliases match at token boundaries',()=>{
 const s=skillsIn('AWS, K8s and CI / CD. JavaScript and Bash scripting, PostgreSQL 16.');
 assert.ok(s.includes('Kubernetes')&&s.includes('AWS')&&s.includes('CI/CD'));assert.ok(!s.includes('Java'))
});
test('extract a name, role and experience from PDF text',()=>{
 const p=parseProfile('FIRST LAST\nDevOps Engineer | Linux\nFirst.Last@company.in\n3+ years of deployments on AWS with EKS.');
 assert.equal(p.name,'First Last');assert.equal(p.years,'3');assert.ok(p.skills.includes('Kubernetes'))
});
test('multiple tracking URLs converge on a stable job ID',()=>{
 assert.equal(canonicalUrl('https://in.linkedin.com/jobs/view/example-devops-12345678?trk=k'),'linkedin:12345678');
 assert.ok(duplicate({url:'https://linkedin.com/jobs/view/12345678/'},{url:'https://www.linkedin.com/jobs/view/12345678?trk=a'}));
 assert.ok(!duplicate({url:'https://jobs.site/a?role=1'},{url:'https://jobs.site/a?role=2'}))
});
test('company and role deduplication respects location',()=>{
 const a={title:'DevOps',company:'Example',location:'Noida'};
 assert.ok(duplicate(a,{...a,title:' DEVOPS '}));assert.ok(!duplicate(a,{...a,location:'Delhi'}))
});
test('match breakdown and no percent on incomplete evidence',()=>{
 const j=samples()[0];const r=score(j,sampleProfile);assert.equal(r.value,95);
 assert.deepEqual(r.gaps,['ArgoCD']);
 assert.equal(score({...j,description:''},sampleProfile).value,null);
 assert.equal(score(j,{...sampleProfile,skills:''}).value,null)
});
test('trainable preferences require both feedback classes',()=>{
 const good={title:'DevOps',location:'Noida',description:'AWS Linux',vote:1};
 const bad={title:'Mobile',location:'Pune',description:'Java',vote:-1};
 assert.equal(learn([good]).effect(good),0);
 const m=learn([good,bad]);assert.ok(m.effect(good)>0&&m.effect(bad)<0)
});
test('pasted alerts handle LinkedIn URLs and full job text',()=>{
 const [j]=alertText('DevOps Engineer\nOrbit Labs · Noida\nhttps://www.linkedin.com/comm/jobs/view/1286544/?trackingId=1');
 assert.equal(j.location,'Noida');assert.equal(j.title,'DevOps Engineer');assert.equal(j.url,'https://www.linkedin.com/jobs/view/1286544/');
 assert.equal(alertText('Role: A\n---\nRole: B').length,2)
});
test('manual tracking keeps history and adds a follow-up',()=>{
 const j=samples()[0];changeStage(j,'Applied',5);assert.ok(j.due>j.applied);changeStage(j,'Interview');assert.equal(j.history.length,3);changeStage(j,'Closed');assert.equal(j.due,'')
});
test('draft lists evidence from the intersection only',()=>{
 const d=compose(samples()[0],{...sampleProfile,evidence:''});assert.ok(d.body.includes('Jenkins')&&!d.body.includes('ArgoCD'))
});
test('email has exactly one PDF and safe headers',()=>{
 const data=new TextEncoder().encode('%PDF-1.4\n1234').buffer;
 const raw=buildMail({subject:'Hello\nBcc: test',body:'Résumé',email:'hr@team.in'},{email:'test@me.in'},{name:'test"\nOther.pdf',data});
 assert.ok(raw.startsWith('X-Unsent: 1'));assert.equal(raw.match(/Content-Type: application\/pdf/g).length,1);
 assert.ok(!raw.includes('\nBcc:')&&raw.includes(btoa('%PDF-1.4\n1234')))
});
test('CSV neutralizes cells interpretable as spreadsheet formulas',()=>{
 const data=csv([['=2+2','hello, "there"','+909090']]);assert.ok(data.includes("'=2+2")&&data.includes("'+" )&&data.includes('""there""'))
});


test('selects a supported example by textual relevance',()=>{
 const p={...sampleProfile,examples:'I ran a PostgreSQL cluster.\nI built Jenkins pipelines for AWS deployments.'};
 assert.match(compose(samples()[0],p).body,/I built Jenkins/);
 assert.match(compose({title:'DBA',description:'Maintain PostgreSQL databases'},p).body,/I ran a PostgreSQL/);
 assert.ok(!compose({title:'UI',description:'Design mobile apps'},p).body.includes('PostgreSQL'))
});
