// Fireflies are laid out row by row. Keep the colour and the identity of
// the moonlit firefly separate so the halo falls along with its owner.
const side = 6, count = side*side, colours = 5;
const ids = Array.from({length:count},(_,i)=>i);
const inside = i => Number.isInteger(i) && i>=0 && i<count;
const neighbours = ids.map(i=>[
  i%side<side-1 ? i+1 : -1, i+side, i%side ? i-1 : -1, i-side
].filter(inside));
const linked = (cells,i) => neighbours[i].some(j=>cells[i]===cells[j]);
const playable = cells => ids.some(i=>linked(cells,i));
const validCells = cells => Array.isArray(cells) && cells.length===count &&
  ids.every(i=>Number.isInteger(cells[i]) && cells[i]>=0 && cells[i]<colours);

export function validBoard(board) {
  return !!board && inside(board.moon) && validCells(board.cells) && playable(board.cells);
}

function sample(rng,limit) {
  const x = rng();
  return x>=0 && x<1 ? Math.floor(x*limit) : 0;
}

export function newBoard(rng=Math.random) {
  const cells = ids.map(()=>sample(rng,colours));
  // The opening board always teaches a loop with a moon on its perimeter.
  const start = sample(rng,side-1)*side + sample(rng,side-1);
  const corners = [start,start+1,start+side+1,start+side];
  for (const i of corners) cells[i] = cells[start];
  return {cells, moon:corners[sample(rng,corners.length)]};
}

// A loop may start halfway along a chain. Only the final cell may repeat,
// and the enclosed part must make at least four orthogonal steps.
function shape(path,cells) {
  if (!Array.isArray(path) || path.length>count+1) return null;
  const seen = new Set();
  for (let j=0;j<path.length;j++) {
    const i = path[j];
    if (!inside(i) || (cells && cells[i]!==cells[path[0]])) return null;
    if (j && !neighbours[path[j-1]].includes(i)) return null;
    if (seen.has(i)) return j===path.length-1 && j-path.indexOf(i)>=4 ? 'loop' : null;
    seen.add(i);
  }
  return 'open';
}

export function isLoop(path) {
  return shape(path)==='loop';
}

export function extend(cells,path,index) {
  if (!validCells(cells) || !inside(index)) return path;
  const kind = shape(path,cells);
  if (!kind) return path;
  if (path.at(-2)===index) return path.slice(0,-1);
  if (kind==='loop') return path;
  if (path.length && (!neighbours[path.at(-1)].includes(index) || cells[index]!==cells[path[0]])) return path;
  return [...path,index];
}

export function clearIds(cells,path) {
  const kind = validCells(cells) && shape(path,cells);
  if (!kind || path.length<2) return [];
  return kind==='loop' ? ids.filter(i=>cells[i]===cells[path[0]]) : path.slice();
}

export function play(board,path,moons=0,rng=Math.random) {
  if (!validBoard(board) || !Number.isSafeInteger(moons) || moons<0 || typeof rng!=='function') return null;
  const cleared = clearIds(board.cells,path);
  if (!cleared.length) return null;
  const gone = new Set(cleared);
  const cells = Array(count), sources = Array(count);
  for (let x=0;x<side;x++) {
    // Pack each column from the bottom. Negative sources are spawn positions
    // above the top edge, with -6 to -1 representing the first hidden row.
    let to = count-side+x;
    for (let from=to;from>=0;from-=side) {
      if (gone.has(from)) continue;
      cells[to] = board.cells[from];
      sources[to] = from;
      to -= side;
    }
    for (let from=x-side;to>=0;from-=side,to-=side) {
      cells[to] = sample(rng,colours);
      sources[to] = from;
    }
  }

  // Repair a blocked refill in one step without moving any surviving flies.
  const reshuffled = !playable(cells);
  if (reshuffled) {
    const fresh = sources.findIndex(i=>i<0);
    cells[fresh] = cells[neighbours[fresh][0]];
  }
  const caught = gone.has(board.moon);
  let moon = sources.indexOf(board.moon);
  if (caught) {
    const choices = ids.filter(i=>i!==board.moon && linked(cells,i));
    moon = choices[sample(rng,choices.length)];
  }
  const points = cleared.length + (caught ? 5 : 0) + (caught && moons%5===4 ? 15 : 0);
  return {board:{cells,moon},cleared,sources,points,loop:isLoop(path),caught,reshuffled};
}

// Search each connected group once. Returning to a cell on the current
// branch reveals a loop. Otherwise keep a long playable chain as the hint.
export function hint(cells) {
  if (!validCells(cells)) return [];
  const seen = new Set();
  let best = [];
  function visit(path) {
    const end = path.at(-1);
    seen.add(end);
    if (path.length>=2 && path.length>best.length) best=path;
    for (const i of neighbours[end]) {
      if (cells[i]!==cells[end] || i===path.at(-2)) continue;
      const start = path.indexOf(i);
      if (start>=0) return [...path.slice(start),i];
      if (!seen.has(i)) {
        const loop = visit([...path,i]);
        if (loop) return loop;
      }
    }
  }
  for (const i of ids) {
    if (seen.has(i)) continue;
    const loop = visit([i]);
    if (loop) return loop;
  }
  return best;
}
