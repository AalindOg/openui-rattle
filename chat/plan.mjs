// Only host-owned assignments reach Ripple. Chat text is intent, never program text.
const stops = {
  Kyoto: [
    ['Fushimi Inari · walk the lower gates','Nishiki Market · share a few small plates','Gion · take the public streets to the river'],
    ['Kyoto Railway Museum · explore the roundhouse','Nishiki Market · lunch under cover','Teramachi arcade · browse the shops']
  ],
  Tokyo: [
    ['Ueno Park · follow the pond path','Ameyoko · stop for lunch','Asakusa · walk along the Sumida River'],
    ['Tokyo National Museum · pick one gallery','Ueno Station · find a noodle counter','Sumida Aquarium · finish indoors']
  ]
};
const clamp=n=>Math.max(20,Math.min(300,n));
export function plan({state,message='',event=''}){
  if(typeof message!=='string'||message.length>300||typeof event!=='string')throw Error('input');
  const q=message.toLowerCase();
  let city=state?.city==='Tokyo'?'Tokyo':'Kyoto', rain=state?.rain===true;
  let budget=Number.isInteger(state?.budget)?clamp(state.budget):85;
  const before=budget;
  let tool=['route','pack','budget'].includes(state?.tool)?state.tool:'route';
  const checked=new Set(Array.isArray(state?.checked)?state.checked.filter(x=>typeof x==='string'&&/^item[0-3]$/.test(x)):[]);
  let help=false;
  if(!event){
    const destination=q.match(/kyoto|tokyo/),weather=q.match(/no rain|not raining|stopped raining|rain stopped|sun|dry|clear|outdoor|rain|wet|indoor|storm|shower/);
    if(destination)city=destination[0]==='tokyo'?'Tokyo':'Kyoto';
    if(weather){rain=/^(rain$|wet|indoor|storm|shower)/.test(weather[0]);if(rain!==state?.rain)checked.delete('item3');}
    const amount=q.match(/(?:\$|usd\s*|budget(?: of)?\s*|under\s*|for\s*)(\d{1,5})\b|\b(\d{1,5})\s*(?:dollars?|usd)\b|^(\d{2,3})$/);
    if(amount)budget=clamp(Number(amount[1]||amount[2]||amount[3]));
    else if(/cheap|less|save/.test(q))budget=clamp(budget-20);
    if(/pack|bring|checklist|bag/.test(q))tool='pack';
    else if(/cost|breakdown|budget|spend|afford|price|cheap|save|less|split/.test(q))tool='budget';
    else if(destination||weather||/plan|route|itinerary|day|stops|visit/.test(q))tool='route';
    else if(amount)tool='budget';else help=true;
  }
  const packed=['Transit card or ticket money','Charged phone & offline map','Water bottle',rain?'Compact umbrella & dry socks':'Sun protection & walking shoes'];
  const toggle=event.match(/^:toggle (item[0-3])$/),set=event.match(/^:set budget (\d{1,3})$/);
  if(event){
    if(message||!state)throw Error('invalid event');
    if(toggle&&tool==='pack')checked.has(toggle[1])?checked.delete(toggle[1]):checked.add(toggle[1]);
    else if(set&&tool!=='pack')budget=clamp(+set[1]);else throw Error('unavailable control');
  }
  const next={city,rain,budget,tool,checked:[...checked]};
  const rows=[],ids=[];
  function add(id,call){rows.push(`${id} = ${call}`);ids.push(id);}
  const text=(id,t)=>add(id,`Text(${JSON.stringify(t)})`);
  const title={route:rain?'A rainy day':'A day on foot',pack:'Packing list',budget:'Day budget'}[tool];
  add('title',`Heading("${city} · ${title}")`);
  if(help)text('scope','Try Kyoto or Tokyo, rain or sun, a dollar budget, or a packing list.');
  if(tool==='pack'){
    packed.forEach((t,i)=>add(`item${i}`,`Checkbox("${t}", ${toggle&&toggle[1]==='item'+i?!checked.has('item'+i):checked.has('item'+i)})`));
    if(toggle)rows.push(event);
    add('progress',`Meter("Packed", ${checked.size}, 4)`);
    text('summary',checked.size===4?'Bag ready. Check opening hours before leaving.':`${4-checked.size} left · ${rain?'rain':'dry weather'} in ${city}`);
  }else{
    add('budget',`Slider("Day budget · USD", ${set?before:budget}, 20, 300)`);
    if(set){rows.push(`:set budget ${budget}`);rows.push('budget = Slider("Day budget · USD", 85, 20, 300)');}
    const fare=city==='Tokyo'?9:7, entry=rain?(city==='Tokyo'?28:12):0;
    const low=budget<fare+entry+15;
    const food=Math.min(48,Math.floor((budget-fare-(low?0:entry))*.72));
    const leftover=budget-fare-food-(low?0:entry);
    if(tool==='budget'){
      text('fare',`Local transit · $${fare}`);text('food',`Food · $${food}`);
      text('entry',`Admissions · $${low?0:entry}${low?' · free stops only':''}`);
      add('used',`Meter("Allocated USD", ${budget-leftover}, ${budget})`);
      text('reserve',`$${leftover} left for extras · estimates for one, no hotel`);
    }else{
      const route=[...stops[city][Number(rain)]];
      if(low&&rain){route[0]=city==='Tokyo'?'Tokyo Station · explore the underground streets':'Kyoto Station · explore the concourse';if(city==='Tokyo')route[2]='Asakusa · browse the covered Shin-Nakamise arcade';}
      route.forEach((t,i)=>text('stop'+i,['10:00','13:00','16:00'][i]+'  '+t));
      text('cost',`$${budget-leftover} planned · $${leftover} spare · one person, estimated`);
    }
  }
  ids.push('tip');
  return {state:next,ids,event,lines:[`root = Stack([${ids.join(', ')}])`,...rows]};
}

// Parse the actual terminal rows, not a parallel rendering of the source program.
export function decode(raw,ids){
  const frame=raw.replace(/\x1b\[[0-9;]*m/g,'').trimEnd();
  const lines=frame.split('\n'),status=lines.pop(),pending=Number(status.match(/(\d+) pending/)?.[1]);
  if(!Number.isFinite(pending)||status.includes('error:')||lines.length!==ids.length)throw Error('unexpected native frame');
  const items=[];
  lines.forEach((line,i)=>{
    const s=line.trim(),id=ids[i];if(s.startsWith('··· '))return;
    let m;
    if((m=s.match(/^\[([ x])\] (.+?)  :toggle (\w+)$/)))items.push({id:m[3],kind:'check',label:m[2],checked:m[1]==='x'});
    else if((m=s.match(/^(.+?)  [█─]+  (\d+) \/ (\d+)  \d+%(?:  :set (\w+) \d+)?$/)))items.push({id,kind:m[4]?'slider':'meter',label:m[1],value:+m[2],max:+m[3],min:m[4]?20:0});
    else items.push({id,kind:s.startsWith('◆ ')?'heading':'text',label:s.replace(/^◆ /,'')});
  });
  return {frame,pending,items};
}
