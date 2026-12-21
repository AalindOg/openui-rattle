'use strict';
const $ = selector => document.querySelector(selector);
const log = $('section'), drawer = $('#drawer'), source = $('#source');
const create = (tag, text = '') => Object.assign(document.createElement(tag), {textContent:text});
let state = null, controller, answer, latest, retry;

function inspect(open) {
  const mobile = matchMedia('(max-width:840px)').matches;
  drawer.close();
  if (open) mobile ? drawer.showModal() : drawer.show();
  source.setAttribute('aria-expanded', String(open));
  if (!open) source.focus();
}
source.onclick = () => inspect(!drawer.open);
$('#close').onclick = () => inspect(false);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && drawer.open) inspect(false);
});
matchMedia('(max-width:840px)').onchange = () => { if (drawer.open) inspect(true); };

// Patch by id, keeping the same focused input across full snapshots.
function render(items) {
  const rows = new Map(Array.from(answer.children, row => [row.key, row]));
  items.forEach(({id, kind, label, checked, min, max, value}, i) => {
    const key = `${kind}:${id}`;
    let row = rows.get(key);
    rows.delete(key);
    if (!row) {
      const control = ['slider','check','meter'].includes(kind);
      row = create(control ? 'label' : kind === 'heading' ? 'h2' : 'div');
      row.className = kind;
      row.key = key;
      row.caption = create('span');
      row.append(row.caption);
      if (control) {
        const input = row.input = create(kind === 'meter' ? 'progress' : 'input');
        if (kind === 'check') {
          input.type = 'checkbox';
          row.prepend(input);
          input.onchange = () => edit(`:toggle ${id}`);
        } else {
          if (kind === 'slider') {
            input.type = 'range';
            row.amount = create('output');
            row.prepend(row.amount);
            input.oninput = () => {
              row.amount.value = '$' + input.value;
              edit(`:set ${id} ${input.value}`);
            };
          }
          row.append(input);
        }
      }
    }
    row.caption.textContent = label;
    if (kind === 'slider') {
      Object.assign(row.input, {min:min ?? 20, max:max ?? 300, value:value ?? state.budget});
      row.amount.value = '$' + row.input.value;
    } else if (kind === 'check') row.input.checked = !!checked;
    else if (kind === 'meter') {
      row.input.max = (max ?? 100) - (min ?? 0);
      row.input.value = (value ?? 0) - (min ?? 0);
    }
    if (row !== answer.children[i]) answer.insertBefore(row, answer.children[i] || null);
  });
  rows.forEach(row => row.remove());
}

function apply(s) {
  state = s.state;
  const tokyo = state.city === 'Tokyo';
  $('aside').classList.toggle('tokyo',tokyo);
  $('h1').textContent = state.city;
  $('#coords').textContent = tokyo ? '35.68° N   139.69° E' : '35.01° N   135.77° E';
  $('nav span').textContent = tokyo ? 'Kyoto' : 'Tokyo';
  $('pre').textContent = s.program;
  $('#frame').textContent = s.frame;
  $('#meta').textContent = [s.engine,s.model,s.pending ? `${s.pending} pending` : ''].filter(Boolean).join(' · ');
  answer.className = state.tool + (s.done ? '' : ' busy');
  render(s.items);
  latest = s;
}

function ask(message) {
  if (answer) {
    answer.classList.remove('busy');
    answer.querySelectorAll('input').forEach(input => input.disabled = true);
    if (!answer.childElementCount) answer.remove();
  }
  const question = create('div', message);
  question.className = 'question';
  answer = create('article');
  answer.setAttribute('aria-live','polite');
  latest = null;
  log.append(question,answer);
  log.scrollTop = log.scrollHeight;
  turn({message,state});
}
function edit(event) {
  const previous = state;
  // Carry unacknowledged edits into a rapid follow-up without changing this request's base.
  const [,id,value] = event.split(' ');
  state = value ? {...state,budget:Number(value)} : {...state,checked:state.checked.includes(id)
    ? state.checked.filter(x => x !== id) : [...state.checked,id]};
  turn({message:'',event,state:previous});
}
async function turn(body) {
  controller?.abort();
  controller = new AbortController();
  const {signal} = controller;
  retry?.remove();
  answer.classList.add('busy');
  try {
    const response = await fetch('/turn', {method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if (!response.ok) throw Error();
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    while (true) {
      const {value,done} = await reader.read();
      if (signal.aborted) return;
      const lines = (buffer + (value ?? '')).split('\n');
      buffer = done ? '' : lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        const follow = !body.event && log.scrollHeight-log.scrollTop-log.clientHeight < 24;
        const s = JSON.parse(line);
        apply(s);
        if (follow) {
          const top = answer.getBoundingClientRect().top - log.getBoundingClientRect().top;
          log.scrollTop += Math.max(0, top - 14);
        }
        if (s.done) { reader.cancel().catch(()=>{}); return; }
      }
      if (done) throw Error();
    }
  } catch {
    if (signal.aborted) return;
    if (latest) apply(latest);
    answer.classList.remove('busy');
    retry = create('button','Update interrupted · Retry');
    retry.onclick = () => turn(body);
    log.append(retry);
    log.scrollTop = log.scrollHeight;
  }
}
$('form').onsubmit = e => {
  e.preventDefault();
  const input = $('form input');
  if (input.value.trim()) { ask(input.value.trim()); input.value = ''; }
};
document.querySelectorAll('nav button').forEach((button,i) => {
  button.onclick = () => ask(['What if it rains?', 'Show my budget', 'What should I pack?', `Plan a day in ${$('nav span').textContent}`][i]);
});
ask('Plan a day in Kyoto for $85');
