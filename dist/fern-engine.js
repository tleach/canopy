const themes={
 'Woodland':'FERN GROVE ACORN BADGER OAKS GLEN BARK MAPLE ROBIN BRANCH HOLLOW PINECONE SQUIRREL WOODLAND LEAVES THICKET TOADSTOOL',
 'Rock pool':'CRAB SHELL SEAWEED URCHIN SHRIMP STARFISH PRAWN WINKLE TIDE LIMPET SNAIL ANEMONE PEBBLE ALGAE ROCKWEED MUSSEL BARNACLE',
 'Night sky':'VENUS ORBIT MARS MOON NEBULA COMET STAR PLANET SATURN ECLIPSE AURORA ROCKET COSMOS LUNAR GALAXY PLUTO JUPITER',
 'The bakery':'PASTRY SUGAR BUTTER BREAD CAKE ICING ROLL OVEN TART DOUGH FLOUR MIXER CRUST BISCUIT CINNAMON SOURDOUGH CROISSANT',
 'Under sail':'OARS SHIP MAST CABIN BUOY TACK HELM ANCHOR COMPASS RUDDER WIND YACHT HARBOUR VESSEL HORIZON CAPTAIN SPINNAKER',
 'Meadow':'HONEY DAISY PETAL THYME LARK FIELD SEED GRASS HARE POPPY CLOVER BADGER CRICKET LADYBIRD BUTTERFLY FLOWER BUTTERCUP',
 'Snow day':'SNOW BOOTS SKATE SLED FROST MITTEN SCARF SLOPE COSY SOCKS COCOA ICICLE BLIZZARD WINTER SLEIGH SNOWBALL FIREPLACE',
 'Wildlife':'ZEBRA RHINO TIGER LION HIPPO PANDA CHEETAH BEAR MONKEY SLOTH CAMEL WOLF OTTER LEMUR GIRAFFE ELEPHANT KANGAROO',
 'Orchestra':'HARP CELLO OBOE FLUTE DRUM VIOLA BASS HORN TUBA REED VIOLIN TRUMPET TROMBONE CLARINET CYMBALS BASSOON CONDUCTOR',
 'Spice rack':'CLOVE MINT SAGE BASIL ROSEMARY THYME CHILLI NUTMEG CUMIN SALT PEPPER GARLIC GINGER FENNEL PAPRIKA CORIANDER SAFFRON',
 'The garden':'SOIL RAKE POTATO WORM BULB COMPOST CARROT HOSE POND PEAS FENCE LILY WATER RADISH GREENHOUSE TOMATO SUNFLOWER',
 'High peaks':'TRAIL CRAG HIKE SNOW PEAK RIDGE PINE CAMP BOOTS MAPS LEDGE SUMMIT VALLEY MOUNTAIN CLIMBER BACKPACK GLACIER'
};
export const sizes=[8,10,12];
export const names=Object.keys(themes);
const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function mix(list,random){
 for(let i=list.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]];
 }
 return list;
}
// Store the actual selected segment, so even a chance second occurrence counts.
export function segment(n,start,end){
 if(![start,end].every(i=>Number.isInteger(i)&&i>=0&&i<n*n))return [];
 const dx=end%n-start%n,dy=Math.floor(end/n)-Math.floor(start/n);
 if(dx&&dy&&Math.abs(dx)!==Math.abs(dy))return [];
 const step=Math.sign(dx)+n*Math.sign(dy);
 return Array.from({length:Math.max(Math.abs(dx),Math.abs(dy))+1},(_,i)=>start+step*i);
}
function options(grid,n,word,dirs){
 const possible=[];
 for(let i=0;i<grid.length;i++)for(const [x,y] of dirs){
  const u=i%n+x*(word.length-1),v=Math.floor(i/n)+y*(word.length-1);
  if(u<0||u>=n||v<0||v>=n)continue;
  const path=segment(n,i,v*n+u);
  if(path.every((k,j)=>!grid[k]||word[j]===grid[k])&&path.some(k=>!grid[k]))possible.push(path);
 }
 return possible;
}
export function generate(n=10,theme='Woodland',random=Math.random){
 if(!sizes.includes(n)||!names.includes(theme))throw RangeError('Unknown puzzle');
 const count=n-2,words=mix(themes[theme].split(' ').filter(w=>w.length<=n),random).slice(0,count);
 const dirs=[[1,0],[0,1]];
 if(n>=10)dirs.push([1,1],[-1,1]);
 if(n===12)dirs.push([-1,0],[0,-1],[-1,-1],[1,-1]);
 const grid=Array(n*n).fill(''),paths=[];
 const longest=words.slice().sort((a,b)=>b.length-a.length);
 for(const word of longest){
  const places=options(grid,n,word,dirs);
  if(!places.length)break;
  const path=places[Math.floor(random()*places.length)];
  path.forEach((k,i)=>grid[k]=word[i]);
  paths[words.indexOf(word)]=path;
 }
 // Bounded fallback. There is always a free row for every target word.
 if(paths.filter(Boolean).length!==count){
  grid.fill('');
  const order=mix(Array.from({length:n},(_,i)=>i),random);
  words.forEach((word,i)=>{
   const at=n*order[i]+Math.floor(random()*(n-word.length+1));
   paths[i]=segment(n,at,at+word.length-1);
   paths[i].forEach((k,j)=>grid[k]=word[j]);
  });
 }
 return {n,theme,words,paths,grid:grid.map(c=>c||letters[Math.floor(random()*26)]).join(''),
  found:Array(count).fill(null),ms:0,started:false};
}
export function locate(game,from,to){
 const path=segment(game.n,from,to);
 if(path.length<2)return -1;
 const text=path.map(i=>game.grid[i]).join(''),reverse=[...text].reverse().join('');
 const index=game.words.findIndex(w=>w===text||w===reverse);
 if(index<0||game.found[index])return -1;
 game.found[index]=path;
 return index;
}
export function valid(g){
 if(!g||!sizes.includes(g.n)||!names.includes(g.theme)||typeof g.grid!=='string'||
  !/^[A-Z]+$/.test(g.grid)||g.grid.length!==g.n*g.n||!Number.isFinite(g.ms)||g.ms<0||
  typeof g.started!=='boolean'||![g.words,g.paths,g.found].every(a=>Array.isArray(a)&&a.length===g.n-2)||
  new Set(g.words).size!==g.words.length)return false;
 return g.words.every((word,i)=>{
  if(!themes[g.theme].split(' ').includes(word))return false;
  function reads(path,either){
   if(!Array.isArray(path)||path.length!==word.length)return false;
   const line=segment(g.n,path[0],path.at(-1)),txt=line.map(k=>g.grid[k]).join('');
   return line.every((k,j)=>path[j]===k)&&(txt===word||either&&txt===[...word].reverse().join(''));
  }
  return reads(g.paths[i],false)&&(g.found[i]===null||reads(g.found[i],true));
 });
}
