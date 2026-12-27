import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright-core';
import {fresh,move,context,stageFor} from '../dist/orchard-trail.js';
import {options,hint} from '../dist/orchard-engine.js';

const key='canopy.orchard.v1';
const apple=process.env.BROWSER==='webkit';
const browser=apple?await webkit.launch():await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox']});
const errors=[];
const contextUI=await browser.newContext({baseURL:'http://127.0.0.1:4182/',viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'});
const page=await contextUI.newPage();
page.on('pageerror',err=>errors.push(err.message));
page.setDefaultTimeout(7500);
async function capture(name){
 if(!process.env.SHOW_FRAMES)return;
 await page.evaluate(()=>document.fonts.ready);
 const data=await page.screenshot({type:'jpeg',quality:74});
 for(const chunk of data.toString('base64').match(/.{1,4096}/g))console.log('SCREEN_'+name+' '+chunk);
}
async function load(g,best){
 await page.evaluate(([key,g,best])=>localStorage.setItem(key,JSON.stringify({
  mode:'harvest',games:{harvest:g},records:{harvest:best?{10:{score:best,stars:3}}:{}},sound:false
 })),[key,g,best]);
 await page.reload();await page.waitForFunction(()=>document.querySelectorAll('.cell').length===49);
}
const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const txt=selector=>page.locator(selector).textContent();
const tap=selector=>page.locator(selector).tap();
const swap=async(a,b)=>{
 for(const index of [a,b])await page.locator('.cell').nth(index).tap();
 await page.waitForFunction(()=>document.querySelector('#board').getAttribute('aria-busy')==='false');
};
async function layout(width,height){
 await page.setViewportSize({width,height});await page.waitForTimeout(140);
 const issues=await page.evaluate(()=>{
  const problems=[];
  for(const el of document.querySelectorAll('.marketTask,#objectives,#note,#tray,nav,.stats,.routes')){
   const r=el.getBoundingClientRect();
   if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||
     el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)problems.push([el.id||el.className,r.toJSON(),el.scrollWidth,el.scrollHeight]);
  }
  const stats=document.querySelector('#objectives').getBoundingClientRect();
  const meter=document.querySelector('.meter').getBoundingClientRect();
  const firstGoal=document.querySelector('#marketGoals').getBoundingClientRect();
  if(meter.top<stats.top||meter.bottom>firstGoal.top)problems.push('score meter overlaps the goals');
  const before=document.querySelector('.routes').getBoundingClientRect();
  const after=document.querySelector('#note').getBoundingClientRect();
  if(stats.top<before.bottom-.5||stats.bottom>after.top+.5)problems.push(['overlap',before.bottom,stats.top,stats.bottom,after.top]);
  return problems;
 });
 assert.deepEqual(issues,[],width+'×'+height+' '+JSON.stringify(issues));
}
try{
 await page.goto('/orchard.html');
 const g=fresh(10),d=stageFor(g);
 Object.assign(g,{score:1080,left:3,turns:7,skill:true});
 await load(g);
 assert.doesNotMatch(await txt('#objectives'),/Best/);
 assert.equal(await txt('#moves'),'3');
 assert.match(await txt('#note'),/120 more points/);
 assert.match(await txt('#marketGoals'),/Score 1,200/);
 assert.match(await txt('#marketGoals'),/Fire 2 powers at once/);
 assert.equal(await page.locator('.marketTask.met').count(),1);
 assert.match(await page.locator('#objectives').getAttribute('aria-label'),/two powers in the same wave, earned/);
 await capture('market');
 await tap('#objectives');
 assert.equal(await page.locator('.task.met').count(),1);
 assert.doesNotMatch(await txt('#sheet'),/Best 0|best here/i);
 await capture('details');await tap('#action0');
 await load({...g,score:1320},1700);
 assert.equal(await page.locator('.marketTask.met').count(),2);
 assert.doesNotMatch(await txt('#objectives'),/1,700/);
 await tap('#objectives');assert.match(await txt('#sheet'),/1,700/);await tap('#action0');
 for(const [w,h] of [[320,568],[375,667],[390,844],[430,932],[844,390],[568,320]]){
  await layout(w,h);
  if(w===320||w===568)await capture('market'+w);
 }
 await layout(390,844);
 const actual=fresh(10);
 await load(actual);
 const origin=await page.locator('#tray').boundingBox();
 const first=options(actual.board,context(actual,d)).find(w=>w.activated.length>=2);
 for(let i=0;i<10;i++){
  const [a,b]=i?hint(actual.board,context(actual,d)):[first.from,first.to];
  move(actual,d,a,b);await swap(a,b);
  const state=(await saved()).games.harvest;
  assert.equal(state.turns,i+1);assert.equal(state.score,actual.score);
  if(i<9)assert.deepEqual(await page.locator('#tray').boundingBox(),origin);
  if(i===2)await page.reload();
 }
 assert.equal(await txt('#heading'),'Market Day complete!');
 assert.equal((await saved()).unlocked.harvest,11);
 await tap('#action0');
 assert.equal(await txt('#level'),'11');assert.equal(await page.locator('#marketGoals').isVisible(),false);
 assert.ok(await page.locator('#order').isVisible());
 assert.deepEqual(errors,[]);
 console.log('Market Day passed on '+(apple?'WebKit':'Chrome')+' through level 11, including resume and six phone sizes');
}catch(e){
 await capture('marketError');console.error(errors);throw e;
}finally{await browser.close();}
