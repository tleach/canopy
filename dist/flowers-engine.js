// Fixed positions let any mix of stems work without needing to aim or drag.
export const groups={
  garden:['poppy','sunflower','daisy','rose','hydrangea','dahlia'],
  blooms:['anemone','peony','lily','gypsophila'],
  foliage:['fern','eucalyptus','pampas','berries','bunny']
};
export const kinds=Object.values(groups).flat();
export const names={gypsophila:'baby’s breath',bunny:'bunny tails',pampas:'pampas grass'};
export const complete=5;
export const places = [
  {x:502,y:190,w:317,tilt:4,foot:492,bend:466},
  {x:240,y:310,w:315,tilt:-19,foot:445,bend:408},
  {x:754,y:290,w:308,tilt:18,foot:540,bend:593},
  {x:390,y:461,w:304,tilt:-5,foot:468,bend:437},
  {x:630,y:492,w:303,tilt:14,foot:528,bend:569},
  {x:166,y:502,w:235,tilt:-51,foot:453,bend:321},
  {x:834,y:494,w:235,tilt:52,foot:542,bend:664},
  {x:302,y:128,w:220,tilt:-22,foot:476,bend:404}
];
export function restore(value){
  try{
    const list=JSON.parse(value);
    if(Array.isArray(list)&&list.length<=places.length&&list.every(name=>kinds.includes(name)))return list;
  }catch{}
  return [];
}
export function add(list,kind){
  if(list.length>=places.length||!kinds.includes(kind))return list;
  return [...list,kind];
}
// The bottom of a spray meets its stem. Round blooms attach at the centre.
export function placement(index,kind){
  const pos=places[index];
  if(!groups.foliage.includes(kind)&&kind!=='gypsophila')return pos;
  const w=[350,350,350,274,264,248,248,226][index];
  const tilt=[3,-32,33,-26,27,-58,58,-23][index];
  const radians=tilt*Math.PI/180;
  const tx=pos.x-w*.452*Math.sin(radians),ty=pos.y+w*.452*Math.cos(radians);
  const bend=tx+Math.tan(radians)*(641-ty)*.42;
  return {...pos,w,tilt,tx,ty,bend};
}
export function sprig(index,kind){
  const {x,y,foot,bend,tx=x,ty=y}=placement(index,kind);
  const curve='M'+foot+' 641 Q'+bend+' '+(ty+641)/2+' '+tx+' '+ty;
  const leaf=(cx,cy,angle,scale)=>'<use href="#leaf" transform="translate('+cx+' '+cy+') scale('+scale+' '+Math.abs(scale)+') rotate('+angle+')"/>';
  const sprays=[
    leaf(488,342,-32,-1.34)+leaf(493,326,-52,1.24),
    leaf(367,461,21,-1.48)+leaf(401,526,51,-1.74),
    leaf(632,427,25,1.42)+leaf(597,504,51,1.59),
    leaf(454,594,48,-1.01),
    leaf(551,604,47,1.12)
  ];
  const dry=kind==='pampas'||kind==='bunny',fine=tx!==x;
  return '<path d="'+curve+'" stroke="'+(dry?'#91612d':'#214b21')+'" stroke-width="'+(fine?7:15)+'" fill="none"/>'+
    '<path d="'+curve+'" stroke="'+(dry?'#edc473':'#759638')+'" stroke-width="'+(fine?3:6)+'" fill="none"/>'+
    (fine?'':sprays[index]||'');
}
