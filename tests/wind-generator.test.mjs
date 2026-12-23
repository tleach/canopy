import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {families} from '../dist/wind-lexicon.js';
import {buildCrossword} from '../dist/wind-engine.js';
import {generateWind} from '../dist/wind-generator.js';

const signature=s=>[...s].sort().join('');
const dictionary=new Map(families.map(line=>[line.split(' ')[0],new Set(line.split(' '))]));

function verify({rack,width,height,words}){
  assert.ok(width<=8 && height<=8 && width>0 && height>0);
  assert.equal(words[0].text,rack);
  assert.ok(words.length>=rack.length && words.length<=8);
  assert.equal(new Set(words.map(w=>w.text)).size,words.length);
  const cells=new Map(),edges=new Set(),owners=new Map();
  for(const word of words){
    const {x,y,dx,dy,text}=word;
    assert.ok(dictionary.get(rack).has(text));
    assert.ok(dx===1&&dy===0 || dx===0&&dy===1);
    let joined=false;
    for(let i=0;i<text.length;i++){
      const col=x+i*dx,row=y+i*dy,k=row*16+col;
      assert.ok(col>=0&&col<width&&row>=0&&row<height);
      if(cells.has(k)){
        assert.equal(cells.get(k),text[i]);
        assert.notEqual(owners.get(k)?.dx,dx);
        owners.set(k,null);
        joined=true;
      }else owners.set(k,word);
      if(i)edges.add(k+':'+(dx+16*dy));
      cells.set(k,text[i]);
    }
    if(word!==words[0])assert.ok(joined);
  }
  const exclusive=new Set(owners.values());
  for(const word of words)assert.ok(exclusive.has(word));
  assert.ok(cells.size>=width*height*.35);
  // Every neighbouring pair must be an intentional, contiguous word edge.
  for(const k of cells.keys())for(const delta of [1,16]){
    if(cells.has(k-delta))assert.ok(edges.has(k+':'+delta));
  }
}

test('every word family has a complete, bounded fallback in both orientations',()=>{
  assert.equal(dictionary.size,families.length);
  assert.ok(families.length>=1000);
  for(const [rack,words] of dictionary){
    for(const text of words){
      assert.match(text,/^[A-Z]{3,7}$/);
      let spare=rack;
      for(const ch of text){
        assert.ok(spare.includes(ch),text+' cannot be made from '+rack);
        spare=spare.replace(ch,'');
      }
    }
    const pool=[...words].slice(1);
    for(const vertical of [false,true]){
      verify(buildCrossword(rack,pool,vertical,{target:rack.length,random:()=>0,budget:64}));
    }
  }
});

test('two full mixed cycles exhaust the distinct racks and change both answers and layout',()=>{
  const racks=new Map();
  let changed=0;
  for(let i=1;i<=families.length*2;i++){
    const board=generateWind(49,i);
    verify(board);
    const key=signature(board.rack);
    if(i<=families.length){
      assert.ok(!racks.has(key));
      racks.set(key,board);
    }else{
      const prior=racks.get(key);
      assert.notEqual(board.words[0].dx,prior.words[0].dx);
      const texts=b=>b.words.map(w=>w.text).sort().join(' ');
      if(texts(board)!==texts(prior))changed++;
      racks.delete(key);
    }
  }
  assert.equal(racks.size,0);
  assert.ok(changed>families.length*.9);
});

test('difficulty, deterministic resume and very large round numbers across hundreds of seeds',()=>{
  const modes=['mixed','easy','normal','hard'];
  for(let i=0;i<384;i++){
    const seed=Math.imul(i,1234567)>>>0;
    const round=i===0?Number.MAX_SAFE_INTEGER:i*4294967296+1;
    const mode=modes[i%4],board=generateWind(seed,round,mode);
    verify(board);
    assert.deepEqual(board,generateWind(seed,round,mode));
    if(mode!=='mixed')assert.equal(board.rack.length,4+i%4);
  }
});
