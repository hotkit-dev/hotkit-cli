import {createHash,randomUUID} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {mkdir,writeFile,rename,lstat,rm,realpath,readdir} from 'node:fs/promises';
import {resolve,join,dirname,parse} from 'node:path';
export const MAX=64*1024*1024,UNPACKED=256*1024*1024;
export function verifyArchive(buf,size,digest){if(!Number.isSafeInteger(size)||size<=0||size>MAX||buf.length!==size)throw Error('Archive size mismatch or oversize');if(!/^[a-f0-9]{64}$/i.test(digest||'')||createHash('sha256').update(buf).digest('hex')!==digest.toLowerCase())throw Error('Archive SHA-256 mismatch');}
export function unpack(buf,slug){
 // Read the central directory before inflating. Reject ZIP64/encryption/symlinks and ambiguous names.
 let end=-1;for(let i=buf.length-22;i>=Math.max(0,buf.length-65557);i--)if(buf.readUInt32LE(i)===0x06054b50){end=i;break;}
 if(end<0||buf.readUInt16LE(end+4)||buf.readUInt16LE(end+6))throw Error('Unsupported ZIP');
 const count=buf.readUInt16LE(end+10),start=buf.readUInt32LE(end+16),cdSize=buf.readUInt32LE(end+12);if(!count||count>5000||start+cdSize!==end)throw Error('Invalid archive directory');
 let pos=start,total=0;const entries=[],seen=new Set();
 for(let i=0;i<count;i++){
  if(pos+46>end||buf.readUInt32LE(pos)!==0x02014b50)throw Error('Invalid ZIP entry');
  const flags=buf.readUInt16LE(pos+8),method=buf.readUInt16LE(pos+10),compressed=buf.readUInt32LE(pos+20),size=buf.readUInt32LE(pos+24),n=buf.readUInt16LE(pos+28),extra=buf.readUInt16LE(pos+30),comment=buf.readUInt16LE(pos+32),mode=buf.readUInt32LE(pos+38)>>>16,offset=buf.readUInt32LE(pos+42);
  const name=buf.subarray(pos+46,pos+46+n).toString('utf8');pos+=46+n+extra+comment;
  if(pos>end||flags&1||![0,8].includes(method)||(mode&0o170000)===0o120000||((mode&0o170000)&&![0o040000,0o100000].includes(mode&0o170000)))throw Error('Unsafe ZIP entry');
  if(!name||name.includes('\\')||name.includes('\ufffd')||/[\x00-\x1f:]/.test(name)||name.startsWith('/')||name.includes('//')||name.split('/').some(p=>p==='..'||p==='.'||/[. ]$/.test(p)||/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i.test(p)))throw Error('Unsafe archive path');
  const key=name.replace(/\/$/,'').toLowerCase();if(seen.has(key))throw Error('Duplicate archive path');seen.add(key);
  total+=size;if(total>UNPACKED||size>MAX||compressed>MAX)throw Error('Unpacked archive oversize');
  entries.push({name,method,compressed,size,offset,directory:name.endsWith('/')});
 }
 if(pos!==end)throw Error('Invalid ZIP directory size');
 const rooted=entries.every(e=>e.name.startsWith(slug+'/'));
 const paths=new Map(entries.map(e=>[e.name.replace(/\/$/,'').toLowerCase(),e.directory]));
 for(const e of entries){const parts=e.name.split('/');parts.pop();while(parts.length){if(paths.get(parts.join('/').toLowerCase())===false)throw Error('File/directory collision');parts.pop();}}
 return entries.filter(e=>!e.directory).map(e=>{const o=e.offset;if(o+30>start||buf.readUInt32LE(o)!==0x04034b50)throw Error('Invalid local ZIP header');const n=buf.readUInt16LE(o+26),x=buf.readUInt16LE(o+28),begin=o+30+n+x;if(buf.subarray(o+30,o+30+n).toString('utf8')!==e.name||begin+e.compressed>start||buf.readUInt16LE(o+8)!==e.method)throw Error('ZIP header mismatch');const data=buf.subarray(begin,begin+e.compressed),out=e.method===0?data:inflateRawSync(data,{maxOutputLength:Math.max(1,e.size)});if(out.length!==e.size)throw Error('ZIP length mismatch');return{name:rooted?e.name.slice(slug.length+1):e.name,data:out};});
}
export async function installArchive(buf,slug,target,force=false){
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw Error('Invalid slug');const files=unpack(buf,slug);if(!files.some(f=>f.name==='SKILL.md'))throw Error('Archive has no root SKILL.md');
 const requested=resolve(target);await mkdir(requested,{recursive:true});if((await lstat(requested)).isSymbolicLink())throw Error('Target must not be a symlink');const parent=await realpath(requested);
 const destination=join(parent,slug),work=join(dirname(parent),'.hotkit-staging-'+randomUUID());await mkdir(work,{mode:0o700});let backup;
 try{for(const f of files){const path=join(work,f.name);await mkdir(dirname(path),{recursive:true});await writeFile(path,f.data,{flag:'wx',mode:0o644});}
 try{const s=await lstat(destination);if(s.isSymbolicLink()||!s.isDirectory())throw Error('Unsafe existing destination');if(!force)throw Error('Pack already installed; use --force to preserve a backup');backup=join(dirname(parent),'.hotkit-backups',slug+'-'+randomUUID());await mkdir(dirname(backup),{recursive:true,mode:0o700});await rename(destination,backup);}catch(e){if(e.code!=='ENOENT')throw e;}
 try{await rename(work,destination);}catch(e){if(backup)await rename(backup,destination);throw e;}if(backup){
 const dir=dirname(backup),entries=[];
 for(const name of await readdir(dir)){
  if(!new RegExp('^'+slug+'-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$').test(name))continue;
  const path=join(dir,name),s=await lstat(path);
  if(s.isDirectory()&&!s.isSymbolicLink())entries.push({path,time:s.birthtimeMs});
 }
 entries.sort((a,b)=>b.time-a.time||b.path.localeCompare(a.path));
 for(const entry of entries.slice(3))await rm(entry.path,{recursive:true});
 }return{installed:destination,skillFile:join(destination,'SKILL.md'),backup};
 }finally{await rm(work,{recursive:true,force:true});}
}
