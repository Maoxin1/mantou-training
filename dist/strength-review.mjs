import {entry,exerciseEntryId,sessionMinutes,weekStart,plusDays,sessions,setEffort,
  today,hasActual,dateOK,pendingSetTrial,setTrialSummary,changePlan,copy} from './journal.mjs';
import {kgOf,loadAdvice} from './load-advice.mjs';
import {WORKOUTS,STRENGTH_PLAN} from './strength-plan.mjs';

const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dose=r=>r.left!=null||r.right!=null?'左'+(r.left??'—')+' 右'+(r.right??'—'):r.reps??'—';
const discomfort=f=>f.pain==='yes'||f.painNotes?.trim()||f.recoveryStatus==='affected'||f.setTrialRecovery?.status==='discomfort';
const recent=(s,t,day)=>sessions(s,t.id).filter(x=>x.fields.date>=plusDays(weekStart(day),-21)&&x.fields.date<=day);
export function movementHistory(s,t,id,day=today()){
  return recent(s,t,day).flatMap(se=>{
    const f=se.fields,plan=f.plan.find(e=>e.id===id);
    const log=entry(s,exerciseEntryId(se.id,id))?.fields;
    if(!plan||f.status==='skipped'||!log||['equipment','skipped'].includes(log.exerciseStatus))return [];
    const rows=log.rows.filter(hasActual);
    return rows.length?[{f,plan,rows,partial:log.exerciseStatus==='partial',
      issue:!!discomfort(f)||log.rows.some(r=>r.quality==='pain')}]:[];
  });
}
export function proposals(s,t,day=today()){
  const ideas=[],pending=pendingSetTrial(s,t);
  for(const p of t.plan){
    const stock=STRENGTH_PLAN.find(x=>x.id===p.id);
    if(!stock||p.paused||p.sets!==2||p.variant!==stock.variant||p.min!==stock.min||p.max!==stock.max)continue;
    const history=movementHistory(s,t,p.id,day).filter(h=>h.f.date>=plusDays(day,-13));
    const last=history.at(-1),pair=history.slice(-2);
    if(!last||pair.some(x=>x.issue)||loadAdvice(s,t,p,day).kind==='check')continue;
    const kg=kgOf(last.rows[0].load);
    const aligned=x=>!x.partial&&x.f.status==='complete'&&x.rows.length===2&&x.plan.sets===2&&
      x.plan.max===p.max&&x.plan.min===p.min&&x.rows.every(r=>r.variant===p.variant&&
        (p.sides?r.left>0&&r.right>0:r.reps>0));
    const same=pair.length===2&&pair[0].f.date!==last.f.date&&pair.every(aligned);
    const allowedLoad=kg&&(p.load===stock.load||kgOf(p.load)===kg);
    if(p.id==='dbrow'&&allowedLoad&&same&&!pending&&!t.nextSetTrial&&
      pair.every(x=>!x.f.setTrial&&x.rows.every(r=>r.left>=p.max&&r.right>=p.max&&
        r.quality==='normal'&&kgOf(r.load)===kg&&r.rir!=='0')&&['2','4'].includes(x.rows[1].rir))){
      const missing=pair.some(x=>x.f.pain!=='no'||x.f.recoveryStatus!=='normal');
      ideas.push({id:p.id,kg,title:'划船 · 仅下次 A 场首组试重',
        detail:`肩部舒服且 ${kg} kg 热身顺利才试最小加重档。每侧 8–12 次，留 2–3 次余力。第二组回到 ${kg} kg。`,
        why:`最近两个训练日均用 ${kg} kg 达到上限，动作稳定，末组有余力。`+(missing?'疼痛或恢复尚未完全确认，现场可保留原重。':'')});
    }
    if(p.id==='push'&&same&&!p.setCues&&!p.restTarget&&pair.every(x=>x.rows.at(-1).rir==='0'&&x.rows.every(r=>r.load===p.load))){
      ideas.push({id:p.id,title:'俯卧撑 · 调整余力和休息',detail:'组间约 90 秒，第一组留 2–3 次，第二组留 1–2 次。',why:'最近两个训练日末组都只余 0–1 次。记录休息时长便于比较。'});
    }
    if(p.id==='rear'&&allowedLoad&&aligned(last)&&last.rows.every(r=>kgOf(r.load)===kg)&&!p.setCues&&
      ['fatigue','form'].includes(last.rows[1].quality)){
      ideas.push({id:p.id,kg,title:'反向飞鸟 · B 场调整次数',detail:`单只 ${kg} kg，每组 12–15 次，动作变形就停。`,why:'最近一次末组出现疲劳或动作变形，先维持重量。'});
    }
  }
  return ideas;
}
export function applyChoices(s,choices,day=today()){
  const t=s.journal.trials[s.journal.settings.activeTrial],fresh=proposals(s,t,day);
  if(!choices.length||choices.some(x=>!fresh.some(q=>JSON.stringify(q)===JSON.stringify(x))))throw Error('训练记录已变化，请重新核对');
  const plan=copy(t.plan);
  let setTrial;
  for(const item of choices){
    const e=plan.find(p=>p.id===item.id);
    if(e.id==='dbrow'){
      setTrial={id:crypto.randomUUID(),from:day,workout:'A',exerciseId:e.id,weights:[null,item.kg],
        cue:'肩部舒服且热身顺利才试最小加重档，每侧 8–12 次，留 2–3 次余力'};
    }else if(e.id==='push'){
      e.restTarget=90;e.setCues=['第一组留 2–3 次余力','第二组留 1–2 次余力'];
    }else if(e.id==='rear'){
      e.load='单只 '+item.kg+' kg';e.max=15;e.setCues=['动作变形就停','动作变形就停'];
    }
  }
  changePlan(s,plan,choices.map(i=>i.title).join('、'),{setTrial});
}
export function trialVerdict(s,se){
  const f=se.fields,target=f.setTrial;
  if(!target)return '';
  const rows=entry(s,exerciseEntryId(se.id,target.exerciseId))?.fields.rows||[];
  if(discomfort(f)||rows.some(r=>r.quality==='pain'))return '出现不适，暂停加重，先核对恢复情况。';
  if(!f.setTrialRecovery||f.setTrialRecovery.status==='unknown')return '次日反应未明确，暂缓判断。';
  const [a,b]=rows;
  if(!a||!b||!hasActual(a)||!hasActual(b)||kgOf(b.load)!==target.weights[1]||!kgOf(a.load))return '两组重量或次数还不能对照，暂缓判断。';
  if(kgOf(a.load)<=target.weights[1])return '未提高重量，保留原安排。';
  const p=f.plan.find(x=>x.id===target.exerciseId);
  const reps=r=>p.sides?[r.left,r.right]:[r.reps];
  if(target.exerciseId!=='dbrow'||f.setTrialRecovery.status!=='comfortable'||[a,b].some(r=>r.quality!=='normal'||!['2','4'].includes(r.rir)||r.variant!==p.variant)||
      a.rir!=='2'||reps(a).some(n=>n<8||n>12)||reps(b).some(n=>n<p.min||n>p.max))return '维持原安排，先核对次数、动作、余力与恢复。';
  return '两组达到目标且未反馈不适，可讨论再试一次。后续重量没有自动更改。';
}
const metrics=[['weight','体重 kg','weight_kg'],['waist','腰围 cm','waist_cm'],['chest','胸围 cm','chest_cm'],['leftArm','左臂 cm','left_arm_cm'],['rightArm','右臂 cm','right_arm_cm']];
export function parseMeasures(raw){
  const [header,...lines]=raw.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
  const columns=header.split(',').map(h=>h.replaceAll('"','').trim());
  const required=['date',...metrics.map(x=>x[2])];
  if(!required.every(key=>columns.includes(key)))throw Error('请选择含日期、体重、腰围、胸围和左右臂围的身体历史 CSV。');
  return lines.filter(l=>l.trim()).map(line=>{
    const values=line.split(',').map(v=>v.replaceAll('"','').trim());
    const row={date:values[columns.indexOf('date')]};
    if(!dateOK(row.date))throw Error('CSV 日期无效，请核对文件。');
    for(const [key,,column] of metrics){
      const value=values[columns.indexOf(column)];
      if(!value||value==='null')continue;
      if(!/^\d+(?:\.\d+)?$/.test(value)||Number(value)<=0||Number(value)>1000)throw Error('CSV 测量值无效。');
      row[key]=Number(value);
    }
    return row;
  });
}
function measurements(records,day){
  return '<div class="vital-table"><table><thead><tr><th>项目</th><th>上次</th><th>最近</th><th>变化</th></tr></thead><tbody>'+metrics.map(([key,name])=>{
    const all=records.filter(r=>r.date<=day&&Number.isFinite(r[key])).sort((a,b)=>a.date.localeCompare(b.date));
    const b=all.at(-1),a=all.at(-2),delta=a?Math.round((b[key]-a[key])*10)/10:null;
    const cell=r=>r?`${r[key]}<small>${esc(r.date)}</small>`:'—';
    return `<tr><td>${name}</td><td>${cell(a)}</td><td>${cell(b)}</td><td>${delta==null?'—':(delta>0?'+':'')+delta}</td></tr>`;
  }).join('')+'</tbody></table></div><p class="hint">各项按各自最近两次实测对照。— 表示未测。测量条件可能不同，不能直接推断增肌或减脂。</p>';
}
export function strengthViews({state,trial,modal,save,renderPlan,openAdjust,openSession,openDaily,openTrialRecovery,notify}){
  function proposalDialog(){
    const t=trial(),ideas=proposals(state(),t),snapshot=JSON.stringify(t);
    if(!ideas.length)return openAdjust();
    modal('确认本周调整',`<p>仅影响确认后新建的场次，不改变训练频次。取消勾选即沿用原安排。</p>
      ${ideas.map((x,i)=>`<section class="v-card"><label><input type="checkbox" data-idea="${i}" checked> <b>${esc(x.title)}</b></label>
        <p>${esc(x.detail)}</p><details ${i===0?'open':''}><summary>为什么调整</summary><p>${esc(x.why)}</p></details></section>`).join('')}
      <button class="btn" id="applyIdeas"></button><button class="btn secondary" id="keepPlan">沿用原计划</button>
      <button class="inline" id="manualPlan">自定义后续安排</button>`,'后续训练 · 预览');
    $('journalSave').textContent='确认前不会改动计划';
    const checked=()=>[...$('dialogContent').querySelectorAll('[data-idea]:checked')].map(el=>ideas[Number(el.dataset.idea)]);
    const refresh=()=>{$('applyIdeas').textContent=checked().length?'确认应用 '+checked().length+' 项':'不调整，返回首页';};
    $('dialogContent').querySelectorAll('[data-idea]').forEach(el=>el.onchange=refresh);refresh();
    $('keepPlan').onclick=()=>$('exerciseDialog').close();
    $('manualPlan').onclick=openAdjust;
    $('applyIdeas').onclick=()=>{
      const chosen=checked();
      if(chosen.length&&save(s=>{
        if(JSON.stringify(trial())!==snapshot)throw Error('计划已更新，请重新核对');
        applyChoices(s,chosen);
      },{requireCurrentAccountCache:true})===false)return;
      $('exerciseDialog').close();renderPlan();
      if(chosen.length)notify('已确认 '+chosen.length+' 项，仅用于后续新场次');
    };
  }
  function home(t,se,workout,plan){
    const ideas=proposals(state(),t),pending=pendingSetTrial(state(),t),target=se?.fields.setTrial||(!se?pending:null);
    const test=target?.workout===workout&&target.from<=today()&&plan.find(p=>p.id===target.exerciseId&&!p.paused);
    const cue=plan.find(e=>!e.paused&&e.setCues?.length&&e.id==='rear')||plan.find(e=>!e.paused&&e.setCues?.length);
    const idea=ideas.find(x=>WORKOUTS[workout].ids.includes(x.id));
    const heading=test?test.name+' · 首组试重':cue?cue.name:!se&&idea?'待确认 · '+idea.title:'按当前计划训练';
    const summary=test?'第二组回到 '+target.weights[1]+' kg。'+target.cue:cue?[cue.setCues.join('，'),cue.restTarget?'组间约 '+cue.restTarget+' 秒':''].filter(Boolean).join(' · '):!se&&idea?idea.detail:'点击动作查看目标和重量，热身另计 5–8 分钟。';
    const current=sessions(state(),t.id).filter(x=>x.fields.date>=weekStart(today())&&x.fields.date<=today());
    return `<div class="v-week">${Object.keys(WORKOUTS).map((w,i)=>{
      const match=current.findLast(x=>x.fields.workout===w);
      return `<button type="button" data-workout="${w}" aria-pressed="${w===workout}"><b>${WORKOUTS[w].title}</b><small>${plusDays(weekStart(today()),i*2).slice(5)} · ${match?match.fields.status==='complete'?'已完成':'已记录':'待训练'}</small></button>`;
    }).join('')}</div>
    <div class="v-focus">${!se?`<strong>${esc(heading)}</strong><p>${esc(summary)}</p>`:''}
      <button class="inline" id="weeklyProposals">${ideas.length?'查看 '+ideas.length+' 项调整建议与依据':'调整后续训练安排'} →</button>
      ${pending&&pending.workout!==workout?`<p>下次 ${pending.workout} 场已安排一次试重</p>`:''}</div>`;
  }
  function review(mode='overview',exercise='dbrow'){
    const s=state(),t=trial(),day=today(),start=weekStart(day),all=recent(s,t,day);
    const weeks=Array.from({length:4},(_,i)=>plusDays(start,(i-3)*7));
    const count=list=>list.filter(x=>x.fields.status==='complete').length;
    const list=all.filter(x=>x.fields.date>=start);
    let html=`<div class="v-switch">${[['overview','近四周'],['actions','动作表现'],['week','本周实做']].map(([k,v])=>`<button data-tab="${k}" aria-pressed="${mode===k}">${v}</button>`).join('')}</div>`;
    if(mode==='overview'){
      const filled=list.filter(x=>x.fields.recoveryStatus||x.fields.setTrialRecovery).length;
      const days=Object.values(s.journal.entries).filter(x=>x.kind==='daily'&&!x.deleted).map(x=>x.fields);
      const times=list.map(x=>sessionMinutes(x.fields)).filter(Number.isFinite);
      html+=`<div class="v-stats"><div>${count(all)} 场<small>四周完成</small></div><div>${count(list)} 场<small>本周完成</small></div><div>${filled}/${list.length}<small>本周恢复已填</small></div></div>
      <section class="v-card"><b>力量训练 · 完成场数</b><div class="v-chart">${weeks.map(w=>{
        const n=count(all.filter(x=>weekStart(x.fields.date)===w)),outside=plusDays(w,6)<t.start;
        return `<div>${outside?'—':n+' 场'}<span style="height:${Math.min(90,n*19)}px"></span><small>${w.slice(5)} 起</small></div>`;
      }).join('')}</div><p class="hint">仅计当前三日计划中已完成的场次。当前阶段从 ${t.start} 开始。${times.length?'本周 '+times.length+' 场有时长，平均 '+(times.reduce((a,b)=>a+b,0)/times.length).toFixed(1)+' 分钟。':'本周暂无已记录时长。'}</p>
      <button class="inline" data-tab="actions">查看动作依据 →</button></section>
      <section class="v-card"><b>身体测量</b><div id="measureTable">${measurements(days,day)}</div>
      <button class="inline" id="measureToday">填写今日测量</button>
      <details><summary>临时查看身体历史 CSV</summary><p class="hint">仅本页在本机读取，单独显示，不写入账号，关闭后清除。</p><input id="measureFile" type="file" accept=".csv"><div id="measureLocal"></div></details></section>`;
    }else if(mode==='actions'){
      const p=t.plan.find(x=>x.id===exercise),rows=movementHistory(s,t,exercise,day),idea=proposals(s,t,day).find(x=>x.id===exercise);
      const advice=loadAdvice(s,t,p,day);
      html+=`<div class="v-moves">${t.plan.map(e=>`<button data-move="${e.id}" aria-pressed="${e.id===exercise}">${esc(e.name)}</button>`).join('')}</div>
      <section class="v-card"><b>${esc(p.name)}</b>
      ${rows.slice().reverse().map(({f,rows})=>`<div class="v-line"><b>${f.date} · ${f.workout}</b>${rows.map(r=>`<p>${esc(r.variant)} · ${esc(r.load)} · ${dose(r)} 次 · ${esc(setEffort(r))}</p>`).join('')}</div>`).join('')||'<p>当前阶段近四周暂无该动作记录。</p>'}</section>
      <div class="v-focus">${esc(idea?idea.detail+' '+idea.why:rows.at(-1)?.issue?'有不适记录，先核对恢复情况。':advice.text)}</div>
      <p class="hint">动作版本、阻力和状态需一致才能比较。单次表现不会自动修改计划。</p>`;
    }else{
      html+=list.slice().reverse().map(se=>{
        const f=se.fields,attempt=setTrialSummary(s,se);
        return `<section class="v-card"><b>${f.date} · ${f.workout} 场</b>
          <button class="inline" data-open-log="${esc(se.id)}">本场明细</button>
          ${attempt?`<p>${esc(attempt.title)}</p>${attempt.groups.map(g=>`<p>${esc(g)}</p>`).join('')}<p>次日反馈 · ${esc(attempt.feedback)}</p>
          <div class="v-focus">${esc(trialVerdict(s,se))}</div>${attempt.recorded&&f.date<day?`<button class="inline" data-recover="${esc(se.id)}">填写或修改反馈</button>`:''}`:f.plan.map(p=>{
            const rows=entry(s,exerciseEntryId(se.id,p.id))?.fields.rows||[];
            return `<p>${esc(p.name)} · 目标 ${p.min}–${p.max} 次 · 实做 ${rows.filter(hasActual).map(r=>esc(r.load)+' '+dose(r)).join(' / ')||'未记录'}</p>`;
          }).join('')}</section>`;
      }).join('')||'<p>本周暂无训练记录。</p>';
    }
    modal('四周复盘',html,weeks[0]+' 至 '+day);
    $('journalSave').hidden=true;
    const bind=(attr,fn)=>$('dialogContent').querySelectorAll('['+attr+']').forEach(b=>b.onclick=()=>fn(b.getAttribute(attr)));
    bind('data-tab',m=>review(m));bind('data-move',id=>review('actions',id));bind('data-open-log',openSession);bind('data-recover',openTrialRecovery);
    if($('measureToday'))$('measureToday').onclick=()=>{openDaily(day);$('measureFields').open=true;$('measureFields').scrollIntoView();};
    if($('measureFile'))$('measureFile').onchange=async ev=>{
      const file=ev.target.files[0],panel=$('measureLocal');if(!file)return;
      try{
        if(file.size>1024*1024)throw Error('请使用 1 MB 以内的 CSV。');
        panel.innerHTML=measurements(parseMeasures(await file.text()),day);
      }catch(e){panel.textContent=e.message;}
    };
  }
  return {home,proposalDialog,review};
}
