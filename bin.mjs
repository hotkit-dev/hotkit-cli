#!/usr/bin/env node
import {Client,openBrowser} from './lib/client.mjs';
import {errorData} from './lib/errors.mjs';

const usage='Usage: hotkit login | status | logout | search <query> [--type html|slides|video|image] [--json] | info <slug> | install <slug> [--agent NAME | --target DIR] [--force] | mcp\nOptions: --base-url ORIGIN (or HOTKIT_URL), --locale en|zh, --help';
function usageError(message){throw Object.assign(Error(message),{usage:true});}
try{
 const args=[],options={},raw=process.argv.slice(2);
 for(let i=0;i<raw.length;i++){
  const item=raw[i];
  if(!item.startsWith('-')){args.push(item);continue;}
  const name=item.slice(2);
  if(!item.startsWith('--')||!['base-url','type','json','agent','target','force','locale','help'].includes(name))usageError('Unknown option: '+item);
  if(name in options)usageError('Duplicate option: '+item);
  if(['json','force','help'].includes(name))options[name]=true;
  else{if(!raw[i+1]||raw[i+1].startsWith('-'))usageError('Missing value for '+item);options[name]=raw[++i];}
 }
 const [command,...rest]=args;
 if(options.help){console.log(usage);}
 else{
  if(!['login','status','logout','search','info','install','mcp'].includes(command))usageError('Unknown or missing command');
  if(['info','install'].includes(command)?rest.length!==1:command!=='search'&&rest.length)usageError('Invalid command arguments');
  for(const key of Object.keys(options)){
   if(['agent','target','force'].includes(key)&&command!=='install'||key==='type'&&command!=='search')usageError('Option --'+key+' is not valid for '+command);
  }
  if(options.agent&&options.target)usageError('Choose agent or target');
  if(options.agent&&!['claude-code','codex','cursor','openclaw','gemini-cli','opencode','shared'].includes(options.agent))usageError('Unknown agent');
  if(options.type&&!['html','slides','video','image'].includes(options.type))usageError('Invalid type');
  if(options.locale&&!/^(en|zh)(?:-[A-Za-z]+)?$/.test(options.locale))usageError('Unsupported locale');
  if(['info','install'].includes(command)&&!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rest[0]))usageError('Invalid slug');
  const client=new Client(options['base-url']||process.env.HOTKIT_URL);client.locale=options.locale||client.locale;let result;
  switch(command){
   case 'login':{
    const flow=await client.start();console.log(`Authorize: ${flow.verificationUrl}\nCode: ${flow.userCode}`);openBrowser(flow.verificationUrl);
    do{await new Promise(r=>setTimeout(r,flow.pollAfterSeconds*1000));result=await client.status();}while(result.pending);
    if(!result.connected)throw Error('Authorization expired');break;
   }
   case 'status':result=await client.status();break;
   case 'logout':result=await client.logout();break;
   case 'search':result=await client.search({query:rest.join(' '),type:options.type});break;
   case 'info':result=await client.info(rest[0]);break;
   case 'install':result=await client.install(rest[0],options);break;
   case 'mcp':await (await import('./lib/mcp.mjs')).serve(client);break;
  }
  if(result)console.log(JSON.stringify(result,null,2));
 }
}catch(e){console.error(JSON.stringify(errorData(e)));if(e.usage)console.error(usage);process.exitCode=e.usage?2:1;}
