import {hasActual,setEffort} from './journal.mjs';

const $=id=>document.getElementById(id);
const put=(field,v)=>{
  field.value=v;
  field.dispatchEvent(new Event('input',{bubbles:true}));
  field.dispatchEvent(new Event('change',{bubbles:true}));
};
function stepper(el,increment,cap){
  const group=document.createElement('div');
  group.className='set-stepper';
  el.before(group);
  for(const sign of [-1,1]){
    const b=document.createElement('button');
    b.type='button';b.textContent=sign<0?'−':'＋';
    b.setAttribute('aria-label',(sign<0?'减少':'增加')+(el.id==='quickWeight'?'重量':'次数'));
    b.onclick=event=>{
      event.preventDefault();
      if(el.readOnly||!el.value.trim()){el.focus();return;}
      const n=Number(el.value.replace(',','.'));
      if(Number.isFinite(n))put(el,Math.min(cap,Math.max(increment===1?0:0.01,Math.round((n+sign*increment)*100)/100)));
    };
    group.append(b);
    if(sign<0)group.append(el);
  }
}
function shortcuts(field,values){
  const group=document.createElement('div');
  group.className='set-choices';
  const refresh=()=>[...group.children].forEach(b=>b.setAttribute('aria-pressed',String(field.value===b.dataset.value)));
  values.forEach(([v,name])=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=name;b.dataset.value=String(v);
    b.onclick=()=>put(field,field.tagName==='SELECT'&&field.value===String(v)?'':v);
    group.append(b);
  });
  field.addEventListener('input',refresh);field.addEventListener('change',refresh);
  field.closest('label').after(group);refresh();
}
const cache={
  get(key){try{return JSON.parse(sessionStorage.getItem(key))}catch{return null}},
  set(key,value){try{sessionStorage.setItem(key,JSON.stringify(value))}catch{}},
  clear(key){try{sessionStorage.removeItem(key)}catch{}}
};
export function bindSetControls({session,plan,index,previous,current,log,trialGroup,baseline,undo,edit,stop}){
  const form=$('quickSetForm'),rep=$('quickReps'),weight=$('quickWeight'),rest=$('quickRest');
  const key=['training-set-v1',session.fields.trialId,session.id,plan.id,index,log?.updated||session.created].join(':');
  const draft=cache.get(key)||{};
  const rir=form.querySelector('[data-field=rir]'),quality=form.querySelector('[data-field=quality]');
  const choices=trialGroup&&!index&&plan.id==='dbrow'?[8,10,12]:[plan.min,Math.round((plan.min+plan.max)/2),plan.max];
  shortcuts(rep,[...new Set(choices)].map(v=>[v,v+' 次']));
  stepper(rep,1,600);
  if(weight)stepper(weight,0.25,1000);
  if($('quickRight'))stepper($('quickRight'),1,600);
  shortcuts(rir,[['exact0','0'],['exact1','1'],['exact2','2'],['exact3','3'],['4','4+']]);
  shortcuts(quality,[['normal','稳定'],['fatigue','明显疲劳'],['form','变形'],['pain','不适']]);
  if($('quickUsual'))$('quickUsual').onclick=()=>{
    $('quickLoad').open=true;
    put(weight,baseline);
    $('quickSetTarget').textContent='本组沿用 '+baseline+' kg · '+(plan.sides?'每侧 ':'')+plan.min+'–'+plan.max+' 次';
  };
  $('quickStop').onclick=stop;
  const fields=[rep,weight,$('differentSides'),$('quickRight'),rir,quality,rest,$('quickLoadTier'),$('splitMode'),$('splitKg')].filter(Boolean);
  const fieldKey=el=>el.id||el.dataset.field;
  const store=()=>{
    draft.fields=Object.fromEntries(fields.map(el=>[fieldKey(el),el.type==='checkbox'?el.checked:el.value]));
    cache.set(key,draft);
  };
  if(draft.fields){
    const tier=$('quickLoadTier');
    if(tier&&draft.fields[tier.id])put(tier,draft.fields[tier.id]);
    fields.filter(el=>el!==tier).forEach(el=>{
      const value=draft.fields[fieldKey(el)];
      if(value==null)return;
      if(el.type==='checkbox'){el.checked=!!value;el.dispatchEvent(new Event('change'))}
      else put(el,value);
    });
  }
  form.addEventListener('input',store);
  form.addEventListener('change',store);
  if(rest&&previous&&Number.isSafeInteger(previous.restStartedAt)&&!hasActual(current)&&previous.quality!=='pain'){
    const el=document.createElement('section');
    el.className='v-pause';el.id='setPause';
    const duration=plan.restTarget||plan.rest;
    const count=plan.sides?'左 '+(previous.left??'—')+' / 右 '+(previous.right??'—'):previous.reps;
    el.innerHTML=`<div class="v-ring"><div><small>组间休息</small><b id="remaining"></b><small id="passed"></small></div></div>
      <div class="v-switch"><button type="button" id="addRest">＋ 15 秒</button><button type="button" id="undoPrevious">撤销上一组</button></div>
      <div class="v-line"><strong id="previousResult"></strong> <button type="button" class="inline" id="editPrevious">修改</button></div>
      <div class="v-focus" id="nextDose"></div><button type="button" class="btn" id="startFollowing">开始下一组 →</button>
      <p class="hint">点开始记录实际休息秒数。可手动修正，超过 10 分钟请手填。</p>`;
    const lastLoad=trialGroup&&index===1?baseline+' kg':$('quickLoadLabel')?.textContent||plan.load;
    $('dialogContent').prepend(el);
    $('previousResult').textContent=previous.load+' · '+count+' 次 · '+setEffort(previous);
    $('nextDose').textContent='下一组 · '+lastLoad+' · '+(plan.sides?'每侧 ':'')+plan.min+'–'+plan.max+' 次 '+(plan.setCues?.[index]||'');
    $('undoPrevious').onclick=()=>{if(confirm('撤销刚记录的上一组并重新填写？')){cache.clear(key);undo()}};
    $('editPrevious').onclick=edit;
    const elapsed=()=>Math.floor((Date.now()-previous.restStartedAt)/1000);
    const pad=n=>String(n).padStart(2,'0');
    const tick=()=>{
      if(!el.isConnected||!$('exerciseDialog').open){clearInterval(clock);return}
      const max=duration+(draft.extra||0),sec=elapsed(),left=Math.max(0,max-sec);
      $('remaining').textContent=pad(Math.floor(left/60))+':'+pad(left%60);
      $('passed').textContent='已休息 '+sec+' 秒';
      el.style.setProperty('--remain',Math.round(360*left/max)+'deg');
    };
    const clock=setInterval(tick,350);
    $('addRest').onclick=()=>{draft.extra=(draft.extra||0)+15;store();tick()};
    $('startFollowing').onclick=()=>{
      const sec=elapsed();
      if(sec>=0&&sec<=600)put(rest,sec);
      clearInterval(clock);el.remove();$('exerciseDialog').scrollTop=0;
    };
    if(rest.value||elapsed()<0||elapsed()>600){clearInterval(clock);el.remove()}else tick();
  }
  return ()=>cache.clear(key);
}
