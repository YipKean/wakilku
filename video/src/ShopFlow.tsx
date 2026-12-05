import type {CSSProperties, ReactNode} from 'react';
import {AbsoluteFill, Audio, Easing, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';

const ink = '#183b32';
const green = '#126953';
const blue = '#315b99';
const plum = '#7c4468';
const white = '#fffdf6';
const display: CSSProperties = {fontFamily:'Archivo,Arial',letterSpacing:'-.06em',lineHeight:1.02};
const curve = Easing.bezier(.25,.04,.2,1);
function ramp(t:number,a:number,b:number) {
  return interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:curve});
}
function Appear({t,at=0,children}:{t:number;at?:number;children:ReactNode}){
  const p=ramp(t,at,at+.37);
  return <div style={{opacity:p,transform:`translateY(${(1-p)*18}px)`}}>{children}</div>;
}
function Cookie({height=125}:{height?:number}){
  return <Img src={staticFile('three-stops/matcha.webp')} style={{display:'block',width:'100%',height,objectFit:'cover',objectPosition:'50% 53%'}}/>;
}
function Post({t,at,mine=false,children,tint='#e0eedd'}:{t:number;at:number;mine?:boolean;children:ReactNode;tint?:string}){
  return <Appear t={t} at={at}><div style={{background:mine?tint:white,border:'2px solid #21403119',padding:'14px 19px',fontSize:29,lineHeight:1.18,fontWeight:550,margin:mine?'10px 0 0 48px':'10px 40px 0 0',borderRadius:mine?'22px 22px 5px 22px':'22px 22px 22px 5px'}}>{children}</div></Appear>;
}
function Phone({title,sub,color,children}:{title:string;sub:string;color:string;children:ReactNode}){
  return <div style={{width:486,height:594,borderRadius:39,border:'8px solid '+ink,background:'#f3f1e7',boxShadow:'6px 9px 0 #24372e24',overflow:'hidden'}}>
    <div style={{background:color,color:white,padding:'17px 24px 21px',borderBottom:'2px solid '+ink}}>
      <div style={{display:'flex',justifyContent:'space-between',fontSize:15,fontWeight:700,marginBottom:11}}><span>9:41</span><span>▮▮ ▰</span></div>
      <b style={{display:'block',fontSize:32,letterSpacing:'-.04em'}}>{title}</b><span style={{fontSize:23}}>{sub}</span>
    </div>
    <div style={{padding:'12px 16px'}}>{children}</div>
  </div>;
}
function Seller({t}:{t:number}){
  const pickup=t>=27.25;
  return <Phone title="Seller bot" sub="Only the owner sees this chat" color={green}>
    {pickup?<><Post t={t} at={27.25}>A customer asked about pickup. What time on Saturday?</Post><Post t={t} at={30.05} mine>Saturday after 10am works.</Post></>:<>
      <Post t={t} at={5.3} mine>Here’s my shop link.</Post>
      <Appear t={t} at={6.6}><div style={{background:'#dcebdc',margin:'9px 0 0 50px',borderRadius:15,padding:'12px 17px',fontSize:26,color:green,fontWeight:700}}>↗　Ah Bakes menu</div></Appear>
      <Post t={t} at={8.05}>Your storefront preview is ready.</Post>
      <Appear t={t} at={9.65}><div style={{marginTop:12,background:white,padding:15,borderRadius:16,fontSize:25,fontWeight:700}}>Matcha cookies · RM28 / box</div></Appear>
    </>}
  </Phone>;
}
function Store({t}:{t:number}){
  const published=t>=14.8;
  return <div style={{width:508,height:562,border:'5px solid '+ink,overflow:'hidden',borderRadius:24,background:white,boxShadow:'6px 9px 0 #24372e24'}}>
    <div style={{background:'#f6ddac',fontSize:22,padding:'12px 18px',display:'flex',alignItems:'center',gap:14}}><span style={{letterSpacing:2}}>•••</span><b>{published?'Ah Bakes · public storefront':'Ah Bakes · private preview'}</b></div>
    <Cookie height={181}/><div style={{padding:'17px 22px'}}>
      <div style={{fontSize:24}}>Ah Bakes · Puchong</div><div style={{...display,fontSize:43,margin:'6px 0 10px'}}>Matcha cookies</div>
      <div style={{fontSize:30}}>RM28 for a box of 10</div>
      <div style={{fontSize:21,color:'#526456',marginTop:10}}>{published?'Published by the owner':'Check the details before publishing'}</div>
      <Appear t={t} at={11.75}><div style={{marginTop:17,background:published?blue:green,color:white,padding:'14px 8px',borderRadius:14,textAlign:'center',fontSize:27,fontWeight:750}}>{published?'Shop in ChatGPT　↗':'Confirm & publish'}</div></Appear>
    </div>
  </div>;
}
function Buyer({t}:{t:number}){
  const shopping=t>=16.95;
  const back=t>=33.95;
  return <Phone title="Buyer assistant" sub="Mei’s conversation in ChatGPT" color={blue}>
    {<div style={{display:'flex',alignItems:'center',background:white,borderRadius:13,overflow:'hidden',gap:12,marginBottom:10}}><Img src={staticFile('three-stops/matcha.webp')} style={{width:106,height:82,objectFit:'cover'}}/><b style={{fontSize:24}}>Ah Bakes<br/>Matcha cookies</b></div>}
    <Post t={t} at={shopping?18.8:0} mine tint="#dce9ff">Can I pick up my cookies on Saturday?</Post>
    {!shopping&&<div style={{fontSize:23,color:blue,margin:'12px 0 0',textAlign:'right'}}>Mei · buyer</div>}
    {shopping&&!back&&<><Post t={t} at={21.95}>Pickup times aren’t listed. Ask Ah Bakes?</Post><Post t={t} at={25.35} mine tint="#dce9ff">Yes, ask the shop.</Post></>}
    {back&&<Post t={t} at={34.8}>Yes. The owner says you can pick them up on Saturday after <b>10am.</b></Post>}
  </Phone>;
}
const ownerX=290, shopX=957, buyerX=1620;
const moves=[
  {at:0,x:buyerX,k:1.02},{at:4.85,x:ownerX,k:1.02},{at:10.66,x:shopX,k:1.02},
  {at:16.76,x:buyerX,k:1.02},{at:25.88,x:957,k:.79},{at:33.64,x:buyerX,k:1.02}
];
function camera(t:number){
  let x=moves[0].x,k=moves[0].k;
  for(let i=1;i<moves.length;i++){
    const prev=moves[i-1],next=moves[i];const p=ramp(t,next.at,next.at+.64);
    if(t<next.at)break;
    x=prev.x+(next.x-prev.x)*p;k=prev.k+(next.k-prev.k)*p-.08*Math.sin(Math.PI*p);
  }return {x,k};
}
function Route({t}:{t:number}){
  const forward=ramp(t,26.15,27.35),ask=ramp(t,27.65,28.75),reply=ramp(t,31.2,33.8);
  const x=buyerX+(shopX-buyerX)*forward+(ownerX-shopX)*ask+(buyerX-ownerX)*reply;
  return <><div style={{position:'absolute',left:ownerX,top:607,width:buyerX-ownerX,height:5,background:'#9daea0'}}/>
    {[ownerX,shopX,buyerX].map(n=><div key={n} style={{position:'absolute',left:n-7,top:602,width:15,height:15,borderRadius:'50%',background:ink}}/>)}
    <div style={{position:'absolute',left:x-20,top:587,width:40,height:40,borderRadius:'50%',background:reply>0?green:blue,border:'5px solid '+white,boxShadow:'0 1px 5px #26442f55'}}/>
  </>;
}
export function ShopFlow(){
  const t=useCurrentFrame()/30;
  const relay=t>=25.88&&t<33.95;
  const {x,k}=camera(t);
  const headline=t<4.85?'Can I pick up on Saturday?':t<10.66?'The owner starts in private.':t<14.8?'She checks her storefront.':t<16.76?'Now customers can see it.':t<21.95?'Mei opens the shop in ChatGPT.':t<25.88?'Mei decides whether to ask.':t<30.05?'The shop checks with its owner.':t<33.95?'The owner replies.':'Saturday, after 10am.';
  const active=t<4.85||t>=16.76&&!relay?'Buyer':t<10.66?'Seller':'Storefront';
  const cards=[{x:ownerX,w:486,children:<Seller t={t}/>,focus:active==='Seller'||relay},
    {x:shopX,w:508,children:relay?<Phone title="Shop bot" sub="Answers customers for Ah Bakes" color={plum}><Post t={t} at={26.2}>Pickup question received.</Post><Post t={t} at={27.65} mine tint="#f1dcf0">I’ll check with the owner.</Post><Post t={t} at={31.4}>Owner replied. Sending her answer to Mei.</Post></Phone>:<Store t={t}/>,focus:active==='Storefront'||relay},
    {x:buyerX,w:486,children:<Buyer t={t}/>,focus:active==='Buyer'||relay}];
  return <AbsoluteFill style={{background:'#fcf6e8',color:ink,fontFamily:'Arial,sans-serif',overflow:'hidden'}}>
    <style>{`@font-face{font-family:Archivo;src:url('${staticFile('type/ArchivoBlack.ttf')}')}`}</style>
    <Audio src={staticFile('shop-flow.wav')}/>
    <div style={{position:'absolute',left:76,top:47,...display,fontSize:42}}>WakilKu.</div>
    <div style={{position:'absolute',right:76,top:56,fontSize:23,color:'#495e54'}}>Proposed flow · AI narration</div>
    <div style={{position:'absolute',top:117,left:48,right:48,textAlign:'center',...display,fontSize:78}}>{headline}</div>
    <div style={{position:'absolute',inset:'246px 0 132px',overflow:'hidden',borderTop:'2px solid #dcdccd',borderBottom:'2px solid #dcdccd',background:relay?'#e9eddd':'#f1efde'}}>
      <div style={{position:'absolute',left:960,top:22,transformOrigin:'0 0',transform:`scale(${k}) translateX(${-x}px)`}}>
        {cards.map(({x:pos,w,children,focus})=><div key={pos} style={{position:'absolute',left:pos-w/2,top:5,opacity:focus?1:.14}}>{children}</div>)}
        {relay&&<Route t={t}/>}
      </div>
      {t>=14.8&&t<18.8&&<div style={{position:'absolute',left:0,right:0,bottom:13,textAlign:'center',fontSize:24,fontWeight:650,color:blue}}>Mei follows the link in Ah Bakes’ bio.</div>}
      {relay&&<div style={{position:'absolute',top:541,width:'100%',textAlign:'center',fontSize:29,fontWeight:700,color:plum}}>Owner’s private chat　↔　Ah Bakes’ shop bot　↔　Mei’s assistant</div>}
    </div>
    <div style={{position:'absolute',left:0,right:0,bottom:52,display:'flex',gap:18,justifyContent:'center',alignItems:'center',fontSize:27,fontWeight:700}}>
      {['Seller','Storefront','Buyer'].map((label,i)=><div key={label} style={{padding:'10px 28px',borderRadius:40,color:active===label&&!relay?white:ink,background:active===label&&!relay?[green,ink,blue][i]:'#e5e6d9'}}>{label}</div>)}
    </div>
  </AbsoluteFill>;
}
