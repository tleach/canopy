import {generateTide} from './tide-generator.js';

// Cell IDs count from left to right, then top to bottom. Each row encodes
// one full-cover solution and the cells that bear pearls. Other wins count.
const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklm';
const levels = [
  // 4 × 4
  ['48CD 6510 FEA9 B732', ''],
  ['CDEFB7321 A65 9840', ''],
  ['237B FEA651 CD9 048', ''],
  ['1237BFED 045 C89A6', ''],
  ['BFE 548C 76A9D 3210', 'A'],
  ['951237 EDC840 FBA6', '2'],
  ['6210 A954 8CDE 37BF', '1'],
  ['FB7659 40123 AEDC8', '6'],
  // 5 × 5
  ['IHG DCB6 872 105AFKLMNOJ E943', 'K'],
  ['FA501 678DIH KLMNOJE9432 GBC', 'J'],
  ['16BGL IJE943 D872 ONMHC 05AFK', '9'],
  ['5AFG D87610 KLMNOJE9432 IHCB', 'J'],
  ['765A IJE94 KFGB HCD83210 ONML', '3'],
  ['CDE9 67834 NMLKF 2105ABGHIJO', 'B'],
  ['6BCHI 943 501278DEJO AFK NMLG', '8'],
  ['056BGHMNOJE943 1278 AFKL CDI', 'N'],
  // 6 × 6
  ['0128E F9345B 7DJP HGA 6CIOUVWXYZTNMLK SRQ', 'X'],
  ['789AB5 HGFEDC601234 PVWXYZTNM SRQ UOIJKL', '6Y'],
  ['01239 IC678EKQRSTZ YXWVU OPJD 54AG BHNMLF', 'KM2'],
  ['76CIOPQKLF9345BHNT ZYS RXWVU AGM JDE8210', 'F'],
  ['OUVWXYZT 2345BHN LF9A IJPQRSMG KE87 DC601', 'XR'],
  ['XYZTNMG 012345BH WVUOIC678EK A9FLRS QPJD', 'C4T'],
  ['YXWVUO GF987D 5BHNM A432106CIJPQ ZTS RLKE', '6'],
  ['VWXRSMGHB54328 UOPQKL 106CIJ YZTN A9FED7', 'HQ'],
  // 7 × 7
  ['IHG 107ELSZghijkle VUTa JCBA98FMNOPWdcb XYfm 23456DKRQ', 'Mg'],
  ['107ELSZ C56 HGNUVW A98FMTabcdeXQPO DKRYfmlkjihg 234BIJ', 'blE'],
  ['VUTSZghijkle IHG92107EL mfYRKD654 PONMF8 JCBA3 QXWdcba', 'h1'],
  ['Zghijklm cdefYRKDCBA9GFM bUVWP aTSLE78 NOHIJQX 6543210', 'DjL'],
  ['CBA32107EF fmlkj edcbihgZSLMNOP G98 YRKD654 aTUVWXQJIH', 'Z1'],
  ['E70123456D LMFGHI UVWde Zghi NOPQX STabcjklmfYRKJCBA98', 'f3G'],
  ['XWPOHG 6DKJIBA98F abijklmfYRQ edcV hgZSTU NMLE7012345C', '1l'],
  ['RQXWVcbaT AHGFE701 56DKJIPO 89234BC lmfY UNMLSZghijkde', 'gVE'],
];
// Keep the first four reefs and their level numbers intact. Later reefs
// generate just the selected board with a stable seed independent of Endless.
export const reefs = [
  'The shallows','Coral gardens','Moonlit cove','The deep',
  'Kelp forest','Crystal caves','Whale passage','Sunken city','The abyss'
].map((name,i)=>({
  name,size:i+4,start:i<4?i*8:levels.length+(i-4)*16,count:i<4?8:16
}));
export const levelCount = reefs.at(-1).start+reefs.at(-1).count;

export function puzzle(index) {
  if (!Number.isInteger(index)||index<0||index>=levelCount) throw RangeError('Invalid Tideways level');
  if (index>=levels.length) {
    const reef=reefs.find(r=>index<r.start+r.count);
    return generateTide(0x71de2026,index+1,'grid'+reef.size);
  }
  const size = 4 + Math.floor(index / 8);
  const [lines, beads] = levels[index];
  const routes = lines.split(' ').map(row => [...row].map(c => alphabet.indexOf(c)));
  const ends = {}, pearls = {};
  routes.forEach((route,id) => {
    ends[route[0]] = ends[route.at(-1)] = id;
    for (const cell of route) if (beads.includes(alphabet[cell])) pearls[cell] = id;
  });
  return {size, routes, ends, pearls};
}

export const blank = game => game.routes.map(() => []);
export const adjacent = (n,a,b) => Math.abs(a % n - b % n) + Math.abs(Math.floor(a/n) - Math.floor(b/n)) === 1;
export const paired = (game,path) => path.length >= 2 && game.ends[path.at(-1)] !== undefined;
export const solved = (game, paths) => paths.every(path => paired(game,path)) && paths.flat().length === game.size ** 2;

export function owner(game,paths,cell) {
  return game.ends[cell] ?? paths.findIndex(path => path.includes(cell));
}

// Starting at either animal redraws a trail. Touching a trail lifts the tail.
export function pickup(game,paths,cell) {
  const id = owner(game,paths,cell);
  if (id < 0) return null;
  const path = game.ends[cell] === id ? [cell] : paths[id].slice(0,paths[id].indexOf(cell)+1);
  return {id,path};
}

// Step from a held trail. Its old tail, if any, is ignored until the
// player commits a change. Retracing one space at a time shortens the line.
export function step(game, paths, held, cell) {
  const {id,path} = held;
  if (!Number.isInteger(cell) || cell < 0 || cell >= game.size ** 2 || !adjacent(game.size,path.at(-1),cell)) return null;
  if (cell === path.at(-2)) return {id, path: path.slice(0,-1)};
  if (paired(game,path) || path.includes(cell)) return null;
  const other = owner(game,paths,cell);
  if ((other !== -1 && other !== id) || (game.pearls[cell] ?? id) !== id) return null;
  return {id, path: [...path,cell]};
}

export function assign(paths,{id,path}) {
  return paths.map((line,i) => i === id ? (path.length > 1 ? path : []) : line);
}

export function valid(game,paths) {
  if (!Array.isArray(paths) || paths.length !== game.routes.length) return false;
  const visited = new Set();
  return paths.every((line,id) => {
    if (!Array.isArray(line) || line.length === 1 || line.length > game.size**2) return false;
    return line.every((cell, i) => {
      if (!Number.isInteger(cell) || cell < 0 || cell >= game.size**2 || visited.has(cell)) return false;
      visited.add(cell);
      if (i === 0) return game.ends[cell] === id;
      if (!adjacent(game.size,cell,line[i-1]) || (game.pearls[cell] ?? id) !== id) return false;
      return game.ends[cell] === undefined || (game.ends[cell] === id && i === line.length - 1);
    });
  });
}

// Previews cycle through the parts of a solution the player has not drawn.
export function hint(game,paths,start = 0) {
  for (let i=0; i<paths.length; i++) {
    const id = (start+i) % paths.length;
    const line = paths[id], solution = game.routes[id];
    const path = line[0] === solution.at(-1) ? [...solution].reverse() : solution;
    if (path.length !== line.length || line.some((cell,j) => cell !== path[j])) return {id,path};
  }
  return null;
}
