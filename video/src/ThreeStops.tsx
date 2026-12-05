import type {CSSProperties, ReactNode} from 'react';
import {AbsoluteFill, Audio, Easing, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';

const green = '#173c30';
const paper = '#fff8e8';
const butter = '#ffda77';
const leaf = '#d6ec9d';
const poster: CSSProperties = {fontFamily:'Poster, sans-serif', fontWeight:400, lineHeight:1, letterSpacing:'-.062em'};
const t01 = (time:number, start:number, duration:number) => interpolate(time,[start,start+duration],[0,1],{
  easing:Easing.bezier(.22,.76,.19,1),extrapolateLeft:'clamp',extrapolateRight:'clamp'
});
function Enter({time,at=0,children,style}:{time:number;at?:number;children:ReactNode;style?:CSSProperties}) {
  const p=t01(time,at,.44);
  return <div style={{opacity:p,transform:`translateY(${(1-p)*32}px)`,...style}}>{children}</div>;
}
function Photo({style}:{style?:CSSProperties}){
  return <Img src={staticFile('three-stops/matcha.webp')} style={{width:'100%',display:'block',objectFit:'cover',...style}}/>;
}
function Phone({children,name,mode='light'}:{children:ReactNode;name:string;mode?:'dark'|'light'}){
  return <div style={{width:602,height:875,padding:12,borderRadius:66,background:'#15241d',boxShadow:'5px 7px 0 #849180,22px 27px 0 #14322623'}}>
    <div style={{position:'relative',height:'100%',borderRadius:54,background:mode==='dark'?'#eaf2e0':'#fffcf2',overflow:'hidden',color:green}}>
      <div style={{height:52,display:'flex',alignItems:'center',justifyContent:'space-between',padding:'6px 36px 0',fontSize:21,fontWeight:700}}>
        <span>9:41</span><div style={{width:102,height:18,borderRadius:20,background:'#17261f'}}/><span>▮▮ ▰</span>
      </div>
      <div style={{borderBottom:'2px solid #213e3026',padding:'17px 30px 21px',fontWeight:750,fontSize:32,letterSpacing:'-.04em'}}>‹　{name}</div>
      <div style={{padding:'24px 28px'}}>{children}</div>
      <div style={{position:'absolute',bottom:12,left:'40%',width:'20%',height:6,borderRadius:9,background:green}}/>
    </div>
  </div>;
}
const small:CSSProperties={fontSize:27,lineHeight:1.23};
const bubble:CSSProperties={fontSize:34,lineHeight:1.18,padding:'20px 24px',borderRadius:'27px 27px 5px 27px',background:leaf,marginLeft:46,fontWeight:600};
const card:CSSProperties={border:'2px solid #d4daca',background:'#fffdf5',borderRadius:26,overflow:'hidden'};
function Product({price=false}:{price?:boolean}){
  return <div style={card}><Photo style={{height:215}}/><div style={{padding:'20px 22px'}}>
    <div style={{...small,color:'#526b55'}}>Ah Bakes · Puchong</div>
    <strong style={{display:'block',fontSize:42,letterSpacing:'-.045em'}}>Matcha cookies</strong>
    {price&&<div style={{fontSize:32,marginTop:8}}>RM28 per box of 10</div>}
  </div></div>;
}
function Action({children,active}:{children:ReactNode;active?:boolean}){
  return <div style={{padding:'19px',borderRadius:18,textAlign:'center',background:active?green:leaf,color:active?paper:green,fontSize:32,fontWeight:750}}>{children}</div>;
}
function Buyer({time}:{time:number}){
  return <Phone name="WakilKu · buyer chat"><div style={bubble}>I need 12 matcha cookies. Is RM50 enough?</div>
    <Enter time={time} at={2.1} style={{marginTop:20}}><Product/></Enter>
    <Enter time={time} at={5.65} style={{marginTop:14}}><Action>Check my budget</Action></Enter>
  </Phone>;
}
function Shop({time}:{time:number}){
  return <Phone name="Ah Bakes · storefront">
    <div style={{fontSize:37,fontWeight:750}}>Add your shop link</div>
    <div style={{...small,marginTop:17,padding:'16px 18px',border:'2px solid #758f75',borderRadius:14,height:72,display:'flex',alignItems:'center',gap:12}}>
      <span>↗</span><span style={{opacity:t01(time,13.15,.24)}}>Ah Bakes menu</span>
    </div>
    <Enter time={time} at={15.75} style={{marginTop:20}}><div style={{fontSize:26,margin:'0 0 10px',fontWeight:700}}>Private draft</div><Product price/></Enter>
  </Phone>;
}
function Seller({time}:{time:number}){
  const done=time>=24.7;
  return <Phone name="Ah Bakes · seller bot" mode="dark">
    <div style={{...small,marginBottom:16,fontWeight:650}}>Ready to publish?</div><Product price/>
    <Enter time={time} at={21.25} style={{marginTop:21}}><div style={bubble}>Yes, publish it.</div></Enter>
    <Enter time={time} at={24.7} style={{marginTop:17}}><Action active={done}>✓　Listing published</Action></Enter>
  </Phone>;
}
function Box({time,at,angle}:{time:number;at:number;angle:number}){
  const p=t01(time,at,.43);
  return <div style={{width:357,opacity:p,transform:`translateY(${(1-p)*48}px) rotate(${angle}deg)`,border:'4px solid '+green,borderRadius:17,overflow:'hidden',boxShadow:'7px 9px 0 #8d9f68',background:paper}}>
    <div style={{background:'#eac490',padding:'19px 14px',display:'grid',gap:5,gridTemplateColumns:'repeat(5,1fr)'}}>{Array.from({length:10},(_,i)=><div key={i} style={{aspectRatio:'1',borderRadius:'47% 52% 45% 49%',background:'#849742',border:'3px solid #697e35',boxShadow:'2px 3px 0 #b49659',display:'grid',placeContent:'center',color:'#677c33',fontSize:23,transform:`rotate(${i*33}deg)`}}>∴</div>)}</div>
    <div style={{padding:'14px 20px',display:'flex',alignItems:'center',justifyContent:'space-between',fontSize:27}}>10 cookies <b>RM28</b></div>
  </div>;
}
export function ThreeStops(){
  const t=useCurrentFrame()/30;
  const scene=t<9.85?'buyer':t<20.25?'shop':t<26.65?'seller':'answer';
  const at=scene==='buyer'?0:scene==='shop'?9.85:scene==='seller'?20.25:26.65;
  const bg=scene==='buyer'?butter:scene==='shop'?paper:scene==='seller'?green:leaf;
  const fg=scene==='seller'?paper:green;
  let lines:string[], note:string, role:string, beat=at;
  if(scene==='buyer'){
    const packs=t>=5.65;
    lines=packs?['How many','in a box?']:['12 cookies.','RM50.','Enough?'];
    role='The buyer'; note=packs?'Ah Bakes sells them by the box.':'';if(packs)beat=5.65;
  }else if(scene==='shop'){
    const draft=t>=15.75;
    lines=draft?['The menu','becomes','a draft.']:['Who sets','the price?'];
    role='Ah Bakes opens its shop';note=draft?'The seller checks it first.':'It starts with the shop’s own menu.';if(draft)beat=15.75;
  }else if(scene==='seller'){
    lines=['Ten cookies.','RM28.'];role='The seller';note=t>=24.7?'Now buyers can see it.':'The seller confirms the price.';
  }else{
    lines=t>=31.25?['RM56.']:['Two boxes.','20 cookies.'];role='Back to the buyer';note=t>=31.25?'RM6 over budget, before delivery.':'To get at least 12 cookies.';if(t>=31.25)beat=31.25;
  }
  return <AbsoluteFill style={{background:bg,color:fg,fontFamily:'Arial, sans-serif',overflow:'hidden'}}>
    <style>{`@font-face{font-family:Poster;src:url('${staticFile('type/ArchivoBlack.ttf')}')}`}</style>
    <Audio src={staticFile('three-stops/story-mix.wav')}/>
    <div style={{position:'absolute',left:90,top:61,fontSize:44,...poster}}>WakilKu.</div>
    <div style={{position:'absolute',inset:'128px 88px auto',height:2,background:fg,opacity:.27}}/>
    <div style={{position:'absolute',left:92,top:221,border:'2px solid '+fg,borderRadius:48,padding:'9px 24px 10px',fontSize:32,fontWeight:700}}>{role}</div>
    <Enter time={t+.14} at={beat} style={{position:'absolute',left:84,top:329,width:1000}}>
      <div style={{...poster,fontSize:scene==='answer'&&t>=31.25?217:120}}>{lines.map(s=><div key={s}>{s}</div>)}</div>
      {note&&<div style={{fontSize:43,fontWeight:550,lineHeight:1.17,letterSpacing:'-.035em',marginTop:32,maxWidth:880}}>{note}</div>}
    </Enter>
    {scene!=='answer'?<div style={{position:'absolute',right:144,top:157,transform:`rotate(${scene==='buyer'?2:scene==='shop'?-1:1}deg)`}}>
      {scene==='buyer'?<Buyer time={t}/>:scene==='shop'?<Shop time={t}/>:<Seller time={t}/>}
    </div>:<div style={{position:'absolute',right:88,width:780,top:245,color:green}}>
      <div style={{...card,border:'3px solid '+green,borderRadius:32,boxShadow:'12px 14px 0 #9aad70'}}>
        <div style={{display:'flex',alignItems:'center',gap:28,padding:26,borderBottom:'2px dashed #a9b69a'}}><Photo style={{width:135,height:105,borderRadius:14}}/><div><div style={small}>Ah Bakes</div><strong style={{fontSize:42}}>Matcha cookies</strong></div></div>
        <div style={{display:'flex',gap:16,justifyContent:'center',padding:'38px 17px 40px',height:335}}>
          <Box time={t} at={28.85} angle={-2}/><Box time={t} at={29.40} angle={2}/>
        </div>
        <div style={{padding:'26px 30px',display:'flex',justifyContent:'space-between',alignItems:'center',background:green,color:paper,fontSize:33}}>
          <span>Before delivery</span><strong style={{opacity:t01(t,30.85,.3),fontSize:62,letterSpacing:'-.055em'}}>RM56</strong>
        </div>
      </div></div>}
    <div style={{position:'absolute',bottom:40,left:94,fontSize:21,color:fg,opacity:.76}}>Demo illustration · AI-generated voices</div>
  </AbsoluteFill>;
}
