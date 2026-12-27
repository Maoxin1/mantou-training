import {validateSleepSegments,sleepLine} from './sleep-core.mjs';
import {validHealthConnectSleep,healthConnectLine,healthConnectPartsLine,planHealthConnectImport,summarizeSleepParts} from './health-connect-sleep.mjs';
import {STRENGTH_ROUTINE,STRENGTH_PLAN,WORKOUTS,isStrength,defaultWorkout,workoutPlan} from './strength-plan.mjs';
// Versioned daily journal. No personal measurements, account details or real logs belong here.
export const copy=x=>JSON.parse(JSON.stringify(x));
export const today=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export function dateOK(x){if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;const d=new Date(x+'T12:00:00');return !Number.isNaN(+d)&&today(d)===x;}
export function plusDays(x,n){const d=new Date(x+'T12:00:00');d.setDate(d.getDate()+n);return today(d);}
const stamp=()=>new Date().toISOString();
export const DEFAULT_PLAN=[
  {id:'push',name:'俯卧撑',sets:2,min:6,max:12,sides:false,rest:90,variant:'选择标准／跪姿／稳定高台',load:'自重',cue:'选择能控制完成的版本；同一组更换版本时分开记录。'},
  {id:'row',name:'弹力带划船',sets:2,min:10,max:15,sides:false,rest:90,variant:'按厂家说明稳固固定',load:'待填写带规格及握距',cue:'控制拉回和还原，不甩动身体。无合适器械时标记缺器械，不把空手练习算成阻力训练。'},
  {id:'split',name:'扶稳原地分腿蹲',sets:2,min:8,max:12,sides:true,rest:60,variant:'手扶稳固支撑',load:'自重',cue:'左右分别记录次数；保持动作可控。'},
  {id:'bridge',name:'臀桥',sets:2,min:12,max:20,sides:false,rest:60,variant:'双腿臀桥',load:'自重',cue:'通过髋部抬起，避免用腰部过度后仰顶起。'},
  {id:'deadbug',name:'死虫式',sets:2,min:6,max:10,sides:true,rest:60,variant:'选择可控制的伸展幅度',load:'自重',cue:'左右分别记录；缩小幅度也可以，优先控制躯干。'}
];
export const LABELS={
  mealAmount:{all:'全部吃完',part:'吃了一部分',unknown:'不确定'},
  feedbackScope:{morning:'截至早上',afternoon:'截至下午',day:'全天回顾'},
  afternoonHunger:{none:'没有明显饿',some:'有点饿',strong:'明显饿'},
  digestion:{normal:'没有不适',discomfort:'有不适，备注说明'},
  status:{draft:'填写中',complete:'已完成',partial:'部分完成',skipped:'未训练'},
  rir:{unknown:'不确定','0':'余力0–1次','2':'余力2–3次','4':'余力约4次或更多'},
  quality:{normal:'动作稳定',form:'动作变形',fatigue:'明显疲劳',pain:'疼痛／明显不适'},
  recovery:{normal:'恢复正常',mild:'轻微酸痛，不影响活动',affected:'影响活动或训练',unknown:'不确定'},
  hunger:{comfortable:'饱腹基本合适',hungry:'经常明显饿',full:'经常过饱',unknown:'不确定'},
  energy:{good:'精神良好',normal:'一般',low:'明显乏力',unknown:'不确定'},
  activity:{strength:'力量训练',badminton:'羽毛球',rest:'休息／散步',skipped:'原计划未训练'},
  sleep:{good:'睡眠良好',normal:'一般',poor:'入睡慢／夜醒／恢复差',unknown:'不确定'},
  pain:{no:'无疼痛',yes:'有疼痛／明显不适',unknown:'不确定'},
  exerciseStatus:{done:'已练',partial:'部分完成',equipment:'缺器械',skipped:'本次未练'}
};
export const label=(group,x)=>x===''||x===undefined||x===null?'未填写':LABELS[group]?.[x]??String(x);
export const setTrialRecoveryLabels={comfortable:'无不适',mild:'酸胀但日常活动正常',discomfort:'有不适',unknown:'不确定'};
export const exactRir=row=>row?.rirExact!==undefined&&row.rir===(row.rirExact<2?'0':'2')?row.rirExact:undefined;
export const setEffort=row=>exactRir(row)!==undefined?'余力'+row.rirExact+'次':label('rir',row?.rir);
export const setTrialExercises=['dbrow','rdl','lateral','rear'];
export const emptyJournal=()=>({version:1,trials:{},entries:{},settings:{}});
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
function safeJSON(x,depth=0){
  if(depth>14)throw Error('备份中的每日记录嵌套过深');
  if(x===null||typeof x==='boolean')return;
  if(typeof x==='number'&&Number.isFinite(x))return;
  if(typeof x==='string'&&x.length<=12000)return;
  if(Array.isArray(x)&&x.length<=200){x.forEach(v=>safeJSON(v,depth+1));return;}
  if(obj(x)&&Object.keys(x).length<=100){for(const [k,v]of Object.entries(x)){if(['__proto__','prototype','constructor'].includes(k))throw Error('备份含不安全字段');safeJSON(v,depth+1);}return;}
  throw Error('备份含无效每日记录字段');
}
export function validatePlan(plan,expectedIds){
  const allowed=expectedIds?[expectedIds]:[DEFAULT_PLAN.map(e=>e.id),STRENGTH_PLAN.map(e=>e.id),...Object.values(WORKOUTS).map(w=>w.ids)];
  if(!Array.isArray(plan)||!allowed.some(ids=>ids.length===plan.length&&ids.every((id,i)=>plan[i]?.id===id)))throw Error('备份中的试行计划不完整');
  for(const e of plan){if(e.paused!==undefined&&typeof e.paused!=='boolean')throw Error('暂停状态无效');if(e.pauseReason!==undefined&&(typeof e.pauseReason!=='string'||e.pauseReason.length>200))throw Error('暂停说明无效');if(!obj(e)||!Number.isInteger(e.sets)||e.sets<1||e.sets>6||!Number.isInteger(e.min)||!Number.isInteger(e.max)||e.min<1||e.max<e.min||e.max>100||!Number.isFinite(e.rest)||e.rest<30||e.rest>300||typeof e.sides!=='boolean'||typeof e.name!=='string'||typeof e.variant!=='string'||typeof e.load!=='string'||(e.restMax!==undefined&&(!Number.isFinite(e.restMax)||e.restMax<e.rest||e.restMax>300)))throw Error('备份含无效试行动作');}
  for(const e of plan){
    if(e.setCues!==undefined&&(!Array.isArray(e.setCues)||e.setCues.length>e.sets||e.setCues.some(c=>typeof c!=='string'||c.length>120)))throw Error('逐组提示无效');
    if(e.restTarget!==undefined&&(!Number.isInteger(e.restTarget)||e.restTarget<30||e.restTarget>300))throw Error('计划休息需为30–300秒');
  }
  safeJSON(plan);return plan;
}
export function validateSetTrial(target,plan){
  const action=plan.find(e=>e.id===target?.exerciseId);
  const validWeight=kg=>Number.isFinite(kg)&&kg>0&&kg<=1000;
  if(!obj(target)||typeof target.id!=='string'||!/^[a-f0-9-]{36}$/.test(target.id)||!dateOK(target.from)||
    !Object.hasOwn(WORKOUTS,target.workout)||!WORKOUTS[target.workout].ids.includes(target.exerciseId)||
    !setTrialExercises.includes(target.exerciseId)||!action||action.paused||action.sets<2||
    !Array.isArray(target.weights)||target.weights.length!==2||!validWeight(target.weights[1])||
    (target.weights[0]!==null&&(!validWeight(target.weights[0])||target.weights[0]<=target.weights[1]))||
    typeof target.cue!=='string'||target.cue.length>120)throw Error('请选择有效动作和重量。第1组如指定重量，须高于第2组');
}
export function validateJournal(value){
  if(value===undefined)return emptyJournal();
  if(!obj(value)||![1,2].includes(value.version)||!obj(value.trials)||!obj(value.entries)||!obj(value.settings)||Object.keys(value.entries).length>10000)throw Error('备份中的每日记录不兼容，请更新训练卡后重试');
  for(const [id,t]of Object.entries(value.trials)){
    if(!/^[A-Za-z0-9:._-]{1,180}$/.test(id)||['__proto__','prototype','constructor'].includes(id))throw Error('备份含无效阶段标识');
    if(!obj(t)||t.id!==id||!dateOK(t.start)||!Number.isFinite(t.budget)||t.budget<0||t.budget>10000||!Array.isArray(t.changes)||typeof t.created!=='string')throw Error('备份含无效试行阶段');
    const strength=isStrength(t);if(strength?(value.version!==2||t.end!==null):(t.routine!==undefined||t.end!==plusDays(t.start,13)))throw Error('备份含无效训练阶段');
    const ids=(strength?STRENGTH_PLAN:DEFAULT_PLAN).map(e=>e.id);validatePlan(t.plan,ids);validatePlan(t.initialPlan,ids);
    if(t.nextSetTrial!=null){
      if(!strength)throw Error('一次性试重适用于三日力量计划');
      validateSetTrial(t.nextSetTrial,STRENGTH_PLAN);
    }
    safeJSON(t);
  }
  for(const [id,e]of Object.entries(value.entries)){
    if(!/^[A-Za-z0-9:._-]{1,180}$/.test(id)||['__proto__','prototype','constructor'].includes(id))throw Error('备份含无效记录标识');
    if(!obj(e)||e.id!==id||!['daily','session','exercise'].includes(e.kind)||!obj(e.fields)||typeof e.created!=='string'||typeof e.updated!=='string'||typeof e.deleted!=='boolean')throw Error('备份含无效每日记录');
    safeJSON(e);
    if(e.fields.samsungSleep!==undefined&&(e.kind!=='daily'||!validateSleepSegments(e.fields.samsungSleep)||e.fields.samsungSleep.date!==e.fields.date))throw Error('备份含无效三星睡眠数据');
    if(e.fields.healthConnectSleep!==undefined&&(e.kind!=='daily'||id!=='daily:'+e.fields.date||
      !validHealthConnectSleep(e.fields.healthConnectSleep)||e.fields.healthConnectSleep.date!==e.fields.date)){
      throw Error('备份含无效 Health Connect 睡眠数据');
    }
    if(e.fields.healthConnectSleepParts!==undefined&&(e.kind!=='daily'||id!=='daily:'+e.fields.date||
      summarizeSleepParts(e.fields.healthConnectSleepParts).date!==e.fields.date)){
      throw Error('备份含无效 Health Connect 睡眠片段');
    }
    if(e.kind==='daily'||e.kind==='session'){if(!dateOK(e.fields.date))throw Error('备份含无效记录日期');}
    if(e.kind==='session'){
      const f=e.fields,t=value.trials[f.trialId];
      if(f.extraWork!==undefined&&(typeof f.extraWork!=='string'||f.extraWork.length>6000))throw Error('场次加练记录无效');
      if(typeof f.trialId!=='string'||!t)throw Error('备份中的训练缺少试行阶段');
      if(isStrength(t)){
        if(!Object.hasOwn(WORKOUTS,f.workout)||f.date<t.start)throw Error('训练动作表或阶段日期无效');
        validatePlan(f.plan,WORKOUTS[f.workout].ids);
      }else validatePlan(f.plan,DEFAULT_PLAN.map(e=>e.id));
      if(f.setTrial!==undefined){
        if(!isStrength(t)||f.setTrial?.id!==id||f.setTrial.workout!==f.workout)throw Error('试重与场次不匹配');
        validateSetTrial(f.setTrial,f.plan);
      }
      if(f.setTrialRecovery!==undefined){
        const feedback=f.setTrialRecovery;
        if(!f.setTrial||!dateOK(feedback?.date)||feedback.date<=f.date||!Object.hasOwn(setTrialRecoveryLabels,feedback.status))throw Error('试重恢复反馈无效');
      }
    }
    if(e.kind==='exercise'){
      const f=e.fields;if(typeof f.sessionId!=='string'||![...DEFAULT_PLAN,...(value.version===2?STRENGTH_PLAN:[])].some(x=>x.id===f.exerciseId)||!Array.isArray(f.rows)||f.rows.length>20)throw Error('备份含无效动作反馈');
      const parent=value.entries[f.sessionId],newMovement=!DEFAULT_PLAN.some(p=>p.id===f.exerciseId),newSession=isStrength(value.trials[parent?.fields.trialId]);
      // Keep legacy-valid archive rows; require membership for new-format exercises and sessions.
      if(value.version===2&&(newMovement||newSession)&&(!parent||parent.kind!=='session'||!parent.fields.plan?.some(p=>p.id===f.exerciseId)))throw Error('动作反馈与场次不匹配');
      for(const r of f.rows){if(!obj(r)||(r.restStartedAt!==undefined&&(!Number.isSafeInteger(r.restStartedAt)||r.restStartedAt<=0))||!['reps','left','right','rest'].every(k=>r[k]===null||(Number.isInteger(r[k])&&r[k]>=0&&r[k]<=600))||typeof r.variant!=='string'||typeof r.load!=='string'||!['','unknown','0','2','4'].includes(r.rir)||!['','normal','form','fatigue','pain'].includes(r.quality)||(r.rirExact!==undefined&&![0,1,2,3].includes(r.rirExact)))throw Error('备份含无效组数记录');}
    }
    const f=e.fields;
    if(e.kind==='session'&&f.trainingClock!==undefined){
      const clock=f.trainingClock;
      const validTime=value=>Number.isSafeInteger(value)&&value>0&&value<=8.64e15;
      if(!obj(clock)||(clock.pausedMs!==undefined&&(!Number.isSafeInteger(clock.pausedMs)||clock.pausedMs<0))||!validTime(clock.startedAt)||(clock.endedAt!==undefined&&(!validTime(clock.endedAt)||clock.endedAt<clock.startedAt))){
        throw Error('备份含无效训练计时');
      }
    }
    for(const meal of ['breakfast','lunch','dinner','snack'])if(f[meal+'Amount']!==undefined&&f[meal+'Amount']!==''&&!Object.hasOwn(LABELS.mealAmount,f[meal+'Amount']))throw Error('备份含无效实际食用份量');
    if(f.recoveryDate&&( !dateOK(f.recoveryDate)||f.recoveryDate<f.date))throw Error('备份中的恢复日期早于训练日期或无效');
    for(const k of ['minutes','sleepHours','weight','waist','chest','leftArm','rightArm','cost','purchase','badmintonMinutes','coffeeGrams1','coffeeGrams2'])if(f[k]!==undefined&&f[k]!==null&&(typeof f[k]!=='number'||!Number.isFinite(f[k])||f[k]<0||f[k]>100000))throw Error('备份含无效反馈数值');
    for(const [k,g]of [['feedbackScope','feedbackScope'],['afternoonHunger','afternoonHunger'],['digestion','digestion'],['status','status'],['recoveryStatus','recovery'],['hunger','hunger'],['energy','energy'],['activity','activity'],['sleepQuality','sleep'],['pain','pain'],['exerciseStatus','exerciseStatus']])if(f[k]!==undefined&&f[k]!==''&&!Object.hasOwn(LABELS[g],f[k]))throw Error('备份含无效反馈选项');
  }
  if(value.settings.activeTrial!==undefined&&!value.trials[value.settings.activeTrial])throw Error('备份中的当前试行阶段不存在');
  safeJSON(value.settings);return copy(value);
}
export function ensureJournal(s){s.journal=validateJournal(s.journal);return s.journal;}
export function activeTrial(s){const j=s.journal;return j?.trials[j.settings.activeTrial]||null;}
export function startTrial(s,{start=today(),budget=30,routine}={}){
  if(!dateOK(start)||!Number.isFinite(budget)||budget<0||budget>10000)throw Error('请填写有效开始日期和预算');
  if(routine!==undefined&&routine!==STRENGTH_ROUTINE)throw Error('不支持的训练阶段');
  if(routine===STRENGTH_ROUTINE&&start>today())throw Error('阶段开始日期不能晚于今天');
  if(routine===STRENGTH_ROUTINE&&isStrength(activeTrial(s)))return activeTrial(s).id;
  const j=ensureJournal(s),id=crypto.randomUUID(),at=stamp();
  const strength=routine===STRENGTH_ROUTINE,plan=strength?STRENGTH_PLAN:DEFAULT_PLAN;
  if(strength)j.version=2;
  j.trials[id]={id,start,end:strength?null:plusDays(start,13),...(strength?{routine}:{}),budget,created:at,plan:copy(plan),initialPlan:copy(plan),changes:[]};j.settings.activeTrial=id;return id;
}
export function weekStart(date){if(!dateOK(date))throw Error('复盘日期无效');return plusDays(date,-((new Date(date+'T12:00:00').getDay()+6)%7));}
export function plannedDates(t,asOf=today()){const strength=isStrength(t),from=strength?weekStart(asOf):t.start;return Array.from({length:strength?7:14},(_,i)=>plusDays(from,i)).filter(d=>d>=t.start&&(strength?[1,3,5]:[2,4]).includes(new Date(d+'T12:00:00').getDay()));}
export function entry(s,id){const e=s.journal?.entries[id];return e&&!e.deleted?e:null;}
function updatedEntry(old,id,kind,fields,at){
  const fieldUpdated=Object.fromEntries(Object.keys(old?.fields||{}).map(key=>[key,old.fieldUpdated?.[key]||old.updated]));
  for(const key of Object.keys(fields)){
    if(JSON.stringify(fields[key])!==JSON.stringify(old?.fields[key]))fieldUpdated[key]=at;
  }
  return {id,kind,created:old?.created||at,updated:at,deleted:false,fieldUpdated,fields:{...old?.fields,...copy(fields)}};
}
export function writeEntry(s,id,kind,fields){
  const j=ensureJournal(s),old=j.entries[id],at=stamp();
  if(['daily','session'].includes(kind)&&fields.date!==undefined&&(!dateOK(fields.date)||fields.date>today()))throw Error('实际记录日期必须有效且不晚于今天');
  const next=updatedEntry(old,id,kind,fields,at);
  validateJournal({...j,entries:{...j.entries,[id]:next}});j.entries[id]=next;return next;
}
export function writeHealthConnectNights(s, records){
  const journal=s.journal||emptyJournal(), entries={...journal.entries}, at=stamp(), end=today();
  for(const record of records){
    const id='daily:'+record.date, prior=entries[id];
    if(!dateOK(record.date)||record.date>end||prior?.deleted||prior?.fields.samsungSleep||prior?.fields.healthConnectSleep||prior?.fields.healthConnectSleepParts){
      throw Error('睡眠记录或日期已有变化，请重新预览');
    }
    entries[id]=updatedEntry(prior,id,'daily',{date:record.date,healthConnectSleep:record},at);
  }
  s.journal=validateJournal({...journal,entries});
}

export function writeReviewedSleepParts(state,records){
  const summary=summarizeSleepParts(records),asOf=today(),entries=state.journal?.entries||{};
  if(summary.parts.some(part=>planHealthConnectImport([part],entries,asOf)[0].status!=='new')){
    throw Error('已有睡眠记录或日期发生变化，请重新核对');
  }
  writeEntry(state,'daily:'+summary.date,'daily',{date:summary.date,healthConnectSleepParts:summary.parts});
  return summary;
}
export function pendingSetTrial(s,t){
  const target=t?.nextSetTrial;
  const exercise=t?.plan.find(e=>e.id===target?.exerciseId);
  return target&&exercise&&!exercise.paused&&exercise.sets>=2&&!s.journal?.entries[target.id]?target:null;
}
export function startSession(s,{date=today(),trialId=activeTrial(s)?.id,workout=defaultWorkout(date)}={}){
  const t=s.journal?.trials[trialId];if(!t)throw Error('请先开始两周试行');
  const strength=isStrength(t);
  if(strength&&(!Object.hasOwn(WORKOUTS,workout)||date<t.start))throw Error('请选择有效动作表和不早于阶段开始的日期');
  const pending=strength?pendingSetTrial(s,t):null;
  const setTrial=pending?.workout===workout&&date>=pending.from?pending:null;
  // A shared ID lets both devices merge the same planned attempt if they start it offline.
  const id=setTrial?.id??crypto.randomUUID();
  writeEntry(s,id,'session',{date,trialId,status:'draft',...(strength?{workout}:{}),
    plan:strength?workoutPlan(t.plan,workout):copy(t.plan),...(setTrial?{setTrial}:{})});
  return id;
}
export function exerciseEntryId(sessionId,exerciseId){return `exercise:${sessionId}:${exerciseId}`;}
export function beginSessionClock(s,id){
  const session=entry(s,id);
  if(!session||session.kind!=='session')throw Error('训练场次已变化，请重新打开');
  const f=session.fields;
  if(f.trainingClock||f.date!==today()||f.status!=='draft'||f.minutes!=null)return session;
  if(sessionExercises(s,session).some(({log})=>log?.fields.rows?.some(hasActual)))return session;
  return writeEntry(s,id,'session',{trainingClock:{startedAt:Date.now()}});
}
export function endSessionClock(s,id){
  const session=entry(s,id);
  const clock=session?.fields.trainingClock;
  if(clock&&!clock.endedAt){
    const endedAt=Date.now();
    if(endedAt<clock.startedAt)throw Error('设备时间早于训练开始，请核对系统时间后重试');
    const status=session.fields.status==='draft'?sessionOutcome(s,session):session.fields.status;
    return writeEntry(s,id,'session',{trainingClock:{...clock,endedAt},status});
  }
  return session;
}
export function sessionMinutes(fields){
  if(fields.minutes!=null)return fields.minutes;
  const clock=fields.trainingClock;
  if(!clock?.endedAt)return null;
  const elapsed=(clock.endedAt-clock.startedAt-(clock.pausedMs||0))/60_000;
  return elapsed>=0&&elapsed<=120?Math.round(elapsed*10)/10:null;
}
export function blankRows(e){return Array.from({length:e.sets},()=>({reps:null,left:null,right:null,variant:e.variant,load:e.load,rir:'',quality:'',rest:null}));}
export function sessionExercises(s,session){return session.fields.plan.map(e=>({plan:e,log:entry(s,exerciseEntryId(session.id,e.id))}));}
export function hasActual(row){return [row.reps,row.left,row.right].some(n=>typeof n==='number');}
export function completedSets(plan,rows=[]){
  return rows.slice(0,plan.sets).filter(row=>plan.sides?row.left>0&&row.right>0:row.reps>0).length;
}
export function exerciseOutcome(plan,fields={}){
  if(fields.exerciseStatus)return fields.exerciseStatus;
  const count=completedSets(plan,fields.rows);
  return count===plan.sets?'done':count||fields.rows?.some(hasActual)?'partial':'';
}
export function sessionOutcome(s,session){
  const actions=sessionExercises(s,session).filter(({plan})=>!plan.paused);
  const completed=actions.map(({plan,log})=>{
    const fields=log?.fields;
    if(['equipment','skipped'].includes(fields?.exerciseStatus))return 0;
    const count=completedSets(plan,fields?.rows);
    return fields?.exerciseStatus==='partial'?Math.min(count,plan.sets-1):count;
  });
  if(actions.length&&actions.every(({plan},i)=>completed[i]===plan.sets))return 'complete';
  const attempted=actions.some(({log})=>!['equipment','skipped'].includes(log?.fields.exerciseStatus)&&log?.fields.rows?.some(hasActual));
  return attempted?'partial':'skipped';
}
export function sessions(s,trialId){return Object.values(s.journal?.entries||{}).filter(e=>!e.deleted&&e.kind==='session'&&(!trialId||e.fields.trialId===trialId)).sort((a,b)=>a.fields.date.localeCompare(b.fields.date)||a.created.localeCompare(b.created));}
export function removeEntry(s,id){const j=ensureJournal(s);if(!j.entries[id])return;j.entries[id].deleted=true;j.entries[id].updated=stamp();}
export function changePlan(s,plan,reason,{setTrial}={}){
  const j=ensureJournal(s),t=j.trials[j.settings.activeTrial];if(!t)throw Error('请先开始试行');validatePlan(plan,(isStrength(t)?STRENGTH_PLAN:DEFAULT_PLAN).map(e=>e.id));
  if(!String(reason).trim())throw Error('请填写调整原因');
  if(setTrial!==undefined&&!isStrength(t))throw Error('一次性试重适用于三日力量计划');
  if(setTrial)validateSetTrial(setTrial,plan);
  const at=stamp();t.changes.push({id:crypto.randomUUID(),at,reason:String(reason).trim(),before:copy(t.plan),after:copy(plan)});
  t.plan=copy(plan);
  if(setTrial!==undefined)t.nextSetTrial=copy(setTrial);
}
export function setTrialSummary(s,session){
  const target=session.fields.setTrial;
  if(!target)return null;
  const plan=session.fields.plan.find(e=>e.id===target.exerciseId);
  const rows=entry(s,exerciseEntryId(session.id,target.exerciseId))?.fields.rows??[];
  const groups=target.weights.map((kg,index)=>{
    const row=rows[index];
    const actual=Boolean(row&&hasActual(row));
    const reps=plan.sides?`左${row?.left??'未填'}／右${row?.right??'未填'} 次`:`${row?.reps??'未填'} 次`;
    return `第${index+1}组目标 ${kg===null?'现场选择档位':kg+' kg'} · 实做 ${actual?`${row.load||'重量未填'}，${reps}，${setEffort(row)}`:'未记录'}`;
  });
  const feedback=session.fields.setTrialRecovery;
  return {title:`${session.fields.date} ${session.fields.workout} · ${plan.name}`,groups,
    feedback:feedback?`${feedback.date} · ${setTrialRecoveryLabels[feedback.status]}`:'未填写',
    recorded:Boolean(rows[0]&&hasActual(rows[0]))};
}
const cell=x=>String(x??'未填写').replaceAll('|','／').replaceAll('\n','；');
const number=x=>x===undefined||x===null?'未填写':String(x);
export function trialSummary(s,trialId=activeTrial(s)?.id,asOf=today()){
  const t=s.journal?.trials[trialId];if(!t)throw Error('没有可复盘的试行阶段');
  if(!dateOK(asOf))throw Error('复盘日期无效');
  const from=isStrength(t)?[weekStart(asOf),t.start].sort().at(-1):t.start,to=isStrength(t)?[asOf,today()].sort()[0]:asOf<t.end?asOf:t.end;
  const list=sessions(s,t.id).filter(e=>e.fields.date>=from&&e.fields.date<=to);
  const actual=list.filter(e=>sessionExercises(s,e).some(x=>x.log?.fields.rows.some(hasActual)));
  const complete=actual.filter(e=>e.fields.status==='complete').length,partial=actual.filter(e=>e.fields.status==='partial').length;
  const days=Object.values(s.journal.entries).filter(e=>e.kind==='daily'&&!e.deleted&&e.fields.date>=from&&e.fields.date<=to).sort((a,b)=>a.fields.date.localeCompare(b.fields.date));
  const totalDays=to<from?0:Math.round((new Date(to+'T12:00:00')-new Date(from+'T12:00:00'))/86400000)+1;
  return {trial:t,from,to,list,actual,complete,partial,days,totalDays,planned:plannedDates(t,asOf)};
}
function sessionSleepSummary(s,f){
  const day=entry(s,'daily:'+f.date)?.fields||{};
  const records=[day.healthConnectSleep,day.samsungSleep,day.healthConnectSleepParts].filter(Boolean);
  let result='前一晚睡眠：待同步';
  if(records.length>1)result='前一晚睡眠：多份来源待核对';
  if(records.length===1){
    const record=Array.isArray(records[0])?summarizeSleepParts(records[0]):records[0];
    result=Number.isFinite(record.actualMinutes)?'设备估计睡眠 '+Math.round(record.actualMinutes)+' 分钟':'设备估计睡眠：阶段不完整';
  }
  return f.sleepHours==null?result:result+'；历史手填 '+f.sleepHours+' 小时';
}
export function weeklyBrief(s,trialId=activeTrial(s)?.id,asOf=today()){
  const q=trialSummary(s,trialId,asOf);
  if(!isStrength(q.trial))return trialMarkdown(s,trialId,asOf);
  if(!q.totalDays)throw Error('所选日期早于阶段开始');
  const timed=q.actual.map(se=>sessionMinutes(se.fields)).filter(x=>x!=null);
  const lines=[`# 三日力量训练周复盘｜${q.from} — ${q.to}`,'',
    `计划 ${q.planned.length} 场，实录 ${q.actual.length} 场，完成 ${q.complete} 场，部分完成 ${q.partial} 场。`,
    timed.length?`正课合计 ${Number(timed.reduce((a,b)=>a+b,0).toFixed(1))} 分钟（${timed.length}/${q.actual.length} 场有时长）。`:'正课时长未填写。',
    '空白不代表无痛或恢复正常。加练单列，不计入计划组数。'];
  let check=false,missing=false;
  for(const se of q.list){
    const f=se.fields,minutes=sessionMinutes(f);
    const recovery=f.recoveryStatus?label('recovery',f.recoveryStatus):'未填写';
    const trial=setTrialSummary(s,se);
    lines.push('',`## ${f.date} ${f.workout} · ${label('status',f.status)}${minutes==null?'':' · '+minutes+' 分钟'}`,
      `疼痛：${label('pain',f.pain)}；恢复：${recovery}。`);
    if(trial)lines.push('试重反馈：'+cell(trial.feedback));
    if(f.pain==='yes'||f.painNotes?.trim()||f.recoveryStatus==='affected'||f.setTrialRecovery?.status==='discomfort')check=true;
    if(q.actual.includes(se)&&(!f.pain||f.pain==='unknown'||!f.recoveryStatus||f.recoveryStatus==='unknown'))missing=true;
    for(const {plan,log} of sessionExercises(s,se)){
      const rows=log?.fields.rows||[];
      if(rows.some(r=>r.quality==='pain'))check=true;
      const facts=rows.filter(r=>hasActual(r)||r.quality).map(r=>{
        const reps=plan.sides?`左${r.left??'—'}／右${r.right??'—'}`:r.reps??'—';
        const variant=r.variant!==plan.variant?cell(r.variant)+' ':'';
        return `${variant}${cell(r.load||'负重未填')} × ${reps}（${label('quality',r.quality)}）`;
      });
      const fallback=plan.paused?'按计划暂停':label('exerciseStatus',exerciseOutcome(plan,log?.fields));
      lines.push(`- ${cell(plan.name)}：${facts.join('，')||fallback}${log?.fields.notes?' · '+cell(log.fields.notes):''}`);
    }
    for(const [key,title] of [['extraWork','加练'],['painNotes','不适说明'],['recoveryNotes','恢复补充'],['reason','结束原因'],['notes','感受']]){
      if(f[key]?.trim())lines.push('- '+title+'：'+cell(f[key]));
    }
  }
  lines.push('','## 下次训练前',check?'先核对不适或恢复受影响的记录。':missing?'疼痛或恢复信息不全，先核对。':'结合动作质量与恢复情况决定是否调整。','计划保持原样，调整需本人确认。');
  return lines.join('\n')+'\n';
}
export function trialMarkdown(s,trialId=activeTrial(s)?.id,asOf=today()){
  const q=trialSummary(s,trialId,asOf),t=q.trial,strength=isStrength(t);
  if(strength&&q.totalDays===0)throw Error('所选日期早于阶段开始，请选择开始后的日期，或切换到原试行阶段');
  let out=`---\ntype: ${strength?'training_week_review':'training_trial_review'}\ntrial_id: ${t.id}\nstart: ${q.from}\nend: ${q.to}\nexported: ${stamp()}\n---\n\n# ${strength?'三日力量训练周复盘':'两周试行复盘'}｜${q.from} — ${q.to}\n\n> 统计截至 ${q.to}。缺失不等于正常，未记录不等于未训练。保留原始事实；不自动增加训练量，也不据短期数据判断增肌或减脂效果。\n\n## 完成与信息覆盖\n\n- 计划力量训练：${q.planned.join('、')}（共${q.planned.length}次，可顺延）。\n- 已记录实际训练：${q.actual.length}场；标为完成${q.complete}场，部分完成${q.partial}场。其他场次可能仍在填写。\n- 训练后状态已填：${q.list.filter(e=>e.fields.status&&e.fields.status!=='draft').length}/${q.list.length}场；${strength?'恢复反馈已填':'次日恢复已填'}：${q.actual.filter(e=>e.fields.recoveryStatus||e.fields.setTrialRecovery).length}/${q.actual.length}场。\n- 饮食代表日（至少一餐有内容）：${q.days.filter(e=>['breakfast','lunch','dinner'].some(k=>e.fields[k]?.trim())).length}天。\n- 饥饿反馈：${q.days.filter(e=>e.fields.hunger).length}/${q.totalDays}天；精神反馈：${q.days.filter(e=>e.fields.energy).length}/${q.totalDays}天；食用成本估算：${q.days.filter(e=>typeof e.fields.cost==='number').length}/${q.totalDays}天。\n`;
  const costDays=q.days.filter(e=>typeof e.fields.cost==='number');if(costDays.length)out+=`- 有记录日的平均食用成本：${(costDays.reduce((n,e)=>n+e.fields.cost,0)/costDays.length).toFixed(1)}元；预算参考${t.budget}元/日。不代表完整${strength?'一周':'两周'}平均。\n`;
  if(!strength&&q.actual.length<4)out+='- 证据不足：实际训练少于4场，先检查原因或继续观察，不自动判定需要加量。\n';
  const pain=q.list.filter(e=>e.fields.pain==='yes'||e.fields.setTrialRecovery?.status==='discomfort'||String(e.fields.painNotes||'').trim()||sessionExercises(s,e).some(x=>x.log?.fields.rows.some(r=>r.quality==='pain')));
  if(pain.length)out+=`- 待优先复核的不适记录：${pain.map(e=>e.fields.date+'（'+e.id+'）').join('、')}。停止引起疼痛的相关动作；持续或加重时评估。\n`;
  out+='\n## 当前安排及调整历史\n\n'+(strength?'周一 A、周三 B、周五 C；相邻力量训练日尽量间隔一天。周末一次羽毛球，按恢复顺延。正课最多30分钟，热身另计5–8分钟。\n\n'+Object.entries(WORKOUTS).map(([key,w])=>key+'：'+w.ids.map(id=>t.plan.find(e=>e.id===id).name).join('、')).join('\n'):'周二、周四全身训练；周末一次羽毛球按实际日期记录。正课最多30分钟，热身另计约5分钟。')+'\n\n| 动作 | 目标 | 版本与阻力 |\n|---|---|---|\n';
  for(const e of t.plan)out+=`| ${cell(e.name)} | ${e.paused?'已暂停：'+cell(e.pauseReason||'等待确认恢复'):e.sets+'组 × '+(e.sides?'每侧':'')+e.min+'–'+e.max+'次'} | ${cell(e.variant)}；${cell(e.load)} |\n`;
  out+='\n';for(const c of t.changes)out+=`- ${c.at}：${c.reason}\n  - 调整前：${cell(JSON.stringify(c.before))}\n  - 调整后：${cell(JSON.stringify(c.after))}\n`;
  const attempts=q.list.map(se=>setTrialSummary(s,se)).filter(Boolean);
  if(attempts.length){
    out+='\n## 逐组试重与次日反馈\n\n';
    for(const attempt of attempts)out+=`- ${cell(attempt.title)}\n${attempt.groups.map(line=>'  - '+cell(line)+'\n').join('')}  - 次日反应：${cell(attempt.feedback)}\n`;
  }
  out+='\n## 可比较的动作事实\n\n> 仅把同一动作、版本和阻力的已填数据并列；休息、动作质量、左右侧和恢复仍需结合下方原记录核对。次数上升不自动等于力量增长。\n\n';
  const groups=new Map();for(const se of q.list)for(const {plan,log}of sessionExercises(s,se))for(const [i,r]of (log?.fields.rows||[]).entries())if(hasActual(r)){
    const key=JSON.stringify([plan.id,r.variant,r.load]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push({se,plan,r,i});
  }
  for(const rows of groups.values()){
    const first=rows[0];out+=`### ${first.plan.name}｜${cell(first.r.variant)}｜${cell(first.r.load)}\n\n`;
    if(new Set(rows.map(x=>x.se.id)).size<2)out+='仅1场记录，尚无跨场比较。\n\n';
    for(const {se,plan,r,i}of rows)out+=`- ${se.fields.date}｜场次${se.id}｜第${i+1}行：${plan.sides?`左${number(r.left)}／右${number(r.right)}`:number(r.reps)}次；${setEffort(r)}；${label('quality',r.quality)}；休息${r.rest!=null?r.rest+'秒':i===0?'—':'未填写'}。\n`;
    out+='\n';
  }
  if(!groups.size)out+='尚无实际动作数据。\n';
  out+='\n## 按日期的原始记录\n\n';
  for(const se of q.list){const f=se.fields;out+=`### ${f.date}｜${f.workout?f.workout+' · ':''}训练场次 ${se.id}\n\n- 状态：${label('status',f.status)}；实际时间${f.time||'未填写'}；正课${number(sessionMinutes(f))}分钟；${sessionSleepSummary(s,f)}。\n- 疼痛：${label('pain',f.pain)}；位置／说明：${f.painNotes||'未填写'}。\n- 结束或未完成原因：${f.reason||'未填写'}。\n- 训练感受：${f.notes||'未填写'}。${f.extraWork?.trim()?'\n- 本场加练（单列）：'+cell(f.extraWork):''}\n- 恢复反馈日期：${f.recoveryDate||'未填写'}；${label('recovery',f.recoveryStatus)}；${f.recoveryNotes||'未填写'}。\n- 保存时间：${se.updated}。\n`;
    for(const {plan,log}of sessionExercises(s,se)){out+=`- ${plan.name}：${plan.paused&&!log?.fields.rows?.some(hasActual)?'按计划暂停':label('exerciseStatus',exerciseOutcome(plan,log?.fields))}；${log?.fields.notes||'无补充'}${plan.paused?'':`；当时目标${plan.sets}组×${plan.min}–${plan.max}次${plan.sides?'／侧':''}`}。\n`;}
    out+='\n';
  }
  for(const d of q.days){const f=d.fields;if(f.typicalDietNote)out+=`- ${f.date} 典型饮食日：${f.typicalDietNote}\n`;if(f.samsungSleep)out+=`- ${f.date} 导入睡眠：${sleepLine(f.samsungSleep)}。\n`;if(f.healthConnectSleep)out+=`- ${f.date} 导入睡眠：${healthConnectLine(f.healthConnectSleep)}。\n`;if(f.healthConnectSleepParts)out+=`- ${f.date} 导入睡眠：${healthConnectPartsLine(f.healthConnectSleepParts)}。\n`;if([f.samsungSleep,f.healthConnectSleep,f.healthConnectSleepParts].filter(Boolean).length>1)out+=' - 当天有多份睡眠记录，需核对。\n';out+=`### ${f.date}｜每日反馈 ${d.id}\n\n- 活动：${label('activity',f.activity)}；羽毛球${number(f.badmintonMinutes)}分钟。\n- 反馈时段：${label('feedbackScope',f.feedbackScope)}；下午饥饿：${label('afternoonHunger',f.afternoonHunger)}；胃肠感受：${label('digestion',f.digestion)}。\n- 饥饿：${label('hunger',f.hunger)}；精神：${label('energy',f.energy)}；睡眠：${label('sleep',f.sleepQuality)}。\n- 早餐：${f.breakfast||'未填写'}；实际食用：${label('mealAmount',f.breakfastAmount)}；补充：${f.breakfastNote||'未填写'}\n- 午餐：${f.lunch||'未填写'}；实际食用：${label('mealAmount',f.lunchAmount)}；补充：${f.lunchNote||'未填写'}\n- 晚餐：${f.dinner||'未填写'}；实际食用：${label('mealAmount',f.dinnerAmount)}；补充：${f.dinnerNote||'未填写'}\n- 加餐：${f.snackNote||'未填写'}；实际食用：${label('mealAmount',f.snackAmount)}\n- 加餐／份量说明：${f.foodNotes||'未填写'}\n- 当日食用成本估算：${number(f.cost)}元；当日采购付款：${number(f.purchase)}元。\n- 咖啡：${f.coffeeProduct||'产品未填写'}；第1杯${f.coffeeTime1||'时间未填'}／${number(f.coffeeGrams1)}克；第2杯${f.coffeeTime2||'时间未填'}／${number(f.coffeeGrams2)}克。\n- 体重${number(f.weight)}kg；腰围${number(f.waist)}cm；胸围${number(f.chest)}cm；左臂围${number(f.leftArm)}cm；右臂围${number(f.rightArm)}cm；测量条件${f.measureNotes||'未填写'}。\n- 自由补充：${f.notes||'未填写'}\n- 保存时间：${d.updated}。\n\n`;}
  const missing=Array.from({length:q.totalDays},(_,i)=>plusDays(q.from,i)).filter(d=>!q.days.some(e=>e.fields.date===d));out+=`## 缺失与下一阶段讨论\n\n- 尚无每日反馈的日期：${missing.join('、')||'无'}。\n- 核对动作版本、阻力、休息、完成质量后，再讨论次数变化。\n- 结合持续饥饿、精神、恢复和实际食物份量讨论饮食；不把空白、包装重量或单日体重当作结论。\n- 保持／调整：待本人确认。\n- 调整依据与尚缺信息：\n\n> 将此Markdown放入Obsidian，或发给助手读取。助手不能默认直接访问账号记录。完整JSON备份另用于恢复。\n`;
  return out;
}
