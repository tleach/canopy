import {randomStream} from './endless.js';
import {buildCrossword} from './wind-engine.js';
import {families} from './wind-lexicon.js';

const decks={
  mixed:families,
  easy:families.filter(line=>line.indexOf(' ')===5),
  normal:families.filter(line=>line.indexOf(' ')===6),
  hard:families.filter(line=>line.indexOf(' ')===7)
};
const salt={mixed:1024,easy:1025,normal:1026,hard:1027};

function shuffle(list,random){
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}

// Deal every distinct set of letters once before reusing any. The second
// shuffle changes order within small blocks on later passes. Keeping each
// block together prevents a quick repeat when two passes meet.
function family(seed,round,difficulty){
  const deck=shuffle([...decks[difficulty]],randomStream(seed,0,salt[difficulty]));
  const index=(round-1)%deck.length,pass=Math.floor((round-1)/deck.length);
  const start=Math.floor(index/24)*24;
  const block=shuffle(deck.slice(start,start+24),randomStream(seed,pass,salt[difficulty]+start+64));
  const line=block[index-start];
  const [rack,...pool]=line.split(' ');
  // Flip the full word each time its rack returns so even a lucky draw
  // of the same words cannot recreate the previous crossword.
  const across=randomStream(seed,families.indexOf(line),salt[difficulty]+2048)()<.5;
  return {rack,pool,vertical:across===Boolean(pass%2)};
}

export function generateWind(seed,round,difficulty='mixed'){
  const {rack,pool,vertical}=family(seed,round,difficulty);
  const random=randomStream(seed,round,salt[difficulty]+512);
  const target=rack.length+(rack.length>5 && random()<.45?1:0);
  // Try different word subsets and crossing locations. The same
  // round always consumes the same random choices on every device.
  for(let attempt=0;attempt<3;attempt++){
    const board=buildCrossword(rack,pool,vertical,{target,random,budget:32});
    if(board)return board;
  }
  // All families are also tested with this compact, deterministic strategy.
  return buildCrossword(rack,pool,vertical,{target:rack.length,random:()=>0,budget:64});
}
