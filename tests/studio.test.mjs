import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '../lib/client.mjs';
import {tools,callTool} from '../lib/mcp.mjs';
import {errorData} from '../lib/errors.mjs';
const store={get:async()=>'test',clear:async()=>{}};
test('seven Studio tools are discoverable and arguments validated',async()=>{
 assert.equal(tools.filter(t=>t.name.startsWith('studio_')).length,7);
 await assert.rejects(callTool({},'studio_list_packs',{mine:'yes'}),/Invalid/);
});
test('read latest, patch, revision; retry only nonoverlapping conflict once',async()=>{
 const c=new Client('http://localhost',store),writes=[];let reads=0;
 c.studioRead=async()=>({draftId:'abc',revision:++reads,content:{title:'old',color:reads===1?'blue':'red'}});
 c.studioRequest=async(path,opts)=>{writes.push(opts.body);if(writes.length===1)throw Object.assign(Error('REVISION_CONFLICT'),{status:409});return opts.body;};
 const out=await c.studioWrite({slug:'demo',changes:[{op:'set',path:'title',value:'new'}]});
 assert.equal(out.content.title,'new');assert.equal(out.content.color,'red');assert.equal(out.baseRevision,2);assert.equal(writes.length,2);
});
test('overlapping edits, stale full content and second conflicts never overwrite',async()=>{
 const c=new Client('http://localhost',store);let reads=0,writes=0;
 c.studioRead=async()=>({draftId:'abc',revision:++reads,content:{title:reads===1?'old':'web'}});
 c.studioRequest=async()=>{writes++;throw Object.assign(Error('REVISION_CONFLICT'),{status:409});};
 await assert.rejects(c.studioWrite({slug:'demo',changes:[{op:'set',path:'title',value:'new'}]}),/REVISION_CONFLICT/);assert.equal(writes,1);
 await assert.rejects(c.studioWrite({slug:'demo',content:{title:'replace'},baseRevision:1}),/REVISION_CONFLICT/);
});
test('array operations preserve other fields and reject unsafe paths',async()=>{
 const c=new Client('http://localhost',store);c.studioRead=async()=>({draftId:'abc',revision:1,content:{slides:[{title:'A'},{title:'B'}],color:'red'}});c.studioRequest=async(p,o)=>o.body;
 const result=await c.studioWrite({slug:'demo',changes:[{op:'insert',path:'slides',index:1,value:{title:'C'}},{op:'move',path:'slides',from:2,to:0},{op:'remove',path:'slides[2]'}]});assert.deepEqual(result.content.slides,[{title:'B'},{title:'A'}]);
 await assert.rejects(c.studioWrite({slug:'demo',changes:[{op:'set',path:'__proto__.polluted',value:true}]}),/Invalid path/);
});
test('HTTP errors preserve purchase, preview, latest and 422 problems',async()=>{
 const original=global.fetch;try{for(const [status,data]of [[403,{error:'PREMIUM_REQUIRED',purchase:{single:{url:'single'},membership:{url:'member'}}}],[422,{error:'INVALID_CONTENT',problems:[{path:'title'}]}],[409,{error:'EDITOR_COMING_SOON',previewUrl:'preview'}],[401,{error:'SIGN_IN_REQUIRED'}]]){global.fetch=async()=>new Response(JSON.stringify(data),{status});const c=new Client('http://localhost',store);try{await c.studioRead({slug:'demo'});assert.fail();}catch(e){const out=errorData(e);assert.equal(out.error,data.error);if(data.purchase)assert.deepEqual(out.purchase,data.purchase);if(data.problems)assert.deepEqual(out.problems,data.problems);if(data.previewUrl)assert.equal(out.previewUrl,'preview');if(status===401)assert.equal(out.nextTool,'connect_account');}}}finally{global.fetch=original;}
});
test('a repeated conflict is returned after exactly two attempts',async()=>{
 const c=new Client('http://localhost',store);let reads=0,writes=0;
 c.studioRead=async()=>({revision:++reads,content:{title:'old',other:reads}});
 c.studioRequest=async()=>{writes++;throw Object.assign(Error('REVISION_CONFLICT'),{status:409});};
 await assert.rejects(c.studioWrite({slug:'demo',changes:[{op:'set',path:'title',value:'new'}]}),/REVISION_CONFLICT/);assert.equal(reads,2);assert.equal(writes,2);
});
test('full content preserves remote changes to untouched fields on retry',async()=>{
 const c=new Client('http://localhost',store);let reads=0,writes=0;
 c.studioRead=async()=>({revision:++reads,content:{title:'old',other:reads,optional:'present'}});
 c.studioRequest=async(p,o)=>{if(++writes===1)throw Object.assign(Error('REVISION_CONFLICT'),{status:409});return o.body;};
 const out=await c.studioWrite({slug:'demo',baseRevision:1,content:{title:'new',other:1,extra:'added'}});assert.deepEqual(out.content,{title:'new',other:2,extra:'added'});
});
