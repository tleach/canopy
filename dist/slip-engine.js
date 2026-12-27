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
 const lower=grid(),upper=grid(),patch=grid(),tube=grid(),gate=grid();
 const top=new Int16Array(paths.length).fill(-1),under=top.slice();
 layers.forEach((l,k)=>{
  for(let r=l.y;r<l.y+l.h;r++)patch.fill(k,r*n+l.x,r*n+l.x+l.w);
  for(const id of l.top)top[id]=k;
  for(const id of l.under)under[id]=k;
 });
 paths.forEach((p,i)=>{for(const c of p)(top[i]>=0?upper:lower)[c]=i;});
 pipes.forEach(({cells},k)=>{for(const c of cells)tube[c]=k;});
 for(const [i,l] of (board.locks||[]).entries()){
  for(let y=l.y;y<l.y+l.h;y++)gate.fill(i,y*n+l.x,y*n+l.x+l.w);
 }
 const map={lower,upper,patch,tube,top,under,gate};
 maps.set(board,map);
 return map;
}

function trace(board,state,id){
 const {n,h=n,paths,pipes=[]}=board,stream=paths[id];
 const {patch,upper,lower,tube,top,under,gate}=index(board);
 const cells=[],through=[];
 const stop=obstacle=>({cells,through,obstacle});
 if(!stream||state.removed[id]||state.covered[under[id]])return stop({hidden:true,cell:stream?.at(-1)});
 const own=gate[stream.at(-1)];
 if(own>=0&&state.cleared<board.locks[own].need)return stop({lock:own,cell:stream.at(-1)});
 let d=stream.at(-1)-stream.at(-2);
 let c=step(stream.at(-1),d,n,h);
 while(c!==-1){
  if(gate[c]>=0&&state.cleared<board.locks[gate[c]].need)return stop({lock:gate[c],cell:c});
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
 state.cleared++;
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
 const state={board,ids:gone.slice(),cleared:0,removed:new Uint8Array(board.paths.length),uses:pipes.map(p=>p.uses),
  remaining:layers.map(l=>l.top.length),covered:layers.map(()=>true)};
 for(const id of gone)advance(board,state,id,pipes.length?trace(board,state,id).through:[]);
 snapshots.set(gone,state);
 return state;
}
export function counts(board,gone){return snapshot(board,gone).uses.slice();}
export function visible(board,gone){
 const {removed,covered,uses}=snapshot(board,gone),{under,patch}=index(board);
 return {arrows:board.paths.map((_,i)=>!removed[i]&&!covered[under[i]]),
  locks:(board.locks||[]).map(l=>Math.max(0,l.need-gone.length)),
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
 const next=[...gone,id],copy={board,ids:next.slice(),cleared:state.cleared,removed:state.removed.slice(),uses:state.uses.slice(),
  remaining:state.remaining.slice(),covered:state.covered.slice()};
 advance(board,copy,id,move.through);
 snapshots.set(next,copy);
 return next;
}
// A waiting arrow may still have another obstruction. Re-trace after each
// exit because a pipe, lock or layer may have changed for the next arrow.
export function waitingExits(board,gone,misses=[]){
 const exits=[];
 for(let i=0;i<misses.length;){
  const id=misses[i++];
  if(gone.includes(id))continue;
  const next=release(board,gone,id);
  if(!next)continue;
  exits.push({id,move:route(board,gone,id),gone:next});
  gone=next;
  i=0;
 }
 return exits;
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

// Layouts 3 and 4. Generate an escape order first, then reverse it for play.
// Keep the original random draws for unfinished layout 3 games.
// Every region is peeled from the outside in. Its seeded paths empty the
// pipes before we need the cells occupied by their walls.
function layered(level,modern){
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
  if(!modern)elbow(under,at,height,w);
  else{
   // A new deck may have a side exit or an arrow blocking the outlet.
   const turn=draw(2),loc=turn?(x,y)=>at(y,x):at;
   const width=turn?w:height,rows=turn?height:w;
   const x=2+draw(width-2),end=x>=3&&draw(2)?2:0;
   const uses=Math.min(1+draw(3),Math.floor((rows-2)/2));
   if(end)segment(under,[loc(1,0),loc(0,0)]);
   pipe(under,[loc(x,1),...points(end,x).reverse().map(i=>loc(i,0))],uses);
   segment(under,points(2,Math.min(rows-1,uses*3+1)).reverse().map(i=>loc(x,i)),uses);
  }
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
 // Work from each outlet back towards the incoming arrows. A clear
 // approach to every mouth is reserved before growing the rest of the maze.
 function network(at,width,depth,kind){
  const across=(x,y,end=0)=>points(end,x).reverse().map(i=>at(i,y));
  const down=(x,y,end)=>points(y,end).map(i=>at(x,i));
  function bend(x,y,start,last,uses){
   pipe(main,[...across(x,y,start).reverse(),...down(x,y+1,last)],uses);
  }
  // A transverse arrow can cut a queue in two. Its tail may reach a
  // different lane, so opening the pipe once needn't finish the job.
  function feed(x,y,uses,split=false){
   if(split&&uses>=2&&y+2*uses<depth){
    segment(main,down(x,y,y+1).reverse());
    segment(main,across(x,y+2),Math.max(1,Math.floor((x+1)/3)));
    y+=3;uses--;
   }
   segment(main,down(x,y,Math.min(depth-1,y+uses*(2+draw(2))-1)).reverse(),uses);
  }
  if(kind==='gated'){
   // Aim through a sector that first needs unlocking and then clearing.
   // The board can always make progress on the opposite side.
   const size=Math.min(6,width-5,depth-2),y=1+draw(Math.min(size-2,depth-6)),x=size+2+draw(width-size-3);
   addLock(points(0,size-1).flatMap(i=>across(size-1,i)));
   bend(x,y,size,y+1,2);
   feed(x,y+2,2);
   return;
  }
  if(kind==='single'||kind==='outlet'||kind==='split'){
   const x=3+draw(width-5),y=level===10?0:draw(3);
   const uses=level===10?1:kind==='split'?2:level<15?2:1+draw(3);
   const end=kind==='outlet'?2+draw(x-2):0;
   if(end)segment(main,across(end-1,y),Math.max(1,Math.floor(end/3)));
   bend(x,y,end,y+1,uses);
   feed(x,y+2,uses,kind==='split');
   return;
  }
  if(kind==='cross'||kind==='bridge'){
   // The side of the first pipe closes the second outlet until the
   // first queue has drained. A bridge adds a bend behind that outlet.
   const bridge=kind==='bridge',sealed=bridge&&level<65&&level%2===1;
   const a=sealed?4:2+draw(2),r=draw(2),b=a+3+draw(width-a-(bridge?6:4));
   const y=r+2+draw(2),first=1+draw(2),second=bridge?1:1+draw(2);
   bend(a,r,0,y,first);
   feed(a,y+1,first);
   if(sealed)addLock(points(y,y+3).flatMap(row=>across(a-1,row)));
   else segment(main,across(a-1,y));
   bend(b,y,a+1,y+1,second);
   if(bridge){
    const z=y+3;
    pipe(main,[at(b,y+2),at(b,z),at(b+1,z)],1);
    segment(main,across(width-1,z,b+2));
   }else feed(b,y+2,second);
   return;
  }
  // Staircases may have their own feeder between bends. On a switch,
  // the exit elbow expires first, sending later shots straight ahead.
  const triple=kind==='triple'||kind==='stages';
  const firstGap=kind==='relay'||kind==='stages'?2:kind==='queue'?4:0;
  const secondGap=kind==='stages'?2:0;
  const row=kind==='switch'?0:draw(2);
  const span=triple?width-4-secondGap:width-6;
  const x=2+draw(Math.min(span-1,6));
  const y=row+3+firstGap,z=x+3+secondGap;
  const capacity=triple?Math.floor((depth-y-2)/2):Math.floor((width-x-2)/2);
  const min=kind==='switch'?2:1;
  const uses=min+draw(Math.min(2,capacity-min+1));
  const middle=uses+secondGap/2;
  const start=x>3&&kind!=='switch'&&level>24?2+draw(x-2):0;
  if(start)segment(main,across(start-1,row),Math.floor(start/2));
  bend(x,row,start,row+1,kind==='switch'?1:middle+firstGap/2);
  if(firstGap)segment(main,down(x,row+2,y-2).reverse(),firstGap/2);
  pipe(main,[at(x,y-1),at(x,y),at(x+1,y)],middle);
  if(triple){
   if(secondGap)segment(main,across(z-2,y,x+2));
   bend(z,y,x+2+secondGap,y+1,uses);
   feed(z,y+2,uses,true);
  }else segment(main,across(Math.min(width-1,x+1+3*uses),y,x+2),uses);
 }
 function arrange(){
  const early=['single','single','outlet','split','outlet','cross','split','outlet','single','cross','split','separate','outlet','cross'];
  const patterns=['linked','cross','relay','separate','switch','queue','triple','cross','stages','separate','bridge','switch'];
  const index=level-24;
  const kind=level<24?early[level-10]:level===39?'bridge':level===40?'linked':
   patterns[(index+5*Math.floor(index/patterns.length))%patterns.length];
  const two=level>=85||kind==='separate';
  function group(opposite,type){
   const width=two?Math.floor(n/2):corners?n-w:n;
   const depth=corners>(opposite?0:1)?h-height:h;
   const place=(x,y)=>opposite?cell(n-1-x,h-1-y):cell(x,y);
   if((width>=10&&draw(2))||type==='gated'&&width<10)network((x,y)=>place(y,x),depth,width,type);
   else network(place,width,depth,type);
  }
  group(false,kind==='separate'?'split':kind);
  if(two){
   const secondary=['cross','relay','outlet','linked','switch','split'];
   const choice=level<85?'outlet':secondary[draw(secondary.length)];
   group(true,level>=27&&level%4===3?'gated':choice);
  }
 }
 const locks=[],locked=[];
 function addLock(area){
  const ids=[],target=Math.round(area.length/5.5);
  const first=Math.min(...area),x=first%n,y=Math.floor(first/n);
  const w=Math.max(...area)%n-x+1,h=area.length/w;
  area.forEach(c=>inPatch[c]=1);
  locks.push({x,y,w,h,ids,need:Infinity});
  locked.push({area,ids,target,pipes:[],fixed:[]});
  main.target-=target;
 }
 function reserveLock(){
  // Only use regions with their own edge exits. Keep them disjoint from
  // decks, pipe walls and all of the approaches reserved by network().
  const occupied=inPatch.slice();
  for(const c of [...main.fixed,...pipes.map(p=>p.cells)].flat())occupied[c]=1;
  const width=Math.min(8,Math.floor(n*.36)),depth=Math.min(8,Math.floor(h*.34));
  for(let size=Math.min(width,depth);size>=4;size--){
   const choices=[];
   for(const vertical of [false,true])for(const far of [false,true]){
    const w=vertical?size:size+draw(2),rows=vertical?size+draw(2):size;
    for(let offset=0;offset<=(vertical?h-rows:n-w);offset++){
     const x=vertical?(far?n-w:0):offset,y=vertical?offset:(far?h-rows:0);
     const area=points(y,y+rows-1).flatMap(r=>points(x,x+w-1).map(c=>r*n+c));
     if(area.some(c=>occupied[c]))continue;
     choices.push(area);
    }
   }
   if(!choices.length)continue;
   addLock(choices[draw(choices.length)]);
   return;
  }
 }
 if(modern){
  arrange();
  const useLock=level===18||level===39||level>=22&&level!==40&&level!==65&&level%(level<45?3:2)===1;
  if(useLock&&!locks.length)reserveLock();
  if(level>=57&&level%6===3)reserveLock();
  main.area=main.area.filter(c=>!inPatch[c]);
 }else{
  if(level<24)elbow(main,cell,n,h);
  else pair(cell,false);
  if(level>=85)pair((x,y)=>cell(n-1-x,h-1-y),true);
 }

 function carve(section){
  const {area,fixed,target}=section,mainBoard=section===main;
  const focused=modern&&level>=24;
  const allowed=new Uint8Array(n*h);
  for(const c of area)allowed[c]=1;
  const edges=[];
  const whole=mainBoard&&modern;
  for(const c of whole?points(0,n*h-1):area){
   const x=c%n,y=Math.floor(c/n);
   if(x===0)edges.push([c,1]);
   if(x===n-1)edges.push([c,-1]);
   if(y===0)edges.push([c,n]);
   if(y===h-1)edges.push([c,-n]);
  }
  // With the smaller decks lifted the main board can also exit across them.
  if(mainBoard&&!modern)for(const c of area){
   for(const d of dirs)if(inPatch[step(c,d,n,h)])edges.push([c,-d]);
  }
  // Reserve some starts for each teaching board. As more decks and
  // mechanisms appear they supply their own exits, so limit easy edge taps.
  const starts=!modern||level<20?(mainBoard?3+Math.floor(count/45):2):
   mainBoard&&level<40?2:1;
  const empty=allowed.slice();
  for(const i of section.pipes)for(const c of pipes[i].cells)empty[c]=0;
  for(const line of fixed)for(const c of line)empty[c]=0;
  const len=empty.reduce((v,k)=>v+k,0)/Math.max(1,target-fixed.length);
  function trial(fill){
   const free=empty.slice(),order=[];
   let exits=0;
   const opened=new Int16Array(n*h);
   function grow(p,limit,avoid){
    while(p.length<limit){
     let next=-1,best=-1;
     for(const c of neighbours[p.at(-1)])if(free[c]&&!avoid?.includes(c)){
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
     let c=start,depth=0,recent=0;
     while(c!==-1&&(whole||allowed[c])&&!free[c]){
      if(focused&&opened[c]>recent)recent=opened[c];
      c=step(c,d,n,h);depth++;
     }
     if(c===-1||!free[c]||!free[step(c,d,n,h)])continue;
     // Prefer routes opened by the last few removals. Otherwise one
     // cleared patch can expose a whole row of trivial exits at once.
     const bonus=focused&&recent?Math.max(0,17-3*(order.length-recent)):0;
     const edgeScore=exits<starts?(focused?55:25):(modern?-90:-50);
     const score=draw(26)+(depth?Math.min(depth,6)+bonus:edgeScore);
     if(score>best){best=score;tip=c;second=c+d;opening=!depth;}
    }
    if(tip===undefined)return null;
    if(opening)exits++;
    const p=[tip,second];
    free[tip]=free[second]=0;
    grow(p,Math.max(2,Math.floor(len*fill+draw(5)-2+draw(100)/100)));
    order.push(p);
    if(focused)for(const c of p)opened[c]=order.length;
   }
   const result=order.reverse();
   for(const p of result){grow(p,13);p.reverse();}
   // The prearranged arrows may also pick up adjacent spare cells at the tail.
   for(const f of fixed.slice().reverse()){
    if(f.length<2)throw Error('Short approach at level '+level);
    const p=f.slice().reverse();grow(p,10,modern?ray(f,n,h):null);result.push(p.reverse());
   }
   const penalty=focused&&!mainBoard?12:modern?5:1;
   const score=result.reduce((a,p)=>a+p.length-(p.length===2?1:0),0)-exits*penalty;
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
 for(const section of locked)carve(section);
 carve(main);
 for(const section of sections)carve(section);
 const board={n,h,paths,layers,pipes,level};
 if(!modern)return board;
 board.locks=locks;
 if(!locks.length)return board;

 // Prove a route to each gate with all later gates still closed. Only
 // count actual releases, including any turns through working pipes.
 // Leave a little slack if the chosen target would exhaust every option.
 const state=snapshot(board,[]),prefix=[];
 for(const [k,lock] of locks.entries()){
  const fraction=k ? .46+draw(12)/100 : locks.length>1 ? .16+draw(8)/100 : .26+draw(16)/100;
  const wanted=level===18?3:Math.min(99,Math.round(count*fraction));
  while(prefix.length<wanted){
   let id=paths.length-1,move;
   for(;id>=0;id--)if(!state.removed[id]){
    move=trace(board,state,id);
    if(!move.obstacle)break;
   }
   if(id<0)break;
   advance(board,state,id,move.through);
   prefix.push(id);
  }
  lock.need=Math.max(1,prefix.length-(prefix.length<wanted?1:0));
 }
 // Keep the guaranteed play order in descending IDs for verification.
 // Once open, each region can drain directly out of its own board edge.
 const inside=locked.reduce((a,l)=>a+l.ids.length,0);
 const order=[...points(inside,paths.length-1),...points(0,inside-1)].filter(i=>!state.removed[i]);
 order.push(...prefix.reverse());
 const idMap=[];
 order.forEach((id,i)=>idMap[id]=i);
 for(const section of [...sections,...locked]){
  const ids=section.ids;
  for(let i=0;i<ids.length;i++)ids[i]=idMap[ids[i]];
  ids.sort((a,b)=>a-b);
 }
 return {...board,paths:order.map(i=>paths[i])};
}

export function puzzle(level,layout=4){
 if(!Number.isSafeInteger(level)||level<1)throw RangeError('Level must be positive');
 if(layout<3||level<10)return classic(level,layout);
 return layered(level,layout===4);
}

export function budget(board,mode='rush'){
 const sprint=mode==='rush';
 if(!board.level)return 1000*(sprint?14+board.paths.length*2:20+board.paths.length*3);
 // Generous early clocks ease into quicker play. Include every hidden arrow.
 const speed=Math.min(1,(board.level-10)/99);
 // Keep the exact layout 3 budget when restoring older attempts.
 const ramp=board.locks?(sprint ? .53 : .94):(sprint?1.14:1.25);
 return 1000*Math.ceil((sprint?14:20)+board.paths.length*((sprint?2:3)-ramp*speed));
}
export function valid(state,mode='rush'){
 if(!Number.isSafeInteger(state?.level)||state.level<1||state.level>=Number.MAX_SAFE_INTEGER||
    !Array.isArray(state.gone)||!Number.isFinite(state.left)||state.left<0)return false;
 if(state.layout!==undefined&&![1,2,3,4].includes(state.layout))return false;
 const board=puzzle(state.level,state.layout);
 if(state.left>budget(board,mode)||state.gone.length>board.paths.length)return false;
 if(state.strikes!==undefined&&(!Number.isInteger(state.strikes)||state.strikes<0||state.strikes>3))return false;
 if(state.charges!==undefined&&(!Number.isInteger(state.charges)||state.charges<0||state.charges>3))return false;
 if(state.freezeLeft!==undefined&&(!Number.isFinite(state.freezeLeft)||state.freezeLeft<0||state.freezeLeft>10000))return false;
 if(state.misses!==undefined&&(!Array.isArray(state.misses)||state.misses.length>(state.strikes||0)||
    state.misses.some(id=>!Number.isInteger(id)||!board.paths[id])))return false;
 if(state.auto!==undefined&&(!Array.isArray(state.auto)||new Set(state.auto).size!==state.auto.length||
    state.auto.some(id=>!state.misses?.includes(id)||state.gone.indexOf(id)<1)))return false;
 if(state.gone.length===board.paths.length&&state.strikes===3)return false;
 let gone=[];
 for(const id of state.gone){
  gone=release(board,gone,id);
  if(!gone)return false;
 }
 return true;
}
