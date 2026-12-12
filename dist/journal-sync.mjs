import {compareTimestamps,latestTimestamp} from './timestamps.mjs';
import {copy,emptyJournal,validateJournal} from './journal.mjs';
import {isNewerSleep,sameSleep} from './sleep-core.mjs';
const stable=x=>x&&typeof x==='object'?(Array.isArray(x)?x.map(stable):Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])]))):x;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const clone=x=>x===undefined?undefined:copy(x);
export function setJournalPath(j,path,value){let parent=j;for(const k of path.slice(0,-1)){if(!parent[k])parent[k]={};parent=parent[k];}const key=path.at(-1);if(value===undefined)delete parent[key];else parent[key]=clone(value);}
export function mergeJournal(base,left,right){
  const b=validateJournal(base),l=validateJournal(left),r=validateJournal(right),merged=emptyJournal(),conflicts=[];
  merged.version=Math.max(b.version,l.version,r.version);
  const choose=(path,old,a,z,label,aTime,zTime,protectRows=false)=>{let pick;
    if(same(a,z))pick=z;
    else if(protectRows&&same(a,old))pick=z;
    else if(protectRows&&same(z,old))pick=a;
    else if(protectRows&&!same(a,old)&&!same(z,old)){
      pick=a;conflicts.push({key:'journal:'+JSON.stringify(path),label,local:clone(a),remote:clone(z)});
    }else if(compareTimestamps(aTime,zTime))pick=compareTimestamps(aTime,zTime)>0?a:z;
    else if(same(a,old))pick=z;else if(same(z,old))pick=a;
    else{pick=a;conflicts.push({key:'journal:'+JSON.stringify(path),label,local:clone(a),remote:clone(z)});}
    setJournalPath(merged,path,pick);
  };
  for(const id of new Set([...Object.keys(l.trials),...Object.keys(r.trials)])){
    const a=l.trials[id],z=r.trials[id],old=b.trials[id];if(!a||!z){merged.trials[id]=clone(a||z);continue;}
    merged.trials[id]={};for(const k of new Set([...Object.keys(a),...Object.keys(z)])){
      if(k==='changes'){const history=new Map([...z.changes,...a.changes].map(c=>[c.id,c]));merged.trials[id].changes=[...history.values()].sort((x,y)=>x.at.localeCompare(y.at));}
      else choose(['trials',id,k],old?.[k],a[k],z[k],`试行阶段 ${a.start} · ${k==='plan'?'下一次训练安排':k==='nextSetTrial'?'一次性试重安排':k}`,latestTimestamp(a.changes.map(c=>c.at))||a.created,latestTimestamp(z.changes.map(c=>c.at))||z.created,k==='nextSetTrial');
    }
  }
  for(const id of new Set([...Object.keys(l.entries),...Object.keys(r.entries)])){
    const a=l.entries[id],z=r.entries[id],old=b.entries[id];if(!a||!z){merged.entries[id]=clone(a||z);continue;}
    if(a.deleted!==z.deleted&&compareTimestamps(a.updated,z.updated)){
      merged.entries[id]=clone(compareTimestamps(a.updated,z.updated)>0?a:z);continue;
    }
    const changed=(x,y)=>!same(x?.fields,y?.fields)||x?.deleted!==y?.deleted;
    if(a.deleted!==z.deleted&&((a.deleted&&!z.deleted&&changed(z,old))||(z.deleted&&!a.deleted&&changed(a,old)))){
      choose(['entries',id],old,a,z,`${a.fields.date||z.fields.date||'动作'} · 删除与编辑存在分歧`,a.updated,z.updated);continue;
    }
    merged.entries[id]={id,kind:a.kind,created:[a.created,z.created].sort()[0],updated:latestTimestamp([a.updated,z.updated])||a.updated,deleted:a.deleted||z.deleted,fields:{},fieldUpdated:{}};
    for(const k of new Set([...Object.keys(a.fields),...Object.keys(z.fields)])){
      const at=a.fieldUpdated?.[k]||a.updated,zt=z.fieldUpdated?.[k]||z.updated;
      const path=['entries',id,'fields',k],left=a.fields[k],right=z.fields[k];
      const sleep=k==='samsungSleep';
      const timing=k==='trainingClock';
      const healthConnect=k==='healthConnectSleep'||k==='healthConnectSleepParts';
      if(sleep&&isNewerSleep(left,right))setJournalPath(merged,path,left);
      else if(sleep&&isNewerSleep(right,left))setJournalPath(merged,path,right);
      else choose(path,old?.fields[k],left,right,`${a.fields.date||z.fields.date||'动作反馈'} · ${k==='rows'?'训练组次（请核对双方全部组次）':sleep?'三星睡眠（请核对双方记录）':healthConnect?'Health Connect 睡眠（请核对双方记录）':timing?'训练开始与结束时间':k}`,left===undefined?undefined:at,right===undefined?undefined:zt,k==='rows'||k==='setTrialRecovery'||timing||healthConnect||(sleep&&!sameSleep(left,right)));
      const picked=merged.entries[id].fields[k];
      merged.entries[id].fieldUpdated[k]=same(picked,a.fields[k])&&!same(picked,z.fields[k])?at:same(picked,z.fields[k])&&!same(picked,a.fields[k])?zt:latestTimestamp([at,zt])||at;
    }
  }
  for(const k of new Set([...Object.keys(l.settings),...Object.keys(r.settings)]))choose(['settings',k],b.settings[k],l.settings[k],r.settings[k],'当前试行阶段',l.trials[l.settings[k]]?.created,r.trials[r.settings[k]]?.created);
  return {merged:validateJournal(merged),conflicts};
}
export function resolveJournalConflict(j,item,side){if(!item.key.startsWith('journal:'))return false;const path=JSON.parse(item.key.slice(8));if(!Array.isArray(path)||path.some(k=>['__proto__','prototype','constructor'].includes(k)))throw Error('无效记录冲突');setJournalPath(j,path,item[side]);return true;}
