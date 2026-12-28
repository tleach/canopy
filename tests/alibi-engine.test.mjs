import test from 'node:test';
import assert from 'node:assert/strict';
import {settings} from '../dist/alibi-cases.js';
import {puzzle,possibilities,fresh,valid,hint,markCell,shown,accused,solve,address,pairs,evidence,leadText} from '../dist/alibi-engine.js';

test('Alibi · the first book has 16 settings and gradually introduces new deductions',()=>{
 assert.equal(settings.length,16);
 assert.equal(new Set(settings.map(x=>x.title)).size,16);
 for(let i=1;i<=16;i++){
  const p=puzzle(i);
  assert.equal(p.n,i<=4?3:4);
  assert.equal(p.witnesses,i>=10);
  assert.equal(p.clues.some(c=>c.kind==='xor'),i>2);
  assert.ok(new Set(p.sets.flat()).size===3*p.n);
  assert.ok(p.sets.flat().every(x=>x.length<=8));
  assert.ok(p.clues.every(c=>!evidence(p,c).includes('undefined')));
  assert.equal(leadText(p).includes('undefined'),false);
  const again=puzzle(i+16);
  assert.equal(again.title,p.title);
  assert.notDeepEqual(again.clues,p.clues);
 }
 assert.throws(()=>puzzle(0));assert.throws(()=>puzzle(1.5));
});
// Independent reconstruction, using the rows rather than the game's cell marks.
function check(p,rows){
 const culprit=rows.find(row=>row[p.lead.category]===p.lead.value)[0];
 function fact(k){
  const [i,r,c]=address(p.n,k),[x,y]=pairs[i];
  return rows.some(row=>row[x]===r&&row[y]===c);
 }
 return p.clues.every(c=>{
  if(c.kind==='witness')return c.speaker===culprit?fact(c.a)!==c.yes:fact(c.a)===c.yes;
  if(c.kind==='xor')return [fact(c.a),fact(c.b)].filter(Boolean).length===1;
  return fact(c.a)===c.yes;
 });
}
test('Alibi · 240 cases have exactly one complete reconstruction, with every clue doing work',()=>{
 assert.equal(possibilities(3).length,36);assert.equal(possibilities(4).length,576);
 for(let i=1;i<=240;i++){
  const p=puzzle(i);
  const fits=possibilities(p.n).filter(w=>check(p,w.rows));
  assert.equal(fits.length,1,'case '+i);
  const match=fits[0].rows.find(row=>row[p.lead.category]===p.lead.value);
  assert.ok(accused(p,match));assert.deepEqual(fits[0].marks,p.solution);
  p.clues.forEach((_,k)=>assert.ok(solve(p.n,p.clues.filter((_,i)=>i!==k),p.lead).length>1));
 }
});
test('Alibi · explanatory hints give a legal path through 100 puzzles and flag contradictory notes',()=>{
 for(let i=1;i<=100;i++){
  const p=puzzle(i),s=fresh(p);
  for(let j=0;j<p.solution.length;j++){
   const {k,text}=hint(p,s);if(k===-1)break;
   assert.ok(text.length>9);
   assert.ok(markCell(p,s,k));
   if(p.solution[k]===1)assert.ok(markCell(p,s,k));
  }
  assert.ok(valid(p,s));assert.deepEqual(shown(p,s),p.solution);
  assert.equal(hint(p,s).k,-1);
  const bad=fresh(p),k=p.solution.indexOf(1);
  markCell(p,bad,k);assert.equal(hint(p,bad).k,k);
 }
});
test('Alibi · manual exclusions survive automatic cross-outs, marks are reversible and bounded',()=>{
 const p=puzzle(2),s=fresh(p);
 markCell(p,s,2);markCell(p,s,0);markCell(p,s,0);
 assert.deepEqual(shown(p,s).slice(0,3),[1,-1,-1]);
 assert.equal(markCell(p,s,3),false);
 assert.equal(shown(p,s)[9],0);
 markCell(p,s,0);
 assert.deepEqual(shown(p,s).slice(0,3),[0,0,-1]);
 for(let i=0;i<140;i++)markCell(p,s,0);
 assert.equal(s.history.length,80);
 assert.equal(valid(p,s),true);
 assert.equal(valid(p,{...s,guess:[0,7,2]}),false);
 assert.equal(valid(p,{...s,solved:true}),false);
 assert.equal(valid(p,{...s,history:[[]]}),false);
});
