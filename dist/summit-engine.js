// Rows and columns always run from the destination edge back to the source.
const side = 4;
const axis = Array.from({length:side},(_,i)=>i);
const rows = axis.map(r=>axis.map(c=>r*side+c));
const columns = axis.map(c=>axis.map(r=>r*side+c));
const reversed = lines=>lines.map(line=>line.slice().reverse());
const lanes = new Map([
  ['left',rows],['right',reversed(rows)],['up',columns],['down',reversed(columns)]
]);

export const peak = game=>Math.max(...game.board);

export function valid(game){
  if(!game || !Number.isSafeInteger(game.score) || game.score<0 || typeof game.lift!=='boolean')return false;
  const {board}=game;
  if(!Array.isArray(board) || board.length!==16 || board.filter(Boolean).length<2)return false;
  for(const n of board){
    if(n===0)continue;
    if(!Number.isSafeInteger(n) || n<2 || n>2**30 || !Number.isInteger(Math.log2(n)))return false;
  }
  return true;
}

function addTile(board,rng){
  const empty=[];
  board.forEach((value,i)=>{if(!value)empty.push(i);});
  const i=empty[Math.floor(rng()*empty.length)];
  board[i]=rng()<.9?2:4;
  return i;
}

export function start(rng=Math.random){
  const board=Array(16).fill(0);
  addTile(board,rng);
  addTile(board,rng);
  return {board,score:0,lift:true};
}

export function canSlide({board}){
  if(board.includes(0))return true;
  return board.some((n,i)=>(i%4>0 && n===board[i-1]) || (i>=4 && n===board[i-4]));
}

export function ended(game){
  // A full board with isolated twins can still be rescued by the lift.
  return !canSlide(game) && (!game.lift || new Set(game.board).size===16);
}

export function slide(game,direction,rng=Math.random){
  const lines=lanes.get(direction);
  if(!lines)return null;
  const board=Array(16).fill(0),travel=[],merged=[];
  let score=game.score;
  for(const line of lines){
    const tiles=line.filter(i=>game.board[i]);
    let cursor=0;
    for(let i=0;i<tiles.length;i++){
      const from=tiles[i], to=line[cursor++];
      board[to]=game.board[from];
      if(from!==to)travel.push({from,to});
      // Consume both source tiles together. A merge result cannot merge again this turn.
      if(board[to]===game.board[tiles[i+1]]){
        travel.push({from:tiles[++i],to});
        board[to]*=2;
        score+=board[to];
        merged.push(to);
      }
    }
  }
  if(!travel.length)return null;
  const spawn=addTile(board,rng);
  const nextPeak=Math.max(...board);
  const lift=game.lift || (nextPeak>=16 && nextPeak>peak(game));
  return {game:{board,score,lift},travel,merged,spawn};
}

export function useLift(game,a,b){
  const square=i=>Number.isInteger(i) && i>=0 && i<16;
  if(!game.lift || !square(a) || !square(b) || game.board[a]===game.board[b])return null;
  const board=game.board.slice();
  [board[a],board[b]]=[board[b],board[a]];
  return {
    game:{board,score:game.score,lift:false},
    travel:[{from:a,to:b},{from:b,to:a}].filter(({from})=>game.board[from]),
    merged:[],spawn:-1
  };
}
