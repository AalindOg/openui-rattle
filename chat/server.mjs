import {createServer} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {plan,decode} from './plan.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const exe=process.env.RIPPLE||root+'ripple';
const args=process.env.QEMU?['-cpu','max',exe]:[];
const tips=new Map();
let inferring=false,active=0;
async function advice({city,rain,tool}){
 const key=JSON.stringify([city,rain,tool]);
 const defaults=rain?['Keep a dry bag for your umbrella.','Leave time for covered connections.','Pack a spare pair of socks.']:['Keep a little cash for small shops.','Start early and leave room for a detour.','Choose shoes for a long walk.'];
 const fallback={label:defaults[0],model:'Local guide'};
 if(!process.env.USE_OLLAMA)return fallback;
 if(tips.has(key))return tips.get(key);
 if(inferring)return fallback;
 inferring=true;
 try{
  // Model sees only bounded trip attributes; choose among reviewed notes.
  const body={model:'qwen3.5:0.8b',think:false,stream:false,options:{num_ctx:1024,num_thread:4,num_predict:20,temperature:0},format:{type:'object',properties:{choice:{type:'integer',enum:[0,1,2]}},required:['choice']},prompt:`Choose the most useful tip for a ${tool} in ${city}, ${rain?'rainy':'dry'} weather. Return choice as 0,1,2. ${defaults.map((t,i)=>i+': '+t).join(' ')}`};
  const r=await fetch('http://127.0.0.1:11434/api/generate',{method:'POST',redirect:'error',signal:AbortSignal.timeout(4800),headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)return fallback;
  const {choice}=JSON.parse((await r.json()).response);
  if(![0,1,2].includes(choice))return fallback;
  const t={label:defaults[choice],model:'Qwen · tip selection'};
  tips.set(key,{...t,model:'Qwen · saved tip selection'});return t;
 }catch{return fallback;}finally{inferring=false;}
}
const files=new Map();
const mime={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',jpg:'image/jpeg',webp:'image/webp',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',mp4:'video/mp4',txt:'text/plain'};
for(const [folder,prefix] of [['chat/site/','/'],['docs/','/original/']]){
 for(const f of await readdir(root+folder,{withFileTypes:true})){
  const type=mime[f.name.split('.').pop()];if(!type||!f.isFile()||f.name.startsWith('.'))continue;
  const asset=[type,await readFile(root+folder+f.name)];files.set(prefix+f.name,asset);
  if(f.name==='index.html')files.set(prefix,asset);
  if(prefix==='/original/'&&!files.has('/'+f.name))files.set('/'+f.name,asset);
 }
}
const server=createServer(async(req,res)=>{
 const original=req.url.startsWith('/original/');
 res.setHeader('Cache-Control','no-store, no-transform');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"+(original?"; script-src 'self' 'unsafe-inline'":""));
 const path=req.url.split('?')[0];
 if(['GET','HEAD'].includes(req.method)){
  const file=files.get(path);if(!file)return res.writeHead(404).end();
  return res.writeHead(200,{'Content-Type':file[0],'Content-Length':file[1].length}).end(file[1]);
 }
 if(path!=='/turn'||req.method!=='POST'||!/^application\/json\b/i.test(req.headers['content-type']||''))return res.writeHead(400).end();
 if(active>=8)return res.writeHead(429).end();
 let work;
 try{
  let buf='';req.setEncoding('utf8');for await(const part of req){buf+=part;if(buf.length>2048)return res.writeHead(413).end();}
  work=plan(JSON.parse(buf));
 }catch{return res.writeHead(400).end();}
 if(res.destroyed)return;
 active++;
 const {state,lines,ids}=work;
 const tip=advice(state);
 const proc=spawn(process.env.QEMU||exe,args,{env:{LANG:'C.UTF-8'},stdio:['pipe','pipe','ignore'],timeout:7000});
 res.on('close',()=>proc.kill());
 proc.stdin.on('error',()=>{});
 proc.on('error',()=>{if(!res.headersSent)res.writeHead(503);res.end();});
 let buffer='',step=0,model='Local guide',closed=false;
 proc.on('close',()=>{active--;if(!closed&&!res.headersSent)res.writeHead(503);res.end();});
 proc.stdout.setEncoding('utf8');
 proc.stdout.on('data',async chunk=>{
  buffer+=chunk;
  if(!buffer.includes('\x1e'))return;
  try{
   const view=decode(buffer.split('\x1e')[0],ids);buffer='';
   const done=view.pending===0;
   if(!res.headersSent)res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','X-Accel-Buffering':'no'});
   if((!work.event&&step>=3)||step>=lines.length||done)res.write(JSON.stringify({state,program:lines.slice(0,step).join('\n'),...view,engine:'Rattle',model,done})+'\n');
   if(done){closed=true;proc.stdin.end();return;}
   if(step===lines.length){const t=await tip;model=t.model;lines.push(`tip = Text(${JSON.stringify(t.label)})`);}
   if(!res.destroyed)proc.stdin.write(lines[step++]+'\n');
  }catch{proc.kill();}
 });
 proc.stdin.write(lines[step++]+'\n');
});
server.requestTimeout=8000;server.headersTimeout=7000;server.maxConnections=48;
server.listen(Number(process.env.PORT||4898),'127.0.0.1');
