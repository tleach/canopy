import {lie} from './golf-course.js';
import {distance} from './golf-round.js';

// The pocket map and the target picker share the exact same projection.
export function paintMap(canvas,h,start,setup,large=false){
 const c=canvas.getContext('2d'),{width:w,height:t}=canvas;
 const b=h.bounds,unit=Math.min(w/(b.maxX-b.minX),t/(b.maxZ-b.minZ));
 const zoom=large?1:1.04;
 const x0=w/2-(b.minX+b.maxX)/2*unit*zoom,y0=t/2-(b.minZ+b.maxZ)/2*unit*zoom;
 const scale=unit*zoom;
 c.clearRect(0,0,w,t);c.save();c.translate(x0,y0);c.scale(scale,scale);
 const px=(large?1: .6)/scale;
 const circle=(x,z,r,color,rz=r)=>{
  c.fillStyle=color;c.beginPath();c.ellipse(x,z,r,rz,0,0,2*Math.PI);c.fill();
 };
 function path(list,color,weight){
  c.strokeStyle=color;c.lineWidth=weight;c.beginPath();for(const p of list)c.lineTo(p.x,p.z);c.stroke();
 }
 c.lineJoin=c.lineCap='round';
 if(large){
  c.fillStyle='#153e31';c.fillRect(-x0/scale,-y0/scale,w/scale,t/scale);
  const step=Math.max(1,2*px);
  for(let z=b.minZ;z<b.maxZ;z+=step)for(let x=b.minX;x<b.maxX;x+=step){
   const cut=lie(h,x,z);
   if(cut==='out')continue;
   c.fillStyle=({fairway:'#79ae4d',green:'#c6de76',tee:'#ceea8d',water:'#48afcf',bunker:'#f3da91',rough:'#447a41'})[cut];
   c.fillRect(x,z,step+.38,step+.38);
  }
  for(const tree of h.trees)circle(tree.x,tree.z,tree.r,'#174735cc');
 }else{
  path(h.path,'#337848',h.halfWidth*3.4);
  path(h.path,'#99c860',h.halfWidth*1.9);
  for(const pond of h.water)circle(pond.x,pond.z,pond.rx,'#62cdf3',pond.rz);
  for(const trap of h.bunkers)circle(trap.x,trap.z,trap.rx,'#ffe7a9',trap.rz);
  circle(h.green.x,h.green.z,h.green.rx,'#c4f686',h.green.rz);
 }
 c.setLineDash([6*px,8*px]);path(h.path,'#f8ffdaaf',3*px);c.setLineDash([]);
 const d=distance(start,setup.target);
 const target={x:start.x+Math.sin(setup.aim)*d,z:start.z-Math.cos(setup.aim)*d};
 path([start,target],'#122f38bc',7*px);path([start,target],'#fff4bf',3*px);
 circle(target.x,target.z,12*px,'#153e40');circle(target.x,target.z,8*px,'#ffde6e');
 circle(start.x,start.z,12*px,'#052b32');circle(start.x,start.z,8.5*px,'#fff');
 const pin=h.pin;
 path([pin,{x:pin.x,z:pin.z-30*px}],'white',3*px);
 c.fillStyle='#ff5343';c.beginPath();c.moveTo(pin.x,pin.z-33*px);c.lineTo(pin.x+24*px,pin.z-22*px);
 c.lineTo(pin.x,pin.z-13*px);c.fill();c.restore();
 return (x,y)=>({x:(x*w-x0)/scale,z:(y*t-y0)/scale});
}
