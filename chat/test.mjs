import assert from 'node:assert/strict';
const url=process.env.URL||'http://127.0.0.1:4898/turn';
let state;
async function ask(message,event){
 const start=performance.now();const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message,state,event})});
 assert.equal(r.status,200);const rows=[];let buf='';
 for await(const chunk of r.body.pipeThrough(new TextDecoderStream())){
  buf+=chunk;while(buf.includes('\n')){const i=buf.indexOf('\n');rows.push({...JSON.parse(buf.slice(0,i)),ms:Math.round(performance.now()-start)});buf=buf.slice(i+1);}
 }
 assert.ok(rows.length>1);const last=rows.at(-1);assert.equal(last.done,true);assert.equal(last.pending,0);assert.equal(last.engine,'Rattle');assert.ok(rows[0].pending>0);
 state=last.state;console.log(message||event,last.model,rows.length,rows[0].ms,last.ms,last.items.map(i=>i.kind).join(','));return last;
}
let x=await ask('Plan a day in Kyoto for $85');assert.match(x.frame,/Fushimi/);
x=await ask('It’s raining');assert.match(x.frame,/Railway/);assert.equal(state.rain,true);
x=await ask('cost breakdown');assert.equal(x.items.find(i=>i.kind==='slider').value,85);
x=await ask('',':set budget 25');assert.match(x.frame,/:set budget 25/);assert.match(x.frame,/free stops/);assert.match(x.program,/85, 20, 300\)\nfare/);
x=await ask('packing list');assert.match(x.frame,/umbrella/);x=await ask('',':toggle item0');assert.equal(x.items.find(i=>i.id==='item0').checked,true);assert.match(x.frame,/1 \/ 4/);
x=await ask('Tokyo sunny route');assert.equal(state.city,'Tokyo');assert.equal(state.budget,25);assert.equal(state.rain,false);assert.match(x.frame,/Ueno/);
x=await ask('pack');assert.match(x.frame,/Sun protection/);assert.deepEqual(state.checked,['item0']);
