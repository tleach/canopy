import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {generateSudoku,countSolutions} from '../dist/sudoku-engine.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const markup=read('sudoku.html');
const source=read('sudoku.js').replace(/^import .*?;$/gm,'');
const key='canopy.sudoku.v1';

function start(storage=new Map()){
  const ids={},events={};
  let seed=3415;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  class Element {
    children=[];attributes={};
    set innerHTML(html){
      this.html=html;
      for(const [,id] of html.matchAll(/ id="([^"]+)"/g))ids[id]=new Element();
    }
    get innerHTML(){return this.html}
    setAttribute(k,v){this.attributes[k]=String(v)}
    append(node){this.children.push(node)}
    showModal(){this.open=true}
    close(){this.open=false}
    focus(){document.activeElement=this}
  }
  const document=new Element();
  document.innerHTML=markup;
  document.getElementById=id=>ids[id];
  document.createElement=()=>new Element();
  document.addEventListener=(name,fn)=>{events[name]=fn};
  vm.runInNewContext(source,{
    countSolutions,generateSudoku:mode=>generateSudoku(mode,rng),document,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))}
  },{filename:'sudoku.js'});
  const press=id=>{assert.ok(ids[id]&&!ids[id].disabled,id);ids[id].onclick()};
  const saved=()=>JSON.parse(storage.get(key));
  const type=key=>events.keydown({key,preventDefault(){}});
  const cells=ids.grid.children;
  const enter=n=>ids.numbers.children[n-1].onclick();
  return {storage,ids,saved,press,cells,type,enter};
}

test('Sudoku · duplicate detection, given protection, pencil candidates, erase and undo',()=>{
  const {saved,press,cells,enter,type,ids,storage}=start();
  const {puzzle,solution,selected}=saved();
  assert.equal(cells.length,81);
  assert.equal(ids.numbers.children.length,9);
  const sameRow=n=>Math.floor(selected/9)===Math.floor(n/9);
  const given=puzzle.findIndex((v,i)=>v&&sameRow(i));
  const peer=puzzle.findIndex((v,i)=>!v&&i!==selected&&sameRow(i));
  assert.ok(peer!==-1&&given!==-1);
  cells[given].onclick();
  enter(solution[selected]);
  assert.deepEqual(saved().values,puzzle);
  cells[selected].onclick();
  assert.match(cells[given].className,/peer/);
  enter(puzzle[given]);
  assert.match(cells[given].className,/bad/);
  assert.match(cells[selected].className,/bad/);
  press('erase');
  assert.deepEqual(saved().values,puzzle);
  assert.doesNotMatch(cells[given].className,/bad/);
  cells[peer].onclick();
  press('notes');
  enter(solution[selected]);
  const mark=1<<(solution[selected]-1);
  assert.equal(saved().notes[peer],mark);
  assert.match(cells[peer].innerHTML,/marks/);
  type('n');
  cells[selected].onclick();
  type(String(solution[selected]));
  assert.equal(saved().notes[peer],0);
  assert.equal(saved().values[selected],solution[selected]);
  const before=saved();
  const reopened=start(storage);
  assert.deepEqual(reopened.saved(),before);
  reopened.type('u');
  assert.equal(reopened.saved().notes[peer],mark);
  assert.deepEqual(reopened.saved().values,puzzle);
  reopened.cells[peer].onclick();
  reopened.type('Backspace');
  assert.equal(reopened.saved().notes[peer],0);
  reopened.type('ArrowDown');
  assert.equal(reopened.saved().selected,peer+9);
});

test('Sudoku · new difficulty, hints, confirmation, and help protecting the current game',()=>{
  const {saved,press,ids,type}=start();
  press('help');
  const game=saved();
  type('h');
  assert.deepEqual(saved(),game);
  press('got');
  press('new');
  press('easy');
  const {puzzle,selected,solution}=saved();
  assert.equal(saved().difficulty,'easy');
  assert.ok(puzzle.filter(Boolean).length>=40);
  press('hint');
  assert.equal(saved().values[selected],solution[selected]);
  assert.equal(saved().hints,1);
  const active=saved();
  press('new');
  press('hard');
  assert.match(ids.sheet.innerHTML,/replace your unfinished/);
  press('keep');
  assert.deepEqual(saved(),active);
  press('new');
  press('hard');
  press('start');
  assert.equal(saved().difficulty,'hard');
  assert.equal(saved().hints,0);
  assert.deepEqual(saved().history,[]);
  assert.notDeepEqual(saved().solution,solution);
  assert.equal(ids.dialog.open,false);
});

test('Sudoku · a complete grid wins and advances to a fresh puzzle offline',()=>{
  const {saved,press,ids,cells,enter}=start();
  const {puzzle,solution}=saved();
  for(let i=0;i<81;i++)if(!puzzle[i]){
    cells[i].onclick();
    enter(solution[i]);
  }
  assert.equal(ids.dialog.open,true);
  assert.equal(ids.hint.disabled,true);
  assert.equal(ids.progress.textContent,'81 / 81');
  assert.match(ids.sheet.innerHTML,/Puzzle complete/);
  assert.deepEqual(saved().values,solution);
  press('next');
  assert.equal(ids.dialog.open,false);
  assert.notDeepEqual(saved().solution,solution);
  assert.deepEqual(saved().puzzle,saved().values);
  assert.equal(countSolutions(saved().puzzle),1);
});

test('Sudoku · corrupt saves and unavailable storage still allow a new game',()=>{
  const storage=new Map([[key,'{invalid']]);
  assert.equal(countSolutions(start(storage).saved().puzzle),1);
  storage.set=()=>{throw Error('Storage disabled')};
  const {ids,press}=start(storage);
  press('hint');
  assert.match(ids.message.textContent,/Storage unavailable/);
});
