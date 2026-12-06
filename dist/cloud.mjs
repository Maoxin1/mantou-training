import {createAuthClient,BetterAuthVanillaAdapter} from './auth-sdk.mjs';
import {AUTH_URL} from './cloud-config.mjs';
import {getSyncToken} from './cloud-token.mjs';
import {fresh,clone} from './engine.mjs';
import {SyncStore} from './sync-core.mjs';
const auth=AUTH_URL?createAuthClient(AUTH_URL,{adapter:BetterAuthVanillaAdapter({fetchOptions:{credentials:'include'}})}):null,ID='mantou-training-account',PREFIX='mantou-training-account:';
const node=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
export function mealOwner(){try{return auth?JSON.parse(localStorage.getItem(ID)||'null')?.id||'guest':'guest';}catch{return 'guest';}}
export async function activityEnergyRequest(owner,method,query={}){
  if(owner==='guest'||mealOwner()!==owner)throw Error('请登录邮箱账号');
  const token=await getSyncToken(AUTH_URL);
  if(mealOwner()!==owner)throw Error('账号已切换');
  const response=await fetch('/api/activity-energy?'+new URLSearchParams(query),{
    method,cache:'no-store',signal:AbortSignal.timeout(15000),
    headers:{'X-Account-Id':owner,Authorization:'Bearer '+token}
  });
  if(mealOwner()!==owner)throw Error('账号已切换');
  let data;
  try{data=await response.json();}catch{throw Error('活动消耗同步服务未就绪');}
  if(!response.ok)throw Error(data.error||'活动消耗暂不可用');
  return data;
}
export async function mealRequest(owner,method,query,body){
  if(owner==='guest'||mealOwner()!==owner)throw Error('请登录原邮箱后同步照片');
  let token;try{token=await getSyncToken(AUTH_URL)}catch{throw Error('请联网重新验证邮箱；照片保留本机')}
  if(mealOwner()!==owner)throw Error('账号已切换');
  const r=await fetch('/api/meals?'+new URLSearchParams(query),{method,cache:'no-store',headers:{'X-Account-Id':owner,Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25000)});
  if(mealOwner()!==owner)throw Error('账号已切换');
  let data;try{data=await r.json();}catch{throw Error('照片服务暂不可用，本机照片保留');}if(!r.ok)throw Error(data.error||'照片同步失败');return data;
}
export function mountCloud({guest,apply,notify}){
  let ownsWindow=!navigator.locks,identity=null,store=null,cacheFailure=null,busy=false,message='未登录 · 记录保存在本机',timer;
  let releaseEditor=null,externalHandoff=false;
  try{identity=JSON.parse(localStorage.getItem(ID)||'null');}catch{}
  const section=node('details');section.className='card cloud-panel';section.style.margin='12px 0';
  const summary=node('summary','邮箱账号与同步'),status=node('p',message),content=node('div');status.setAttribute('role','status');section.append(summary,content);document.querySelector('header').after(status,section);status.hidden=true;const placePanel=()=>{const slot=document.getElementById('accountSlot');if(slot)slot.append(section);else section.remove();};document.addEventListener('training:render',placePanel);placePanel();
  function setMessage(text){message=text;status.textContent=text;window.dispatchEvent(new CustomEvent('training:cloud-status',{detail:text}));}
  function activate(user){
    identity={id:user.id,email:user.email};
    try{store=new SyncStore({storage:localStorage,key:PREFIX+user.id,initial:fresh()});cacheFailure=null;}
    catch(e){store=null;cacheFailure={user:identity,key:PREFIX+user.id};draw();throw e;}
    localStorage.setItem(ID,JSON.stringify(identity));apply(clone(store.data.local),true);draw();
  }
  function update(){if(store)apply(clone(store.data.local),true);draw();}
  async function transport(accountId,method,body){const token=await getSyncToken(AUTH_URL);const response=await fetch('/api/sync',{method,cache:'no-store',headers:{'X-Account-Id':accountId,Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});if(response.status===409)return {conflict:true};let data;try{data=await response.json();}catch{throw Error('同步接口未就绪；本机记录仍保留');}if(!response.ok)throw Error(data.error||'同步暂不可用');return data;}
  async function sync(){
    if(!auth||!ownsWindow||!store||busy||document.querySelector('dialog[open]'))return;
    
    if(!navigator.onLine){setMessage('离线 · '+(store.data.pending?'有待同步记录':'显示上次同步的数据'));return;}
    const target=store,accountId=identity.id;busy=true;setMessage('正在同步…');
    try{const result=await target.sync((method,body)=>transport(accountId,method,body));if(store!==target)return;if(!document.querySelector('dialog[open]'))update();setMessage(result==='conflict'?'有记录差异 · 点击处理':result==='pending'?'已保存本机 · 等待再次同步':'已与云端同步 · '+new Date().toLocaleTimeString());}
    catch(e){if(store===target)setMessage('同步失败 · '+(e.message||'本机记录仍保留'));}finally{busy=false;}
  }
  if(navigator.locks)navigator.locks.request('mantou-training-editor',{ifAvailable:true},lock=>{if(!lock){setMessage('另一窗口正在使用训练卡 · 请关闭另一窗口后刷新，本窗口暂不可编辑');return;}ownsWindow=true;schedule();window.dispatchEvent(new Event('training:editor-ready'));return new Promise(resolve=>{releaseEditor=resolve;});});
  const schedule=()=>{clearTimeout(timer);timer=setTimeout(sync,800);};
  function draw(){
    content.replaceChildren();
    if(!auth){content.append(node('p','此部署使用本机模式。记录可离线保存、导出与恢复；邮箱同步需由部署者配置。'));return;}
    if(cacheFailure){
      const failure=cacheFailure;
      content.append(node('p','账号缓存无法读取。原始内容保留，保存和同步已暂停。请下载原始缓存后恢复，或保留副本并重新读取云端。'));
      const raw=node('button','下载账号原始缓存');raw.className='btn secondary';raw.onclick=()=>{const url=URL.createObjectURL(new Blob([localStorage.getItem(failure.key)||''],{type:'text/plain'})),a=node('a');a.href=url;a.download='训练卡账号原始缓存.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
      const reset=node('button','保留副本并重建账号缓存');reset.className='btn secondary';reset.onclick=()=>{try{
        if(!ownsWindow)throw Error('请在原训练窗口处理');
        if(!confirm('将原始账号缓存另存副本，再重新读取云端？原缓存中尚未同步的内容需用下载的原始文件核对。'))return;
        const value=localStorage.getItem(failure.key);if(value!==null)localStorage.setItem(failure.key+':recovery:'+crypto.randomUUID(),value);
        // A preserved copy is required before replacing the unreadable account envelope.
        localStorage.setItem(failure.key,JSON.stringify({local:fresh(),base:fresh(),revision:0,pending:true,conflict:null}));
        activate(failure.user);schedule();
      }catch(e){notify(e.message);}};
      content.append(raw,reset);return;
    }
    if(identity&&store){
      content.append(node('p',identity.email));
      const now=node('button','立即同步');now.className='btn secondary';now.onclick=sync;content.append(now);
      const hasGuest=Object.values(guest().exercises).some(e=>e.records.length||e.changes.length||e.validation||e.blocked)||Object.keys(guest().journal?.entries||{}).length>0||Object.keys(guest().journal?.trials||{}).length>0;
      if(hasGuest){const migrate=node('button','将此浏览器原有记录迁入账号');migrate.className='btn secondary';migrate.onclick=()=>{if(!confirm('先导出原有记录备份。迁入将与云端比较；反馈按实际修改时间合并；时间相同或无法判断时需要选择。继续？'))return;store.import(guest());update();schedule();};content.append(migrate);}
      if(store.data.conflict){
        const c=store.data.conflict,choices={};const quick=node('div');for(const [side,text]of [['local','保留本机差异并合并'],['remote','保留云端差异并合并']]){const button=node('button',text);button.className=side==='local'?'btn':'btn secondary';button.onclick=async()=>{if(!ownsWindow){notify('请在原训练窗口处理');return;}try{store.resolve(Object.fromEntries(c.conflicts.map(item=>[item.key,side])));update();setMessage('已保存选择 · 正在同步');await sync();}catch(e){notify(e.message);}};quick.append(button);}content.append(quick,node('p','不同日期自动保留。双方都修改的组次和无法判断先后的字段，使用你选的一边。双方备份会自动保存在本机。'));content.append(node('p','双方都修改了训练组次，或同一字段无法判断修改先后。请核对双方内容并选择版本；不同日期的记录保留，双方原件存入冲突备份。'));
        for(const item of c.conflicts){const label=node('label',item.label||(item.key.startsWith('exercise:')?c.merged.exercises[item.key.slice(9)].name:item.key)),select=node('select');select.className='text-input';for(const [v,t]of [['','请选择'],['local','此设备版本'],['remote','云端／另一设备版本']]){const o=node('option',t);o.value=v;select.append(o);}select.onchange=()=>choices[item.key]=select.value;label.append(select);content.append(label);if(item.key.startsWith('journal:')){for(const [side,title]of [['local','本机'],['remote','云端']]){const preview=node('pre',title+'：'+JSON.stringify(item[side]??'未填写',null,2));preview.className='conflict-preview';content.append(preview);}}if(item.key.startsWith('exercise:'))content.append(node('p',`本机 ${item.local.records.length} 条记录，目标 ${item.local.target.join('/')}；云端 ${item.remote.records.length} 条记录，目标 ${item.remote.target.join('/')}`));}
        const backup=node('button','导出冲突双方完整备份');backup.className='btn secondary';backup.onclick=()=>download(c,'training-conflict.json');content.append(backup);
        const resolve=node('button','确认所选版本并同步');resolve.className='btn';resolve.onclick=()=>{try{store.resolve(choices);update();schedule();}catch(e){notify(e.message);}};content.append(resolve);
      }
      const archive=node('button','导出历史冲突备份');archive.className='inline';archive.onclick=()=>download(JSON.parse(localStorage.getItem(store.key+':conflict-archive')||'[]'),'training-conflict-history.json');content.append(archive);
      const relog=node('button','重新验证邮箱登录');relog.className='inline';relog.onclick=()=>{identity=null;store=null;localStorage.removeItem(ID);apply(guest(),false);setMessage('请用原邮箱登录，待同步记录保留在账号缓存');draw();};content.append(relog);const logout=node('button','退出账号');logout.className='inline';logout.onclick=async()=>{if(store.data.pending&&!confirm('此设备还有待同步记录。退出后仍保留在此账号本机缓存中，下次登录继续同步。确定退出？'))return;try{if(navigator.onLine)await auth.signOut();}catch{}clearTimeout(timer);localStorage.removeItem(ID);identity=null;store=null;apply(guest(),false);setMessage('已退出 · 显示未登录的本机记录');draw();};content.append(logout);return;
    }
    const form=node('form'),email=node('input'),code=node('input'),send=node('button','发送邮箱验证码'),submit=node('button','登录并同步'),hint=node('p','手机和平板使用同一邮箱。首次登录需联网；登录后可离线记录。'),feedback=node('p');
    feedback.className='cloud-feedback';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');feedback.hidden=true;
    const explainError=err=>{const raw=String(err?.message||err||'请稍后重试');if(/invalid origin/i.test(raw))return '当前域名尚未加入 Neon Auth 信任白名单（Invalid origin），请在 Neon 控制台 Auth → Domains 添加 '+location.origin;if(/failed to fetch|network|load failed/i.test(raw))return '网络请求失败，请检查网络连接后重试';if(/too many|rate/i.test(raw))return '请求过于频繁，请稍后再试';return raw;};
    const showFeedback=(text,isError=false)=>{feedback.textContent=text;feedback.dataset.error=isError?'true':'false';feedback.hidden=false;setMessage(text);notify(text);};
    email.type='email';email.required=true;email.autocomplete='email';email.placeholder='你的邮箱';email.className='text-input';email.setAttribute('aria-label','邮箱');
    code.inputMode='numeric';code.autocomplete='one-time-code';code.placeholder='邮箱验证码';code.className='text-input';code.setAttribute('aria-label','邮箱验证码');send.type='button';send.className='btn secondary';submit.type='submit';submit.className='btn';
    send.onclick=async()=>{if(!email.reportValidity())return;send.disabled=true;showFeedback('正在发送验证码…');try{const r=await auth.emailOtp.sendVerificationOtp({email:email.value.trim(),type:'sign-in'});if(r.error)throw Error(r.error.message||r.error.code||'发送失败');showFeedback('验证码已发送，请检查收件箱和垃圾邮件');setTimeout(()=>send.disabled=false,60000);}catch(e){showFeedback('验证码发送失败 · '+explainError(e),true);send.disabled=false;}};
    form.onsubmit=async e=>{e.preventDefault();if(!code.value.trim()){showFeedback('请输入收到的验证码',true);return;}submit.disabled=true;showFeedback('正在验证登录…');try{const r=await auth.signIn.emailOtp({email:email.value.trim(),otp:code.value.trim()});if(r.error)throw Error(r.error.message||r.error.code||'登录失败');const session=await auth.getSession();if(!session.data?.user)throw Error('未能取得登录状态，请重试');activate(session.data.user);await sync();}catch(error){showFeedback('登录失败 · '+explainError(error),true);}finally{submit.disabled=false;}};
    form.append(hint,email,send,feedback,code,submit);content.append(form);
  }
  function download(value,name){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'})),a=node('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  if(!auth)identity=null;
  if(identity){try{activate(identity);setMessage('已载入账号本机缓存 · 等待同步');}catch(e){store=null;setMessage('账号缓存读取失败，请下载原始缓存后恢复');}}
  draw();setMessage(message);
  window.addEventListener('storage',e=>{if(e.key===ID||(store&&e.key===store.key))setMessage('另一个窗口已更新数据 · 请刷新后继续，未提交输入请先保留');});document.addEventListener('close',()=>{if(store){update();schedule();}},true);window.addEventListener('online',schedule);window.addEventListener('offline',()=>setMessage('离线 · 新记录会在联网后同步'));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
  setInterval(()=>{if(!document.hidden)sync();},30000);schedule();
  return {
    releaseForExternalApp(){
      if(!ownsWindow||cacheFailure||document.querySelector('dialog[open]'))throw Error('请在原训练窗口关闭填写页后重试');
      if(busy)throw Error('正在同步，请等同步结束后再导入睡眠');
      ownsWindow=false;externalHandoff=true;clearTimeout(timer);
      releaseEditor?.();releaseEditor=null;
      setMessage('睡眠导入已交接，请在返回的训练卡窗口继续；如未跳转，请刷新本页后重试');
    },
    externalHandoff:()=>externalHandoff,
    editableScope(){
      if(!ownsWindow||cacheFailure||(identity&&!store))return null;
      const scope=identity?.id||'guest';
      return mealOwner()===scope?scope:null;
    },
    import(next){if(cacheFailure)throw Error('请先恢复账号原始缓存');if(!ownsWindow)throw Error('请关闭另一训练窗口后刷新，本窗口暂不可编辑');if(!store)return false;store.import(next);update();setMessage('备份已合并 · 如有冲突请展开处理');schedule();return true;},
    save(next,expected){
      if(cacheFailure)throw Error('账号原始缓存尚未恢复，当前编辑未保存');
      if(!ownsWindow)throw Error('请关闭另一训练窗口后刷新，本窗口暂不可编辑');
      if(!store)return false;
      if(expected){
        const planKey='journal:'+JSON.stringify(['trials',expected.journal?.settings.activeTrial,'plan']);
        const activeTrialKey='journal:'+JSON.stringify(['settings','activeTrial']);
        if(store.data.conflict?.conflicts.some(({key})=>key===planKey||key===activeTrialKey)){
          throw Error('请先处理训练安排的记录差异，再重新预览');
        }
        // A sync can update the cache while an open dialog is still showing the old state.
        if(JSON.stringify(store.data.local)!==JSON.stringify(expected)){
          throw Error('本机账号记录已更新，请关闭后重新预览');
        }
      }
      store.edit(next);
      setMessage('已保存本机 · 待同步');
      schedule();
      return true;
    },
    isAccount:()=>!!store,changed:schedule
  };
}
