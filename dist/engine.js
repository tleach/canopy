// The last card in a pile is on top. up[i] is the index of the first
// face-up card in column i (zero for a fully exposed or empty column).
const suit = c => Math.floor(c / 13);
const rank = c => c % 13 + 1;
const top = cards => cards[cards.length - 1];
const columns = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
const homes = ['f0', 'f1', 'f2', 'f3'];
const copy = a => a.slice();
const fits = (card, below) => below === undefined
  ? rank(card) === 13
  : rank(card) + 1 === rank(below) && suit(card) % 2 !== suit(below) % 2;

function pile(state, key) {
  if (key === 'w') return state.waste;
  if (columns.includes(key)) return state.tab[+key[1]];
  if (homes.includes(key)) return state.home[+key[1]];
}

export function deal(seed = Math.floor(Math.random() * 2 ** 32), draw = 1) {
  // Seeded Fisher-Yates lets a replay recover the same deal without a server.
  let x = seed >>> 0;
  const stock = Array.from({length: 52}, (_, i) => i);
  for (let i = stock.length - 1; i > 0; i--) {
    x = (x + 0x6d2b79f5) >>> 0;
    let n = Math.imul(x ^ x >>> 15, 1 | x);
    n ^= n + Math.imul(n ^ n >>> 7, 61 | n);
    const j = Math.floor(((n ^ n >>> 14) >>> 0) * (i + 1) / 2 ** 32);
    [stock[i], stock[j]] = [stock[j], stock[i]];
  }
  const tab = columns.map(() => []);
  for (let row = 0; row < tab.length; row++) {
    for (let c = row; c < tab.length; c++) tab[c].push(stock.pop());
  }
  return {
    tab, stock, waste: [], home: homes.map(() => []), up: tab.map((_, i) => i),
    draw: draw === 3 ? 3 : 1, moves: 0, seed
  };
}

export function legal(state, move) {
  if (!move) return false;
  const {from, to} = move;
  if (from === 's') return to == null && (state.stock.length + state.waste.length > 0);
  const src = pile(state, from), dst = pile(state, to);
  if (!src?.length || !dst || src === dst || to === 'w') return false;
  const i = move.index ?? src.length - 1;
  if (!Number.isInteger(i) || i < 0 || i >= src.length) return false;
  if (from[0] === 't') {
    if (i < state.up[+from[1]]) return false;
    for (let j = i + 1; j < src.length; j++) if (!fits(src[j], src[j-1])) return false;
  } else if (i !== src.length - 1) return false;
  if (to[0] === 'f') {
    return i === src.length - 1 && suit(src[i]) === +to[1] && rank(src[i]) === dst.length + 1;
  }
  return fits(src[i], top(dst));
}

export function apply(state, move) {
  if (!legal(state, move)) return null;
  const next = {
    ...state, tab: state.tab.map(copy), home: state.home.map(copy), up: copy(state.up),
    stock: copy(state.stock), waste: copy(state.waste), moves: state.moves + 1
  };
  const {from, to} = move;
  if (from === 's') {
    if (!next.stock.length) {
      next.stock = next.waste.reverse();
      next.waste = [];
    } else {
      for (let n = 0; n < next.draw && next.stock.length; n++) next.waste.push(next.stock.pop());
    }
  } else {
    const src = pile(next, from);
    pile(next, to).push(...src.splice(move.index ?? src.length - 1));
    if (from[0] === 't') {
      const col = +from[1];
      if (next.up[col] && src.length === next.up[col]) next.up[col]--;
    }
  }
  return next;
}

export function won(state) {
  return state.home.every(cards => cards.length === 13);
}

function homeMove(state, from) {
  const src = pile(state, from);
  if (!src.length) return null;
  const to = homes[suit(top(src))];
  const move = {from, index: src.length - 1, to};
  return legal(state, move) ? move : null;
}

// On draw-three the accessible cards can change after a recycle. A pass
// is exhausted only when the exact stock/waste boundary repeats.
function canDrawToPlay(state) {
  const seen = new Set([state.stock.length]);
  while (legal(state, {from: 's'})) {
    state = apply(state, {from: 's'});
    if (seen.has(state.stock.length)) return false;
    seen.add(state.stock.length);
    if (homeMove(state, 'w') || columns.some(to => legal(state, {from: 'w', to}))) return true;
  }
  return false;
}

// Score purposeful moves. Avoid shuffling a King between empty spaces
// and avoid splitting runs unless the card uncovered can go straight home.
export function hints(state) {
  const ranked = [];
  const add = (move, score) => ranked.push({move, score});
  const kingWaiting = rank(top(state.waste)) === 13 ||
    state.tab.some((t, i) => state.up[i] > 0 && rank(t[state.up[i]]) === 13);

  for (const from of [...columns, 'w']) {
    const src = pile(state, from);
    if (!src.length) continue;
    const start = from === 'w' ? src.length - 1 : state.up[+from[1]];
    const reveal = from !== 'w' && start > 0;
    const toHome = homeMove(state, from);
    if (toHome) {
      const c = top(src), r = rank(c);
      // A low card or one no longer needed to support the opposite
      // colour can go home without cutting off a new tableau move.
      const safe = r <= 2 || state.home.every((row, i) =>
        i % 2 === suit(c) % 2 || row.length >= r - 1);
      add(toHome, reveal && start === src.length - 1 ? 125 : safe ? 105 : 40);
    }
    for (let index = start; index < src.length; index++) {
      for (const to of columns) {
        const move = {from, index, to};
        if (!legal(state, move)) continue;
        if (from === 'w') add(move, 85);
        else if (index === start) {
          if (reveal) add(move, 120 + start / 10);
          else if (rank(src[index]) !== 13) add(move, kingWaiting ? 90 : 52);
          else continue;
        } else {
          const exposed = src[index - 1];
          if (state.home[suit(exposed)].length + 1 !== rank(exposed)) continue;
          // Don't trade one ready-to-file card for another. Doing that
          // can put the reverse transfer at the top of the next hints.
          if (homeMove(state, to)) continue;
          add(move, 60);
        }
        // All empty columns are interchangeable.
        if (!pile(state, to).length) break;
      }
    }
  }
  // Bring a card back only if it immediately opens a hidden column.
  if (!ranked.length) {
    for (const from of homes) {
      const src = pile(state, from);
      if (!src.length || !state.tab.some((t, i) =>
        state.up[i] && fits(t[state.up[i]], top(src)))) continue;
      for (const to of columns) {
        const move = {from, index: src.length - 1, to};
        if (legal(state, move)) { add(move, 30); break; }
      }
    }
  }
  if (canDrawToPlay(state)) add({from: 's'}, 10);
  return ranked.sort((a, b) => b.score - a.score).map(item => item.move);
}

// Auto-finish only offers a verified route. Try home transfers through
// one complete stock cycle before parking a waste card on the tableau to
// change the order in a three-card deal. Each pass must advance the
// foundations or reduce the number of unplayed cards in the stock/waste.
export function finish(state) {
  if (state.up.some(Boolean)) return null;
  const path = [];
  while (!won(state)) {
    let move = columns.map(from => homeMove(state, from)).find(Boolean);
    let turns = 0;
    if (!move) {
      let scan = state, fallback = null;
      const seen = new Set();
      while (!seen.has(scan.stock.length)) {
        seen.add(scan.stock.length);
        move = homeMove(scan, 'w');
        if (move) break;
        if (scan.draw === 3 && !fallback && scan.waste.length) {
          const to = columns.find(to => legal(scan, {from: 'w', to}));
          if (to) fallback = {turns, move: {from: 'w', to, index: scan.waste.length - 1}};
        }
        if (!legal(scan, {from: 's'})) break;
        scan = apply(scan, {from: 's'});
        turns++;
      }
      if (!move) {
        if (!fallback) return null;
        ({move, turns} = fallback);
      }
    }
    while (turns-- > 0) {
      const draw = {from: 's'};
      state = apply(state, draw);
      path.push(draw);
    }
    state = apply(state, move);
    path.push(move);
  }
  return path;
}
