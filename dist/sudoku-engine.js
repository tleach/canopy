// Rows, columns and boxes are the 27 units of a Sudoku grid. Bits 0–8
// represent the digits already used in a unit.
const ALL=0x1ff;
const units=Array.from({length:27},()=>[]);
const groups=Array.from({length:81},(_,i)=>{
  const row=Math.floor(i/9), col=i%9;
  const ids=[row,9+col,18+3*Math.floor(row/3)+Math.floor(col/3)];
  for(const id of ids)units[id].push(i);
  return ids;
});
const sizes=new Uint8Array(512);
for(let i=1;i<=ALL;i++)sizes[i]=1+sizes[i&(i-1)];
const digit=bit=>32-Math.clz32(bit);

function candidates(used,i){
  const [r,c,b]=groups[i];
  return ALL & ~(used[r]|used[c]|used[b]);
}
function toggle(used,i,bit){
  for(const id of groups[i])used[id]^=bit;
}
function masks(board){
  const used=new Uint16Array(27);
  for(let i=0;i<81;i++){
    const d=board[i];
    if(d===0)continue;
    if(!Number.isInteger(d)||d<1||d>9)return null;
    const bit=1<<(d-1);
    if(!(candidates(used,i)&bit))return null;
    toggle(used,i,bit);
  }
  return used;
}

// Search the most constrained cell first. With an RNG, leave the first
// successful completion on the board. Otherwise count up to two, restoring
// the input. During carving only, reject removals that take too long to check.
function search(board,rng=null,budget=Infinity){
  const used=masks(board);
  if(!used)return 0;
  function visit(){
    if(--budget<0)return 2;
    let pos=-1, options=0, best=10;
    for(let i=0;i<81;i++){
      if(board[i])continue;
      const bits=candidates(used,i);
      if(!bits)return 0;
      if(sizes[bits]>=best)continue;
      pos=i;
      options=bits;
      best=sizes[bits];
      if(best===1)break;
    }
    if(pos<0)return 1;
    let total=0;
    while(options){
      let pick=options;
      if(rng&&sizes[options]>1){
        const index=Math.floor(rng()*sizes[options]);
        for(let i=0;i<index;i++)pick&=pick-1;
      }
      const bit=pick & -pick;
      options^=bit;
      board[pos]=digit(bit);
      toggle(used,pos,bit);
      total+=visit();
      if(rng&&total)return 1;
      toggle(used,pos,bit);
      board[pos]=0;
      if(total>=2)return 2;
    }
    return total;
  }
  return visit();
}

export function countSolutions(puzzle){
  if(!Array.isArray(puzzle)||puzzle.length!==81)return 0;
  return search(puzzle.slice());
}

// Grade by deductions, not just clue count. The input is always a subset
// of a known solution. Finishing with forced placements proves uniqueness.
// 0 = naked singles, 1 = also uses hidden singles, 2 = singles cannot finish.
function grade(puzzle){
  const board=puzzle.slice(), used=masks(board), options=new Uint16Array(81);
  let result=0;
  while(true){
    let filled=false, open=false;
    for(let i=0;i<81;i++){
      if(board[i])continue;
      const bits=candidates(used,i);
      if(sizes[bits]===1){
        board[i]=digit(bits);
        toggle(used,i,bits);
        filled=true;
      }else{
        options[i]=bits;
        open=true;
      }
    }
    if(!open)return result;
    if(filled)continue;
    // Bits seen exactly once in a unit are forced into their only cell.
    for(const unit of units){
      let once=0, repeated=0;
      for(const i of unit)if(!board[i]){
        repeated|=once&options[i];
        once|=options[i];
      }
      const unique=once&~repeated;
      if(!unique)continue;
      const bit=unique&-unique;
      const i=unit.find(j=>!board[j]&&(options[j]&bit));
      board[i]=digit(bit);
      toggle(used,i,bit);
      result=1;
      filled=true;
      break;
    }
    if(!filled)return 2;
  }
}

function order(length,rng){
  const ids=Array.from({length},(_,i)=>i);
  for(let i=ids.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1));
    [ids[i],ids[j]]=[ids[j],ids[i]];
  }
  return ids;
}

const modes={
  easy:{min:40,max:44,perUnit:3,rank:0},
  normal:{min:32,max:35,perUnit:2,rank:1},
  hard:{min:26,max:28,perUnit:1,rank:2}
};

function carve(solution,mode,target,rng){
  const puzzle=solution.slice(), counts=new Uint8Array(27).fill(9);
  let remaining=81;
  function remove(cells){
    if(remaining-cells.length<target||cells.some(i=>!puzzle[i]))return;
    for(const i of cells){
      puzzle[i]=0;
      for(const id of groups[i])counts[id]--;
    }
    const ok=counts.every(n=>n>=mode.perUnit) &&
      (mode.rank===2 ? search(puzzle,null,8000)===1 : grade(puzzle)<=mode.rank);
    if(ok){
      remaining-=cells.length;
    }else{
      for(const i of cells){
        puzzle[i]=solution[i];
        for(const id of groups[i])counts[id]++;
      }
    }
  }
  // Prefer 180-degree symmetry. If pairs become too restrictive, try
  // removing individual clues while maintaining coverage of each unit.
  if(target%2===0)remove([40]);
  for(const i of order(40,rng))remove([i,80-i]);
  if(remaining>target){
    for(const i of order(81,rng))remove([i]);
  }
  return {puzzle,remaining};
}

export function generateSudoku(difficulty='normal',rng=Math.random){
  const mode=Object.hasOwn(modes,difficulty)?modes[difficulty]:modes.normal;
  function draw(){
    const n=rng();
    if(!Number.isFinite(n)||n<0||n>=1)throw new RangeError('Random values must be in [0,1)');
    return n;
  }
  let best,lowest=Infinity;
  for(let attempt=0;attempt<6;attempt++){
    const solution=Array(81).fill(0);
    search(solution,draw);
    const target=mode.min+Math.floor(draw()*(mode.max-mode.min+1));
    const {puzzle,remaining}=carve(solution,mode,target,draw);
    const penalty=10*Math.max(0,remaining-mode.max)+Math.abs(grade(puzzle)-mode.rank);
    if(penalty<lowest){
      best={solution,puzzle};
      lowest=penalty;
    }
    if(!penalty)break;
  }
  return best;
}
