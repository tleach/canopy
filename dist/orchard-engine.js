// A fruit is its colour + 6 × power (plain, row, column, burst, wild, bee).
// Holes stay fixed. Baskets move with gravity, but never match or explode.
const side=7,size=49,fruits=6,hole=-1,basket=36;
const ids=Array.from({length:size},(_,i)=>i);
const isFruit=tile=>tile>=0&&tile<basket;
const fruit=tile=>tile%fruits;
const power=tile=>isFruit(tile)?Math.floor(tile/fruits):0;
const inside=i=>Number.isInteger(i)&&i>=0&&i<size;
const row=i=>Math.floor(i/side);
const col=i=>i%side;
const neighbours=(a,b)=>inside(a)&&inside(b)&&Math.abs(row(a)-row(b))+Math.abs(col(a)-col(b))===1;
const lines=Array.from({length:side*2},(_,i)=>
  Array.from({length:side},(_,k)=>i<side?i*side+k:k*side+i-side));
const columns=lines.slice(side);
const swaps=ids.flatMap(i=>[i+1,i+side].filter(j=>neighbours(i,j)).map(j=>[i,j]));
const squares=ids.filter(i=>row(i)<6&&col(i)<6).map(i=>[i,i+1,i+7,i+8]);
const triples=lines.flatMap(line=>line.slice(0,-2).map((_,i)=>line.slice(i,i+3)));
const touching=ids.map(i=>[...triples,...squares].filter(group=>group.includes(i)).map(g=>g.filter(j=>j!==i)));

function draw(rng,n){
  const v=rng();
  return Number.isFinite(v)&&v>=0&&v<1?Math.floor(v*n):0;
}
function matches(board,ctx){
  const runs=[];
  for(const [index,line] of lines.entries()){
    for(let start=0; start<=side-3; ){
      const tile=board[line[start]];
      let end=start+1;
      if(isFruit(tile)){
        while(end<side&&isFruit(board[line[end]])&&fruit(tile)===fruit(board[line[end]]))end++;
        if(end-start>=3)runs.push({cells:line.slice(start,end),axis:index<side?1:2});
      }
      start=end;
    }
  }
  if(!ctx.legacy)for(const square of squares){
    const colour=fruit(board[square[0]]);
    if(square.every(i=>isFruit(board[i])&&fruit(board[i])===colour))runs.push({cells:square,axis:0});
  }
  return runs;
}
function wellFormed(board,ctx){
  let baskets=0;
  return Array.isArray(board)&&board.length===size&&ids.every(i=>{
    const tile=board[i];
    if(ctx.holes?.includes(i))return tile===hole;
    if(tile===basket)return ++baskets<=(ctx.baskets?.length||0);
    return Number.isInteger(tile)&&isFruit(tile)&&(!ctx.legacy||tile<30);
  });
}
export function stable(board,ctx={}){
  return wellFormed(board,ctx)&&!matches(board,ctx).length;
}

// A stable board can only gain matches through a moved fruit. Test those
// two cells first so hints and board generation skip most swaps cheaply.
function wouldMatch(board,dest,source,ctx){
  const tile=board[source];
  if(!isFruit(tile))return false;
  const colour=fruit(tile);
  return touching[dest].some(g=>(!ctx.legacy||g.length===2)&&
    g.every(i=>i!==source&&isFruit(board[i])&&fruit(board[i])===colour));
}
function legal(board,a,b,ctx){
  return board[a]!==hole&&board[b]!==hole&&!ctx.locked?.(a)&&!ctx.locked?.(b)&&
    (wouldMatch(board,a,b,ctx)||wouldMatch(board,b,a,ctx));
}
function swap(board,from,to,ctx){
  if(!legal(board,from,to,ctx))return null;
  const before=board.slice();
  before[from]=board[to];before[to]=board[from];
  return {before,runs:matches(before,ctx),from,to};
}
const playable=(board,ctx)=>swaps.some(([a,b])=>legal(board,a,b,ctx));
export function validBoard(board,ctx={}){
  return stable(board,ctx)&&playable(board,ctx);
}

export function createBoard(rng=Math.random,ctx={}){
  if(typeof rng!=='function')return null;
  const preset=Array(size);
  for(const i of ctx.holes||[])preset[i]=hole;
  for(const i of ctx.baskets||[])preset[i]=basket;
  for(const [key,tile] of Object.entries(ctx.preset||{})){
    const i=Number(key);
    if(!inside(i)||preset[i]!==undefined||!Number.isInteger(tile)||!isFruit(tile))return null;
    preset[i]=tile;
  }
  if(matches(preset,ctx).length)return null;
  // Constrain every shape around a new fruit, even if some later cells
  // already hold a tutorial move, an obstacle or a trapped special.
  for(let attempt=0;attempt<12;attempt++){
    const board=preset.slice();
    for(const i of ids){
      if(board[i]!==undefined)continue;
      const kinds=[0,1,2,3,4,5];
      for(const g of touching[i]){
        if(ctx.legacy&&g.length===3)continue;
        const k=fruit(board[g[0]]);
        if(g.every(j=>isFruit(board[j])&&fruit(board[j])===k)){
          const index=kinds.indexOf(k);
          if(index!==-1)kinds.splice(index,1);
        }
      }
      if(!kinds.length)break;
      // Vary retries even for a constant random stream.
      board[i]=kinds[(draw(rng,kinds.length)+attempt*(1+col(i)*row(i)))%kinds.length];
    }
    if(validBoard(board,ctx))return board;
  }
  return null;
}

// Count intersecting runs as one shape. A square and a line can overlap,
// so only an actual row/column crossing earns a burst.
function groups(before,runs,from,to,combined){
  const remaining=new Set(runs),created=new Map(),shapes=[];
  for(const first of remaining){
    const group=[first],cells=new Set();
    remaining.delete(first);
    for(const run of group){
      for(const i of run.cells){
        cells.add(i);
        for(const other of remaining){
          if(other.cells.includes(i)){group.push(other);remaining.delete(other);}
        }
      }
    }
    const straight=group.filter(run=>run.axis);
    const longest=straight.sort((a,b)=>b.cells.length-a.cells.length)[0];
    const line=longest?.cells||[];
    const crossings=[...cells].filter(i=>straight.filter(r=>r.cells.includes(i)).length>1);
    const type=line.length>=5?4:crossings.length?3:line.length===4?longest.axis:group.length>straight.length?5:0;
    shapes.push(['three','four','four','bend','five','bee'][type]);
    if(!type||combined)continue;
    const priority=[...(type===3?crossings:[]),to,from,line[Math.floor(line.length/2)],...cells];
    const i=priority.find(k=>cells.has(k)&&power(before[k])===0);
    if(i!==undefined)created.set(i,fruit(before[i])+fruits*type);
  }
  return {created,shapes};
}
const shapeBonus={three:0,four:50,bend:80,five:110,bee:30};
const weight=(ctx,i,board)=>ctx.weight?.(i,board[i],board)||0;
function area(i,radius){
  return ids.filter(k=>Math.abs(col(i)-col(k))<=radius&&Math.abs(row(i)-row(k))<=radius);
}
function laser(i,type){return type===1?lines[row(i)]:columns[col(i)];}

function harvest({before,runs,from,to},ctx,depth=0){
  const a=power(before[from]),b=power(before[to]);
  const pair=a&&b,wildSwap=(a===4||b===4)&&isFruit(before[from])&&isFruit(before[to]);
  const {created,shapes}=groups(before,runs,from,to,pair||wildSwap);
  const cleared=new Set(),activated=[],targets=[],enlarged=new Set();
  const add=i=>{if(isFruit(before[i])&&!created.has(i))cleared.add(i);};
  function fireLine(line){
    for(const i of line){
      if(!cleared.has(i)&&power(before[i])===3)enlarged.add(i);
      add(i);
    }
  }
  // Bees seek reachable goals, then other powers. A carried power prefers
  // a row or area that will hit several goals. Ties favour the lower fruit.
  function fly(type=0){
    let best=-Infinity,target=-1;
    for(const i of ids){
      if(!isFruit(before[i])||cleared.has(i)||created.has(i))continue;
      const zone=type===3?area(i,1):type?laser(i,type):[i];
      let score=0;
      for(const j of zone)if(isFruit(before[j])&&!cleared.has(j)&&!created.has(j)){
        score+=1+weight(ctx,j,before)+(power(before[j])?2:0);
      }
      if(score>=best){best=score;target=i;}
    }
    if(target<0)return;
    targets.push(target);add(target);
    if(type===3)area(target,1).forEach(add);
    else if(type)fireLine(laser(target,type));
  }
  for(const run of runs)run.cells.forEach(add);
  let combo='';
  if(pair||wildSwap){
    // Centre merged powers on the match, independent of swipe direction.
    const pivot=runs[0].cells.includes(from)?from:to;
    add(from);add(to);
    if(a===4&&b===4){
      combo='Wild sweep';ids.forEach(add);
    }else if(wildSwap){
      const other=a===4?to:from,carry=power(before[other]);
      const picked=ids.filter(i=>isFruit(before[i])&&fruit(before[i])===fruit(before[other]));
      picked.forEach(add);
      if(carry){
        combo=carry===5?'Wild bees':carry===3?'Wild bursts':'Wild lines';
        for(const i of picked){
          if(carry===5)fly();
          else if(carry===3)area(i,1).forEach(add);
          else fireLine(laser(i,carry));
        }
      }
    }else if(a===5||b===5){
      const carry=a===5?b:a;
      if(carry===5){combo='Bee swarm';for(let n=0;n<3;n++)fly();}
      else{combo=carry===3?'Flying burst':'Flying line';fly(carry);}
    }else if(a===3&&b===3){
      combo='Big burst';area(pivot,2).forEach(add);
    }else{
      const r=a===3||b===3?1:0;
      combo=r?'Wide cross':'Cross clear';
      fireLine(ids.filter(i=>Math.abs(row(pivot)-row(i))<=r||Math.abs(col(pivot)-col(i))<=r));
    }
  }
  // A Set visits newly inserted cells, so every power fires once even when
  // several beams cross it. The two merged pieces already fired together.
  for(const i of cleared){
    const type=power(before[i]);
    if(!type)continue;
    activated.push(i);
    if((pair||wildSwap)&&(i===from||i===to))continue;
    if(type===1||type===2)fireLine(laser(i,type));
    if(type===3)area(i,enlarged.has(i)?2:1).forEach(add);
    if(type===4)for(const k of ids)if(fruit(before[k])===fruit(before[i]))add(k);
    if(type===5)fly();
  }
  const double=shapes.length>1;
  // Reward deliberate setups once. Cascades still multiply the harvest.
  const skill=depth?0:shapes.reduce((sum,k)=>sum+shapeBonus[k],double?50:0);
  const bonus=skill+(activated.length>=2?50:0);
  if(!combo&&activated.length>=2)combo='Power chain';
  const score=10*cleared.size*Math.min(5,depth+1)+30*activated.length+bonus;
  return {before,from,to,runs:runs.map(r=>r.cells),shapes,double,combo,bonus,score,
    cleared:[...cleared],created:[...created.keys()],createdTiles:Object.fromEntries(created),activated,targets};
}

export function options(board,ctx={}){
  if(!stable(board,ctx))return [];
  const result=[];
  for(const [a,b] of swaps){
    const start=swap(board,a,b,ctx);
    if(start)result.push(harvest(start,ctx));
  }
  return result;
}
function gravityPaths(board,ctx){
  return ctx.lanes||columns.map(lane=>lane.filter(i=>board[i]!==hole));
}

// Count fruit still separating each basket from its own exit. Two baskets
// on one path can leave in the same fall. Delivery is worth a full combo.
function basketCost(board,ctx){
  let cost=0;
  for(const lane of ctx.lanes){
    let depth=0;
    for(let j=lane.length-1;j>=0;j--){
      const i=lane[j];
      if(board[i]===basket)cost+=40+depth*8;
      else if(!ctx.locked?.(i))depth++;
    }
  }
  return cost;
}

// Consider one visible follow-up, including portal routes and moving belts.
// Unknown refills are blank. Neither the player's RNG nor collection events
// are touched during this calculation.
function basketValue(wave,ctx){
  const blank=()=>0;
  fall(wave,blank,ctx,true);
  const next=wave.after.map((tile,i)=>wave.sources[i]<0?hole:tile);
  const cost=basketCost(next,ctx);
  if(!cost)return 0;
  let gain=0;
  function consider(stage,cascade){
    const wave=harvest(stage,ctx,cascade?1:0);
    fall(wave,blank,ctx,!cascade);
    gain=Math.max(gain,cost-basketCost(wave.after,ctx));
  }
  const runs=matches(next,ctx);
  if(runs.length)consider({before:next,runs},true);
  else for(const [a,b] of swaps){
    const stage=swap(next,a,b,ctx);
    if(stage)consider(stage,false);
    if(gain===cost)break;
  }
  return -cost+gain*.52;
}
export function hint(board,ctx={}){
  let best=null,score=-Infinity;
  const moves=options(board,ctx);
  const preview=moves.length&&board.includes(basket)&&
    {...ctx,lanes:gravityPaths(board,ctx),onDrop:undefined};
  for(const w of moves){
    const goals=w.cleared.reduce((sum,i)=>sum+weight(ctx,i,w.before),0);
    const value=w.score/10+5*w.created.length+goals+(preview?basketValue(w,preview):0);
    if(value>score){best=[w.from,w.to];score=value;}
  }
  return best;
}

// Gravity paths run from a spawn point to a basket exit. Adjacent entries
// needn't be physical neighbours, so the same code supports paired portals.
function fall(wave,rng,ctx,first){
  const {before,cleared,createdTiles}=wave;
  const after=before.map((v,i)=>createdTiles[i]??v),sources=ids.slice(),delivered=[];
  const lanes=gravityPaths(before,ctx);
  const spawned=new Set();
  function settle(lane,gone){
    const free=lane.filter(i=>gone?.has(i)||!ctx.locked?.(i));
    const kept=free.filter(i=>!gone?.has(i));
    const exit=lane.at(-1);
    while(kept.length&&free.at(-1)===exit&&after[kept.at(-1)]===basket){
      kept.pop();delivered.push(exit);ctx.onDrop?.(exit);
    }
    let dest=free.length;
    for(let j=kept.length-1;j>=0;j--){
      const i=free[--dest];
      after[i]=after[kept[j]];sources[i]=sources[kept[j]];
    }
    // Negative indices represent incoming fruit above the spawn column.
    let source=col(lane[0])-side;
    while(dest>0){
      while(spawned.has(source))source-=side;
      const i=free[--dest];
      after[i]=draw(rng,fruits);sources[i]=source;
      spawned.add(source);
    }
  }
  const gone=new Set(cleared);
  for(const lane of lanes)if(lane.length)settle(lane,gone);
  if(first&&ctx.conveyor?.length){
    const cycles=Array.isArray(ctx.conveyor[0])?ctx.conveyor:[ctx.conveyor];
    for(const cycle of cycles){
      if(cycle.length<2||cycle.some(i=>after[i]===hole||ctx.locked?.(i)))continue;
      const last=cycle.at(-1),tile=after[last],source=sources[last];
      for(let j=cycle.length-1;j>0;j--){
        after[cycle[j]]=after[cycle[j-1]];sources[cycle[j]]=sources[cycle[j-1]];
      }
      after[cycle[0]]=tile;sources[cycle[0]]=source;
    }
    for(const lane of lanes)if(after[lane.at(-1)]===basket)settle(lane);
  }
  Object.assign(wave,{after,sources,delivered});
}

export function reshuffle(board,rng=Math.random,ctx={}){
  if(!wellFormed(board,ctx)||typeof rng!=='function')return null;
  const movable=ids.filter(i=>isFruit(board[i])&&!ctx.locked?.(i));
  const changed=next=>movable.some(i=>next[i]!==board[i]);
  const next=board.slice();
  for(let attempt=0;attempt<24;attempt++){
    for(let i=movable.length-1;i>0;i--){
      const a=movable[i],b=movable[draw(rng,i+1)];
      [next[a],next[b]]=[next[b],next[a]];
    }
    if(changed(next)&&validBoard(next,ctx))return next;
  }
  // Preserve earned powers even when the old colour mix cannot be permuted
  // into a legal position. Keep the current baskets, not the starting ones.
  const preset={};
  for(const i of ids)if(isFruit(board[i])&&ctx.locked?.(i))preset[i]=board[i];
  const setup={...ctx,baskets:ids.filter(i=>board[i]===basket),preset};
  let fresh=createBoard(rng,setup);
  if(!fresh)return null;
  for(const i of movable)fresh[i]+=fruits*power(next[i]);
  if(changed(fresh))return fresh;
  // Recolouring all fruits can make a match with a fixed vine, so try each
  // offset and validate it instead of ever returning an unplayable candidate.
  for(let delta=1;delta<fruits;delta++){
    const rotated=fresh.slice();
    for(const i of movable)rotated[i]=fruits*power(fresh[i])+(fruit(fresh[i])+delta)%fruits;
    if(validBoard(rotated,ctx))return rotated;
  }
  return fresh;
}

export function play(board,from,to,rng=Math.random,ctx={}){
  if(typeof rng!=='function'||!neighbours(from,to)||!stable(board,ctx))return null;
  let stage=swap(board,from,to,ctx);
  if(!stage)return null;
  const waves=[],counts=Array(fruits).fill(0);
  let score=0,reshuffled=false;
  while(stage){
    const wave=harvest(stage,ctx,waves.length);
    for(const i of wave.cleared)counts[fruit(wave.before[i])]++;
    ctx.onClear?.(wave);
    score+=wave.score;
    fall(wave,rng,ctx,!waves.length);
    waves.push(wave);
    board=wave.after;
    const runs=matches(board,ctx);
    if(!runs.length&&playable(board,ctx))break;
    // Even a constant random stream cannot cause unbounded cascades.
    if(!runs.length||waves.length>=16){
      board=reshuffle(board,rng,ctx);
      reshuffled=true;
      break;
    }
    stage={before:board,runs};
  }
  return {board,waves,counts,score,reshuffled};
}
