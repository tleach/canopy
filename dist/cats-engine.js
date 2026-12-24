// The puzzle uses row-major cell indices. Each region is orthogonally connected.
export function conflict(a,b,{size:n,regions}){
  if(a===b||!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>=n*n||b>=n*n)return false;
  const dy=Math.abs(Math.floor(a/n)-Math.floor(b/n)),dx=Math.abs(a%n-b%n);
  return dx===0||dy===0||(dx===1&&dy===1)||regions[a]===regions[b];
}

// A row contributes exactly one cat. Track the occupied columns and regions
// with bit sets. Only the previous row can touch this row diagonally.
export function solve({size:n,regions},limit=2){
  const found=[],path=[];
  if(!Number.isInteger(n)||n<5||n>8||regions?.length!==n*n||!(limit>0))return found;
  const all=(1<<n)-1;
  const remaining=Array(n+1).fill(0);
  for(let i=regions.length-1;i>=0;i--){
    const r=regions[i],row=Math.floor(i/n);
    if(!Number.isInteger(r)||r<0||r>=n)return found;
    remaining[row]|=remaining[row+1]|(1<<r);
  }
  function search(row,columns,used,adjacent){
    if(row===n){found.push(path.slice());return;}
    if((used|remaining[row])!==all)return;
    let available=all&~(columns|adjacent);
    while(available){
      const bit=available&-available;
      available^=bit;
      const i=row*n+31-Math.clz32(bit),region=1<<regions[i];
      if(region&used)continue;
      path[row]=i;
      search(row+1,columns|bit,used|region,(bit<<1)|(bit>>1));
      if(found.length>=limit)return;
    }
  }
  search(0,0,0,0);
  return found;
}

function random(seed){
  let state=(seed^Math.imul(Math.floor(seed/4294967296),0x9e3779b9))>>>0;
  return length=>{
    state=(state+0x6d2b79f5)>>>0;
    let x=state;
    x=Math.imul(x^x>>>15,x|1);
    x^=x+Math.imul(x^x>>>7,x|61);
    return Math.floor(((x^x>>>14)>>>0)*length/4294967296);
  };
}

// Plant one seed for each territory, then give each a neighbouring cell
// so a singleton cannot give the answer away. Sampling exposed edges rather
// than cells favours filling in concave corners, keeping regions compact.
function grow(n,neighbours,draw){
  const regions=Array(n*n).fill(-1),counts=Array(n).fill(0),edges=[];
  // Each edge is encoded as (source region, target cell).
  const area=n*n;
  const claim=(i,r)=>{
    regions[i]=r;
    counts[r]++;
    for(const j of neighbours[i])if(regions[j]===-1)edges.push(r*area+j);
  };
  const cells=Array.from({length:n*n},(_,i)=>i);
  for(let r=0;r<n;r++){
    const i=draw(cells.length);
    claim(cells[i],r);
    cells[i]=cells.at(-1);
    cells.pop();
  }
  for(let r=0;r<n;r++){
    const i=regions.indexOf(r);
    const free=neighbours[i].filter(j=>regions[j]===-1);
    if(!free.length)return null;
    claim(free[draw(free.length)],r);
  }
  while(edges.length){
    const e=draw(edges.length),edge=edges[e],target=edge%area;
    edges[e]=edges.at(-1);
    edges.pop();
    if(regions[target]===-1)claim(target,Math.floor(edge/area));
  }
  if(Math.max(...counts)>n*2.7)return null;
  return regions;
}

// A hard attempt cap keeps generation bounded even on a phone. Rotate or
// reflect a known unique layout when all attempts fail. Its solution is
// computed by the same solver, never inferred from its orientation.
const reserves={
  5:'2444322433000310001101111',
  6:'111555031122031122033144003144333444',
  7:'4000533440053340005331111553222255326666536666633',
  8:'6222433366224333666043336660444376604444777044145570411155000111'
};
function reserve(n,draw){
  const orientation=draw(8);
  return Array.from({length:n*n},(_,i)=>{
    let x=i%n,y=Math.floor(i/n);
    if(orientation&1)x=n-1-x;
    if(orientation&2)y=n-1-y;
    return Number(reserves[n][orientation&4?x*n+y:y*n+x]);
  });
}

export function generate(n,seed){
  if(!Number.isInteger(n)||n<5||n>8)throw new RangeError('Choose a board size from 5 to 8');
  if(!Number.isSafeInteger(seed)||seed<1)throw new RangeError('Choose a positive seed');
  const draw=random(seed);
  const neighbours=Array.from({length:n*n},(_,i)=>[i-1,i+1,i-n,i+n].filter(j=>
    j>=0&&j<n*n&&Math.abs(i%n-j%n)<=1));
  for(let k=0;k<768;k++){
    const regions=grow(n,neighbours,draw);
    if(!regions)continue;
    const solutions=solve({size:n,regions});
    if(solutions.length===1)return {size:n,regions,solution:solutions[0]};
  }
  const regions=reserve(n,draw);
  return {size:n,regions,solution:solve({size:n,regions})[0]};
}
