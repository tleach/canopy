// Original Orchard Rush artwork. Replace "orchUid" with an instance prefix
// when placing more than one copy of the same fruit in the document.
function fruit(name, palette, body) {
  const gradient = (id, stops, centre = '31% 26% 82%') => {
    const [cx, cy, r] = centre.split(' ');
    return '<radialGradient id="@'+id+'" cx="'+cx+'" cy="'+cy+'" r="'+r+'">'+
      stops.map(([offset,colour])=>'<stop offset="'+offset+'%" stop-color="#'+colour+'"/>').join('')+
      '</radialGradient>';
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" viewBox="0 0 100 100" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      ${gradient('rind',palette)}
      ${gradient('leaf',[[0,'e7ff61'],[45,'9ada15'],[90,'1a991f'],[100,'18681f']],'57% 16% 83%')}
      <linearGradient id="@twig" x2="95%" y2="35%">
        <stop stop-color="#673617"/><stop offset=".45" stop-color="#cd8240"/><stop offset="1" stop-color="#733419"/>
      </linearGradient>
    </defs>${body}
  </svg>`.replaceAll('@', 'orchUid-'+name+'-');
}

// Leaf base at (0,0), tip at (36,-17).
function leaf(transform) {
  return `<g transform="${transform}">
    <path d="M0 0C0-16 13-22 36-17C25-5 18 6 0 0Z" fill="url(#@leaf)" stroke="#247323" stroke-width="1.25"/>
    <path d="M0 0Q15-10 33-16Q14 5 0 0Z" fill="#087f2a" opacity=".34"/>
    <path d="M2-1Q12-10 28-14" fill="none" stroke="#14631f" stroke-width="1.6" opacity=".66"/>
    <path d="M4-9Q10-18 25-17Q10-15 4-9" fill="#fffdb8"/>
  </g>`;
}

const apple = fruit('apple',[
  [0,'ff9981'],[25,'ff5753'],[53,'ff253a'],[76,'e00425'],[92,'a80432'],[100,'e12d3c']
],`
  <path d="M50 24C35 17 20 18 11 31C-4 51 15 91 33 95C40 97 44 92 50 92C56 92 61 97 68 95C87 91 103 47 89 30Q77 12 50 24Z" fill="url(#@rind)" stroke="#8a152d" stroke-width="2.3"/>
  <path d="M10 35Q21 14 49 25Q26 19 10 35M53 25Q80 13 90 35Q75 17 53 25" fill="#ffb5a1"/>
  <path d="M15 66Q32 92 58 79Q78 69 91 42Q85 79 69 88C60 94 56 85 48 86C43 86 39 92 32 89Q21 84 15 66" fill="#ad002f" opacity=".43"/>
  <path d="M20 74Q31 87 49 84Q39 87 35 89Q26 88 20 74" fill="#ff7846" opacity=".8"/>
  <path d="M39 28Q50 34 63 26Q57 34 51 34Q45 33 39 28" fill="#971129"/>
  <path d="M47 31Q47 15 35 8Q39 3 43 4Q54 13 52 31Z" fill="url(#@twig)" stroke="#652a24" stroke-width="1.7"/>
  ${leaf('translate(50 24) rotate(4) scale(1.09 1.12)')}
  <path d="M14 49C11 37 23 25 34 28C43 32 27 34 23 42Q17 56 14 49" fill="#ffefdf"/>
  <ellipse cx="19" cy="56" rx="2.8" ry="3.7" fill="#ffe1ce"/>
  <path d="M69 27Q84 25 87 42Q82 32 69 29" fill="#ffb2a1"/>
  <path d="M77 81Q88 62 89 50Q89 66 77 81" fill="#ff8892"/>
`);

const orange = fruit('orange',[
  [0,'ffdf74'],[29,'ffac29'],[55,'ff8513'],[77,'fd5b05'],[93,'d83c02'],[100,'ff8133']
],`
  <path d="M49 18C74 14 95 33 94 56C92 79 78 96 50 96C23 97 6 79 6 56C5 32 22 17 49 18Z" fill="url(#@rind)" stroke="#b04011" stroke-width="2"/>
  <path d="M10 44Q17 16 53 20Q21 21 10 44M62 20Q87 25 92 50Q85 28 62 20" fill="#ffea6e"/>
  <path d="M13 68Q30 92 59 80Q80 71 91 47C92 74 75 94 50 94Q22 93 13 68" fill="#e24f04" opacity=".37"/>
  <path d="M15 73Q25 86 43 88Q58 92 68 86Q58 95 39 91Q23 88 15 73" fill="#ffa222"/>
  <path d="M41 21Q49 22 57 17Q58 22 66 24Q59 26 60 30L53 27L47 31L48 25Z" fill="#6c8c0c"/>
  <path d="M53 24Q53 12 62 7L65 11Q58 14 57 24Z" fill="url(#@twig)" stroke="#68371c" stroke-width="1.5"/>
  ${leaf('translate(54 21) scale(-1.14 .92) rotate(0)')}
  <path d="M19 48Q24 35 38 31Q43 30 42 34Q41 36 34 38Q28 40 24 48C21 53 17 53 19 48Z" fill="#fff9d1"/>
  <circle cx="18" cy="56" r="2.7" fill="#fff0ad"/>
  <path d="M85 41Q91 52 82 66Q87 54 85 41" fill="#ffd766"/>
  ${[[59,71],[70,72],[66,67],[74,61],[77,54],[30,67],[39,72],[48,75],[50,66],[57,79]].map(([x,y])=>
    '<circle cx="'+x+'" cy="'+y+'" r="1.7" fill="#dc4204" opacity=".56"/><path d="M'+(x-1.6)+' '+(y+1)+'q1.6 1.9 3.2 0" fill="none" stroke="#ffc73a" stroke-width="1.1"/>').join('')}
`);

const lemon = fruit('lemon',[
  [0,'fffeb0'],[25,'fff660'],[53,'ffed0b'],[74,'ffd001'],[90,'eda000'],[100,'ffcd1b']
],`
  <path d="M8 62C14 58 9 44 24 31C35 20 50 14 65 16C77 18 80 10 87 14C96 19 90 28 92 32C99 59 73 85 46 86C32 87 28 82 19 85C7 89-2 72 8 62Z" fill="url(#@rind)" stroke="#b28304" stroke-width="2.3"/>
  <path d="M9 65Q17 58 16 50Q13 61 15 66Q8 66 8 72Z" fill="#fffac4"/>
  <path d="M14 76Q36 89 62 66Q80 51 90 28C98 59 68 82 45 84C31 85 27 79 19 83Q11 86 8 76Q11 80 14 76" fill="#e9a200" opacity=".48"/>
  <path d="M36 81Q68 82 88 44Q78 81 36 81" fill="#ffeb37"/>
  <path d="M75 26Q88 19 88 7L84 6Q82 17 74 22" fill="url(#@twig)" stroke="#896021" stroke-width="1.3"/>
  ${leaf('translate(75 21) scale(-1.08 .92) rotate(2)')}
  <path d="M22 48C21 42 38 24 53 25Q60 28 51 31Q37 34 29 47Q24 54 22 48" fill="#ffffea"/>
  <circle cx="22" cy="56" r="3" fill="#fffef0"/>
  <path d="M68 57l2 1m-15 8 2 1m18-22 2 1m-8 3 1 1m12-16 1 1" stroke="#d89f01" stroke-width="3" opacity=".54"/>
`);

const pear = fruit('pear',[
  [0,'eaff77'],[27,'b5f932'],[54,'78e31d'],[75,'42b918'],[91,'1b8718'],[100,'6bca20']
],`
  <path d="M52 22Q53 12 64 4L69 8Q59 13 57 26Z" fill="url(#@twig)" stroke="#713f19" stroke-width="2"/>
  ${leaf('translate(55 19) scale(-.94 .87) rotate(1)')}
  <path d="M54 19C72 18 69 37 81 48C101 68 86 99 55 96C24 96 3 81 13 58C18 46 30 44 36 31Q42 18 54 19Z" fill="url(#@rind)" stroke="#31851a" stroke-width="2.3"/>
  <path d="M13 66Q25 89 53 82Q77 77 76 46C105 73 78 98 50 94Q17 92 13 66" fill="#1e970c" opacity=".35"/>
  <path d="M20 77Q35 91 62 88Q40 96 20 77" fill="#cae52d"/>
  <path d="M42 35Q47 24 55 24C60 24 58 28 53 30Q49 31 45 37Q41 41 42 35M20 65C18 57 26 48 32 47Q40 47 34 52Q28 57 27 62Q26 71 20 65" fill="#ffffd5"/>
  <path d="M78 52Q90 62 81 76Q85 61 78 52" fill="#b9ff6e"/>
  <circle cx="25" cy="72" r="2.7" fill="#fffcd0"/>
  <path d="M57 63h.1m-8 10h.2m15-3h.1m-8 8h.1m12-19h.2" stroke="#629211" stroke-width="3.3" opacity=".57"/>
`);

function berry(x,y,r,turn) {
  return `<g transform="translate(${x} ${y}) scale(${r/30})">
    <circle r="30" fill="url(#@rind)" stroke="#16347f" stroke-width="2"/>
    <path d="M-23 13Q-5 27 19 11Q13 29-8 25Q-18 22-23 13" fill="#52abff" opacity=".45"/>
    <path d="M-25-7Q-21-19-11-22Q-4-22-9-17Q-15-16-20-6Q-25-1-25-7" fill="#dcffff"/>
    <circle cx="-24" cy="2" r="2.5" fill="#bafcff"/>
    <g transform="rotate(${turn}) translate(5 -8)">
      <ellipse rx="14" ry="11" fill="#84c9ff"/>
      <path d="M-1-13L4-6L14-8L10 0L13 7L4 6L0 12L-5 6L-14 6L-10-1L-14-8L-5-6Z" fill="#213b94"/>
      <ellipse rx="6" ry="4.7" cy="-1" fill="#0c245d"/>
    </g>
  </g>`;
}
const blueberries = fruit('blue',[
  [0,'a8f4ff'],[25,'46cbff'],[55,'148cff'],[78,'2253c0'],[92,'15329a'],[100,'3277fa']
],`
  ${leaf('translate(49 35) scale(-1.08 1.1) rotate(-15)')}
  ${leaf('translate(45 32) scale(.89 1.08) rotate(-15)')}
  ${berry(34,49,29,-5)}
  ${berry(69,43,26,12)}
  ${berry(49,65,31,49)}
`);

function grape(x,y,r) {
  return `<g transform="translate(${x} ${y}) scale(${r/17})">
    <circle r="17" fill="url(#@rind)" stroke="#531495" stroke-width="1.9"/>
    <ellipse cx="-8" cy="-9" rx="5.6" ry="3" transform="rotate(-32 -8 -9)" fill="#ffe2ff"/>
    <circle cx="-11" cy="-2" r="1.5" fill="#f3b4ff"/>
    <path d="M-2 13Q11 11 14 3Q11 14-2 13" fill="#cc66ff"/>
  </g>`;
}
const grapes = fruit('grape',[
  [0,'f0aaff'],[26,'d266ff'],[56,'aa27f1'],[78,'7c0fc3'],[91,'5d0ca5'],[100,'c746f8']
],`
  <path d="M44 29Q54 21 50 8L57 4Q65 22 48 34" fill="url(#@twig)" stroke="#5d321f" stroke-width="2"/>
  ${leaf('translate(53 23) scale(.93 .97) rotate(6)')}
  ${leaf('translate(50 20) scale(-.9 .88) rotate(0)')}
  ${grape(45,82,14)}
  ${grape(70,62,15)}
  ${grape(28,60,17)}
  ${grape(77,36,17)}
  ${grape(24,36,18)}
  ${grape(50,62,19)}
  ${grape(51,33,18)}
`);

export const fruitArt = [apple,orange,lemon,pear,blueberries,grapes];
