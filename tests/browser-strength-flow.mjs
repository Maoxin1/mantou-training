import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const port='4238',baseUrl=process.env.TRAINING_BASE_URL||`http://127.0.0.1:${port}/`;
const server=process.env.TRAINING_BASE_URL?null:spawn(process.execPath,['scripts/serve.mjs'],{env:{...process.env,PORT:port},stdio:['ignore','pipe','inherit']});
let browser;
try{
  if(server)await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('Server exited '+code)));});
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'msedge':undefined),headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
  await page.goto(baseUrl);
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('mantou-training-v1')));

  await page.clock.setFixedTime(new Date(2026,9,19,11));
  await page.evaluate(async()=>{
    const j=await import('/journal.mjs'),s=(await import('/engine.mjs')).fresh();
    j.startTrial(s,{start:'2026-10-05',routine:'strength3-v1'});
    for(const [date,workout] of [['2026-10-14','B'],['2026-10-16','C']]){
      const id=j.startSession(s,{date,workout});
      for(const p of j.entry(s,id).fields.plan){
        const rows=j.blankRows(p).map((r,i)=>({...r,...(p.sides?{left:p.max,right:p.max}:{reps:p.max}),
          load:p.id==='dbrow'?'单只 4 kg':p.id==='rear'?'单只 1 kg':p.load,
          rir:p.id==='push'?'0':'2',quality:p.id==='rear'&&i?'fatigue':'normal'}));
        j.writeEntry(s,j.exerciseEntryId(id,p.id),'exercise',{sessionId:id,exerciseId:p.id,rows});
      }
      j.writeEntry(s,id,'session',{status:'complete'});
    }
    localStorage.setItem('mantou-training-v1',JSON.stringify(s));
  });
  await page.reload();
  const click=id=>page.locator('#'+id).click(),act=sel=>page.locator(sel).click();
  const initial=await read();
  await click('weeklyProposals');
  assert.equal(await page.locator('[data-idea]').count(),3);
  await click('keepPlan');assert.deepEqual(await read(),initial);
  await click('weeklyProposals');await page.uncheck('[data-idea="1"]');await click('applyIdeas');
  const updated=(await read()).journal;
  assert.deepEqual(updated.entries,initial.journal.entries);
  const stage=updated.trials[updated.settings.activeTrial];
  assert.equal(stage.plan.find(p=>p.id==='push').restTarget,undefined);
  assert.equal(stage.plan.find(p=>p.id==='rear').max,15);
  await click('beginSession');
  await page.fill('#quickWeight','4.25');
  await act('.set-choices [data-value="10"]');
  await act('[data-value="exact2"]');await act('[data-value="normal"]');
  const submit=()=>act('#quickSetForm button[type=submit]');
  await submit();await click('addRest');await click('editPrevious');
  await page.fill('#quickReps','9');await submit();
  assert.match(await page.innerText('#previousResult'),/左 9/);
  page.once('dialog',d=>d.accept());await click('undoPrevious');
  assert.equal(await page.inputValue('#quickReps'),'');
  await page.fill('#quickWeight','4.25');await page.fill('#quickReps','10');await submit();
  await page.reload();await click('beginSession');await click('startFollowing');
  assert.equal(await page.inputValue('#quickWeight'),'4');
  await page.fill('#quickReps','11');await page.reload();await click('beginSession');
  assert.equal(await page.inputValue('#quickReps'),'11');
  await submit();
  page.once('dialog',d=>d.accept());await click('quickFinishTraining');
  await click('resumePartial');await page.waitForSelector('#quickSetForm');
  await click('closeDialog');await click('fourWeeks');
  const before=await read();
  await page.setInputFiles('#measureFile',{name:'synthetic.csv',mimeType:'text/csv',buffer:Buffer.from('date,weight_kg,waist_cm,chest_cm,left_arm_cm,right_arm_cm\\n2026-10-01,65.7,71,89,28,29'.replace('\\n','\n'))});
  await page.waitForSelector('#measureLocal table',{state:'attached'});
  assert.match(await page.textContent('#measureLocal'),/65.7/);
  await act('.v-switch [data-tab="actions"]');
  await act('[data-move="rear"]');await act('[data-tab="week"]');
  assert.deepEqual(await read(),before);
  await click('closeDialog');
  for(const width of [320,390,820]){
    await page.setViewportSize({width,height:840});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  assert.deepEqual(errors,[]);
  console.log('PASS strength flow: choices, snapshots, rest, edit, undo, reload, resume, read-only measurement and review.');
}finally{await browser?.close();server?.kill();}
