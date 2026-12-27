// Run against the checkout on localhost. Read-only probes are added to
// module responses here so no test interface is shipped with the games.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',
 args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const context=await browser.newContext({baseURL:'http://127.0.0.1:4182/',viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
const page=await context.newPage(),errors=[];
page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404')){errors.push(m.text());console.error(m.text().slice(0,600));}});
async function capture(name){
 if(!process.env.SHOW_FRAMES)return;
 const data=await page.screenshot({type:'jpeg',quality:68});
 for(const chunk of data.toString('base64').match(/.{1,4096}/g))console.log('SCREEN_'+name+' '+chunk);
}
async function probe(file,expression){
 await page.route('**/'+file,async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:await response.text()+'\nwindow.readGame=()=>('+expression+');'});
 });
}
await probe('kickabout.js','{match,shot,p:map.screen(match.players[0].x,match.players[0].y,1.3),wide:map.wide,view:view===follow?"follow":"above"}');
await probe('golf.js','{round,mode,aim:setup.aim,time:anim?.time,impacts:anim?.impacts.length,heard:anim?.heard}');
const state=()=>page.evaluate(()=>window.readGame());
const phone={width:390,height:844},landscape={width:844,height:390};
async function football(){
 
 for(const size of [phone,landscape])for(const camera of ['follow','above'])for(const direct of [true,false]){
  // Leaving the previous game commits its match. Apply the fixture
  // on a neutral page, after that save has completed.
  await page.goto('/privacy.html');
  await page.setViewportSize(size);
  await page.evaluate(camera=>localStorage.setItem('canopy.kickabout.v1',JSON.stringify({camera})),camera);
  await page.goto('/kickabout.html');await page.waitForFunction(()=>window.readGame);
  const {wide,view,p}=await state();
  assert.equal(view,camera);assert.equal(wide,size===landscape&&camera==='above');
  const box=await page.locator('#kick').boundingBox();
  const x=direct?p.x:box.x+box.width/2,y=direct?p.y:box.y+box.height/2;
  const move=d=>page.mouse.move(x+(wide?d:d*.11),y+(wide?d*.11:-d));
  await page.mouse.move(x,y);await page.mouse.down();await move(17);
  const first=(await state()).shot?.aim;
  assert.ok(first&&first.power>0,JSON.stringify({wide,view,direct,x,y,first}));
  await move(0);await page.mouse.up();
  assert.equal((await state()).match.phase,'ready');
  await page.mouse.move(x,y);await page.mouse.down();await move(wide&&!direct?Math.min(89,size.width-x-2):67);
  const aim=(await state()).shot.aim;
  assert.ok(aim.power>first.power&&aim.y<-.94&&aim.x>0);
  if(direct)await capture('kick'+view+size.width);
  await page.mouse.up();
  const {match}=await state();
  assert.ok(match.ball.vy<0&&match.ball.vx>0&&match.phase==='play');
  console.log('Kick passed',size.width,view,direct?'player':'pad',aim.power);
 }
}
async function golf(){
 await page.setViewportSize(phone);await page.goto('/golf.html');
 await page.waitForFunction(()=>window.readGame&&window.readGame().mode==='ready');
 await page.evaluate(()=>document.fonts.ready);await capture('tee');
 const before=await state();
 await page.locator('#plus').click();assert.ok((await state()).aim>before.aim);
 await page.locator('#minus').click();
 await page.setViewportSize(landscape);await page.waitForTimeout(300);await capture('teeWide');
 await page.setViewportSize(phone);await page.waitForTimeout(250);
 await page.mouse.move(205,530);await page.mouse.down();await page.mouse.move(205,315,{steps:5});await page.mouse.up();
 assert.equal((await state()).mode,'playing');
 await page.waitForFunction(()=>window.readGame().time>.15,null,{timeout:60000});
 await capture('flight');
 await page.waitForFunction(()=>window.readGame().mode!=='playing',null,{timeout:135000});
 const shot=await state();console.log('Golf swipe',shot);
 assert.equal(shot.heard,shot.impacts);assert.equal(shot.mode,'result');
 await capture('landed');
 await page.locator('#next').click();const after=await state();assert.ok(after.round.strokes>0);
 await page.reload();await page.waitForFunction(()=>window.readGame);
 assert.deepEqual((await state()).round.scores,after.round.scores);
 assert.equal((await state()).round.strokes,after.round.strokes);
 await capture('fairway');
}
try{
 for(const check of [football,golf]){
  try{await check();}catch(e){console.error(e);errors.push(e.message);await capture(check.name+'Error');}
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
