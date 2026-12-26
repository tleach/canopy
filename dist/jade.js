import {layouts,free,matches,removePair,deal,reshuffle,valid} from './jade-engine.js';

// Hand drawn faces keep the same shapes across platforms and font sets.
const red='#b31d32',blue='#16488b',green='#00664d',gold='#c58918',ink='#153e47';
const designs=[];
function face(label,art){
  designs.push({label,art:'<svg viewBox="0 0 60 74" aria-hidden="true">'+art+'</svg>'});
}
function circle(x,y,r,colour){
  return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+colour+'"/>';
}
function around(n,art,x=30,y=37){
  return Array.from({length:n},(_,i)=>'<g transform="translate('+x+' '+y+') rotate('+(360*i/n)+')">'+art+'</g>').join('');
}
const pips=[
  [[30,37,green]],
  [[30,20,green],[30,54,blue]],
  [[15,14,blue],[30,37,red],[45,60,green]],
  [[16,21,blue],[44,21,green],[16,53,green],[44,53,blue]],
  [[14,14,blue],[46,14,blue],[30,37,red],[14,60,blue],[46,60,blue]],
  [[16,13,green],[44,13,green],[16,37,red],[44,37,red],[16,61,red],[44,61,red]]
];
pips.forEach((dots,i)=>{
  const r=[25,15,12,12,11,11][i];
  const art=dots.map(([x,y,c])=>circle(x,y,r,c)+circle(x,y,r*.65,'#fff6d9')+circle(x,y,r*.46,i?c:red)).join('');
  face((i+1)+(i?' circles':' circle'),art+(i?'':around(12,circle(0,-20.4,2,gold))+circle(30,37,5,gold)));
});
pips.forEach((sticks,i)=>{
  const art=sticks.map(([x,y,c])=>{
    const scale=[2.5,1.4,1,1.3,1,1][i];
    return '<g transform="translate('+x+' '+y+') scale('+scale+')" fill="'+c+'">'+
      '<rect x="-5" y="-10" width="10" height="20" rx="2"/><path d="M-7-10H7V-7H-7ZM-7-2H7V1H-7ZM-7 7H7V10H-7Z"/>'+
      '<path stroke="#fff9cd" stroke-width="1.6" d="M-2-6V-3M-2 2V5"/></g>';
  }).join('');
  face((i+1)+' bamboo',art);
});
face('Plum blossom',around(5,'<path fill="'+red+'" d="M0 2C-6-4-19-20-4-27L0-24 4-27C19-20 6-4 0 2"/>')+
  circle(30,37,8,gold)+around(8,circle(0,10,1.8,'#ffec96')));
face('White dragon','<rect x="10" y="9" width="40" height="56" rx="3" stroke="'+blue+'" stroke-width="6" fill="none"/>'+
  '<path d="M9 29L25 8M9 45L36 8M23 66L52 29M34 66L52 45" stroke="'+blue+'" stroke-width="3"/>');
face('Red dragon','<path d="M8 21H52V47H8ZM30 6V68" stroke="'+red+'" stroke-width="7" stroke-linejoin="miter" fill="none"/>');
face('Sun coin',circle(30,37,26,gold)+circle(30,37,21,'#fae086')+
  '<path fill="'+gold+'" fill-rule="evenodd" d="M14 21H46V53H14ZM21 28V46H39V28Z"/><rect x="22" y="29" width="16" height="16" fill="'+ink+'"/>');
face('Jade leaves','<path stroke="'+green+'" stroke-width="4" d="M11 64Q21 27 46 12" fill="none"/>'+
  '<path fill="'+green+'" d="M21 39Q-2 19 24 6Q29 19 21 39M34 25Q36 9 57 9Q56 25 34 25M18 45Q39 23 54 37Q41 55 18 45M11 63Q18 47 43 58Q41 72 11 63"/>');
face('Lotus','<path fill="'+green+'" d="M3 53Q30 46 57 53Q31 75 3 53"/>'+
  '<path fill="'+red+'" d="M30 50Q1 44 3 21Q20 24 30 50Q40 24 57 21Q59 44 30 50"/>'+
  '<path fill="#d45765" d="M30 45Q10 25 30 5Q50 25 30 45"/>'+circle(30,40,5,gold));
face('Blue wave','<path d="M6 57Q45 57 43 31Q43 10 30 13T27 33Q10 24 13 40" fill="none" stroke="'+blue+'" stroke-width="7"/>'+
  '<path d="M4 48Q26 48 34 27M26 65Q51 56 54 34" stroke="'+green+'" stroke-width="5" fill="none"/>');
face('Butterfly',[1,-1].map(s=>'<g transform="translate(30 34) scale('+s+' 1)"><path fill="#713987" d="M0 7Q5-28 25-23Q32 0 9 5Q28 5 17 26Q8 31 0 7"/>'+
  '<path stroke="'+ink+'" fill="none" stroke-width="3" d="M0 13Q1-12 9-21"/>'+circle(16,-9,5,gold)+'</g>').join(''));
face('Crescent moon','<path fill="'+ink+'" d="M49 60C9 74-11 20 33 8Q5 42 49 60"/>'+
  around(6,'<path fill="'+gold+'" d="M-5 0L0-15L5 0Z"/>',41,27));
face('Blue iris',around(8,'<path fill="'+blue+'" d="M0 0Q-16-16 0-28Q16-16 0 0M-2-6L0-22L2-6Z" fill-rule="evenodd"/>')+circle(30,37,7,gold));

const $=id=>document.getElementById(id);
const table=$('board'),modal=$('modal'),key='canopy.jade.v1';
let level,layout,board,history,buttons=[],chosen=-1,clue=[],saved=true;
function start(difficulty){
  level=difficulty;layout=layouts[level];history=[];
  board=deal(layout).board;
  store();build();render();
}
function store(){
  try{
    localStorage.setItem(key,JSON.stringify({level,board,history}));
    saved=true;
  }catch{saved=false;}
}
function restore(){
  let data;
  try{data=JSON.parse(localStorage.getItem(key));}catch{}
  if(!Number.isInteger(data?.level)||!valid(data.board,layouts[data.level]))return start(0);
  level=data.level;layout=layouts[level];board=data.board;
  history=Array.isArray(data.history)?data.history.slice(-64).filter(b=>valid(b,layout)):[];
  build();render();
}
function build(){
  chosen=-1;clue=[];
  table.replaceChildren();
  const w=layout.width+.43,h=layout.height+.43;
  table.style.setProperty('--ratio',h*1.22/w);
  buttons=layout.tiles.map(({x,y,z},i)=>{
    const el=document.createElement('button');
    el.className='tile';
    el.style.cssText='left:'+100*(x+.1+z*.115)/w+'%;top:'+100*(y+.32-z*.115)/h+'%;width:'+98/w+'%;height:'+98/h+'%;z-index:'+(z+1);
    el.onclick=()=>choose(i);
    table.append(el);
    return el;
  });
}
function render(text=''){
  let count=0;
  buttons.forEach((el,i)=>{
    const id=board[i];
    el.hidden=id===-1;
    if(el.hidden)return;
    const available=free(board,layout,i),item=designs[id];
    const {x,y,z}=layout.tiles[i];
    count++;
    if(el.faceId!==id){el.innerHTML=item.art;el.faceId=id;}
    el.tabIndex=available?0:-1;
    el.setAttribute('aria-label',item.label+', row '+(y+1)+', column '+(x+1)+', layer '+(z+1)+(available?', free':', blocked')+(clue.includes(i)?', hint':''));
    el.setAttribute('aria-disabled',String(!available));
    el.setAttribute('aria-pressed',String(i===chosen));
    el.classList.toggle('hint',clue.includes(i));
  });
  const pairs=matches(board,layout);
  $('level').textContent=layout.name;
  $('remaining').textContent=count+' tiles left';
  $('undo').disabled=!history.length;
  $('hint').disabled=!pairs.length;
  $('shuffle').disabled=count===0||(count<=2&&pairs.length>0);
  const done=!count,stuck=!pairs.length&&!done;
  $('message').textContent=done?'Table cleared!':stuck?'No free pairs. Shuffle or undo.':
   text||(chosen>=0?'Find the matching bright tile.':'Tap two matching bright tiles.');
  if(!saved)$('message').textContent+=' Progress may not be saved.';
  if(done)show('Table cleared!',layout.name+' · '+layout.tiles.length/2+' pairs matched.',
    [['Play again',()=>start(level)],['Choose difficulty',newGame],['Back to Canopy',()=>location.assign('./')]]);
  if(stuck)show('No free pairs','Shuffle the remaining tiles for a fresh solution, or undo a move.',
    [['Shuffle',shuffle],...(history.length?[['Undo',undo]]:[]),['View table']]);
}
function commit(next,text){
  history.push(board);
  if(history.length>64)history.shift();
  board=next;chosen=-1;clue=[];
  store();render(text);
}
function choose(i){
  if(modal.open||board[i]<0)return;
  clue=[];
  if(!free(board,layout,i)){
    globalThis.canopySound?.play('error');
    const covered=layout.tiles[i].above.some(j=>board[j]>=0);
    render(covered?'Remove the tiles above this one first.':'Free the left or right side first.');
    return;
  }
  if(chosen===i){chosen=-1;render();return;}
  const next=removePair(board,layout,chosen,i);
  if(next){
    const focus=buttons[i]===document.activeElement;
    const pair=[buttons[i],buttons[chosen]];
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      for(const tile of pair){
        const copy=tile.cloneNode(true);
        copy.tabIndex=-1;
        copy.setAttribute('aria-hidden','true');
        copy.style.pointerEvents='none';
        copy.style.zIndex=5;
        table.append(copy);
        const remove=()=>copy.remove();
        const animation=copy.animate?.([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'translateY(-15%) scale(.65)'}],180);
        if(animation?.finished)animation.finished.then(remove,remove);else remove();
      }
    }
    globalThis.canopySound?.play(next.some(id=>id>=0)?'pair':'win');
    commit(next);
    if(focus&&!modal.open)buttons.find(b=>!b.hidden&&b.tabIndex===0)?.focus();
  }else{
    globalThis.canopySound?.play('tick');
    chosen=i;render();
  }
}
function undo(){
  if(!history.length)return;
  board=history.pop();chosen=-1;clue=[];
  store();render('Last move undone.');
}
function shuffle(){
  commit(reshuffle(board,layout).board,'Tiles shuffled. A solution is available.');
}
function show(title,text,actions){
  $('sheet').innerHTML='<h2 id="heading">'+title+'</h2><p>'+text+'</p>';
  actions.forEach(([label,action],i)=>{
    const button=document.createElement('button');
    if(!i)button.className='primary';
    button.textContent=label;
    button.onclick=()=>{modal.close();action?.();};
    $('sheet').append(button);
  });
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function newGame(){
  show('New deal','Choose a layout. Starting a new deal replaces this table.',
    [...layouts.map(({name,tiles},i)=>[name+' · '+tiles.length+' tiles',()=>start(i)]),['Cancel']]);
}
$('new').onclick=newGame;
$('help').onclick=()=>show('Jade Mahjong','Tap two identical free tiles to remove the pair. Clear the table to win.</p><p>Bright tiles are free. They have nothing on top and at least one open side, left or right. Dim tiles are blocked.</p><p>Tap the same tile to deselect it. Hint marks one available pair. Shuffle keeps the remaining tiles and makes the table solvable again.',[['Got it']]);
$('hint').onclick=()=>{
  const pairs=matches(board,layout);
  clue=pairs.find(pair=>pair.includes(chosen))||pairs[0]||[];
  chosen=-1;render(clue.length?'Match the two marked tiles.':'');
};
$('undo').onclick=undo;
$('shuffle').onclick=shuffle;
restore();
