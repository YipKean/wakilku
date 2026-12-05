import {orderProof} from '../order-proof';
import * as React from 'react';

const K='#28223b', D='#245443', G='#accb64', F='#fff0cf', O='#ee6045', P='#f4cb89', H='#c3805d';
const smooth=(x:number)=>{const n=Math.max(0,Math.min(1,x));return n*n*(3-2*n)};
const hit=(t:number,a:number,d:number)=>smooth((t-a)/d);
const mono="Menlo,monospace";
function Letter({x,y,children,size=36,fill=K,bold=false,anchor='start',font='Arial,sans-serif',spacing=0}:{x:number;y:number;children:React.ReactNode;size?:number;fill?:string;bold?:boolean;anchor?:'start'|'middle'|'end';font?:string;spacing?:number}){
 return <text x={x} y={y} fill={fill} fontFamily={font} fontSize={size} fontWeight={bold?800:500} textAnchor={anchor} letterSpacing={spacing}>{children}</text>;
}
function Biscuit({x,y,r=1,spin=0}:{x:number;y:number;r?:number;spin?:number}){
 return <g transform={`translate(${x} ${y}) rotate(${spin}) scale(${r})`}>
  <path d="M-85-7 Q-91-38-61-53 Q-40-78-10-68 Q16-79 44-58 Q79-57 83-26 Q110 1 82 28 Q76 57 41 61 Q12 81-12 70 Q-49 80-67 52 Q-99 35-85-7Z" fill="#647941" stroke={K} strokeWidth="4"/>
  <path d="M-86-13 Q-89-44-60-56 Q-40-80-14-74 Q15-84 42-64 Q74-63 81-37 Q103-12 84 13 Q78 40 44 49 Q16 71-10 55 Q-36 68-61 45 Q-96 32-86-13Z" fill={G} stroke={K} strokeWidth="4"/>
  {Array.from({length:26},(_,i)=>{const phi=i*2.3999,rad=Math.sqrt(i)*13;return <g key={i} transform={`translate(${Math.cos(phi)*rad*1.12} ${-9+Math.sin(phi)*rad*.78}) rotate(${i*49})`}><path d="M-5 0Q-4-8 5-5L8-1 3 3Z" fill={i%3?'#789746':'#d7dfa2'}/></g>})}
 </g>;
}
function Worktop(){
 return <g>
  <defs><pattern id="m-cloth" width="102" height="102" patternUnits="userSpaceOnUse"><rect width="102" height="102" fill="#fcdeb2"/><path d="M26 0v102M0 22h102" stroke={O} strokeWidth="22" opacity=".33"/><path d="M60 0v102M0 63h102" stroke={O} strokeWidth="3" opacity=".55"/></pattern></defs>
  <rect width="1920" height="1080" fill="#eebc7a"/>
  <path d="M0 138L1920 81M0 574L1920 517M0 992L1920 935" stroke="#d5a167" strokeWidth="7"/>
  {Array.from({length:40},(_,i)=><path key={i} transform={`translate(${(i*353)%1920} ${(i*113)%1090}) rotate(-2)`} d={i%2?'M0 0q45-8 97-4t93 0':'M0 0q50 4 93-1'} fill="none" stroke="#bb8857" strokeWidth="2" opacity=".33"/>)}
  <g transform="translate(-154 510) rotate(-23)">
   <rect x="12" y="14" width="758" height="710" fill="#b7845a" opacity=".6"/><rect width="758" height="710" fill="url(#m-cloth)"/>
   <path d="M732 0v710M0 682h758" fill="none" stroke="#efdac0" strokeWidth="10" strokeDasharray="14 9"/>
   <ellipse cx="394" cy="345" rx="248" ry="192" fill="#805f52" opacity=".28"/>
   <ellipse cx="380" cy="325" rx="247" ry="192" fill={D} stroke={K} strokeWidth="5"/>
   <ellipse cx="380" cy="317" rx="224" ry="168" fill="#86ab81" stroke={K} strokeWidth="3"/>
   <ellipse cx="380" cy="317" rx="196" ry="143" fill="#62947b"/>
   <Biscuit x={314} y={313} r={1.04} spin={12}/><Biscuit x={460} y={295} r={.95} spin={22}/><Biscuit x={398} y={381} r={.78} spin={-10}/>
  </g>
  <g transform="translate(277 64) rotate(-12)">
   <path d="m-156-113 335 4-19 68 43 229-34 44-328-15 6-235Z" fill="#bb9068" opacity=".46" transform="translate(14 18)"/>
   <path d="m-156-113 335 4-19 68 43 229-34 44-328-15 6-235Z" fill={F} stroke={K} strokeWidth="5"/>
   <path d="M-130-50l266 4m-262 11 265 3m-272 217 304 12" stroke={D} strokeWidth="5"/><Letter x={0} y={51} size={43} bold anchor="middle" fill={D} font="Georgia,serif">Ah Bakes</Letter>
   <Letter x={0} y={96} size={19} anchor="middle" spacing={3}>MATCHA BAKERY</Letter>
   <path d="M-16 156q-22-48 10-48 37-6 44-12-3 48-49 55" fill={G} stroke={D} strokeWidth="3"/>
  </g>
  <g transform="translate(1600 179) rotate(22)"><path d="M-20 10L-20 346Q-15 374 0 371Q19 371 22 345L22 10" fill="#b67a49" stroke={K} strokeWidth="5"/><ellipse cy="-53" rx="80" ry="116" fill="#e4ac69" stroke={K} strokeWidth="6"/><ellipse cy="-54" rx="60" ry="90" fill="#ae723f"/><ellipse cy="-44" rx="54" ry="73" fill="#b4bd67"/></g>
  {Array.from({length:35},(_,i)=><ellipse key={i} cx={190+(i*67)%450} cy={278+(i*51)%210} rx={2+i%6} ry={2+i%4} fill={i%3?F:'#809849'} opacity=".86"/>)}
 </g>;
}
function Plane({x,y,s=1}:{x:number;y:number;s?:number}){return <g transform={`translate(${x} ${y}) scale(${s})`}><circle r="33" fill="#7ac1cc"/><path d="M-23-1 23-17 14 19-1 7-8 15-8 4 13-10-3 2Z" fill={F}/></g>;}
function Arm({t,checking}:{t:number;checking:boolean}){
 const depress=checking?0:hit(t,2.92,.36)*(1-hit(t,3.56,.43));
 const x=1140-136*depress, y=777-76*depress;
 return <g transform={`translate(${x} ${y}) rotate(${-12-7*depress})`}>
  <path d="M590 416Q471 303 363 229L189 65Q141 10 67-25L-7-59Q-47-74-64-50Q-86-20-49 7L27 65Q-8 55-24 82Q-40 112-13 131L12 155Q-3 184 25 210L80 257Q110 312 160 344L314 463L459 652Z" fill="#965c4b" opacity=".36" transform="translate(13 20)"/>
  <path d="M615 413Q448 279 356 219L189 65Q141 10 67-25L-7-59Q-47-74-64-50Q-86-20-49 7L27 65Q-8 55-24 82Q-40 112-13 131L12 155Q-3 184 25 210L80 257Q110 312 160 344L314 463L459 652Z" fill={H} stroke={K} strokeWidth="6" strokeLinejoin="round"/>
  <path d="M-57-48q14-13 37-3l27 14q8 7 1 16-7 9-21 4l-35-19q-17-9-9-12" fill="#edb19a" stroke="#7a5149" strokeWidth="3"/>
  <path d="M29 67l67 47m-84 41 59 48m9 52 46 35" stroke="#795244" strokeWidth="5" fill="none" strokeLinecap="round"/>
  <path d="m265 378 112-164 268 197-116 215z" fill={D} stroke={K} strokeWidth="6"/><path d="m277 387 114-165m-91 181 113-164" stroke={G} strokeWidth="8"/>
 </g>;
}
export function Counter({t,checking=false}:{t:number;checking?:boolean}){
 const scroll=checking?0:hit(t,3.25,.5)*46;
 const slide=1-hit(t,0,.55), turn=checking?-4:-7+3*hit(t,1,3);
 const cx=(checking?885:867)+120*slide+12*Math.sin(t*.9);
 const cy=521+110*slide-14*hit(t,2,1.6);
 const z=1.025+.075*hit(t,.1,3.1);
 const word=checking?'/orders':'/publish',n=Math.max(0,Math.ceil((t-.17)*12));
 const reply=hit(t,checking?.92:1.03,.28), tap=hit(t,3.20,.12);
 const short=orderProof.id.slice(0,8);
 return <g>
  <Worktop/>
  <g transform={`translate(${cx} ${cy}) scale(${z}) rotate(${turn}) translate(-470 -436)`}>
   <rect x="23" y="33" width="940" height="915" rx="97" fill="#825d4d" opacity=".4"/>
   <rect x="-8" y="9" width="955" height="903" rx="91" fill="#93a781" stroke={K} strokeWidth="8"/>
   <rect width="940" height="895" rx="86" fill={K}/><rect x="19" y="16" width="902" height="858" rx="69" fill="#eff1d8"/>
   <rect x="-15" y="213" width="13" height="95" rx="5" fill={K}/>
   <path d="M81 17h780q61 0 61 65v79H19V79q0-62 62-62Z" fill={D}/>
   <rect x="386" y="30" width="152" height="19" rx="10" fill={K}/>
   <Plane x={88} y={103} s={.88}/><Letter x={135} y={106} fill={F} bold size={38}>Ah Bakes</Letter><Letter x={136} y={139} fill="#d7eba8" size={24}>Telegram · private seller chat</Letter>
   <g transform={`translate(0 ${-scroll})`}>
    <g transform={`translate(0 ${-28*(1-hit(t,.08,.21))})`}>
    <path d="M516 199q0-16 16-16h302q22 0 22 22v51l19 17h-342q-17 0-17-19Z" fill="#aeca68" stroke={D} strokeWidth="3"/>
    <Letter x={552} y={244} font={mono} size={45} bold>{word.slice(0,n)}{n<=word.length?'▏':''}</Letter></g>
    <g opacity={reply} transform={`translate(0 ${34*(1-reply)})`}>
    <path d={checking?'M62 315q0-20 23-20h707q21 0 21 21v251q0 19-20 19H62l-18 2 18-22Z':'M62 315q0-20 23-20h747q21 0 21 21v223q0 19-20 19H62l-18 2 18-22Z'} fill={F} stroke={D} strokeWidth="3"/>
    {checking?<><Letter x={93} y={371} size={46} bold>Buyer orders placed · 1</Letter>
     <Letter x={93} y={421} size={28}>Past 24 hours · private shop report</Letter><path d="M94 450h655" stroke={D} strokeDasharray="8 8" opacity=".45"/><Letter x={93} y={512} size={43} bold font={mono}>{short}…</Letter><Letter x={745} y={512} size={46} bold anchor="end">RM28.00</Letter><Letter x={93} y={556} size={24}>05 Dec · 15:15 MYT</Letter></>:<>
      <Letter x={95} y={365} size={46} bold>{orderProof.publishTitle}</Letter><Letter x={95} y={427} size={39}>RM28.00 per box · quantity 10</Letter><Letter x={95} y={493} size={30}>Made to order</Letter></>}
    {!checking&&<g transform={`translate(0 ${tap*5})`}><rect x="63" y="577" width="792" height="90" rx="19" fill={tap?D:G} stroke={D} strokeWidth="4"/><Letter x={453} y={636} anchor="middle" size={40} bold fill={tap?F:D}>{tap?'✓  Publish this listing':'Publish this listing'}</Letter></g>}
    </g>
   </g>
   {!checking&&<g opacity={hit(t,3.48,.25)} transform={`translate(0 ${17*(1-hit(t,3.48,.25))})`}><rect x="62" y="672" width="645" height="89" rx="19" fill={F} stroke={D} strokeWidth="3"/><Letter x={88} y={731} size={32} bold>Catalogue recorded published.</Letter></g>}
   <Letter x={70} y={824} size={21} fill="#567260" spacing={1.4}>{checking?'LOCAL REQUEST ADAPTER   /   REHEARSED':'ILLUSTRATED BOT REPLAY   /   LOCAL REHEARSAL'}</Letter><rect x="345" y="845" width="238" height="10" rx="6" fill="#486452"/>
  </g>
  <Arm t={t} checking={checking}/>
 </g>;
}

export function Close({t}:{t:number}){
 const arrive=hit(t,0,.43),slam=hit(t,.77,.15),up=hit(t,.98,.32);
 const wobble=Math.sin((t-.9)*37)*Math.exp(-Math.max(0,t-.9)*10)*(t>=.9?1:0);
 const z=1+.047*hit(t,1.5,2.6);
 return <g><rect width="1920" height="1080" fill={D}/>
  <g stroke="#426d54" strokeWidth="3" opacity=".9">{Array.from({length:20},(_,i)=><path key={i} d={`M${i*115-380} -40l470 1190`}/>)}</g>
  <g transform={`translate(960 524) scale(${z}) rotate(-4) translate(-960 -524)`}>
   <g transform={`translate(${-360*(1-arrive)} ${800*(1-arrive)+6*wobble})`}>
    <path d="M468 69l28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12 28-12 28 12V982H468Z" fill="#122f2a" transform="translate(18 17)"/>
    <path d="M456 54h997v910l-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-25 9-25-9-22 9Z" fill={F}/>
    <Letter x={950} y={222} font="Poster,Arial Black,sans-serif" size={112} anchor="middle" fill={D} spacing={-8}>WakilKu.</Letter>
    <Letter x={957} y={286} anchor="middle" font={mono} size={31}>AH BAKES  /  PUCHONG</Letter>
    <path d="M514 327h880M514 649h880" stroke={K} opacity=".5" strokeWidth="3" strokeDasharray="13 11"/>
    <Letter x={525} y={403} size={38} bold>Matcha Cookies</Letter><Letter x={1389} y={403} size={42} anchor="end" bold>RM28.00</Letter>
    <Letter x={525} y={454} size={29}>1 box of 10　·　Payment unconfirmed</Letter>
    <Letter x={525} y={569} font={mono} size={58} bold>#{orderProof.id.slice(0,8)}</Letter>
    <Letter x={525} y={619} font={mono} size={24}>MATCHES THE SELLER’S /orders REPORT</Letter>
    <g transform="rotate(-4 950 760)" opacity={slam}><rect x="566" y="691" width="778" height="129" rx="9" fill="none" stroke={O} strokeWidth="9"/><rect x="578" y="703" width="754" height="105" rx="4" fill="none" stroke={O} strokeWidth="2"/>
     <Letter x={950} y={785} anchor="middle" font="Poster,Arial Black,sans-serif" size={73} fill={O}>1 REQUEST</Letter></g>
    <Letter x={950} y={885} anchor="middle" size={29} bold>Codex replay check · 2 submissions, 1 stored</Letter>
   </g>
   {t<1.35&&<g transform={`translate(${200*(1-slam)+120*up} ${-830*(1-slam)-1100*up}) rotate(-4 950 740)`}>
    <path d="M571 638h759l32 94-23 26H557l-24-26Z" fill={K}/><path d="M571 637h759l-11 67H570Z" fill="#b87349" stroke={K} strokeWidth="7"/>
    <path d="M806 610q74-37 72-116l-4-42-39-30q-45-36-23-76 24-51 124-55 108-4 133 44 25 40-14 83l-36 36-2 43q2 85 86 108l16 31H791Z" fill={O} stroke={K} strokeWidth="8"/>
    <path d="M841 350q44-48 137-32" fill="none" stroke="#ffb183" strokeWidth="15" strokeLinecap="round"/></g>}
  </g></g>;
}
