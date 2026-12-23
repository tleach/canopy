// Fixed positions keep every flower visible and remove the need to aim or drag.
export const kinds = ['poppy','sunflower','daisy'];
export const places = [
  {x:502,y:190,w:317,tilt:4,foot:492,bend:466},
  {x:240,y:310,w:315,tilt:-19,foot:445,bend:408},
  {x:754,y:290,w:308,tilt:18,foot:540,bend:593},
  {x:390,y:461,w:304,tilt:-5,foot:468,bend:437},
  {x:630,y:492,w:303,tilt:14,foot:528,bend:569}
];
export function restore(value){
  try{
    const list=JSON.parse(value);
    if(Array.isArray(list)&&list.length<=places.length&&list.every(name=>kinds.includes(name)))return list;
  }catch{}
  return [];
}
export function add(list,kind){
  if(list.length===places.length||!kinds.includes(kind))return list;
  return [...list,kind];
}
export function sprig(index){
  const {x,y,foot,bend}=places[index];
  const curve='M'+foot+' 641 Q'+bend+' '+(y+641)/2+' '+x+' '+y;
  const leaf=(cx,cy,angle,scale)=>'<use href="#leaf" transform="translate('+cx+' '+cy+') scale('+scale+' '+Math.abs(scale)+') rotate('+angle+')"/>';
  const sprays=[
    leaf(488,342,-32,-1.34)+leaf(493,326,-52,1.24),
    leaf(367,461,21,-1.48)+leaf(401,526,51,-1.74),
    leaf(632,427,25,1.42)+leaf(597,504,51,1.59),
    leaf(454,594,48,-1.01),
    leaf(551,604,47,1.12)
  ];
  return '<path d="'+curve+'" stroke="#214b21" stroke-width="15" fill="none"/>'+
    '<path d="'+curve+'" stroke="#759638" stroke-width="6" fill="none"/>'+sprays[index];
}
