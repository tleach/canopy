// Confirm a complete copy with the service worker that controls this page.
let run=0;
function limit(promise){
 let timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Timed out')),20000)});
 return Promise.race([promise,deadline]).finally(()=>clearTimeout(timer));
}
function statusOf(worker){
 return new Promise((resolve,reject)=>{
  const {port1,port2}=new MessageChannel();
  port1.onmessage=e=>{port1.close();resolve(e.data)};
  port1.onmessageerror=()=>{port1.close();reject(new Error('Status unavailable'))};
  worker.postMessage('canopy-status',[port2]);
 });
}
function when(target,name,condition){
 return new Promise(resolve=>{
  function check(){
   if(!condition())return;
   target.removeEventListener(name,check);
   resolve();
  }
  target.addEventListener(name,check);
  check();
 });
}
async function watchUpdate(){
 const sw=navigator.serviceWorker;
 const registration=await sw.register('./sw.js',{updateViaCache:'none'});
 // update() can resolve before installation and activation have finished.
 if(!registration.installing&&!registration.waiting)await registration.update();
 const next=registration.installing||registration.waiting||registration.active;
 if(!next)throw new Error('No worker');
 await when(next,'statechange',()=>['activated','redundant'].includes(next.state));
 if(next.state!=='activated')throw new Error('Incomplete update');
 await when(sw,'controllerchange',()=>sw.controller===next);
 const info=await statusOf(next);
 if(!info?.ready||!Number.isInteger(info.build))throw new Error('Incomplete cache');
 return info.build;
}
export function checkForUpdate(){
 return limit(watchUpdate());
}
export async function checkOffline(report){
 const id=++run;
 const send=(msg,ok=false)=>{if(run===id)report(msg,ok)};
 if(!isSecureContext||!('serviceWorker' in navigator)){
  send('Offline storage unavailable. Open the full HTTPS site in Safari.');return;
 }
 send('Checking offline access…');
 const sw=navigator.serviceWorker;
 async function verify(){
  if(!sw.controller){
   await sw.register('./sw.js',{updateViaCache:'none'});
   await sw.ready;
   await when(sw,'controllerchange',()=>!!sw.controller);
  }else{
   sw.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
  }
  return statusOf(sw.controller);
 }
 try{
  const verified=await limit(verify());
  if(verified?.ready)send('Ready offline',true);
  else send('Offline copy incomplete. Reconnect and reload the game.');
 }catch{send('Offline access unavailable. Open the full site in Safari while online and check again.')}
}
