const ink='#28223b', paper='#fff0cf', honey='#f4cb89', red='#ee6045', pea='#accb64', green='#245443', skin='#c77c4f';
const clamp=(n:number)=>Math.min(1,Math.max(0,n));
const smooth=(t:number,a:number,b:number)=>{const p=clamp((t-a)/(b-a));return p*p*(3-2*p)};
const pop=(t:number,a:number,d:number)=>{const p=clamp((t-a)/d);return 1-(1-p)**3*Math.cos(p*6.2)};
const n=(v:number)=>Math.round(v*10)/10;
const font="Arial, Helvetica, sans-serif", serif="Georgia, 'Times New Roman', serif";
function Cookie({x,y,r=40,tilt=0}:{x:number;y:number;r?:number;tilt?:number}){
 return <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${r/44} ${r/60})`}>
  <ellipse rx="45" ry="41" cy="9" fill="#543d2a" opacity=".33"/>
  <path d="M-44 1Q-47-18-30-33Q-18-47 1-42Q24-47 36-29Q49-16 44 6Q45 28 24 38Q8 48-12 40Q-36 39-41 20Z" fill="#5c783e" stroke={ink} strokeWidth="3"/>
  <path d="M-43-4Q-44-24-26-32Q-10-46 6-39Q26-43 37-22Q48-5 38 11Q34 31 13 34Q-4 41-22 30Q-42 29-43-4Z" fill={pea}/>
  <g fill="#577642">{[[-24,-18,3],[-13,10,3],[26,-13,3],[-4,-24,2],[11,20,4],[-27,7,3],[19,1,2],[3,-7,3],[-12,23,2],[29,10,2]].map(([cx,cy,rr],i)=><ellipse key={i} cx={cx} cy={cy} rx={rr+1.3} ry={rr} transform={`rotate(${i*16} ${cx} ${cy})`}/>)}</g>
  <g stroke="#eee39a" strokeWidth="3" strokeLinecap="round"><path d="m-32-10 7-5m25-16 7 1m-26 45 5 3m31-12 4-5"/></g>
 </g>;
}
function Shelf(){
 return <g>
  <rect x="-200" y="-170" width="2350" height="985" fill={honey}/>
  <rect x="-200" y="465" width="2350" height="310" fill="#f6dca9"/>
  <g stroke="#dab987" strokeWidth="3" opacity=".86">{Array.from({length:17},(_,i)=><path key={i} d={`M${i*136-90} 465v265`}/>)}<path d="M-100 555h2150M-100 650h2150"/></g>
  <path d="M-80 485V112Q-75 42 5 37H380Q451 39 455 113V485Z" fill={green} stroke={ink} strokeWidth="11"/>
  <path d="M-58 457V125Q-54 77 4 74H370Q414 77 418 122V457Z" fill="#f5b57a"/>
  <circle cx="86" cy="171" r="55" fill="#f9db8b"/><path d="M-60 395 26 298 125 396 207 311 285 377 352 344 424 392V457H-60Z" fill="#9db37b"/>
  <path d="M-60 439q93-84 172-39 78-117 152-45 87-35 159 42v61H-60Z" fill="#779a70"/>
  <g fill={green}><path d="M153 73h15v388h-15zM-55 262h477v14H-55z"/></g><path d="M-60 471h529v22H-60z" fill="#64453c"/>
  <g transform="translate(1587 367)">
   <path d="m-12 4 389 0-8 32h-379Z" fill="#9e7652"/><rect x="-17" y="-9" width="413" height="20" rx="3" fill={ink}/>
   {[0,1,2,3].map((i)=><g key={i} transform={`translate(${i*90} ${i%2?0:-7})`}><rect y={-110+i%2*18} width="62" height={103-i%2*18} rx="13" fill={['#df8a56','#e6cb8d','#7e9a68','#e78c55'][i]} stroke={ink} strokeWidth="4"/><rect x="-2" y={-116+i%2*18} width="66" height="15" rx="4" fill={green}/><rect x="9" y="-67" width="44" height="28" rx="3" fill={paper}/><path d="M16-54h29" stroke="#aa976a" strokeWidth="3"/></g>)}
  </g>
  <g transform="translate(700 79)"><path d="M0-180V-8" stroke={ink} strokeWidth="5"/><path d="M-100 80q13-86 102-87t99 87z" fill={red} stroke={ink} strokeWidth="5"/><ellipse cy="80" rx="104" ry="17" fill={ink}/><ellipse cy="78" rx="84" ry="9" fill="#ffdf91"/></g>
 </g>;
}
function Baker({t}:{t:number}){
 const buzz=smooth(t,1.5,2.1), turn=buzz*(1-smooth(t,4.15,4.8))*.9,blink=Math.pow(Math.max(0,Math.cos((t-2.65)*4.2)),78);
 const bob=Math.sin(t*2.4)*4,breath=Math.sin(t*2.1)*1.8;
 return <g transform={`translate(0 ${bob})`}>
  <path d="M198 680q9-154 92-235t170-96q137-28 244 82t167 257z" fill={red} stroke={ink} strokeWidth="7"/>
  <path d="M303 483q47-85 97-89l25 90 196-3 36-83 69 36-31 105 43 158H263z" fill={green} stroke={ink} strokeWidth="6"/>
  <path d="M327 677 348 532q142 53 326-9l26 153Z" fill="#346b52"/>
  <path d="m405 489 20 135m245-137-19 133" stroke="#acd1a0" strokeDasharray="8 9" strokeWidth="4" fill="none"/>
  <g transform="translate(480 558) rotate(-3)"><path d="m-53 16 27-35 23 24 29-26 29 38q-51 22-108-1Z" fill={pea}/><path d="M-47 28q45 13 89 0" fill="none" stroke={pea} strokeWidth="5"/></g>
  <path d="M448 346q21 48-18 65 48 68 120 8l-21-88Z" fill={skin} stroke={ink} strokeWidth="5"/>
  <g transform={`rotate(${-7*turn+breath} 508 355) translate(${turn*13} 0)`}>
    <path d="M367 292q-68-40-31-118 29-73 104-57 49-64 134-25 44 18 56 68 31 26 12 73l-32 73-197 45Z" fill={ink}/>
    <path d="M345 159q-64-8-56-73 13-56 81-46 63 18 49 83z" fill={ink}/>
    <path d="M315 90q16-32 48-23m-55 37q8-16 22-22" stroke="#514153" strokeWidth="7" fill="none" strokeLinecap="round"/>
    <path d="M385 219q52-3 79-52 32 37 118 6 49 12 50 58l6 27q8 9 17 21 6 14-15 17-12 80-78 98-79 21-128-39l-24-27q-23 13-42-9-25-29-8-51 12-11 31 1z" fill={skin} stroke={ink} strokeWidth="6"/>
    <path d="M365 277q12-6 24 12m-14 8 18 5" fill="none" stroke="#985337" strokeWidth="5" strokeLinecap="round"/>
    <path d="M384 228q16-86 75-108 67-31 141 26l-9 28q-49-18-90-15-65 3-102 78Z" fill={pea} stroke={ink} strokeWidth="4"/>
    <g fill={green} opacity=".85"><circle cx="429" cy="169" r="5"/><circle cx="460" cy="144" r="5"/><circle cx="507" cy="139" r="5"/><circle cx="548" cy="145" r="5"/></g>
    <path d="M389 222q-43-5-55-39 40-9 65 18m-11 14q-30 8-35 42 31-7 44-32" fill={pea} stroke={ink} strokeWidth="4"/>
    <path d={`M464 ${218-turn*9}q22-13 43-2m41 1q20-10 35-2`} stroke={ink} fill="none" strokeWidth="8" strokeLinecap="round"/>
    <g transform={`translate(0 ${blink*0.5})`}><ellipse cx="493" cy="244" rx="14" ry={13*(1-blink)+1} fill={paper}/><ellipse cx="568" cy="239" rx="13" ry={12*(1-blink)+1} fill={paper}/><ellipse cx={495+turn*6} cy="244" rx="7" ry={9*(1-blink)+.7} fill={ink}/><ellipse cx={570+turn*5} cy="239" rx="7" ry={9*(1-blink)+.7} fill={ink}/></g>
    <path d="m535 246 8 26-11 4" fill="none" stroke="#915439" strokeWidth="4" strokeLinecap="round"/><ellipse cx="465" cy="278" rx="21" ry="10" fill="#bf6848"/>
    <path d={turn>.4?'M505 318q19-12 37-4':'M503 309q19 14 39-4'} fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round"/>
    <ellipse cx="380" cy="323" rx="8" ry="12" fill={honey} stroke={ink} strokeWidth="3"/>
  </g>
 </g>;
}
function Table(){return <g><path d="M-110 628 2060 550v720H-110Z" fill="#d2a467" stroke={ink} strokeWidth="8"/><path d="m-110 690 2170-67v620H-110Z" fill="#e4b980"/>
 <g fill="none" stroke="#ca9b66" strokeWidth="4" opacity=".7">{Array.from({length:8},(_,i)=><path key={i} d={`M-100 ${690+i*63} C350 ${665+i*63} 1430 ${620+i*63} 2080 ${652+i*63}`}/>)}</g>
 <path d="m-150 833 524-142 370 293-510 150Z" fill="#f7d5ae" stroke="#a7754e" strokeWidth="3"/>
 <g stroke="#d37b65" strokeWidth="7" opacity=".78">{[0,1,2,3,4,5,6].map(i=><path key={i} d={`m${-120+i*66} ${823-i*17} 364 290`}/>)}</g>
 <path d="m0 803 582-138" stroke={paper} strokeWidth="8" opacity=".67"/>
 </g>;}
function Package({t}:{t:number}){
 const fall=smooth(t,.24,.86),cookieX=110+137*fall,cookieY=-207+262*fall;
 return <g transform="translate(829 788) rotate(-5)">
  <ellipse cx="4" cy="167" rx="401" ry="85" fill="#6d4e3c" opacity=".24"/>
  <path d="m-326-108-62-173 559-35 99 171Z" fill="#c58b56" stroke={ink} strokeWidth="7"/><path d="m-302-123-47-133 505-28 77 127Z" fill="#e2b882" stroke="#9d704c" strokeWidth="4"/><path d="m-316-113 570-32" stroke="#8c644a" strokeDasharray="12 6" strokeWidth="5"/>
  <path d="m-341-111 619-34 119 214-657 71Z" fill="#ad7149" stroke={ink} strokeWidth="7"/>
  <path d="m-303-90 555-34L359 63l-598 49Z" fill="#fff0cf"/><path d="m-285-70 528-28 77 135-550 54Z" fill="#e6ce9a"/>
  {[0,1].map(j=>[0,1,2,3,4].map(i=>j===1&&i===4?null:<Cookie key={j*5+i} x={-234+i*109+j*43} y={-59+j*94-i*4} r={52} tilt={(i*18+j*21)%32-16}/>))}
  <Cookie x={cookieX} y={cookieY} r={52} tilt={-27+fall*38}/>
  <path d="m-341-111 81 251 657-71-5 76-666 69-75-261Z" fill="#be8050" stroke={ink} strokeWidth="7"/>
  <path d="m-260 140 657-71-5 76-666 69Z" fill="#e1ab71" stroke={ink} strokeWidth="5"/>
  <g transform="translate(4 145) rotate(-6)"><rect x="-105" y="-22" width="210" height="47" rx="8" fill={green}/><text x="0" y="13" fontFamily={serif} fontSize="36" fontStyle="italic" textAnchor="middle" fill={paper}>Ah Bakes</text></g>
 </g>;
}
function Arm({t}:{t:number}){
 const reach=1-smooth(t,.4,1.28),start=smooth(t,0,.26),check=smooth(t,1.45,2.35)*(1-smooth(t,3.5,4.7));
 const x=819+135*reach+28*start-22*check,y=504+72*reach+30*start-20*check,elbow=779+reach*29;
 return <g>
  <path d={`M658 432Q707 408 750 448L${elbow+32} 542 740 566 696 529Z`} fill={red} stroke={ink} strokeWidth="7"/>
  <path d={`M${elbow-38} 523Q${elbow+16} 518 ${x-45} ${y-11}L${x-11} ${y-14} ${x+7} ${y+8} ${x-21} ${y+31}Q${elbow+5} 575 ${elbow-26} 572Q${elbow-54} 555 ${elbow-38} 523Z`} fill={skin} stroke={ink} strokeWidth="6"/>
  <g transform={`translate(${x} ${y}) rotate(${-17+reach*26})`}><path d="M-34-7q6-18 32-16l32 8 34 24q10 12 1 19-9 5-16-3L24 10l23 24q4 11-4 15-9 3-16-7L8 25l15 23q1 8-8 10-8 0-14-10l-13-20-8 7q-11 11-19 1-6-6 5-20z" fill={skin} stroke={ink} strokeWidth="5" strokeLinejoin="round"/>
  <path d="m21-3 24 17M1 3l22 18" fill="none" stroke="#9e5c3f" strokeWidth="3.5" strokeLinecap="round"/></g>
 </g>;
}
function Sign({t}:{t:number}){
 const p=pop(t,4.02,.93),a=-14*(1-p)+Math.sin((t-4.05)*8)*Math.exp(-Math.max(0,t-4.05)*2)*smooth(t,4.05,4.35)*6;
 return <g transform={`translate(1262 ${-335+570*p}) rotate(${a})`}>
  <g stroke={ink} strokeWidth="7"><path d="M-215-560v463m430-463v463"/></g>
  <path d="M-321-95q1-27 31-30l577-8q29 1 31 30l7 141q0 25-28 28l-589 15q-26 0-27-22z" fill={ink} transform="translate(8 13)"/>
  <path d="M-321-95q1-27 31-30l577-8q29 1 31 30l7 141q0 25-28 28l-589 15q-26 0-27-22z" fill={green} stroke={ink} strokeWidth="7"/>
  <path d="m-292-96 577-7 6 139-577 13z" fill="none" stroke="#84ab73" strokeWidth="3"/>
  <text x="3" y="10" textAnchor="middle" fontFamily={serif} fontSize="103" fontStyle="italic" fontWeight="bold" fill={paper}>Ah Bakes</text>
  <circle cx="-259" cy="-58" r="6" fill={pea}/><circle cx="258" cy="-58" r="6" fill={pea}/>
 </g>;
}
function DraftTag({t}:{t:number}){
 const p=pop(t,5.15,.89),stamp=pop(t,6.45,.36);
 return <g transform={`translate(${1670-287*p} ${932-336*p}) rotate(${21-24*p})`} opacity={smooth(t,5.15,5.35)}>
  <path d="m-248-168 482 1 34 373-526-17z" fill="#6e543d" opacity=".2" transform="translate(16 18)"/>
  <path d="m-245-165 484-6 27 347-511-1z" fill={paper} stroke={ink} strokeWidth="6"/>
  <path d="m-237 174 503 2-94 38-399-11z" fill="#c2925f" stroke={ink} strokeWidth="5"/>
  <text x="-201" y="-95" fontFamily={font} fontWeight="bold" letterSpacing="4" fontSize="25" fill={green}>MATCHA COOKIES</text>
  <path d="m-201-67 415-4" stroke="#c2ba92" strokeWidth="3"/>
  <text x="-201" y="18" fontFamily={serif} fontSize="91" fontWeight="bold" fill={ink}>RM28</text>
  <text x="-196" y="72" fontFamily={font} fontSize="35" fill={ink}>Box of 10 cookies</text>
  <g transform={`translate(4 119) rotate(-3) scale(${1+.28*(1-stamp)})`} opacity={smooth(t,6.45,6.52)}><rect x="-112" y="-25" width="224" height="48" rx="5" fill="none" stroke={red} strokeWidth="5"/><text x="0" y="9" fontFamily={font} fontWeight="bold" textAnchor="middle" fontSize="25" letterSpacing="2" fill="#a64030">PRIVATE DRAFT</text></g>
 </g>;
}
function Phone({t}:{t:number}){
 const ping=smooth(t,1.38,1.63)*(1-smooth(t,3.42,3.87)),wiggle=ping*Math.sin(t*40);
 return <g transform={`translate(${1454+6*wiggle} 844) rotate(${-10+2.2*wiggle}) skewX(9)`}>
 <rect x="-107" y="-104" width="222" height="225" rx="28" fill="#886947" opacity=".35" transform="translate(13 13)"/><rect x="-102" y="-108" width="212" height="219" rx="25" stroke={ink} strokeWidth="7" fill="#654e49"/><rect x="-98" y="-114" width="204" height="213" rx="23" fill={ink}/><rect x="-86" y="-98" width="180" height="172" rx="15" fill="#91ad9b"/>
 <path d="m-79 39 56-38 53 41 64-60v85H-79z" fill="#6f967f"/><path d="m-27 85 50-1" stroke={paper} strokeWidth="4" strokeLinecap="round"/>
 <g opacity={ping}><path d="m-62-50 110-2 3 57-64 2-17 16 0-17-29 2z" fill={paper}/><g fill={green}><circle cx="-33" cy="-24" r="5"/><circle cx="-11" cy="-24" r="5"/><circle cx="11" cy="-24" r="5"/></g><g stroke={red} strokeWidth="9" strokeLinecap="round"><path d="M-139-55q-13 20 2 37m-19-59q-23 37-3 65m297-22q15-17 6-35m14 55q23-24 13-56" fill="none"/></g></g>
 </g>;
}
export function Bakery({t}:{t:number}){
 const turn=smooth(t,3.91,5.17), push=smooth(t,6.1,9.45),s=1.02+.055*smooth(t,0,3.85)+.10*turn+.08*push;
 const cx=930+175*turn+48*push,cy=522-27*turn;
 return <g><rect x="0" y="0" width="1920" height="1080" fill={honey}/><g transform={`translate(960 540) scale(${n(s*1000)/1000}) translate(${-cx} ${-cy})`}>
  <Shelf/><Sign t={t}/><Baker t={t}/><Table/><Package t={t}/><Arm t={t}/><Phone t={t}/><DraftTag t={t}/>
 </g></g>;
}
