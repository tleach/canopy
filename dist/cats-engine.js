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
  if(!Number.isInteger(n)||n<5||n>10||regions?.length!==n*n||!(limit>0))return found;
  const all=(1<<n)-1;
  const remaining=Array(n+1).fill(0);
  for(let i=regions.length-1;i>=0;i--){
    const r=regions[i],row=Math.floor(i/n);
    if(!Number.isInteger(r)||r<0||r>=n)return found;
    remaining[row]|=remaining[row+1]|(1<<r);
  }
  // A patch confined to one row or column reserves that entire line.
  // Prune those cells before searching, especially on the wider quilts.
  const allowed=Array(n).fill(all),rows=Array(n).fill(0),cols=Array(n).fill(0);
  for(let i=0;i<regions.length;i++){
    rows[regions[i]]|=1<<Math.floor(i/n);
    cols[regions[i]]|=1<<(i%n);
  }
  for(let r=0;r<n;r++){
    const row=rows[r],col=cols[r];
    if(!row)return [];
    if((row&(row-1))===0)allowed[31-Math.clz32(row)]&=col;
    if((col&(col-1))===0){
      for(let y=0;y<n;y++)if(!(row&(1<<y)))allowed[y]&=~col;
    }
  }
  if(allowed.includes(0))return [];
  function search(row,columns,used,adjacent){
    if(row===n){found.push(path.slice());return;}
    if((used|remaining[row])!==all)return;
    let available=allowed[row]&~(columns|adjacent);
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

// Grow patches along shared edges to keep them connected. On the largest
// boards a mix of small and large patches makes a unique solution far more
// likely. Stop small patches at two cells, or one for a single starting clue.
function grow(n,neighbours,draw,single){
  const small=n>=9?Math.floor(n/2):single?1:0;
  const regions=Array(n*n).fill(-1),counts=Array(n).fill(0),edges=[];
  // Each edge is encoded as (source region, target cell).
  const area=n*n;
  const claim=(i,r)=>{
    regions[i]=r;
    counts[r]++;
    if(r>=small)for(const j of neighbours[i])if(regions[j]===-1)edges.push(r*area+j);
  };
  const cells=Array.from({length:n*n},(_,i)=>i);
  for(let r=0;r<n;r++){
    const i=draw(cells.length);
    claim(cells[i],r);
    cells[i]=cells.at(-1);
    cells.pop();
  }
  for(let r=0;r<n;r++){
    if(single&&r===0)continue;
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
  if(regions.includes(-1)||Math.max(...counts)>n*(n>=9?4.2:single?3.5:2.7))return null;
  return regions;
}

// A hard attempt cap keeps generation bounded even on a phone. Rotate or
// reflect a known unique layout when all attempts fail. Its solution is
// computed by the same solver, never inferred from its orientation.
const reserves={
  5:'2444322433000310001101111',
  6:'111555031122031122033144003144333444',
  7:'4000533440053340005331111553222255326666536666633',
  8:'6222433366224333666043336660444376604444777044145570411155000111',
  9:'444445116444455556444555555484537225488837777488877777888777777888777777008888777',
  10:'9995555555999555511599988888889996888888999668888099666888709666688877936648887793664288779666628877'
};
const starters={
  5:'1111121114224143240432444',
  6:'441111245111245511220551233355333355',
  7:'1553333154443615446661546666102266212222221222222',
  8:'6666661166666661066666637766666377762233774442335522223352222233',
  9:'066666888666666888666666888633655888555555888115555444555555744555557772555557772',
  10:'0777777778777776888877777688885557668888556666888899666688889966628888999992884499999938819999993881'
};
function reserve(n,draw,single){
  const map=(single?starters:reserves)[n];
  const orientation=draw(8);
  return Array.from({length:n*n},(_,i)=>{
    let x=i%n,y=Math.floor(i/n);
    if(orientation&1)x=n-1-x;
    if(orientation&2)y=n-1-y;
    return Number(map[orientation&4?x*n+y:y*n+x]);
  });
}

export function generate(n,seed,single=false){
  if(!Number.isInteger(n)||n<5||n>10)throw new RangeError('Choose a board size from 5 to 10');
  if(!Number.isSafeInteger(seed)||seed<1)throw new RangeError('Choose a positive seed');
  const draw=random(seed);
  const neighbours=Array.from({length:n*n},(_,i)=>[i-1,i+1,i-n,i+n].filter(j=>
    j>=0&&j<n*n&&Math.abs(i%n-j%n)<=1));
  // v9 quilts are stored by seed. Keep their attempt limit, random choices
  // and ordering unchanged for sizes 5–8 without a singleton.
  const attempts=n>=9?1536:768;
  for(let k=0;k<attempts;k++){
    const regions=grow(n,neighbours,draw,single);
    if(!regions)continue;
    const solutions=solve({size:n,regions});
    if(solutions.length===1)return {size:n,regions,solution:solutions[0]};
  }
  const regions=reserve(n,draw,single);
  return {size:n,regions,solution:solve({size:n,regions})[0]};
}
