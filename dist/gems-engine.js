// Fixed-orientation shapes. The first occupied square is the tap anchor.
const silhouettes=['1','11','111','1111','11111','11/11','111/111/111',
 '10/11','100/111','100/100/111','111/010','110/011','011/110','111/111','001/111','010/111/010'];
const patterns=[];
for(const [id,shape] of silhouettes.entries()){
 let rows=shape.split('/');
 for(let turn=0;turn<4;turn++){
  const key=rows.join('/');
  if(!patterns.some(p=>p.key===key)){
   const cells=[];
   rows.forEach((row,y)=>[...row].forEach((v,x)=>{if(v==='1')cells.push([x,y]);}));
   patterns.push({key,cells,w:rows[0].length,h:rows.length,id});
  }
  rows=Array.from(rows[0],(_,i)=>rows.map(row=>row[i]).reverse().join(''));
 }
}
export const shapes=patterns;
const lines=Array.from({length:20},(_,i)=>Array.from({length:10},(_,k)=>i<10?i*10+k:k*10+i-10));
export function footprint(piece,x,y){
 if(!piece||!Number.isInteger(x)||!Number.isInteger(y))return null;
 const shape=shapes[piece.shape];
 if(x<0||y<0||x+shape.w>10||y+shape.h>10)return null;
 return shape.cells.map(([a,b])=>(y+b)*10+x+a);
}
export function fits(board,piece){
 if(!piece)return false;
 const shape=shapes[piece.shape];
 for(let y=0;y<=10-shape.h;y++)for(let x=0;x<=10-shape.w;x++){
  if(shape.cells.every(([a,b])=>!board[(y+b)*10+x+a]))return true;
 }
 return false;
}
function draw(board,random){
 const choice=items=>items[Math.floor(random()*items.length)];
 const pick=()=>Math.floor(random()*shapes.length);
 // Guarantee a legal opening on each new tray. Planning still matters for
 // the other two pieces, which stay in the tray until played.
 const available=shapes.map((_,shape)=>shape).filter(shape=>fits(board,{shape}));
 const rack=[choice(available),pick(),pick()];
 if(rack.every(n=>shapes[n].cells.length>4))rack[2]=choice([0,1,2,3]);
 const index=Math.floor(random()*3);
 [rack[index],rack[0]]=[rack[0],rack[index]];
 return rack.map(shape=>({shape,colour:1+Math.floor(random()*6)}));
}
export function fresh(random=Math.random){
 const board=Array(100).fill(0);
 return {board,rack:draw(board,random),score:0,lines:0,streak:0};
}
export function valid(g){
 return !!g&&Array.isArray(g.board)&&g.board.length===100&&
  g.board.every(c=>Number.isInteger(c)&&c>=0&&c<=6)&&
  Array.isArray(g.rack)&&g.rack.length===3&&g.rack.some(Boolean)&&g.rack.every(p=>p===null||
   p&&Number.isInteger(p.shape)&&!!shapes[p.shape]&&Number.isInteger(p.colour)&&p.colour>=1&&p.colour<=6)&&
  [g.score,g.lines,g.streak].every(n=>Number.isSafeInteger(n)&&n>=0);
}
export const stuck=g=>!g.rack.some(p=>fits(g.board,p));
export function preview(g,index,x,y){
 const piece=g.rack[index],cells=footprint(piece,x,y);
 if(!cells||cells.some(i=>g.board[i]))return null;
 const full=lines.filter(line=>line.every(i=>g.board[i]||cells.includes(i)));
 return {cells,clear:[...new Set(full.flat())],count:full.length};
}
export function place(g,index,x,y,random=Math.random){
 const move=preview(g,index,x,y);
 if(!move)return null;
 const {cells,clear,count}=move,board=g.board.slice();
 for(const i of cells)board[i]=g.rack[index].colour;
 for(const i of clear)board[i]=0;
 const rack=g.rack.slice();rack[index]=null;
 const streak=count?g.streak+1:0;
 const gain=cells.length+10*count*count+5*Math.max(0,streak-1);
 const game={board,rack:rack.some(Boolean)?rack:draw(board,random),score:g.score+gain,lines:g.lines+count,streak};
 return {game,gain,...move};
}
