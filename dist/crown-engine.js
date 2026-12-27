// Squares run from a8 to h1. Positive pieces are White and negative are Black.
// Move objects are immutable instructions. Only a legal move may be applied.
export const PAWN=1, KNIGHT=2, BISHOP=3, ROOK=4, QUEEN=5, KING=6;
const home=[ROOK,KNIGHT,BISHOP,QUEEN,KING,BISHOP,KNIGHT,ROOK];
export function initial(){
 return {board:[...home.map(n=>-n),...Array(8).fill(-1),...Array(32).fill(0),...Array(8).fill(1),...home],
  turn:1,rights:15,ep:-1,quiet:0};
}
export function square(i){return 'abcdefgh'[i%8]+(8-(i>>3));}
export function uci({from,to,promote}){return square(from)+square(to)+(promote?'  nbrq'[promote]:'');}

const rays=[[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
const jumps=[[1,2],[-1,2],[1,-2],[-1,-2],[2,1],[-2,1],[2,-1],[-2,-1]];
function paths(directions,limit){
 return Array.from({length:64},(_,i)=>directions.map(([dx,dy])=>{
  const line=[];
  let x=i%8,y=i>>3;
  for(let n=0;n<limit;n++){
   x+=dx;y+=dy;
   if(x<0||x>=8||y<0||y>=8)break;
   line.push(x+8*y);
  }
  return line;
 }));
}
const lines=paths(rays,7),knights=paths(jumps,1).map(l=>l.flat()),neighbours=paths(rays,1).map(l=>l.flat());
const pawnTargets={
 1:paths([[-1,-1],[1,-1]],1).map(l=>l.flat()),
 '-1':paths([[-1,1],[1,1]],1).map(l=>l.flat())
};
// Pinned pieces still attack squares for purposes of check and castling.
function attacked(b,to,by){
 for(const i of pawnTargets[-by][to])if(b[i]===by)return true;
 for(const i of knights[to])if(b[i]===by*KNIGHT)return true;
 for(let d=0;d<8;d++){
  const line=lines[to][d];
  for(const i of line){
   if(!b[i])continue;
   const p=b[i]*by;
   if(p===QUEEN||p===(d<4?ROOK:BISHOP)||p===KING&&i===line[0])return true;
   break;
  }
 }
 return false;
}
export function check({board,turn}){return attacked(board,board.indexOf(turn*KING),-turn);}

const masks=new Map([[0,8],[4,12],[7,4],[56,2],[60,3],[63,1]]);
export function apply({board,turn,ep,rights,quiet},{from,to,promote}){
 const b=board.slice(),p=turn*b[from],d=to-from;
 quiet=p===PAWN||b[to]?0:quiet+1;
 if(p===PAWN&&to===ep)b[to+8*turn]=0;
 if(p===KING&&Math.abs(d)===2){
  const step=Math.sign(d);
  b[to-step]=ROOK*turn;b[from+(step>0?3:-4)]=0;
 }
 b[to]=promote?promote*turn:b[from];
 b[from]=0;
 return {
  board:b,turn:-turn,quiet,ep:p===PAWN&&Math.abs(d)===16?(from+to)/2:-1,
  rights:rights&~(masks.get(from)|masks.get(to))
 };
}
export function legal(position){
 const {board:b,turn,rights,ep}=position;
 const moves=[],king=b.indexOf(turn*KING);
 // Checking the resulting position also handles pins, double checks and
 // lines of attack opened by removing the captured pawn en passant.
 function offer(from,to,promote){
  const m=promote?{from,to,promote}:{from,to};
  if(!attacked(apply(position,m).board,from===king?to:king,-turn))moves.push(m);
 }
 function pawn(from,to){
  if(to<8||to>=56){for(const kind of [QUEEN,ROOK,BISHOP,KNIGHT])offer(from,to,kind);}
  else offer(from,to);
 }
 for(let from=0;from<64;from++){
  const kind=b[from]*turn;
  if(kind<=0)continue;
  if(kind===PAWN){
   const next=from-8*turn;
   if(!b[next]){
    pawn(from,next);
    if((from>>3)===(turn===1?6:1)&&!b[next-8*turn])offer(from,next-8*turn);
   }
   for(const to of pawnTargets[turn][from])if(b[to]*turn<0||to===ep)pawn(from,to);
  }else if(kind===KNIGHT||kind===KING){
   for(const to of (kind===KNIGHT?knights:neighbours)[from])if(b[to]*turn<=0)offer(from,to);
   if(kind===KING&&from===(turn===1?60:4)&&rights&&!attacked(b,from,-turn)){
    for(const dir of [1,-1]){
     const right=(turn===1?1:4)*(dir>0?1:2);
     if((rights&right)&&b[from+(dir>0?3:-4)]===turn*ROOK&&
        !b[from+dir]&&!b[from+dir*2]&&(dir>0||!b[from-3])&&!attacked(b,from+dir,-turn)){
      offer(from,from+dir*2);
     }
    }
   }
  }else{
   for(let d=kind===BISHOP?4:0;d<(kind===ROOK?4:8);d++){
    for(const to of lines[from][d]){
     if(b[to]*turn>0)break;
     offer(from,to);
     if(b[to])break;
    }
   }
  }
 }
 return moves;
}

function dead({board}){
 let knights=0,bishops=0;
 for(let i=0;i<64;i++){
  const piece=Math.abs(board[i]);
  if(!piece||piece===KING)continue;
  if(piece===KNIGHT)knights++;
  else if(piece===BISHOP)bishops|=1<<(((i>>3)+i)%2);
  else return false;
 }
 return knights?!bishops&&knights===1:bishops!==3;
}
export function signature(pos,moves=legal(pos)){
 const {board,turn,rights,ep}=pos;
 // A non-capturable ep target does not change the legal position.
 const target=ep>=0&&moves.some(m=>m.to===ep&&board[m.from]===turn*PAWN)?ep:-1;
 return board.join('')+'/'+turn+'/'+rights+'/'+target;
}
export function inspect(pos,history=[]){
 const moves=legal(pos),inCheck=check(pos),key=signature(pos,moves);
 let result='';
 if(!moves.length)result=inCheck?'Checkmate':'Stalemate';
 else if(dead(pos))result='Insufficient material';
 else if(pos.quiet>=100)result='50-move rule';
 else if(history.filter(k=>k===key).length>=2)result='Threefold repetition';
 return {moves,inCheck,key,result};
}
export function notation(before,move,after){
 const {from,to,promote}=move,{board:b}=before.position;
 const kind=Math.abs(b[from]),names='  NBRQK';
 const end=after.result==='Checkmate'?'#':after.inCheck?'+':'';
 if(kind===KING&&Math.abs(to-from)===2)return (to>from?'O-O':'O-O-O')+end;
 const takes=b[to]||kind===PAWN&&from%8!==to%8;
 let head='';
 if(kind===PAWN){if(takes)head=square(from)[0];}
 else{
  head=names[kind];
  const rivals=before.moves.filter(m=>m.to===to&&m.from!==from&&b[m.from]===b[from]);
  if(rivals.length){
   const file=rivals.some(m=>m.from%8===from%8),rank=rivals.some(m=>(m.from>>3)===(from>>3));
   head+=file&&rank?square(from):square(from)[file?1:0];
  }
 }
 return head+(takes?'x':'')+square(to)+(promote?'='+names[promote]:'')+end;
}

// The save is a sequence of coordinates. Revalidate each move on replay so a
// broken save can never put the board in an impossible position.
export function begin(){
 const position=initial();
 return [{position,...inspect(position)}];
}
export function play(game,code){
 const before=game.at(-1),move=before.moves.find(m=>uci(m)===code);
 if(!move||before.result)return false;
 const position=apply(before.position,move);
 const after={position,...inspect(position,game.map(p=>p.key)),move};
 after.label=notation(before,move,after);
 game.push(after);
 return true;
}
export function replay(codes){
 const game=begin();
 if(Array.isArray(codes))for(const code of codes)if(!play(game,code))break;
 return game;
}

const value=[0,100,320,335,500,910,20000];
function score({board,turn}){
 let total=0,material=0,bishopsWhite=0,bishopsBlack=0;
 for(let i=0;i<64;i++){
  const p=board[i];
  if(!p)continue;
  const kind=Math.abs(p),side=Math.sign(p),r=i>>3,f=i%8;
  const centre=7-Math.abs(r-3.5)-Math.abs(f-3.5);
  if(kind!==KING)material+=value[kind];
  let bonus=0;
  if(kind===PAWN){
   const advance=side===1?6-r:r-1;
   bonus=centre*4+advance*advance*3;
   // Contest the central files and avoid exposing a castled king too early.
   if(f===3||f===4)bonus+=Math.min(advance,2)*12;
   else if(f<=1||f>=6)bonus-=Math.min(advance,2)*6;
  }
  if(kind===KNIGHT)bonus=centre*10;
  if(kind===BISHOP){
   bonus=centre*5;
   if(side===1)bishopsWhite++;else bishopsBlack++;
  }
  if(kind===ROOK&&(side===1?r===1:r===6))bonus=20;
  total+=side*(value[kind]+bonus);
 }
 for(const side of [1,-1]){
  const i=board.indexOf(side*KING),r=i>>3,f=i%8;
  if(material<2500)total+=side*10*(7-Math.abs(r-3.5)-Math.abs(f-3.5));
  else if(r===(side===1?7:0))total+=side*([2,6].includes(f)?48:10);
 }
 return turn*(total+(bishopsWhite>=2?28:0)-(bishopsBlack>=2?28:0));
}
function priority(p,m){
 const victim=Math.abs(p.board[m.to]);
 return (victim?10*value[victim]-value[Math.abs(p.board[m.from])]/100:0)+value[m.promote||0]*10;
}
// Each completed depth replaces the last. A deadline can end the search
// between any two nodes without returning half of a comparison.
export function choose(pos,level=1,history=[],budget=[85,270,720][level],random=Math.random){
 const root=inspect(pos,history);
 if(root.result)return null;
 const deadline=performance.now()+budget,timeout={},mate=100000;
 let nodes=0;
 const visited=new Map();
 for(const key of history)visited.set(key,(visited.get(key)||0)+1);
 visited.set(root.key,(visited.get(root.key)||0)+1);
 function search(p,depth,alpha,beta,ply){
  if((++nodes&63)===0&&performance.now()>deadline)throw timeout;
  let moves=legal(p);
  const inCheck=check(p);
  if(!moves.length)return inCheck?ply-mate:0;
  if(p.quiet>=100||dead(p))return 0;
  const key=signature(p,moves),count=visited.get(key)||0;
  if(count>=2)return 0;
  let best=-Infinity;
  if(depth<=0){
   const standing=score(p);
   if(level<2||depth<=-3)return standing;
   if(!inCheck){
    // Avoid ending the strongest rival's assessment halfway through a trade.
    if(standing>=beta)return standing;
    best=standing;
    alpha=Math.max(alpha,standing);
    moves=moves.filter(m=>m.promote||p.board[m.to]||m.to===p.ep&&Math.abs(p.board[m.from])===PAWN);
   }
  }
  visited.set(key,count+1);
  moves.sort((a,b)=>priority(p,b)-priority(p,a));
  for(const move of moves){
   const v=-search(apply(p,move),depth-1,-beta,-alpha,ply+1);
   best=Math.max(best,v);
   alpha=Math.max(alpha,best);
   if(alpha>=beta)break;
  }
  if(count)visited.set(key,count);else visited.delete(key);
  return best;
 }
 const list=root.moves.map(m=>({m,noise:Math.round((random()-.5)*[175,24,7][level]),rank:priority(pos,m)}));
 list.sort((a,b)=>b.rank-a.rank);
 let answer=list[0].m;
 try{
  for(let d=1;d<=[1,2,5][level];d++){
   let top=-Infinity,choice;
   for(const item of list){
    item.rank=item.noise-search(apply(pos,item.m),d-1,-Infinity,item.noise-top,1);
    if(item.rank>top){top=item.rank;choice=item.m;}
   }
   answer=choice;
   if(top>mate-100)break;
   list.sort((a,b)=>b.rank-a.rank);
  }
 }catch(error){if(error!==timeout)throw error;}
 return answer;
}
// Serve as a module worker too. Leaving the game or undoing a move terminates
// the worker. Browsers without worker support can use a shorter local search.
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=({data})=>self.postMessage(choose(data.position,data.level,data.history));
}
