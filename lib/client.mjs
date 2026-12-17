import {studioMethods} from './studio.mjs';
import {premiumMessage} from './errors.mjs';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {credentials} from './credentials.mjs';
import {MAX,verifyArchive,installArchive} from './archive.mjs';
export function baseURL(value='https://hotkit.dev'){const u=new URL(value);if(u.username||u.password||u.search||u.hash||u.pathname!=='/'||!(u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw Error('Use an HTTPS origin or local HTTP origin');return u.origin;}
export function openBrowser(url){const cmd=process.platform==='darwin'?'open':process.platform==='win32'?'rundll32':'xdg-open';const args=process.platform==='win32'?['url.dll,FileProtocolHandler',url]:[url];const p=spawn(cmd,args,{stdio:'ignore'});p.on('error',()=>{});p.unref();}
export class Client{
 constructor(base,store){this.locale=process.env.HOTKIT_LOCALE||process.env.LC_ALL||process.env.LC_MESSAGES||process.env.LANG||'en';this.base=baseURL(base);this.store=store||credentials(this.base);}
 async request(path,{method='GET',body,auth=false}={}){
  const token=auth?await this.store.get():null;
  if(auth&&auth!=='optional'&&!token)throw Object.assign(Error('Connect your Hotkit account'),{status:401,nextTool:'connect_account'});
  const response=await fetch(this.base+path,{method,redirect:'error',signal:AbortSignal.timeout(30000),headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
  if(response.status===401&&token)await this.store.clear();
  if(!response.ok){
   const data=await response.json().catch(()=>({}));
   const installing=path.startsWith('/api/install/');
   const message=installing&&response.status===429?'Rate limited, try again later or sign in':data.error||'Hotkit request failed';
   const pricing=this.base+'/pricing';
   throw Object.assign(Error(message),{
    ...data,status:response.status,
    nextTool:response.status===401?'connect_account':undefined,
    url:response.status===403?pricing:undefined,
    ...(data.error==='PREMIUM_REQUIRED'?{upgradeUrl:pricing,humanMessage:premiumMessage(pricing,this.locale,installing)}:{})
   });
  }
  return response;
 }
 async start(name='Hotkit CLI'){const r=await this.request('/api/agent/device',{method:'POST',body:{name}});this.pending={...await r.json(),nextPoll:0,expires:Date.now()+600000};return{verificationUrl:this.pending.verification_uri,userCode:this.pending.user_code,pollAfterSeconds:this.pending.interval};}
 async status(){if(this.pending){if(Date.now()>this.pending.expires){this.pending=null;return{connected:false,nextTool:'connect_account'};}if(Date.now()<this.pending.nextPoll)return{connected:false,pending:true,pollAfterSeconds:this.pending.interval};this.pending.nextPoll=Date.now()+this.pending.interval*1000;const r=await this.request('/api/agent/token',{method:'POST',body:{device_code:this.pending.device_code}});if(r.status===202)return{connected:false,pending:true,pollAfterSeconds:this.pending.interval};const data=await r.json();if(typeof data.access_token!=='string')throw Error('Invalid token response');await this.store.set(data.access_token);this.pending=null;}
 try{const data=await(await this.request('/api/agent/status',{auth:true})).json();return{connected:true,...data};}catch(e){if(e.status===401)return{connected:false,nextTool:'connect_account'};throw e;}}
 async logout(){try{if(await this.store.get())await this.request('/api/agent/logout',{method:'POST',auth:true});}finally{await this.store.clear();this.pending=null;}return{connected:false};}
 async search({query='',type='',limit=20,offset=0}={}){if(!Number.isInteger(limit)||limit<1||limit>20||!Number.isInteger(offset)||offset<0)throw Error('Invalid pagination');return(await this.request('/api/catalog?'+new URLSearchParams({q:query,type,limit,offset}))).json();}
 async info(slug){if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug||''))throw Error('Invalid slug');return(await this.request('/api/catalog/'+slug)).json();}
 async install(slug,{agent,target,force=false}={}){
  const pack=await this.info(slug);
  if(agent&&target)throw Error('Choose agent or target');
  const roots={'claude-code':'.claude/skills',shared:'.agents/skills',codex:'.agents/skills',cursor:'.agents/skills','gemini-cli':'.agents/skills',opencode:'.agents/skills',openclaw:'.openclaw/workspace/skills'};
  if(agent&&!roots[agent])throw Error('Unknown agent');
  const parent=target?resolve(target):join(homedir(),roots[agent||'shared']);
  // A free pack can still have a nonzero catalog price. Only an explicit free flag permits anonymous access.
  const r=await this.request('/api/install/'+slug,{auth:pack?.free===true?'optional':true});
  const size=Number(r.headers.get('content-length'));
  if(!Number.isSafeInteger(size)||size<=0||size>MAX){await r.body.cancel();throw Error('Archive oversize or missing length');}
  const chunks=[];let length=0;
  for await(const chunk of r.body){
   length+=chunk.length;
   if(length>size){await r.body.cancel().catch(()=>{});throw Error('Archive exceeds declared size');}
   chunks.push(chunk);
  }
  const buf=Buffer.concat(chunks);
  verifyArchive(buf,size,r.headers.get('x-archive-sha256'));
  return installArchive(buf,slug,parent,force);
 }
}

Object.assign(Client.prototype,studioMethods);
