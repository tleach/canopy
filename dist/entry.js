// Register on direct links too, without downloading this game until requested.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
}
const game = document.body.dataset.game;
if (game) try { localStorage.setItem('canopy.lastPlayed', game); } catch {}
