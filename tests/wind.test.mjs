import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {levels} from '../dist/wind-engine.js';

test('six summits or more, unique racks, and progressively longer puzzles',async()=>{
  assert.ok(levels.length>=36);
  assert.equal(levels.length%6,0);
  const signature=s=>[...s].sort().join('');
  assert.equal(new Set(levels.map(board=>signature(board.rack))).size,levels.length);
  levels.forEach(({rack,words},i)=>{
    assert.match(rack,/^[A-Z]{5,7}$/);
    assert.ok(words.length>=5 && words.length<=8);
    assert.ok(words.some(w=>w.text===rack));
    if(i){
      assert.ok(rack.length>=levels[i-1].rack.length);
      assert.ok(words.length>=levels[i-1].words.length);
    }
  });
  assert.deepEqual((await import('../dist/wind-engine.js?replay')).levels,levels);
});

for(const {rack,width,height,words} of levels){
  test(rack+' · spellable, connected, no touching or stray words',()=>{
    assert.ok(width<=8 && height<=8);
    assert.equal(new Set(words.map(w=>w.text)).size,words.length);
    const cells=Array.from({length:height},()=>Array(width).fill(''));
    const owners=new Map();
    const graph=words.map(()=>new Set());
    words.forEach(({text,x,y,dx,dy},index)=>{
      assert.match(text,/^[A-Z]{3,7}$/);
      assert.ok(dx===1 && dy===0 || dx===0 && dy===1);
      const tiles=[...rack];
      for(const ch of text){
        const k=tiles.indexOf(ch);
        assert.ok(k>=0,text+' cannot be spelled with '+rack);
        tiles.splice(k,1);
        assert.ok(x>=0 && y>=0 && x<width && y<height);
        const p=y*width+x;
        if(owners.has(p)){
          const first=owners.get(p);
          assert.equal(cells[y][x],ch);
          assert.notEqual(first,-1);
          assert.notEqual(words[first].dx,dx);
          graph[index].add(first);
          graph[first].add(index);
          owners.set(p,-1);
        }else owners.set(p,index);
        cells[y][x]=ch;
        x+=dx;
        y+=dy;
      }
    });
    const seen=new Set([0]);
    for(const word of seen)for(const neighbor of graph[word])seen.add(neighbor);
    assert.equal(seen.size,words.length);
    assert.ok(owners.size>=width*height*.35);
    // At least one letter must still be blank if this is the last unsolved word.
    const uniqueCells=new Set(owners.values());
    words.forEach((word,index)=>assert.ok(uniqueCells.has(index),word.text));

    // Enumerate every maximal run independently, including unexpected
    // two-letter runs that a touching edge or end would introduce.
    const runs=[];
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      if(!cells[y][x])continue;
      for(const [dx,dy] of [[1,0],[0,1]]){
        if(cells[y-dy]?.[x-dx])continue;
        let text='';
        for(let i=0;cells[y+i*dy]?.[x+i*dx];i++)text+=cells[y+i*dy][x+i*dx];
        if(text.length>1)runs.push({text,x,y,dx,dy});
      }
    }
    const order=(a,b)=>a.text.localeCompare(b.text);
    assert.deepEqual(runs.sort(order),[...words].sort(order));
  });
}
