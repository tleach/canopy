// Centred rows on successive ledges. Half-tile horizontal offsets allow
// one piece to cover the neighbouring halves of two tiles below it.
const rows=[
  [[4,6,6,6,4],[0,2,2,2,0]],
  [[5,7,7,7,7,5],[0,3,5,5,3,0],[0,0,1,1,0,0]],
  [[4,6,8,8,8,6,4],[0,4,6,6,6,4,0],[0,0,3,4,3,0,0]]
];
export const faceCount=22;
export const layouts=rows.map((layers,difficulty)=>{
  const width=Math.max(...layers[0]),height=layers[0].length;
  const tiles=layers.flatMap((layer,z)=>layer.flatMap((n,y)=>
    Array.from({length:n},(_,i)=>({x:(width-n)/2+i,y,z}))));
  for(const t of tiles){
    t.above=[];
    tiles.forEach(({x,y,z},j)=>{
      if(y!==t.y)return;
      if(z>t.z&&Math.abs(t.x-x)<1)t.above.push(j);
      if(z===t.z&&x===t.x-1)t.left=j;
      if(z===t.z&&x===t.x+1)t.right=j;
    });
  }
  return {tiles,width,height,name:['Easy','Medium','Hard'][difficulty]};
});

export function free(board,layout,i){
  const t=layout.tiles[i];
  return !!t&&board[i]>=0&&(!t.above.some(j=>board[j]>=0))&&
    (!(board[t.left]>=0)||!(board[t.right]>=0));
}
export function matches(board,layout){
  const seen=new Map(),pairs=[];
  board.forEach((face,i)=>{
    if(!free(board,layout,i))return;
    if(!seen.has(face))seen.set(face,[]);
    const group=seen.get(face);
    for(const j of group)pairs.push([j,i]);
    group.push(i);
  });
  return pairs;
}
export function removePair(board,layout,a,b){
  if(a===b||!free(board,layout,a)||!free(board,layout,b)||board[a]!==board[b])return null;
  const next=board.slice();
  next[a]=next[b]=-1;
  return next;
}

function mix(items,rng){
  for(let i=items.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1));
    [items[i],items[j]]=[items[j],items[i]];
  }
  return items;
}

// Peel the exposed ends in legal pairs before placing any artwork. Later
// moves can leave a single vertical stack. If the remaining shape resists
// peeling, use a suffix of the full layout's guaranteed top-down path.
function plan(board,layout,rng){
  const left=board.slice(),path=[];
  while(left.some(v=>v>=0)){
    const open=left.flatMap((_,i)=>free(left,layout,i)?[i]:[]);
    if(open.length<2)return null;
    const [a,b]=mix(open,rng);
    left[a]=left[b]=-1;
    path.push([a,b]);
  }
  return path;
}
function guaranteed(layout,rng){
  const left=layout.tiles.map(()=>0),path=[];
  // Every full layer has an even number of tiles. Its last two can
  // always be taken from the ends, even when both share one row.
  while(left.includes(0)){
    const z=layout.tiles[left.lastIndexOf(0)].z;
    const open=left.flatMap((_,i)=>layout.tiles[i].z===z&&free(left,layout,i)?[i]:[]);
    const [a,b]=mix(open,rng);
    left[a]=left[b]=-1;
    path.push([a,b]);
  }
  return path;
}
function fill(layout,shape,faces,rng){
  let path;
  for(let trial=0;trial<8&&!path;trial++)path=plan(shape,layout,rng);
  if(!path)path=guaranteed(layout,rng).slice(shape.length/2-faces.length);
  const board=shape.map(()=>-1);
  path.forEach(([a,b],i)=>{board[a]=board[b]=faces[i];});
  return {board,path};
}
export function deal(layout,rng=Math.random){
  const faces=[];
  while(faces.length<layout.tiles.length/2){
    faces.push(...mix(Array.from({length:faceCount},(_,i)=>i),rng));
  }
  // Easy has unique pairs, so every available match is safe.
  return fill(layout,layout.tiles.map(()=>0),mix(faces.slice(0,layout.tiles.length/2),rng),rng);
}
export function reshuffle(board,layout,rng=Math.random){
  const faces=board.filter(v=>v>=0).sort((a,b)=>a-b).filter((_,i)=>i%2===0);
  return fill(layout,board,mix(faces,rng),rng);
}
export function valid(board,layout){
  if(!layout||!Array.isArray(board)||board.length!==layout.tiles.length)return false;
  const counts=Array(faceCount).fill(0);
  for(const face of board){
    if(!Number.isInteger(face)||face< -1||face>=faceCount)return false;
    if(face>=0)counts[face]++;
  }
  return counts.every(n=>n%2===0&&n<=4)&&layout.tiles.every((t,i)=>
    board[i]>=0||t.above.every(j=>board[j]<0));
}
