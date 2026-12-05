import type {CSSProperties, ReactNode} from 'react';
import {AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';

const ink = '#153F39', cream = '#FFFDF8', paper = '#FAF7EF', accent = '#FFE7B3', soft = '#C6D0C6';
const photo = staticFile('three-stops/matcha.webp');
const card: CSSProperties = {background:cream, border:'2px solid '+soft, borderRadius:18, overflow:'hidden', boxShadow:'0 18px 45px #25433322'};
const progress = (f:number, a:number, b:number) => interpolate(f,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.bezier(.22,.8,.28,1)});
const stages = [
  {at:0, label:'Source', title:'Start with a shop link.'},
  {at:105, label:'Import', title:'Import your storefront.'},
  {at:215, label:'Review', title:'Review your shop.'},
  {at:335, label:'Listing', title:'Your listing is live.'},
];
const type: CSSProperties = {fontFamily:'Georgia, serif',fontWeight:500,letterSpacing:'-.05em',lineHeight:1.02};
function Action({children, pressed=false}:{children:ReactNode; pressed?:boolean}) {
  return <div style={{background:pressed?'#30745c':ink,color:'white',borderRadius:10,padding:'22px 26px',fontWeight:690,textAlign:'center',transform:'scale('+(pressed ? 0.97 : 1)+')'}}>{children}</div>;
}
function Source({f}:{f:number}){
  const link='linktr.ee/ahbakes';
  return <div style={{...card,padding:30}}>
    <div style={{borderRadius:24,background:'#efeee5',textAlign:'center',padding:'28px 28px 22px'}}>
      <Img src={photo} style={{width:92,height:92,objectFit:'cover',borderRadius:'50%'}}/>
      <div style={{fontSize:39,fontWeight:750}}>Ah Bakes</div><div style={{fontSize:24,marginTop:4}}>Home bakery · Puchong</div>
      <div style={{marginTop:22,borderRadius:32,background:cream,padding:12,fontSize:25}}>Cookie menu　↗</div>
    </div>
    <div style={{fontSize:25,margin:'22px 0 8px'}}>Your Instagram or Linktree URL</div>
    <div style={{border:'2px solid #879d8e',borderRadius:15,height:60,padding:'9px 18px',boxSizing:'border-box',fontSize:30,marginBottom:15}}>{link.slice(0,Math.floor(progress(f,11,60)*link.length))}<span style={{color:'#629967'}}>|</span></div>
    <Action pressed={f>88}>Import shop</Action>
  </div>;
}
function Skeleton({f}:{f:number}){
  const rainbow='linear-gradient(105deg,#d8ead8 5%,#ffd3cb 22%,#ffe398 32%,#b2ebbf 43%,#a5def8 54%,#c7b3f4 65%,#fac6d9 74%,#d8ead8 92%)';
  function bone(h:number,w:string,offset=0){return <div style={{height:h,width:w,borderRadius:Math.min(24,h/2),backgroundImage:rainbow,backgroundSize:'280% 100%',backgroundPosition:(100-((f+offset)%90)/90*100)+'% 50%'}}/>;}
  return <div style={{...card,padding:32}}>
    <div style={{display:'flex',alignItems:'center',gap:18,marginBottom:25}}>{bone(62,'62px')}<div style={{flex:1}}>{bone(26,'60%',4)}<div style={{height:8}}/>{bone(16,'38%',8)}</div></div>
    {bone(185,'100%',10)}<div style={{height:23}}/>{bone(32,'76%',15)}<div style={{height:13}}/>{bone(22,'44%',20)}
    <div style={{height:2,background:soft,margin:'24px 0 16px'}}/><div style={{fontSize:27}}>{f<148?'Reading shop page…':f<182?'Finding product details…':'Building private preview…'}</div>
  </div>;
}
function Shop({published,f}:{published:boolean;f:number}){
  return <div style={card}><div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'20px 28px',background:published?ink:accent,color:published?cream:ink}}>
    <b style={{fontSize:31}}>Ah Bakes</b><span style={{fontSize:21,background:published?'#ffffff1d':'#fff9',borderRadius:32,padding:'7px 14px'}}>{published?'●  Published':'Private preview'}</span></div>
    <div style={{position:'relative',height:published?222:163,overflow:'hidden'}}><Img src={photo} style={{width:'100%',height:'100%',objectFit:'cover',objectPosition:'50% 53%',transform:'scale('+(1+.035*progress(f,335,447))+')'}}/><span style={{position:'absolute',right:10,bottom:8,background:cream,color:ink,fontSize:17,padding:'4px 8px',borderRadius:4}}>Product illustration</span></div>
    <div style={{padding:'20px 28px 26px'}}><div style={{fontSize:23,color:'#50645E'}}>Puchong · Made to order</div><div style={{...type,fontSize:54,margin:'9px 0 10px'}}>Matcha Cookies</div><div style={{fontSize:31,marginBottom:20}}><b>RM28.00</b> per box of 10</div>
    <Action pressed={!published && f>311}>{published?'Request order':'Confirm & publish'}</Action></div>
  </div>;
}
export function StorefrontImport(){
  const f=useCurrentFrame();
  const i=f>=335?3:f>=215?2:f>=105?1:0;
  const enter=progress(f,stages[i].at,stages[i].at+12);
  const exit=i<3?progress(f,stages[i+1].at-7,stages[i+1].at):0;
  const notes = [
    'Paste the link from your Instagram bio or Linktree page.',
    'WakilKu looks for product names, pack sizes and prices.',
    'Check your price and pack size. Publish when they’re right.',
    'Buyers can see the price and request an order.',
  ];
  return <AbsoluteFill style={{background:paper,fontFamily:'Arial, sans-serif',color:ink,fontSize:32}}>
    <div style={{position:'absolute',left:108,top:72,right:108,display:'flex',justifyContent:'space-between',alignItems:'center',borderBottom:'2px solid '+soft,paddingBottom:32}}>
      <Img src={staticFile('brand/logo.svg')} style={{width:253}}/>
      <span style={{fontSize:30,color:'#50645E'}}>Storefront onboarding</span>
    </div>
    <section style={{position:'absolute',left:110,top:248,width:685}}>
      <div style={{fontSize:30,fontWeight:650,marginBottom:22}}>{stages[i].label}</div>
      <div style={{...type,fontSize:108,minHeight:224}}>{stages[i].title}</div>
      <p style={{fontSize:39,lineHeight:1.28,color:'#50645E',maxWidth:640,marginTop:24}}>{notes[i]}</p>
    </section>
    <div style={{position:'absolute',left:892,top:210,width:890,height:640,display:'flex',alignItems:'center',justifyContent:'center'}}>
      <div style={{width:765,opacity:(i===0?1:enter)*(1-exit),transform:'translateY('+((i===0?0:(1-enter)*16)-exit*9)+'px)'}}>
        {i===0?<Source f={f}/>:i===1?<Skeleton f={f}/>:<Shop published={i===3} f={f}/>}
      </div>
    </div>
    <div style={{position:'absolute',left:108,bottom:101,right:108,display:'flex',gap:18}}>
      {stages.map((s,j)=><div key={s.label} style={{flex:1}}>
        <div style={{height:4,background:soft}}><div style={{background:ink,height:4,width:(j<i?100:j===i?Math.max(5,progress(f,s.at,stages[j+1]?.at??449)*100):0)+'%'}}/></div>
        <div style={{fontSize:25,color:j===i?ink:'#50645E',fontWeight:j===i?700:450,marginTop:13}}>{s.label}</div>
      </div>)}
    </div>
    <div style={{position:'absolute',bottom:0,left:0,right:0,height:40,backgroundColor:ink,backgroundImage:'url('+staticFile('brand/botanical-repeat.svg')+')',backgroundSize:'110px 66px'}}/>
  </AbsoluteFill>;
}
