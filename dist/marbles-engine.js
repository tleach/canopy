// The English board, numbered in reading order. Coordinates use a 7×7 grid
// with the four 2×2 corners cut away.
export const holes=[];
for(let y=0;y<7;y++)for(let x=0;x<7;x++){
 if(Math.abs(x-3)<2||Math.abs(y-3)<2)holes.push({x,y});
}
export const at=(x,y)=>holes.findIndex(h=>h.x===x&&h.y===y);
export const centre=at(3,3);
export const layouts=[
 ['Ripple',[4,16,28,31]],
 ['Anchor',[4,8,9,10,16,23]],
 ['Beacon',[4,9,15,16,17,22,23,24]],
 ['Starfish',[4,9,14,15,16,17,18,23,28]],
 ['Pearl',[4,8,9,10,14,15,17,18,22,23,24,28]],
 ['Lagoon',[3,4,5,7,8,10,11,14,18,21,22,24,25,27,28,29]],
 ['Reef',[1,3,4,5,6,7,11,12,15,16,17,20,21,25,26,27,28,29,31]],
 ['Sandbar',[3,4,5,6,7,8,9,10,11,12,15,16,17,20,21,22,23,24,25,26,27,28,29]],
 ['High tide',[1,3,4,5,6,7,8,9,10,11,12,13,14,16,18,19,20,21,22,23,24,25,26,27,28,29,31]],
 ['Classic',holes.map((_,i)=>i).filter(i=>i!==centre)]
].map(([name,start])=>({name,start}));

const jumps=[];
for(const [from,{x,y}] of holes.entries()){
 for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
  const over=at(x+dx,y+dy),to=at(x+2*dx,y+2*dy);
  if(to<0||over<0)continue;
  jumps.push({from,over,to});
 }
}
export function moves(board){
 return jumps.filter(({from,over,to})=>board[from]!==null&&board[over]!==null&&board[to]===null);
}
// Replay the short list of jumps to restore both marble identities and the
// order of marbles on the rim. A corrupt or impossible save never enters play.
export function replay(stage,trail){
 if(!Number.isInteger(stage)||!layouts[stage]||!Array.isArray(trail)||trail.length>=layouts[stage].start.length)return null;
 const board=holes.map(()=>null),rim=[];
 for(const i of layouts[stage].start)board[i]=i;
 for(const pair of trail){
  if(!Array.isArray(pair)||pair.length!==2)return null;
  const jump=moves(board).find(m=>m.from===pair[0]&&m.to===pair[1]);
  if(!jump)return null;
  const {from,over,to}=jump;
  rim.push(board[over]);
  board[to]=board[from];
  board[over]=board[from]=null;
 }
 const left=layouts[stage].start.length-rim.length;
 const choices=moves(board);
 return {board,rim,left,choices,won:left===1,stuck:left>1&&!choices.length};
}

// Use the same jump table to search for a way home. 33 occupancy bits fit
// exactly in a JS number, but bitwise operators only see the first 32.
// Keep the extra socket as a separate test on moves that touch it.
// A mirrored search can find a solution much sooner than a fixed scan
// direction, especially for equivalent openings on the classic board.
const searches=Array.from({length:8},(_,side)=>{
 const map=holes.map(({x,y})=>{
  if(side&1)x=6-x;
  if(side&2)y=6-y;
  return side&4?at(y,x):at(x,y);
 });
 return jumps.map(m=>{
  const move={from:map[m.from],over:map[m.over],to:map[m.to]};
  const take=2**move.from+2**move.over,land=2**move.to;
  return {move,mask:(take+land)|0,need:take|0,last:take>=2**32?1:land>=2**32?-1:0,delta:land-take};
 });
});
function route(key,goal,limit,search){
 const seen=new Set(),path=[];
 function find(state){
  if(goal?state===goal:Number.isInteger(Math.log2(state)))return true;
  if(seen.has(state)||seen.size>=limit)return false;
  seen.add(state);
  const last=state>=2**32?1:-1;
  for(const jump of search){
   if((state&jump.mask)!==jump.need||jump.last&&jump.last!==last)continue;
   path.push(jump.move);
   if(find(state+jump.delta))return true;
   path.pop();
  }
  return false;
 }
 return {first:find(key)?path[0]:null,exhausted:seen.size<limit};
}
export function hint(board){
 if(!moves(board).length)return null;
 const key=board.reduce((bits,id,i)=>id===null?bits:bits+2**i,0);
 // Aim for the centre first. Bound the searches so a difficult midgame
 // cannot stall the phone. Distinguish an exhausted search from a dead end.
 for(const search of searches){
  const home=route(key,2**centre,2500,search);
  if(home.first)return {move:home.first};
  if(home.exhausted)break;
 }
 const any=route(key,0,6000,searches[0]);
 if(any.first)return {move:any.first};
 return {reason:any.exhausted?'blocked':'uncertain'};
}
