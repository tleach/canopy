import {checkForUpdate} from './offline.js';

// Direct game launches can install a new version too. Never interrupt a round.
// Only the library decides when to switch the visible page.
function update(){
 if(!document.hidden && navigator.onLine!==false && 'serviceWorker' in navigator)
  checkForUpdate().catch(()=>{});
}
window.addEventListener('online',update);
document.addEventListener('visibilitychange',update);
window.addEventListener('pageshow',event=>{if(event.persisted)update();});
update();
const game=document.body.dataset.game;
if(game)try{localStorage.setItem('canopy.lastPlayed',game);}catch{}
