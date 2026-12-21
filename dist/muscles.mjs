const groups={
  "dbrow": [
    "支撑单臂哑铃划船",
    "背阔肌、肩胛骨之间的上背",
    "肱二头肌、肩后束",
    "lat mid",
    "bi rear"
  ],
  "press": [
    "中立握哑铃地板卧推",
    "胸大肌",
    "肱三头肌、肩前束",
    "pec",
    "tri front"
  ],
  "split": [
    "原地分腿蹲",
    "大腿前侧、臀大肌",
    "腹部稳定肌群",
    "quad glute",
    "abs"
  ],
  "lateral": [
    "哑铃侧平举",
    "三角肌中束（肩侧）",
    "上斜方肌",
    "side",
    "trap"
  ],
  "deadbug": [
    "小幅度死虫式",
    "腹部核心",
    "髋屈肌群",
    "abs",
    "hip"
  ],
  "rdl": [
    "哑铃罗马尼亚硬拉",
    "臀大肌、大腿后侧",
    "脊柱两侧稳定肌群",
    "glute ham",
    "spine"
  ],
  "rear": [
    "坐姿俯身反向飞鸟",
    "三角肌后束（肩后）",
    "肩胛骨之间的上背",
    "rear",
    "mid"
  ],
  "push": [
    "俯卧撑",
    "胸大肌、肱三头肌",
    "肩前束、腹部核心",
    "pec tri",
    "front abs"
  ],
  "curl": [
    "哑铃弯举",
    "肱二头肌、肱肌（上臂前侧）",
    "前臂肌群",
    "bi",
    "fore"
  ]
};
const front={pec:'M1 46Q20 38 24 53Q24 68 1 64Z',front:'M19 43Q33 40 32 56L26 56Z',bi:'M25 59Q38 54 34 84Q23 86 25 59',fore:'M30 87Q42 79 41 112L37 112Z',abs:'M1 68L17 67L13 99L2 109Z',hip:'M13 102L20 97L21 119L8 112Z',quad:'M5 116L20 120Q25 135 17 164L8 161Z'}
const back={trap:'M7 31L23 41L2 46Z',mid:'M2 48L21 44L19 62L2 76Z',lat:'M22 60L17 91L5 84L5 77Z',rear:'M23 43Q35 40 34 59L23 56Z',tri:'M25 60L34 61L35 84Q24 85 25 60',spine:'M1 68L4 75L6 101L1 102Z',glute:'M1 104Q25 94 21 121Q13 128 1 121Z',ham:'M5 125L21 125L17 163L9 161Z'}
const body='M0 23L7 23L8 32L24 39Q37 39 36 60L37 82Q45 91 44 113L48 123L45 133L38 125L36 114L27 87L22 68L17 90L23 114Q26 134 19 162Q23 177 16 207L22 215L8 215L7 203L6 169L1 123L0 123Z'
function diagram(a,b){
function face(x,parts,title){
const paths=Object.entries({...parts,side:'M28 42Q37 43 35 60L31 57Z'}).map(([id,d])=>'<path d="'+d+'" fill="'+(a.split(' ').includes(id)?'#e76730':b.split(' ').includes(id)?'#368bc1':'#c8d5d6')+'"/>').join('')
const side='<path fill="#e0e8e8" d="'+body+'"/>'+paths
return '<g transform="translate('+x+' 3)" stroke="#f6f8f7" stroke-width=".9">'+side+'<g transform="scale(-1 1)">'+side+'</g><ellipse cy="17" rx="12" ry="15" fill="#cfdbdc"/><text stroke="none" y="234" fill="#38585a" text-anchor="middle" font-size="14">'+title+'</text></g>'}
return '<svg aria-hidden="true" viewBox="0 0 210 246">'+face(52,front,'正面')+face(158,back,'背面')+'</svg>'}

export function muscleMap(id){
  if(!Object.hasOwn(groups,id))return '';
  const [name,a,b,x,y]=groups[id];
  return `<div class="muscle-map">${diagram(x,y)}<div><strong>${name}</strong><p><b>主练</b><br>${a}</p><p><em>协同 / 稳定</em><br>${b}</p></div></div>`;
}
export const atlas=()=>Object.keys(groups).map(muscleMap).join('');
const page=document.getElementById('muscleAtlas');
if(page)page.innerHTML=atlas();
