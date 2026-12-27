// The sockets lie on a circle. Two chords cross if and only if their four
// ends alternate around the rim, independent of screen size and orientation.
function between(x,a,b){return a<b?x>a&&x<b:x>b&&x<a}
function crosses([a,b],[c,d]){
 return a!==c&&a!==d&&b!==c&&b!==d&&between(a,c,d)!==between(b,c,d);
}
export function crossings(edges,pos){
 const lines=edges.map(([a,b])=>[pos[a],pos[b]]);
 let count=0;
 for(let i=1;i<lines.length;i++)for(let j=0;j<i;j++)if(crosses(lines[i],lines[j]))count++;
 return count;
}
export function valid(pos,puzzle){
 return Array.isArray(pos)&&pos.length===puzzle.start.length&&
  new Set(pos).size===pos.length&&Array.from(pos).every(i=>Number.isInteger(i)&&i>=0&&i<puzzle.slots);
}
// The SVG paints later ropes above earlier ones. A peg lifts all its strands
// together, so even the lowest one must clear every rope above it. A straight
// pull between two sockets crosses a taut rope iff they lie on opposite sides.
// Exclude ropes attached to the moving peg itself. This test is reversible.
export function barriers({edges},i){
 const bottom=edges.findIndex(e=>e.includes(i));
 return edges.filter((e,j)=>j>bottom&&!e.includes(i));
}
export function blocker(game,pos,from,to){
 return barriers(game,pos.indexOf(from)).find(([a,b])=>
  between(from,pos[a],pos[b])!==between(to,pos[a],pos[b]));
}
export function move(game,pos,from,to){
 const i=pos.indexOf(from);
 if(i<0||!Number.isInteger(to)||to<0||to>=game.slots||pos.includes(to)||blocker(game,pos,from,to))return null;
 const next=pos.slice();
 next[i]=to;
 return next;
}
function choices(game,pos){
 const holes=[];
 for(let s=0;s<game.slots;s++)if(!pos.includes(s))holes.push(s);
 const options=[];
 for(const from of pos)for(const to of holes){
  const next=move(game,pos,from,to);
  if(next)options.push({from,to,next,count:crossings(game.edges,next)});
 }
 return options;
}
export function puzzle(level){
 if(!Number.isSafeInteger(level)||level<1)throw new RangeError('Level must be a positive integer');
 if(level===1)return {slots:8,start:[1,5,3,7],edges:[[0,1],[2,3]],route:[[3,0]]};
 if(level===2)return {slots:10,start:[3,6,7,2,5,1],edges:[[2,3],[4,5],[0,1]],route:[[6,4],[5,0]]};
 let seed=Math.imul(level,0x9e3779b9)>>>0;
 const draw=k=>Math.floor(((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*k);
 function shuffle(arr){
  for(let i=arr.length-1;i>0;i--){
   const j=draw(i+1);
   [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
 }
 const n=level<4?6:level<7?7:level<10?8:level<14?9:level<18?10:9+draw(4);
 const slots=n+4;
 const edges=[];
 // First build an untied chain with occasional breaks, then lace the
 // interior with non-intersecting diagonals. Every peg holds a rope.
 for(let i=0;i<n-1;i++){
  if(i%2&&i<n-2&&draw(4)===0)continue;
  edges.push([i,i+1]);
 }
 const candidates=[];
 for(let i=0;i<n;i++)for(let j=i+2;j<n;j++)if(j-i<n-1)candidates.push([i,j]);
 let extras=level<4?0:level<8?1:level<12?2:2+draw(2);
 for(const line of shuffle(candidates)){
  if(!extras)break;
  if(edges.some(edge=>crosses(edge,line)))continue;
  if(line.some(i=>edges.filter(edge=>edge.includes(i)).length>=3))continue;
  edges.push(line);
  extras--;
 }

 // Scramble only by legal pulls from the untied order. Picking a random
 // permutation could tie a permanent knot under the new over/under rule.
 const target=Math.min(level,13)+draw(Math.min(7,Math.floor(level/3)));
 const game={slots,edges:shuffle(edges)};
 // A dense layer order can pin every peg in the solved position. In
 // that case put the ropes at peg 0 on top, and give it a gap between
 // pegs 2 and 3. Pulling it there always crosses the strand 2–3.
 let best=-Infinity;
 for(let trial=0;trial<3;trial++){
  const freeEnd=trial===2&&!game.start;
  if(freeEnd)edges.sort((a,b)=>Number(a.includes(0))-Number(b.includes(0)));
  const offset=draw(slots);
  let p=Array.from({length:n},(_,i)=>(offset+(freeEnd?i+Number(i>2):Math.floor(i*slots/n)))%slots);
  const seen=new Set(),moved=new Set(),route=[];
  for(let step=0;step<Math.min(level+2,20);step++){
   let pick,low=Infinity;
   for(const option of choices(game,p)){
    const {from,next,count}=option;
    if(!count||seen.has(next.join()))continue;
    const cost=Math.abs(target-count)+(moved.has(p.indexOf(from))?2:0)+draw(4);
    if(cost<low){low=cost;pick=option;}
   }
   if(!pick)break;
   const {from,to,next,count}=pick;
   moved.add(p.indexOf(from));
   route.unshift([to,from]);
   p=next;
   seen.add(p.join());
   const score=moved.size-2*Math.abs(count-target);
   if(score>best){
    best=score;
    game.start=p;
    game.route=route.slice();
   }
   if(count===target&&moved.size>=Math.min(n*.65,level))break;
  }
 }
 return game;
}

// A saved route is a certificate that the level can still be finished.
export function leadsHome(game,pos,route){
 if(!Array.isArray(route))return false;
 for(const step of route){
  if(!Array.isArray(step)||step.length!==2)return false;
  pos=move(game,pos,...step);
  if(!pos)return false;
 }
 return !crossings(game.edges,pos);
}

// Scan a small frontier for a quick finish, grading ties by rope length.
// This is an optimisation for hints and a migration tool for old boards.
// Solvability never depends on the search completing.
export function shortcut(game,pos,limit=20){
 if(!crossings(game.edges,pos))return [];
 const seen=new Set([pos.join()]);
 let wave=[{pos,path:[]}];
 for(let depth=1;depth<=Math.min(limit,20)&&wave.length;depth++){
  const candidates=[];
  for(const entry of wave){
   for(const {from,to,next,count} of choices(game,entry.pos)){
    const key=next.join();
    if(seen.has(key))continue;
    seen.add(key);
    const path=entry.path.concat([[from,to]]);
    if(!count)return path;
    let score=count*10;
    for(const [a,b] of game.edges){
     const length=Math.abs(next[a]-next[b]);
     score+=Math.min(length,game.slots-length);
    }
    candidates.push({pos:next,path,score});
   }
  }
  wave=candidates.sort((a,b)=>a.score-b.score).slice(0,10);
 }
 return null;
}

// Retain a known way home after *any* player move, even after undo history
// rolls off. Cut out loops and skip steps whenever a direct pull is legal.
export function reroute(game,route,pos,from,to){
 if(!crossings(game.edges,pos))return [];
 if(route[0]?.[0]===from&&route[0][1]===to)return route.slice(1);
 const result=[[to,from],...route];
 let p=pos,skip=0,pull=null;
 for(const [j,step] of result.entries()){
  p=move(game,p,...step);
  const i=p.findIndex((s,k)=>s!==pos[k]);
  if(i<0){skip=j+1;pull=null;}
  else if(p.every((s,k)=>k===i||s===pos[k])&&move(game,pos,pos[i],p[i])){
   skip=j+1;
   pull=[pos[i],p[i]];
  }
 }
 const tail=result.slice(skip);
 if(pull)tail.unshift(pull);
 return tail;
}

export function hint(game,pos,route=game.route){
 if(!crossings(game.edges,pos))return null;
 const shorter=shortcut(game,pos,route.length-1);
 return shorter??route;
}
