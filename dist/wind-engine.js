// Each line starts with the full rack. The remaining words form
// the puzzle in placement order. Try the most compact crossings first.
const summits = [
  [
    'STONE TONE NEST SENT SET',
    'PLANT PLAN PANT ANT TAN',
    'PEACH CHEAP EACH CAP PEA',
    'SMILE MILE LIME SLIM ELM',
    'CLOUD COULD LOUD DUO COD',
    'HEART EARTH HEAT EAR RAT'
  ],
  [
    'DREAM READ MADE RAM DAME RED',
    'CHAIR HAIR RICH AIR CHAR CAR',
    'BREAD BEAR DARE DEAR RED BARE',
    'TRAIL TAIL LIAR RAIL ART AIR',
    'GRAPE PAGE PEAR RAGE PEA GAP',
    'WATER WEAR TEAR RATE ART ARE'
  ],
  [
    'GARDEN DANGER ANGER READ GEAR GRADE',
    'CASTLE CLEAT SCALE LEAST EAT SET',
    'SUMMER MUSE USER MUM USE SURE',
    'FLOWER LOWER WOLF ROLE OWL FEW',
    'POCKET KEPT POET PECK POT COT',
    'WINTER WRITE TWIN WINE WENT NEW'
  ],
  [
    'BRIDGE RIDGE DIRE RIB BIRD BRED BID',
    'ORANGE RANGE ANGER GORE GEAR EGO GONE',
    'PLANET PLANE LEAPT PANEL LATE PALE PEN',
    'CANDLE CLEAN DANCE LEND LEAD CAN LACE',
    'SILVER LIVER LIVES RISE LIE SIR ISLE',
    'MARKET MAKER TAKER TAKE MAKE TEA ARM'
  ],
  [
    'HARVEST TEA STARE SAT EAR HEART SHE',
    'THUNDER DUE HEN HUNT HURT HUT HERD',
    'PICTURE TIP TRUCE CITE PIER ICE PET',
    'HARMONY MAY ANY ARMY HAM ARM MANY',
    'SUNRISE RUN USE RISE SIREN USER RINSE',
    'LANTERN NET LATER NEAR RENTAL REAL RENT'
  ],
  [
    'SPARROW PAW WRAP RAP WAR ROW SWAP SAW',
    'CRYSTAL ACT CAT LAST SALT SAT SAY TRY',
    'JOURNEY JOY YOUR YOU RUN ONE ORE ENJOY',
    'CAPTURE CUT TRACE CURE REACT CUP PACE ACE',
    'DIAMOND ADD DAD ODD MOAN AND DID MIND',
    'BLANKET BAT TABLE TEN LATE TAKEN BELT LEAK'
  ]
];

// Coordinates can be negative until the final trim. A stride of 32 keeps
// every neighbour distinct even while testing out-of-bounds placements.
const key=(x,y)=>32*y+x;
// Campaign puzzles have a fixed word order. In endless play the search can
// choose any remaining word in the family, with a bound on search nodes.
export function buildCrossword(rack,pool,vertical,{target=pool.length+1,random,budget=Infinity}={}){
  const root={text:rack,x:0,y:0,dx:+!vertical,dy:+vertical};
  const grid=new Map();
  const words=[root];
  for(let i=0;i<rack.length;i++)grid.set(key(i*root.dx,i*root.dy),rack[i]);
  function candidate(text,x,y,dx,dy,box){
    const minX=Math.min(box.minX,x),minY=Math.min(box.minY,y);
    const maxX=Math.max(box.maxX,x+dx*(text.length-1)),maxY=Math.max(box.maxY,y+dy*(text.length-1));
    const w=maxX-minX+1,h=maxY-minY+1;
    if(w>8 || h>8)return;
    const start=key(x,y),step=key(dx,dy),side=key(dy,dx);
    if(grid.has(start-step)||grid.has(start+text.length*step))return;
    const additions=[];
    for(let i=0;i<text.length;i++){
      const k=start+i*step;
      if(grid.has(k)){
        if(grid.get(k)!==text[i] || grid.has(k-step) || grid.has(k+step))return;
      }else{
        if(grid.has(k-side)||grid.has(k+side))return;
        additions.push([k,text[i]]);
      }
    }
    if(random && !additions.length)return;
    const crosses=text.length-additions.length;
    const score=22*crosses-w*h-2*Math.abs(w-h)+(random?random()*27+text.length*1.6:0);
    return {word:{text,x,y,dx,dy},box:{minX,minY,maxX,maxY},additions,score};
  }
  function finishable(box){
    // Leave at least one letter exclusive to each word, regardless of solve order.
    if(grid.size<(box.maxX-box.minX+1)*(box.maxY-box.minY+1)*.35)return false;
    const owners=new Map();
    for(const word of words){
      const start=key(word.x,word.y),step=key(word.dx,word.dy);
      for(let i=0;i<word.text.length;i++){
        const cell=start+i*step;
        owners.set(cell,owners.has(cell)?null:word);
      }
    }
    const unique=new Set(owners.values());
    return words.every(w=>unique.has(w));
  }
  function placements(text,box,choices){
    for(const parent of words){
      const {dx:dy,dy:dx}=parent;
      for(let i=0;i<parent.text.length;i++){
        for(let j=0;j<text.length;j++){
          if(parent.text[i]!==text[j])continue;
          const x=parent.x+i*dy-j*dx,y=parent.y+i*dx-j*dy;
          const item=candidate(text,x,y,dx,dy,box);
          if(item)choices.push(item);
        }
      }
    }
  }
  function search(box){
    if(--budget<0)return;
    if(words.length===target)return !random||finishable(box)?box:undefined;
    const choices=[];
    if(random){
      for(const text of pool){
        if(!words.some(w=>w.text===text))placements(text,box,choices);
      }
    }else placements(pool[words.length-1],box,choices);
    choices.sort((a,b)=>b.score-a.score);
    for(const choice of choices){
      if(budget<=0)break;
      for(const [k,ch] of choice.additions)grid.set(k,ch);
      words.push(choice.word);
      const found=search(choice.box);
      if(found)return found;
      words.pop();
      for(const [k] of choice.additions)grid.delete(k);
    }
  }
  const box=search({minX:0,minY:0,maxX:root.dx*(rack.length-1),maxY:root.dy*(rack.length-1)});
  if(!box)return;
  const {minX,minY,maxX,maxY}=box;
  for(const w of words){w.x-=minX;w.y-=minY}
  return {rack,width:maxX-minX+1,height:maxY-minY+1,words};
}

export const levels=summits.flatMap(group=>group.map((line,j)=>{
  const [rack,...pool]=line.split(' ');
  const board=buildCrossword(rack,pool,j%2===1);
  if(!board)throw Error('Cannot place '+rack);
  return board;
}));
