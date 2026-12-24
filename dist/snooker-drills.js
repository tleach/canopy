import {createFrame,BAULK} from './snooker-engine.js';

// Each layout is a fresh practice frame. Ball IDs stay the same as in a match,
// so challenges use the normal contacts, fouls, pockets and saved shot record.
const setups=[
  {
    title:'Straight red',
    goal:'Pot the red.',
    tip:'Aim through the centre of the red towards the middle pocket. Try a gentle stroke.',
    white:[0,0],reds:[[.54,0]]
  },
  {
    title:'Corner cut',
    goal:'Pot the red in a corner.',
    tip:'Aim a little off centre. Line up the red’s path with the nearest corner pocket.',
    white:[.37,-.69],reds:[[.51,-1.43]],
    check:({balls})=>Math.abs(balls[7].z)>BAULK
  },
  {
    title:'The plant',
    goal:'Pot the far red using the near red.',
    tip:'Line up the two reds with the middle pocket. Send the near red into the centre of the far red.',
    white:[-.02,.16],reds:[[.451,.146],[.617,.091]],
    check:({lastShot})=>lastShot.potted.includes(8)
  },
  {
    title:'Follow through',
    goal:'Pot the red. Leave the white on the D side of the line.',
    tip:'Strike high on the white to make it follow the red. Ease off if both balls go in.',
    white:[.178,.529],reds:[[.354,.84]],
    check:({balls})=>balls[0].z>BAULK
  },
  {
    title:'Screw back',
    goal:'Pot the red. Draw the white back past the line.',
    tip:'Strike low on the white with a firm stroke. Aim for a full hit so it comes back towards you.',
    white:[.241,1.21],reds:[[.01,.9625]],
    check:({balls})=>balls[0].z>BAULK
  },
  {
    title:'The double',
    goal:'Pot the red off a cushion.',
    tip:'Try a 60% pull. Send the red off the nearest long cushion towards the far corner.',
    white:[.295,-1.052],reds:[[.59,-1.15]],
    check:({lastShot})=>Array.isArray(lastShot.cushions)&&lastShot.cushions.includes(7)
  }
];

export const drills=setups.map(({title,goal,tip})=>({title,goal,tip}));

export function drillFrame(index){
  const {white,reds,goal}=setups[index];
  const frame=createFrame();
  frame.inHand=false;
  frame.message=goal;
  for(const ball of frame.balls){
    const spot=ball.id===0?white:reds[ball.id-7];
    ball.alive=!!spot;
    if(spot)[ball.x,ball.z]=spot;
  }
  return frame;
}

export function passed(index,frame){
  const shot=frame?.lastShot;
  if(!setups[index]||!shot||frame.rolling||shot.penalty||!shot.points||
     shot.first!==7||!Array.isArray(shot.potted))return false;
  const {check}=setups[index];
  return !check||!!check(frame);
}
