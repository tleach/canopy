// Run from the repository root with v29's dist/ contents in previous/.
// Use one origin, one fresh browser profile, and the real service worker.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {extname,join} from 'node:path';
import {chromium} from 'playwright-core';

const types={
 '.js':'text/javascript', '.css':'text/css', '.html':'text/html',
 '.webmanifest':'application/manifest+json', '.woff2':'font/woff2',
 '.webp':'image/webp', '.png':'image/png', '.svg':'image/svg+xml', '.txt':'text/plain'
};
const version=async dir=>Number((await readFile(join(dir,'sw.js'),'utf8')).match(/const build=(\d+);/)[1]);
const before=await version('previous'),after=await version('dist');
assert.equal(before,29);
assert.ok(after>before);
const spider=existsSync('dist/spider.html');
let release='previous';
const errors=[],missing=[];
const server=createServer(async(req,res)=>{
 const dir=release;
 const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
 try{
  if(!/^[a-zA-Z0-9._-]+$/.test(file)||!types[extname(file)])throw Error('Unknown file');
  const bytes=await readFile(join(dir,file));
  res.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-store','X-Release':dir});
  res.end(bytes);
 }catch{
  missing.push(dir+'/'+file);
  res.writeHead(404).end();
 }
});
function stop(){
 if(server.listening){server.close();server.closeAllConnections();}
}

let browser,context,page,base,stage='launch';
const games=['kickabout','golf','orchard'];
async function open(path='',offline=false){
 if(page)await page.close();
 page=await context.newPage();
 page.on('pageerror',err=>errors.push(String(err.stack||err)));
 const response=await page.goto(base+path);
 assert.equal(response.status(),200,path);
 assert.equal(response.headers()['x-release'],release,path);
 if(offline){
  assert.ok(response.fromServiceWorker(),path+' was not served by the worker');
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
 }
}
async function download(id){
 const button='#cards [data-save="'+id+'"]';
 await page.locator(button+':not(.saved)').click();
 await page.locator(button+'.saved:enabled').waitFor();
}
async function checkCopies(build,ids){
 const {status,packs}=await page.evaluate(async()=>{
  const status=await (await import(location.origin+'/offline.js')).libraryStatus();
  const packs={};
  for(const name of await caches.keys()){
   const cache=await caches.open(name);
   const headers=await Promise.all((await cache.keys()).map(async req=>
    (await cache.match(req)).headers.get('x-release')));
   packs[name]=[...new Set(headers)];
  }
  return {status,packs};
 });
 assert.equal(status.ready,true);
 assert.equal(status.build,build);
 assert.deepEqual(status.games.sort(),[...ids].sort());
 // The worker retains the server header on each cached response. Check
 // every asset, including shared dependencies, and reject stale packs.
 const shell='canopy-solitaire:'+base+':'+build;
 assert.deepEqual(packs,Object.fromEntries([shell,...ids.map(id=>shell+':'+id)].map(k=>[k,[release]])));
}
const progress=()=>page.evaluate(()=>['kickabout','golf'].map(id=>
 JSON.parse(localStorage.getItem('canopy.'+id+'.v1'))));

try{
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 base='http://127.0.0.1:'+server.address().port+'/';
 browser=await chromium.launch({
  executablePath:'/usr/bin/google-chrome',
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--no-sandbox']
 });
 context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1});
 context.setDefaultTimeout(45000);

 stage='v29 install and downloads';
 await open();
 await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
 await checkCopies(before,[]);
 for(const id of games)await download(id);
 await checkCopies(before,games);

 // Let the games create their own saves before leaving the old version.
 stage='v29 Market Day';
 await open('orchard.html');
 const orchard=await page.evaluate(async()=>{
  const {fresh}=await import('./orchard-trail.js');
  const g=Object.assign(fresh(10),{turns:7,left:3,score:1080,skill:true});
  localStorage.setItem('canopy.orchard.v1',JSON.stringify({mode:'harvest',games:{harvest:g}}));
  return g;
 });
 await page.reload();
 assert.match(await page.locator('#goals').textContent(),/Best 0/);
 stage='v29 Club match';
 await open('kickabout.html');
 await page.locator('#pause').click();
 await page.locator('#level1').click();
 await page.locator('#pause').click();
 await page.locator('#above').click();
 await page.keyboard.press('ArrowUp');
 await page.waitForFunction(()=>document.querySelector('#matchClock').textContent!=='3:00');
 await page.keyboard.press('p');
 await page.locator('#menu[open]').waitFor();

 stage='v29 golf swing';
 await open('golf.html');
 await page.waitForFunction(()=>document.querySelector('#lie').textContent.includes('Shot 1'));
 await page.keyboard.press('Space',{delay:375});
 const saves=await progress();
 const [match,round]=saves;
 assert.equal(match.level,1);
 assert.ok(match.remaining<180&&match.remaining>0);
 assert.equal(match.camera,'above');
 assert.ok(round.strokes>0);
 assert.ok(Number.isFinite(round.ball.z)&&round.ball.z<0);

 stage='automatic upgrade on reconnect';
 await open();
 // Finish any concurrent startup checks before changing the server.
 assert.equal(await page.evaluate(async()=> (await import(location.origin+'/offline.js')).checkForUpdate()),before);
 await context.setOffline(true);
 await page.locator('#notice').waitFor();
 release='dist';
 await Promise.all([
  page.waitForResponse(r=>r.url()===base+'library.js'&&
   r.fromServiceWorker()&&r.headers()['x-release']==='dist'),
  context.setOffline(false)
 ]);
 await page.waitForLoadState('load');
 await page.locator('#cards [data-save="golf"].saved').waitFor();
 await checkCopies(after,games);
 assert.deepEqual(await progress(),saves);

 if(spider){
  stage='fresh Spider download';
  await download('spider');
  games.push('spider');
  await checkCopies(after,games);
 }

 stage='offline library';
 await context.setOffline(true);
 stop();
 await open('#offline',true);
 await page.locator('#cards [data-save="golf"].saved').waitFor();
 assert.deepEqual((await page.locator('#cards [data-play]').evaluateAll(nodes=>
  nodes.map(n=>n.dataset.play))).sort(),[...games].sort());
 await checkCopies(after,games);

 stage='offline Market Day restart';
 await open('orchard.html',true);
 assert.match(await page.locator('#marketGoals').textContent(),/Score 1,200/);
 assert.match(await page.locator('#note').textContent(),/120 more points/);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('canopy.orchard.v1')).games.harvest),orchard);
 stage='offline Kickabout restart';
 await open('kickabout.html',true);
 await page.locator('#game[data-phase="ready"][data-view="above"]').waitFor();
 assert.equal(await page.locator('#levelName').textContent(),'Club');
 const seconds=Math.ceil(match.remaining-1e-8);
 assert.equal(await page.locator('#matchClock').textContent(),
  Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'));
 assert.deepEqual(await progress(),saves);
 await page.keyboard.press('ArrowUp');
 await page.locator('#game[data-phase="play"]').waitFor();

 stage='offline golf restart';
 await open('golf.html',true);
 assert.deepEqual((await progress())[1],round);
 assert.ok((await page.locator('#lie').textContent()).endsWith('Shot '+(round.strokes+1)));
 await page.keyboard.press('Space',{delay:240});
 assert.ok((await progress())[1].strokes>round.strokes);

 if(spider){
  stage='first Spider deal offline';
  await open('spider.html',true);
  await page.locator('#board .column .card.face').first().waitFor();
  assert.equal(await page.locator('#board .column').count(),10);
  assert.equal(await page.locator('#board .column .card').count(),54);
  await page.locator('#stock').click();
  await page.waitForFunction(()=>document.querySelectorAll('#board .column .card').length===64);
 }
 assert.deepEqual(errors,[]);
 console.log('Offline upgrade passed from v'+before+' to v'+after+' for '+games.join(', '));
}catch(err){
 console.error('Offline QA failed during '+stage,{url:page?.url(),missing,errors});
 throw err;
}finally{
 stop();
 await browser?.close();
}
