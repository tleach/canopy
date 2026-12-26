// Streams are stored tail first. Rows may extend beyond the board width.
function step(cell,delta,n,h=n){
 const next=cell+delta;
 return next<0||next>=n*h||Math.abs(next%n-cell%n)>1 ? -1 : next;
}
export function ray(path,n,h=n){
 const head=path.at(-1),d=head-path.at(-2),ahead=[];
 for(let i=step(head,d,n,h);i!==-1;i=step(i,d,n,h))ahead.push(i);
 return ahead;
}

// Index both floors separately. Cells on the upper floor stay solid to
// outside arrows even when part of that floor has already been cleared.
const maps=new WeakMap(),snapshots=new WeakMap();
function index(board){
 if(maps.has(board))return maps.get(board);
 const {n,h=n,paths,layers=[],pipes=[]}=board;
 const grid=()=>new Int16Array(n*h).fill(-1);
 const lower=grid(),upper=grid(),patch=grid(),tube=grid();
 const top=new Int16Array(paths.length).fill(-1),under=top.slice();
 layers.forEach((l,k)=>{
  for(let r=l.y;r<l.y+l.h;r++)patch.fill(k,r*n+l.x,r*n+l.x+l.w);
  for(const id of l.top)top[id]=k;
  for(const id of l.under)under[id]=k;
 });
 paths.forEach((p,i)=>{for(const c of p)(top[i]>=0?upper:lower)[c]=i;});
 pipes.forEach(({cells},k)=>{for(const c of cells)tube[c]=k;});
 const map={lower,upper,patch,tube,top,under};
 maps.set(board,map);
 return map;
}

function trace(board,state,id){
 const {n,h=n,paths,pipes=[]}=board,stream=paths[id];
 const {patch,upper,lower,tube,top,under}=index(board);
 const cells=[],through=[];
 const stop=obstacle=>({cells,through,obstacle});
 if(!stream||state.removed[id]||state.covered[under[id]])return stop({hidden:true,cell:stream?.at(-1)});
 let d=stream.at(-1)-stream.at(-2);
 let c=step(stream.at(-1),d,n,h);
 while(c!==-1){
  const k=patch[c],covered=state.covered[k];
  if(covered&&top[id]!==k)return stop({layer:k,cell:c});
  const by=covered?upper[c]:lower[c];
  if(by>=0&&!state.removed[by])return stop({by,cell:c});
  const p=tube[c];
  if(!covered&&state.uses[p]){
   const link=pipes[p].cells;
   if(through.includes(p))return stop({pipe:p,cell:c});
   if(c===link[0]&&link[1]-c===d)cells.push(...link);
   else if(c===link.at(-1)&&link.at(-2)-c===d){
    for(let i=link.length-1;i>=0;i--)cells.push(link[i]);
   }else return stop({pipe:p,cell:c});
   through.push(p);
   c=cells.at(-1);
   d=c-cells.at(-2);
  }else cells.push(c);
  c=step(c,d,n,h);
 }
 return stop(null);
}
function advance(board,state,id,through){
 state.removed[id]=1;
 for(const p of through)state.uses[p]--;
 const k=index(board).top[id];
 if(k>=0&&--state.remaining[k]===0)state.covered[k]=false;
}
// All changing geometry is derived from the same ordered move list, so
// undo, reload and offline play cannot leave a pipe or a layer out of sync.
function snapshot(board,gone){
 const old=snapshots.get(gone);
 if(old?.board===board&&old.ids.length===gone.length&&old.ids.every((id,i)=>gone[i]===id))return old;
 const {layers=[],pipes=[]}=board;
 const state={board,ids:gone.slice(),removed:new Uint8Array(board.paths.length),uses:pipes.map(p=>p.uses),
  remaining:layers.map(l=>l.top.length),covered:layers.map(()=>true)};
 for(const id of gone)advance(board,state,id,pipes.length?trace(board,state,id).through:[]);
 snapshots.set(gone,state);
 return state;
}
export function counts(board,gone){return snapshot(board,gone).uses.slice();}
export function visible(board,gone){
 const {removed,covered,uses}=snapshot(board,gone),{under,patch}=index(board);
 return {arrows:board.paths.map((_,i)=>!removed[i]&&!covered[under[i]]),
  layers:covered.slice(),pipes:(board.pipes||[]).map((p,i)=>covered[patch[p.cells[0]]]?0:uses[i])};
}
export function route(board,gone,id){return trace(board,snapshot(board,gone),id);}
export function block(board,gone,id){
 if(!board.paths[id]||gone.includes(id))return null;
 return route(board,gone,id).obstacle;
}
export function hint(board,gone){
 const state=snapshot(board,gone);
 return board.paths.findIndex((_,i)=>!state.removed[i]&&!trace(board,state,i).obstacle);
}
export function release(board,gone,id){
 if(!Number.isInteger(id)||!board.paths[id])return null;
 const state=snapshot(board,gone),move=trace(board,state,id);
 if(move.obstacle)return null;
 const next=[...gone,id],copy={board,ids:next.slice(),removed:state.removed.slice(),uses:state.uses.slice(),
  remaining:state.remaining.slice(),covered:state.covered.slice()};
 advance(board,copy,id,move.through);
 snapshots.set(next,copy);
 return next;
}
// Layout 1 lets existing players finish their current maze with exactly
// the same cell positions, arrow IDs, time and strikes as before.
function original(level){
 let seed=Math.imul(level,0xb5297a4d);
 const draw=k=>Math.floor((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296*k);
 const n=level<3?6:level<6?7:level<10?8:level<15?9:9+draw(2);
 const cells=Array.from({length:n*n},(_,i)=>i),dirs=[1,-1,n,-n];
 // Lay paths in reverse escape order. A new path may close older lanes,
 // but its own lane must be clear when it lands. The tail cannot loop
 // around in front of its own tip. No move can invalidate a remaining exit.
 function build(){
  const paths=[],used=new Set(),open=[];
  while(used.size<n*n){
   const choices=[];
   for(const tip of cells){
    if(used.has(tip))continue;
    for(const dir of dirs){
     const prev=step(tip,-dir,n);
     if(prev===-1||used.has(prev))continue;
     const ahead=ray([prev,tip],n);
     if(ahead.some(i=>used.has(i)))continue;
     choices.push({tip,prev,ahead});
    }
   }
   if(!choices.length)break;
   let best=-Infinity,winner;
   for(let j=0;j<20;j++){
    const {tip,prev,ahead}=choices[draw(choices.length)];
    const path=[prev,tip];
    const maxLength=3+draw(level<3?3:level<9?5:7);
    while(path.length<maxLength){
     const opts=dirs.map(d=>step(path[0],d,n)).filter(i=>i!==-1&&!used.has(i)&&!ahead.includes(i)&&!path.includes(i));
     if(!opts.length)break;
     path.unshift(opts[draw(opts.length)]);
    }
    const blocked=open.filter(line=>line.some(i=>path.includes(i)));
    const bends=path.slice(2).filter((cell,k)=>cell-path[k+1]!==path[k+1]-path[k]).length;
    const score=blocked.length*11+Math.min(3,ahead.length)*1.75+Math.min(bends,2)*1.8+
      Math.min(4,path.length)+draw(7);
    if(score>best){best=score;winner={path,ahead,blocked};}
   }
   const {path,ahead,blocked}=winner;
   paths.push(path);
   path.forEach(i=>used.add(i));
   for(const line of blocked)open.splice(open.indexOf(line),1);
   open.push(ahead);
  }
  return {paths,quality:used.size-3*open.length-2*paths.filter(path=>path.length===2).length};
 }
 let best=build();
 for(let i=1;i<5;i++){
  const other=build();
  if(other.quality>best.quality)best=other;
 }
 return {n,paths:best.paths};
}

// Lay a new maze by peeling one arrow at a time from a solid square.
// Its tip must be exposed to an edge and the cell behind it must be free
// for the shaft. Peeling can only open more lanes. This also lets us grow
// tails into cells left over at the end without closing any solution lane.
function classic(level,layout){
 if(!Number.isSafeInteger(level)||level<1)throw RangeError('Level must be positive');
 if(layout===1)return original(level);
 // One more arrow per level, keeping about five cells per arrow. Bound the
 // working set on a phone even if a player keeps going for thousands of levels.
 const count=Math.min(176,level+6);
 const n=Math.min(28,Math.ceil(Math.sqrt(5.5*count-5)));
 let seed=(Math.imul(level,0xb5297a4d)^Math.imul(Math.floor(level/4294967296),0x6d2b79f5))>>>0;
 const draw=k=>Math.floor((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296*k);
 const dirs=[1,-1,n,-n],edges=[];
 for(let i=0;i<n;i++)edges.push([i,n],[n*(n-1)+i,-n],[i*n,1],[i*n+n-1,-1]);
 const neighbours=Array.from({length:n*n},(_,i)=>dirs.map(d=>step(i,d,n)).filter(c=>c!==-1));
 function build(fill){
  const taken=new Uint8Array(n*n),paths=[];
  const length=fill*n*n/count;
  let open=0;
  const starts=level<=3?4:3+Math.floor(count/48);
  function extend(path){
   const tail=path.at(-1),options=neighbours[tail].filter(c=>!taken[c]);
   if(!options.length)return false;
   // Work along the boundary first to avoid leaving isolated cells.
   let best=-1,choice;
   for(const c of options){
    let score=draw(7);
    for(const adj of neighbours[c])score+=taken[adj]*3;
    if(score>best){best=score;choice=c;}
   }
   taken[choice]=1;path.push(choice);return true;
  }
  while(paths.length<count){
   let best=-Infinity,tip,second,depth;
   for(const [start,dir] of edges){
    if(!fill&&Math.abs(dir)!==1)continue;
    let head=start,d=0;
    while(d<n&&taken[head]){head+=dir;d++;}
    if(d>=n-1||taken[head+dir])continue;
    // Prefer lanes through earlier arrows, with some independent starts.
    if(fill&&d===0&&open>=starts)continue;
    const score=draw(24)+(open<starts&&!d?32:Math.min(d,6));
    if(score>best){best=score;tip=head;second=head+dir;depth=d;}
   }
   if(tip===undefined)return null;
   if(!depth)open++;
   const path=[tip,second];
   taken[tip]=taken[second]=1;
   const limit=fill?Math.max(2,Math.floor(length+draw(5)-2+draw(100)/100)):2;
   while(path.length<limit&&extend(path)){}
   paths.push(path);
  }
  // Fill the remaining space from the last arrow back towards the first.
  paths.reverse();
  for(const path of paths){
   while(path.length<12&&extend(path)){}
   path.reverse();
  }
  let quality=-open*4;
  for(const path of paths)quality+=path.length-(path.length===2?2:0);
  return {paths,quality};
 }
 let best;
 let found=0;
 for(const fill of [.84,.8,.78,.76,.82,.75,.73,.77,.7,.74,.68,.64]){
  const trial=build(fill);
  if(!trial)continue;
  if(!best||trial.quality>best.quality)best=trial;
  if(++found===3)break;
 }
 // Last resort: peel horizontal pairs from either end of each row. This
 // always supplies n × floor(n/2) pairs before we grow the winding tails.
 if(!best)best=build(0);
 return {n,paths:best.paths};
}

// Layout 3. Generate an escape order first, then reverse it for play.
// Every region is peeled from the outside in. Its seeded paths empty the
// pipes before we need the cells occupied by their walls.
function layered(level){
 const count=Math.min(176,level+6),n=Math.min(28,Math.ceil(Math.sqrt(5.5*count-5)));
 const h=n+Math.min(4,Math.floor((n-10)/4));
 let seed=(Math.imul(level,0xb5297a4d)^Math.imul(Math.floor(level/4294967296),0x6d2b79f5))>>>0;
 const draw=k=>Math.floor((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296*k);
 const pipes=[],layers=[],paths=[],flip=draw(2),invert=draw(2);
 const cell=(x,y)=>(invert?h-1-y:y)*n+(flip?n-1-x:x);
 const corners=level<40?0:level<65?1:2;
 const w=Math.min(Math.floor(n*.41),n-10),height=Math.floor(h*.4);
 const inPatch=new Uint8Array(n*h);
 const dirs=[-1,1,-n,n];
 const neighbours=Array.from({length:n*h},(_,i)=>dirs.map(d=>step(i,d,n,h)).filter(c=>c!==-1));
 const points=(a,b)=>Array.from({length:b-a+1},(_,i)=>i+a);
 const main={area:points(0,n*h-1),fixed:[],pipes:[],target:count};
 const sections=[];
 for(let k=0;k<corners;k++){
  const at=(x,y)=>k?cell(y,h-1-x):cell(n-1-y,x);
  // Local axes point into the board from the outside corner.
  const region=points(0,w-1).flatMap(y=>points(0,height-1).map(x=>at(x,y)));
  for(const c of region)inPatch[c]=1;
  const first=Math.min(...region);
  const layer={x:first%n,y:Math.floor(first/n),w,h:height,pipes:[],top:[],under:[]};
  const number=Math.round(region.length/6);
  main.target-=number;
  const top={area:region,target:number,fixed:[],pipes:[],ids:layer.top};
  const under={area:region,target:Math.max(3,Math.floor(region.length/7)),fixed:[],pipes:layer.pipes,ids:layer.under};
  layers.push(layer);sections.push(under,top);
  elbow(under,at,height,w);
 }
 main.area=main.area.filter(c=>!inPatch[c]);
 function pipe(section,cells,uses){
  section.pipes.push(pipes.length);
  pipes.push({cells,uses});
 }
 function segment(section,line,parts=1){
  for(let i=parts-1;i>=0;i--)
   section.fixed.push(line.slice(Math.floor(line.length*i/parts),Math.floor(line.length*(i+1)/parts)));
 }
 // A single bend sends arrows along the edge. The first one is deliberately
 // exposed, so the player can try the new rule before facing linked bends.
 function elbow(section,at,width,rows){
  const u=Math.min(width-2,3+draw(3)),uses=rows<7?1:2;
  pipe(section,[at(u,1),...points(0,u).reverse().map(x=>at(x,0))],uses);
  segment(section,points(2,Math.min(rows-1,uses*3+1)).reverse().map(y=>at(u,y)),uses);
 }
 function pair(at,opposite){
  const right=n-w-1-draw(2),a=Math.max(2,Math.floor(right*.3)),b=a+1+Math.max(2,Math.floor(right*.27));
  const drop=Math.max(2,Math.floor(h*.16)),feed=Math.min(3,Math.floor((h-drop-1)/5));
  const extra=Math.min(2,Math.floor((b-a-1)/2));
  pipe(main,[...points(0,a).reverse().map(x=>at(x,0)),...points(1,drop).map(y=>at(0,y))],feed+extra);
  pipe(main,[...points(0,drop).reverse().map(y=>at(right,y)),...points(b,right-1).reverse().map(x=>at(x,0))],feed);
  // The receiving lane runs down the outer edge, up to the shaded corner.
  const end=corners>(opposite?0:1)?h-height:h;
  const lane=points(drop+1,end-1).map(y=>at(0,y));
  segment(main,lane,Math.max(1,Math.floor(lane.length/5)));
  segment(main,points(a+1,b-1).reverse().map(x=>at(x,0)),extra);
  segment(main,points(drop+1,drop+feed*3).reverse().map(y=>at(right,y)),feed);
 }
 if(level<24)elbow(main,cell,n,h);
 else pair(cell,false);
 if(level>=85)pair((x,y)=>cell(n-1-x,h-1-y),true);

 function carve(section){
  const {area,fixed,target}=section,mainBoard=section===main;
  const allowed=new Uint8Array(n*h);
  for(const c of area)allowed[c]=1;
  const edges=[];
  for(const c of area){
   const x=c%n,y=Math.floor(c/n);
   if(x===0)edges.push([c,1]);
   if(x===n-1)edges.push([c,-1]);
   if(y===0)edges.push([c,n]);
   if(y===h-1)edges.push([c,-n]);
  }
  // With the smaller decks lifted the main board can also exit across them.
  if(mainBoard)for(const c of area){
   for(const d of dirs)if(inPatch[step(c,d,n,h)])edges.push([c,-d]);
  }
  const starts=mainBoard?3+Math.floor(count/45):2;
  const empty=allowed.slice();
  for(const i of section.pipes)for(const c of pipes[i].cells)empty[c]=0;
  for(const line of fixed)for(const c of line)empty[c]=0;
  const len=empty.reduce((v,k)=>v+k,0)/Math.max(1,target-fixed.length);
  function trial(fill){
   const free=empty.slice(),order=[];
   let exits=0;
   function grow(p,limit){
    while(p.length<limit){
     let next=-1,best=-1;
     for(const c of neighbours[p.at(-1)])if(free[c]){
      let score=draw(9);
      for(const q of neighbours[c])if(!free[q])score+=3;
      if(score>best){next=c;best=score;}
     }
     if(next<0)break;
     free[next]=0;p.push(next);
    }
   }
   while(order.length+fixed.length<target){
    let best=-Infinity,tip,second,opening;
    for(const [start,d] of edges){
     let c=start,depth=0;
     while(c!==-1&&allowed[c]&&!free[c]){c=step(c,d,n,h);depth++;}
     if(c===-1||!free[c]||!free[step(c,d,n,h)])continue;
     const score=draw(26)+(depth?Math.min(depth,6):exits<starts?25:-50);
     if(score>best){best=score;tip=c;second=c+d;opening=!depth;}
    }
    if(tip===undefined)return null;
    if(opening)exits++;
    const p=[tip,second];
    free[tip]=free[second]=0;
    grow(p,Math.max(2,Math.floor(len*fill+draw(5)-2+draw(100)/100)));
    order.push(p);
   }
   const result=order.reverse();
   for(const p of result){grow(p,13);p.reverse();}
   // The prearranged arrows may also pick up adjacent spare cells at the tail.
   for(const f of fixed.slice().reverse()){
    const p=f.slice().reverse();grow(p,10);result.push(p.reverse());
   }
   const score=result.reduce((a,p)=>a+p.length-(p.length===2?1:0),0)-exits;
   return {result,score};
  }
  let best,found=0;
  for(const fill of [.82,.78,.85,.75,.73,.68,.66,.6,.54,.42,.3,.2,0]){
   const candidate=trial(fill);
   if(candidate&&(!best||best.score<candidate.score))best=candidate;
   if(candidate&&++found===3)break;
  }
  if(!best)throw Error('Insufficient lanes at level '+level);
  for(const p of best.result){
   section.ids?.push(paths.length);
   paths.push(p);
  }
 }
 carve(main);
 for(const section of sections)carve(section);
 return {n,h,paths,layers,pipes,level};
}

export function puzzle(level,layout=3){
 if(!Number.isSafeInteger(level)||level<1)throw RangeError('Level must be positive');
 if(layout<3||level<10)return classic(level,layout);
 return layered(level);
}

export function budget(board,mode='rush'){
 const sprint=mode==='rush';
 if(!board.level)return 1000*(sprint?14+board.paths.length*2:20+board.paths.length*3);
 // Generous early clocks ease into quicker play. Include every hidden arrow.
 const speed=Math.min(1,(board.level-10)/99);
 return 1000*Math.ceil((sprint?14:20)+board.paths.length*(sprint?2-1.14*speed:3-1.25*speed));
}
export function valid(state,mode='rush'){
 if(!Number.isSafeInteger(state?.level)||state.level<1||state.level>=Number.MAX_SAFE_INTEGER||
    !Array.isArray(state.gone)||!Number.isFinite(state.left)||state.left<0)return false;
 if(state.layout!==undefined&&state.layout!==1&&state.layout!==2&&state.layout!==3)return false;
 const board=puzzle(state.level,state.layout);
 if(state.left>budget(board,mode)||state.gone.length>board.paths.length)return false;
 if(state.strikes!==undefined&&(!Number.isInteger(state.strikes)||state.strikes<0||state.strikes>3))return false;
 if(state.charges!==undefined&&(!Number.isInteger(state.charges)||state.charges<0||state.charges>3))return false;
 if(state.freezeLeft!==undefined&&(!Number.isFinite(state.freezeLeft)||state.freezeLeft<0||state.freezeLeft>10000))return false;
 if(state.misses!==undefined&&(!Array.isArray(state.misses)||state.misses.length>(state.strikes||0)||
    state.misses.some(id=>!Number.isInteger(id)||!board.paths[id])))return false;
 if(state.gone.length===board.paths.length&&state.strikes===3)return false;
 let gone=[];
 for(const id of state.gone){
  gone=release(board,gone,id);
  if(!gone)return false;
 }
 return true;
}
