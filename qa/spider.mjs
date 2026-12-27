// Exercise the storefront and a real deal with touch, drag, undo and reload.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright-core';
import {deal,hints,apply} from '../dist/spider-engine.js';
const apple=process.env.BROWSER==='webkit';
const browser=apple?await webkit.launch():await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox']});
const errors=[];
const context=await browser.newContext({baseURL:'http://127.0.0.1:4182/',viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
const page=await context.newPage();
page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
const key='canopy.spider.v1';
const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k))?.state,key);
const waitMoves=n=>page.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k))?.state.moves===n,[key,n],{timeout:5000});
const tap=selector=>page.locator(selector).tap({timeout:5000});
async function capture(name){
 if(!process.env.SHOW_FRAMES)return;
 await page.evaluate(()=>document.fonts.ready);
 const data=await page.screenshot({type:'jpeg',quality:76});
 for(const chunk of data.toString('base64').match(/.{1,4096}/g))console.log('SCREEN_'+name+' '+chunk);
}
async function checkLayout(){
 const measured=await page.evaluate(()=>{
  const rects=[...document.querySelectorAll('#board .column')].map(col=>col.querySelector('.card:last-of-type')?.getBoundingClientRect()??col.getBoundingClientRect());
  return {count:rects.length,min:Math.min(...rects.map(r=>r.left)),max:Math.max(...rects.map(r=>r.right)),bottom:Math.max(...rects.map(r=>r.bottom)),w:innerWidth,h:innerHeight};
 });
 assert.equal(measured.count,10);
 assert.ok(measured.min>=-1&&measured.max<=measured.w+1&&measured.bottom<=measured.h+1,JSON.stringify(measured));
}
try{
 await page.goto('/');await page.locator('#cards [data-play=spider]').waitFor();
 await capture('library');
 const initial=deal(1,3);
 await page.evaluate(([key,state])=>localStorage.setItem(key,JSON.stringify({state,history:[]})),[key,initial]);
 await tap('#cards [data-play=spider]');await page.waitForURL(/spider\.html/);
 await page.locator('#board .card.face').first().waitFor();await page.waitForTimeout(300);
 await checkLayout();await capture('spider');
 const move=hints(initial).find(m=>m.type==='move'),next=apply(initial,move);
 const source='.column[data-column="'+move.from+'"] .card[data-index="'+move.index+'"]';
 const target='.column[data-column="'+move.to+'"] .card[data-index="'+(initial.columns[move.to].length-1)+'"]';
 await tap('#hint');await page.waitForTimeout(250);
 assert.equal(await page.locator(source).getAttribute('aria-pressed'),'true');
 await tap(source);
 await tap(source);await tap(target);await waitMoves(1);
 assert.deepEqual((await saved()).columns,next.columns);
 await page.reload();await page.locator('#board .card.face').first().waitFor();
 assert.deepEqual((await saved()).columns,next.columns);
 await tap('#undo');await waitMoves(0);assert.deepEqual((await saved()).columns,initial.columns);
 await page.waitForTimeout(300);
 const a=await page.locator(source).boundingBox(),b=await page.locator(target).boundingBox();
 if(apple){
  // WebKit supports native taps and pointer dragging through a mouse.
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:10});await page.mouse.up();
 }else{
  // Exercise the implicit pointer capture on a touch device, including
  // transfer of capture from the pressed card to the board.
  const client=await context.newCDPSession(page);
  for(let i=0;i<=10;i++){
   const x=a.x+a.width/2+(b.x-a.x)*i/10,y=a.y+a.height/2+(b.y-a.y)*i/10;
   await client.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x,y}]});
  }
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  // Keep the touch session alive until the context closes.
 }
 await waitMoves(1);assert.deepEqual((await saved()).columns,next.columns);
 await page.waitForTimeout(350);
 await page.evaluate(()=>{
  for(const name of ['pointerdown','pointerup','pointercancel','click'])document.addEventListener(name,e=>console.log('Stock input',name,e.target.id||e.target.tagName,e.pointerType),true);
 });
 page.on('console',e=>{if(e.text().startsWith('Stock input'))console.log(e.text());});
 await tap('#stock');await waitMoves(2);
 assert.equal((await saved()).stock.length,40);
 for(const suits of [2,4,1]){
  await tap('#new');await tap('[data-suits="'+suits+'"]');await tap('#start');await waitMoves(0);
  assert.equal((await saved()).suitCount,suits);
  assert.equal(await page.locator('#board .card.face').count(),10);
  if(suits===4){
   await page.setViewportSize({width:844,height:390});await page.waitForTimeout(300);await checkLayout();await capture('spiderWide');
   await page.setViewportSize({width:320,height:568});await page.waitForTimeout(300);await checkLayout();await capture('spiderSmall');
  }
 }
 assert.deepEqual(errors,[]);
 console.log('Spider passed: storefront, hints, tap, drag, undo, deal, reload, three suit settings and three viewports');
}catch(e){
 await capture('spiderError');console.error(e);throw e;
}finally{await browser.close();}
