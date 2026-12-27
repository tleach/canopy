// Board generation uses its own repeatable stream, independent of animations,
// wheel shuffles or hints. Mix both parts of the round number for long runs.
export function randomStream(seed,round,salt=0) {
  function mix(x) {
    x=Math.imul(x^x>>>16,0x7feb352d);
    x=Math.imul(x^x>>>15,0x846ca68b);
    return (x^x>>>16)>>>0;
  }
  let state=mix(mix(seed+0x9e3779b9)^mix(round)^mix(salt+0x63d83595)^mix(Math.floor(round/4294967296)+9));
  return () => {
    state=(state+0x9e3779b9)>>>0;
    return mix(state)/4294967296;
  };
}

const standardModes={mixed:'Mixed',easy:'Easy',normal:'Normal',hard:'Hard'};
const count=n=>Number.isSafeInteger(n)&&n>=0;
const freshSeed=()=>Math.floor(Math.random()*4294967296);

// Persist one board per difficulty. Keeping the board as well as its seed
// preserves an unfinished puzzle even after the generator or dictionary changes.
export function endlessModes(data,generate,validBoard,names=standardModes) {
  const modes=Object.keys(names);
  const prior=data.endless;
  const seed=count(prior?.seed)&&prior.seed<=0xffffffff ? prior.seed : freshSeed();
  const runs={};
  for(const mode of modes){
    const run=prior?.runs?.[mode];
    if(!count(run?.round)||!run.round||!count(run.solved)||run.solved>run.round)continue;
    if(!validBoard(run.board))continue;
    runs[mode]={round:run.round,solved:run.solved,done:run.done===true,board:run.board,progress:run.progress};
  }
  const state=data.endless={seed,runs,active:modes.includes(prior?.active)&&runs[prior.active]?prior.active:''};

  function select(mode,advance=false) {
    if(!modes.includes(mode))return;
    const prev=runs[mode];
    if(!prev||advance){
      const round=(prev?.round||0)+1;
      const board=generate(seed,round,mode);
      runs[mode]={round,solved:prev?.solved||0,done:false,board,progress:null};
    }
    state.active=mode;
    return runs[mode];
  }
  return {
    select,
    campaign(){state.active='';},
    get current(){return runs[state.active];},
    get label(){return names[state.active];},
    get total(){return Object.values(runs).reduce((sum,r)=>sum+r.solved,0);},
    next(){return select(state.active,true);},
    complete(){
      const run=runs[state.active];
      if(run&&!run.done){run.done=true;run.solved++;}
    }
  };
}

const waves=[
  '<path d="M3 9c5-7 12 13 18 5M3 15c5 7 12-13 18-5"/>',
  '<path d="M5 18v-4h3v4z"/>',
  '<path d="M5 18v-4h3v4zM11 18v-9h3v9z"/>',
  '<path d="M5 18v-4h3v4zM11 18v-9h3v9zM17 18V4h3v14z"/>'
];
export function modePicker(state,kind,titleId,finished,names=standardModes) {
  const modes=Object.keys(names);
  const sizes=kind==='wind'?['5–7 letters','5 letters','6 letters','7 letters']:
    modes.map((_,i)=>i ? (i+4)+'×'+(i+4)+' grid' : '5×5 to '+(modes.length+3)+'×'+(modes.length+3));
  const total=Object.values(state.runs).reduce((sum,r)=>sum+r.solved,0);
  const markup=modes.map((mode,i)=>{
    const run=state.runs[mode];
    const here=state.active===mode;
    const action=!run?'Play':run.progress?.finished?'Next':here?'Continue':'Resume';
    return '<button data-difficulty="'+mode+'" class="difficulty" aria-current="'+here+'">'+
      '<svg viewBox="0 0 24 24" aria-hidden="true">'+waves[Math.min(i,waves.length-1)]+'</svg>'+
      '<span><strong>'+names[mode]+'</strong><small>'+sizes[i]+(run?' · '+run.solved+' solved':'')+'</small></span>'+
      '<span class="go">'+action+'</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>';
  }).join('');
  return '<h2 id="'+titleId+'">Endless play</h2><div class="endlessMenu"><p>Fresh puzzles are made on this device, even offline. Each difficulty keeps your place.</p>'+
    '<div class="difficultyList">'+markup+'</div>'+
    (total?'<div class="runCount">'+total+' endless '+(total===1?'puzzle':'puzzles')+' solved</div>':'')+
    (state.active&&!finished?'<button class="skip" data-action="skip">Skip this puzzle</button>':'')+'</div>';
}

export function skipPrompt(titleId,run){
  return '<h2 id="'+titleId+'">Skip puzzle '+run.round+'?</h2><div class="endlessMenu"><p>This replaces the current puzzle with a new one. Your solved count stays the same.</p>'+
    '<button class="skipNow" data-action="new">New puzzle</button><button class="skip" data-action="cancel">Keep playing</button></div>';
}
