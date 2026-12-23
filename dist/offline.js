// Require the page's actual controller to confirm a complete copy.
let run=0;
export async function checkOffline(report){
 const id=++run;
 const send=(msg,ok=false)=>{if(run===id)report(msg,ok)};
 if(!isSecureContext||!('serviceWorker' in navigator)){
  send('Offline storage unavailable. Open the full HTTPS site in Safari.');return;
 }
 send('Checking offline access…');
 const sw=navigator.serviceWorker;
 let timeout;
 async function verify(){
  if(!sw.controller){
   await sw.register('./sw.js',{updateViaCache:'none'});
   await sw.ready;
   if(!sw.controller)await new Promise(r=>sw.addEventListener('controllerchange',r,{once:true}));
  }else{
   sw.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
  }
  return new Promise((resolve,reject)=>{
   const {port1,port2}=new MessageChannel();
   port1.onmessage=e=>{port1.close();resolve(e.data?.ready===true)};
   port1.onmessageerror=reject;
   sw.controller.postMessage('canopy-status',[port2]);
  });
 }
 try{
  const verified=await Promise.race([verify(),new Promise((_,reject)=>{timeout=setTimeout(reject,20000)})]);
  if(verified)send('Ready offline',true);
  else send('Offline copy incomplete. Reconnect and reload the game.');
 }catch{send('Offline access unavailable. Open the full site in Safari while online and check again.')}
 finally{clearTimeout(timeout)}
}
