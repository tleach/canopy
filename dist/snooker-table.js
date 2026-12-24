// Plan view at cushion nose height, in metres. Positive z points towards baulk.
export const W=1.778,L=3.569,R=.02625,BAULK=L/2-.737,D=.292;
const half=W/2,end=L/2,railX=half-R,railZ=end-R;
export const pockets=[-end,0,end].flatMap(z=>[-half,half].map(x=>({x,z})));

// Club cut. Across the first edge of the fall, perpendicular to the corner
// bisector, the two noses are 92 mm apart. In local coordinates one jaw
// passes through (offset, offset - √2 * wellRadius) on that line.
const wellRadius=.092/2,offset=.015,cornerRadius=.034;
const corner={radius:cornerRadius,setback:Math.SQRT2*wellRadius-offset+
 Math.sqrt(cornerRadius**2-(cornerRadius-offset)**2)};
// Keep the middle jaws projecting 1 mm each into the well (90 mm throat).
const middleRadius=.032;
const middle={radius:middleRadius,setback:middleRadius+wellRadius-.001};
export const holes=pockets.map(({x,z})=>({
 x:x+Math.sign(x)*(z ? offset : .033),z:z+Math.sign(z)*offset,r:wellRadius
}));
export function nearestPocket(x,z){
 let nearest=null,best=Infinity;
 for(const hole of holes){
  const d=(hole.x-x)**2+(hole.z-z)**2;
  if(d<best){best=d;nearest=hole;}
 }
 return nearest;
}

// The meshes sample the same arcs as the collision model. Their normals are
// outward from the playing area, (-dz,dx) along each ordered cushion.
export const rails=[];
const circles=holes.map(h=>({...h,pocket:true}));
function rail(from,to){
 const sx=Math.sign(to.x-from.x),sz=Math.sign(to.z-from.z);
 const nx=-sz,nz=sx;
 function jaw(p,sign){
  const {radius:r,setback}=p.z?corner:middle;
  const x=p.x+sign*sx*setback+nx*r,z=p.z+sign*sz*setback+nz*r;
  circles.push({x,z,r:r+R,pocket:false});
  return Array.from({length:13},(_,i)=>{
   const a=Math.PI*i/24,u=r*Math.cos(a),v=sign*r*Math.sin(a);
   return {x:x-nx*u-sx*v,z:z-nz*u-sz*v};
  });
 }
 rails.push([...jaw(from,1).reverse(),...jaw(to,-1)]);
}
rail(pockets[0],pockets[2]);
rail(pockets[2],pockets[4]);
rail(pockets[4],pockets[5]);
rail(pockets[5],pockets[3]);
rail(pockets[3],pockets[1]);
rail(pockets[1],pockets[0]);

// Return first contact of the swept centre along the unit vector (dx,dz).
// Straight rails end at the tangent point. Past that, the expanded jaw arcs
// continue the boundary until the centre passes over the lip of the drop.
// A slow ball stopping on the shelf stays in play. There is no attraction.
export function tableHit(x,z,dx,dz,maxDistance=Infinity){
 if(maxDistance<0||(!dx&&!dz))return null;
 const tx=dx?(Math.sign(dx)*railX-x)/dx:Infinity;
 const tz=dz?(Math.sign(dz)*railZ-z)/dz:Infinity;
 const inside=Math.abs(x)<=railX&&Math.abs(z)<=railZ;
 if(inside&&Math.min(tx,tz)>maxDistance)return null;
 let first=null,limit=maxDistance;
 if(tx<=limit){
  const t=Math.abs(z+dz*Math.max(0,tx));
  if(t>=middle.setback&&t<=end-corner.setback){
   limit=Math.max(0,tx);
   first={distance:limit,nx:Math.sign(dx),nz:0,pocket:false};
   if(inside&&tx<=tz)return first;
  }
 }
 if(tz<=limit&&Math.abs(x+dx*Math.max(0,tz))<=half-corner.setback){
  limit=Math.max(0,tz);
  first={distance:limit,nx:0,nz:Math.sign(dz),pocket:false};
  if(inside&&tz<=tx)return first;
 }
 for(const c of circles){
  const u=c.x-x,v=c.z-z;
  const ahead=u*dx+v*dz;
  if(ahead>limit+c.r)continue;
  const cross=u*dz-v*dx,disc=c.r*c.r-cross*cross;
  if(disc<=1e-16)continue;
  const d=ahead-Math.sqrt(disc);
  if(d>limit)continue;
  if(c.pocket){
   // A previous impact can leave a centre a hair past the lip.
   if(d<0&&u*u+v*v>c.r*c.r)continue;
   limit=Math.max(0,d);first={distance:limit,nx:0,nz:0,pocket:true};
  }else if(ahead>1e-12){
   const t=Math.max(0,d),ax=u-t*dx,az=v-t*dz;
   const length=Math.sqrt(ax*ax+az*az);
   limit=t;first={distance:t,nx:ax/length,nz:az/length,pocket:false};
  }
 }
 return first;
}
