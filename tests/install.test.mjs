import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,readdir,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Client} from '../lib/client.mjs';
import {callTool} from '../lib/mcp.mjs';
import {errorData} from '../lib/errors.mjs';

// Single-entry ZIPs containing "# Demo\n" at SKILL.md and ../SKILL.md respectively.
const zip=Buffer.from('UEsDBBQAAAAAAAAAIQD0xqGHBwAAAAcAAAAIAAAAU0tJTEwubWQjIERlbW8KUEsBAhQDFAAAAAAAAAAhAPTGoYcHAAAABwAAAAgAAAAAAAAAAAAAAIABAAAAAFNLSUxMLm1kUEsFBgAAAAABAAEANgAAAC0AAAAAAA==','base64');
const traversal=Buffer.from('UEsDBBQAAAAAAAAAIQD0xqGHBwAAAAcAAAALAAAALi4vU0tJTEwubWQjIERlbW8KUEsBAhQDFAAAAAAAAAAhAPTGoYcHAAAABwAAAAsAAAAAAAAAAAAAAIABAAAAAC4uL1NLSUxMLm1kUEsFBgAAAAABAAEAOQAAADAAAAAAAA==','base64');
function archive(bytes=zip,headers={}){
 return new Response(bytes,{headers:{'Content-Length':String(bytes.length),'X-Archive-Sha256':createHash('sha256').update(bytes).digest('hex'),...headers}});
}
async function setup(t,{catalog={free:true,price:499},token=null,download=archive}={}){
 const root=await mkdtemp(join(tmpdir(),'hotkit-test-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const target=join(root,'skills'),requests=[];
 const store={get:async()=>token,clear:t.mock.fn(async()=>{})};
 const client=new Client('http://localhost',store);
 client.locale='en';
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  const path=new URL(url).pathname;
  requests.push([path,new Headers(options.headers).get('Authorization')]);
  if(path==='/api/catalog/demo')return Response.json({slug:'demo',...catalog});
  assert.equal(path,'/api/install/demo');
  return download();
 });
 return {root,target,requests,store,client};
}

test('anonymous MCP install writes the verified free pack even with a nonzero catalog price',async t=>{
 const {client,target,requests}=await setup(t);
 const result=await callTool(client,'install_skill',{slug:'demo',target});
 assert.equal(result.skillFile,join(await realpath(target),'demo','SKILL.md'));
 assert.equal(await readFile(result.skillFile,'utf8'),'# Demo\n');
 assert.deepEqual(requests,[['/api/catalog/demo',null],['/api/install/demo',null]]);
});
test('anonymous paid install asks to connect before requesting any archive',async t=>{
 const {client,target,requests}=await setup(t,{catalog:{free:false,price:499}});
 await assert.rejects(callTool(client,'install_skill',{slug:'demo',target}),{status:401,nextTool:'connect_account',message:'Connect your Hotkit account'});
 assert.deepEqual(requests,[['/api/catalog/demo',null]]);
});
test('missing free flag does not grant anonymous access',async t=>{
 const {client,target,requests}=await setup(t,{catalog:{price:0}});
 await assert.rejects(client.install('demo',{target}),{status:401,nextTool:'connect_account'});
 assert.deepEqual(requests,[['/api/catalog/demo',null]]);
});
test('a stored token is sent on free installs but not on public catalog lookups',async t=>{
 const {client,target,requests}=await setup(t,{token:'test'});
 await client.install('demo',{target});
 assert.deepEqual(requests,[['/api/catalog/demo',null],['/api/install/demo','Bearer test']]);
});
test('signed-in paid install preserves the 403 upgrade response without buying access',async t=>{
 const {client,target,requests}=await setup(t,{catalog:{free:false},token:'test',download:()=>Response.json({error:'PREMIUM_REQUIRED'},{status:403})});
 await assert.rejects(client.install('demo',{target}),e=>{
  const out=errorData(e);
  assert.equal(out.status,403);
  assert.equal(out.error,'PREMIUM_REQUIRED');
  assert.equal(out.upgradeUrl,'http://localhost/pricing');
  assert.match(out.message,/Pro membership/);
  return true;
 });
 assert.deepEqual(requests,[['/api/catalog/demo',null],['/api/install/demo','Bearer test']]);
});
test('old server 401 on anonymous free install guides connection without clearing credentials',async t=>{
 const {client,target,requests,store}=await setup(t,{download:()=>Response.json({error:'Sign in required'},{status:401})});
 await assert.rejects(client.install('demo',{target}),{status:401,nextTool:'connect_account'});
 assert.deepEqual(requests,[['/api/catalog/demo',null],['/api/install/demo',null]]);
 assert.equal(store.clear.mock.callCount(),0);
});
test('expired token is cleared on 401 and never retried anonymously',async t=>{
 const {client,target,requests,store}=await setup(t,{token:'expired',download:()=>Response.json({error:'Sign in required'},{status:401})});
 await assert.rejects(client.install('demo',{target}),{status:401,nextTool:'connect_account'});
 assert.equal(store.clear.mock.callCount(),1);
 assert.equal(requests.length,2);
});
test('anonymous 429 gives retry and sign-in guidance',async t=>{
 const {client,target}=await setup(t,{download:()=>Response.json({error:'Rate limited'},{status:429})});
 await assert.rejects(client.install('demo',{target}),e=>{
  const out=errorData(e);
  assert.equal(out.status,429);
  assert.equal(out.message,'Rate limited, try again later or sign in');
  return true;
 });
});
for(const [reason,download] of [
 ['Archive SHA-256 mismatch',()=>archive(zip,{'X-Archive-Sha256':'0'.repeat(64)})],
 ['Archive size mismatch or oversize',()=>archive(zip,{'Content-Length':String(zip.length+1)})],
 ['Unsafe archive path',()=>archive(traversal)]
]){
 test('anonymous install rejects before writing: '+reason,async t=>{
  const {client,target,root}=await setup(t,{download});
  await assert.rejects(client.install('demo',{target}),{message:reason});
  assert.deepEqual(await readdir(root),[]);
 });
}
test('Studio still requires an account before making a request',async t=>{
 const {client,requests}=await setup(t);
 await assert.rejects(callTool(client,'studio_get_fields',{slug:'demo'}),{status:401,nextTool:'connect_account'});
 assert.deepEqual(requests,[]);
});
