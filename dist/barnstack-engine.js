// Fixed world coordinates keep collision geometry independent of device and orientation.
export const WIDTH = 320, HEIGHT = 368, AIM_Y = -46;
export const POP_DELAY = 2.5;
export const RADII = Object.freeze([10,14,18,24,31,38,44,52,59,65,72]);
export const NAMES = Object.freeze(['Chick','Mouse','Bunny','Duck','Piglet','Hen','Cat','Pup','Sheep','Cow','Farmer']);
const LAST = RADII.length - 1;
const TICK = 1 / 120, GRAVITY = 750, WAIT = .85;
const SWEEP = 1750, STAR = 2700;
const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
const inside = (x,r) => clamp(x,r,WIDTH-r);
// A little extra weight helps chicks, mice and bunnies part loose neighbours.
// Larger animals keep their radius as mass. Contact sizes stay unchanged.
const smallMass = [11.5,15.5,19];
const invMass = RADII.map((r,tier)=>1/(smallMass[tier] ?? r));
const oldX = [], oldY = [];

function random(s){
  s.seed = (Math.imul(s.seed,1664525) + 1013904223) >>> 0;
  return s.seed / 4294967296;
}

function piece(s,tier,x,y,landed){
  const r = RADII[tier];
  return {id:++s.serial,tier,x:inside(x,r),y:Math.min(y,HEIGHT-r),landed,
    vx:0,vy:0,angle:0,spin:0,grace:0,pair:0};
}

export function create(seed=Math.random()*4294967296){
  const s = {version:1,seed:seed>>>0,serial:0,bodies:[],x:WIDTH/2,
    score:0,best:0,farmers:0,turns:0,sweep:0,star:0,over:false,danger:0,
    cooldown:0,carry:0,quiet:0,sleeping:true};
  // Every possible first drop has a partner and a clear path to it.
  const row = [0,1,2,3,4];
  let left = 18;
  while(row.length){
    const tier = row.splice(Math.floor(random(s)*row.length),1)[0], r = RADII[tier];
    const b = piece(s,tier,left+r,HEIGHT-r,true);
    b.angle = (random(s)-.5)*.4;
    s.bodies.push(b);
    left += 2*r + 18 + random(s)*9;
  }
  s.current = 1 + Math.floor(random(s)*3);
  s.next = Math.floor(random(s)*5);
  return s;
}

export function aim(s,x){
  if(!s.over && Number.isFinite(x)) s.x = inside(x,RADII[s.current]);
  return s.x;
}

function wake(s){
  s.sleeping = false;
  s.quiet = 0;
}

export function drop(s,x=s.x){
  if(s.over || s.cooldown>0 || !Number.isFinite(x)) return false;
  aim(s,x);
  // A last-second rescue drop must start above a piece sticking through the rim.
  let y = AIM_Y;
  for(const b of s.bodies){
    const d = RADII[b.tier]+RADII[s.current], dx = b.x-s.x;
    if(Math.abs(dx)<d) y = Math.min(y,b.y-Math.sqrt(d*d-dx*dx));
  }
  s.bodies.push(piece(s,s.current,s.x,y,false));
  s.turns++;
  s.current = s.next;
  s.next = Math.floor(random(s)*5);
  aim(s,s.x);
  s.cooldown = WAIT;
  wake(s);
  return true;
}

// The points for the new piece are triangular. Two chicks make a 3-point mouse.
function award(s,b){
  const tier = b.tier;
  const points = (tier+1)*(tier+2)/2;
  s.score += points;
  s.best = Math.max(s.score,s.best);
  if(tier===LAST){
    s.farmers++;
    b.popIn = POP_DELAY;
    s.danger = 0;
  }
  s.sweep = Math.min(1,(Math.round(s.sweep*SWEEP)+points)/SWEEP);
  s.star = Math.min(1,(Math.round(s.star*STAR)+points)/STAR);
  return points;
}

export function usePower(s,kind,id){
  if(s.over) return false;
  if(kind==='sweep' && s.sweep===1 && s.bodies.some(b=>b.tier<2)){
    s.bodies = s.bodies.filter(b=>b.tier>=2);
    s.sweep = 0;
  } else if(kind==='star' && s.star===1){
    const b = s.bodies.find(b=>b.id===id);
    if(!b || b.tier===LAST) return false;
    if(b.pair){
      s.bodies.find(a=>a.id===b.pair).pair=0;
      b.pair=0;
    }
    b.tier++;
    award(s,b);
    s.star = 0;
    b.x = inside(b.x,RADII[b.tier]);
    b.y = Math.min(b.y,HEIGHT-RADII[b.tier]);
    b.grace = .16;
  } else return false;
  wake(s);
  return true;
}

function merge(s,a,b,events){
  const x = (a.x+b.x)/2, y = (a.y+b.y)/2;
  const tier = a.tier+1;
  const c = piece(s,tier,x,y,true);
  const points = award(s,c);
  c.vx = (a.vx+b.vx)*.35;
  c.vy = Math.min(125,(a.vy+b.vy)*.35);
  c.spin = (a.spin+b.spin)*.2;
  c.grace = .14; // let each link in a chain appear before it can merge again
  s.bodies.push(c);
  events.push({type:'merge',id:c.id,tier,x:c.x,y:c.y,points});
}

function contact(b,events){
  if(b.landed) return;
  b.landed = true;
  events.push({type:'land',id:b.id,tier:b.tier,x:b.x,y:b.y});
}

// Solve normal and tangential impulses at the point of contact. The latter turn
// sliding into rolling using a solid disc's moment of inertia (m r² / 2).
function collide(a,b,dx,dy,distance,depth){
  const nx = distance ? dx/distance : 1, ny = distance ? dy/distance : 0;
  const ma = invMass[a.tier], mb = invMass[b.tier], sum = ma+mb;
  const k = depth/sum;
  a.x -= k*ma*nx; a.y -= k*ma*ny;
  b.x += k*mb*nx; b.y += k*mb*ny;
  const vx = b.vx-a.vx, vy = b.vy-a.vy;
  const approach = -(vx*nx+vy*ny);
  if(approach<=0) return;
  const normal = approach*(approach>80 ? 1.15 : 1)/sum;
  const ra = RADII[a.tier], rb = RADII[b.tier];
  const slip = -vx*ny+vy*nx-a.spin*ra-b.spin*rb;
  const friction = clamp(-slip/(3*sum),-.32*normal,.32*normal);
  const jx = normal*nx-friction*ny, jy = normal*ny+friction*nx;
  a.vx -= jx*ma; a.vy -= jy*ma;
  b.vx += jx*mb; b.vy += jy*mb;
  a.spin -= 2*friction*ma/ra;
  b.spin -= 2*friction*mb/rb;
}

function boundaries(a,r){
  if(a.x<=r || a.x>=WIDTH-r){
    const side = a.x<=r ? -1 : 1;
    a.x = inside(a.x,r);
    if(a.vx*side>0){
      const f = clamp((a.vy+side*a.spin*r)/3,-.24*Math.abs(a.vx),.24*Math.abs(a.vx));
      a.vy -= f;
      a.spin -= 2*side*f/r;
      a.vx *= Math.abs(a.vx)>80 ? -.18 : 0;
    }
  }
  if(a.y>=HEIGHT-r){
    a.y = HEIGHT-r;
    if(a.vy>0){
      const f = clamp((a.vx-a.spin*r)/3,-.32*a.vy,.32*a.vy);
      a.vx -= f;
      a.spin += 2*f/r;
      a.vy *= a.vy>80 ? -.18 : 0;
    }
  }
}

function tick(s,events){
  const balls = s.bodies;
  s.cooldown = Math.max(0,s.cooldown-TICK);
  for(let i=0;i<balls.length;i++){
    const a = balls[i];
    // Use game time so the countdown pauses with play. Remove the support
    // before gravity runs so the rest of the pile can fall and merge.
    if(a.tier===LAST){
      a.popIn -= TICK;
      if(a.popIn<=1e-10){
        events.push({type:'pop',id:a.id,tier:a.tier,x:a.x,y:a.y});
        balls.splice(i--,1);
        continue;
      }
    }
    a.grace = Math.max(0,a.grace-TICK);
    a.vy += GRAVITY*TICK;
    a.vx *= .998;
    a.spin *= .989;
    a.x += a.vx*TICK;
    a.y += a.vy*TICK;
    a.angle = (a.angle+a.spin*TICK)%(2*Math.PI);
  }

  // Match first, so an adjacent third piece cannot displace a touching pair.
  // Remove both before scanning again. A new piece has a short merge grace time.
  for(let i=0;i<balls.length;i++){
    const a = balls[i];
    if(a.tier===LAST) continue; // Farmers can collide, but never pair up.
    const d = RADII[a.tier]*2;
    for(let j=i+1;j<balls.length;j++){
      const b = balls[j];
      if(a.tier!==b.tier || (a.pair && a.pair!==b.id) || (b.pair && b.pair!==a.id)) continue;
      const dx = a.x-b.x, dy = a.y-b.y;
      if(!a.pair && dx*dx+dy*dy>(d+.1)*(d+.1)) continue;
      if(a.grace || b.grace){
        // Keep a match registered even if the two bounce apart during the
        // short animation. No third neighbour can steal either piece.
        a.pair=b.id;
        b.pair=a.id;
        continue;
      }
      balls.splice(j,1);
      balls.splice(i--,1);
      merge(s,a,b,events);
      break;
    }
  }

  for(let i=0;i<balls.length;i++){
    oldX[i] = balls[i].x-balls[i].vx*TICK;
    oldY[i] = balls[i].y-balls[i].vy*TICK;
  }
  // A handful of passes propagate the weight of the pile down to the floor.
  for(let pass=0;pass<8;pass++){
    for(let i=0;i<balls.length;i++){
      const a = balls[i], r = RADII[a.tier];
      for(let j=i+1;j<balls.length;j++){
        const b = balls[j], d = r+RADII[b.tier], dy = b.y-a.y;
        if(Math.abs(dy)>d) continue;
        const dx = b.x-a.x;
        const squared = dx*dx+dy*dy;
        if(squared>d*d) continue;
        // The solver can push neighbours together *after* the match pass.
        // Remember that instant of contact even if they immediately roll apart.
        if(a.tier!==LAST && a.tier===b.tier && !a.pair && !b.pair){
          a.pair=b.id;
          b.pair=a.id;
        }
        contact(a,events);
        contact(b,events);
        const length = Math.sqrt(squared);
        collide(a,b,dx,dy,length,d-length);
      }
      if(a.y>=HEIGHT-r) contact(a,events);
      boundaries(a,r);
    }
  }

  let above=false, quiet=true, falling=false, pendingPop=false;
  for(let i=0;i<balls.length;i++){
    const b = balls[i], r = RADII[b.tier];
    if(b.tier===LAST) pendingPop=true;
    // In a resting pile residual impulses overestimate motion. Only near
    // rest, blend towards actual displacement and damp the remaining spin.
    const dx = b.x-oldX[i], dy = b.y-oldY[i];
    if(Math.abs(dx)<.08 && Math.abs(dy)<.08){
      b.vx = b.vx*.08 + .92*dx/TICK;
      b.vy = b.vy*.08 + .92*dy/TICK;
      b.spin *= .85;
    }
    if(!b.landed) falling = true;
    if(b.landed && b.y<r-1) above = true;
    if(!b.landed || b.grace || b.pair || b.vx*b.vx+b.vy*b.vy>36 || Math.abs(b.spin*r)>8) quiet=false;
  }
  if(!falling) s.cooldown = Math.min(s.cooldown,.09);
  // Give the farmer a chance to free the pile before timing an overflow.
  s.danger = above && !pendingPop ? Math.min(1,s.danger+TICK/2) : 0;
  if(s.danger>1-1e-10){
    s.danger = 1;
    s.over = true;
    s.sleeping = true;
    events.push({type:'over'});
  }
  s.quiet = quiet && !pendingPop && !above && !s.cooldown ? s.quiet+TICK : 0;
  if(s.quiet>.3){
    s.sleeping = true;
    for(const a of balls) a.vx = a.vy = a.spin = 0;
  }
}

export function step(s,seconds){
  const events = [];
  if(!Number.isFinite(seconds) || seconds<=0 || s.over || s.sleeping) return events;
  s.carry += Math.min(3,seconds);
  while(s.carry+1e-10>=TICK){
    s.carry = Math.max(0,s.carry-TICK);
    tick(s,events);
    if(s.sleeping){
      s.carry = 0;
      break;
    }
  }
  if(s.carry<1e-10) s.carry = 0;
  return events;
}

const between = (n,min,max) => Number.isFinite(n) && n>=min && n<=max;
const count = n=>Number.isSafeInteger(n) && n>=0;
const starter = n=>count(n) && n<5;

// Rebuild with known fields only. An in-flight save retains both velocities and
// the random stream, so pausing and reloading cannot reroll the next piece.
export function restore(p){
  if(!p || p.version!==1 || !count(p.seed) || p.seed>0xffffffff ||
     !starter(p.current) || !starter(p.next) || !between(p.x,RADII[p.current],WIDTH-RADII[p.current]) ||
     !count(p.serial) || p.serial>1e9 || !count(p.score) || !count(p.best) || p.best<p.score ||
     !count(p.farmers) || !count(p.turns) || !between(p.cooldown,0,WAIT) ||
     !between(p.sweep,0,1) || !between(p.star,0,1) || !between(p.danger,0,1) ||
     typeof p.over!=='boolean' || typeof p.sleeping!=='boolean' ||
     p.over!==(p.danger===1) || !between(p.quiet,0,.32) || !between(p.carry,0,TICK) ||
     (p.sleeping && !p.over && (p.danger || p.cooldown)) ||
     !Array.isArray(p.bodies) || p.bodies.length>128) return null;
  const ids = new Set(), bodies = [];
  for(const b of p.bodies){
    if(!b || !count(b.id) || !b.id || b.id>p.serial || ids.has(b.id) ||
       !count(b.tier) || b.tier>LAST || typeof b.landed!=='boolean' ||
       !between(b.x,RADII[b.tier],WIDTH-RADII[b.tier]) || !between(b.y,-1024,HEIGHT-RADII[b.tier]) ||
       !between(b.vx,-2200,2200) || !between(b.vy,-2200,2200) ||
       !between(b.angle,-2*Math.PI,2*Math.PI) || !between(b.spin,-250,250) ||
       !count(b.pair) || !between(b.grace,0,.16)) return null;
    ids.add(b.id);
    const {id,tier,x,y,vx,vy,spin,angle,landed,grace,pair} = b;
    const body = {id,tier,x,y,vx,vy,spin,angle,landed,grace,pair};
    if(tier===LAST){
      body.popIn = b.popIn===undefined ? POP_DELAY : b.popIn;
      if(!between(body.popIn,0,POP_DELAY) || !body.popIn) return null;
    }
    bodies.push(body);
  }
  for(const a of bodies){
    if(p.sleeping && !p.over && (!a.landed || a.vx || a.vy || a.spin || a.grace || a.pair || a.y<RADII[a.tier]-1)) return null;
    if(a.pair && !bodies.some(b=>a!==b && a.pair===b.id && b.pair===a.id && a.tier===b.tier)) return null;
  }
  const {version,seed,serial,x,score,best,farmers,turns,sweep,star,over,danger,
    cooldown,carry,quiet,sleeping,current,next} = p;
  const s = {version,seed,serial,bodies,x,score,best,farmers,turns,sweep,star,over,
    danger,cooldown,carry,quiet,sleeping,current,next};
  // Older saves can contain sleeping farmers or two waiting to merge.
  for(const b of bodies) if(b.tier===LAST){
    b.pair=0;
    if(!over){wake(s);s.danger=0;}
  }
  return s;
}
