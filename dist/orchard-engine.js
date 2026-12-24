// A tile is fruit + 6 × power. Powers are plain, row, column, burst and wild.
const side=7, size=side*side, fruits=6;
const ids=Array.from({length:size},(_,i)=>i);
const fruit=tile=>tile%fruits;
const power=tile=>Math.floor(tile/fruits);
const inside=i=>Number.isInteger(i)&&i>=0&&i<size;
const row=i=>Math.floor(i/side);
const col=i=>i%side;
const neighbours=(a,b)=>inside(a)&&inside(b)&&Math.abs(row(a)-row(b))+Math.abs(col(a)-col(b))===1;
const lines=Array.from({length:side*2},(_,i)=>
  Array.from({length:side},(_,k)=>i<side?i*side+k:k*side+i-side));
const swaps=ids.flatMap(i=>[i+1,i+side].filter(j=>neighbours(i,j)).map(j=>[i,j]));

function draw(rng,n){
  const v=rng();
  return Number.isFinite(v)&&v>=0&&v<1?Math.floor(v*n):0;
}
function matches(board){
  const runs=[];
  for(const [index,line] of lines.entries()){
    for(let start=0; start<=side-3; ){
      let end=start+1;
      while(end<side && fruit(board[line[start]])===fruit(board[line[end]]))end++;
      if(end-start>=3)runs.push({cells:line.slice(start,end),axis:index<side?1:2});
      start=end;
    }
  }
  return runs;
}

function wellFormed(board){
  return Array.isArray(board)&&board.length===size&&
    ids.every(i=>Number.isInteger(board[i])&&board[i]>=0&&board[i]<fruits*5);
}

export function stable(board){
  return wellFormed(board)&&!matches(board).length;
}

// Powers affect the harvest only after the swap makes a new line.
function swap(board,from,to){
  if(fruit(board[from])===fruit(board[to]))return null;
  const before=board.slice();
  before[from]=board[to];before[to]=board[from];
  const runs=matches(before);
  if(!runs.some(run=>run.cells.includes(from)||run.cells.includes(to)))return null;
  const a=power(board[from]),b=power(board[to]);
  const combo=a===4||b===4||(a>0&&b>0);
  return {before,runs,from,to,combo};
}

function playable(board){
  return swaps.some(([a,b])=>swap(board,a,b));
}
export function validBoard(board){
  return stable(board)&&playable(board);
}

export function createBoard(rng=Math.random){
  const board=[];
  function fill(){
    for(let i=board.length;i<size;i++){
      const kinds=[0,1,2,3,4,5];
      if(col(i)>=2&&board[i-2]===board[i-1])kinds.splice(board[i-1],1);
      if(row(i)>=2&&board[i-2*side]===board[i-side]){
        const index=kinds.indexOf(board[i-side]);
        if(index!==-1)kinds.splice(index,1);
      }
      board.push(kinds[draw(rng,kinds.length)]);
    }
  }
  fill();
  if(!playable(board)){
    // Even a constant source of randomness must terminate. Seed one guaranteed
    // swap (1 ↔ 8) and refill the rest without making any initial matches.
    const a=draw(rng,fruits),b=(a+1)%fruits;
    board.splice(0,size,a,b,a,b,a,b,a,b,a);
    fill();
  }
  return board;
}

// A connected group of intersecting runs makes at most one new power.
// Prefer the intersection for a burst and the moved tile for a line.
function creations(before,runs,from,to){
  const remaining=new Set(runs),created=new Map();
  for(const first of remaining){
    const group=[first],cells=new Set(),crossings=[];
    remaining.delete(first);
    for(const run of group){
      for(const i of run.cells){
        if(cells.has(i))crossings.push(i);
        cells.add(i);
        for(const other of remaining){
          if(other.cells.includes(i)){group.push(other);remaining.delete(other);}
        }
      }
    }
    const longest=group.reduce((a,b)=>a.cells.length>=b.cells.length?a:b);
    const line=longest.cells;
    const type=line.length>=5?4:crossings.length?3:line.length===4?longest.axis:0;
    if(!type)continue;
    const priority=[...(type===3?crossings:[]),to,from,line[Math.floor(line.length/2)],...cells];
    const i=priority.find(k=>cells.has(k)&&power(before[k])===0);
    if(i!==undefined)created.set(i,fruit(before[i])+fruits*type);
  }
  return created;
}

function harvest({before,runs,from,to,combo}){
  const created=combo?new Map():creations(before,runs,from,to);
  const cleared=new Set();
  const add=i=>{if(!created.has(i))cleared.add(i);};
  for(const run of runs)run.cells.forEach(add);
  if(combo){
    cleared.add(from);cleared.add(to);
    if(power(before[from])===4&&power(before[to])===4)ids.forEach(add);
  }
  let activated=0;
  // A Set iterates newly inserted positions as well, so explosions propagate
  // through existing powers and overlapping areas count each fruit only once.
  for(const i of cleared){
    const type=power(before[i]);
    if(!type)continue;
    activated++;
    if(type===1)lines[row(i)].forEach(add);
    if(type===2)lines[side+col(i)].forEach(add);
    if(type===3){
      for(const k of ids)if(Math.abs(col(i)-col(k))<=1&&Math.abs(row(i)-row(k))<=1)add(k);
    }
    if(type===4){
      const target=combo&&i===from?to:combo&&i===to?from:i;
      for(const k of ids)if(fruit(before[k])===fruit(before[target]))add(k);
    }
  }
  return {cleared,created,activated};
}

// Rank legal swaps by immediate harvest and potential powers. Hints never
// consume randomness or reveal the outcome of future refills.
export function hint(board){
  if(!stable(board))return null;
  let best=null,score=0;
  for(const [a,b] of swaps){
    const start=swap(board,a,b);
    if(!start)continue;
    const h=harvest(start);
    const value=h.cleared.size+3*h.activated+5*h.created.size;
    if(value>score){best=[a,b];score=value;}
  }
  return best;
}

function fall(before,cleared,created,rng){
  const after=Array(size),sources=Array(size);
  for(let x=0;x<side;x++){
    let dest=size-side+x;
    for(let i=dest;i>=0;i-=side){
      if(cleared.has(i))continue;
      after[dest]=created.get(i)??before[i];
      sources[dest]=i;
      dest-=side;
    }
    // Negative indices correspond to hidden rows immediately above the field.
    for(let source=x-side;dest>=0;source-=side,dest-=side){
      after[dest]=draw(rng,fruits);
      sources[dest]=source;
    }
  }
  return {after,sources};
}

export function reshuffle(board,rng=Math.random){
  if(!wellFormed(board)||typeof rng!=='function')return null;
  const changed=next=>ids.some(i=>next[i]!==board[i]);
  const next=board.slice();
  for(let attempt=0;attempt<24;attempt++){
    for(let i=size-1;i>0;i--){
      const k=draw(rng,i+1);
      [next[i],next[k]]=[next[k],next[i]];
    }
    if(changed(next)&&validBoard(next))return next;
  }
  // An extremely skewed harvest can make a permutation impossible. Preserve
  // every earned power on a fresh layout instead of retrying indefinitely.
  // If a constant RNG reproduced the input, permute the six fruit labels.
  const fresh=createBoard(rng).map((kind,i)=>kind+fruits*power(next[i]));
  return changed(fresh)?fresh:fresh.map(tile=>fruits*power(tile)+(fruit(tile)+1)%fruits);
}

export function play(board,from,to,rng=Math.random){
  if(typeof rng!=='function'||!neighbours(from,to)||!stable(board))return null;
  let stage=swap(board,from,to);
  if(!stage)return null;
  const waves=[],counts=Array(fruits).fill(0);
  let score=0,reshuffled=false;
  while(stage){
    const {before}=stage;
    const {cleared,created,activated}=harvest(stage);
    const points=10*cleared.size*Math.min(5,waves.length+1)+30*activated;
    for(const i of cleared)counts[fruit(before[i])]++;
    score+=points;
    const {after,sources}=fall(before,cleared,created,rng);
    waves.push({before,cleared:[...cleared],created:[...created.keys()],after,sources,score:points});
    board=after;
    const runs=matches(board);
    if(!runs.length&&playable(board))break;
    // A pathological random stream can refill the same match forever.
    if(!runs.length||waves.length>=16){
      board=reshuffle(board,rng);
      reshuffled=true;
      break;
    }
    stage={before:board,runs};
  }
  return {board,waves,counts,score,reshuffled};
}
