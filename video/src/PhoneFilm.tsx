import type {ReactNode} from 'react';
import {AbsoluteFill, Audio, Easing, interpolate, staticFile, useCurrentFrame,useVideoConfig} from 'remotion';
import {Chili, Phone, Wave, ink, lime, milk, red} from './Phone';
import {SocialIcon} from './SocialIcon';
import {Parcel} from './Parcel';

const ease = Easing.bezier(.26,0,.17,1);
const mix = (t:number, times:number[], values:number[]) => interpolate(t,times,values,{easing:ease,extrapolateLeft:'clamp',extrapolateRight:'clamp'});
const poseTimes = [0,.38,1.15,1.82,3.9,4.55,5.84,6.48,8.85,9.55,11.85,12.98,14.95,15.55,17.22,17.9,19.15,19.78,22];
function Type({children,style={}}:{children:ReactNode;style?:React.CSSProperties}){
  return <div style={{fontFamily:'Poster, sans-serif',fontWeight:400,letterSpacing:'-.073em',lineHeight:.92,...style}}>{children}</div>;
}
function Pop({t,at,x,y,angle=0,children}:{t:number;at:number;x:number;y:number;angle?:number;children:ReactNode}){
  const p=mix(t,[at,at+.15,at+.38],[0,1.05,1]);
  return <div style={{position:'absolute',left:x,top:y,opacity:Math.min(p*3,1),transformOrigin:'20% 80%',
    transform:`translateY(${(1-p)*115}px) rotate(${angle+(1-p)*8}deg) scale(${.88+.12*p})`}}>{children}</div>;
}
function Quote({t,at,lines,by,app,dark=false}:{t:number;at:number;lines:string[];by:string;app?:'WhatsApp'|'Telegram';dark?:boolean}){
  return <div style={{background:dark?ink:milk,color:dark?milk:ink,padding:'25px 52px 38px',borderRadius:'47px 47px 47px 3px',boxShadow:'12px 14px 0 #102c222d'}}>
    <div style={{fontFamily:'Condensed',fontSize:32,letterSpacing:2,marginBottom:12,textTransform:'uppercase',display:'flex',alignItems:'center',gap:15}}>{app && <SocialIcon app={app} size={45}/>} {by}</div>
    {lines.map((line,i)=><div key={line} style={{overflow:'hidden',padding:'3px 10px 7px 0'}}><Type style={{fontSize:103,transform:`translateY(${mix(t,[at+i*.09,at+.32+i*.09],[115,0])}%)`}}>{line}</Type></div>)}
  </div>;
}
function CirclePrint({t,color}:{t:number;color:string}){
  return <svg width="1230" height="1230" viewBox="-615 -615 1230 1230" style={{position:'absolute',right:-150,top:-95,opacity:.18,transform:`rotate(${t*2}deg)`}}>
    {Array.from({length:23},(_,i)=><ellipse key={i} rx={602-i*16} ry={530-i*14} transform={`rotate(${i*3})`} fill="none" stroke={color} strokeWidth={i%4===0?3:1}/>)}
  </svg>;
}
function WakilKuTransition({t}:{t:number}) {
  const start = 4.07, end = 5.92;
  if (t < start || t >= end) return null;
  const reveal = mix(t, [start, start + .25], [0, 100]);
  const exit = mix(t, [end - .27, end], [0, 100]);
  return <AbsoluteFill style={{background:ink, color:milk, overflow:'hidden',
    clipPath:`inset(0 ${100 - reveal}% 0 ${exit}%)`}}>
    <div style={{position:'absolute',left:146,top:294,
      transform:`translateX(${mix(t,[start,start+.35],[75,0])}px)`}}>
      <div style={{fontFamily:'Condensed',fontSize:83,color:lime,margin:'0 0 12px 8px'}}>Now with</div>
      <Type style={{fontSize:221}}>WakilKu<span style={{color:red}}>.</span></Type>
    </div>
    <div style={{position:'absolute',right:138,top:350,width:298,height:298,color:lime,
      transform:`rotate(${mix(t,[start,start+.43],[-17,0])}deg)`}}><Chili/></div>
  </AbsoluteFill>;
}
const speechWindows = [[0.45, 4.99], [5.2, 9.51], [10.15, 12.57], [13.45, 18.36], [18.55, 21.14]];
function scoreVolume(frame: number) {
  const seconds = frame / 30;
  return Math.min(1, ...speechWindows.map(([start, end]) =>
    interpolate(seconds, [start - 0.12, start, end, end + 0.22], [1, 0.3, 0.3, 1], {
      extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
    })
  ));
}
export function PhoneFilm(){
  const t=useCurrentFrame()/useVideoConfig().fps;
  const listening=t>=4.3&&t<9.16, saved=t>=9.16&&t<12.85, next=t>=12.85&&t<17.45, end=t>=19.66;
  const shake=t<1.4 ? 10*Math.sin(t*92)*Math.exp(-Math.pow((t-.44)/.2,2)):0;
  const x=mix(t,poseTimes,[1280,1220,1240,1390,1370,515,503,484,485,980,983,1385,1380,1350,1370,1440,1450,1455,1470]);
  const y=mix(t,poseTimes,[575,535,538,550,556,581,578,579,585,630,630,568,575,560,570,715,729,581,578]);
  const scale=mix(t,poseTimes,[1.09,1.16,1.13,1.12,1.15,1,1.01,1.08,1.08,1.51,1.49,1.08,1.07,1.12,1.09,.79,.77,.94,.96]);
  const spin=mix(t,poseTimes,[-29,-18,-17,12,10,-11,-10,-6,-5,0,0,9,8,5,6,28,29,14,12]);
  const bg=end?ink:next?ink:saved?'#edc9a3':listening?lime:t>=17.45?red:red;
  return <AbsoluteFill style={{background:bg,color:ink,overflow:'hidden',fontFamily:'Arial,sans-serif',perspective:2000}}>
    <style>{`@font-face{font-family:Poster;src:url('${staticFile('type/ArchivoBlack.ttf')}')} @font-face{font-family:Condensed;src:url('${staticFile('type/BarlowCondensed.ttf')}')}`}</style>
    <Audio src={staticFile('phone-score.wav')} volume={scoreVolume}/>
    <Audio src={staticFile('phone-voice.wav')}/>
    <CirclePrint t={t} color={next||end?lime:ink}/>
    {!next&&!listening&&!saved&&!end && <div style={{position:'absolute',left:t<4.3?-250:-100,top:t<4.3?706:710,width:810,height:530,transform:`rotate(${t<4.3?-14:-7}deg) translateY(${mix(t,t<4.3?[0,1.3]:[17.45,18.6], [55,0])}px)`}}><Parcel/></div>}
    <div style={{position:'absolute',left:x-189+shake,top:y-387,transform:`rotateZ(${spin}deg) rotateY(${Math.sin(t*.7)*8}deg) scale(${scale})`}}><Phone t={t}/></div>
    {t<1.67 && <Pop t={t+.11} at={0} x={110} y={180} angle={-3}><div style={{display:'flex',alignItems:'center',gap:15,color:milk,fontFamily:'Condensed',fontSize:33,marginBottom:22}}><SocialIcon app="Instagram" size={46}/> Instagram · Story reply</div><Type style={{fontSize:156,color:milk}}>Tengah<br/>packing…</Type></Pop>}
    {t>=1.67&&t<4.3 && <Pop t={t} at={1.67} x={122} y={225} angle={-3}><Quote t={t} at={1.67} by="WhatsApp · Hana" app="WhatsApp" lines={['Kak, Jumaat','boleh hantar','ke Subang?']}/></Pop>}
    {listening && t<6.26 && <Pop t={t} at={4.3} x={858} y={330}><div style={{fontFamily:'Condensed',fontSize:38,marginBottom:28}}>WakilKu demo · Telegram</div><Type style={{fontSize:126}}>Subang<br/>hari apa?</Type></Pop>}
    {listening && t>=6.26 && <Pop t={t} at={6.26} x={785} y={239} angle={-3}><div style={{fontFamily:'Condensed',fontSize:34,marginBottom:18}}>KAK SITI　 /　 VOICE NOTE</div><Type style={{fontSize:154}}>Subang?<br/>Sabtu je.</Type><Wave t={t} active={t<8.55}/></Pop>}
    {saved && <div style={{position:'absolute',left:0,right:0,top:330,textAlign:'center',transform:`scale(${mix(t,[9.16,9.46,9.67],[.15,1.08,1])}) rotate(${mix(t,[9.16,9.7],[10,-4])}deg)`}}>
      <div style={{display:'inline-flex',alignItems:'stretch',filter:'drop-shadow(8px 18px 12px #102c2244)',background:milk,color:ink,border:'3px solid '+ink,borderRadius:22,overflow:'hidden'}}>
        <div style={{padding:'22px 56px',textAlign:'left'}}><div style={{fontFamily:'Condensed',fontSize:34,letterSpacing:4}}>HANTAR KE SUBANG</div><Type style={{fontSize:150}}>Sabtu je.</Type></div>
        <div style={{borderLeft:'3px dashed '+ink,background:t>=11.38?lime:red,width:202,display:'grid',placeItems:'center',fontFamily:'Condensed',fontSize:t>=11.38?115:43}}>{t>=11.38?'✓':'Simpan?'}</div>
      </div></div>}
    {next && t<15.37 && <Pop t={t} at={13.12} x={110} y={295} angle={-3}><Quote t={t} at={13.12} by="Telegram · Mei" app="Telegram" lines={['Friday delivery','to Subang?']}/></Pop>}
    {next && t>=15.37 && <Pop t={t} at={15.37} x={110} y={280} angle={-3}><div style={{color:lime,fontFamily:'Condensed',fontSize:34,letterSpacing:2,marginBottom:22}}>WAKILKU → MEI</div><Type style={{fontSize:156,color:milk}}>Saturdays<br/><span style={{color:lime}}>only.</span></Type></Pop>}
    {t>=17.45&&!end && <Pop t={t} at={17.45} x={105} y={215} angle={-3}><Type style={{fontSize:158,color:milk}}>Okay, sambung<br/>packing.</Type></Pop>}
    {end && <Pop t={t} at={19.66} x={95} y={345}><div style={{width:97,height:97,color:lime,marginBottom:12}}><Chili/></div><Type style={{fontSize:216,color:milk}}>WakilKu<span style={{color:red}}>.</span></Type></Pop>}
    <WakilKuTransition t={t}/>
    <div style={{position:'absolute',inset:0,pointerEvents:'none',backgroundImage:`url("${staticFile('paper-noise.png')}")`,opacity:.075,mixBlendMode:'multiply'}}/>
    <div style={{position:'absolute',bottom:40,right:65,color:next||end||(t>=4.22&&t<5.75)?milk:ink,fontSize:21,letterSpacing:.7}}>Concept film · AI-generated voices</div>
  </AbsoluteFill>;
}
