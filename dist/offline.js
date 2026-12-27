// Confirm a complete copy with the service worker that controls this page.
let run=0;
function limit(promise){
 let timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Timed out')),20000)});
 return Promise.race([promise,deadline]).finally(()=>clearTimeout(timer));
}
function statusOf(worker,command='canopy-status'){
 return new Promise((resolve,reject)=>{
  const {port1,port2}=new MessageChannel();
  port1.onmessage=e=>{port1.close();resolve(e.data)};
  port1.onmessageerror=()=>{port1.close();reject(new Error('Status unavailable'))};
  worker.postMessage(command,[port2]);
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
// The startup check, status refresh and Settings can run at the same time.
// Share registration and installation without making play wait on the network.
let registrationTask,updateTask;
function register(){
 if(!registrationTask){
  registrationTask=navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
   .finally(()=>{registrationTask=null;});
 }
 return registrationTask;
}
async function watchUpdate(){
 const sw=navigator.serviceWorker;
 const registration=await register();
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
 if(!updateTask)updateTask=limit(watchUpdate()).finally(()=>{updateTask=null;});
 return updateTask;
}

async function controller(){
 if(!isSecureContext||!('serviceWorker' in navigator))throw Error('Offline storage unavailable');
 const sw=navigator.serviceWorker;
 if(!sw.controller){
  await register();
  await sw.ready;
  await when(sw,'controllerchange',()=>!!sw.controller);
 }
 return sw.controller;
}

export function libraryStatus(){
 return limit(controller().then(worker=>statusOf(worker)));
}
export function changeOffline(id,remove){
 const type=remove?'canopy-remove':'canopy-save';
 if(!remove)navigator.storage?.persist?.().catch(()=>{});
 return limit(controller().then(worker=>statusOf(worker,{type,id})));
}

export async function checkOffline(report,game){
 const id=++run;
 const send=(msg,ok=false)=>{if(run===id)report(msg,ok)};
 send('Checking offline access…');
 try{
  const verified=await libraryStatus();
  if(verified?.ready&&verified.games?.includes(game))send('Ready offline',true);
  else if(verified?.ready)send('To play offline, save Solitaire in the Canopy library.');
  else send('Offline copy incomplete. Reconnect and reload the game.');
 }catch{send('Offline access unavailable. Open the full site in Safari while online and check again.')}
}
