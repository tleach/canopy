// All clues are counts, with exact matches removed before matching loose gems.
export function grade(code,row){
 const a=Array(6).fill(0),b=a.slice();
 let exact=0;
 for(let i=0;i<4;i++){
  if(code[i]===row[i])exact++;
  else{a[code[i]]++;b[row[i]]++;}
 }
 return {exact,near:a.reduce((sum,n,i)=>sum+Math.min(n,b[i]),0)};
}
export function deal(repeats=false,wins=0,random=Math.random){
 const bag=[0,1,2,3,4,5],code=[];
 while(code.length<4){
  const i=Math.floor(random()*bag.length);
  code.push(bag[i]);
  if(!repeats)bag.splice(i,1);
 }
 return {code,repeats,wins,rows:[],draft:[null,null,null,null]};
}
export function outcome(g){
 if(g.rows.length&&grade(g.code,g.rows.at(-1)).exact===4)return 'won';
 return g.rows.length===8?'lost':'playing';
}
export function submit(g){
 if(outcome(g)!=='playing'||g.draft.includes(null))return false;
 g.rows.push(g.draft);
 g.draft=[null,null,null,null];
 if(outcome(g)==='won')g.wins++;
 return true;
}
export function valid(g){
 if(!g||typeof g.repeats!=='boolean'||!Number.isSafeInteger(g.wins)||g.wins<0||
  !Array.isArray(g.rows)||g.rows.length>8)return false;
 const row=(v,partial=false)=>Array.isArray(v)&&v.length===4&&v.every(n=>(partial&&n===null)||
  Number.isInteger(n)&&n>=0&&n<6);
 return row(g.code)&&(g.repeats||new Set(g.code).size===4)&&row(g.draft,true)&&
  g.rows.every((r,i)=>row(r)&&(i===g.rows.length-1||grade(g.code,r).exact<4));
}
