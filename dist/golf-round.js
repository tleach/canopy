import {holes,lie,height} from './golf-course.js';
import {plan,clubs,shot} from './golf-engine.js';

export const putter=clubs.length-1;
export const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const format=n=>n===0?'E':(n>0?'+':'')+n;
export const metres=n=>(n<1?Math.round(n*100)+' cm':(n<20?n.toFixed(1):Math.round(n))+' m');
export const total=scores=>scores.reduce((sum,n,i)=>sum+n-holes[i].par,0);
export const result=(n,par)=>n===1?'Hole in one!':({'-3':'Albatross','-2':'Eagle','-1':'Birdie',0:'Par',1:'Bogey',2:'Double bogey',3:'Triple bogey'})[n-par]||format(n-par)+' over par';
export function nextHole(scores=[]){
 const i=Math.min(scores.length,holes.length-1),h=holes[i];
 return {scores,index:i,ball:{...h.tee},strokes:0};
}
export function restoreRound(json){
 try{
  const {scores,index,ball,strokes}=JSON.parse(json);
  if(!Array.isArray(scores)||!scores.every(s=>Number.isSafeInteger(s)&&s>0&&s<=9999)||
   !Number.isInteger(index)||!holes[index]||![index,index+1].includes(scores.length)||
   !Number.isSafeInteger(strokes)||strokes<0||strokes>9999||
   !Number.isFinite(ball.x)||!Number.isFinite(ball.z)||
   ['water','out'].includes(lie(holes[index],ball.x,ball.z)))return nextHole();
  if(scores.length===index+1&&scores[index]!==strokes)return nextHole();
  const {x,z}=ball;
  return {scores,index,strokes,ball:{x,z,y:height(holes[index],x,z)}};
 }catch{return nextHole();}
}
// Save the outcome of an accepted swing before its animation. Reopening on
// the course can never replay a stroke or charge the same penalty twice.
export function record(round,play){
 const strokes=round.strokes+1+play.penalty;
 const scores=play.holed?[...round.scores,strokes]:round.scores;
 return {scores,index:round.index,ball:play.next,strokes};
}
export function targetPlan(h,ball,target){
 const p=plan(h,ball);
 if(!target)return p;
 const d=distance(ball,target),aim=Math.atan2(target.x-ball.x,ball.z-target.z);
 let club=p.club;
 if(lie(h,ball.x,ball.z)!=='green'){
  club=putter-1;
  while(club>0&&clubs[club].carry<d*.92)club--;
 }
 return {...p,target,club,aim,power:clamp(Math.pow(d/clubs[club].carry,club===putter?.5:.60),.09,1.04)};
}
// Speed is measured through the upward stroke. Ignore a stationary hold
// before the swing, and don't let a final stationary pointerup slow a shot.
export function swing(points,scale=1,putt=false){
 if(points.length<2)return null;
 let first=0,last=points.length-1;
 for(let i=1;i<points.length;i++)if(points[i].y>=points[first].y)first=i;
 // Compare to the release point, so a sequence of sub-pixel movements
 // on a 120 Hz phone still counts as a gentle tap-in.
 while(last>first+1&&Math.hypot(points.at(-1).y-points[last-1].y,points.at(-1).x-points[last-1].x)<.35)last--;
 const a=points[first],b=points[last],rise=a.y-b.y;
 if(rise<(putt?14:28)*scale||b.t<=a.t)return null;
 while(first+1<last&&points[first+1].t-points[first].t>80&&a.y-points[first+1].y<rise*.12)first++;
 const start=points[first];
 const elapsed=Math.max(24,b.t-start.t);
 const speed=(start.y-b.y)*1000/(elapsed*scale);
 // Read the path through contact rather than a noisy final pair of pixels.
 const through=points.slice(first,last+1).find(p=>p.y<start.y-rise*.33)||b;
 const slope=through===b?(b.x-start.x)/rise:(b.x-through.x)/Math.max(rise*.4,through.y-b.y);
 const angle=Math.atan(slope);
 if(Math.abs(angle)>1.08)return null;
 const shape=Math.sign(angle)*clamp((Math.abs(angle)-.036)/.42,0,1);
 const power=clamp(speed/(putt?820:1000),.06,1.07);
 return {power,shape:putt?0:shape,offset:angle*(putt?.3:.085),angle};
}
export function hit(h,ball,setup,swipe){
 return shot(h,ball,{club:setup.club,aim:setup.aim+swipe.offset,power:swipe.power,shape:swipe.shape});
}
