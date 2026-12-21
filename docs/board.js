const $=id=>document.getElementById(id),rows=await (await fetch('trace.json')).json();
let edited,paused,timer,step;
function draw(){
 const hit=rows[step][2].match(/Healthy instances.*?(\d+) \/ (\d+)/);
 $('health').textContent=hit?`${hit[1]} of ${hit[2]} healthy · ${hit[2]-hit[1]} need attention`:'Receiving health data…';
 $('fleet').replaceChildren(...Array.from({length:24},(_,i)=>{const el=document.createElement('i');if(!hit)el.style.background='#364960';else if(i>=Number(hit[1]))el.className='bad';return el}));
 $('events').textContent=(paused?'Rollout paused locally. ':'')+(step<12?'Stream open · '+(step+1)+' / 13 frames':'Stream complete.');
}
function reset(){clearInterval(timer);step=2;edited=paused=false;$('stop').disabled=false;$('stop').textContent='Pause rollout';$('qty').value=$('batch').value=4;$('notify').checked=false;$('command').textContent='Set a batch, then send the new default.';draw();timer=setInterval(()=>{drawNext()},1500)}
function drawNext(){if(step>=12)return;step++;draw();if(step===12)clearInterval(timer)}
$('stop').onclick=()=>{paused=true;$('stop').disabled=true;$('stop').textContent='Paused';draw()};
$('batch').oninput=e=>{edited=true;$('qty').value=e.target.value;$('command').textContent=':set limit '+e.target.value};
$('send').onclick=()=>{if(!edited)$('qty').value=$('batch').value=8;$('command').textContent=edited?'Incoming: 8 → kept your edit: '+$('qty').value:'New default applied: 8'};
$('notify').onchange=e=>{$('command').textContent=':toggle alert → '+(e.target.checked?'on':'off')};$('restart').onclick=reset;reset();
