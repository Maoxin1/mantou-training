import {atlas} from './muscles.mjs';
import {strengthViews,trialVerdict,movementHistory} from './strength-review.mjs';
import {bindSetControls} from './set-controls.mjs';
import {countedGroups,journalIcon,planCard} from './journal-cards.mjs';
import {loadAdvice,plateVariant,bottleVariant,rodSetup,kgOf} from './load-advice.mjs';
import {exerciseDemoList,exerciseDemoHTML,bindExerciseDemo} from './exercise-demos.mjs';
import {STRENGTH_ROUTINE,STRENGTH_PLAN,WORKOUTS,isStrength,defaultWorkout,workoutPlan} from './strength-plan.mjs';
import {sleepSection,bindSleepImport,bindHealthConnectImport} from './sleep-ui.mjs';
import {mealOwner,activityEnergyRequest} from './cloud.mjs';
import {mealPhotoSection,bindMealPhotos,mealArchive,mealArchives,restoreMealArchive} from './meal-photos.mjs';
import {DEFAULT_PLAN,LABELS,label,today,weekStart,plusDays,dateOK,copy,activeTrial,startTrial,startSession,beginSessionClock,endSessionClock,sessionMinutes,exerciseOutcome,entry,writeEntry,exerciseEntryId,blankRows,sessions,sessionExercises,hasActual,removeEntry,changePlan,validatePlan,trialSummary,trialMarkdown,weeklyBrief,pendingSetTrial,validateSetTrial,setTrialExercises,setTrialSummary,setTrialRecoveryLabels,exactRir,setEffort} from './journal.mjs';
const clockRunning=fields=>Boolean(fields?.trainingClock&&!fields.trainingClock.endedAt);
const clockLabel=fields=>{
  const clock=fields?.trainingClock;
  if(!clock)return '';
  const time=ms=>new Date(ms).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
  if(!clock.endedAt)return '计时中 · '+time(clock.startedAt)+' 开始';
  const minutes=sessionMinutes(fields);
  return time(clock.startedAt)+'–'+time(clock.endedAt)+' · '+(minutes==null?'请补填实际耗时':'正课 '+minutes+' 分钟');
};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
function input(key,title,value,type='text',extra=''){return `<label class="journal-field"><span>${title}</span><input class="text-input" data-field="${key}" type="${type}" value="${esc(value??'')}" ${type==='number'?'min="0" max="100000" step="any"':''} ${type==='text'?'maxlength="200"':''} ${extra}></label>`;}
function area(key,title,value,placeholder=''){return `<label class="journal-field"><span>${title}</span><textarea class="text-input" data-field="${key}" rows="3" maxlength="6000" placeholder="${esc(placeholder)}">${esc(value??'')}</textarea></label>`;}
function select(key,title,value,group){return `<label class="journal-field"><span>${title}</span><select class="text-input" data-field="${key}"><option value="">未填写</option>${Object.entries(LABELS[group]).map(([v,t])=>`<option value="${v}" ${v===value?'selected':''}>${t}</option>`).join('')}</select></label>`;}
const exactEffort={...LABELS.rir,...Object.fromEntries([0,1,2,3].map(n=>['exact'+n,'余力'+n+'次']))};
function effortOptions(row,exact){
  const reps=exactRir(row);
  const value=reps===undefined?row.rir:'exact'+reps;
  return '<option value="">未填写</option>'+Object.entries(exact||reps!==undefined?exactEffort:LABELS.rir)
    .map(([key,caption])=>`<option value="${key}" ${key===value?'selected':''}>${caption}</option>`).join('');
}
function recordEffort(row,value){
  if(value.startsWith('exact')){
    row.rirExact=Number(value.slice(5));
    row.rir=row.rirExact<2?'0':'2';
  }else{
    row.rir=value;
    delete row.rirExact;
  }
}
const mealGuide=()=>`<details class="journal-guide"><summary>饮食试行安排与替换</summary><p>目标：吃得足够、支持训练和恢复，先不主动减重。预算分配需要用实际购买验证。</p><div class="meal-guide"><p><b>早餐 · 约6元</b><br>2颗鸡蛋＋红薯／燕麦／馒头＋约300毫升牛奶。</p><p><b>午餐 · 约12元</b><br>米饭／面条＋一掌心肉或鱼＋1–2拳蔬菜。外食不足时补鸡蛋、豆腐、鸡肉或部分自带。</p><p><b>晚餐 · 约10元</b><br>正常份量的主食＋一掌心肉或鱼＋约200克豆腐＋1–2拳蔬菜。肉已较多时，豆腐可移到午餐。</p><p><b>水果 · 约2元</b><br>当季水果约200–350克。咖啡费用也计入预算，优先自备。</p></div><p>主食以吃饱、支持活动为起点，不因加奶或豆腐就自动删掉原有主食。训练或打球后明显更饿，可加主食或小加餐并记录。</p><p>先详记3个代表日：普通日、力量训练日、羽毛球日。注明肉类生／熟、包装总量和实际食用量；不直接把包装克数当作纯肉量。</p><p>咖啡固定产品和粉量；杯子水量不能代表咖啡因剂量。结合睡眠、胃部和心悸等反馈调整，不用咖啡代替食物。</p><p class="hint">此模板不能保证具体热量或蛋白质达标。核对实际食物后再决定调整。<a href="https://dg.cnsoc.org/article/04/70JvPbFmTlyZbjoO67LeRg.html" target="_blank" rel="noopener">膳食指南参考</a></p></details>`;
export function mountJournal({getState,transact,restoreRecords,notify,download,legacyPlan,legacyHistory}){
  let selectedSession=null,selectedDate=today(),planMode=false,selectedWorkout=defaultWorkout(today());
  const state=()=>getState(),trial=()=>activeTrial(state());
  const guard=fn=>{try{return fn();}catch(e){notify(e.message);return null;}};
  function modal(title,html,eyebrow='每日记录'){
    $('dialogTitle').textContent=title;$('dialogEyebrow').textContent=eyebrow;
    $('dialogContent').innerHTML=`<p class="hint" id="journalSave" role="status">填写后自动保存</p>${html}`;
    if(!$('exerciseDialog').open)$('exerciseDialog').showModal();$('exerciseDialog').scrollTop=0;
  }
  function save(fn,options){
    const status=$('journalSave');
    try{
      const result=transact(fn,options);
      if(status){status.textContent='已保存本机；登录后联网自动同步';status.classList.remove('error');}
      return result;
    }catch(e){
      if(status){status.textContent='保存失败：'+e.message+'。当前输入请先保留。';status.classList.add('error');}
      notify(e.message);
      return false;
    }
  }
  function bindFields(id,kind,initial={}){
    $('dialogContent').querySelectorAll('[data-field]').forEach(el=>{
      el.addEventListener('input',()=>{
        if(!el.checkValidity()){$('journalSave').textContent='输入尚未保存：请填写有效数值或日期。';return;}
        const key=el.dataset.field,value=el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
        if((key==='date'||key==='recoveryDate')&&value&&(!dateOK(value)||value>today())){$('journalSave').textContent='输入尚未保存：实际日期不能晚于今天。';return;}
        save(s=>writeEntry(s,id,kind,{...(entry(s,id)?{}:initial),[key]:value}));
          if(kind==='session'&&key==='date'&&$('sessionSleep')){
            $('sessionSleep').innerHTML=sleepSection(state(),entry(state(),id).fields.date)||'<p class="hint">前一晚睡眠 · 待同步</p>';
          }
      });
    });
  }
  function openStart(){
    modal('开始两周试行',`<form id="startTrialForm">${input('start','开始日期',today(),'date')}${input('budget','每日饮食预算（元）',30,'number','max="10000"')}<p class="hint">周二、周四同表全身训练，周末一次羽毛球。正式开始后保留阶段和记录；满两周只生成复盘，不自动加量。</p><button class="btn" type="submit">确认开始试行</button></form>`,'两周 · 四次力量训练');
    $('startTrialForm').onsubmit=ev=>{ev.preventDefault();guard(()=>{const start=$('dialogContent').querySelector('[data-field=start]').value,budget=Number($('dialogContent').querySelector('[data-field=budget]').value);transact(s=>startTrial(s,{start,budget}));selectedSession=null;$('exerciseDialog').close();renderPlan();});};
  }
  function openStrength(){
    const previous=trial();
    modal('三日力量训练 · 确认安排',`<p>周一 A、周三 B、周五 C，周末一次羽毛球。正课30分钟，热身另计5–8分钟；相邻力量日尽量间隔一天，可按恢复顺延。</p><p>这是持续训练阶段，每周复盘；旧阶段、训练记录和餐照保留。</p>${Object.entries(WORKOUTS).map(([key,w])=>`<details class="journal-guide" ${key==='A'?'open':''}><summary>${w.title} · 5个动作</summary>${workoutPlan(STRENGTH_PLAN,key).map(e=>`<p>${esc(e.name)}：2组 × ${e.sides?'每侧 ':''}${e.min}–${e.max}次</p>`).join('')}</details>`).join('')}<p>大多数动作留2–3次余力，新哑铃动作先留3–4次。标准俯卧撑先从8–10次校准，目标范围仍为6–12次。主动作休息90–120秒，辅助动作60–90秒。</p>${strengthEquipment()}<form id="startStrengthForm">${input('start','阶段开始日期',today(),'date',`max="${today()}"`)}<p class="hint">先让手机和平板都更新到2.4.0或更高版本，再切换。确认后，以后新建的场次使用三日动作表；已有场次仍可补记。</p><button class="btn" id="confirmStrength" type="submit">确认启用三日计划</button></form>`,'已核对方案 · 确认后启用');
    $('journalSave').textContent='正在预览，尚未改变当前计划。';
    $('startStrengthForm').onsubmit=ev=>{
      ev.preventDefault();const button=$('confirmStrength');if(button.disabled)return;button.disabled=true;
      const start=$('startStrengthForm').querySelector('[data-field=start]').value;
      if(save(s=>{if(trial()!==previous)throw Error('当前数据已更新，请关闭后重新核对');return startTrial(s,{start,budget:previous?.budget??30,routine:STRENGTH_ROUTINE});},{requireCurrentAccountCache:true})===false){button.disabled=false;return;}
      selectedSession=null;selectedWorkout=defaultWorkout(today());$('exerciseDialog').close();renderPlan();notify('三日力量阶段已启用，旧记录保留');
    };
  }
  function strengthEquipment(){return `<details class="journal-guide"><summary>最少器械与初始强度</summary><p>一对可调哑铃：轻重量起步，按能力逐步加重；按已购器械的实际配重组合记录。优先选可小步加重的配置，按单只哑铃标重记录；套装总重不等于单只重量。</p><p>沿用瑜伽垫，划船用稳固支撑；不必另购训练凳。重量从动作可控、保留余力的程度选择，记录每只实际重量，不按包装总重填写。</p><p>器械未齐就标记缺器械。临时用弹力带划船或臀桥时，写明实际替代动作、双侧／单侧次数和阻力；替代记录不能与哑铃动作直接合并作为加量依据。</p></details>`;}
  function openNewStrengthSession(date=today()){
    const t=trial();
    if(!isStrength(t)){selectedSession=transact(s=>startSession(s,{date}));openSession(selectedSession);return;}
    modal('选择本次动作表',`<form id="newStrengthSessionForm">${input('date','实际训练日期',date,'date',`min="${t.start}" max="${today()}"`)}<label class="journal-field">动作表<select class="text-input" data-field="workout">${Object.entries(WORKOUTS).map(([key,w])=>`<option value="${key}" ${key===defaultWorkout(date)?'selected':''}>${w.title}</option>`).join('')}</select></label><p class="hint">所选日期均可使用 A、B 或 C 表。确认后另建一场，已有场次照常保留。</p><button class="btn" type="submit">新建本次训练</button></form>`,'三日力量训练');
    $('journalSave').textContent='选择后新建；尚未记录本次训练。';
    $('newStrengthSessionForm').onsubmit=ev=>{
      ev.preventDefault();
      guard(()=>{
        const form=ev.currentTarget,button=form.querySelector('button');
        if(button.disabled)return;
        const date=form.querySelector('[data-field=date]').value,workout=form.querySelector('[data-field=workout]').value;
        button.disabled=true;
        try{
          selectedSession=transact(s=>{
            if(activeTrial(s)?.id!==t.id)throw Error('当前阶段已改变，请重新选择');
            return startSession(s,{date,workout});
          });
        }catch(e){button.disabled=false;throw e;}
        if($('beginSession'))renderPlan();
        openSession(selectedSession);
      });
    };
  }
  const views=strengthViews({state,trial,modal,save,renderPlan,openAdjust,openSession,openDaily,openTrialRecovery,notify});
  let workoutOverride=null;
  function chosenSession(){
    const activeId=trial()?.id;
    const selected=selectedSession&&entry(state(),selectedSession);
    if(selected&&selected.fields.trialId===activeId)return selected;
    const recent=sessions(state(),activeId);
    if(workoutOverride===activeId)return recent.findLast(item=>item.fields.date===today()&&item.fields.workout===selectedWorkout)||null;
    const todaysSession=recent.findLast(item=>item.fields.date===today());
    return todaysSession||recent.findLast(item=>clockRunning(item.fields)&&Date.now()-item.fields.trainingClock.startedAt<=120*60_000)||null;
  }
  function getOrCreateSession(){
    const existing=chosenSession();
    if(existing)return existing;
    selectedSession=transact(s=>startSession(s,{workout:selectedWorkout}),{requireCurrentAccountCache:true});
    return entry(state(),selectedSession);
  }

  function currentPlan(t,se){
    const plan=se?.fields.plan||(isStrength(t)?workoutPlan(t.plan,selectedWorkout):t?.plan||DEFAULT_PLAN);
    return plan.map(exercise=>{
      const latest=t?.plan.find(p=>p.id===exercise.id);
      return latest?.paused?{...exercise,paused:true,pauseReason:latest.pauseReason}:exercise;
    });
  }
  function exerciseLog(se,exercise,s=state()){
    return se?entry(s,exerciseEntryId(se.id,exercise.id)):null;
  }
  function nextExercise(plan,se,s=state()){
    let first;
    for(const exercise of plan){
      if(exercise.paused)continue;
      const log=exerciseLog(se,exercise,s);
      if(['equipment','skipped'].includes(log?.fields.exerciseStatus))continue;
      const groups=countedGroups(exercise,log);
      const pending=groups.indexOf(false);
      if(pending!==-1)return {exercise,groups,pending};
      first??={exercise,groups,pending};
    }
    return first;
  }
  function beginTraining(){
    const t=trial(),se=chosenSession();
    const next=nextExercise(currentPlan(t,se),se);
    if(!next){
      if(se)openSession(se.id);
      else notify('本次动作均已暂停，请先核对后续训练安排');
      return;
    }
    if(se&&(se.fields.trainingClock?.endedAt||se.fields.status==='complete'||next.pending<0))return openSession(se.id);
    const liveStrength=isStrength(t)&&(!se||se.fields.date===today()||clockRunning(se.fields));
    if(!se||liveStrength&&!se.fields.trainingClock&&next.pending===0){
      selectedSession=transact(s=>{
        const id=se?.id||startSession(s,{workout:selectedWorkout});
        if(liveStrength)beginSessionClock(s,id);
        return id;
      },{requireCurrentAccountCache:true});
      renderPlan();
    }
    const session=entry(state(),se?.id||selectedSession);
    if(liveStrength&&next.pending>=0){
      openQuickSet(session.id,next.exercise.id,next.pending);
    }else openExercise(session.id,next.exercise.id,next.pending);
  }
  function openExerciseDemos(){
    modal('动作示范',exerciseDemoList.map(({id,title})=>
      `<button type="button" class="journal-log" data-demo-id="${id}">${esc(title)}</button>`).join(''),'三日力量训练');
    $('journalSave').hidden=true;
    $('dialogContent').querySelectorAll('[data-demo-id]').forEach(button=>button.onclick=()=>{
      const id=button.dataset.demoId;
      modal('动作示范',`${exerciseDemoHTML(id)}<button type="button" class="inline" id="backExerciseDemos">返回动作示范</button>`,'三日力量训练');
      $('journalSave').hidden=true;
      bindExerciseDemo($('exerciseDialog'),id);
      $('backExerciseDemos').onclick=openExerciseDemos;
    });
  }
  function renderPlan(){
    if(planMode){legacyPlan();const back=document.createElement('button');back.className='inline';back.textContent='← 返回当前训练';back.onclick=()=>{planMode=false;renderPlan();};$('main').prepend(back);return;}
    const t=trial(),strength=isStrength(t),se=t?chosenSession():null,detailsOpen=$('planDetails')?.open||false;
    const actionsOpen=$('sessionActions')?.open||false;
    const date=se?.fields.date||today(),historical=date<today()&&!clockRunning(se?.fields);
    const plan=currentPlan(t,se),next=t?nextExercise(plan,se):null;
    const upcoming=se?null:pendingSetTrial(state(),t);
    function loadHint(exercise){
      if(!strength||exercise.paused)return '';
      if(historical)return '当时计划 · '+exercise.load;
      const advice=loadAdvice(state(),t,exercise,date);
      if(advice.kind==='measure')return '待确认单只哑铃标重';
      if(advice.kind==='check')return '有不适反馈 · 先核对';
      if(advice.target?.variant===plateVariant)return '建议 · 每手握一片 '+kgOf(advice.target.load)+' kg';
      if(advice.target?.variant===bottleVariant)return '建议 · 每手水瓶约 '+kgOf(advice.target.load)+' kg';
      if(advice.target?.load===rodSetup)return '填写单只哑铃标重';
      if(advice.target)return '建议 · '+advice.target.load;
      if(advice.kind==='info')return exercise.id==='split'&&exercise.load!=='先自重，再按余力选择负重'?'计划 · '+exercise.load:advice.text;
      return kgOf(exercise.load)?'计划 · '+exercise.load:advice.text;
    }
    const picker=strength&&!se?`<label class="workout-picker"><span aria-hidden="true">换表 ${journalIcon('arrow')}</span>
      <select id="strengthWorkout" aria-label="换动作表">${Object.entries(WORKOUTS).map(([key,w])=>`<option value="${key}" ${key===selectedWorkout?'selected':''}>${w.title}</option>`).join('')}</select></label>`:'';
    const closed=se&&(se.fields.trainingClock?.endedAt||se.fields.status==='complete');
    const outcome=closed?({complete:'训练已完成',partial:'部分完成',skipped:'未训练'}[se.fields.status]||'本场已结束'):'';
    const resume=se&&next&&!closed?`<div class="training-resume">
      <div><strong>${esc(next.exercise.name)}</strong><span>${next.pending===-1?'计划组次数已填':`第 ${next.pending+1} 组次数待填`}</span></div>
      <div class="training-groups" role="img" aria-label="次数已填 ${next.groups.filter(Boolean).length}/${next.groups.length} 组">
        ${next.groups.map(done=>`<span class="${done?'entered':''}">${done?journalIcon('check'):''}</span>`).join('')}
      </div></div>`:'';
    $('main').innerHTML=`<div class="training-date">${esc(date)}</div>
    <h1>${!t?'训练计划':historical?'补记历史场次':'今天的训练'}</h1>
    <div class="training-layout"><div>
      <section class="card training-hero">${t?`
        <div class="training-hero-heading"><h2>${strength?`${esc(se?.fields.workout||selectedWorkout)} · 全身力量`:'两周试行 · 全身力量'}</h2>${picker}</div>
        <p class="muted">${plan.length} 个动作 · 正课 ≤30 分钟</p>
        ${strength?views.home(t,se,se?.fields.workout||selectedWorkout,plan):''}
        ${upcoming?.workout===selectedWorkout&&date>=upcoming.from?`<p class="hint">本场安排试重 · ${esc(plan.find(e=>e.id===upcoming.exerciseId).name)}</p>`:''}
        ${outcome?`<p class="training-outcome" id="trainingOutcome">${journalIcon('check')}${outcome}</p>`:resume}
        ${se?.fields.trainingClock?`<p class="muted" id="sessionClock">${esc(clockLabel(se.fields))}</p>`:''}
        ${next||closed?'':se?'<p class="muted">本场没有待练动作。</p>':'<p class="warning">本次动作均已暂停，请先核对后续训练安排。</p>'}
        <button class="btn ${closed?'secondary':'training-primary'}" id="beginSession">${journalIcon('training')}${closed?'查看本场':historical?'补记训练':se&&next?.pending===-1?(clockRunning(se.fields)?'结束训练':'查看本场'):se&&(clockRunning(se.fields)||next?.groups.some(Boolean))?'继续训练':'开始训练'}</button>`:`
        <h2>从确认后的计划开始</h2>
        <button class="btn secondary" id="startTrial">开始两周试行</button>`}
        ${!strength?'<button class="btn secondary" id="startStrength">查看并启用三日力量计划</button>':''}
      </section>
      ${se?`<div class="training-tools">
        <button class="inline" id="sessionFeedback">${journalIcon('recovery')}训练后反馈</button>
        <button class="inline" id="newSession">${journalIcon('plus')}${historical?'新建今天训练':strength?'新建场次 · 选表':'新建场次'}</button>
      </div>`:''}
    </div><div>
    <details id="sessionActions" class="training-disclosure" ${actionsOpen?'open':''}>
      <summary>${journalIcon('list')}${strength?'本场动作与重量':'本场动作'} ${journalIcon('down')}</summary>
      <div class="training-exercises">${plan.map(e=>planCard(e,exerciseLog(se,e),loadHint(e))).join('')}</div>
    </details>
      ${t?`<div class="training-quick">
        <button class="btn secondary" id="todayFeedback">${journalIcon('camera')}记一餐</button>
        <button class="btn secondary" id="quickReview">${journalIcon('review')}${strength?'本周复盘':'阶段复盘'}</button>
      </div>`:''}
    ${strength?'<button type="button" class="btn secondary" id="fourWeeks">四周复盘 · 动作与身体趋势</button>':''}
    ${strength?'<button type="button" class="inline" id="exerciseDemos">动作示范</button><button type="button" class="inline" id="muscleGuide">肌群图鉴</button>':''}
    <details id="planDetails" class="training-disclosure training-plan-details" ${detailsOpen?'open':''}>
    <summary>计划说明与历史 ${journalIcon('down')}</summary>
    <p>${strength?'周一 A · 周三 B · 周五 C':'周二、周四全身训练'} · 周末一次羽毛球。可按恢复情况顺延。</p>
    ${strength?strengthEquipment():''}${mealGuide()}
    <details><summary>本表动作要点</summary>${plan.filter(e=>!e.paused).map(e=>`<p><b>${esc(e.name)}</b><br>${esc(e.cue)}<br>${esc(e.variant)} · ${esc(e.load)} · 休息 ${e.restMax?`${e.rest}–${e.restMax}`:e.rest===90?'90–120':'60–90'}秒</p>`).join('')}</details>
    <details><summary>训练与调整规则</summary><p>热身另计${strength?'5–8':'约5'}分钟：轻活动和当天动作的轻量练习。主动作休息90–120秒，辅助动作60–90秒。到30分钟可省略最后的辅助组并记录，不赶动作压缩必要休息。</p><p>多数动作留2–3次余力，新哑铃动作先留3–4次。同一版本、阻力和动作质量下，连续两次各组达到上限且至少留2次余力、没有疼痛、恢复正常，再考虑最小幅度提高阻力或难度。先预览，再本人确认；未确认不会改变下场目标。</p><p>周末羽毛球后的酸痛影响动作时，顺延或减少相关训练。明确疼痛停止相关动作，持续或加重需评估。</p><p>弹力带检查裂纹、磨损，按厂家说明固定并遵守拉伸范围。哑铃每次检查锁扣；临时替代动作写明实际版本，不与原动作混作加量证据。</p><p>${strength?'每周结合训练、饮食和睡眠复盘；不自动增加组数或训练天数。':'这两周用于校准难度、时间和恢复。'}短期外观不是增肌效果的判断依据。</p></details>
    <div class="journal-actions">${t?'<button class="inline" id="adjustTrial">调整后续训练安排</button>':''}<button class="inline" id="legacyPlan">查看原训练计划</button></div></details>
    </div></div>`;
    if($('startTrial'))$('startTrial').onclick=openStart;
    if($('startStrength'))$('startStrength').onclick=openStrength;
    if(strength){
      $('exerciseDemos').onclick=openExerciseDemos;
      $('muscleGuide').onclick=()=>modal('肌群图鉴','<p>橙色主练，蓝色协同。图鉴含备选动作，以当日计划为准。</p>'+atlas());
      $('weeklyProposals').onclick=views.proposalDialog;
      $('fourWeeks').onclick=()=>views.review();
      $('main').querySelectorAll('[data-workout]').forEach(b=>b.onclick=()=>{
        const w=b.dataset.workout;
        if(se?.fields.workout===w&&!historical)return;
        const match=sessions(state(),t.id).findLast(x=>x.fields.date>=weekStart(today())&&x.fields.date<=today()&&x.fields.workout===w);
        selectedSession=match?.id||null;selectedWorkout=w;workoutOverride=t.id;
        renderPlan();
      });
    }
    if($('strengthWorkout'))$('strengthWorkout').onchange=()=>{selectedWorkout=$('strengthWorkout').value;renderPlan();};
    if(t){$('beginSession').onclick=()=>guard(()=>clockRunning(se?.fields)&&!(next?.pending>=0)?finishTraining(se.id):beginTraining());$('todayFeedback').onclick=()=>openMeal(today());$('quickReview').onclick=()=>openReview(t.id);$('adjustTrial').onclick=openAdjust;}
    if(t){
      const previous=sessions(state(),t.id).reverse().filter(item=>item.fields.date<today());
      const attempt=previous.find(item=>item.fields.setTrial&&!item.fields.setTrialRecovery&&setTrialSummary(state(),item)?.recorded);
      if(attempt){
        const button=document.createElement('button');
        button.type='button';
        button.className='inline';
        button.textContent=`补记 ${attempt.fields.date} ${attempt.fields.workout} 场试重反应`;
        button.onclick=()=>openTrialRecovery(attempt.id);
        $('beginSession').after(button);
      }
      const last=previous.find(item=>['complete','partial'].includes(item.fields.status));
      if(last&&!last.fields.recoveryStatus&&!last.fields.setTrialRecovery){
        const prompt=document.createElement('div');
        prompt.className='hint';
        prompt.innerHTML=`${esc(last.fields.date)} 训练后恢复（可跳过）
          <div class="row"><button type="button" class="inline" data-recovery="normal">恢复正常</button>
          <button type="button" class="inline" data-recovery="affected">影响活动</button>
          <button type="button" class="inline" data-recovery="">其他／补记</button></div>`;
        prompt.querySelectorAll('button').forEach(button=>button.onclick=()=>guard(()=>{
          const recoveryStatus=button.dataset.recovery;
          if(!recoveryStatus){
            openSession(last.id);$('recoveryFields').open=true;$('recoveryFields').scrollIntoView({block:'center'});return;
          }
          if(save(s=>{
            const current=entry(s,last.id);
            if(!current||current.updated!==last.updated||current.fields.recoveryStatus||current.fields.date>=today())throw Error('原记录已变化，请重新打开');
            writeEntry(s,last.id,'session',{recoveryDate:today(),recoveryStatus});
          },{requireCurrentAccountCache:true})!==false){renderPlan();notify('已保存上次恢复，可在原场次修改');}
        }));
        $('beginSession').after(prompt);
      }
    }
    if(se){$('sessionFeedback').onclick=()=>openSession(se.id);$('newSession').onclick=()=>guard(()=>openNewStrengthSession());}
    $('legacyPlan').onclick=()=>{planMode=true;renderPlan();};
    document.querySelectorAll('[data-journal-exercise]').forEach(b=>b.onclick=()=>guard(()=>{if(!trial()){openStart();return;}const current=getOrCreateSession();openExercise(current.id,b.dataset.journalExercise);}));
  }
  function openMeal(date){
    if(!dateOK(date)||date>today()){notify('请选择不晚于今天的有效日期');return;}
    const id='daily:'+date;
    modal(`${date} · 记一餐`,`${mealPhotoSection({quick:true})}<button class="btn secondary" id="journalDone">返回训练</button><button class="inline" id="moreDaily">补充每日感受</button>`,'饮食记录');
    $('journalSave').classList.add('compact-save');
    bindMealPhotos({date,getFields:()=>entry(state(),id)?.fields||{},saveFields:fields=>save(s=>writeEntry(s,id,'daily',{date,...fields})),notify});
    $('journalDone').onclick=()=>$('exerciseDialog').close();$('moreDaily').onclick=()=>openDaily(date);
  }
  function openDaily(date=selectedDate){
    if(!dateOK(date)||date>today()){notify('请选择不晚于今天的有效日期');return;}
    selectedDate=date;const id='daily:'+date,f=entry(state(),id)?.fields||{};
    modal(`${date} · 每日记录`,`${sleepSection(state(),date)}${mealPhotoSection()}${select('feedbackScope','本次反馈覆盖时段',f.feedbackScope,'feedbackScope')}${select('afternoonHunger','下午是否饿（未到下午请留空）',f.afternoonHunger,'afternoonHunger')}${select('digestion','胃肠感受',f.digestion,'digestion')}${select('activity','当天主要活动',f.activity,'activity')}${input('badmintonMinutes','羽毛球时长（分钟，可留空）',f.badmintonMinutes,'number')}${select('hunger','饥饿与饱腹',f.hunger,'hunger')}${select('energy','精神状态',f.energy,'energy')}${select('sleepQuality','昨晚睡眠感受',f.sleepQuality,'sleep')}${input('cost','当天食用成本估算（元）',f.cost,'number')}<details><summary>三餐与份量 · 任选3个代表日详记</summary><p class="hint">普通日、力量训练日、羽毛球日各一次。可写近似份量；注明生／熟、包装总量与实际吃掉多少。</p>${area('breakfast','早餐',f.breakfast)}${area('lunch','午餐',f.lunch)}${area('dinner','晚餐',f.dinner)}${area('foodNotes','加餐、食量与包装说明',f.foodNotes)}${input('purchase','当天采购付款（元，与当天食用成本分开）',f.purchase,'number')}</details><details><summary>咖啡与睡眠补充</summary>${input('coffeeProduct','咖啡产品／规格',f.coffeeProduct)}${input('coffeeTime1','第一杯时间',f.coffeeTime1,'time')}${input('coffeeGrams1','第一杯咖啡粉（克，不确定留空）',f.coffeeGrams1,'number')}${input('coffeeTime2','第二杯时间',f.coffeeTime2,'time')}${input('coffeeGrams2','第二杯咖啡粉（克，不确定留空）',f.coffeeGrams2,'number')}</details><details id="measureFields"><summary>可选体重与腰围 · 胸围和臂围</summary>${input('weight','体重（kg）',f.weight,'number')}${input('waist','腰围（cm）',f.waist,'number')}${input('chest','胸围（cm）',f.chest,'number')}${input('leftArm','左臂围（cm）',f.leftArm,'number')}${input('rightArm','右臂围（cm）',f.rightArm,'number')}${area('measureNotes','测量条件与腰围位置',f.measureNotes,'同一时间、同一位置；不把不同测法直接比较。')}</details>${area('notes','自由补充：感受、问题或临时变化',f.notes)}<button class="btn" id="journalDone">完成本次填写</button>${entry(state(),id)?'<button class="inline" id="deleteDaily">删除这天误建的每日反馈</button>':''}`, '训练、饮食与恢复 · 按日期汇总');
    bindFields(id,'daily',{date});bindMealPhotos({date,getFields:()=>entry(state(),id)?.fields||{},saveFields:fields=>save(s=>writeEntry(s,id,'daily',{date,...fields})),notify});$('journalDone').onclick=()=>$('exerciseDialog').close();if($('deleteDaily'))$('deleteDaily').onclick=()=>{if(!confirm('删除这天的饮食与每日反馈？训练场次和动作记录仍保留。'))return;guard(()=>{transact(s=>removeEntry(s,id));$('exerciseDialog').close();});};
  }
  function finishTraining(id){
    if(!confirm('现在结束本场计时？已保存的组次会计入本场。'))return;
    if(save(s=>endSessionClock(s,id),{requireCurrentAccountCache:true})===false)return;
    if($('beginSession'))renderPlan();
    openSession(id);
  }
  function openSession(id){
    const se=entry(state(),id);if(!se)return;selectedSession=id;const f=se.fields;
    const result=select('status','本次训练状态',f.status,'status');
    const minutes=input('minutes','正课实际耗时（分钟）',f.minutes,'number',sessionMinutes(f)!=null?`placeholder="${sessionMinutes(f)}"`:'');
    const dateTime=input('date','实际训练日期（可补记、改日期）',f.date,'date',`max="${today()}"`)+input('time','实际训练时间（可选）',f.time,'time');
    const needsDuration=f.trainingClock?.endedAt&&sessionMinutes(f)==null;
    const outcome=f.trainingClock
      ? `${f.trainingClock.endedAt?`<p id="feedbackOutcome">本场 · ${esc(label('status',f.status))}</p>`:''}${needsDuration?minutes:''}<details><summary>修正状态、日期或耗时</summary>${dateTime}${result}${needsDuration?'':minutes}</details>`
      : dateTime+result+minutes;
    modal(`${f.date} · 训练后反馈`,`${f.trainingClock?`<p class="muted" id="feedbackClock">${esc(clockLabel(f))}</p>`:''}${clockRunning(f)?'<button class="btn secondary" id="finishTraining">结束训练</button>':''}${outcome}<div id="sessionSleep">${sleepSection(state(),f.date)||'<p class="hint">前一晚睡眠 · 待同步</p>'}</div>${f.sleepHours!=null?`<p class="hint">历史手填睡眠：${esc(f.sleepHours)} 小时</p>`:''}<div class="row" aria-label="快速记录不适"><button type="button" class="inline" data-pain="no">无不适</button><button type="button" class="inline" data-pain="yes">有不适</button></div>${select('pain','本次是否疼痛／明显不适',f.pain,'pain')}${area('painNotes','不适位置、出现在哪个动作',f.painNotes)}${area('reason','未训练、部分完成或提前结束的原因',f.reason)}${area('notes','训练感受与问题',f.notes)}<details ${f.extraWork?'open':''}><summary>补记加练 · 仅本场</summary>${area('extraWork','每行一个动作，不改计划或自动累加组数',f.extraWork,'动作、实际重量、组数和次数')}</details><details><summary>补记／修改这次训练的动作</summary>${f.plan.map(p=>`<button class="btn secondary" data-session-exercise="${p.id}">${esc(p.name)}</button>`).join('')}</details><details id="recoveryFields"><summary>恢复反馈 · 下次训练前回顾，可补记</summary>${input('recoveryDate','恢复反馈日期',f.recoveryDate,'date',`max="${today()}"`)}${select('recoveryStatus','恢复与酸痛',f.recoveryStatus,'recovery')}${area('recoveryNotes','部位、持续时间、是否影响活动；近期羽毛球情况',f.recoveryNotes)}</details><button class="btn" id="journalDone">完成本次填写</button><button class="inline" id="deleteSession">删除这次误建的训练场次</button>`,'训练场次 · 可分次填写');
    if($('finishTraining'))$('finishTraining').onclick=()=>finishTraining(id);
    if(f.workout&&f.date===today()&&f.trainingClock?.endedAt&&['partial','skipped'].includes(f.status)&&f.pain!=='yes'&&
        !sessionExercises(state(),se).some(x=>x.log?.fields.rows?.some(r=>r.quality==='pain'))&&nextExercise(currentPlan(trial(),se),se)?.pending>=0&&f.trialId===trial()?.id){
      const b=document.createElement('button');
      b.className='btn secondary';b.id='resumePartial';b.textContent='继续本场训练';
      $('dialogContent').prepend(b);
      b.onclick=()=>{
        if(save(s=>{
          const current=entry(s,id);
          if(!current||current.updated!==se.updated||f.date!==today())throw Error('本场已变化，请重新打开');
          const {endedAt,...clock}=f.trainingClock;
          if(Date.now()<endedAt)throw Error('请检查设备时间');
          writeEntry(s,id,'session',{status:'draft',trainingClock:{...clock,pausedMs:(clock.pausedMs||0)+Date.now()-endedAt}});
        },{requireCurrentAccountCache:true})!==false){renderPlan();beginTraining();}
      };
    }
    bindFields(id,'session');
    const painField=$('dialogContent').querySelector('[data-field=pain]');
    $('dialogContent').querySelectorAll('[data-pain]').forEach(button=>button.onclick=()=>{
      painField.value=button.dataset.pain;
      painField.dispatchEvent(new Event('input',{bubbles:true}));
      if(painField.value==='yes')$('dialogContent').querySelector('[data-field=painNotes]').focus();
    });
    const correctionFields=$('dialogContent').querySelectorAll('[data-field=status],[data-field=minutes]');
    const refreshOutcome=()=>{
      const saved=entry(state(),id)?.fields;
      if($('feedbackOutcome'))$('feedbackOutcome').textContent='本场 · '+label('status',saved?.status);
      if($('feedbackClock'))$('feedbackClock').textContent=clockLabel(saved);
      if($('beginSession'))renderPlan();
    };
    correctionFields.forEach(field=>field.addEventListener('input',refreshOutcome));
    $('dialogContent').querySelectorAll('[data-session-exercise]').forEach(b=>b.onclick=()=>openExercise(id,b.dataset.sessionExercise));$('journalDone').onclick=()=>$('exerciseDialog').close();
    $('deleteSession').onclick=()=>{if(!confirm('删除这次场次及其动作记录？删除状态会同步；已有导出备份不受影响。'))return;guard(()=>{transact(s=>{removeEntry(s,id);for(const p of f.plan)removeEntry(s,exerciseEntryId(id,p.id));});selectedSession=null;$('exerciseDialog').close();renderPlan();});};
    const attempt=setTrialSummary(state(),se);
    if(attempt?.recorded&&f.date<today()){
      const button=document.createElement('button');
      button.type='button';
      button.className='inline';
      button.textContent=f.setTrialRecovery?'修改试重反应':'补记试重反应';
      button.onclick=()=>openTrialRecovery(id);
      $('recoveryFields').before(button);
    }
  }
  function openTrialRecovery(id){
    const session=entry(state(),id);
    const attempt=session&&setTrialSummary(state(),session);
    if(!attempt?.recorded||session.fields.date>=today())return;
    modal('试重后的反应',`<p>${esc(attempt.title)}</p>
      ${attempt.groups.map(line=>`<p class="hint">${esc(line)}</p>`).join('')}
      <p class="v-focus">${esc(trialVerdict(state(),session))}</p>
      <p class="hint">训练结束后到今天，该动作相关部位有不适吗？</p>
      ${Object.entries(setTrialRecoveryLabels).map(([status,caption])=>`<button type="button" class="btn secondary" data-trial-recovery="${status}">${caption}</button>`).join('')}`,'次日恢复');
    $('journalSave').textContent='点选后保存到这场训练。';
    $('dialogContent').querySelectorAll('[data-trial-recovery]').forEach(button=>button.onclick=()=>{
      const date=today(),status=button.dataset.trialRecovery;
      if(save(s=>{
        const latest=entry(s,id);
        if(!latest||latest.fields.date>=date||!setTrialSummary(s,latest)?.recorded)throw Error('试重记录已变化，请重新打开');
        return writeEntry(s,id,'session',{setTrialRecovery:{date,status}});
      })===false)return;
      $('exerciseDialog').close();
      if($('beginSession'))renderPlan();
      notify('试重反应已保存 · '+trialVerdict(state(),entry(state(),id)));
    });
  }
  function openQuickSet(sessionId,exerciseId,index){
    const session=entry(state(),sessionId);
    const planOrder=currentPlan(trial(),session);
    const plan=planOrder.find(exercise=>exercise.id===exerciseId);
    if(!session||!plan||plan.paused)return openSession(sessionId);
    const id=exerciseEntryId(sessionId,exerciseId);
    const log=entry(state(),id);
    const rows=log?.fields.rows||blankRows(plan);
    const current=rows[index];
    if(!current||(plan.sides&&(current.left??null)!==(current.right??null))){
      return openExercise(sessionId,exerciseId,index);
    }
    const previous=rows[index-1];
    const recorded=plan.sides?current.left:current.reps;
    const previousCount=plan.sides&&previous?.left!==previous?.right?null:plan.sides?previous?.left:previous?.reps;
    const weighted=['dbrow','rdl','lateral','rear'].includes(exerciseId);
    const target=session.fields.setTrial;
    const trialGroup=target?.exerciseId===exerciseId&&index<target.weights.length;
    const targetWeight=trialGroup?target.weights[index]:null;
    const cue=plan.setCues?.[index];
    const pastWeights=new Set();
    if(weighted){
      for(const older of sessions(state(),session.fields.trialId).reverse()){
        if(older.id===sessionId||older.fields.date>session.fields.date||older.fields.status==='skipped')continue;
        const past=entry(state(),exerciseEntryId(older.id,exerciseId));
        for(const row of [...(past?.fields.rows||[])].reverse()){
          const kg=kgOf(row.load);
          if(kg!==null&&hasActual(row)&&row.variant===current.variant)pastWeights.add(kg);
        }
      }
    }
    const followsPlate=exerciseId==='lateral'&&previous?.variant===plateVariant&&current.variant===plan.variant;
    const canReuseLoad=!trialGroup&&recorded==null&&current.load===plan.load&&previous&&(previous.variant===current.variant||followsPlate);
    const useTrialTarget=trialGroup&&!hasActual(current)&&current.load===plan.load;
    const load=useTrialTarget?(targetWeight===null?'':'单只 '+targetWeight+' kg'):canReuseLoad?previous.load||current.load:current.load;
    const split=exerciseId==='split';
    const held=split&&/^(单手|双手各) ([0-9.]+) kg$/.exec(load);
    const bodyweight=load==='自重'||load==='慢速自重';
    const keepCustom=split&&!held&&!bodyweight&&load!=='先自重，再按余力选择负重';
    const weight=kgOf(load);
    const standardWeightInput=weighted&&(!load||load===plan.load||weight!==null||load===rodSetup||load.startsWith('每端装片 '));
    const advice=standardWeightInput&&!trialGroup&&!canReuseLoad&&index===0&&recorded==null&&weight===null
      ?loadAdvice(state(),state().journal.trials[session.fields.trialId],plan,session.fields.date):null;
    const suggested=advice?.kind==='start'||advice?.kind==='hold'?advice.target:null;
    let actualVariant=suggested?.variant??(canReuseLoad?previous.variant:current.variant);
    let selectedSetup=suggested?.load===rodSetup?rodSetup:load;
    const initialKg=weight??kgOf(suggested?.load);
    const loadCaption=(kg,tag='')=>{
      if(kg!==null){
        const gear=actualVariant===plateVariant?' · 直接握片':actualVariant===bottleVariant?' · 水瓶':'';
        return tag+kg+' kg／'+(gear?'手':'只')+gear;
      }
      if(selectedSetup===rodSetup)return '填写单只哑铃标重';
      if(advice?.kind==='check')return '先核对不适反馈';
      if(!selectedSetup||selectedSetup==='待填写每只哑铃重量')return '填写单只哑铃标重';
      return selectedSetup;
    };
    const lastGroup=index===plan.sets-1;
    const exact=true,showEffort=true;
    const lastTime=movementHistory(state(),trial(),exerciseId).filter(h=>h.f!==session.fields).at(-1);
    const lastRow=lastTime?.rows[index];
    const earlierGroupPending=countedGroups(plan,log).slice(0,index).includes(false);
    const followUp=earlierGroupPending||planOrder.some(item=>{
      if(item.id===exerciseId||item.paused)return false;
      const other=exerciseLog(session,item);
      return !['equipment','skipped'].includes(other?.fields.exerciseStatus)&&countedGroups(item,other).includes(false);
    });
    const finishesClock=lastGroup&&!followUp&&clockRunning(session.fields);
    modal(plan.name,`
      <p class="muted">第 ${index+1} / ${plan.sets} 组${trialGroup&&index===0?'':' · 目标 '+(plan.sides?'每侧 ':'')+plan.min+'–'+plan.max+' 次'}${previousCount!=null?' · 上组 '+previousCount+' 次':''}</p>
      ${trialGroup?`<p class="hint" id="quickSetTarget">本组计划 · ${targetWeight===null?'现场选择可用加重档':targetWeight+' kg／只'}${index===0&&target.cue?' · '+esc(target.cue):''}</p>`:''}
      ${trialGroup&&index===0&&standardWeightInput?`<button class="inline" id="quickUsual" type="button">今天维持 ${target.weights[1]} kg</button>`:''}
      ${lastRow?`<p class="hint">上次 ${lastTime.f.date.slice(5)} · ${esc(lastRow.load)} · ${plan.sides?'左 '+(lastRow.left??'—')+' / 右 '+(lastRow.right??'—'):lastRow.reps??'—'} 次 · ${esc(setEffort(lastRow))}</p>`:''}
      ${cue?`<p class="hint">${esc(cue)}</p>`:''}
      ${plan.restTarget?`<p class="muted">组间目标休息约 ${plan.restTarget} 秒</p>`:''}
      <form id="quickSetForm" class="set-card quick-set" novalidate>
        ${split?`<label class="journal-field">本组实际负重
          <select class="text-input" id="splitMode">
            ${keepCustom?`<option value="keep">保留原记录 · ${esc(load)}</option>`:''}
            <option value="body">自重</option>
            <option value="single" ${held?.[1]==='单手'?'selected':''}>单手持一只</option>
            <option value="pair" ${held?.[1]==='双手各'?'selected':''}>双手各一只</option>
          </select></label>
          <div id="splitEntry" ${held?'':'hidden'}><label class="journal-field">每只哑铃（kg）
          <input class="text-input" id="splitKg" inputmode="decimal" maxlength="12" value="${esc(held?.[2]||'')}"></label></div>`:
          standardWeightInput?`<details id="quickLoad" ${trialGroup&&initialKg===null?'open':''}><summary id="quickLoadLabel">${esc(loadCaption(initialKg,suggested?'建议 ':canReuseLoad?'同上组 · ':''))}</summary>
          <label class="journal-field">本组重量（kg）
            <input class="text-input" id="quickWeight" inputmode="decimal" maxlength="12" value="${initialKg??''}">
          </label>
          <label class="journal-field">器械与档位
            <select class="text-input" id="quickLoadTier">
              <option value="">选择档位</option>
              ${[...pastWeights].map((kg,i)=>`<option value="history:${kg}">${i===0?'上次记录实重':'已记录实重'} · ${kg} kg</option>`).join('')}
              <option value="dumbbell">哑铃 · 手填单只标重</option>
              ${exerciseId==='lateral'?[1.25,2.5,3].map(kg=>`<option value="plate:${kg}">每手直接握 ${kg} kg 配重片</option>`).join(''):''}
              ${exerciseId==='rear'?'<option value="bottle">水瓶 · 手填每手实重</option>':''}

            </select>
          </label>

          ${advice?`<p class="muted">${esc(advice.text)}</p>`:''}
          ${advice?.kind==='lower'&&advice.target?.variant===plateVariant?'<button class="inline" id="usePlateStart" type="button">本组用 1.25 kg 配重片</button>':''}
        </details>`:`<p class="muted">${esc(load)}</p>`}
        <label class="journal-field" for="quickReps"><span id="quickRepLabel">${plan.sides?'每侧完成次数':'实际次数'}</span><input class="text-input" id="quickReps" inputmode="numeric" maxlength="3" value="${recorded??''}"></label>
        ${plan.sides?'<label><input type="checkbox" id="differentSides"> 左右次数不同</label><div id="rightSideField" hidden><label class="journal-field" for="quickRight">右侧完成次数<input class="text-input" id="quickRight" inputmode="numeric" maxlength="3"></label></div>':''}
        ${weighted||showEffort||(index&&plan.restTarget)?`<details ${exact?'open':''}><summary>${showEffort?'填写余力（可选）':'动作反馈（可选）'}</summary>
          ${showEffort?`<label class="journal-field">还能规范做几次<select class="text-input" data-field="rir">${effortOptions(current,exact)}</select></label>`:''}
          ${select('quality','本组动作质量',current.quality,'quality')}
          ${index?`<label class="journal-field">实际组间休息（秒）<input class="text-input" id="quickRest" inputmode="numeric" maxlength="3" value="${current.rest??''}"></label>`:''}
        </details>`:''}
        <button class="btn" type="submit">${lastGroup?(followUp?'完成，下一动作':finishesClock?'完成并结束训练':'结束，查看本场'):'记下本组，开始休息'}</button>
      </form>
      <details class="exercise-help"><summary>动作示范与要点</summary><p>${esc(plan.cue.replace('左右分别做2组、分别记录。','两侧各做相同组数，次数一致时填一次。').replace('左右分别记录。','两侧次数一致时填一次。'))}</p>${exerciseDemoHTML(exerciseId)}</details>
      <div class="row quick-set-actions">
        <button class="inline" id="quickStop" type="button">出现不适，停止训练</button>
        ${index?'<button class="inline" id="quickSetBack" type="button">返回上一组</button>':''}
        <button class="inline" id="quickSetDetails" type="button">缺器械、跳过或补记组次</button>
        ${clockRunning(session.fields)?'<button class="inline" id="quickFinishTraining" type="button">提前结束训练</button>':''}
      </div>`,'逐组实际记录');
    $('journalSave').textContent='点完成后保存本组';
    bindExerciseDemo($('exerciseDialog'),exerciseId);
    $('quickSetDetails').onclick=()=>openExercise(sessionId,exerciseId,index);
    if(index)$('quickSetBack').onclick=()=>openQuickSet(sessionId,exerciseId,index-1);
    const form=$('quickSetForm');
    if(split)$('splitMode').onchange=()=>{$('splitEntry').hidden=!['single','pair'].includes($('splitMode').value);};
    if(plan.sides)$('differentSides').onchange=()=>{
      const different=$('differentSides').checked;
      $('quickRepLabel').textContent=different?'左侧完成次数':'每侧完成次数';
      $('rightSideField').hidden=!different;
    };
    if($('quickFinishTraining'))$('quickFinishTraining').onclick=()=>finishTraining(sessionId);
    const readKg=raw=>{
      const value=raw?.trim().replace(',','.');
      return value&&/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)&&Number(value)>0&&Number(value)<=1000?Number(value):null;
    };
    if(standardWeightInput){
      const weightInput=$('quickWeight'),tier=$('quickLoadTier');
      const refreshCaption=()=>{
        weightInput.readOnly=actualVariant===plateVariant;
        $('quickLoadLabel').textContent=loadCaption(readKg(weightInput.value));
      };
      const selectTier=()=>{
        const [type,value]=tier.value.split(':');
        if(!type)return;
        selectedSetup=plan.load;
        if(type==='history'){
          actualVariant=current.variant;
          weightInput.value=value;
        }else if(type==='plate'){
          actualVariant=plateVariant;
          weightInput.value=value;
        }else if(type==='bottle'){
          actualVariant=bottleVariant;
          weightInput.value='';
        }else{
          actualVariant=plan.variant===plateVariant||plan.variant===bottleVariant
            ?STRENGTH_PLAN.find(item=>item.id===exerciseId).variant:plan.variant;
          weightInput.value='';

        }
        refreshCaption();
      };

      weightInput.readOnly=actualVariant===plateVariant;
      tier.onchange=selectTier;
      weightInput.oninput=refreshCaption;
      if($('usePlateStart'))$('usePlateStart').onclick=()=>{
        tier.value='plate:1.25';selectTier();
        $('quickLoad').open=false;$('quickReps').focus();
      };
    }
    const clearDraft=bindSetControls({session,plan,index,previous,current,log,trialGroup,baseline:target?.weights[1],
      edit:()=>openQuickSet(sessionId,exerciseId,index-1),
      undo:()=>{
        if(save(s=>{
          const active=entry(s,sessionId),existing=entry(s,id);
          if(!existing||existing.updated!==log.updated||active?.updated!==session.updated)throw Error('本场记录已更新，请重新打开');
          const revised=copy(existing.fields.rows);
          revised[index-1]=blankRows(plan)[index-1];
          writeEntry(s,id,'exercise',{rows:revised});
        },{requireCurrentAccountCache:true})!==false)openQuickSet(sessionId,exerciseId,index-1);
      },
      stop:()=>{
        if(!confirm('记录本场有不适并停止？已提交的组次会保留。'))return;
        if(save(s=>{
          if(entry(s,sessionId)?.updated!==session.updated)throw Error('本场已变化，请重新打开');
          writeEntry(s,sessionId,'session',{pain:'yes'});
          endSessionClock(s,sessionId);
        },{requireCurrentAccountCache:true})!==false){clearDraft();renderPlan();openSession(sessionId);}
      }
    });
    form.onsubmit=event=>{
      event.preventDefault();
      if(!form.isConnected)return;
      const reps=$('quickReps').value.trim();
      const different=plan.sides&&$('differentSides').checked;
      const right=different?$('quickRight').value.trim():reps;
      const weightInput=$('quickWeight');
      const mode=$('splitMode')?.value;
      const heldLoad=mode==='single'||mode==='pair';
      const splitKg=heldLoad?readKg($('splitKg').value):null;
      const rawWeight=weightInput?.value.trim().replace(',','.')||'';
      const restInput=$('quickRest'),rest=restInput?.value.trim();
      const validCount=v=>/^\d{1,3}$/.test(v)&&Number(v)<=600;
      const issues=!validCount(reps)&&!(different&&reps===''&&validCount(right))?['次数请填写 0–600 的整数',$('quickReps')]:
        different&&right!==''&&!validCount(right)?['右侧次数请填写 0–600 的整数',$('quickRight')]:
        rest&&!validCount(rest)?['实际休息请填写 0–600 的整数',restInput]:
        heldLoad&&splitKg===null?['请填写每只哑铃的实际公斤数',$('splitKg')]:
        trialGroup&&weightInput&&!rawWeight&&(Number(reps)>0||Number(right)>0)?['请填写本组实际重量',weightInput]:
        rawWeight&&readKg(rawWeight)===null?['重量请填写大于 0 且不超过 1000 的公斤数',weightInput]:null;
      if(issues){
        const [message,field]=issues;
        $('journalSave').textContent=message;$('journalSave').classList.add('error');
        const disclosure=field.closest('details');if(disclosure)disclosure.open=true;
        field.focus();return;
      }
      const result=save(s=>{
        const latestSession=entry(s,sessionId),latestLog=entry(s,id);
        if(!latestSession||s.journal?.entries[id]?.deleted||
          JSON.stringify(latestSession.fields.trainingClock)!==JSON.stringify(session.fields.trainingClock)||
          JSON.stringify(latestSession.fields.plan.find(item=>item.id===exerciseId))!==JSON.stringify(session.fields.plan.find(item=>item.id===exerciseId))||
          currentPlan(trial(),latestSession).find(item=>item.id===exerciseId)?.paused||
          ['equipment','skipped'].includes(latestLog?.fields.exerciseStatus)||
          JSON.stringify(latestLog?.fields.rows)!==JSON.stringify(log?.fields.rows)){
          throw Error('本场或本动作的记录已变化，请先核对最新记录');
        }
        const updated=copy(latestLog?.fields.rows||rows);
        Object.assign(updated[index],plan.sides?{left:reps===''?null:Number(reps),right:right===''?null:Number(right)}:{reps:Number(reps)});
        if(split){
          if(heldLoad)updated[index].load=(mode==='pair'?'双手各 ':'单手 ')+splitKg+' kg';
          else updated[index].load=mode==='keep'||bodyweight?load:'自重';
        }else if(weightInput&&rawWeight)updated[index].load=Number(rawWeight)===weight?load:'单只 '+Number(rawWeight)+' kg';
        else updated[index].load=weightInput?selectedSetup:load;
        updated[index].variant=actualVariant;
        if(!lastGroup&&!hasActual(current))updated[index].restStartedAt=Date.now();
        updated[index].quality=form.querySelector('[data-field=quality]').value;
        if(showEffort)recordEffort(updated[index],form.querySelector('[data-field=rir]').value);
        if(restInput)updated[index].rest=rest===''?null:Number(rest);
        writeEntry(s,id,'exercise',{sessionId,exerciseId,rows:updated});
        if(finishesClock){
          const pending=nextExercise(currentPlan(trial(),latestSession),latestSession,s)?.pending;
          if(!(pending>=0))endSessionClock(s,sessionId);
        }
      },{requireCurrentAccountCache:true});
      if(result===false)return;
      clearDraft();
      const updatedSession=entry(state(),sessionId);
      if(form.querySelector('[data-field=quality]').value==='pain'){
        openSession(sessionId);notify('已记录不适，先停止相关动作并核对反馈');return;
      }
      const next=nextExercise(currentPlan(trial(),updatedSession),updatedSession);
      if(next?.pending>=0)openQuickSet(sessionId,next.exercise.id,next.pending);
      else{
        if($('beginSession'))renderPlan();
        openSession(sessionId);
      }
    };
  }
  function openExercise(sessionId,exerciseId,pending=-1){
    const se=entry(state(),sessionId),plan=se?.fields.plan.find(e=>e.id===exerciseId);if(!plan)return;
    if(plan.paused){notify('此场次该动作已暂停；请在调整后续训练安排中确认恢复');return;}
    const id=exerciseEntryId(sessionId,exerciseId),f=entry(state(),id)?.fields||{},rows=f.rows||blankRows(plan);
    const rowHTML=(r,i)=>`<fieldset class="set-card"><legend>第${i+1}组${i>=plan.sets?' · 额外一组／同组分段':''}</legend>${plan.setCues?.[i]?`<p class="hint">${esc(plan.setCues[i])}</p>`:''}${se.fields.setTrial?.exerciseId===exerciseId&&i<2?`<p class="hint">本组计划 · ${se.fields.setTrial.weights[i]===null?'现场选择可用加重档':se.fields.setTrial.weights[i]+' kg／只'}${i===0&&se.fields.setTrial.cue?' · '+esc(se.fields.setTrial.cue):''}</p>`:''}<label class="journal-field">阻力规格／握距<input class="text-input" data-row="${i}" data-key="load" maxlength="200" value="${esc(r.load)}"></label><div class="journal-columns">${plan.sides?`<label>左侧次数<input class="text-input" data-row="${i}" data-key="left" type="number" min="0" max="600" step="1" value="${r.left??''}"></label><label>右侧次数<input class="text-input" data-row="${i}" data-key="right" type="number" min="0" max="600" step="1" value="${r.right??''}"></label>`:`<label>实际次数<input class="text-input" data-row="${i}" data-key="reps" type="number" min="0" max="600" step="1" value="${r.reps??''}"></label>`}<label>还能规范做几次<select class="text-input" data-row="${i}" data-key="rir">${effortOptions(r,Boolean(plan.setCues?.[i]||se.fields.setTrial?.exerciseId===exerciseId))}</select></label></div><details><summary>版本、休息与动作质量</summary><label class="journal-field">实际动作版本<input class="text-input" data-row="${i}" data-key="variant" maxlength="200" value="${esc(r.variant)}"></label><label class="journal-field">组间休息（秒）<input class="text-input" data-row="${i}" data-key="rest" type="number" min="0" max="600" step="1" value="${r.rest??''}"></label><label class="journal-field">动作质量<select class="text-input" data-row="${i}" data-key="quality"><option value="">未填写</option>${Object.entries(LABELS.quality).map(([v,t])=>`<option value="${v}" ${r.quality===v?'selected':''}>${t}</option>`).join('')}</select></label></details></fieldset>`;
    const demonstration=exerciseDemoHTML(exerciseId);
    modal(plan.name,`<p class="muted">${se.fields.date} · 当时目标 ${plan.sets}组 × ${plan.sides?'每侧':''}${plan.min}–${plan.max}次 · 休息${plan.restTarget??plan.rest}秒左右</p><details class="exercise-help"><summary>${demonstration?'动作示范与填写说明':'动作要点与填写说明'}</summary><p>${esc(plan.cue)}</p>${demonstration}<p>空白是未填，0是实际做了0次。余力估不准选“不确定”。同组换版本时另加一行并注明分段。</p></details><div id="trialSetRows">${rows.map(rowHTML).join('')}</div><button class="inline" id="addSetRow">＋ 添加一行：额外组或同组换版本</button><details><summary>例外与补充${exerciseOutcome(plan,f)?' · '+esc(label('exerciseStatus',exerciseOutcome(plan,f))):''}</summary>${select('exerciseStatus','这个动作的完成情况',f.exerciseStatus,'exerciseStatus')}${area('notes','动作问题／分段说明／未完成原因',f.notes)}</details><button class="inline" id="backSession">返回训练后反馈／次日恢复</button><button class="btn" id="journalDone">完成本次填写</button>`,'逐组实际记录');
    bindExerciseDemo($('exerciseDialog'),exerciseId);
    bindFields(id,'exercise',{sessionId,exerciseId,rows:copy(rows)});$('backSession').onclick=()=>openSession(sessionId);
    $('dialogContent').querySelectorAll('[data-row]').forEach(el=>el.oninput=()=>{
      if(!el.checkValidity()){$('journalSave').textContent='输入尚未保存：次数与休息需为0–600的整数。';return;}
      const i=Number(el.dataset.row),k=el.dataset.key,v=el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
      save(s=>{
        const current=entry(s,id)?.fields.rows||copy(rows),next=copy(current);
        if(k==='rir')recordEffort(next[i],v);else next[i][k]=v;
        writeEntry(s,id,'exercise',{sessionId,exerciseId,rows:next});
      });
    });
    $('addSetRow').onclick=()=>{const current=entry(state(),id)?.fields.rows||rows;if(current.length>=20){notify('最多20行，请在备注补充');return;}if(save(s=>writeEntry(s,id,'exercise',{sessionId,exerciseId,rows:[...copy(current),blankRows({...plan,sets:1})[0]]}))!==false)openExercise(sessionId,exerciseId);};
    $('journalDone').onclick=()=>$('exerciseDialog').close();
    if(pending>=0){
      const dialog=$('exerciseDialog'),group=$('trialSetRows').children[pending];
      group?.classList.add('next-training-group');
      if(pending>0&&group){
        const scrollPosition=group.getBoundingClientRect().top-dialog.getBoundingClientRect().top;
        dialog.scrollTop+=scrollPosition-$('journalSave').offsetHeight-10;
      }
    }
  }
  function renderRecords(){
    const t=trial(),allSessions=sessions(state()),list=allSessions.filter(e=>e.fields.date===selectedDate);
    const daily=entry(state(),'daily:'+selectedDate),days=Object.values(state().journal?.entries||{}).filter(e=>!e.deleted&&e.kind==='daily').sort((a,b)=>b.fields.date.localeCompare(a.fields.date));
    $('main').innerHTML=`<div class="eyebrow">训练 · 饮食 · 恢复</div><h1>每日记录</h1>
      <label class="journal-field">选择日期<input class="text-input" type="date" id="journalDate" value="${selectedDate}" max="${today()}"></label>
      <section class="card"><div class="row"><b>${selectedDate}</b><span class="muted">${daily?'已有每日反馈':'每日反馈未填写'}</span></div>
      ${!list.length?'<p class="muted">这一天还没有训练场次。</p>':''}${sleepSection(state(),selectedDate)}
      ${list.map(e=>`<button class="btn secondary" data-session="${e.id}">训练场次 · ${e.fields.workout?e.fields.workout+' · ':''}${label('status',e.fields.status)} · ${e.fields.recoveryStatus||e.fields.setTrialRecovery?'已有恢复反馈':'恢复待补'}</button>`).join('')}
      <button class="btn" id="editDaily">填写饮食与每日反馈</button>
      ${t&&(!isStrength(t)||selectedDate>=t.start)?'<button class="inline" id="additionalSession">＋ 记录这天的另一次训练</button>':''}</section>
      ${t?`<section class="card"><h3>阶段与每周复盘</h3><p class="muted">三日力量阶段按所选日期所在周汇总；旧试行仍按原阶段导出。补记后可重新生成。</p><select class="text-input" id="reviewTrial">${Object.values(state().journal.trials).sort((a,b)=>b.created.localeCompare(a.created)).map(x=>`<option value="${x.id}" ${x.id===t.id?'selected':''}>${x.start} — ${isStrength(x)?'三日力量 · 持续':x.end}</option>`).join('')}</select><button class="btn secondary" id="reviewTrialButton">查看／导出阶段复盘</button></section>`:''}
      ${allSessions.length||days.length?`<details><summary>最近的训练与每日反馈</summary>${allSessions.slice(-30).reverse().map(e=>`<button class="journal-log" data-session="${e.id}">${esc(e.fields.date)} · 训练 · ${label('status',e.fields.status)}</button>`).join('')}${days.slice(0,30).map(e=>`<button class="journal-log" data-day="${esc(e.fields.date)}">${esc(e.fields.date)} · 饮食与每日反馈</button>`).join('')}</details>`:''}
      <a class="btn" id="oneTapSleep" href="#" hidden>一键导入近 7 天睡眠</a><div id="oneTapSleepResult" class="hint" role="status"></div><div class="journal-actions"><button class="inline" id="importHealthSleep">导入 Health Connect 睡眠</button><button class="inline" id="importSleep">导入三星睡眠 ZIP</button></div>
      <div class="journal-actions"><button class="inline" id="legacyHistory">查看原单动作历史</button>${!isStrength(t)?'<button class="inline" id="newTrial">查看三日力量阶段</button>':''}</div>`;
    $('journalDate').onchange=()=>{const value=$('journalDate').value;if(!dateOK(value)||value>today()){notify('请选择有效日期');return;}selectedDate=value;renderRecords();};
    $('editDaily').onclick=()=>openDaily(selectedDate);
    bindSleepImport({state,save,modal,notify,refresh:renderRecords});
    bindHealthConnectImport({state,save,modal,notify,refresh:renderRecords});
    document.querySelectorAll('[data-session]').forEach(b=>b.onclick=()=>{selectedSession=b.dataset.session;openSession(selectedSession);});
    document.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>openDaily(b.dataset.day));
    if($('additionalSession'))$('additionalSession').onclick=()=>guard(()=>openNewStrengthSession(selectedDate));if(t)$('reviewTrialButton').onclick=()=>openReview($('reviewTrial').value,selectedDate);
    $('legacyHistory').onclick=()=>{legacyHistory();const back=document.createElement('button');back.className='inline';back.textContent='← 返回每日记录';back.onclick=renderRecords;$('main').prepend(back);};if($('newTrial'))$('newTrial').onclick=openStrength;
  }
  function openReview(id,date=today()){
    const strength=isStrength(state().journal.trials[id]),asOf=strength?date:today(),q=trialSummary(state(),id,asOf);
    if(strength&&q.totalDays===0){notify('所选日期早于阶段开始，请选择开始后的日期，或切换到原试行阶段');return;}
    const text=trialMarkdown(state(),id,asOf),title=strength?'三日力量训练周复盘':'两周试行复盘';
    const missing=Array.from({length:q.totalDays},(_,i)=>plusDays(q.from,i)).filter(d=>!q.days.some(e=>e.fields.date===d));
    const feedback=q.list.filter(e=>!e.fields.pain||(!e.fields.recoveryStatus&&!e.fields.setTrialRecovery));
    const discomfort=q.list.filter(se=>se.fields.pain==='yes'||se.fields.setTrialRecovery?.status==='discomfort'||String(se.fields.painNotes||'').trim()||se.fields.recoveryStatus==='affected'||sessionExercises(state(),se).some(({log})=>log?.fields.rows?.some(r=>r.quality==='pain')));
    const discomfortNotice=discomfort.length?`<p class="warning">待优先复核的不适记录：${discomfort.map(se=>esc(se.fields.date)+(se.fields.workout?' · '+esc(se.fields.workout):'')).join('、')}。请核对逐场不适与动作记录。</p>`:'';
    const attempts=q.list.map(se=>({id:se.id,summary:setTrialSummary(state(),se)})).filter(x=>x.summary);
    const trialReview=attempts.length?`<section id="reviewSetTrials"><h3>逐组试重与次日反馈</h3>
      ${attempts.map(({id,summary})=>`<div class="log"><b>${esc(summary.title)}</b>
        <ul>${summary.groups.map(group=>`<li>${esc(group)}</li>`).join('')}</ul><p>次日反应：${esc(summary.feedback)}</p>
        ${summary.recorded&&entry(state(),id).fields.date<today()?`<button type="button" class="inline" data-review-attempt="${id}">补记或修改反馈</button>`:''}</div>`).join('')}</section>`:'';
    const sessionRecords=`${q.list.length?q.list.map(se=>`<details><summary>${esc(se.fields.date)}${se.fields.workout?' · '+esc(se.fields.workout):''} · ${label('status',se.fields.status)}</summary><p>正课 ${sessionMinutes(se.fields)??'未填写'}${sessionMinutes(se.fields)==null?'':' 分钟'} · 疼痛：${label('pain',se.fields.pain)} · 恢复：${label('recovery',se.fields.recoveryStatus)}</p>${se.fields.painNotes?`<p>不适说明：${esc(se.fields.painNotes)}</p>`:''}${se.fields.recoveryNotes?`<p>恢复补充：${esc(se.fields.recoveryNotes)}</p>`:''}${se.fields.extraWork?`<p>本场加练：${esc(se.fields.extraWork)}</p>`:''}${se.fields.reason?`<p>未完成原因：${esc(se.fields.reason)}</p>`:''}${sessionExercises(state(),se).map(({plan,log})=>`<p><b>${esc(plan.name)}</b><br>${plan.paused&&!log?.fields.rows?.some(r=>hasActual(r)||r.quality)?'按计划暂停':log?.fields.rows?.length?log.fields.rows.map((r,i)=>`第${i+1}组：${plan.sides?'左 '+(r.left??'未填')+'／右 '+(r.right??'未填'):(r.reps??'未填')} 次 · ${esc(r.load||'负重未填')} · ${esc(r.variant||'版本未填')} · ${setEffort(r)} · ${label('quality',r.quality)}`).join('<br>'):'次数未填写'}${log?.fields.notes?'<br>补充：'+esc(log.fields.notes):''}</p>`).join('')}${se.fields.notes?`<p>${esc(se.fields.notes)}</p>`:''}</details>`).join(''):'<p>尚未记录训练场次。</p>'}`;
    const dailyRecords=`<p>有每日记录 ${q.days.length} 天，其中导入睡眠 ${q.days.filter(d=>d.fields.samsungSleep||d.fields.healthConnectSleep||d.fields.healthConnectSleepParts).length} 天。</p>${q.days.length?`<details><summary>查看每日反馈</summary>${q.days.map(d=>`<div class="log"><b>${d.fields.date}</b>${esc(d.fields.typicalDietNote||"")}${sleepSection(state(),d.fields.date)}<p>精神：${label('energy',d.fields.energy)} · 饥饿：${label('hunger',d.fields.hunger)} · 睡眠：${label('sleep',d.fields.sleepQuality)}</p><p>${['breakfast','lunch','dinner'].map((key,i)=>`${['早餐','午餐','晚餐'][i]}：${esc(d.fields[key]||'内容未填写')} · 实际食用：${label('mealAmount',d.fields[key+'Amount'])}${d.fields[key+'Note']?' · '+esc(d.fields[key+'Note']):''}`).join('<br>')}</p>${d.fields.snackAmount||d.fields.snackNote?`<p>加餐：${esc(d.fields.snackNote||'内容未填写')} · 实际食用：${label('mealAmount',d.fields.snackAmount)}</p>`:''}${d.fields.foodNotes?`<p>份量补充：${esc(d.fields.foodNotes)}</p>`:''}${d.fields.notes?`<p>${esc(d.fields.notes)}</p>`:''}</div>`).join('')}</details>`:''}`;
    const summary=`<section id="reviewSummary">
      <div class="review-date">
        <p class="muted">${q.from} — ${q.to}</p>
        ${strength?`<details class="review-date-picker"><summary>换一周 ${journalIcon('down')}</summary>
          ${input('reviewDate','选择该周内的截止日期',asOf,'date',`min="${esc(q.trial.start)}" max="${today()}"`)}
        </details>`:''}
      </div>
      <div class="review-metrics">
        <h3>${journalIcon('training')}场次记录</h3>
        <div class="review-facts">
          <p><strong>${q.actual.length}</strong> 场有次数记录</p>
          <p><strong>${q.complete}</strong> 场标记完成</p>
          <p><strong>${q.partial}</strong> 场部分完成</p>
        </div>
      </div>
      ${discomfortNotice}
      ${trialReview}
      ${strength&&mealOwner()!=='guest'?'<details id="reviewActivity" class="training-disclosure"><summary>活动消耗</summary><div data-activity-content></div></details>':''}
      ${strength&&id===trial()?.id&&asOf===today()?'<button type="button" class="inline" id="reviewLoads">查看近 14 天负重建议</button>':''}
      <details id="reviewSessions" class="training-disclosure"><summary>${journalIcon('recovery')}逐场记录与反馈 ${journalIcon('down')}</summary>${sessionRecords}</details>
      <details id="reviewDaily" class="training-disclosure"><summary>${journalIcon('review')}睡眠与饮食记录 ${journalIcon('down')}</summary>${dailyRecords}</details>
      <details id="reviewMissing" class="training-disclosure training-plan-details"><summary>待补记录 ${journalIcon('down')}</summary><p>${missing.length?'尚无每日记录：'+missing.join('、')+'。':'本范围每天都有记录，具体字段仍可能未填。'}</p><p>${feedback.length?feedback.length+' 场疼痛或恢复反馈未填。':q.list.length?'当前场次疼痛与恢复反馈已填写。':'暂无训练场次反馈。'}</p><p class="muted">保持或调整待本人确认；不同动作版本与负重分开比较。</p></details>
    </section>`;
    modal(title,`${summary}${strength?`<button class="btn" id="copyBrief">复制一周简报</button><button class="inline" id="saveBrief">下载简报 Markdown</button>`:''}<button class="btn secondary review-export" id="downloadTrialPhotos">${journalIcon('download')}导出复盘＋照片 ZIP</button><details id="reviewDetails"><summary>文字导出与完整原文</summary><button class="btn secondary" id="downloadTrial">仅导出文字 Markdown</button><button class="btn secondary" id="copyTrial">复制复盘全文</button><pre class="review-preview">${esc(text)}</pre></details>`,'训练复盘');
    $('journalSave').hidden=true;
    $('dialogContent').querySelectorAll('[data-review-attempt]').forEach(button=>button.onclick=()=>openTrialRecovery(button.dataset.reviewAttempt));
    if($('reviewLoads'))$('reviewLoads').onclick=openAdjust;
    if($('reviewActivity'))bindActivityReview($('reviewActivity'),q);
    const datePicker=$('dialogContent').querySelector('[data-field=reviewDate]');
    if(datePicker)datePicker.onchange=()=>{
      if(datePicker.checkValidity()&&dateOK(datePicker.value))openReview(id,datePicker.value);
    };
    const markdown=()=>trialMarkdown(state(),id,asOf);
    if(strength){
      const brief=()=>weeklyBrief(state(),id,asOf);
      $('saveBrief').onclick=()=>download(`训练简报-${q.from}.md`,brief(),'text/markdown;charset=utf-8');
      $('copyBrief').onclick=async()=>{
        try{await navigator.clipboard.writeText(brief());notify('已复制一周简报');}
        catch{notify('无法复制，可下载简报 Markdown');}
      };
    }
    $('downloadTrialPhotos').onclick=async()=>{const b=$('downloadTrialPhotos');b.disabled=true;b.textContent='正在整理记录和照片…';try{const data=await mealArchive({from:q.from,to:q.to,markdown:markdown()});if(data)download(`${title}含照片-${q.from}.zip`,data,'application/zip');}catch(e){notify(e.message);}finally{b.disabled=false;b.innerHTML=journalIcon('download')+'导出复盘＋照片 ZIP';}};
    $('downloadTrial').onclick=()=>download(`${title}-${q.from}.md`,markdown(),'text/markdown;charset=utf-8');$('copyTrial').onclick=async()=>{try{await navigator.clipboard.writeText(markdown());notify('复盘全文已复制');}catch{notify('复制不可用，请导出Markdown');}};
  }
  function bindActivityReview(panel,{from,to,totalDays}){
    const content=panel.querySelector('[data-activity-content]'),owner=mealOwner();
    const render=async()=>{
      content.textContent='正在读取活动消耗…';
      try{
        const {days,last_sync_at,paired}=await activityEnergyRequest(owner,'GET',{from,to});
        if(!panel.isConnected||mealOwner()!==owner)return;
        const summary=days.length?`活动消耗日均 ${Math.round(days.reduce((sum,row)=>sum+Number(row.kcal),0)/days.length)} kcal · ${days.length}/${totalDays} 天有数据`:'所选日期暂无活动消耗';
        content.innerHTML=`<p>${esc(summary)}</p>
          ${days.length?`<ul>${days.map(row=>`<li>${esc(row.day)} · ${Math.round(row.kcal)} kcal</li>`).join('')}</ul>`:''}
          <p>来源为 Health Sync 写入的活动消耗，按北京时间统计完整日。</p>
          <p>${last_sync_at?`最近同步 ${esc(new Date(last_sync_at).toLocaleString('zh-CN'))}`:paired?'等待手机首次同步':'在安卓小工具配对后自动同步'}</p>
          <button type="button" class="inline" data-activity-pair>${paired?'更换配对码':'生成手机配对码'}</button>
          ${paired?'<button type="button" class="inline" data-activity-unpair>解除手机配对</button>':''}`;
        const pair=content.querySelector('[data-activity-pair]');
        const unpair=content.querySelector('[data-activity-unpair]');
        const submit=async(method,button)=>{
          pair.disabled=true;
          if(unpair)unpair.disabled=true;
          try{
            const result=await activityEnergyRequest(owner,method);
            if(!panel.isConnected||mealOwner()!==owner)return;
            if(method==='DELETE')return render();
            content.innerHTML='<label class="journal-field">复制配对码到安卓小工具<input class="text-input" readonly data-pair-code></label><button type="button" class="inline" data-pair-done>已复制</button>';
            const code=content.querySelector('[data-pair-code]');
            code.value=result.token;
            code.select();
            content.querySelector('[data-pair-done]').onclick=render;
          }catch(error){
            if(!panel.isConnected||mealOwner()!==owner)return;
            const message=document.createElement('p');
            message.textContent=error.message;
            button.after(message);
            pair.disabled=false;
            if(unpair)unpair.disabled=false;
          }
        };
        pair.onclick=()=>{if(!paired||confirm('生成新的配对码后，原手机需要重新配对。继续？'))submit('POST',pair);};
        if(unpair)unpair.onclick=()=>submit('DELETE',unpair);
      }catch(error){
        if(panel.isConnected)content.textContent=error.message;
      }
    };
    panel.addEventListener('toggle',()=>{if(panel.open)render();});
  }
  function openAdjust(){
    const t=trial();if(!t)return;
    const strength=isStrength(t);
    const pending=pendingSetTrial(state(),t);
    const adviceAt=(i,kg)=>loadAdvice(state(),t,t.plan[i],today(),kg);
    const suggestions=strength?t.plan.map((_,i)=>adviceAt(i)):[];
    modal('调整后续训练安排',`<form id="adjustTrialForm">
      <p class="hint">仅影响以后新建的场次，已开始场次和旧记录保留当时目标。</p>
      ${t.plan.map((p,i)=>`<details>
        <summary>${esc(p.name)}</summary>
        ${strength&&!p.paused?`<section><p data-advice="${i}">${esc(suggestions[i].text)}</p>
          ${['dbrow','rdl','lateral','rear'].includes(p.id)?`
          <label ${['ready','raise','lower','step','measure'].includes(suggestions[i].kind)?'':'hidden'}>${suggestions[i].kind==='measure'?'原器械标重':'可用档位标重'}（单只 kg）<input class="text-input" inputmode="decimal" data-available="${i}" maxlength="12"></label>
          <button type="button" class="inline" data-adopt="${i}" ${suggestions[i].target?'':'hidden'}>将建议带入预览草稿</button>`:''}</section>`:''}
        <label class="journal-field"><span><input type="checkbox" data-paused="${i}" ${p.paused?'checked':''}> 暂停这个动作</span></label>
        ${input(i+'-pauseReason','暂停说明（可选）',p.pauseReason)}
        <div class="journal-columns">
          ${input(i+'-sets','组数',p.sets,'number','min="1" max="6" step="1"')}
          ${input(i+'-min','次数下限',p.min,'number','min="1" max="100" step="1"')}
          ${input(i+'-max','次数上限',p.max,'number','min="1" max="100" step="1"')}
        </div>
        ${input(i+'-variant','动作版本',p.variant)}
        ${input(i+'-load','阻力／握距',p.load)}
        ${strength?`<details><summary>逐组提示与休息</summary>
          ${input(i+'-cue1','第 1 组提示',p.setCues?.[0])}
          ${input(i+'-cue2','第 2 组提示',p.setCues?.[1])}
          ${input(i+'-restTarget','组间目标休息（秒）',p.restTarget,'number')}
        </details>`:''}
      </details>`).join('')}
      ${strength?`<details>
        <summary>一次性逐组试重</summary>
        ${pending?`<p class="hint">已安排下次 ${pending.workout} 场 · ${esc(t.plan.find(e=>e.id===pending.exerciseId).name)}</p>`:''}
        <label class="journal-field">下次训练<select class="text-input" data-field="trialWorkout">
          <option value="">${pending?'保留已有安排':'选择要试重的动作表'}</option>
          ${Object.keys(WORKOUTS).map(workout=>`<option value="${workout}">${workout} 场</option>`).join('')}
          ${pending?'<option value="cancel">取消已排试重</option>':''}
        </select></label>
        <div id="setTrialFields" hidden>
          <label class="journal-field">动作<select class="text-input" data-field="trialExercise"></select></label>
          ${input('trialFirst','第 1 组计划重量（kg，可在现场填写）','','text','inputmode="decimal"')}
          ${input('trialSecond','第 2 组计划重量（kg）','','text','inputmode="decimal"')}
          ${input('trialCue','第 1 组要求（可选）','')}
        </div>
      </details>`:''}
      ${area('reason','本次调整原因（必填）','')}
      <button class="btn" type="submit">预览改动</button>
    </form><section id="adjustPreview" hidden></section>`,'预览后确认 · 历史保留');
    const dialog=$('exerciseDialog'),form=$('adjustTrialForm'),preview=$('adjustPreview'),status=$('journalSave');
    const value=k=>form.querySelector(`[data-field="${k}"]`).value;
    if(strength){
      const workshop=form.querySelector('[data-field=trialWorkout]');
      const exercises=form.querySelector('[data-field=trialExercise]');
      workshop.onchange=()=>{
        const workout=WORKOUTS[workshop.value];
        $('setTrialFields').hidden=!workout;
        exercises.innerHTML=workout?t.plan.filter(e=>workout.ids.includes(e.id)&&setTrialExercises.includes(e.id))
          .map(e=>`<option value="${e.id}">${esc(e.name)}</option>`).join(''):'';
      };
    }
    // Single-line inputs can strip line breaks from older plan text.
    const initialText=t.plan.map((_,i)=>({
      pauseReason:value(i+'-pauseReason'),variant:value(i+'-variant'),load:value(i+'-load')
    }));
    const editedText=(i,key,original)=>{
      const entered=value(i+'-'+key);
      return entered===initialText[i][key]?original:entered;
    };
    const adopted=new Map();
    for(const field of form.querySelectorAll('[data-available]')){
      const i=Number(field.dataset.available),button=form.querySelector(`[data-adopt="${i}"]`);
      const evaluate=()=>{
        const raw=field.value.trim().replace(',','.');
        if(raw&&(!/^\d+(?:\.\d+)?$/.test(raw)||Number(raw)<=0))return {text:'请填写单只哑铃标重，例如 3.25。',target:null};
        return adviceAt(i,raw?Number(raw):undefined);
      };
      field.oninput=()=>{
        const advice=evaluate();
        form.querySelector(`[data-advice="${i}"]`).textContent=advice.text;
        button.hidden=!advice.target;
      };
      button.onclick=()=>{
        const advice=evaluate();if(!advice.target)return;
        for(const [key,v] of Object.entries(advice.target))form.querySelector(`[data-field="${i}-${key}"]`).value=v;
        adopted.set(i,{evaluate,target:advice.target});
        const reason=form.querySelector('[data-field=reason]');
        if(!reason.value.trim())reason.value='核对近 14 天训练记录后调整负重';
        status.textContent='已填入草稿。请点「预览改动」核对。';
      };
    }
    const checkContext=()=>{
      if(trial()!==t)throw Error('当前训练数据已更新，请关闭后重新预览。');
      for(const {evaluate,target} of adopted.values()){
        if(JSON.stringify(evaluate().target)!==JSON.stringify(target))throw Error('负重建议依据已变化，请关闭后重新核对。');
      }
    };
    const display=v=>typeof v==='boolean'?(v?'暂停':'继续训练'):esc(v===undefined||v===''?'未填写':v);
    status.textContent='先预览改动，再确认保存。';
    form.onsubmit=ev=>{
      ev.preventDefault();
      if(!dialog.open||!form.isConnected||form.hidden)return;
      guard(()=>{
        checkContext();
        const reason=value('reason').trim();
        if(!reason)throw Error('请填写调整原因');
        const changes=[];
        const plan=t.plan.map((p,i)=>{
          const next={...p},rows=[];
          const fields=[
            ['paused','动作状态',p.paused??false,form.querySelector(`[data-paused="${i}"]`).checked],
            ['pauseReason','暂停说明',p.pauseReason??'',editedText(i,'pauseReason',p.pauseReason??'')],
            ['sets','组数',p.sets,Number(value(i+'-sets'))],
            ['min','次数下限',p.min,Number(value(i+'-min'))],
            ['max','次数上限',p.max,Number(value(i+'-max'))],
            ['variant','动作版本',p.variant,editedText(i,'variant',p.variant)],
            ['load','阻力／握距',p.load,editedText(i,'load',p.load)],
            ...(strength?[['restTarget','组间目标休息（秒）',p.restTarget,value(i+'-restTarget')===''?undefined:Number(value(i+'-restTarget'))]]:[])
          ];
          for(const [key,label,before,after] of fields){
            if(before===after)continue;
            if(after===undefined)delete next[key];else next[key]=after;
            const originalRest=p.restMax?`${p.rest}–${p.restMax}`:p.rest;
            const prior=key==='restTarget'?before??originalRest:before;
            const target=key==='restTarget'?after??originalRest:after;
            rows.push(`<li>${label}：${display(prior)} → ${display(target)}</li>`);
          }
          if(strength){
            const cues=[value(i+'-cue1').trim(),value(i+'-cue2').trim()];
            while(cues.length&&!cues.at(-1))cues.pop();
            if(JSON.stringify(cues)!==JSON.stringify(p.setCues??[])){
              if(cues.length)next.setCues=cues;else delete next.setCues;
              for(let i=0;i<2;i++)if((p.setCues?.[i]??'')!==(cues[i]??'')){
                rows.push(`<li>第 ${i+1} 组提示：${display(p.setCues?.[i]??'')} → ${display(cues[i]??'')}</li>`);
              }
            }
          }
          if(rows.length)changes.push(`<div class="log"><strong>${esc(p.name)}</strong><ul>${rows.join('')}</ul></div>`);
          return next;
        });
        validatePlan(plan);
        let setTrial;
        const workout=strength?value('trialWorkout'):'';
        if(workout==='cancel'){
          setTrial=null;
          changes.unshift('<p class="log">取消当前已排的一次性试重</p>');
        }else if(workout){
          const weight=key=>{
            const raw=value(key).trim().replace(',','.');
            return raw===''?null:/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)?Number(raw):NaN;
          };
          setTrial={id:crypto.randomUUID(),from:today(),workout,exerciseId:value('trialExercise'),
            weights:[weight('trialFirst'),weight('trialSecond')],cue:value('trialCue').trim()};
          validateSetTrial(setTrial,plan);
          changes.unshift(`<div class="log" id="setTrialPreview"><strong>下次 ${workout} 场 · ${esc(plan.find(e=>e.id===setTrial.exerciseId).name)}</strong>
            <p>第 1 组 · ${setTrial.weights[0]===null?'现场选择可用加重档':setTrial.weights[0]+' kg'}${setTrial.cue?' · '+esc(setTrial.cue):''}</p>
            <p>第 2 组 · ${setTrial.weights[1]} kg</p></div>`);
        }
        if(!changes.length)throw Error('没有需要保存的改动');
        preview.innerHTML=`<h3 id="adjustPreviewTitle" tabindex="-1">核对后续改动</h3>
          ${changes.join('')}
          <p class="log">调整原因：${esc(reason)}</p>
          <button class="btn" id="confirmAdjust" type="button">确认并保存改动</button>
          <button class="btn secondary" id="editAdjust" type="button">返回修改</button>`;
        form.hidden=true;
        preview.hidden=false;
        status.textContent='正在预览，改动尚未保存。';
        status.className='hint';
        $('adjustPreviewTitle').focus();
        $('editAdjust').onclick=()=>{
          preview.hidden=true;
          form.hidden=false;
          status.textContent='先预览改动，再确认保存。';
          status.className='hint';
          form.querySelector('button[type=submit]').focus();
        };
        const confirm=$('confirmAdjust');
        confirm.onclick=()=>{
          if(!dialog.open||preview.hidden||!confirm.isConnected||confirm.disabled)return;
          confirm.disabled=true;
          if(save(s=>{checkContext();changePlan(s,plan,reason,{setTrial});},{requireCurrentAccountCache:true})===false){
            confirm.disabled=false;
            return;
          }
          dialog.close();
          renderPlan();
          notify('后续安排已调整，既有场次保持原快照');
        };
      });
    };
  }
  function photoBackupSection(){return `<section class="card"><h3>餐次照片备份</h3><p class="muted">ZIP包含照片、照片清单和文字记录JSON。离线只能导出本机已缓存的照片。解压后可把复盘Markdown和photos文件夹一起放入Obsidian。</p><button class="btn secondary" id="exportMealBackup">导出照片与记录 ZIP</button><div id="backupParts"></div><label class="btn secondary file-label">从ZIP恢复照片与记录<input type="file" id="restoreMealBackup" accept=".zip,application/zip"></label><p class="hint">ZIP中的照片与文字一起恢复；旧版纯照片ZIP也兼容。大备份分卷导出，请保存并依次恢复所有卷。清除浏览器数据前先备份待同步照片。</p></section>`;}
  function bindPhotoBackup(){
    $('exportMealBackup').onclick=async()=>{const b=$('exportMealBackup');b.disabled=true;try{const parts=await mealArchives({markdown:trial()?trialMarkdown(state()):'# 饮食照片记录\n',records:state()});if(parts?.length===1)download(`训练卡照片与记录-${today()}.zip`,parts[0].data,'application/zip');else if(parts){const slot=$('backupParts');slot.replaceChildren();for(const part of parts){const button=document.createElement('button');button.className='btn secondary';button.textContent=`下载第${part.part}/${part.parts}卷（${part.photoCount}张）`;button.onclick=()=>download(`训练卡备份-${today()}-${part.part}共${part.parts}卷.zip`,part.data,'application/zip');slot.append(button);}}}catch(e){notify(e.message);}finally{b.disabled=false;}};
    $('restoreMealBackup').onchange=async ev=>{const file=ev.target.files[0];if(!file)return;try{const n=await restoreMealArchive(file,{restoreRecords});if(n!==undefined)notify(`已恢复本卷记录，新增${n}张照片；联网后同步`);}catch(e){notify(e.message);}finally{ev.target.value='';}};
  }
  function exportSection(){const t=trial();return photoBackupSection()+(t?`<section class="card"><h3>${isStrength(t)?'每周训练复盘':'两周试行复盘'}</h3><p class="muted">训练、饮食、恢复与未填写信息统一导出，支持Obsidian与后续分析。</p><button class="btn" id="settingsTrialReview">查看／导出复盘</button></section>`:'');}
  function bindExport(){bindPhotoBackup();if($('settingsTrialReview'))$('settingsTrialReview').onclick=()=>openReview(trial().id);}
  $('exerciseDialog').addEventListener('close',()=>{document.dispatchEvent(new Event('training:journal-close'));});
  return {renderPlan,renderRecords,exportSection,bindExport};
}
