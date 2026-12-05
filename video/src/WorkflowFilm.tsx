import type {CSSProperties, ReactNode} from 'react';
import {AbsoluteFill, Audio, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame} from 'remotion';

const ink = '#123d32', paper = '#f9f5e9', lemon = '#e2f391', sand = '#e8dbc0';
const pos = (left:number, top:number, width?:number):CSSProperties => ({position:'absolute',left,top,width});
const label:CSSProperties = {fontFamily:'Arial, sans-serif',fontWeight:700,letterSpacing:3,fontSize:22,textTransform:'uppercase'};
const headline:CSSProperties = {fontFamily:'Georgia, serif',fontWeight:400,letterSpacing:'-.067em',lineHeight:.99};
const still = (file:string) => staticFile('workflow/'+file);
const ramp = (f:number, a:number, b:number) => interpolate(f,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.bezier(.2,.8,.25,1)});

function Lift({children,wait=0,style}:{children:ReactNode;wait?:number;style?:CSSProperties}){
  const f=useCurrentFrame(), p=ramp(f,wait,wait+12);
  return <div style={{...style,opacity:p,transform:`translateY(${(1-p)*18}px)`}}>{children}</div>;
}
function Mark({light=false}:{light?:boolean}){
  return <div style={{display:'flex',alignItems:'center',gap:14,fontWeight:750,fontSize:39,letterSpacing:'-.065em'}}>
    <svg width="51" height="51" viewBox="0 0 51 51"><rect width="51" height="51" rx="15" fill={light?lemon:ink}/><path d="m8 15 6 21h6l5-12 4 12h6l8-21h-7l-4 13-4-11h-6l-5 11-3-13z" fill={light?ink:lemon}/></svg>WakilKu
  </div>;
}
function Header({detail,dark=false}:{detail:string;dark?:boolean}){
  return <div style={{...pos(82,44,1756),display:'flex',alignItems:'center',justifyContent:'space-between',borderBottom:'1.5px solid currentColor',paddingBottom:23}}>
    <Mark light={dark}/><div style={{...label,fontSize:19}}>{detail}</div>
  </div>;
}
function Stamp({children}:{children:ReactNode}){
  return <div style={{...label,display:'flex',gap:13,alignItems:'center'}}><span style={{width:32,height:3,background:'currentColor'}}/>{children}</div>;
}
function Intro(){
  const f=useCurrentFrame();
  return <AbsoluteFill style={{background:ink,color:paper}}>
    <div style={{...pos(850,0,1070),height:'100%',overflow:'hidden'}}><Img src={staticFile('three-stops/matcha.webp')} style={{height:'100%',width:'100%',objectFit:'cover',objectPosition:'53% center',transform:`scale(${1.04+.045*ramp(f,0,119)})`}}/></div>
    <div style={{...pos(82,46)}}><Mark light/></div>
    <div style={{...pos(82,243),color:lemon}}><Stamp>A buyer in Puchong</Stamp></div>
    <Lift style={pos(73,347,900)}><div style={{...headline,fontSize:153}}>12 cookies.</div></Lift>
    <Lift wait={7} style={pos(73,499,905)}><div style={{...headline,fontSize:143}}>Is <em style={{color:lemon}}>RM50</em></div><div style={{...headline,fontSize:143}}>enough?</div></Lift>
    <div style={{...pos(82,969),...label,fontSize:18}}>AH BAKES　/　FICTIONAL DEMO SHOP</div>
    <div style={{position:'absolute',bottom:56,right:59,background:paper,color:ink,padding:'11px 19px',fontSize:21,fontWeight:650}}>Matcha cookies</div>
  </AbsoluteFill>;
}

type ProductShot = {file:string;width:number;height:number;top?:number;caption:string};
function Evidence({shot,matte}:{shot:ProductShot;matte:string}){
  return <div style={{...pos(729,177,1110),height:758,background:matte,borderRadius:18,display:'grid',placeItems:'center',overflow:'hidden'}}>
    <div style={{width:shot.width,height:shot.height,overflow:'hidden',borderRadius:16,background:'#fff',boxShadow:'0 14px 45px #172a2216',border:'1px solid #19372d23'}}>
      <Img src={still(shot.file)} style={{width:'100%',display:'block',transform:`translateY(-${shot.top??0}px)`}}/>
    </div>
    <div style={{...pos(30,705),fontSize:20,color:ink,fontWeight:600,letterSpacing:'.02em'}}>{shot.caption}</div>
  </div>;
}
const shots = {
  review:{file:'review.png',width:750,height:601,caption:'Seller workspace  /  private draft'},
  storefront:{file:'ah-bakes-storefront.png',width:880,height:438,top:695,caption:'Public storefront  /  approved listing'},
  campaign:{file:'campaign.png',width:1032,height:375,caption:'Campaign editor  /  revised caption'},
  result:{file:'buyer-result.png',width:1010,height:197,caption:'Buyer search  /  published catalogue'},
};
function Progress({active}:{active:number}){
 return <div style={{...pos(82,974,1756),display:'flex',gap:24}}>{['Digitise','Promote','Connect'].map((s,i)=><div key={s} style={{flex:1,borderTop:`${i===active?5:2}px solid ${i===active?ink:'#acb5a5'}`,paddingTop:11,...label,fontSize:18,color:i===active?ink:'#596d62'}}>{'0'+(i+1)}　{s}</div>)}</div>;
}
function Chapter({index,kicker,title,body,shot,children}:{index:number;kicker:string;title:ReactNode;body:string;shot?:ProductShot;children?:ReactNode}){
  return <AbsoluteFill style={{background:paper,color:ink}}><Header detail="Ah Bakes　/　Puchong, Malaysia"/>
    <div style={pos(83,224)}><Stamp>{kicker}</Stamp></div>
    <Lift style={pos(77,329,641)}><div style={{...headline,fontSize:101}}>{title}</div></Lift>
    <Lift wait={4} style={pos(84,726,570)}><div style={{fontSize:36,lineHeight:1.25,letterSpacing:'-.023em'}}>{body}</div></Lift>
    {shot&&<Evidence shot={shot} matte={index===0?sand:index===1?'#e6eecb':'#cddfd7'}/>}
    {children}<Progress active={index}/>
  </AbsoluteFill>;
}
function Digitise(){
  const f=useCurrentFrame(),pub=f>=104;
  return <Chapter key={String(pub)} index={0} kicker="01　Digitise" title={pub?<>The public<br/><em>listing.</em></>:<>The seller<br/>checks the<br/><em>box size.</em></>} body={pub?'Buyers see RM28 for ten, made to order.':'She reviews the price and pack before the listing goes public.'} shot={pub?shots.storefront:shots.review}/>;
}
function Promote(){
 const f=useCurrentFrame(),done=f>=111;
 return <Chapter index={1} kicker="02　Promote" title={<>A caption<br/>she can<br/><em>use.</em></>} body={done?'The approved text is ready for the seller to post.':'The seller edits the wording and approves this version.'} shot={done?undefined:shots.campaign}>
   {done&&<div style={{...pos(729,177,1110),height:758,borderRadius:18,background:'#e6eecb',display:'grid',placeItems:'center',color:ink}}>
     <div style={{width:876,background:'#fffdf7',padding:'39px 48px 45px',borderRadius:8,boxShadow:'0 12px 36px #17352212'}}>
       <div style={{...label,fontSize:20,borderBottom:'1px solid #aab8a3',paddingBottom:22}}>Campaign export　/　Plain text</div>
       <p style={{fontFamily:'Georgia,serif',fontSize:53,letterSpacing:'-.036em',lineHeight:1.15,margin:'32px 0'}}>“Matcha cookies from Ah Bakes, made to order. RM28 per box of 10.”</p>
       <div style={{fontSize:24,fontWeight:600}}>Ah Bakes　·　Caption excerpt</div>
     </div><div style={{...pos(30,705),fontSize:20,fontWeight:600}}>Manual export  /  no social post sent</div>
   </div>}
 </Chapter>;
}
function Connect(){return <Chapter index={2} kicker="03　Connect" title={<>“Find<br/><em>matcha</em><br/>cookies.”</>} body="The buyer chooses the Ah Bakes box and checks whether RM50 covers 12 cookies." shot={shots.result}/>;}
function Answer(){
 const f=useCurrentFrame();
 return <AbsoluteFill style={{background:ink,color:paper}}><Header detail="Ah Bakes　/　Buyer's budget check" dark/>
   <div style={{...pos(82,221),color:lemon}}><Stamp>The buyer’s answer</Stamp></div>
   <Lift style={pos(69,324,725)}><div style={{...headline,fontSize:198,letterSpacing:'-.08em'}}>RM56<span style={{color:lemon}}>.</span></div></Lift>
   <Lift wait={8} style={pos(82,566,630)}><div style={{fontSize:50,letterSpacing:'-.035em',lineHeight:1.15}}>Two boxes. 20 cookies.<br/><span style={{color:lemon}}>RM6 over budget.</span></div><div style={{fontSize:30,marginTop:22}}>Before delivery.</div></Lift>
   <div style={{...pos(766,255,1062),height:510,background:'#47715b',display:'grid',placeItems:'center',borderRadius:18,transform:`translateY(${(1-ramp(f,0,14))*18}px)`}}><Img src={still('buyer-budget.jpg')} style={{width:984,borderRadius:16}}/></div>
   <div style={{...pos(83,974,1748),borderTop:'1.5px solid #8ba89a',paddingTop:15,...label,fontSize:18,display:'flex',justifyContent:'space-between'}}><span>Digitise　/　Promote　/　Connect</span><span>Ah Bakes fictional demo</span></div>
 </AbsoluteFill>;
}
export function WorkflowFilm(){return <AbsoluteFill style={{fontFamily:'Arial, sans-serif',background:ink}}>
  <Audio src={still('mix.wav')}/>
  <Sequence durationInFrames={120}><Intro/></Sequence>
  <Sequence from={120} durationInFrames={210}><Digitise/></Sequence>
  <Sequence from={330} durationInFrames={210}><Promote/></Sequence>
  <Sequence from={540} durationInFrames={180}><Connect/></Sequence>
  <Sequence from={720} durationInFrames={180}><Answer/></Sequence>
</AbsoluteFill>;}
