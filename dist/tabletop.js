// Shared by the three tabletop puzzles. Game records are independent.
export const $=id=>document.getElementById(id);
export function readSave(key){
 try{return JSON.parse(localStorage.getItem('canopy.'+key+'.v1'));}catch{return null;}
}
export function writeSave(key,state){
 try{
  localStorage.setItem('canopy.'+key+'.v1',JSON.stringify(state));
  $('storage').hidden=true;
 }catch{$('storage').hidden=false;}
}
export function sheet(title,paragraphs,choices=[]){
 const modal=$('modal'),box=$('sheet');
 $('heading').textContent=title;
 box.replaceChildren();
 for(const text of paragraphs){
  const p=document.createElement('p');p.textContent=text;box.append(p);
 }
 for(const [text,fn] of choices){
  const button=document.createElement('button');
  button.textContent=text;
  button.className='primary';
  button.onclick=()=>{modal.close();fn();};
  box.append(button);
 }
 $('close').textContent=choices.length?'Cancel':'Got it';
 $('close').onclick=()=>modal.close();
 if(!modal.open)modal.showModal();
}
