import {orderProof} from '../order-proof';

const ink='#28223b', paper='#fff0cf', kraft='#f4cb89', orange='#ee6045', tea='#accb64', pine='#245443', skin='#b97151';
const total='RM'+(orderProof.totalSen/100).toFixed(2);
const reference=orderProof.id.slice(0,8)+'…';
const ease=(t:number,start:number,length:number)=>{const v=Math.max(0,Math.min(1,(t-start)/length));return v*v*(3-2*v);};
const inked={stroke:ink,strokeWidth:6,strokeLinejoin:'round' as const,strokeLinecap:'round' as const};
const mono="'Courier New',monospace";

function Cookie({x,y,a}:{x:number;y:number;a:number}){
  return <g transform={`translate(${x} ${y}) rotate(${a})`}>
    <path d="M-33-9 Q-37-27-15-34 Q5-42 25-27 Q43-16 39 6 Q39 27 20 33 Q-4 43-25 29 Q-40 15-33-9Z" fill="#8da757" stroke={pine} strokeWidth="4"/>
    <path d="M-27-12 Q-16-35 11-29 M-24 9l6 4m28 9l5-3" fill="none" stroke="#cbd887" strokeWidth="5" strokeLinecap="round"/>
    {[[-11,-15],[9,-2],[-13,12],[25,-11],[8,23]].map(([cx,cy],i)=><path key={i} d={`M${cx} ${cy}l6 -2 3 7 -7 4z`} fill={i%2?'#556b38':'#60683a'}/>)}
  </g>;
}
function Box(){
 return <g {...inked}>
   <ellipse cx="29" cy="202" rx="312" ry="35" fill={ink} stroke="none" opacity=".17"/>
   <path d="M-270-98l83-104 511 26-51 112z" fill="#ce9762"/>
   <path d="M-254-111l75-68 477 15-43 77z" fill={paper}/>
   <path d="M-271-99l533 20 43 225-537-22z" fill={kraft}/>
   <path d="M262-79l63-101 41 210-62 116z" fill="#bf8855"/>
   <path d="M-267-97l530 17 61-94-509-27z" fill={kraft}/>
   <path d="M-226-103l62-70 436 16-42 69z" fill={paper}/>
   <g transform="translate(-72 -122) scale(1 .63)"><Cookie x={-69} y={-3} a={8}/><Cookie x={37} y={-44} a={-10}/><Cookie x={145} y={-4} a={25}/><Cookie x={232} y={-41} a={8}/></g>
   <path d="M-259-80l520 20 4 19-519-20z" fill={orange} stroke="none"/>
   <g transform="translate(9 26) rotate(2)" stroke="none">
     <text textAnchor="middle" fill={pine} fontFamily="Georgia,serif" fontWeight="bold" fontStyle="italic" fontSize="71">Ah Bakes</text>
     <text y="51" textAnchor="middle" fill={ink} fontFamily="Arial,sans-serif" fontSize="25" fontWeight="700" letterSpacing="4">MATCHA COOKIES</text>
   </g>
 </g>;
}
function Customer({t}:{t:number}){
 const lean=ease(t,.09,1.1)-.53*ease(t,1.55,.65),blink=t>1.08&&t<1.18;
 return <g transform={`translate(${34*lean} ${-6*lean}) rotate(${lean*2} 330 1030)`} {...inked}>
   <path d="M-86 1110Q-52 731 158 642Q308 586 427 689L599 1120Z" fill={orange}/>
   <path d="M157 684q86 66 181-4l35-86-186-73z" fill={skin}/>
   <path d="M130 640Q42 616 30 493Q7 376 81 319Q121 222 286 239Q418 238 482 344Q502 385 443 451L332 612Z" fill={ink}/>
   <path d="M211 383Q259 325 327 321Q433 305 447 420l8 49 53 55-45 17q-4 63-54 75-73 20-142-32l-45-55q-41 3-56-34-12-37 14-54 18-9 36 8z" fill="#c78460"/>
   <path d="M264 307q-48 101-107 128-48 22-72 104-70-13-54-85 14-88 94-126 18-96 106-129 99-43 198 3 37 14 64 49-128-14-181 77z" fill={tea}/>
   <path d="M138 354q53-73 153-102m-175 172q41-71 123-123" fill="none" stroke={pine} strokeWidth="8"/>
   <path d="M214 444q-26-17-32 12 21-10 30 15m156-72q39-24 63 0m-27 162q25 7 46-9" fill="none" strokeWidth="6"/>
   <path d="M423 445q-14-13-34-2" fill="none" strokeWidth="5"/>
   {!blink&&<ellipse cx="415" cy="448" rx="7" ry="11" fill={ink} stroke="none"/>}
   <circle cx="201" cy="487" r="12" fill={kraft}/>
   <path d="M83 1080l30-265m261-95q-101 41-175-20" fill="none" stroke="#c34137"/>
 </g>;
}
function Browse({t}:{t:number}){
 const fetch=ease(t,1.22,.79),reach=ease(t,.27,.84),cam=ease(t,0,2.25);
 return <g transform={`translate(${-25*cam} ${-15*cam}) scale(${1+.037*cam})`}>
   <rect x="-60" y="-50" width="2100" height="1280" fill={kraft}/>
   <path d="M-20 166h1990v555H-20z" fill="#a2b898"/>
   <path d="M600 226l491-24-357 533H488zM1483 178l182-27-372 555h-159z" fill={paper} opacity=".31"/>
   <path d="M620 110v600M1128 70v610M1726 70v650" stroke="#547d67" strokeWidth="20"/>
   {Array.from({length:12},(_,i)=><path key={i} d={`M${i*178-70} -33 h178l-19 220q-75 71-167-4z`} fill={i%2?paper:orange} stroke={ink} strokeWidth="5"/>)}
   <g transform="rotate(3 1350 340)" {...inked}>
     <path d="M1110 95l10 150m518-150-8 155" fill="none"/>
     <rect x="1040" y="219" width="670" height="169" rx="50" fill={pine}/><rect x="1054" y="231" width="642" height="144" rx="41" fill="none" stroke={tea} strokeWidth="3"/>
     <text x="1376" y="335" textAnchor="middle" fontSize="87" fontStyle="italic" fontWeight="bold" fontFamily="Georgia,serif" stroke="none" fill={paper}>Ah Bakes</text>
   </g>
   <path d="M-50 723l1950-110 180 450-2190 200z" fill="#f6dba0" stroke={ink} strokeWidth="9"/>
   <path d="M-80 1050l2080-144v240H-60z" fill={pine} stroke={ink} strokeWidth="8"/>
   <path d="M20 892l1382-80m181-8l253-16M483 984l313-23" stroke="#cfad77" fill="none" strokeWidth="4"/>
   <Customer t={t}/>
   <g transform={`translate(${1160-121*fetch} ${707-30*fetch}) rotate(${-4-3*fetch}) scale(1.12)`}><Box/></g>
   <g transform="translate(1610 763) rotate(5)" {...inked}>
     <path d="M-136 64l29-163 234 4 33 151z" fill="#d89d67"/><path d="M-147 63l31-167 243 4-29 161z" fill={paper}/>
     <text x="-4" y="-30" fill={ink} stroke="none" textAnchor="middle" fontFamily="Georgia,serif" fontWeight="bold" fontSize="66">RM28</text><text x="-4" y="12" textAnchor="middle" stroke="none" fill={pine} fontFamily="Arial,sans-serif" fontWeight="bold" fontSize="25">BOX OF TEN</text>
   </g>
   <g transform={`translate(${-330+345*reach-120*fetch} ${90-90*reach-24*fetch}) rotate(${-5*reach} 350 850)`} {...inked}>
     <path d="M498 826q110-35 230-76l51-22q63-43 111-20 20 9 8 23l-68 20q37-5 73-12 34-5 38 11 4 15-17 23l-89 33q-44 23-107 22l-167 92z" fill="#c78460"/>
     <path d="M820 773q52-8 85-22m-82 38q47-6 74-17" strokeWidth="3" fill="none"/>
     <path d="M190 799q70-82 157-34l138 50 111-34 42 127-168 67q-45 16-84-5L233 932" fill={orange}/>
     <path d="M573 784l36-15 51 131-40 16z" fill={paper}/>
   </g>
 </g>;
}

function Confirm({t}:{t:number}){
 const down=ease(t,.3,.4),up=ease(t,.78,.55),hit=Math.sin(Math.PI*ease(t,.67,.42));
 return <g transform={`translate(${-13*t} ${-10*t+hit*7}) scale(${1+.024*t})`}>
  <rect x="-100" y="-80" width="2150" height="1330" fill={pine}/><rect width="1920" height="1080" fill="url(#buyer-weave)" opacity=".24"/>
  <g transform="translate(-110 140) rotate(-17) scale(.81)"><Box/></g>
  <g transform="translate(965 590) rotate(-7)" {...inked}>
   <path d="M-354-484h824l-10 912-798 35z" fill={ink} opacity=".32" stroke="none"/>
   <path d="M-379-491h804v913l-21-10-23 15-20-13-27 14-24-16-23 14-23-11-21 12-619-6z" fill={paper}/>
   <path d="M-321-430h692m-686 303h669m-665 140h663" stroke="#ba9d70" strokeWidth="3"/>
   <text x="-311" y="-352" fontFamily="Georgia,serif" fontSize="65" fontStyle="italic" fontWeight="bold" fill={pine} stroke="none">Ah Bakes</text>
   <text x="-310" y="-185" fontFamily="Georgia,serif" fontWeight="bold" fontSize="74" fill={ink} stroke="none">Matcha Cookies</text>
   <text x="-310" y="-41" fontFamily={mono} fontWeight="bold" fontSize="45" fill={ink} stroke="none">1 BOX</text><text x="349" y="-41" textAnchor="end" fontFamily={mono} fontWeight="bold" fontSize="57" fill={ink} stroke="none">{total}</text>
   <g opacity={down>.95?1:0} transform="translate(-15 183) rotate(5)" stroke={orange}>
    <rect x="-271" y="-54" width="569" height="116" rx="10" fill="none" strokeWidth="10"/>
    <text x="11" y="25" textAnchor="middle" fontFamily="Arial,sans-serif" fontWeight="900" fontSize="64" fill={orange} stroke="none">REQUESTED</text>
   </g>
  </g>
  <g transform={`translate(${995+up*480} ${480+255*down-680*up}) rotate(${10-13*down+31*up})`} {...inked}>
   <path d="M-251 30q160 42 501 6l4 50-510-8z" fill={ink}/><path d="M-250-40l500 6 7 78-513-4z" fill="#b46d49"/>
   <path d="M-250-40l56-45 387 8 57 43z" fill={kraft}/>
   <path d="M-70-84q41-111-5-139-46-29-23-84 20-54 91-58 76-3 109 53 29 51-18 91-46 41 6 139z" fill={orange}/>
   <path d="M61-313q18 15 18 33M-218-20l412 5" fill="none" stroke={paper} strokeWidth="5" opacity=".7"/>
   <path d="M360-426l-218 88q-65-21-130 9l-68 55q-15 20 2 32 15 8 35-3l45-20-39 43q-14 21 2 36 15 8 32-6l49-35-26 38q-11 17 4 29 15 10 33-7l60-48 29-45q45-1 98-33l158-51z" fill="#c78460"/>
   <path d="M264-413l31 87 166-54 176-130-57-117z" fill={orange}/><path d="M261-414l31 89-29 10-37-83z" fill={paper}/>
  </g>
  {hit>0&&<g stroke={paper} strokeWidth="9" fill="none" opacity={hit}><path d="M560 698l-68-8m58 44-44 27m910-45 78-10m-87-34 51-31"/></g>}
 </g>;
}
function Printed({t}:{t:number}){
 const feed=ease(t,.09,1.14),settle=ease(t,1.32,1.28),jitter=Math.sin(t*110)*2.5*(1-feed);
 const y=787-687*feed+jitter;
 return <g transform={`translate(960 540) scale(${1+.035*settle}) translate(-960 -540)`}>
  <rect x="-30" y="-30" width="1980" height="1140" fill={pine}/><rect width="1920" height="1080" fill="url(#buyer-weave)" opacity=".31"/>
  <path d="M-60 85l354-94 165 175-322 179z" fill={tea} opacity=".3"/>
  <g transform="translate(87 665) rotate(-28) scale(.72)"><Box/></g>
  <g transform="translate(1710 251) rotate(15)"><Cookie x={0} y={0} a={0}/><Cookie x={84} y={43} a={33}/></g>
  <ellipse cx="984" cy="964" rx="650" ry="80" fill={ink} opacity=".42"/>
  <g {...inked}>
   <path d="M422 742l106-166 826 4 117 139 10 204-1051-5z" fill="#8eac89"/><path d="M422 746l1047-25 12 178-1044 40z" fill="#44796a"/>
   <path d="M525 621l796-2 51 64-912 17z" fill="#487c68"/>
   <rect x="532" y="718" width="863" height="53" rx="24" fill={ink}/>
  </g>
  <g clipPath="url(#buyer-feed)">
   <g transform={`translate(0 ${y}) rotate(-1 967 360)`}>
    <path d="M590 2l20 15 20-13 20 14 19-13 20 12 20-12 20 12 20-12 20 10 21-13 22 12 20-10 23 12 19-13 21 11 20-12 20 13 21-12 19 11 21-15 20 11 20-13 23 14 18-15 20 13 22-15 20 11 20-12 21 13 20-13 21 12 20-14 21 12 21-13 39 9 16 735-795-2z" fill={ink} opacity=".27" transform="translate(13 14)"/>
    <path d="M590 8h761v870H590z" fill={paper} stroke={ink} strokeWidth="5"/>
    {Array.from({length:19},(_,i)=><path key={i} d={`M${591+i*40} 8l20 13 20-13`} fill={pine}/>)}
    <g fill={ink} fontFamily={mono}>
     <text x="966" y="113" textAnchor="middle" fontFamily="Georgia,serif" fontStyle="italic" fontWeight="bold" fontSize="74">Ah Bakes</text>
     <text x="968" y="169" textAnchor="middle" fontSize="31" letterSpacing="4">ORDER REQUEST</text>
     <path d="M650 201h641M650 369h641" stroke={ink} strokeWidth="3" strokeDasharray="12 9"/>
     <text x="652" y="269" fontSize="46" fontWeight="bold">Matcha Cookies</text><text x="653" y="327" fontSize="35">1 box of 10</text>
     <text x="655" y="452" fontSize="33">TOTAL</text><text x="1295" y="453" textAnchor="end" fontSize="76" fontWeight="bold">{total}</text>
     <rect x="648" y="488" width="648" height="114" fill={tea}/>
     <text x="675" y="528" fontSize="25" fontWeight="bold" letterSpacing="3">REQUEST ID</text>
     <text x="674" y="582" fontSize="54" fontWeight="bold">{reference}</text>
     <text x="650" y="662" fontSize="31" fontWeight="bold">STATUS　{orderProof.status.toUpperCase()}</text>
    </g>
   </g>
  </g>
  <g {...inked}>
   <path d="M429 785l1046-15 7 199-1055 19z" fill="#61947b"/>
   <path d="M446 799l1010-14" fill="none" stroke="#a5bc8c" strokeWidth="8"/>
   <path d="M488 840h113m-113 18h100m-100 18h83" fill="none" stroke={pine}/>
   <ellipse cx="1399" cy="854" rx="20" ry="16" fill={feed>.98?tea:orange}/>
   <text x="954" y="904" textAnchor="middle" fill={paper} stroke="none" fontFamily="Georgia,serif" fontSize="47" fontWeight="bold" fontStyle="italic">WakilKu</text>
  </g>
 </g>;
}
export function Buyer({t}:{t:number}){
 return <g><defs>
  <pattern id="buyer-weave" width="74" height="74" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)"><path d="M0 0h74v74H0z" fill="none" stroke={paper} strokeWidth="2"/><path d="M4 0v74M0 4h74" stroke={tea} strokeWidth="1"/></pattern>
  <clipPath id="buyer-feed"><rect x="520" y="-80" width="891" height="860"/></clipPath>
 </defs>{t<2.32?<Browse t={t}/>:t<4.02?<Confirm t={t-2.32}/>:<Printed t={t-4.02}/>}</g>;
}
