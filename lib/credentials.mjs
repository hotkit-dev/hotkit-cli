import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {mkdir,lstat,readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {Entry} from '@napi-rs/keyring';
export function credentials(origin,{platform=process.platform,configHome=process.env.XDG_CONFIG_HOME||join(homedir(),'.config'),Entry:KeyringEntry=Entry}={}){
 const id=createHash('sha256').update(origin).digest('hex');
 // security -i receives the secret on stdin, never in argv or diagnostic output.
 if(platform==='darwin'){
  const run=(args,input)=>new Promise((resolve,reject)=>{const child=spawn('/usr/bin/security',args,{stdio:['pipe','pipe','pipe']});let output='',error='';child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>error+=x);child.on('error',()=>reject(Error('Keychain unavailable')));child.on('close',code=>resolve({code,output,error}));child.stdin.end(input);});
  return{async get(){const r=await run(['find-generic-password','-s','hotkit-cli','-a',id,'-w']);if(r.code===44)return null;if(r.code!==0)throw Error('Keychain read failed');return r.output.trim();},async set(token){if(!/^[a-f0-9]{64}$/.test(token))throw Error('Invalid device token');const r=await run(['-i'],`add-generic-password -U -s hotkit-cli -a ${id} -w ${token}\n`);if(r.code!==0||/SecKeychain.*:|error:/i.test(r.error))throw Error('Keychain write failed');},async clear(){const r=await run(['delete-generic-password','-s','hotkit-cli','-a',id]);if(r.code!==0&&r.code!==44)throw Error('Keychain removal failed');}};
 }
 const dir=join(configHome,'hotkit','credentials'),file=join(dir,id+'.json');
 let entry;try{entry=new KeyringEntry('hotkit-cli',id,{linux:{store:'secret-service'}});}catch(e){if(platform!=='linux')throw Error('OS credential store unavailable');}
 async function check(path,isDir=false){const s=await lstat(path);if(s.isSymbolicLink()||s.uid!==process.getuid?.()||(s.mode&0o077)||!(isDir?s.isDirectory():s.isFile()))throw Error('Unsafe credential permissions');}
 return{async get(){if(entry){try{return entry.getPassword();}catch{return null;}}try{await check(dir,true);await check(file);return JSON.parse(await readFile(file,'utf8')).token;}catch(e){if(e.code==='ENOENT')return null;throw e;}},async set(token){if(entry){entry.setPassword(token);return;}await mkdir(dir,{recursive:true,mode:0o700});await check(dir,true);const temp=file+'.'+process.pid;await writeFile(temp,JSON.stringify({token}),{mode:0o600,flag:'wx'});await rename(temp,file);process.stderr.write('Hotkit: Linux credential fallback protected with mode 0600.\n');},async clear(){if(entry){try{entry.deletePassword();}catch{}return;}await unlink(file).catch(e=>{if(e.code!=='ENOENT')throw e;});}};
}
