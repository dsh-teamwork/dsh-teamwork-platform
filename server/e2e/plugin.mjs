// The DSH plugin, unchanged, against a running Go server: the plugin's own
// TeamworkClient and loopback listener (../dsh-teamwork, or $DSH_TEAMWORK_PLUGIN)
// sign in, sync and call a model, with this script standing in for the
// person's browser. Run by e2e_test.go, which starts the server and a stub
// provider; see docs/tech/go-server.md, phase 1.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { mkdir,writeFile,readFile,rm,stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { BASE, STUB_URL, PLUGIN } = process.env;
const { TeamworkClient } = await import(pathToFileURL(join(PLUGIN, 'lib/client.js')).href);
const { platformAdapter, teamProvider } = await import(pathToFileURL(join(PLUGIN, 'lib/platform-models.js')).href);
const { listenForCode } = await import(pathToFileURL(join(PLUGIN, 'lib/login-callback.js')).href);

// A browser that keeps the cookies returned for this origin, including updates and removals.
const browserWith = (cookies) => async function browser(path, body, method = body === undefined ? 'GET' : 'POST') {
  const cookie = [...cookies.values()].join('; ');
  const response = await fetch(`${BASE}/api/${path}`, {
    method,
    headers: { Origin: BASE, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const set of response.headers.getSetCookie()) {
    const [pair, ...attributes] = set.split(';');
    const name = pair.slice(0, pair.indexOf('='));
    if (attributes.some(attribute => attribute.trim().toLowerCase() === 'max-age=0')) cookies.delete(name);
    else cookies.set(name, pair);
  }
  const text = await response.text();
  if (!response.ok) throw new Error(`${path}: ${response.status} ${text}`);
  return text ? JSON.parse(text) : null;
};
const adminCookies = new Map();
const browser = browserWith(adminCookies);

// The admin claims the instance and sets a team up.
await browser('auth/setup', { email: 'admin@example.com', password: 'correct horse battery' });
const team = await browser('teams', { name: 'Core' });
await browser(`teams/${team.id}/providers`, { name: 'stub', baseUrl: STUB_URL, apiKey: 'sk-e2e' });
const model = await browser(`teams/${team.id}/configs`, { kind: 'model', name: 'Stub', data: { provider: 'stub', model: 'stub-model', contextWindow: 4096, maxTokens: 512, reasoningEfforts: ['low', 'high'] } });
// Every call needs a rate (ADR 0050); zero is one.
await browser(`teams/${team.id}/model-rates/${model.id}`, { revision: 0, basis: 'cost', input: '0', cacheRead: '0', cacheWrite: '0', output: '0' }, 'PUT');

// Signing in from the panel: the plugin listens on loopback and prints /plugin?…
const client = new TeamworkClient(BASE, join(mkdtempSync(join(tmpdir(), 'dsh-e2e-')), 'cache.json'));
let redeemed;
const signedIn = new Promise((resolve, reject) => (redeemed = { resolve, reject }));
const callback = await listenForCode(async (code) => {
  try {
    await client.completeLogin(code);
    redeemed.resolve();
  } catch (error) {
    redeemed.reject(error);
    throw error;
  }
});
const link = new URL(client.beginLogin(callback.uri));
assert.equal(link.pathname, '/plugin');

// The person presses Authorize; the browser follows the code back to the plugin.
const minted = await browser('auth/plugin/code', { challenge: link.searchParams.get('challenge'), redirectUri: link.searchParams.get('redirect_uri') });
assert.equal(minted.returnTo?.to, 'dsh');
const back = new URL(minted.returnTo.url);
back.searchParams.set('code', minted.code);
const landed = await fetch(back);
assert.equal(landed.status, 200, 'the loopback listener took the code');
await signedIn;
assert.ok(client.authenticated());

// A sync: parsed by the plugin's own snapshot schema.
const snapshot = await client.sync();
assert.equal(snapshot.teams.length, 1);
assert.equal(snapshot.teams[0].teamId, team.id);
assert.deepEqual(snapshot.teams[0].configs.filter(c=>c.kind==='model').map(c => [c.id, c.modelId]), [[model.id, 'stub-model']]);
assert.equal(snapshot.teams[0].configs.filter(c=>c.builtin==='team-assistant' && c.kind==='preset').length,1);

// A team model, called the way DSH calls it through the plugin: its team in the path, its model id as the model.
const call = () =>
  fetch(`${client.endpoint}/api/llm/teams/${team.id}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${client.platformCredential()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: model.modelId, messages: [{ role: 'user', content: 'hi' }] }),
  });
const plain = await call();
assert.equal(plain.status, 200);
assert.equal((await plain.json()).choices[0].message.content, 'hello');
const adapter = platformAdapter(client);
const provider = teamProvider(team.id);
const info = await adapter.resolveModel(provider, model.modelId);
assert.deepEqual(info.reasoning.efforts.map(({ id }) => id), ['low', 'high']);
let text = '';
for await (const chunk of adapter.stream({
  provider, model: model.modelId, reasoningEffort: 'high',
  messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
})) {
  if (chunk.type === 'text-delta') text += chunk.text;
  if (chunk.type === 'finish') assert.notEqual(chunk.reason.kind, 'error');
}
assert.equal(text, 'hi');


// Exercise the plugin's actual local preparation, upload, recommendation and download path.
const workspace=mkdtempSync(join(tmpdir(),'teamwork-share-e2e-'));
let prepared;
try {
 const directory=join(workspace,'plugin');await mkdir(directory);
 await writeFile(join(directory,'package.json'),JSON.stringify({name:'teamwork-e2e-private',version:'1.0.0',type:'module',main:'index.js',files:['index.js']}));
 await writeFile(join(directory,'index.js'),'export function apply() {}');
 const {preparePlugin}=await import(pathToFileURL(join(PLUGIN,'lib/local-share.js')).href);
 prepared=await preparePlugin(workspace,'plugin',new AbortController().signal);
 const published=await client.publishPlugin(team.id,await readFile(prepared.path),prepared.sha256,{name:'Private fixture',description:'Actual client upload',baseVersion:0},new AbortController().signal);
 assert.equal(published.version,1);
 // This DSH never reached the relay, so the server knows no computer to install it on (ADR 0098): it syncs nowhere,
 // and an admin's recommendation is a label that installs nothing.
 assert(!(await client.sync()).teams[0].configs.some(c=>c.id===published.id));
 await browser(`teams/${team.id}/recommendations/${published.id}`,{version:published.version},'PUT');
 assert(!(await client.sync()).teams[0].configs.some(c=>c.id===published.id));
 const catalogue=await browser(`teams/${team.id}/configs`);
 const shared=catalogue.find(c=>c.id===published.id);assert.equal(shared?.recommendedVersion,published.version);
 const downloaded=await client.downloadPackage(team.id,shared.data.packageId,shared.data.sha256);
 assert.deepEqual(await readFile(downloaded),await readFile(prepared.path));
 console.log('private plugin e2e ok: prepared, published, recommended without installing, and downloaded exact bytes');
} finally {if(prepared)await rm(prepared.directory,{recursive:true,force:true});await rm(workspace,{recursive:true,force:true});}

// A team skill (docs/tech/team-catalogue.md): packed by the plugin's own code, published from the browser, then
// installed as a computer that has it does, downloading and unpacking the server's bytes and registering them with DSH.
// This DSH never reached the relay, so it is handed the snapshot a computer with the skill installed receives.
const skillSpace=mkdtempSync(join(tmpdir(),'teamwork-skill-e2e-'));
try {
 const {packSkill}=await import(pathToFileURL(join(PLUGIN,'lib/skill-archive.js')).href);
 const {TeamSkills}=await import(pathToFileURL(join(PLUGIN,'lib/team-skills.js')).href);
 await mkdir(join(skillSpace,'source','scripts'),{recursive:true});
 await writeFile(join(skillSpace,'source','SKILL.md'),'---\nname: release-notes\ndescription: Write release notes from merged pull requests.\n---\nRead the merges, then write.\n');
 await writeFile(join(skillSpace,'source','scripts','collect.sh'),'git log --merges\n');
 const response=await fetch(`${BASE}/api/teams/${team.id}/skill-archives`,{method:'POST',headers:{Origin:BASE,'Content-Type':'application/octet-stream',Cookie:[...adminCookies.values()].join('; ')},body:await packSkill(join(skillSpace,'source'))});
 assert.equal(response.status,201);
 const archive=await response.json();
 const skill=await browser(`teams/${team.id}/configs`,{kind:'skill',name:'Release notes',memberAsset:true,data:{archiveId:archive.id,sha256:archive.sha256,name:archive.name,description:archive.description}});
 assert.deepEqual(skill.data.files.sort(),['SKILL.md','scripts/collect.sh']);
 const registered=[];
 const skills=new TeamSkills(join(skillSpace,'installed'),(teamId,id,digest)=>client.downloadSkill(teamId,id,digest),message=>assert.fail(message));
 skills.attachTeam(`${team.id}-other`,{register:()=>assert.fail('skill reached another team')});
 skills.attachTeam(team.id,{register:s=>{registered.push(s);return()=>registered.splice(registered.indexOf(s),1);}});
 await skills.apply({teams:[{teamId:team.id,configs:[skill]}]});
 assert.deepEqual(registered.map(s=>[s.name,s.source]),[['release-notes','teamwork']]);
 assert.match(await readFile(join(registered[0].resourceBase.path,'scripts','collect.sh'),'utf8'),/git log/);
 await skills.apply({teams:[{teamId:team.id,configs:[]}]});
 assert.equal(registered.length,0);
 await assert.rejects(stat(join(skillSpace,'installed',team.id)));
 console.log('team skill e2e ok: packed, published, downloaded, unpacked and registered, then removed');
} finally {await rm(skillSpace,{recursive:true,force:true});}

// A team MCP server (ADR 0100): published from the browser as a template, read by the plugin's own snapshot schema,
// and registered with DSH's MCP manager once the member's credential is in DSH's store, under the team's own name.
// A literal secret in a header is refused before it is stored.
const mcpSpace=mkdtempSync(join(tmpdir(),'teamwork-mcp-e2e-'));
try {
 const {snapshotSchema}=await import(pathToFileURL(join(PLUGIN,'lib/client.js')).href);
 const {TeamMcp,credentialName}=await import(pathToFileURL(join(PLUGIN,'lib/team-mcp.js')).href);
 const template={serverName:'team-docs',url:'https://mcp.example.com/mcp',headers:{Authorization:'Bearer ${credential:DOCS_TOKEN}'},credentials:[{ref:'DOCS_TOKEN',label:'Docs token'}]};
 await assert.rejects(browser(`teams/${team.id}/configs`,{kind:'mcp',name:'Leaky',memberAsset:true,data:{...template,headers:{Authorization:'Bearer sk-live'},credentials:[]}}),/400/);
 const server=await browser(`teams/${team.id}/configs`,{kind:'mcp',name:'Team docs',memberAsset:true,data:template});
 const snapshot=snapshotSchema.parse({teams:[{teamId:team.id,teamName:'Core',role:'admin',configs:[server]}]});
 const store=new Map(),registered=new Map();
 const mcp=new TeamMcp(join(mcpSpace,'teamwork-mcp.json'),message=>assert.fail(message));
 mcp.attachPreset(`${team.id}-other`,()=>assert.fail('connector reached another team'));
 mcp.attachPreset(team.id,(name,entry)=>{registered.set(name,entry);return()=>registered.delete(name);});
 await mcp.attach({register:()=>assert.fail('connector registered globally'),list:()=>[]},
  {describe:async ref=>({configured:store.has(ref)}),set:async(ref,value)=>{store.set(ref,value);},unset:async ref=>{store.delete(ref);}});
 await mcp.apply(snapshot);
 assert.equal(registered.size,0);
 await mcp.setCredential(team.id,server.id,'DOCS_TOKEN','mcp-secret');
 const name=credentialName(team.id,server.id,'DOCS_TOKEN');
 assert.equal(store.get(name),'mcp-secret');
 assert.deepEqual(registered.get('team-docs').headers,{Authorization:`Bearer \${credential:${name}}`});
 assert.ok(!JSON.stringify(await browser(`teams/${team.id}/configs`)).includes('mcp-secret'));
 console.log('team MCP e2e ok: a template published, a literal secret refused, registered once its credential was set');
 // A starter preset that starts read-only reaches the plugin's snapshot with its sandbox (docs/tech/team-catalogue.md).
 const qa=(await browser(`teams/${team.id}/starter`)).find(item=>item.data.sandbox==='read-only');
 assert.ok(qa,'the starter set holds a read-only preset');
 const imported=await browser(`teams/${team.id}/configs`,{kind:qa.kind,name:qa.name,data:qa.data});
 const parsed=snapshotSchema.parse({teams:[{teamId:team.id,teamName:'Core',role:'admin',configs:[imported]}]});
 assert.equal(parsed.teams[0].configs[0].data.sandbox,'read-only');
} finally {await rm(mcpSpace,{recursive:true,force:true});}

// An artifact, as the plugin's teamwork_artifact tool publishes one (docs/tech/artifacts.md): its own file collection and upload,
// then the browser opens both versions through view addresses, and finds the first unchanged.
const artifactSpace=mkdtempSync(join(tmpdir(),'teamwork-artifact-e2e-'));
try {
 const {artifactFiles}=await import(pathToFileURL(join(PLUGIN,'lib/artifact-tool.js')).href);
 await mkdir(join(artifactSpace,'report'));
 await writeFile(join(artifactSpace,'report','index.html'),'<link rel="stylesheet" href="style.css"><h1>v1</h1>');
 await writeFile(join(artifactSpace,'report','style.css'),'h1{color:red}');
 const meta={kind:'html',note:'first',sessionId:'session-e2e',computer:'e2e'};
 const first=await client.publishArtifact(team.id,{...meta,title:'Q4 report'},await artifactFiles(artifactSpace,'html',undefined,'report'),new AbortController().signal);
 assert.equal(first.version,1);
 await writeFile(join(artifactSpace,'report','index.html'),'<link rel="stylesheet" href="style.css"><h1>v2</h1>');
 const second=await client.publishArtifact(team.id,{...meta,artifactId:first.id,baseVersion:1,note:'second'},await artifactFiles(artifactSpace,'html',undefined,'report'),new AbortController().signal);
 assert.equal(second.version,2);
 await assert.rejects(client.publishArtifact(team.id,{...meta,artifactId:first.id,baseVersion:1},await artifactFiles(artifactSpace,'html',undefined,'report'),new AbortController().signal),e=>e.code==='artifact_stale');
 for (const [n,heading] of [[1,'v1'],[2,'v2']]) {
  const view=await browser(`teams/${team.id}/artifacts/${first.id}/versions/${n}/view`,{});
  const served=await fetch(view.url);
  assert.equal(served.status,200);
  assert.match(served.headers.get('content-security-policy'),/^sandbox allow-scripts /);
  assert.ok((await served.text()).includes(`<h1>${heading}</h1>`));
  assert.equal(await (await fetch(view.url+'style.css')).text(),'h1{color:red}');
 }
 // open: the plugin reads a version back, file for file, to change it.
 const opened=await client.readArtifact(team.id,first.id,1,new AbortController().signal);
 assert.deepEqual(opened.map(f=>[f.path,new TextDecoder().decode(f.bytes)]).sort(),[['index.html','<link rel="stylesheet" href="style.css"><h1>v1</h1>'],['style.css','h1{color:red}']]);
 console.log('artifact e2e ok: published, versioned, refused a stale base, viewed both versions and opened one');
} finally {await rm(artifactSpace,{recursive:true,force:true});}

// Knowledge (docs/tech/knowledge.md): the plugin's KnowledgeSync writes the read-only copy, attachments beside each
// document, and its teamwork_knowledge tool proposes a change, with the files it names, that leaves a space under review
// as it was until the admin accepts it; set to save directly (ADR 0081), the space takes the admin's agent's change at once.
const knowledgeSpace=mkdtempSync(join(tmpdir(),'teamwork-knowledge-e2e-'));
try {
 const {KnowledgeSync}=await import(pathToFileURL(join(PLUGIN,'lib/knowledge-sync.js')).href);
 const {registerKnowledgeTool}=await import(pathToFileURL(join(PLUGIN,'lib/knowledge-tool.js')).href);
 const space=await browser(`teams/${team.id}/knowledge/spaces`,{name:'Handbook'});
 assert.equal(space.edits,'direct');
 await browser(`teams/${team.id}/knowledge/spaces/${space.id}`,{edits:'review'},'PATCH');
 const folder=await browser(`teams/${team.id}/knowledge/folders`,{spaceId:space.id,parentId:'',name:'Ops'});
 const created=await browser(`teams/${team.id}/knowledge/documents`,{spaceId:space.id,folderId:folder.id,title:'Runbook',text:'# Runbook\n\n## Restart\n\nRun the restart script.\n',note:'first'});
 // The admin attaches a diagram; the browser helper speaks JSON only, so the upload goes through the admin's plugin client.
 const diagram=Buffer.from('\x89PNG\r\n\x1a\ndiagram','latin1');
 const uploaded=await client.attachKnowledge(team.id,created.id,'diagram.png',diagram,new AbortController().signal);
 assert.deepEqual(uploaded,{name:'diagram.png',contentType:'image/png',size:diagram.length});
 const knowledge=new KnowledgeSync(client);
 await knowledge.restore();
 await knowledge.sync();
 const file=join(knowledge.root,'Core','Handbook','Ops','Runbook.md');
 assert.equal(await readFile(file,'utf8'),`---\nknowledge: ${created.id}@1\n---\n# Runbook\n\n## Restart\n\nRun the restart script.\n`);
 assert.equal((await stat(file)).mode&0o777,0o444);
 const files=join(knowledge.root,'Core','Handbook','Ops','Runbook.files');
 assert.deepEqual(await readFile(join(files,'diagram.png')),diagram);
 assert.equal((await stat(join(files,'diagram.png'))).mode&0o777,0o444);

 // The agent copies the synced file into its workspace, changes it, and proposes it through the tool.
 let tool;
 // The plugin also asks DSH to hold a deletion or a wider access for the member (`ctx.on('tools/pre-execute')`), which this run never reaches.
 registerKnowledgeTool({effect:f=>f(),on:()=>()=>{},tools:{register:t=>{tool=t;return()=>{};}}},{client,knowledge,preset:()=>({teamId:team.id})});
 const copy=join(knowledgeSpace,'Runbook.md');
 await writeFile(copy,(await readFile(file,'utf8')).replace('Run the restart script.','Drain traffic first, then run the restart script.'));
 const exec={agent:{session:{header:{id:'session-e2e',cwd:knowledgeSpace}}},signal:new AbortController().signal};
 const proposed=await tool.execute({action:'propose',documentId:created.id,baseVersion:1,note:'Drain first',path:'Runbook.md'},exec);
 assert.equal(proposed.teamId,team.id);
 assert.equal(proposed.baseVersion,1);
 const unchanged=await browser(`teams/${team.id}/knowledge/documents/${created.id}`);
 assert.equal(unchanged.currentVersion,1);
 assert.equal(unchanged.text,'# Runbook\n\n## Restart\n\nRun the restart script.\n');
 const pending=await browser(`teams/${team.id}/knowledge/proposals/${proposed.proposalId}`);
 assert.equal(pending.actor,'agent');
 assert.equal(pending.client,'plugin');
 assert.equal(pending.sessionId,'session-e2e');
 assert.equal(pending.state,'pending');
 assert.equal(pending.text,'# Runbook\n\n## Restart\n\nDrain traffic first, then run the restart script.\n');

 await browser(`teams/${team.id}/knowledge/proposals/${proposed.proposalId}/accept`,{});
 const accepted=await browser(`teams/${team.id}/knowledge/documents/${created.id}`);
 assert.equal(accepted.currentVersion,2);
 assert.equal(accepted.text,pending.text);

 // The same base is stale now: the tool answers with version 2 and its text, for the agent to reapply.
 const stale=await tool.execute({action:'propose',documentId:created.id,baseVersion:1,note:'Again',content:'# Runbook\n'},exec);
 assert.equal(stale.stale,true);
 assert.equal(stale.version,2);
 assert.equal(stale.text,pending.text);

 await knowledge.sync();
 assert.equal(await readFile(file,'utf8'),`---\nknowledge: ${created.id}@2\n---\n${pending.text}`);

 // The agent proposes text naming the admin's diagram and a chart of its own, which the tool uploads first.
 const chart=Buffer.from('\x89PNG\r\n\x1a\nchart','latin1');
 await writeFile(join(knowledgeSpace,'chart.png'),chart);
 const withChart=`${pending.text}\n![[diagram.png]]\n\n![[chart.png]]\n`;
 const charted=await tool.execute({action:'propose',documentId:created.id,baseVersion:2,note:'Add the chart',content:withChart,attachments:['chart.png']},exec);
 assert.deepEqual(charted.attachments,['chart.png']);
 // Another file under the diagram's name is refused before anything is proposed, and the agent is told to rename it.
 await mkdir(join(knowledgeSpace,'other'));
 await writeFile(join(knowledgeSpace,'other','diagram.png'),chart);
 await assert.rejects(tool.execute({action:'propose',documentId:created.id,baseVersion:2,note:'Replace',content:'![[diagram.png]]',attachments:['other/diagram.png']},exec),/already has a different file named diagram\.png/);
 await browser(`teams/${team.id}/knowledge/proposals/${charted.proposalId}/accept`,{});
 await knowledge.sync();
 assert.equal(await readFile(file,'utf8'),`---\nknowledge: ${created.id}@3\n---\n${withChart}`);
 assert.deepEqual(await readFile(join(files,'diagram.png')),diagram);
 assert.deepEqual(await readFile(join(files,'chart.png')),chart);
 assert.equal((await stat(join(files,'chart.png'))).mode&0o777,0o444);

 // Saving directly, the admin's agent's change is version 4 at once, and the tool says so.
 await browser(`teams/${team.id}/knowledge/spaces/${space.id}`,{edits:'direct'},'PATCH');
 const saved=await tool.execute({action:'propose',documentId:created.id,baseVersion:3,note:'Direct',content:`${withChart}\nDone.\n`},exec);
 assert.equal(saved.saved,true);
 assert.equal(saved.version,4);
 assert.match(tool.output.render({},saved)[0].text,/as version 4/);
 assert.equal((await browser(`teams/${team.id}/knowledge/documents/${created.id}`)).currentVersion,4);

 // A new document (ADR 0092): under review the tool proposes it in a folder named from the space's root, and it
 // exists only once the admin accepts; a folder the space lacks is refused; saving directly, it is made at once.
 await browser(`teams/${team.id}/knowledge/spaces/${space.id}`,{edits:'review'},'PATCH');
 const proposedNew=await tool.execute({action:'create',space:'Handbook',folders:['Ops'],title:'On-call',note:'New page',content:'# On-call\n'},exec);
 assert.equal(proposedNew.created,true);
 assert.equal(proposedNew.saved,undefined);
 assert.match(tool.output.render({},proposedNew)[0].text,/Proposed the new document "On-call" as proposal /);
 const pendingNew=await browser(`teams/${team.id}/knowledge/proposals/${proposedNew.proposalId}`);
 assert.equal(pendingNew.state,'pending');
 assert.equal(pendingNew.documentId,'');
 assert.equal(pendingNew.documentTitle,'On-call');
 assert.equal(pendingNew.spaceId,space.id);
 assert.equal(pendingNew.folderId,folder.id);
 assert.equal(pendingNew.sessionId,'session-e2e');
 assert.equal(pendingNew.text,'# On-call\n');
 const acceptedNew=await browser(`teams/${team.id}/knowledge/proposals/${proposedNew.proposalId}/accept`,{});
 assert.equal(acceptedNew.state,'accepted');
 assert.equal(acceptedNew.version,1);
 const onCall=await browser(`teams/${team.id}/knowledge/documents/${acceptedNew.documentId}`);
 assert.equal(onCall.title,'On-call');
 assert.equal(onCall.folderId,folder.id);
 assert.equal(onCall.text,'# On-call\n');
 assert.equal(onCall.versions[0].actor,'agent');
 await assert.rejects(tool.execute({action:'create',space:'Handbook',folders:['Missing'],title:'Lost',note:'Nowhere',content:'# Lost\n'},exec),/Folders must already exist in the space/);
 await browser(`teams/${team.id}/knowledge/spaces/${space.id}`,{edits:'direct'},'PATCH');
 const madeNow=await tool.execute({action:'create',space:'Handbook',title:'Glossary',note:'New page',content:'# Glossary\n'},exec);
 assert.equal(madeNow.saved,true);
 assert.equal(madeNow.version,1);
 assert.equal((await browser(`teams/${team.id}/knowledge/documents/${madeNow.documentId}`)).text,'# Glossary\n');
 console.log('knowledge e2e ok: synced read-only with attachments, proposed through the tool with a new attachment, unchanged until accepted, stale answered, versions 2 and 3 synced, version 4 saved directly, a new document proposed and accepted, then made directly');
} finally {await rm(knowledgeSpace,{recursive:true,force:true});}

// Loops (docs/tech/loops.md, ADR 0094): the admin's agent keeps a draft that reaches nobody until the admin's panel,
// acting as the person, sends it; a teammate's loop reaches the panel's waiting list, the agent drafts the reply the
// same way, and every step from the agent's token is refused.
{
 const {registerLoopTool}=await import(pathToFileURL(join(PLUGIN,'lib/loop-tool.js')).href);
 const added=await browser(`teams/${team.id}/members`,{email:'bo@example.com'});
 const bo=browserWith(new Map());
 await bo('auth/password/sign-in',{email:'bo@example.com',password:added.password});
 await bo('auth/password/change',{current:added.password,next:'another horse battery'});
 const members=(await browser(`teams/${team.id}`)).members;
 const boHandle=members.find(m=>m.userId===added.userId).handle;
 const adminId=members.find(m=>m.userId!==added.userId).userId;

 let tool;
 registerLoopTool({effect:f=>f(),on:()=>()=>{},tools:{register:t=>{tool=t;return()=>{};}}},{client,preset:()=>({teamId:team.id})});
 const exec={agent:{session:{header:{id:'session-loop',cwd:tmpdir()}}},signal:new AbortController().signal};
 const panel=(method,path,body)=>client.teamApi(method,path,'',body,{actor:'person'});
 const kept=await tool.execute({action:'open',kind:'review',title:'Check the runbook',body:'Is the restart step right?',to:[`@${boHandle}`]},exec);
 assert.match(kept.text,/Nothing was sent/);
 assert.deepEqual((await bo(`teams/${team.id}/loops?box=waiting`)).loops,[],'a draft reaches nobody');
 const drafts=(await panel('GET',`teams/${team.id}/loop-drafts`)).body.drafts;
 assert.deepEqual(drafts.map(d=>[d.id,d.actor,d.sessionId]),[[kept.draftId,'agent','session-loop']]);
 const agentSend=await client.teamApi('POST',`teams/${team.id}/loop-drafts/${kept.draftId}/send`,'',{},{actor:'agent',sessionId:'session-loop'});
 assert.equal(agentSend.body.error,'loop_needs_person');
 const sent=await panel('POST',`teams/${team.id}/loop-drafts/${kept.draftId}/send`,{});
 assert.equal(sent.status,200);
 const opened=sent.body;
 const waiting=await bo(`teams/${team.id}/loops?box=waiting`);
 assert.deepEqual(waiting.loops.map(l=>[l.id,l.role,l.myState]),[[opened.id,'responder','pending']]);
 const seen=await bo(`teams/${team.id}/loops/${opened.id}`);
 assert.equal(seen.events[0].actor,'agent');
 assert.equal(seen.events[0].sessionId,'session-loop');

 // Bo asks the admin; the admin's panel lists it and claims it, and the agent drafts the reply the panel sends.
 const asked=await bo(`teams/${team.id}/loops`,{kind:'ask',title:'Which provider for staging?',body:'Stub or the real one?',to:[adminId],everyone:false,refs:[]});
 const listed=await client.teamApi('GET',`teams/${team.id}/loops`,'box=waiting',undefined,{actor:'person'});
 assert.deepEqual(listed.body.loops.map(l=>l.id),[asked.id]);
 assert.equal((await panel('POST',`teams/${team.id}/loops/${asked.id}/claim`,{})).status,200);
 const replied=await tool.execute({action:'reply',loopId:asked.id,body:'The stub, for now.'},exec);
 assert.equal((await bo(`teams/${team.id}/loops/${asked.id}`)).state,'in_progress','a drafted reply reaches nobody');
 assert.equal((await panel('PUT',`teams/${team.id}/loop-drafts/${replied.draftId}`,{body:'The stub, until Friday.'})).status,200);
 assert.equal((await panel('POST',`teams/${team.id}/loop-drafts/${replied.draftId}/send`,{})).status,200);
 const answered=await bo(`teams/${team.id}/loops/${asked.id}`);
 assert.equal(answered.state,'awaiting');
 assert.deepEqual(answered.events.map(e=>[e.type,e.actor,e.body]),[['opened','person','Stub or the real one?'],['claimed','person',''],['replied','agent','The stub, until Friday.']]);
 const refused=await client.teamApi('POST',`teams/${team.id}/loops/${opened.id}/complete`,'',{body:''},{actor:'agent',sessionId:'session-loop'});
 assert.equal(refused.body.error,'loop_needs_person');
 assert.equal((await panel('POST',`teams/${team.id}/loops/${opened.id}/complete`,{body:''})).status,200);
 console.log('loops e2e ok: drafted through the tool, sent only by the person in the panel, listed and claimed as the person, a step refused to the agent');
}

callback.close();
console.log(`plugin e2e ok: signed in, synced ${snapshot.teams[0].configs.length} configuration, two calls through the gateway`);
