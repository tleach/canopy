import test from 'node:test';
import assert from 'node:assert/strict';
import {hint,options,validBoard} from '../dist/orchard-engine.js';
import {complete,context,design,district,fresh,goalName,goalText,move,orchards,rating,
  remaining,restore,rules,shuffle,skillNames,stageFor,today} from '../dist/orchard-trail.js';

const save=g=>JSON.parse(JSON.stringify(g));
const cells=Array.from({length:49},(_,i)=>i);
const plain=()=>cells.map(i=>(i%7+2*Math.floor(i/7))%6);
const best=(g,d)=>hint(g.board,context(g,d));

test('Orchard trail · the campaign and generated levels open with playable boards and complete gravity paths',()=>{
  const seen=new Set();
  for(const level of [...Array.from({length:105},(_,i)=>i+1),506,2027]){
    const g=fresh(level),d=stageFor(g);
    assert.equal(district(level),orchards[Math.floor((level-1)/10)]??'Beyond the ridge');
    assert.equal(d.market,level%5===0);
    assert.ok(d.market||d.goals.length);
    assert.ok(skillNames[d.skill]&&goalText(d)&&!goalText(d).includes('undefined'));
    assert.ok(validBoard(g.board,context(g,d)));
    assert.ok(!complete(g,d)&&g.left>0);
    for(const goal of d.goals){
      assert.ok(goal.amount>0&&goalName(goal));
      assert.equal(remaining(g,goal),goal.amount);
    }
    for(const mechanic of d.mechanics)seen.add(mechanic);
    assert.deepEqual([...d.lanes.flat(),...d.holes].sort((a,b)=>a-b),cells);
    for(const lane of d.lanes)for(const [k,i] of lane.entries()){
      if(d.portal[i]==='in'){
        assert.equal(d.portal[lane[k+1]],'out');
        assert.notEqual(lane[k+1]%7,i%7);
      }
      if(d.belt[i])assert.ok(d.conveyor.flat().includes(i)&&!d.portal[i]&&!g.terrain[i]);
    }
    if(d.market)assert.ok(options(g.board,context(g,d)).some(w=>w.combo));
  }
  assert.deepEqual(seen,new Set(Object.keys(rules).filter(k=>k!=='market')));
  assert.throws(()=>design(0),RangeError);
});

test('Orchard trail · the introductory skills can be earned immediately, without a scripted swap',()=>{
  for(const [i,skill] of ['four','double','bee'].entries()){
    const g=fresh(i+2),d=stageFor(g);
    assert.equal(d.skill,skill);
    const match=options(g.board,context(g,d)).find(w=>skill==='double'?w.double:w.shapes.includes(skill));
    assert.ok(match);
    const r=move(g,d,match.from,match.to);
    assert.ok(r.newSkill&&g.skill);
    assert.equal(g.specials,r.waves[0].created.length);
    assert.equal(g.bestWave,r.waves.length);
    assert.equal(g.bestCombo,r.score);
    assert.equal(rating(g,d),complete(g,d)?2+Number(g.score>=d.target):0);
  }
});

// Swap 17 with 24 to match at 23–25. Fruit 16 falls to 23 to match 21–23.
// No random refill is needed to trigger the second wave.
function cascade(){
  const g=fresh(1),d=stageFor(g);
  g.board=plain();
  g.board[17]=g.board[23]=g.board[25]=2;
  g.board[22]=0;
  g.seed=1234;
  d.goals=[{fruit:5,amount:100}];
  return {g,d};
}

test('Orchard trail · terrain updates between waves, with one hit per wave and a fruit for each ripe blossom',()=>{
  const {g,d}=cascade();
  d.mechanics=['vine','plot','frost','honey','blossom'];
  d.skill='two';
  g.terrain={
    16:{kind:'vine',left:1},23:{kind:'plot',left:1},24:{kind:'frost',left:2},25:{kind:'honey',left:1},
    30:{kind:'blossom',left:2},31:{kind:'plot',left:1},47:{kind:'honey',left:1}
  };
  const before=save(g);
  assert.ok(context(g,d).locked(16));
  assert.equal(move(g,d,16,23),null);
  assert.deepEqual(g,before);
  const r=move(g,d,17,24),[first,second]=r.waves;
  assert.ok(r.newSkill);
  assert.deepEqual(r.terrain,before.terrain);
  assert.deepEqual(new Set(first.reaped),new Set([16,23,25]));
  assert.equal(first.sources[23],16); // freed before gravity
  assert.equal(first.terrain[24].left,1);
  assert.equal(first.terrain[30].left,1);
  assert.deepEqual(second.grown,[30]);
  assert.equal(second.score,second.cleared.length*20+30);
  assert.equal(g.counts[5],r.counts[5]+1);
  assert.equal(remaining(g,{kind:'plot'}),1); // adjacent fruit alone cannot clear it
  assert.equal(remaining(g,{kind:'blossom'}),0);
  assert.equal(r.spread,undefined); // a honey hit prevents spreading for the entire turn
});

test('Orchard trail · missing honey spreads it once per turn, only into an open neighbour',()=>{
  const {g,d}=cascade();
  d.mechanics=['honey'];
  g.terrain={48:{kind:'honey',left:1},41:{kind:'plot',left:1}};
  const r=move(g,d,17,24);
  assert.equal(r.spread,47);
  assert.equal(remaining(g,{kind:'honey'}),2);
  assert.deepEqual(g.terrain[41],{kind:'plot',left:1});
});

test('Orchard trail · a basket finishes its goal at the exit without crediting an extra fruit',()=>{
  const {g,d}=cascade();
  d.goals=[{kind:'basket',amount:1}];
  d.baskets=[38];
  g.board=plain();
  g.board[38]=36;
  g.board[36]=g.board[37]=g.board[45]=0;
  assert.equal(remaining(g,d.goals[0]),1);
  const r=move(g,d,38,45);
  assert.deepEqual(r.waves[0].delivered,[45]);
  assert.equal(g.counts.reduce((a,b)=>a+b),r.waves.flatMap(w=>w.cleared).length);
  assert.equal(remaining(g,d.goals[0]),0);
  assert.ok(complete(g,d));
});

test('Orchard trail · the third cascade earns moves or relaxed points, and only a finished order earns stars',()=>{
  for(const relaxed of [false,true]){
    const {g,d}=cascade();
    d.goals=[{fruit:2,amount:3},{fruit:0,amount:3}];
    g.sun=2;g.left=1;
    const r=move(g,d,17,24,relaxed);
    assert.ok(r.sun&&complete(g,d));
    assert.equal(g.sun,0);
    assert.equal(g.left,relaxed?1:2);
    assert.equal(g.finishBonus,relaxed?undefined:80);
    assert.equal(g.score,r.score+(relaxed?100:80));
    for(const skill of [false,true])for(const score of [d.target-1,d.target]){
      assert.equal(rating({...g,skill,score},d),1+Number(skill)+Number(score>=d.target));
    }
    assert.equal(move(g,d,...best(g,d),relaxed),null);
  }
  const {g,d}=cascade();
  g.left=0;g.score=d.target;g.skill=true;
  assert.equal(rating(g,d),0);
  assert.equal(move(g,d,17,24),null);
  assert.ok(move(g,d,17,24,true));
});

test('Orchard trail · Market Day has ten scoring moves even in relaxed play',()=>{
  const g=fresh(5),d=stageFor(g);
  const pair=options(g.board,context(g,d)).find(w=>w.combo);
  for(let i=0;i<10;i++){
    assert.ok(!complete(g,d));
    const swap=i?best(g,d):[pair.from,pair.to];
    assert.ok(move(g,d,...swap,true));
    assert.equal(g.left,9-i);
    assert.equal(g.sun,0);
  }
  assert.ok(complete(g,d)&&g.skill);
  assert.equal(g.finishBonus,undefined);
  assert.equal(move(g,d,...best(g,d),true),null);
});

test('Orchard trail · daily retries, refills and shuffles agree across offline saves at the UTC boundary',()=>{
  const day=today(new Date('2026-03-01T00:30:00+01:00'));
  assert.equal(day,20260228);
  assert.equal(today(new Date('2026-03-01T00:30:00Z')),20260301);
  const g=fresh(1,day),d=stageFor(g);
  let retry=fresh(1,day,3);
  assert.ok(!d.market);
  assert.deepEqual(retry.board,g.board);
  for(let turn=0;turn<10&&!complete(g,d);turn++){
    retry=restore(save(retry));
    assert.deepEqual(stageFor(retry),d);
    if(!turn){
      assert.ok(shuffle(g,d)&&shuffle(retry,d));
      assert.equal(shuffle(retry,d),false);
    }
    const pair=best(g,d);
    const result=move(g,d,...pair);
    assert.ok(result);
    assert.deepEqual(move(retry,d,...pair),result);
    assert.deepEqual({...retry,attempt:g.attempt},g);
  }
});

test('Orchard trail · played legacy orders retain line-only rules, while untouched rounds upgrade',()=>{
  const board=plain();
  board[7]=board[14]=1;
  board[32]=board[33]=board[39]=board[40]=0; // an existing square was legal in v1
  const old={level:5,score:30,turns:1,left:21,sun:0,counts:[0,3,0,0,0,0],shuffled:false,board};
  const g=restore(save(old)),d=stageFor(g);
  assert.ok(g.legacy&&!d.market);
  assert.deepEqual(g.board,board);
  assert.deepEqual(g.counts,old.counts);
  assert.ok(move(g,d,0,1));
  assert.deepEqual(restore(save(g)),g);
  assert.deepEqual(restore({...old,score:0,turns:0,left:22,counts:Array(6).fill(0)}),fresh(5));
});

test('Orchard trail · corrupt saves cannot introduce phantom terrain or invalid progress',()=>{
  const g=fresh(1);
  for(const bad of [{version:99},{seed:-1},{turns:1.5},{counts:[0]},{sun:3},{board:plain().slice(1)},
    {terrain:{0:{kind:'honey',left:1}}},{terrain:{49:{kind:'plot',left:1}}}]){
    assert.equal(restore({...g,...bad}),null);
  }
});

test('Orchard trail · the first deal at every campaign level has a verified path to the next',()=>{
  for(let level=1;level<=100;level++){
    const g=fresh(level),d=stageFor(g);
    while(g.left&&!complete(g,d)&&g.turns<50){
      const pair=best(g,d);
      assert.ok(pair&&move(g,d,...pair),'blocked at level '+level);
    }
    assert.ok(complete(g,d),'opening too hard for the hint strategy at level '+level);
    assert.ok(g.turns>=5,'opening too short at level '+level);
  }
});
