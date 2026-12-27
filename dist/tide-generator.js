import {randomStream} from './endless.js';

// Keep the original three keys so unfinished boards keep their own slots.
export const tideModes={mixed:'Mixed',easy:'Easy',normal:'Normal',hard:'Hard',
  grid8:'Expert',grid9:'Master',grid10:'Giant',grid11:'Titan',grid12:'Colossal'};
const fixedModes=Object.keys(tideModes).slice(1);

// Each block of eight visits every size. An odd stride is coprime to eight.
function mixedSize(seed,round) {
  const block = Math.floor((round-1)/8);
  const draw = randomStream(seed,block,73);
  const start = Math.floor(8*draw()), step = 1+2*Math.floor(4*draw());
  return 5 + (start + step*((round-1)%8))%8;
}

// Start from a complete partition. Folding three rows into a U around a
// shorter middle row replaces three routes with two, keeping every cell.
function partition(size,folds) {
  const rows = Array.from({length:size},(_,y)=>
    Array.from({length:size},(_,x)=>y*size+x));
  for (let k=0;k<folds;k++) {
    const i=2*k;
    rows[i].push(rows[i+1].pop(),...rows.splice(i+2,1)[0].reverse());
  }
  return rows;
}

// Borrow the tail of a neighbouring path. Both paths remain contiguous,
// cover exactly the same squares together, and contain no shortcuts where
// two nonconsecutive squares of the same colour touch side to side.
function transfer(routes,adjacent,draw) {
  const target=routes[Math.floor(draw()*routes.length)];
  if (draw()<.5) target.reverse();
  const neighbours=adjacent[target.at(-1)];
  let pick=Math.floor(draw()*(neighbours.length-1));
  if (pick>=neighbours.indexOf(target.at(-2))) pick++;
  const first=neighbours[pick];
  const source=routes.find(route=>route.includes(first));
  let cut=source.indexOf(first);
  if (source.length-cut-1>=3 && (cut<3 || draw()<.5)) {
    source.reverse();
    cut=source.length-1-cut;
  }
  if (cut<3) return;
  for (let i=cut;i<source.length;i++) {
    const near=adjacent[source[i]];
    const count=target.length-(i===cut ? 1 : 0);
    for (let j=0;j<count;j++) if (near.includes(target[j])) return;
  }
  target.push(...source.splice(cut));
}

// Prefer winding routes, at least one detour and very few trivial pairs.
function penalty(routes,size,pearls) {
  let straight=0, short=0, long=0, turns=0, detours=0;
  for (const route of routes) {
    const a=route[0], b=route.at(-1);
    const distance=Math.abs(a%size-b%size)+Math.abs(Math.floor(a/size)-Math.floor(b/size));
    if (distance<route.length-1) detours++;
    if (route.length===3) short++;
    if (route.length>=5) long++;
    const before=turns;
    for (let i=2;i<route.length;i++) if (route[i]+route[i-2]!==2*route[i-1]) turns++;
    if (before===turns) straight++;
  }
  const bends=size<=7?2*size-5:Math.floor(size*size*.29);
  const loops=size<=7?(size===7 ? 2 : 1):Math.ceil(routes.length/2);
  return Math.max(0,pearls-long)*8 + Math.max(0,short-1)*3 +
    Math.max(0,straight-1)*2 + Math.max(0,bends-turns) +
    Math.max(0,loops-detours)*2;
}

export function generateTide(seed, round, difficulty='mixed') {
  const fixed=fixedModes.indexOf(difficulty);
  const mixed=fixed<0;
  const size=mixed ? mixedSize(seed,round) : 5+fixed;
  const draw=randomStream(seed,round,mixed ? 83 : 89+size);
  const adjacent=Array.from({length:size*size},(_,i)=>
    [i-size,i+size,i%size ? i-1 : -1,i%size<size-1 ? i+1 : -1].filter(j=>j>=0 && j<size*size));
  // Each fold consumes three rows. Keep at most ten distinct animals.
  const minFolds=Math.max(1,size-10);
  const folds=size<=7 ? (draw()<.4 ? (size===5 ? 0 : 2) : 1) :
    minFolds+Math.floor(draw()*(Math.floor(size/3)-minFolds+1));
  const working=partition(size,folds);
  // Alternating pearl counts rule out an identical consecutive puzzle.
  const count=Math.floor(size/3)+((seed^round^Number(mixed))&1);
  let routes, best=Infinity;
  // Fixed limits keep generation bounded and reproducible across devices.
  for (let attempt=0;attempt<48;attempt++) {
    const steps=attempt===0 ? 5*size*size : 3*size;
    for (let i=0;i<steps;i++) transfer(working,adjacent,draw);
    const score=penalty(working,size,count);
    if (score<best) {
      routes=working.map(route=>route.slice());
      best=score;
      if (!score) break;
    }
  }

  for (let i=routes.length-1;i>0;i--) {
    const j=Math.floor(draw()*(i+1));
    [routes[i],routes[j]]=[routes[j],routes[i]];
  }
  const ends={}, pearls={};
  routes.forEach((route,id)=>{
    ends[route[0]]=ends[route.at(-1)]=id;
  });
  // Place the waypoints well inside the longer routes.
  const ids=routes.map((_,id)=>id).sort((a,b)=>routes[b].length-routes[a].length);
  for (const id of ids.slice(0,count)) {
    const route=routes[id], margin=route.length>=5 ? 2 : 1;
    const choices=route.slice(margin,-margin);
    const spaced=choices.filter(cell=>adjacent[cell].every(n=>pearls[n]===undefined));
    const pool=spaced.length ? spaced : choices;
    pearls[pool[Math.floor(draw()*pool.length)]]=id;
  }
  return {size,routes,ends,pearls};
}
