import {add,groups,kinds,names,places,placement,complete,restore,sprig} from './flowers-engine.js';

const $=id=>document.getElementById(id);
const key='canopy.flowers.v1';
const photo=Object.fromEntries(kinds.map(kind=>[kind,$(kind).querySelector('img').getAttribute('src')]));
const label=name=>names[name]||name;
let bouquet=[], saved=true, completedAt=-Infinity, extending=false, group='garden';
try{bouquet=restore(localStorage.getItem(key));}catch{saved=false;}

function choose(next){
 group=next;
 for(const id of Object.keys(groups))$(id).setAttribute('aria-pressed',String(group===id));
 for(const name of kinds)$(name).hidden=!groups[group].includes(name);
 $('prompt').textContent=group==='foliage'?'Tap a stem':'Tap a flower';
}
function draw(newest=false){
 const full=bouquet.length>=complete&&!extending;
 $('stems').innerHTML=bouquet.map((kind,i)=>sprig(i,kind)).join('');
 $('heads').innerHTML=bouquet.map((name,i)=>{
  const {x,y,w,tilt}=placement(i,name);
  const fresh=newest&&i===bouquet.length-1;
  return '<img src="'+photo[name]+'" alt="" class="'+(fresh?'open':'')+'" style="left:'+x/10+'%;top:'+y/10+'%;width:'+w/10+'%;--angle:'+tilt+'deg">';
 }).join('');
 const description=bouquet.length?'Blue vase with '+bouquet.map(label).join(', '):'A blue vase with green leaves';
 $('heads').setAttribute('aria-label',description);
 if(full)$('prompt').textContent='Your bouquet';
 else choose(group);
 $('palette').hidden=$('choices').hidden=$('arrange').hidden=full;
 $('finished').hidden=!full;
 $('more').hidden=bouquet.length===places.length;
}
function change(next){
 if(next===bouquet)return;
 bouquet=next;
 extending=false;
 if(!bouquet.length)group='garden';
 try{localStorage.setItem(key,JSON.stringify(bouquet));saved=true;}catch{saved=false;}
 draw(true);
 const full=bouquet.length>=complete;
 $('feedback').textContent=(bouquet.length?label(bouquet.at(-1))+' added. ':'New vase. ')+
  (full?'Your bouquet is complete.':$('prompt').textContent+'.')+(saved?'':' Changes may be lost when you leave.');
 if(bouquet.length)globalThis.canopySound?.play(full?'win':'move',bouquet.length-1);
 if(full)completedAt=performance.now();
 if(full||!bouquet.length)$('prompt').focus({preventScroll:true});
}
function pick(kind){
 if(bouquet.length<complete||extending)change(add(bouquet,kind));
}
for(const id of Object.keys(groups))$(id).onclick=()=>choose(id);
for(const kind of kinds)$(kind).onclick=()=>pick(kind);
// One big target can make a whole mixed bouquet. Choosing a different
// tray also changes what grows on the next tap of the picture.
$('arrange').onclick=()=>{
 const order=group==='garden'?['rose','fern','hydrangea','daisy','peony','berries','bunny','pampas']:groups[group];
 pick(order[bouquet.length%order.length]);
};
for(const id of ['again','more'])$(id).onclick=e=>{
 if(e.detail&&performance.now()-completedAt<700)return;
 if(bouquet.length<complete)return;
 if(id==='again')change([]);
 else if(bouquet.length<places.length){
  extending=true;draw();$('prompt').focus({preventScroll:true});
 }
};
draw();
