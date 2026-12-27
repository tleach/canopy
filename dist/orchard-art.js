// Orchard Rush artwork. The symbol sheet is shared between goals, the map
// and the board. All the shapes have the same 100 × 100 coordinate system.
function palette(id,colours,radial=false){
 const type=radial?'radialGradient':'linearGradient';
 const pos=radial?'cx=".32" cy=".18" r=".82"':'x2=".15" y2="1"';
 return '<'+type+' id="or-'+id+'" '+pos+'>'+colours.split(' ').map((colour,i,stops)=>
  '<stop offset="'+i/(stops.length-1)+'" stop-color="#'+colour+'"/>').join('')+'</'+type+'>';
}
const paints=[
 palette('willow','ffed9f f2ac41 c16a29 8a3922'),
 palette('rim','fff4aa ffd364 e59030 b3531f'),
 palette('fruitwood','a64f26 53241a 864525'),
 palette('sunshine','fffed6 fff180 ffd036 ff9c0e e15c0d',true),
 palette('rays','fff589 ffca36 df771a'),
 palette('sprout','efff86 97ea33 38ac38 087153'),
 palette('frozen','ffffff a4f9ff 52bffa 76eaff'),
 palette('petals','fff3ec ffa1c3 f34186 b52167'),
 palette('pollen','fffde0 fbe344 f9a401 e76613',true),
 palette('amber','ffff95 ffd634 fb9e08 dc500b'),
 palette('wings','ffffff c6ffff 65bff0'),
 palette('magic','ffa9eb ee8fff aa54fc 6235d2'),
 palette('book','fff4be fff1a0 f8c86d'),
 palette('berry','ffa877 f64b39 b72832'),
 palette('lagoon','8dffff 4edbd7 18adad 047e91')
].join('');
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const turn=(n,body)=>repeat(n,i=>'<g transform="rotate('+360*i/n+' 50 50)">'+body+'</g>');
const leaf=`<path d="M5 75Q7 30 89 12Q87 74 41 82Q20 85 5 75Z" fill="url(#or-sprout)" stroke="#154837" stroke-width="6"/>
 <path d="M14 71L75 28Q54 62 14 71" fill="#1e8230"/>
 <path d="M21 52Q36 32 61 29" fill="none" stroke="#f0ff98" stroke-width="5"/>`;
const star=`<path d="M43 9Q50-3 57 9L69 32L93 36Q102 39 95 48L77 65L81 89Q82 99 72 94L50 83L27 94Q17 99 18 88L23 65L5 48Q-2 39 8 36L32 32Z" fill="url(#or-sunshine)" stroke="#974119" stroke-width="3.4"/>
 <path d="M50 6L50 55L34 35L9 40L34 34ZM50 55L68 35L91 39ZM50 55L22 90L25 65Z" fill="#fffaaf"/>
 <path d="M50 55L75 64L78 91L50 79ZM50 55L23 90L50 79Z" fill="#ed7c09" opacity=".66"/>
 <path d="M24 38L35 36L47 13" fill="none" stroke="#fff" stroke-width="5"/>`;
const basket=`<path d="M19 48C17-8 83-8 81 48" fill="none" stroke="#592d1b" stroke-width="15"/>
 <path d="M19 48C17-8 83-8 81 48" fill="none" stroke="url(#or-rim)" stroke-width="10"/>
 <path d="M22 27Q31 5 55 7" fill="none" stroke="#fff6b1" stroke-width="3"/>
 <path d="M6 42Q50 29 94 42L82 86Q79 97 50 97T18 86Z" fill="url(#or-willow)" stroke="#54211c" stroke-width="3"/>
 <path d="M10 58Q50 71 90 58M15 73Q50 86 85 73M20 86Q50 95 80 86" stroke="#873b1e" stroke-width="4" fill="none"/>
 <path d="M13 60Q50 73 87 60M17 75Q50 88 83 75" stroke="#ffe185" stroke-width="2.2" fill="none"/>
 ${repeat(5,i=>'<path d="M'+(20+i*15)+' 50l'+(8-i*4)+' 39" stroke="#ffcd64" stroke-width="6" stroke-dasharray="10 7" stroke-dashoffset="'+(i%2?1:9)+'"/>')}
 <ellipse cx="50" cy="45" rx="46" ry="11" fill="url(#or-fruitwood)" stroke="#5c271d" stroke-width="6"/>
 <ellipse cx="50" cy="44" rx="45" ry="10" fill="none" stroke="url(#or-rim)" stroke-width="8"/>
 <path d="M8 41Q19 35 47 35" fill="none" stroke="#fff5b6" stroke-width="3"/>
 <path d="M44 50H56V69H68L50 88L32 69H44Z" fill="#fffbd2" stroke="#6c3217" stroke-width="4"/>`;
const bee=`<path d="M40 47C-6 32 21-3 37 10Q50 20 48 44C68-1 102 26 79 43L55 51Z" fill="url(#or-wings)" stroke="#20334a" stroke-width="5"/>
 <path d="M44 44Q33 28 33 20M54 43L71 29" fill="none" stroke="white" stroke-width="5"/>
 <path d="M68 54Q92 48 98 65L80 70" fill="#311e29"/>
 <path d="M49 37C92 37 101 95 55 91C18 90 11 38 49 37Z" fill="url(#or-sunshine)" stroke="#331d28" stroke-width="5"/>
 <path d="M46 37Q60 68 40 85L54 91Q75 63 59 38ZM68 42Q83 63 65 89L78 85Q90 70 81 51Z" fill="#381e29"/>
 <circle cx="27" cy="60" r="23" fill="url(#or-pollen)" stroke="#341f29" stroke-width="5"/>
 <path d="M20 38L13 26M31 38L36 26" stroke="#351d2f" stroke-width="4"/>
 <path d="M15 55v5M32 55v5M19 68q5 6 10-1" fill="none" stroke="#391b31" stroke-width="5"/>`;
const sun=`<g stroke="#7d370e" stroke-width="8">${turn(8,'<path d="M50 6V18"/>')}<circle cx="50" cy="50" r="24" fill="#fff194"/></g>
 <g stroke="#fffbb6" stroke-width="5">${turn(8,'<path d="M50 6V18"/>')}<circle cx="50" cy="50" r="23" fill="url(#or-sunshine)"/></g>`;
const plot=`<rect x="3" y="3" width="94" height="94" rx="20" fill="url(#or-rays)" stroke="#ffed96" stroke-width="3"/>
 <rect x="10" y="10" width="80" height="80" rx="14" fill="#cb7310" stroke="#9f5006" stroke-width="3"/>
 <path d="M12 40L40 12M12 71L71 12M28 88L89 27M59 88L88 59" stroke="#f9af27" stroke-width="13"/>
 <path d="M15 20Q15 12 25 12H75" fill="none" stroke="#fff099" stroke-width="2"/>`;
const snow=`<g fill="none" stroke="#1c74b4" stroke-width="13">${turn(6,'<path d="M50 50V7M35 17L50 29L65 17"/>')}</g>
 <g fill="none" stroke="#f0ffff" stroke-width="8">${turn(6,'<path d="M50 50V7M35 17L50 29L65 17"/>')}</g>
 <circle cx="50" cy="50" r="10" fill="#74e7ff" stroke="white" stroke-width="5"/>`;
function ice(thick){
 return `<rect x="4" y="4" width="92" height="92" rx="16" fill="#6ce4fa" fill-opacity="${thick ? .24 : .08}" stroke="url(#or-frozen)" stroke-width="${thick?8:5}"/>
  ${thick?'<rect x="12" y="12" width="76" height="76" rx="10" fill="none" stroke="#ddffff" stroke-width="4"/><path d="M7 13L23 23L32 12L53 10L49 30L38 14L24 36L13 24M57 96L66 81L74 86L92 69L96 83L84 94Z" fill="#adf6ff"/>':''}
  <path d="M5 48L12 60L15 82L23 71L34 89L43 77L55 96L12 94L4 86ZM62 6L81 16L78 33L94 23L94 9Z" fill="url(#or-frozen)"/>
  <path d="M12 49V21Q12 13 22 12H69M46 90H79Q89 90 89 75" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3"/>
  <g transform="translate(0 0) scale(.47)">${snow}</g>
  ${thick?'<g transform="translate(61 5) scale(.36)">'+snow+'</g>':''}`;
}
const lock=`<path d="M24 53V35C24-2 76-2 76 35V53" fill="none" stroke="#442320" stroke-width="20"/>
 <path d="M24 53V35C24-2 76-2 76 35V53" fill="none" stroke="url(#or-book)" stroke-width="10"/>
 <rect x="9" y="38" width="82" height="57" rx="14" fill="url(#or-rim)" stroke="#492116" stroke-width="6"/>
 <path d="M22 46H76" stroke="#fff8c7" stroke-width="5"/>
 <path d="M42 70A12 12 0 1 1 58 70L61 84H39Z" fill="#43232a"/>`;
const tendril='M8 92C-3 58 66 82 96 29M2 30C12 4 78 8 88 24Q97 36 79 52';
const vine=`<path d="${tendril}" fill="none" stroke="#103825" stroke-width="15"/>
 <path d="${tendril}" fill="none" stroke="#58941c" stroke-width="10"/>
 <path d="${tendril}" fill="none" stroke="#c9fa38" stroke-width="4"/>
 <g transform="translate(7 2) rotate(15) scale(.41)">${leaf}</g>
 <g transform="translate(48 55) rotate(19) scale(.5)">${leaf}</g>
 <g transform="translate(84 22) scale(-.36 .36)">${leaf}</g>
 <g transform="translate(0 56) scale(.44)">${lock}</g>`;
const flower=`<path d="M25 54Q14 54 7 40Q6 19 28 22Q37 3 50 6Q68 6 71 23Q94 17 95 42Q96 55 81 60Q91 77 73 90Q62 98 50 87Q32 100 16 84Q7 70 19 58Z" fill="#a71852" stroke="#8c2148" stroke-width="5"/>
 ${turn(5,'<path d="M48 56C-2 16 65-20 69 26Q69 39 53 56Z" fill="url(#or-petals)" stroke="#da3866" stroke-width="2.6"/><path d="M36 24Q37 11 52 12" fill="none" stroke="#fff4ef" stroke-width="5"/>')}
 <circle cx="50" cy="50" r="19" fill="url(#or-pollen)" stroke="#a5352b" stroke-width="4"/>`;
const bud=`<path d="M48 84C17 74 10 22 50 7C82 19 89 55 57 84Z" fill="url(#or-petals)" stroke="#8c2148" stroke-width="6"/>
 <path d="M30 30Q36 18 48 14" fill="none" stroke="#fff4ff" stroke-width="5"/>
 <path d="M52 68Q59 41 75 29Q87 56 52 68" fill="#ff81a7"/>
 <path d="M50 92Q6 88 7 51Q36 50 48 72Q65 42 94 46Q92 80 50 92Z" fill="url(#or-sprout)" stroke="#144523" stroke-width="5"/>
 <path d="M53 83L80 58" fill="none" stroke="#f3ff8c" stroke-width="6"/>`;
const honey=`<path d="M49 3C43 19 14 44 14 62A36 35 0 0 0 86 62C86 44 55 19 49 3Z" fill="url(#or-amber)" stroke="#7d3210" stroke-width="5"/>
 <path d="M25 60Q27 48 41 35" stroke="#fff9bb" stroke-width="9" fill="none"/>
 <circle cx="30" cy="74" r="5" fill="#ffdd39"/>`;
const sticky=`<rect x="4" y="4" width="92" height="91" rx="23" stroke="#f99611" stroke-width="6" fill="#ffba14" fill-opacity=".16"/>
 <path d="M4 48V19Q6 4 24 4H77Q95 4 96 29C82 8 96 55 79 54S78 18 66 18C59 18 62 32 53 32S47 19 36 19C21 19 33 63 17 64Q4 63 4 48Z" fill="url(#or-amber)" stroke="#a35308" stroke-width="3"/>
 <path d="M12 28Q11 11 25 11H73M12 45V39M81 45V33" fill="none" stroke="#fffba6" stroke-width="5"/>
 <path d="M10 75Q13 70 22 80T48 88Q48 97 31 96Q16 97 10 75Z" fill="url(#or-amber)"/>`;
const belt=`<rect x="3" y="75" width="94" height="23" rx="9" stroke="#6cfeee" stroke-width="3" fill="#113e46"/>
 <path d="M19 80L29 87L19 94M44 80L54 87L44 94M69 80L79 87L69 94" fill="none" stroke="#91fff1" stroke-width="6"/>`;
const ring=(out=false)=>`<ellipse cx="50" cy="63" rx="45" ry="14" fill="#271346" stroke="#f8bfff" stroke-width="10"/>
 <ellipse cx="50" cy="63" rx="43" ry="13" fill="none" stroke="#9a49ea" stroke-width="5"/>
 <path transform="translate(0 ${out?25:0})" d="M42 32H58V51H74L50 69L26 51H42Z" fill="#ffedff" stroke="#491d7b" stroke-width="3"/>`;
const calendar=`<rect x="6" y="14" width="88" height="80" rx="16" fill="url(#or-book)" stroke="#673326" stroke-width="5"/>
 <path d="M6 41V28Q6 14 23 14H77Q94 14 94 28V41Z" fill="url(#or-berry)"/>
 <path d="M28 7V23M72 7V23" fill="none" stroke="#3c2732" stroke-width="14"/>
 <path d="M28 7V23M72 7V23" fill="none" stroke="#fff3b5" stroke-width="8"/>
 <g transform="translate(27 43) scale(.46)">${star}</g>`;
const map=`<path d="M4 23L32 6L67 23L95 7V78L67 95L32 78L4 94Z" fill="url(#or-book)" stroke="#6d341b" stroke-width="5"/>
 <path d="M32 6L67 23V95L32 78Z" fill="#afca5c"/>
 <path d="M5 83Q29 50 36 59T60 28L85 13L69 22L33 6L5 23Z" fill="#83cf67"/>
 <path d="M6 77Q20 37 38 60T76 37" fill="none" stroke="#773619" stroke-width="6" stroke-dasharray="5 10"/>
 <path d="M74 66Q52 40 52 28A21 21 0 1 1 94 28Q94 42 74 66Z" fill="url(#or-berry)" stroke="#772634" stroke-width="4"/>
 <circle cx="73" cy="27" r="9" fill="#fff3cb"/>`;
const market=`<rect x="12" y="28" width="76" height="64" rx="6" fill="url(#or-rim)" stroke="#642421" stroke-width="5"/>
 <rect x="20" y="40" width="60" height="31" fill="#562329"/>
 <path d="M17 10H83L96 37H4Z" fill="url(#or-book)" stroke="#6f3325" stroke-width="4"/>
 ${repeat(5,i=>'<path d="M'+(5+i*18)+' 36L'+(17+i*13.2)+' 10h13.2L'+(23+i*18)+' 36v4a9 9 0 0 1-18 0Z" fill="url(#or-'+(i%2?'book':'berry')+')"/>')}
 <circle cx="32" cy="63" r="9" fill="url(#or-sprout)"/><circle cx="50" cy="60" r="11" fill="url(#or-berry)"/><circle cx="69" cy="62" r="10" fill="url(#or-amber)"/>
 <path d="M11 73H89" stroke="#ffef95" stroke-width="8"/>`;

const symbols={
 basket,bee,star,lock,map,daily:calendar,market,
 plot:plot+'<g transform="translate(9 9) scale(.82)">'+sun+'</g>',
 frost:snow,blossom:flower,honey,
 vine:'<g transform="translate(7 0) scale(.96)">'+leaf+'</g><g transform="translate(0 35) scale(.64)">'+lock+'</g>',
 conveyor:'<g transform="translate(0 -80) scale(1 1.5)">'+belt+'</g>',
 portal:ring(),
 plotBase:plot,sun,ice:ice(false),ice2:ice(true),twine:vine,bud,sticky,
 right:belt,left:'<g transform="translate(100 0) scale(-1 1)">'+belt+'</g>',
 in:'<g transform="translate(0 18)">'+ring()+'</g>',
 out:'<g transform="translate(0 -42)">'+ring(true)+'</g>',
 hole:'<rect x="3" y="3" width="94" height="94" rx="21" fill="#072824" stroke="#45725a" stroke-width="2"/><path d="M8 74V25Q8 9 25 9H76Q92 9 92 25" stroke="#061d1e" stroke-width="8" fill="none"/>'
};

export const orchardSymbols=paints+Object.entries(symbols).map(([name,svg])=>
 '<symbol id="or-'+name+'" viewBox="0 0 100 100" stroke-linejoin="round" stroke-linecap="round">'+svg+'</symbol>').join('');

export function art(name){
 return '<svg aria-hidden="true" class="orchArt or-'+name+'" viewBox="0 0 100 100"><use href="#or-'+name+'"/></svg>';
}

// The overlay is a sibling of the moving piece, anchored to the board.
export function terrainArt({plot,frost,vine,blossom,honey,conveyor,portal,hole}){
 if(hole)return art('hole');
 let html=plot?art('plotBase')+art('sun'):'';
 if(frost)html+=art(frost===2?'ice2':'ice');
 if(vine)html+=art('twine');
 if(blossom)html+=art(blossom===2?'bud':'blossom');
 if(honey)html+=art('sticky');
 if(conveyor)html+=art(conveyor<0?'left':'right');
 if(portal)html+=art(portal==='in'?'in':'out');
 return html;
}
