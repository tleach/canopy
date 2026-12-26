import {add,kinds,places,restore,sprig} from './flowers-engine.js';

const $=id=>document.getElementById(id);
const key='canopy.flowers.v1';
const photo=Object.fromEntries(kinds.map(kind=>[kind,$(kind).querySelector('img').getAttribute('src')]));
let bouquet=[], saved=true, completedAt=-Infinity;
try{bouquet=restore(localStorage.getItem(key));}catch{saved=false;}

function draw(newest=false){
 const full=bouquet.length===places.length;
 $('stems').innerHTML=bouquet.map((_,i)=>sprig(i)).join('');
 $('heads').innerHTML=bouquet.map((name,i)=>{
  const {x,y,w,tilt}=places[i];
  const fresh=newest&&i===bouquet.length-1;
  return '<img src="'+photo[name]+'" alt="" class="'+(fresh?'open':'')+'" style="left:'+x/10+'%;top:'+y/10+'%;width:'+w/10+'%;--angle:'+tilt+'deg">';
 }).join('');
 const description=bouquet.length?'Blue vase with '+bouquet.join(', '):'A blue vase with green leaves';
 $('heads').setAttribute('aria-label',description);
 $('prompt').textContent=full?'Your bouquet':'Tap a flower';
 $('choices').hidden=full;
 $('finished').hidden=!full;
 $('arrange').hidden=full;
}

function change(next){
 if(next===bouquet)return;
 bouquet=next;
 try{localStorage.setItem(key,JSON.stringify(bouquet));saved=true;}catch{saved=false;}
 draw(true);
 const full=bouquet.length===places.length;
 $('feedback').textContent=(bouquet.length?bouquet.at(-1)+' added. ':'New vase. ')+
  (full?'Your bouquet is complete.':'Tap a flower.')+(saved?'':' Changes may be lost when you leave.');
 if(bouquet.length)globalThis.canopySound?.play(full?'win':'move',bouquet.length-1);
 if(full)completedAt=performance.now();
 if(full||!bouquet.length)$('prompt').focus({preventScroll:true});
}
for(const kind of kinds)$(kind).onclick=()=>change(add(bouquet,kind));
// The whole picture also works as one target. Repeated taps alone can
// complete the bouquet without having to reach a particular flower.
$('arrange').onclick=()=>change(add(bouquet,kinds[bouquet.length%kinds.length]));
$('again').onclick=e=>{
 // Ignore the second half of a double tap as the choices change.
 if(e.detail&&performance.now()-completedAt<700)return;
 if(bouquet.length===places.length)change([]);
};
draw();
