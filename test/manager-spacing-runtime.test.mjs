import { MOBILE_MANAGER_DASHBOARD_PARITY_POLICY } from "../scripts/manager-spacing-runtime.mjs";
import { MOBILE_MANAGER_IMPORT_POLICY } from '../scripts/manager-spacing-runtime.mjs';
import { SCHEDULER_PUBLISH_SPACING_POLICY } from '../scripts/manager-spacing-runtime.mjs';
import { MOBILE_MANAGER_COACH_POLICY } from '../scripts/manager-spacing-runtime.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {POLICY,PARITY_POLICY,SERVICE_TOTALS_POLICY,PEOPLE_SERVICE_POLICY,DUET_STORE_CARD_POLICY,ROOMS_HINT_POLICY,DUET_COPY_POLICY,PEOPLE_SCHEDULER_COPY_POLICY,STORE_HERO_LAYOUT_POLICY,MANAGER_PAGES_POLICY,STORE_ROOM_VISIBILITY_POLICY,MOTION_KIT_POLICY,MONTH_END_RECAP_COPY_POLICY,SAGE_FONT_PAIR_POLICY,HERO_FRESHNESS_POLICY,MONTH_END_RECAP_PRINT_POLICY,MOBILE_DAILY_REPORT_POLICY,MOBILE_DAILY_SUMMARY_POLICY,MOBILE_DAILY_ROWS_POLICY,MOBILE_MANAGER_ROOMS_POLICY,MOBILE_MANAGER_ROOMS_PARITY_POLICY,MOBILE_MANAGER_PILL_DOCK_POLICY,MOBILE_MANAGER_ASSOCIATE_CARD_POLICY,MOBILE_MANAGER_DASHBOARD_HERO_POLICY,MOBILE_MANAGER_PEOPLE_POLICY,MOBILE_MANAGER_TARGETS_POLICY,policyForPullRequest,validateEvent,runtimeFor,verifyRouted,sealBuild,verifyBuild,verifyServedBuild} from '../scripts/manager-spacing-runtime.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
function fixture(extra=false,withSnapshot=false){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spacing-route-')),definition=path.join(dir,'definition');fs.mkdirSync(definition);
 const git=(...args)=>execFileSync('git',['-C',definition,...args],{encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
 const write=(name,value)=>{const f=path.join(definition,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,value);};
 git('init','-q');git('config','user.name','Spacing test');git('config','user.email','spacing@example.invalid');
 write('.gitignore','node_modules\ndist\n.env.local\n');write('package.json','{"dependencies":{},"devDependencies":{}}');write('package-lock.json','{"packages":{}}');write('src/Manager.jsx','historical');
 for(const name of ['scripts/scheduler-current-runtime/verify.mjs','scripts/scheduler-current-runtime/manifest.json','scripts/scheduler-current-runtime/main-579727d.manifest.json','test/scheduler-current-runtime.test.mjs'])write(name,'frozen '+name);
 const manifest=sha('historical')+'  src/Manager.jsx\n';write(POLICY.manifest.path,manifest);git('add','.');git('commit','-qm','base');
 const priorBase={commit:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}')};
 if(withSnapshot){write('vercel.json','{"syntheticBase":"current"}\n');git('add','.');git('commit','-qm','current base');}
 const base={commit:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}')};
 write('src/Manager.jsx','current');write('src/hero.css','hero');git('add','.');git('commit','-qm','source');
 const current={commit:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}')};
 for(const file of POLICY.qualification)write(file,'reviewed '+file);if(extra)write('src/unreviewed.jsx','unreviewed');git('add','.');git('commit','-qm','definition');const head=git('rev-parse','HEAD');
 const merge=git('commit-tree',git('rev-parse','HEAD^{tree}'),'-p',base.commit,'-p',head,'-m','synthetic event');
 const currentRoot=path.join(dir,'current'),historicalRoot=path.join(dir,'historical'),eventRoot=path.join(dir,'event');
 for(const [root,commit]of [[currentRoot,current.commit],[historicalRoot,priorBase.commit],[eventRoot,merge]])git('worktree','add','--quiet','--detach',root,commit);
 const policy={...POLICY,base,current,historical:priorBase,eventBaseSnapshot:withSnapshot?priorBase:undefined,manifest:{path:POLICY.manifest.path,sha256:sha(manifest)}};
 const event={repository:{full_name:POLICY.repository},number:521,pull_request:{head:{repo:{full_name:POLICY.repository},ref:POLICY.branch,sha:head},base:{repo:{full_name:POLICY.repository},ref:'main',sha:base.commit}}};
 const env={GITHUB_EVENT_NAME:'pull_request',GITHUB_REPOSITORY:POLICY.repository,GITHUB_REF:'refs/pull/521/merge',GITHUB_SHA:merge,VITE_SUPABASE_URL:'http://127.0.0.1:5433',VITE_SUPABASE_ANON_KEY:'mock-anon-key',VITE_SCHEDULER_CALENDAR:'0',VITE_SCHEDULER_DRAFT_LOCAL:'0',VITE_SCHEDULER_DRAFT_PILOT:'0',SCHEDULER_DRAFT_PILOT_ENABLED:'0'};
 return{dir,git,definition,currentRoot,historicalRoot,eventRoot,policy,event,env,head,run(name='current',changes={}){return verifyRouted({runtimeRoot:name==='current'?currentRoot:historicalRoot,definitionRoot:definition,eventRoot,event,env,caseName:name,...changes},policy);},close(){fs.rmSync(dir,{recursive:true,force:true});}};
}
test('separate historical and current checkouts qualify exact immutable runtime bytes',()=>{const f=fixture();try{const old=f.run('historical'),current=f.run();assert.equal(old.runtimeCommit,f.policy.historical.commit);assert.equal(current.runtimeCommit,f.policy.current.commit);assert.notEqual(old.runtimeTree,current.runtimeTree);assert.equal(old.caseName,'historical-search');assert.equal(current.caseName,'current-hero');assert.equal(current.definitionCommit,f.head);}finally{f.close();}});
test('routing rejects unknown cases and cross-wired checkout sources',()=>{const f=fixture();try{assert.throws(()=>runtimeFor('legacy'),/explicit runtime/);assert.throws(()=>f.run('historical',{runtimeRoot:f.currentRoot}),/served runtime commit/);assert.throws(()=>f.run('current',{runtimeRoot:f.historicalRoot}),/served runtime commit/);}finally{f.close();}});
test('event admission keeps the exact repository, branch, base and OFF gates',()=>{const f=fixture();try{
 for(const [name,mutate]of [
  ['event type',(e,v)=>v.GITHUB_EVENT_NAME='push'],['repository',(e,v)=>v.GITHUB_REPOSITORY='other/repo'],['event repo',e=>e.repository.full_name='other/repo'],['PR',e=>e.number=512],
  ['fork head',e=>e.pull_request.head.repo.full_name='other/repo'],['fork base',e=>e.pull_request.base.repo.full_name='other/repo'],['head branch',e=>e.pull_request.head.ref='main'],['base branch',e=>e.pull_request.base.ref='other'],['base commit',e=>e.pull_request.base.sha='f'.repeat(40)],['head identity',e=>e.pull_request.head.sha='short'],
  ['calendar gate',(e,v)=>v.VITE_SCHEDULER_CALENDAR='1'],['local save',(e,v)=>v.VITE_SCHEDULER_DRAFT_LOCAL='1'],['pilot save',(e,v)=>v.VITE_SCHEDULER_DRAFT_PILOT='1'],['server pilot',(e,v)=>v.SCHEDULER_DRAFT_PILOT_ENABLED='1'],['real service',(e,v)=>v.VITE_SUPABASE_URL='https://example.invalid'],['real key',(e,v)=>v.VITE_SUPABASE_ANON_KEY='different'],
 ]){const e=structuredClone(f.event),v={...f.env};mutate(e,v);assert.throws(()=>validateEvent(e,v,f.policy),name);}
 }finally{f.close();}});
test('a qualification head cannot smuggle in any application change',()=>{const f=fixture(true);try{assert.throws(()=>f.run(),/qualification changes only/);}finally{f.close();}});
test('definition and event identities do not substitute arbitrary current trees',()=>{const f=fixture();try{
 assert.throws(()=>f.run('current',{env:{...f.env,GITHUB_SHA:'f'.repeat(40)}}),/actual event checkout/);
 assert.throws(()=>f.run('current',{env:{...f.env,GITHUB_REF:'refs/heads/main'}}),/merge event ref/);
 const wrong=structuredClone(f.policy);wrong.current.tree='f'.repeat(40);assert.throws(()=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event:f.event,env:f.env,caseName:'current'},wrong),/immutable hero source tree/);
 const changed=structuredClone(f.event);changed.pull_request.head.sha='f'.repeat(40);assert.throws(()=>f.run('current',{event:changed}),/definition checkout/);
 }finally{f.close();}});
test('changed, extra, missing and linked consumed inputs are refused',()=>{const f=fixture();try{
 const p=path.join(f.currentRoot,'src/Manager.jsx'),original=fs.readFileSync(p);
 fs.writeFileSync(p,'tampered');assert.throws(()=>f.run(),/input (size|hash)/);fs.writeFileSync(p,original);
 const extra=path.join(f.currentRoot,'src/extra.jsx');fs.writeFileSync(extra,'extra');assert.throws(()=>f.run(),/complete consumed source inventory/);fs.unlinkSync(extra);
 fs.unlinkSync(p);assert.throws(()=>f.run(),/complete consumed source inventory/);fs.writeFileSync(p,original);
 fs.unlinkSync(p);fs.symlinkSync(path.join(f.definition,'src/Manager.jsx'),p);assert.throws(()=>f.run(),/source symlink/);fs.unlinkSync(p);fs.writeFileSync(p,original);
 }finally{f.close();}});
test('ignored build configuration cannot change services or override flags',()=>{const f=fixture();try{
 const p=path.join(f.currentRoot,'.env.local');fs.writeFileSync(p,'VITE_SUPABASE_URL=https://example.invalid\n');assert.throws(()=>f.run(),/existing synthetic build fixture/);fs.unlinkSync(p);
 const other=path.join(f.currentRoot,'.env.production');fs.writeFileSync(other,'VITE_SCHEDULER_CALENDAR=1');assert.throws(()=>f.run(),/unreviewed build configuration/);fs.unlinkSync(other);
 }finally{f.close();}});
test('the frozen manifest and physical definition bytes remain independent checks',()=>{const f=fixture();try{
 const q=path.join(f.definition,POLICY.qualification[1]),old=fs.readFileSync(q);fs.writeFileSync(q,'mutated');assert.throws(()=>f.run(),/checkout qualification bytes/);fs.writeFileSync(q,old);
 const p=path.join(f.definition,POLICY.manifest.path),manifest=fs.readFileSync(p);fs.writeFileSync(p,'rehash');assert.throws(()=>f.run(),/historical manifest remains unchanged/);fs.writeFileSync(p,manifest);
 }finally{f.close();}});
test('workflow routes both engines to frozen runtime directories and unmodified assertions',()=>{
 const source=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 assert.match(source,/engine: \[chromium, webkit\]/);assert.ok(source.includes(POLICY.historical.commit)&&source.includes(POLICY.current.commit));
 assert.match(source,/path: spacing-definition/);assert.match(source,/path: spacing-event/);assert.match(source,/manager-spacing-runtime\.mjs before-install/);assert.match(source,/manager-spacing-runtime\.mjs post-measure/);
 assert.match(source,/DRIVERS="\$GITHUB_WORKSPACE\/spacing-definition\/scripts"/);assert.match(source,/node "\$DRIVERS\/manager-spacing\.mjs"/);assert.match(source,/path: manager-spacing-proof\//);
 assert.match(source,/permissions:\s*contents: read/);assert.doesNotMatch(source,/pull_request_target|secrets\.|permissions:\s*write-all/);
});

test('fresh build seal rejects changed, missing, extra and linked outputs and wrong source',()=>{
 const f=fixture();try{
  const dist=path.join(f.currentRoot,'dist');fs.mkdirSync(dist);fs.writeFileSync(path.join(dist,'index.html'),'synthetic entry');
  const evidence=f.run(),sealed=sealBuild(f.currentRoot,evidence);verifyBuild(f.currentRoot,sealed,evidence);
  fs.writeFileSync(path.join(dist,'extra.js'),'extra');assert.throws(()=>verifyBuild(f.currentRoot,sealed,evidence),/sealed build bytes and inventory/);fs.unlinkSync(path.join(dist,'extra.js'));
  fs.writeFileSync(path.join(dist,'index.html'),'changed');assert.throws(()=>verifyBuild(f.currentRoot,sealed,evidence),/sealed build bytes and inventory/);fs.unlinkSync(path.join(dist,'index.html'));
  assert.throws(()=>verifyBuild(f.currentRoot,sealed,evidence),/sealed build bytes and inventory/);
  fs.symlinkSync(path.join(f.currentRoot,'src/Manager.jsx'),path.join(dist,'index.html'));assert.throws(()=>verifyBuild(f.currentRoot,sealed,evidence),/regular build output/);fs.unlinkSync(path.join(dist,'index.html'));fs.writeFileSync(path.join(dist,'index.html'),'synthetic entry');
  assert.throws(()=>verifyBuild(f.currentRoot,{...sealed,runtimeCommit:'f'.repeat(40)},evidence),/build runtime commit/);
  assert.throws(()=>verifyBuild(f.currentRoot,{...sealed,flags:{}},evidence),/build flags/);
 }finally{f.close();}
});
test('HTTP source binding rejects a wrong server, changed bytes and unsafe paths',async()=>{
 const outputs=[{path:'index.html',bytes:4,sha256:sha('real')}],seen=[];
 const good=async url=>{seen.push(url);return new Response('real',{status:200});};
 await verifyServedBuild({outputs},good);assert.deepEqual(seen,['http://127.0.0.1:5178/index.html']);
 await assert.rejects(()=>verifyServedBuild({outputs},async()=>new Response('fake',{status:200})),/served hash/);
 await assert.rejects(()=>verifyServedBuild({outputs},async()=>new Response('real',{status:404})),/served output/);
 await assert.rejects(()=>verifyServedBuild({outputs:[{...outputs[0],path:'../private'}]},good),/safe build path/);
});

test('physical historical verifier and manifest assets cannot drift behind a frozen Git head',()=>{
 const f=fixture();try{for(const name of ['scripts/scheduler-current-runtime/verify.mjs','scripts/scheduler-current-runtime/manifest.json','scripts/scheduler-current-runtime/main-579727d.manifest.json','test/scheduler-current-runtime.test.mjs']){
  const p=path.join(f.definition,name),before=fs.readFileSync(p);fs.writeFileSync(p,'changed');assert.throws(()=>f.run(),/preserved qualification checkout bytes/);fs.writeFileSync(p,before);
 }}finally{f.close();}
});
test('the unchanged provider is authenticated before any of its code executes',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'spacing-provider-'));try{
  fs.mkdirSync(path.join(root,'scheduler-current-runtime'));fs.copyFileSync(new URL('../scripts/manager-spacing-runtime.mjs',import.meta.url),path.join(root,'helper.mjs'));
  const marker=path.join(root,'executed');fs.writeFileSync(path.join(root,'scheduler-current-runtime/verify.mjs'),"import fs from 'node:fs';fs.writeFileSync("+JSON.stringify(marker)+",'bad');");
  assert.throws(()=>execFileSync(process.execPath,[path.join(root,'helper.mjs')],{stdio:'pipe'}),/frozen verifier provider before import/);assert.equal(fs.existsSync(marker),false);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('the exact observed PR snapshot is recorded separately from the consumed current base',()=>{
 const f=fixture(false,true);try{
  const event=structuredClone(f.event);event.pull_request.base.sha=f.policy.eventBaseSnapshot.commit;const original=JSON.stringify(event);
  for(const name of ['historical','current']){
   const result=f.run(name,{event});assert.equal(result.baseCommit,f.policy.base.commit);assert.equal(result.baseTree,f.policy.base.tree);
   assert.equal(result.baseRef,'main');assert.equal(result.eventBaseCommit,f.policy.eventBaseSnapshot.commit);assert.equal(result.eventBaseTree,f.policy.eventBaseSnapshot.tree);assert.equal(result.eventBaseKind,'pinned-pr-snapshot');
  }
  assert.equal(JSON.stringify(event),original,'qualification never rewrites the event');
  assert.equal(f.run().eventBaseKind,'current-base','a fresh current-base event remains supported');
 }finally{f.close();}
});
test('a pinned snapshot requires the current-base synthetic merge and cannot qualify a head-only checkout',()=>{
 const f=fixture(false,true);try{
  const event=structuredClone(f.event);event.pull_request.base.sha=f.policy.eventBaseSnapshot.commit;
  assert.throws(()=>f.run('current',{event,eventRoot:f.definition,env:{...f.env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/521/head'}}),/stale event snapshot requires an exact current-base merge checkout/);
  assert.equal(f.run('current',{eventRoot:f.definition,env:{...f.env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/521/head'}}).eventBaseKind,'current-base');
 }finally{f.close();}
});
test('unknown event bases, snapshot trees, branch refs, heads and checkout identities refuse',()=>{
 const f=fixture(false,true);try{
  const event=structuredClone(f.event);event.pull_request.base.sha=f.policy.eventBaseSnapshot.commit;
  for(const [label,mutate]of [
   ['unknown base',e=>e.pull_request.base.sha='f'.repeat(40)],['unreviewed source as base',e=>e.pull_request.base.sha=f.policy.current.commit],
   ['wrong base ref',e=>e.pull_request.base.ref='other'],['wrong head ref',e=>e.pull_request.head.ref='other'],['wrong head',e=>e.pull_request.head.sha=f.policy.current.commit],
  ]){const changed=structuredClone(event);mutate(changed);assert.throws(()=>f.run('current',{event:changed}),label);}
  for(const ref of ['refs/pull/521/head','refs/pull/522/merge','refs/heads/main'])assert.throws(()=>f.run('current',{event,env:{...f.env,GITHUB_REF:ref}}),/merge event ref/);
  assert.throws(()=>f.run('current',{event,env:{...f.env,GITHUB_SHA:f.head}}),/actual event checkout/);
  const policy={...f.policy,eventBaseSnapshot:{...f.policy.eventBaseSnapshot,tree:'f'.repeat(40)}};
  assert.throws(()=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env:f.env,caseName:'current'},policy),/immutable PR event snapshot tree/);
 }finally{f.close();}
});
test('a matching old snapshot cannot replace, reorder or extend the exact current-base merge parents',()=>{
 const f=fixture(false,true);try{
  const event=structuredClone(f.event);event.pull_request.base.sha=f.policy.eventBaseSnapshot.commit;
  const tree=f.git('rev-parse','HEAD^{tree}'),original=execFileSync('git',['-C',f.eventRoot,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
  for(const parents of [[f.policy.eventBaseSnapshot.commit,f.head],[f.head,f.policy.base.commit],[f.policy.current.commit,f.head],[f.policy.base.commit,f.head,f.policy.eventBaseSnapshot.commit]]){
   const wrong=f.git('commit-tree',tree,...parents.flatMap(p=>['-p',p]),'-m','wrong synthetic merge');execFileSync('git',['-C',f.eventRoot,'update-ref','HEAD',wrong]);
   assert.throws(()=>f.run('current',{event,env:{...f.env,GITHUB_SHA:wrong}}),/exact merge parents/);
  }
  execFileSync('git',['-C',f.eventRoot,'update-ref','HEAD',original]);
  const policy={...f.policy,eventBaseSnapshot:f.policy.current},other=structuredClone(event);other.pull_request.base.sha=f.policy.current.commit;
  assert.throws(()=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event:other,env:f.env,caseName:'current'},policy),/pinned snapshot is the exact parent of the current base/);
 }finally{f.close();}
});
test('the snapshot exception cannot admit a changed merge tree or changed served source',()=>{
 const f=fixture(false,true);try{
  const event=structuredClone(f.event);event.pull_request.base.sha=f.policy.eventBaseSnapshot.commit;
  const input=path.join(f.definition,'src/Manager.jsx'),bytes=fs.readFileSync(input);fs.writeFileSync(input,'changed merge input');f.git('add','src/Manager.jsx');
  const wrong=f.git('commit-tree',f.git('write-tree'),'-p',f.policy.base.commit,'-p',f.head,'-m','changed merge tree');fs.writeFileSync(input,bytes);f.git('read-tree',f.head);
  execFileSync('git',['-C',f.eventRoot,'update-ref','HEAD',wrong]);assert.throws(()=>f.run('current',{event,env:{...f.env,GITHUB_SHA:wrong}}),/event introduces no source drift/);
  const actual=f.git('commit-tree',f.git('rev-parse','HEAD^{tree}'),'-p',f.policy.base.commit,'-p',f.head,'-m','current merge');execFileSync('git',['-C',f.eventRoot,'update-ref','HEAD',actual]);
  fs.writeFileSync(path.join(f.currentRoot,'src/Manager.jsx'),'changed served source');assert.throws(()=>f.run('current',{event,env:{...f.env,GITHUB_SHA:actual}}),/input (size|hash)/);
 }finally{f.close();}
});

test('the diagnostic qualifies the two exact mock identities and refuses case or content substitution',()=>{
 const workflow=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const observer=workflow.match(/const observerSource = String.raw`([\s\S]*?)`;/)[1].split('\n').map(line=>line.startsWith('          ')?line.slice(10):line).join('\n');
 const legacy=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8').match(/const observerSource = String.raw`([\s\S]*?)`;/)[1].split('\n').map(line=>line.startsWith('          ')?line.slice(10):line).join('\n');
 assert.equal(observer.split("if(process.env.SAGE_CORS_TRACE==='1')")[0],legacy.split("if(process.env.SAGE_CORS_TRACE==='1')")[0],'all metadata filters and pass-through instrumentation remain unchanged');
 const entries={historical:"console.log('HISTORICAL_SYNTHETIC_ENTRY');\n",current:"console.log('CURRENT_SYNTHETIC_ENTRY');\n"};
 const hashes={historical:'4eb28e662bcaf0b1d3f206f4066f3dab6d59007f960071f376d9fe638fb0c1ba',current:'5eb2b29d000f8882acfde50930b3893def42f3a0c89ce303ec2368b00bf4f2a3'};
 for(const [name,hash]of Object.entries(hashes))assert.ok(observer.includes("['"+name+"','"+hash+"']"),'independent frozen '+name+' identity');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spacing-mock-trace-'));try{
  fs.mkdirSync(path.join(dir,'scripts'));fs.mkdirSync(path.join(dir,'manager-runtime-qualification'));
  const preload=path.join(dir,'observer.cjs'),entry=path.join(dir,'scripts/mock-supabase.mjs'),trace=path.join(dir,'manager-runtime-qualification/cors-trace.ndjson');
  // Only this nonnetwork unit fixture substitutes tiny entry hashes. The
  // production workflow keeps both independently verified mock hashes.
  fs.writeFileSync(preload,observer.replace(hashes.historical,sha(entries.historical)).replace(hashes.current,sha(entries.current)));
  const run=(name)=>execFileSync(process.execPath,['--require',preload,entry],{cwd:dir,env:{...process.env,ROUTED_HERO:'true',SAGE_CORS_TRACE:'1',SAGE_CORS_TRACE_PATH:trace,SPACING_RUNTIME_CASE:name},encoding:'utf8',stdio:'pipe'});
  for(const name of ['historical','current']){
   fs.writeFileSync(entry,entries[name]);fs.writeFileSync(trace,'');const output=run(name);assert.ok(output.includes(name.toUpperCase()+'_SYNTHETIC_ENTRY'));
   const marker=JSON.parse(fs.readFileSync(trace,'utf8').trim());assert.equal(marker.kind,'observer-start');assert.equal(marker.source,'mock');
  }
  fs.writeFileSync(entry,entries.current);assert.throws(()=>run('historical'),/frozen diagnostic entry/);
  fs.writeFileSync(entry,entries.historical);assert.throws(()=>run('current'),/frozen diagnostic entry/);
  assert.throws(()=>run('unknown'),/qualified diagnostic mock case/);
  fs.writeFileSync(entry,entries.historical+'\n');assert.throws(()=>run('historical'),/frozen diagnostic entry/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('the Calendar runner selects the installed Chromium and preserves WebKit and missing-binary refusal',()=>{
 const workflow=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const script=workflow.match(/      - name: Exercise the current Calendar entry with saving disabled[\s\S]*?        run: \|\n([\s\S]*?)      - name: Recheck both source/)[1].split('\n').map(line=>line.startsWith('          ')?line.slice(10):line).join('\n');
 assert.match(script,/chromium\.executablePath\(\)/);assert.match(script,/fs\.accessSync\(binary,fs\.constants\.X_OK\)/);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spacing-browser-runner-'));try{
  fs.mkdirSync(path.join(dir,'scripts'));fs.mkdirSync(path.join(dir,'node_modules/playwright'),{recursive:true});
  const binary=path.join(dir,'bundled chromium'),marker=path.join(dir,'entry.json');fs.writeFileSync(binary,'synthetic executable fixture\n',{mode:0o755});
  fs.writeFileSync(path.join(dir,'node_modules/playwright/index.js'),'exports.chromium={executablePath(){return process.env.FIXTURE_BROWSER_PATH;}};\n');
  fs.writeFileSync(path.join(dir,'scripts/probe-scheduler-integration.mjs'),"import fs from 'node:fs';fs.writeFileSync(process.env.ENTRY_MARKER,JSON.stringify({engine:process.env.FEEL_BROWSER,binary:process.env.FEEL_CHROME||null}));\n");
  const env={...process.env,ENTRY_MARKER:marker,FIXTURE_BROWSER_PATH:binary};delete env.FEEL_CHROME;
  const run=engine=>execFileSync('sh',['-e','-c',script],{cwd:dir,env:{...env,FEEL_BROWSER:engine},stdio:'pipe'});
  run('chromium');assert.deepEqual(JSON.parse(fs.readFileSync(marker)),{engine:'chromium',binary});fs.unlinkSync(marker);
  run('webkit');assert.deepEqual(JSON.parse(fs.readFileSync(marker)),{engine:'webkit',binary:null});fs.unlinkSync(marker);
  env.FIXTURE_BROWSER_PATH=path.join(dir,'missing');assert.throws(()=>run('chromium'));assert.equal(fs.existsSync(marker),false,'the entry never runs after a missing binary');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});


test('the parity route preserves the previous qualification and shares only the immutable historical case',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 assert.equal(policyForPullRequest(521),POLICY);assert.equal(policyForPullRequest(524),PARITY_POLICY);
 for(const number of [523,525,'524',undefined])assert.throws(()=>policyForPullRequest(number),/unqualified pull request/);
 assert.deepEqual(runtimeFor('historical',PARITY_POLICY),runtimeFor('historical',POLICY));
 assert.notEqual(runtimeFor('current',PARITY_POLICY).commit,runtimeFor('current',POLICY).commit);
 assert.match(PARITY_POLICY.current.tree,/^[0-9a-f]{40}$/);assert.match(PARITY_POLICY.base.tree,/^[0-9a-f]{40}$/);
 for(const policy of [POLICY,PARITY_POLICY]){
  assert.match(caller,new RegExp('number == '+policy.pullRequest+" && github.head_ref == '"+policy.branch+"'"));
  assert.ok(runner.includes(policy.current.commit),'each exact source checkout selects its matching policy');
 }
});

test('the parity route requires the reviewed repository, branch, base and merge event',()=>{
 const f=fixture();try{
  const event=structuredClone(f.event),policy={...PARITY_POLICY,base:f.policy.base,current:f.policy.current,historical:f.policy.historical,manifest:f.policy.manifest};
  event.number=524;event.pull_request.head.ref=policy.branch;
  const env={...f.env,GITHUB_REF:'refs/pull/524/merge'};
  const check=(overrides={})=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env,caseName:'current',...overrides},policy);
  assert.equal(check().runtimeCommit,f.policy.current.commit);
  assert.throws(()=>check({eventRoot:f.definition,env:{...env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/524/head'}}),/requires an exact merge checkout/);
  assert.throws(()=>check({event:f.event}),/qualified pull request/);
  assert.throws(()=>check({runtimeRoot:f.historicalRoot}),/served runtime commit/);
  for(const mutate of [
   e=>e.pull_request.head.repo.full_name='other/repo',
   e=>e.pull_request.base.repo.full_name='other/repo',
   e=>e.pull_request.head.ref=POLICY.branch,
   e=>e.pull_request.base.sha=f.policy.current.commit,
  ]){const bad=structuredClone(event);mutate(bad);assert.throws(()=>check({event:bad}));}
 }finally{f.close();}
});


test('the service totals route selects only #527 and pins separate historical and reviewed current inputs',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const policy=SERVICE_TOTALS_POLICY;
 assert.equal(policyForPullRequest(527),policy);assert.throws(()=>policyForPullRequest('527'),/unqualified pull request/);
 assert.equal(runtimeFor('historical',policy),POLICY.historical);
 assert.notEqual(runtimeFor('current',policy).commit,PARITY_POLICY.current.commit);
 assert.match(policy.current.tree,/^[0-9a-f]{40}$/);assert.match(policy.base.tree,/^[0-9a-f]{40}$/);
 assert.match(caller,/number == 527 && github.head_ref == 'claude\/project-thread-i2fcpc' && github.base_ref == 'main'/);
 assert.ok(runner.includes("number == 527 && '"+policy.current.commit+"'"));
 const f=fixture();try{
  const local={...policy,base:f.policy.base,current:f.policy.current,historical:f.policy.historical,manifest:f.policy.manifest};
  const event=structuredClone(f.event);event.number=527;event.pull_request.head.ref=local.branch;
  const env={...f.env,GITHUB_REF:'refs/pull/527/merge'};
  const assertRoute=(overrides={})=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env,caseName:'current',...overrides},local);
  assert.equal(assertRoute().runtimeCommit,f.policy.current.commit);
  assert.throws(()=>assertRoute({eventRoot:f.definition,env:{...env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/527/head'}}),/requires an exact merge checkout/);
  assert.throws(()=>assertRoute({event:{...event,number:524}}),/qualified pull request/);
  assert.throws(()=>assertRoute({runtimeRoot:f.historicalRoot}),/served runtime commit/);
  for(const mutate of [
   e=>e.pull_request.head.repo.full_name='other/repo',
   e=>e.pull_request.base.repo.full_name='other/repo',
   e=>e.pull_request.head.ref='codex/review-copy',
   e=>e.pull_request.base.sha=f.policy.current.commit,
  ]){const wrong=structuredClone(event);mutate(wrong);assert.throws(()=>assertRoute({event:wrong}));}
 }finally{f.close();}
});


test('the People Service route pins its own source and shares only the immutable historical case',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const policy=PEOPLE_SERVICE_POLICY, number=policy.pullRequest;
 assert.equal(policyForPullRequest(number),policy);
 for(const old of [POLICY,PARITY_POLICY,SERVICE_TOTALS_POLICY]){
  assert.equal(policyForPullRequest(old.pullRequest),old);
  assert.notEqual(runtimeFor('current',policy).commit,old.current.commit);
  assert.equal(runtimeFor('historical',policy),old.historical);
 }
 assert.deepEqual(policy.current.parents,['5e013fc694b31f21b4d7c68ef834b18dd61cb28d',policy.base.commit]);
 assert.deepEqual(policy.current.definitionChanges,['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']);
 assert.ok(caller.includes("number == "+number+" && github.head_ref == '"+policy.branch+"' && github.base_ref == 'main'"));
 assert.ok(runner.includes("number == "+number+" && '"+policy.current.commit+"'"));
 const f=fixture();try{
  const local={...policy,base:f.policy.base,current:{...f.policy.current,parents:[f.policy.base.commit]},historical:f.policy.historical,manifest:f.policy.manifest};
  const event=structuredClone(f.event);event.number=number;event.pull_request.head.ref=local.branch;
  const env={...f.env,GITHUB_REF:'refs/pull/'+number+'/merge'};
  const verify=(overrides={},scope=local)=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env,caseName:'current',...overrides},scope);
  assert.equal(verify().runtimeCommit,f.policy.current.commit);
  assert.throws(()=>verify({eventRoot:f.definition,env:{...env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/'+number+'/head'}}),/requires an exact merge checkout/);
  assert.throws(()=>verify({runtimeRoot:f.historicalRoot}),/served runtime commit/);
  assert.throws(()=>verify({},{...local,current:{...local.current,parents:[f.policy.current.commit]}}),/exact source anchor parents/);
  for(const change of [
   e=>e.number=SERVICE_TOTALS_POLICY.pullRequest,
   e=>e.pull_request.head.repo.full_name='other/repo',
   e=>e.pull_request.base.repo.full_name='other/repo',
   e=>e.pull_request.head.ref=SERVICE_TOTALS_POLICY.branch,
   e=>e.pull_request.base.sha=f.policy.current.commit,
  ]){const wrong=structuredClone(event);change(wrong);assert.throws(()=>verify({event:wrong}));}
 }finally{f.close();}
});


test('Duet #531 checks distinguish #527 on the same branch and retain historical lanes',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=DUET_STORE_CARD_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(n),p);
 assert.equal(p.branch,SERVICE_TOTALS_POLICY.branch);
 assert.notEqual(p.pullRequest,SERVICE_TOTALS_POLICY.pullRequest);
 assert.deepEqual(p.current.parents,['c66d16532145c736b85d1cbee6b391f84587e75e',p.base.commit]);
 assert.ok(caller.includes("number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main'"));
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 assert.match(runner,/node "\$DRIVERS\/manager-spacing\.mjs"/);
 for(const old of [POLICY,PARITY_POLICY,SERVICE_TOTALS_POLICY,PEOPLE_SERVICE_POLICY]){
  assert.equal(policyForPullRequest(old.pullRequest),old);
  assert.equal(runtimeFor('historical',p),old.historical);
  assert.notEqual(runtimeFor('current',p).commit,old.current.commit);
 }
 const f=fixture();try{
  const local={...p,base:f.policy.base,current:{...f.policy.current,parents:[f.policy.base.commit]},historical:f.policy.historical,manifest:f.policy.manifest};
  const event=structuredClone(f.event);event.number=n;event.pull_request.head.ref=local.branch;
  const env={...f.env,GITHUB_REF:'refs/pull/'+n+'/merge'};
  const verify=(overrides={},policy=local)=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env,caseName:'current',...overrides},policy);
  assert.equal(verify().runtimeCommit,f.policy.current.commit);
  assert.throws(()=>verify({eventRoot:f.definition,env:{...env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/'+n+'/head'}}),/requires an exact merge checkout/);
  assert.throws(()=>verify({runtimeRoot:f.historicalRoot}),/served runtime commit/);
  assert.throws(()=>verify({},{...local,current:{...local.current,parents:[f.policy.current.commit]}}),/exact source anchor parents/);
  for(const change of [e=>e.number=527,e=>e.pull_request.head.ref='other/branch',e=>e.pull_request.head.repo.full_name='other/repo',
      e=>e.pull_request.base.repo.full_name='other/repo',e=>e.pull_request.base.sha=f.policy.current.commit]){
   const wrong=structuredClone(event);change(wrong);assert.throws(()=>verify({event:wrong}));
  }
 }finally{f.close();}
});

test('the Rooms copy checks use the exact current app, keeping independent historical lanes',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=ROOMS_HINT_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(n),p);
 assert.ok(caller.includes("number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main'"));
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 assert.match(runner,/node "\$DRIVERS\/manager-spacing\.mjs"/);
 for(const old of [POLICY,PARITY_POLICY,SERVICE_TOTALS_POLICY,PEOPLE_SERVICE_POLICY]){
  assert.equal(policyForPullRequest(old.pullRequest),old);
  assert.equal(runtimeFor('historical',p),old.historical);
  assert.notEqual(runtimeFor('current',p).commit,old.current.commit);
 }
 const f=fixture();try{
  const local={...p,base:f.policy.base,current:{...f.policy.current,parents:[f.policy.base.commit]},historical:f.policy.historical,manifest:f.policy.manifest};
  const event=structuredClone(f.event);event.number=n;event.pull_request.head.ref=local.branch;
  const env={...f.env,GITHUB_REF:'refs/pull/'+n+'/merge'};
  const verify=(overrides={},policy=local)=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env,caseName:'current',...overrides},policy);
  assert.equal(verify().runtimeCommit,f.policy.current.commit);
  assert.throws(()=>verify({eventRoot:f.definition,env:{...env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/'+n+'/head'}}),/requires an exact merge checkout/);
  assert.throws(()=>verify({runtimeRoot:f.historicalRoot}),/served runtime commit/);
  assert.throws(()=>verify({},{...local,current:{...local.current,parents:[f.policy.current.commit]}}),/exact source anchor parents/);
  for(const change of [e=>e.number=529,e=>e.pull_request.head.ref='other/branch',e=>e.pull_request.head.repo.full_name='other/repo',
      e=>e.pull_request.base.repo.full_name='other/repo',e=>e.pull_request.base.sha=f.policy.current.commit]){
   const wrong=structuredClone(event);change(wrong);assert.throws(()=>verify({event:wrong}));
  }
 }finally{f.close();}
});


test('Duet #535 copy checks verify exact current source while retaining all historical lanes',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=DUET_COPY_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(n),p);
 assert.notEqual(p.branch,SERVICE_TOTALS_POLICY.branch);
 assert.notEqual(p.pullRequest,SERVICE_TOTALS_POLICY.pullRequest);
 assert.ok(p.current.parents.length >= 1 && p.current.parents.length <= 2);
 assert.ok(caller.includes("number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main'"));
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 assert.match(runner,/node "\$DRIVERS\/manager-spacing\.mjs"/);
 for(const old of [POLICY,PARITY_POLICY,SERVICE_TOTALS_POLICY,PEOPLE_SERVICE_POLICY]){
  assert.equal(policyForPullRequest(old.pullRequest),old);
  assert.equal(runtimeFor('historical',p),old.historical);
  assert.notEqual(runtimeFor('current',p).commit,old.current.commit);
 }
 const f=fixture();try{
  const local={...p,base:f.policy.base,current:{...f.policy.current,parents:[f.policy.base.commit]},historical:f.policy.historical,manifest:f.policy.manifest};
  const event=structuredClone(f.event);event.number=n;event.pull_request.head.ref=local.branch;
  const env={...f.env,GITHUB_REF:'refs/pull/'+n+'/merge'};
  const verify=(overrides={},policy=local)=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env,caseName:'current',...overrides},policy);
  assert.equal(verify().runtimeCommit,f.policy.current.commit);
  assert.throws(()=>verify({eventRoot:f.definition,env:{...env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/'+n+'/head'}}),/requires an exact merge checkout/);
  assert.throws(()=>verify({runtimeRoot:f.historicalRoot}),/served runtime commit/);
  assert.throws(()=>verify({},{...local,current:{...local.current,parents:[f.policy.current.commit]}}),/exact source anchor parents/);
  for(const change of [e=>e.number=527,e=>e.pull_request.head.ref='other/branch',e=>e.pull_request.head.repo.full_name='other/repo',
      e=>e.pull_request.base.repo.full_name='other/repo',e=>e.pull_request.base.sha=f.policy.current.commit]){
   const wrong=structuredClone(event);change(wrong);assert.throws(()=>verify({event:wrong}));
  }
 }finally{f.close();}
});


test('the People/Scheduler copy checks use the exact current app, keeping independent historical lanes',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=PEOPLE_SCHEDULER_COPY_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(n),p);
 assert.ok(caller.includes("number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main'"));
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 assert.match(runner,/node "\$DRIVERS\/manager-spacing\.mjs"/);
 for(const old of [POLICY,PARITY_POLICY,SERVICE_TOTALS_POLICY,PEOPLE_SERVICE_POLICY]){
  assert.equal(policyForPullRequest(old.pullRequest),old);
  assert.equal(runtimeFor('historical',p),old.historical);
  assert.notEqual(runtimeFor('current',p).commit,old.current.commit);
 }
 const f=fixture();try{
  const local={...p,base:f.policy.base,current:{...f.policy.current,parents:[f.policy.base.commit]},historical:f.policy.historical,manifest:f.policy.manifest};
  const event=structuredClone(f.event);event.number=n;event.pull_request.head.ref=local.branch;
  const env={...f.env,GITHUB_REF:'refs/pull/'+n+'/merge'};
  const verify=(overrides={},policy=local)=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env,caseName:'current',...overrides},policy);
  assert.equal(verify().runtimeCommit,f.policy.current.commit);
  assert.throws(()=>verify({eventRoot:f.definition,env:{...env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/'+n+'/head'}}),/requires an exact merge checkout/);
  assert.throws(()=>verify({runtimeRoot:f.historicalRoot}),/served runtime commit/);
  assert.throws(()=>verify({},{...local,current:{...local.current,parents:[f.policy.current.commit]}}),/exact source anchor parents/);
  for(const change of [e=>e.number=529,e=>e.pull_request.head.ref='other/branch',e=>e.pull_request.head.repo.full_name='other/repo',
      e=>e.pull_request.base.repo.full_name='other/repo',e=>e.pull_request.base.sha=f.policy.current.commit]){
   const wrong=structuredClone(event);change(wrong);assert.throws(()=>verify({event:wrong}));
  }
 }finally{f.close();}
});


test('Sage #538 layout checks verify exact current source while retaining all historical lanes',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=STORE_HERO_LAYOUT_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(n),p);
 assert.notEqual(p.branch,SERVICE_TOTALS_POLICY.branch);
 assert.notEqual(p.pullRequest,SERVICE_TOTALS_POLICY.pullRequest);
 assert.ok(p.current.parents.length >= 1 && p.current.parents.length <= 2);
 assert.ok(caller.includes("number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main'"));
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 assert.match(runner,/node "\$DRIVERS\/manager-spacing\.mjs"/);
 for(const old of [POLICY,PARITY_POLICY,SERVICE_TOTALS_POLICY,PEOPLE_SERVICE_POLICY]){
  assert.equal(policyForPullRequest(old.pullRequest),old);
  assert.equal(runtimeFor('historical',p),old.historical);
  assert.notEqual(runtimeFor('current',p).commit,old.current.commit);
 }
 const f=fixture();try{
  const local={...p,base:f.policy.base,current:{...f.policy.current,parents:[f.policy.base.commit]},historical:f.policy.historical,manifest:f.policy.manifest};
  const event=structuredClone(f.event);event.number=n;event.pull_request.head.ref=local.branch;
  const env={...f.env,GITHUB_REF:'refs/pull/'+n+'/merge'};
  const verify=(overrides={},policy=local)=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env,caseName:'current',...overrides},policy);
  assert.equal(verify().runtimeCommit,f.policy.current.commit);
  assert.throws(()=>verify({eventRoot:f.definition,env:{...env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/'+n+'/head'}}),/requires an exact merge checkout/);
  assert.throws(()=>verify({runtimeRoot:f.historicalRoot}),/served runtime commit/);
  assert.throws(()=>verify({},{...local,current:{...local.current,parents:[f.policy.current.commit]}}),/exact source anchor parents/);
  for(const change of [e=>e.number=527,e=>e.pull_request.head.ref='other/branch',e=>e.pull_request.head.repo.full_name='other/repo',
      e=>e.pull_request.base.repo.full_name='other/repo',e=>e.pull_request.base.sha=f.policy.current.commit]){
   const wrong=structuredClone(event);change(wrong);assert.throws(()=>verify({event:wrong}));
  }
 }finally{f.close();}
});


test('Manager Pages and motion kit use the current Pages lanes in Chromium and WebKit',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=MANAGER_PAGES_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(n),p);
 assert.ok(caller.includes("number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main'"));
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 const steps=runner.split('      - name: ');
 const heat=steps.find(s=>s.startsWith('Exercise Manager Pages navigation'));
 const plain=steps.find(s=>s.startsWith('Exercise the current Calendar entry'));
 const pagesWhen="matrix.runtime == 'current' && (github.event.pull_request.number == "+n+" || github.event.pull_request.number == "+MOTION_KIT_POLICY.pullRequest+" || github.event.pull_request.number == "+MONTH_END_RECAP_COPY_POLICY.pullRequest+" || github.event.pull_request.number == "+SAGE_FONT_PAIR_POLICY.pullRequest+" || github.event.pull_request.number == "+HERO_FRESHNESS_POLICY.pullRequest+" || github.event.pull_request.number == "+MONTH_END_RECAP_PRINT_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_DAILY_REPORT_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_DAILY_SUMMARY_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_DAILY_ROWS_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_MANAGER_ROOMS_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_MANAGER_ROOMS_PARITY_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_MANAGER_PILL_DOCK_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_MANAGER_ASSOCIATE_CARD_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_MANAGER_DASHBOARD_HERO_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_MANAGER_PEOPLE_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_MANAGER_TARGETS_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_MANAGER_COACH_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_MANAGER_IMPORT_POLICY.pullRequest+" || github.event.pull_request.number == "+SCHEDULER_PUBLISH_SPACING_POLICY.pullRequest+" || github.event.pull_request.number == "+MOBILE_MANAGER_DASHBOARD_PARITY_POLICY.pullRequest+" || github.event.pull_request.number == 604 || github.event.pull_request.number == 606 || github.event.pull_request.number == 616 || github.event.pull_request.number == 629 || github.event.pull_request.number == 647 || github.event.pull_request.number == 654 || github.event.pull_request.number == 669)";
 assert.ok(heat.includes("if: "+pagesWhen));
 assert.ok(heat.includes("PROBE_SCHEDULER_FLAG: '0'")&&heat.includes("PROBE_MANAGER_PAGES: '1'"));
 assert.ok(heat.includes('/manager-pages-integration')&&plain.includes('/hero-integration'));
 assert.ok(heat.includes('node scripts/probe-scheduler-integration.mjs')&&plain.includes('node scripts/probe-scheduler-integration.mjs'));
 assert.ok(!plain.includes('PROBE_MANAGER_PAGES'));
 assert.ok(steps.indexOf(heat)<steps.findIndex(s=>s.startsWith('Recheck both source')));
 assert.ok(runner.includes("MANAGER_PAGES_CURRENT: $"+"{{ "+pagesWhen+" }}"));
 assert.ok(runner.includes('NAV_DRIVERS="$DRIVERS"'));
 for(const driver of ['manager-viewports','color-phone','search-keyboard','manager-selector','manager-spacing'])
  assert.ok(runner.includes('node "$NAV_DRIVERS/'+driver+'.mjs"'));
 for(const driver of ['hero-freshness','hero-bars','room-hero-colors'])
  assert.ok(runner.includes('node "$DRIVERS/'+driver+'.mjs"')||runner.includes('"$DRIVERS/'+driver+'.mjs"'));

 for(const old of [POLICY,PARITY_POLICY,SERVICE_TOTALS_POLICY,PEOPLE_SERVICE_POLICY]){
  assert.equal(policyForPullRequest(old.pullRequest),old);
  assert.equal(runtimeFor('historical',p),old.historical);
  assert.notEqual(runtimeFor('current',p).commit,old.current.commit);
 }
 const f=fixture();try{
  const local={...p,base:f.policy.base,current:{...f.policy.current,parents:[f.policy.base.commit]},historical:f.policy.historical,manifest:f.policy.manifest};
  const event=structuredClone(f.event);event.number=n;event.pull_request.head.ref=local.branch;
  const env={...f.env,GITHUB_REF:'refs/pull/'+n+'/merge'};
  const verify=(overrides={},policy=local)=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env,caseName:'current',...overrides},policy);
  assert.equal(verify().runtimeCommit,f.policy.current.commit);
  assert.throws(()=>verify({eventRoot:f.definition,env:{...env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/'+n+'/head'}}),/requires an exact merge checkout/);
  assert.throws(()=>verify({runtimeRoot:f.historicalRoot}),/served runtime commit/);
  assert.throws(()=>verify({},{...local,current:{...local.current,parents:[f.policy.current.commit]}}),/exact source anchor parents/);
  for(const change of [e=>e.number=529,e=>e.pull_request.head.ref='other/branch',e=>e.pull_request.head.repo.full_name='other/repo',
      e=>e.pull_request.base.repo.full_name='other/repo',e=>e.pull_request.base.sha=f.policy.current.commit]){
   const wrong=structuredClone(event);change(wrong);assert.throws(()=>verify({event:wrong}));
  }
 }finally{f.close();}
});

test('Sage Rooms visibility checks verify exact current source while retaining all historical lanes',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=STORE_ROOM_VISIBILITY_POLICY,n=p.pullRequest;
 assert.equal(p.base.commit,'855d6d8f1c6c55fe71fa8329aad197b07cf4486d');
 assert.equal(p.current.tree,'86ea8a8d285dc64bd5d6558c3dbcb4f987ed451e');
 assert.deepEqual(p.current.parents,['c2ed0bd5f14d165d7fda138a647eb00e398314aa']);
 assert.equal(policyForPullRequest(n),p);
 assert.notEqual(p.branch,SERVICE_TOTALS_POLICY.branch);
 assert.notEqual(p.pullRequest,SERVICE_TOTALS_POLICY.pullRequest);
 assert.ok(p.current.parents.length >= 1 && p.current.parents.length <= 2);
 assert.ok(caller.includes("number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main'"));
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 assert.match(runner,/node "\$DRIVERS\/manager-spacing\.mjs"/);
 for(const old of [POLICY,PARITY_POLICY,SERVICE_TOTALS_POLICY,PEOPLE_SERVICE_POLICY]){
  assert.equal(policyForPullRequest(old.pullRequest),old);
  assert.equal(runtimeFor('historical',p),old.historical);
  assert.notEqual(runtimeFor('current',p).commit,old.current.commit);
 }
 const f=fixture();try{
  const local={...p,base:f.policy.base,current:{...f.policy.current,parents:[f.policy.base.commit]},historical:f.policy.historical,manifest:f.policy.manifest};
  const event=structuredClone(f.event);event.number=n;event.pull_request.head.ref=local.branch;
  const env={...f.env,GITHUB_REF:'refs/pull/'+n+'/merge'};
  const verify=(overrides={},policy=local)=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env,caseName:'current',...overrides},policy);
  assert.equal(verify().runtimeCommit,f.policy.current.commit);
  assert.throws(()=>verify({eventRoot:f.definition,env:{...env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/'+n+'/head'}}),/requires an exact merge checkout/);
  assert.throws(()=>verify({runtimeRoot:f.historicalRoot}),/served runtime commit/);
  assert.throws(()=>verify({},{...local,current:{...local.current,parents:[f.policy.current.commit]}}),/exact source anchor parents/);
  for(const change of [e=>e.number=527,e=>e.pull_request.head.ref='other/branch',e=>e.pull_request.head.repo.full_name='other/repo',
      e=>e.pull_request.base.repo.full_name='other/repo',e=>e.pull_request.base.sha=f.policy.current.commit]){
   const wrong=structuredClone(event);change(wrong);assert.throws(()=>verify({event:wrong}));
  }
 }finally{f.close();}
});


test('the motion kit checks use the exact current app, keeping independent historical lanes',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=MOTION_KIT_POLICY,n=p.pullRequest;
 assert.deepEqual(p.current.definitionChanges,['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']);
 assert.equal(p.current.commit,'4e83e4ac0d9aed152b44f1a6cd67e7dab83b5fa0');
 assert.equal(policyForPullRequest(n),p);
 assert.ok(caller.includes("number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main'"));
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 assert.match(runner,/node "\$DRIVERS\/manager-spacing\.mjs"/);
 for(const old of [POLICY,PARITY_POLICY,SERVICE_TOTALS_POLICY,PEOPLE_SERVICE_POLICY]){
  assert.equal(policyForPullRequest(old.pullRequest),old);
  assert.equal(runtimeFor('historical',p),old.historical);
  assert.notEqual(runtimeFor('current',p).commit,old.current.commit);
 }
 const f=fixture();try{
  const local={...p,base:f.policy.base,current:{...f.policy.current,parents:[f.policy.base.commit],definitionChanges:undefined},historical:f.policy.historical,manifest:f.policy.manifest};
  const event=structuredClone(f.event);event.number=n;event.pull_request.head.ref=local.branch;
  const env={...f.env,GITHUB_REF:'refs/pull/'+n+'/merge'};
  const verify=(overrides={},policy=local)=>verifyRouted({runtimeRoot:f.currentRoot,definitionRoot:f.definition,eventRoot:f.eventRoot,event,env,caseName:'current',...overrides},policy);
  assert.equal(verify().runtimeCommit,f.policy.current.commit);
  assert.throws(()=>verify({eventRoot:f.definition,env:{...env,GITHUB_SHA:f.head,GITHUB_REF:'refs/pull/'+n+'/head'}}),/requires an exact merge checkout/);
  assert.throws(()=>verify({runtimeRoot:f.historicalRoot}),/served runtime commit/);
  assert.throws(()=>verify({},{...local,current:{...local.current,parents:[f.policy.current.commit]}}),/exact source anchor parents/);
  for(const change of [e=>e.number=529,e=>e.pull_request.head.ref='other/branch',e=>e.pull_request.head.repo.full_name='other/repo',
      e=>e.pull_request.base.repo.full_name='other/repo',e=>e.pull_request.base.sha=f.policy.current.commit]){
   const wrong=structuredClone(event);change(wrong);assert.throws(()=>verify({event:wrong}));
  }
 }finally{f.close();}
});


test('month-end recap copy uses the exact current Pages runtime and preserves historical spacing',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=MONTH_END_RECAP_COPY_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(549),p);
 assert.equal(p.current.commit,'a80aef15bdbcecc1db77b1d951992fca24894c1f');
 assert.equal(p.base.commit,'b0a4fbae23ee97d3d3be87727d068df06c00e1f6');
 assert.deepEqual(p.current.parents,['69f0fde7ad4b89301e0945be8cb53e99880fd36e','276cbec2fe43715fbe38a49b3421bf6caea3bfbd']);
 assert.deepEqual(p.current.definitionChanges,['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']);
 assert.equal(p.requireMerge,true);
 assert.equal(p.qualification,POLICY.qualification);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 const route="number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
});

test('Sage font pair runs the exact current Pages source and preserves historical assets',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=SAGE_FONT_PAIR_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(550),p);
 assert.equal(p.current.commit,'5df6c722cc4d00f7f470c711cb14b33666dd6335');
 assert.deepEqual(p.current.parents,['56ba670a49847fd3e7086bdfe37350510ebf4d1c',p.base.commit]);
 assert.deepEqual(p.current.definitionChanges,['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']);
 assert.equal(p.requireMerge,true);
 assert.equal(p.qualification,POLICY.qualification);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 const route="number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
});

test('hero freshness routes the reviewed driver without allowing edits after qualification',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=HERO_FRESHNESS_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(554),p);
 assert.deepEqual(p.base,{commit:'643c9ea1e75bd7f3ec783d047bab6593426c4b10',tree:'6e00837841b528064efcce3955dd03f4b98cb5c1'});
 assert.deepEqual(p.current,{commit:'6cb1047c54f10154affa3acef9580c1a63ac1eee',tree:'53c3d6b5ab23ab7935d2b19b75b9181a9fa9f3d2',parents:[p.base.commit]});
 assert.equal(p.requireMerge,true);
 assert.equal(p.qualification,POLICY.qualification);
 assert.ok(!p.qualification.includes('scripts/hero-freshness.mjs'));
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 const route="number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
});

test('repeat printing qualifies the exact reviewed source and Scheduler pins',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=MONTH_END_RECAP_PRINT_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(555),p);
 assert.deepEqual(p.base,{commit:'a2e87863a158d089158263256b59b60135c1899d',tree:'91a4af619a0c81a7951e414b91dd403380e697ec'});
 assert.deepEqual(p.current,{commit:'446205e416981ea190a4f8d1c773d83cb4c645e2',tree:'08b0cc112efb02866d968f2f54b4fe2b08859cea',parents:['95cbffd7c3bc002f54a02065cb9c52162e18cd64']});
 assert.equal(p.requireMerge,true);
 assert.equal(p.qualification,POLICY.qualification);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 const route="number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 assert.ok(runner.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
});

test('mobile Daily Report admits only the reviewed source and all four spacing jobs',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=MOBILE_DAILY_REPORT_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(558),p);
 assert.equal(p.branch,'codex/mobile-manager-daily-activity');
 assert.deepEqual(p.base,{commit:'5fadca6a22d0df7aeb610416eaecc311626683eb',tree:'9e7a4859152933d8cfe9308b70f2bf1123b0826f'});
 assert.deepEqual(p.current,{commit:'989289fce40f7f16275c123a66b927e67e2f0c31',tree:'bf65f2fb03b802d89d18ef750858a9f3cef1ce76',parents:['6e9a47e873f01d671a3189a0b775e29d3e885ff7'],definitionChanges:['.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']});
 assert.match(p.current.commit,/^[a-f0-9]{40}$/);assert.match(p.current.tree,/^[a-f0-9]{40}$/);
 assert.equal(p.requireMerge,true);
 assert.deepEqual(p.qualification,['.github/workflows/manager-spacing.yml','.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 const route="number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 const checkout=runner.split('\n').find(line=>line.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'historical' && '"+p.historical.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'current' &&"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 const f=fixture();try{
  const good=structuredClone(f.event);good.number=n;good.pull_request.head.ref=p.branch;good.pull_request.base.sha=p.base.commit;
  assert.equal(validateEvent(good,f.env,p),good.pull_request);
  for(const change of [e=>e.number=557,e=>e.pull_request.head.ref='ordinary-branch',e=>e.pull_request.base.sha='c'.repeat(40),e=>e.pull_request.head.repo.full_name='other/repo']){
   const bad=structuredClone(good);change(bad);assert.throws(()=>validateEvent(bad,f.env,p));
  }
  assert.throws(()=>validateEvent(good,{...f.env,VITE_SCHEDULER_DRAFT_PILOT:'1'},p),/scheduler remains OFF/);
 }finally{f.close();}
});

test('mobile Daily Activity summary admits only the reviewed source and all four spacing jobs',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=MOBILE_DAILY_SUMMARY_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(559),p);
 assert.equal(p.branch,'codex/mobile-manager-activity-summary');
 assert.deepEqual(p.base,{commit:'21cb2218cad85b0c324bf96ac1e810045ab138c4',tree:'4eda469bd15f940dbd2aa579a4c064a70486e52b'});
 assert.deepEqual(p.current,{commit:'0a8a2cb1271b7711d7f2b7922c7c42ba3dfc4453',tree:'0dba7f8bc6144663ecc2c300c922fcd955fdf9a3',parents:['33a0f23f670d66a74d68808f75c08dc70650cafa']});
 assert.match(p.current.commit,/^[a-f0-9]{40}$/);assert.match(p.current.tree,/^[a-f0-9]{40}$/);
 assert.equal(p.requireMerge,true);
 assert.deepEqual(p.qualification,['.github/workflows/manager-spacing.yml','.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 const route="number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 const checkout=runner.split('\n').find(line=>line.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'historical' && '"+p.historical.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'current' &&"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 const f=fixture();try{
  const good=structuredClone(f.event);good.number=n;good.pull_request.head.ref=p.branch;good.pull_request.base.sha=p.base.commit;
  assert.equal(validateEvent(good,f.env,p),good.pull_request);
  for(const change of [e=>e.number=557,e=>e.pull_request.head.ref='ordinary-branch',e=>e.pull_request.base.sha='c'.repeat(40),e=>e.pull_request.head.repo.full_name='other/repo']){
   const bad=structuredClone(good);change(bad);assert.throws(()=>validateEvent(bad,f.env,p));
  }
  assert.throws(()=>validateEvent(good,{...f.env,VITE_SCHEDULER_DRAFT_PILOT:'1'},p),/scheduler remains OFF/);
 }finally{f.close();}
});

test('mobile Daily Activity rows admit only the reviewed source and all four spacing jobs',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=MOBILE_DAILY_ROWS_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(560),p);
 assert.equal(p.branch,'codex/mobile-manager-activity-rows');
 assert.deepEqual(p.base,{commit:'2ae0eb09b214be32e6ea2aa3890a89465780a410',tree:'68dadc513da80b9e169945de99fff55a60748feb'});
 assert.deepEqual(p.current,{commit:'55a440e26fcdd9005c8bc6259b2ff80d70dd3e22',tree:'c1f4bfaebf158943312261438d8ee377a660816b',parents:['2ae0eb09b214be32e6ea2aa3890a89465780a410']});
 assert.match(p.current.commit,/^[a-f0-9]{40}$/);assert.match(p.current.tree,/^[a-f0-9]{40}$/);
 assert.equal(p.requireMerge,true);
 assert.deepEqual(p.qualification,['.github/workflows/manager-spacing.yml','.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 const route="number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 const checkout=runner.split('\n').find(line=>line.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'historical' && '"+p.historical.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'current' &&"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 const f=fixture();try{
  const good=structuredClone(f.event);good.number=n;good.pull_request.head.ref=p.branch;good.pull_request.base.sha=p.base.commit;
  assert.equal(validateEvent(good,f.env,p),good.pull_request);
  for(const change of [e=>e.number=557,e=>e.pull_request.head.ref='ordinary-branch',e=>e.pull_request.base.sha='c'.repeat(40),e=>e.pull_request.head.repo.full_name='other/repo']){
   const bad=structuredClone(good);change(bad);assert.throws(()=>validateEvent(bad,f.env,p));
  }
  assert.throws(()=>validateEvent(good,{...f.env,VITE_SCHEDULER_DRAFT_PILOT:'1'},p),/scheduler remains OFF/);
 }finally{f.close();}
});

test('mobile Manager Rooms admit only the reviewed source and all four spacing jobs',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=MOBILE_MANAGER_ROOMS_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(562),p);
 assert.equal(p.branch,'codex/mobile-manager-rooms');
 assert.deepEqual(p.base,{commit:'034ba15698be308e84adbb9419625e9b478ffa74',tree:'8f0392aef905e2f499bb1dbf9dd7217f2bc2c4b7'});
 assert.deepEqual(p.current,{commit:'a868d9a22759f9570a9e9137b32274fed38746d3',tree:'558214e2bac4b7e4bb20842ce53c0d9c6d813dc7',parents:['034ba15698be308e84adbb9419625e9b478ffa74']});
 assert.match(p.current.commit,/^[a-f0-9]{40}$/);assert.match(p.current.tree,/^[a-f0-9]{40}$/);
 assert.equal(p.requireMerge,true);
 assert.deepEqual(p.qualification,['.github/workflows/manager-spacing.yml','.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 const route="number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 const checkout=runner.split('\n').find(line=>line.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'historical' && '"+p.historical.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'current' &&"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 const f=fixture();try{
  const good=structuredClone(f.event);good.number=n;good.pull_request.head.ref=p.branch;good.pull_request.base.sha=p.base.commit;
  assert.equal(validateEvent(good,f.env,p),good.pull_request);
  for(const change of [e=>e.number=557,e=>e.pull_request.head.ref='ordinary-branch',e=>e.pull_request.base.sha='c'.repeat(40),e=>e.pull_request.head.repo.full_name='other/repo']){
   const bad=structuredClone(good);change(bad);assert.throws(()=>validateEvent(bad,f.env,p));
  }
  assert.throws(()=>validateEvent(good,{...f.env,VITE_SCHEDULER_DRAFT_PILOT:'1'},p),/scheduler remains OFF/);
 }finally{f.close();}
});

test('fuller mobile Manager Rooms admit only the reviewed source and all four spacing jobs',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=MOBILE_MANAGER_ROOMS_PARITY_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(564),p);
 assert.equal(p.branch,'codex/mobile-manager-rooms-parity');
 assert.deepEqual(p.base,{commit:'4f3aa4a873d745063cb948bd4918d2d5195d4083',tree:'366e041f56f200aa5ff01d61df91e7c7fa032098'});
 assert.deepEqual(p.current,{commit:'a301955ee0ec5f4d26a25ff992cc065b084cc767',tree:'92b9f9fc142f5a0060c247741d7b1a8084ea48cd',parents:['4f3aa4a873d745063cb948bd4918d2d5195d4083']});
 assert.match(p.current.commit,/^[a-f0-9]{40}$/);assert.match(p.current.tree,/^[a-f0-9]{40}$/);
 assert.equal(p.requireMerge,true);
 assert.deepEqual(p.qualification,['.github/workflows/manager-spacing.yml','.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs']);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 const route="number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 const checkout=runner.split('\n').find(line=>line.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'historical' && '"+p.historical.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'current' &&"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 const f=fixture();try{
  const good=structuredClone(f.event);good.number=n;good.pull_request.head.ref=p.branch;good.pull_request.base.sha=p.base.commit;
  assert.equal(validateEvent(good,f.env,p),good.pull_request);
  for(const change of [e=>e.number=557,e=>e.pull_request.head.ref='ordinary-branch',e=>e.pull_request.base.sha='c'.repeat(40),e=>e.pull_request.head.repo.full_name='other/repo']){
   const bad=structuredClone(good);change(bad);assert.throws(()=>validateEvent(bad,f.env,p));
  }
  assert.throws(()=>validateEvent(good,{...f.env,VITE_SCHEDULER_DRAFT_PILOT:'1'},p),/scheduler remains OFF/);
 }finally{f.close();}
});

test('mobile Manager pill dock admit only the reviewed source and all four spacing jobs',()=>{
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 const p=MOBILE_MANAGER_PILL_DOCK_POLICY,n=p.pullRequest;
 assert.equal(policyForPullRequest(565),p);
 assert.equal(p.branch,'codex/mobile-manager-pill-dock');
 assert.deepEqual(p.base,{commit:'7f82e78263c4a4aa96a4bbe852eba2170febe5aa',tree:'fd441495f05ce0181cad97bcd1309e08a47e6ec3'});
 assert.deepEqual(p.current,{commit:'c8ace8b5eea3a5ab16fd4aa47cadaf09ef88b5bf',tree:'198ed88d2e343ea1ec7b7c2c609d07c3659083fd',parents:['5e57aeef0169359bf22f253ded946f2f8096d101','7f82e78263c4a4aa96a4bbe852eba2170febe5aa']});
 assert.match(p.current.commit,/^[a-f0-9]{40}$/);assert.match(p.current.tree,/^[a-f0-9]{40}$/);
 assert.equal(p.requireMerge,true);
 assert.deepEqual(p.qualification,['.github/workflows/manager-spacing.yml','.github/workflows/manager-hero-spacing.yml','scripts/manager-spacing-runtime.mjs','test/manager-spacing-runtime.test.mjs','scripts/manager-nav-current/color-phone.mjs']);
 assert.ok(!POLICY.qualification.includes('scripts/manager-nav-current/color-phone.mjs'));
 const color=fs.readFileSync(new URL('../scripts/manager-nav-current/color-phone.mjs',import.meta.url),'utf8');
 assert.ok(color.includes("const APPROVED_DOCK_SHA='"+p.current.commit+"';"));
 assert.ok(color.includes('const floatingDock=[APPROVED_DOCK_SHA,APPROVED_ASSOCIATE_SHA,APPROVED_DASHBOARD_SHA,APPROVED_PEOPLE_SHA,APPROVED_TARGETS_SHA,APPROVED_COACH_SHA,APPROVED_IMPORT_SHA,APPROVED_SCHEDULER_SHA,APPROVED_DASHBOARD_PARITY_SHA,APPROVED_GOAL_ROLLOVER_SHA,APPROVED_RECAP_PRINT_SHA,APPROVED_ROCKED_ICON_SHA].includes(process.env.SEARCH_RUNTIME_SHA) || videoRatesRuntime;'));
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 const route="number == "+n+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 const checkout=runner.split('\n').find(line=>line.includes("number == "+n+" && '"+p.current.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'historical' && '"+p.historical.commit+"'"));
 assert.ok(checkout?.includes("matrix.runtime == 'current' &&"));
 assert.match(runner,/engine: \[chromium, webkit\]/);
 assert.match(runner,/runtime: \[historical, current\]/);
 const f=fixture();try{
  const good=structuredClone(f.event);good.number=n;good.pull_request.head.ref=p.branch;good.pull_request.base.sha=p.base.commit;
  assert.equal(validateEvent(good,f.env,p),good.pull_request);
  for(const change of [e=>e.number=557,e=>e.pull_request.head.ref='ordinary-branch',e=>e.pull_request.base.sha='c'.repeat(40),e=>e.pull_request.head.repo.full_name='other/repo']){
   const bad=structuredClone(good);change(bad);assert.throws(()=>validateEvent(bad,f.env,p));
  }
  assert.throws(()=>validateEvent(good,{...f.env,VITE_SCHEDULER_DRAFT_PILOT:'1'},p),/scheduler remains OFF/);
 }finally{f.close();}
});

test('associate card qualification preserves the dock on the exact reviewed app only',()=>{
 const p=MOBILE_MANAGER_ASSOCIATE_CARD_POLICY;
 assert.equal(policyForPullRequest(566),p);
 assert.equal(p.branch,'codex/mobile-manager-associate-card');
 assert.deepEqual(p.base,{commit:'20afb7359c1321005a64f41c7c18d65f8020cb8f',tree:'96c44ce30beed624fe82378b9ed97cd7295b7eb6'});
 assert.deepEqual(p.current,{commit:'c1c0a488ad823ac7c255b8fc1c39438240f042f4',tree:'3cfb88f9cb11d59df4372ed3fa62bb4c0f9e2517',parents:['20afb7359c1321005a64f41c7c18d65f8020cb8f']});
 assert.equal(p.qualification,MOBILE_MANAGER_PILL_DOCK_POLICY.qualification);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(p.requireMerge,true);
 const driver=fs.readFileSync(new URL('../scripts/manager-nav-current/color-phone.mjs',import.meta.url),'utf8');
 assert.ok(driver.includes("const APPROVED_ASSOCIATE_SHA='"+p.current.commit+"';"));
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const route="number == "+p.pullRequest+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 assert.ok(runner.includes("number == "+p.pullRequest+" && '"+p.current.commit+"'"));
 const f=fixture();try{
  const good=structuredClone(f.event);good.number=p.pullRequest;good.pull_request.head.ref=p.branch;good.pull_request.base.sha=p.base.commit;
  assert.equal(validateEvent(good,f.env,p),good.pull_request);
  for(const change of [e=>e.number=565,e=>e.pull_request.head.ref='other',e=>e.pull_request.base.sha='c'.repeat(40)]){
   const bad=structuredClone(good);change(bad);assert.throws(()=>validateEvent(bad,f.env,p));
  }
 }finally{f.close();}
});

test('dashboard hero qualification retains historical spacing and pins the dashboard layout on the exact reviewed app only',()=>{
 const p=MOBILE_MANAGER_DASHBOARD_HERO_POLICY;
 assert.equal(policyForPullRequest(567),p);
 assert.equal(p.branch,'codex/mobile-manager-dashboard-hero');
 assert.deepEqual(p.base,{commit:'13852b9815887901b27bce03894d85d8d924f62f',tree:'f3267593e775d3e232a0550a2a88d4f436707f35'});
 assert.deepEqual(p.current,{commit:'6998f614dab8b4e1350ca2b2f0e87d2e2d16caf5',tree:'d05b6409eb67b939830d957cff11122fabecbf31',parents:['075d70da833ac7cdcd660334aef0ce82fdf1c1d7']});
 assert.deepEqual(p.qualification,[...MOBILE_MANAGER_ASSOCIATE_CARD_POLICY.qualification,'scripts/hero-freshness.mjs','scripts/daily-sales-integrity-probe.mjs']);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(p.requireMerge,true);
 const driver=fs.readFileSync(new URL('../scripts/manager-nav-current/color-phone.mjs',import.meta.url),'utf8');
 assert.ok(driver.includes("const APPROVED_DASHBOARD_SHA='"+p.current.commit+"';"));
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const route="number == "+p.pullRequest+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 assert.ok(runner.includes("number == "+p.pullRequest+" && '"+p.current.commit+"'"));
 const f=fixture();try{
  const good=structuredClone(f.event);good.number=p.pullRequest;good.pull_request.head.ref=p.branch;good.pull_request.base.sha=p.base.commit;
  assert.equal(validateEvent(good,f.env,p),good.pull_request);
  for(const change of [e=>e.number=565,e=>e.pull_request.head.ref='other',e=>e.pull_request.base.sha='c'.repeat(40)]){
   const bad=structuredClone(good);change(bad);assert.throws(()=>validateEvent(bad,f.env,p));
  }
 }finally{f.close();}
});

test('mobile People uses reviewed runtime and the existing historical baseline',()=>{
 const p=MOBILE_MANAGER_PEOPLE_POLICY;
 assert.equal(policyForPullRequest(569),p);
 assert.equal(p.branch,'codex/mobile-manager-associates-first');
 assert.equal(p.base.commit,'19f22198275471ee008b281c8e37f185abcc96bd');
 assert.equal(p.current.commit,'f00eda5756b2e0ad96dfe129c307302ae18142d8');
 assert.deepEqual(p.current.parents,[p.base.commit]);
 assert.equal(p.requireMerge,true);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 assert.ok(p.qualification.includes('scripts/mobile-people-probe.mjs'));
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const route="number == "+p.pullRequest+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 assert.ok(runner.includes("number == "+p.pullRequest+" && '"+p.current.commit+"'"));
 assert.ok(runner.includes('node "$DRIVERS/mobile-people-probe.mjs"'));
});

test('mobile Targets qualifies only the reviewed product and exact branch',()=>{
 const p=MOBILE_MANAGER_TARGETS_POLICY;
 assert.equal(policyForPullRequest(573),p);
 assert.equal(p.workLogBlob,'880c9263ebd4aad51d110f20bf24b8f2338c9161');
 assert.ok(p.qualification.includes('docs/in-flight.md')&&p.current.definitionChanges.includes('docs/in-flight.md'));
 assert.equal(p.branch,'codex/mobile-manager-targets');
 assert.equal(p.current.commit,'42d838a3e363005c0ff6b94a121b705c21f379ce');
 assert.deepEqual(p.current.parents,[p.base.commit]);
 assert.equal(p.requireMerge,true);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 assert.equal(p.manifest,POLICY.manifest);
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const route="number == "+p.pullRequest+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 assert.ok(runner.includes("number == "+p.pullRequest+" && '"+p.current.commit+"'"));
});

test('mobile Coach qualifies only the reviewed product and exact branch',()=>{
 const p=MOBILE_MANAGER_COACH_POLICY;
 assert.equal(policyForPullRequest(574),p);
 assert.equal(p.branch,"codex/mobile-manager-coaching-return");
 assert.deepEqual(p.base,{commit:"054f87baff42f69494446d88fdaf27541bad1add",tree:"aec950b5b7cedf74bea14af2b5f0375535d15951"});
 assert.deepEqual(p.current,{commit:"77543bae26b6d88b08dd10f9a1e31f9102ca2cb9",tree:"7343d6ce6a4cf84402fcb062d5d376b6a0c8dd56",parents:[p.base.commit],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-nav-current/manager-selector.mjs", "scripts/hero-freshness.mjs", "docs/in-flight.md"]});
 assert.equal(p.workLogBlob,"bcc0d07d98e855e7e1d2fa82465510516d6e7107");
 assert.equal(p.requireMerge,true);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(p.qualification,MOBILE_MANAGER_TARGETS_POLICY.qualification);
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 assert.equal(caller.split("(github.event_name == 'pull_request' && github.event.pull_request.number == 574 && github.head_ref == 'codex/mobile-manager-coaching-return' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository)").length-1,2);
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 assert.ok(runner.includes("github.event.pull_request.number == 574 && '77543bae26b6d88b08dd10f9a1e31f9102ca2cb9'"));
 assert.ok(runner.includes("TARGETS_PAGES_RUNTIME: ${{ github.event.pull_request.number == 570 || github.event.pull_request.number == 573 || github.event.pull_request.number == 574 || github.event.pull_request.number == 575 || github.event.pull_request.number == 588 || github.event.pull_request.number == 604 || github.event.pull_request.number == 606 || github.event.pull_request.number == 616 || github.event.pull_request.number == 629 || github.event.pull_request.number == 647 || github.event.pull_request.number == 654 || github.event.pull_request.number == 669 }}"));
});

test('mobile Import qualifies only the reviewed product and exact branch',()=>{
 const p=MOBILE_MANAGER_IMPORT_POLICY;
 assert.equal(policyForPullRequest(575),p);
 assert.equal(p.branch,"codex/mobile-manager-import");
 assert.deepEqual(p.base,{commit:"d3d4a161ffeb951d4d2f51de720526a882145d89",tree:"d5fbc947933b59eeb98f909d4fbd1871c5cb5b2b"});
 assert.deepEqual(p.current,{commit:"38168fd65c5fed0572f8b5a566e5ca16e57d1df3",tree:"404058c57ac2f55989ab8ce8ee04f7ca57c64aab",parents:[p.base.commit],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-nav-current/manager-selector.mjs", "scripts/hero-freshness.mjs", "docs/in-flight.md"]});
 assert.equal(p.workLogBlob,"dc659c9f4eb4cf43f75ec38fe43623c7fa7281aa");
 assert.equal(p.requireMerge,true);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(p.qualification,MOBILE_MANAGER_COACH_POLICY.qualification);
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 assert.equal(caller.split("(github.event_name == 'pull_request' && github.event.pull_request.number == 575 && github.head_ref == 'codex/mobile-manager-import' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository)").length-1,2);
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 assert.ok(runner.includes("github.event.pull_request.number == 575 && '38168fd65c5fed0572f8b5a566e5ca16e57d1df3'"));
 assert.ok(runner.includes("TARGETS_PAGES_RUNTIME: ${{ github.event.pull_request.number == 570 || github.event.pull_request.number == 573 || github.event.pull_request.number == 574 || github.event.pull_request.number == 575 || github.event.pull_request.number == 588 || github.event.pull_request.number == 604 || github.event.pull_request.number == 606 || github.event.pull_request.number == 616 || github.event.pull_request.number == 629 || github.event.pull_request.number == 647 || github.event.pull_request.number == 654 || github.event.pull_request.number == 669 }}"));
});

test('Scheduler publish spacing uses the exact product snapshot and existing flag-off history',()=>{
 const p=SCHEDULER_PUBLISH_SPACING_POLICY;
 assert.equal(policyForPullRequest(570),p);
 assert.equal(p.branch,'claude/project-thread-fo7ee8');
 assert.deepEqual(p.base,{commit:'7a4be969a08c7ce6a77ba66e5fb8010cb9c59b1e',tree:'2a15541d4a63d806f2a577482edb30614d418333'});
 assert.deepEqual(p.current,{commit:'bf5a71fbfd9fa5718a2eef45c26d8c7e38af0c6d',tree:'0e74f27bbf90223c00bdf732595b3fbc7230cc87',parents:['73c67cdc7b777e96825bb59240ca8cf337657bd4'],definitionChanges:['.github/workflows/manager-hero-spacing.yml', 'scripts/manager-spacing-runtime.mjs', 'test/manager-spacing-runtime.test.mjs', 'scripts/hero-freshness.mjs', 'scripts/manager-nav-current/color-phone.mjs', 'scripts/manager-nav-current/manager-spacing.mjs', 'scripts/manager-nav-current/manager-selector.mjs']});
 assert.equal(p.requireMerge,true);
 assert.equal(runtimeFor('historical',p),POLICY.historical);
 assert.equal(p.manifest,POLICY.manifest);
 const caller=fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml',import.meta.url),'utf8');
 const route="number == "+p.pullRequest+" && github.head_ref == '"+p.branch+"' && github.base_ref == 'main' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository";
 assert.equal(caller.split(route).length-1,2);
 const runner=fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml',import.meta.url),'utf8');
 assert.ok(runner.includes("number == "+p.pullRequest+" && '"+p.current.commit+"'"));
 for(const driver of ['scripts/hero-freshness.mjs','scripts/manager-nav-current/color-phone.mjs','scripts/manager-nav-current/manager-spacing.mjs','scripts/manager-nav-current/manager-selector.mjs']){
  const source=fs.readFileSync(new URL('../'+driver,import.meta.url),'utf8');
  assert.ok(source.includes(p.current.commit),'exact Scheduler product SHA in '+driver);
 }
 const f=fixture();
 try{
  const event=structuredClone(f.event);
  event.number=p.pullRequest;event.pull_request.head.ref=p.branch;event.pull_request.base.sha=p.base.commit;
  assert.equal(validateEvent(event,f.env,p),event.pull_request);
  assert.throws(()=>validateEvent(event,{...f.env,VITE_SCHEDULER_CALENDAR:'1'},p),/scheduler remains OFF/);
  event.pull_request.base.sha=f.policy.base.commit;
  assert.throws(()=>validateEvent(event,f.env,p),/exact reviewed base/);
 }finally{f.close();}
});

test("Dashboard parity qualifies only its exact product snapshot",()=>{
 const p=MOBILE_MANAGER_DASHBOARD_PARITY_POLICY;
 assert.equal(policyForPullRequest(588),p);
 assert.equal(p.requireMerge,true);
 assert.equal(p.manifest,POLICY.manifest);
 assert.equal(p.workLogBlob,'208a859f9368c6ddd0ec7eafd47a909630b1b56a');
 assert.deepEqual(p.base,{commit:"b1df6ecae1cc8019eb233c3317de6ba11dd0c4d7",tree:"ecc2d2d5e15243439937ae84645a0220763fe2d5"});
 assert.deepEqual(p.current,{commit:"ef5c5d550aeb479c842eaf157ff6b88f2b3f7d0c",tree:"fe127583b102e822be7cf0e6f0a482ac1caff90b",parents:["f1e77412aaaa080b0dbc39bc5268d3e84e7677f2"],definitionChanges:[".github/workflows/manager-spacing.yml", ".github/workflows/manager-hero-spacing.yml", "scripts/manager-spacing-runtime.mjs", "test/manager-spacing-runtime.test.mjs", "scripts/manager-nav-current/color-phone.mjs", "scripts/manager-nav-current/manager-spacing.mjs", "scripts/manager-nav-current/manager-selector.mjs", "scripts/hero-freshness.mjs", "docs/in-flight.md"]});
 const caller=fs.readFileSync(new URL("../.github/workflows/manager-spacing.yml",import.meta.url),"utf8");
 assert.equal(caller.split("github.event.pull_request.number == 588 && github.head_ref == 'codex/mobile-manager-dashboard-parity'").length-1,2);
 const workflow=fs.readFileSync(new URL("../.github/workflows/manager-hero-spacing.yml",import.meta.url),"utf8");
 assert.ok(workflow.includes("github.event.pull_request.number == 588 && '"+p.current.commit+"'"));
});

test("goal rollover qualifies the exact reviewed snapshot across four spacing legs", () => {
 const p = policyForPullRequest(604);
 assert.equal(p.current.commit, '568d272af3044f2a8539572bc9ae1c16c388339d');
 assert.equal(p.base.commit, '2ad34cfa4c5b87bad953a7c52968b015c33f0772');
 assert.equal(p.historical, POLICY.historical);
 assert.equal(p.manifest, POLICY.manifest);
 assert.equal(p.requireMerge, true);
 const caller = fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml', import.meta.url), 'utf8');
 assert.equal(caller.split("number == 604 && github.head_ref == '" + p.branch + "' && github.base_ref == 'main'").length - 1, 2);
 const runner = fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml', import.meta.url), 'utf8');
 assert.ok(runner.includes("number == 604 && '" + p.current.commit + "'"));
 assert.match(runner, /engine: \[chromium, webkit\]/);
 assert.match(runner, /runtime: \[historical, current\]/);
});

test("recap print qualifies the exact product and preserves the frozen runtime", () => {
 const p = policyForPullRequest(606);
 assert.equal(p.current.commit, '8ac967c34d7262e95504152f600ceaf6f69280a4');
 assert.equal(p.base.commit, '5b8c45e848b3a7ec23ef61670886c13b02eaad9b');
 assert.equal(p.historical, POLICY.historical);
 assert.equal(p.manifest, POLICY.manifest);
 assert.equal(p.requireMerge, true);
 const caller = fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml', import.meta.url), 'utf8');
 assert.equal(caller.split("number == 606 && github.head_ref == '" + p.branch + "' && github.base_ref == 'main'").length - 1, 2);
 const runner = fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml', import.meta.url), 'utf8');
 assert.ok(runner.includes("number == 606 && '" + p.current.commit + "'"));
 assert.match(runner, /engine: \[chromium, webkit\]/);
 assert.match(runner, /runtime: \[historical, current\]/);
});

test("Manager RockEd icon qualifies the exact product and preserves the frozen runtime", () => {
 const p = policyForPullRequest(616);
 assert.equal(p.branch, 'codex/manager-rocked-icon-parity');
 assert.deepEqual(p.base, {commit:'92cf6e69d09e84953ed43844433dcfbe3940827c',tree:'e9106249779a67b9679106a93f18f15994904526'});
 assert.deepEqual(p.current, {commit:'7eb514dae1ae55eb5f3e866ac766ade1a4f0910f',tree:'dbb4969f4e7e354693a733266105ed1eb8dcdc02',parents:['6aec828221e651e6f4570f5c242d2e06d5537390','92cf6e69d09e84953ed43844433dcfbe3940827c'],definitionChanges:[".github/workflows/manager-spacing.yml",".github/workflows/manager-hero-spacing.yml","scripts/manager-spacing-runtime.mjs","test/manager-spacing-runtime.test.mjs","scripts/hero-freshness.mjs","scripts/manager-nav-current/color-phone.mjs","scripts/manager-nav-current/manager-spacing.mjs","scripts/manager-nav-current/manager-selector.mjs"]});
 assert.equal(p.workLogBlob, '5c7881ca89bad8c514b2f7032364ad8f0f9a9e12');
 assert.equal(p.historical, POLICY.historical);
 assert.equal(p.manifest, POLICY.manifest);
 assert.equal(p.requireMerge, true);
 const caller = fs.readFileSync(new URL('../.github/workflows/manager-spacing.yml', import.meta.url), 'utf8');
 assert.equal(caller.split("number == 616 && github.head_ref == '" + p.branch + "' && github.base_ref == 'main'").length - 1, 2);
 const runner = fs.readFileSync(new URL('../.github/workflows/manager-hero-spacing.yml', import.meta.url), 'utf8');
 assert.ok(runner.includes("number == 616 && '" + p.current.commit + "'"));
 assert.match(runner, /engine: \[chromium, webkit\]/);
 assert.match(runner, /runtime: \[historical, current\]/);
});

test('manager video rates route separate exact current and historical source trees', () => {
 const p = policyForPullRequest(629);
 assert.equal(p.branch, 'codex/manager-video-store-rates');
 assert.equal(p.base.commit, '78745b37fd55b659e4c8bc5f023fa2f6211b88f5');
 assert.deepEqual(p.eventBaseSnapshot, {
  commit:'8d444f0031a156ae0dcc40d25ec560ae6b227120',
  tree:'62b590311719392b4f2ca00e717ae9929a054f09',
  reviewedBaseParents:['ef9781e05b19c6393b8f0e382271de4bf5880d2f','83d65c0e8759d57a38121a79955d0006471da07e'],
 });
 assert.equal(p.current.commit, 'fcad5d166fd5f5be7cc4ab6905c4d7bcdc37e415');
 assert.equal(p.current.tree, '80d4155c9ae4e08c2606cdd1ee875aa76b1ddbc9');
 assert.deepEqual(p.current.parents, ['30c756869bc158ec5925f1b4d79e159a3bd49f17','78745b37fd55b659e4c8bc5f023fa2f6211b88f5']);
 assert.deepEqual(p.historical, policyForPullRequest(616).historical);
 assert.deepEqual(p.manifest, policyForPullRequest(616).manifest);
 const caller  = fs.readFileSync('.github/workflows/manager-spacing.yml', 'utf8');
 const runner  = fs.readFileSync('.github/workflows/manager-hero-spacing.yml', 'utf8');
 assert.equal(caller.split("number == 629 && github.head_ref == '" + p.branch + "' && github.base_ref == 'main'").length - 1, 2);
 assert.ok(runner.includes("number == 629 && '" + p.current.commit + "'"));
 assert.equal(p.requireMerge, true);
});

test('Manager caption cleanup uses the exact routed hero qualification', () => {
 const p = policyForPullRequest(647);
 assert.equal(p.branch, 'codex/manager-video-quiet-rings');
 assert.equal(p.base.commit, '0c8536411765b7950c68a61976407d9d01967e94');
 assert.equal(p.current.commit, 'fc0416c6f15061462273cb1751fc4a0af9c6d0f0');
 assert.equal(p.current.tree, 'f476b976785cb446ff5bee79729a12c498f5ef7d');
 assert.deepEqual(p.current.parents, ['67198f9784cd4abe47f16e2fd11fe150f0e7966f']);
 assert.deepEqual(p.historical, policyForPullRequest(629).historical);
 assert.deepEqual(p.manifest, policyForPullRequest(629).manifest);
 assert.equal(p.requireMerge, true);
 const caller = fs.readFileSync('.github/workflows/manager-spacing.yml', 'utf8');
 const runner = fs.readFileSync('.github/workflows/manager-hero-spacing.yml', 'utf8');
 assert.equal(caller.split("number == 647 && github.head_ref == '" + p.branch + "' && github.base_ref == 'main'").length - 1, 2);
 assert.ok(runner.includes("number == 647 && '" + p.current.commit + "'"));
 const targets = runner.split('\n').find(line=>line.includes('TARGETS_PAGES_RUNTIME:'));
 assert.ok(targets.includes('github.event.pull_request.number == 647'));
});

test('Manager independent video rows uses the exact routed hero qualification', () => {
 const p = policyForPullRequest(654);
 assert.equal(p.branch, 'codex/manager-independent-video-rows');
 assert.equal(p.base.commit, '534669b850b564d75efb3586ec3beea50b9a1811');
 assert.equal(p.current.commit, 'aff5f1b3d33ac5ace45df822c789ef1a5aa3a4bb');
 assert.equal(p.current.tree, '96534cc84328325573246b80fab3feda35480a24');
 assert.deepEqual(p.current.parents, ['534669b850b564d75efb3586ec3beea50b9a1811']);
 assert.deepEqual(p.historical, policyForPullRequest(629).historical);
 assert.deepEqual(p.manifest, policyForPullRequest(629).manifest);
 assert.equal(p.requireMerge, true);
 const caller = fs.readFileSync('.github/workflows/manager-spacing.yml', 'utf8');
 const runner = fs.readFileSync('.github/workflows/manager-hero-spacing.yml', 'utf8');
 assert.equal(caller.split("number == 654 && github.head_ref == '" + p.branch + "' && github.base_ref == 'main'").length - 1, 2);
 assert.ok(runner.includes("number == 654 && '" + p.current.commit + "'"));
 const targets = runner.split('\n').find(line=>line.includes('TARGETS_PAGES_RUNTIME:'));
 assert.ok(targets.includes('github.event.pull_request.number == 654'));
});

test('Shared Sales badges uses the exact routed hero qualification', () => {
 const p = policyForPullRequest(669);
 assert.equal(p.branch, 'codex/shared-sales-badges-default-off');
 assert.equal(p.base.commit, '93a8262e51c157acb9b0ad69f9cd63b1a4a19b13');
 assert.equal(p.current.commit, '7c99c42a972ea18f040e786a43265ff68cf09812');
 assert.equal(p.current.tree, '18ba9e80cebef087fb5017cdfa865f8351c135cc');
 assert.deepEqual(p.current.parents, ['49ce0b5f48c4faccd0158ba3c208762420b9167b','93a8262e51c157acb9b0ad69f9cd63b1a4a19b13']);
 assert.deepEqual(p.historical, policyForPullRequest(629).historical);
 assert.deepEqual(p.manifest, policyForPullRequest(629).manifest);
 assert.equal(p.requireMerge, true);
 const caller = fs.readFileSync('.github/workflows/manager-spacing.yml', 'utf8');
 const runner = fs.readFileSync('.github/workflows/manager-hero-spacing.yml', 'utf8');
 assert.equal(caller.split("number == 669 && github.head_ref == '" + p.branch + "' && github.base_ref == 'main'").length - 1, 2);
 assert.ok(runner.includes("number == 669 && '" + p.current.commit + "'"));
 const targets = runner.split('\n').find(line=>line.includes('TARGETS_PAGES_RUNTIME:'));
 assert.ok(targets.includes('github.event.pull_request.number == 669'));
});
