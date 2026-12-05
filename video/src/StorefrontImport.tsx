import type {CSSProperties, ReactNode} from 'react';
import {AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';

const ink = '#143f36', cream = '#fffdf5', lime = '#d4f188', soft = '#d9e2d4';
const photo = staticFile('three-stops/matcha.webp');
const card: CSSProperties = {background:cream, borderRadius:40, overflow:'hidden', boxShadow:'0 18px 45px #25433322'};
const progress = (f:number, a:number, b:number) => interpolate(f,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.bezier(.22,.8,.28,1)});
const stages = [
  {at:0, label:'Source', title:'Start with a shop link.'},
  {at:105, label:'Import', title:'Import your storefront.'},
  {at:215, label:'Review', title:'Review your shop.'},
  {at:335, label:'Listing', title:'Your listing is live.'},
];
const type: CSSProperties = {fontFamily:'Georgia, serif',fontWeight:500,letterSpacing:'-.065em',lineHeight:1.02};
function Action({children, pressed=false}:{children:ReactNode; pressed?:boolean}) {
  return <div style={{background:pressed?'#30745c':ink,color:'white',borderRadius:18,padding:'22px 26px',fontWeight:690,textAlign:'center',transform:'scale('+(pressed ? 0.97 : 1)+')'}}>{children}</div>;
}
function Source({f}:{f:number}){
  const link='linktr.ee/ahbakes';
  return <div style={{...card,padding:30}}>
    <div style={{borderRadius:24,background:'#d8e9c1',textAlign:'center',padding:'28px 28px 22px'}}>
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
  return <div style={card}><div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'20px 28px',background:published?ink:'#e3efd2',color:published?cream:ink}}>
    <b style={{fontSize:31}}>Ah Bakes</b><span style={{fontSize:21,background:published?'#ffffff1d':'#fff9',borderRadius:32,padding:'7px 14px'}}>{published?'●  Published':'Private preview'}</span></div>
    <div style={{height:published?222:163,overflow:'hidden'}}><Img src={photo} style={{width:'100%',height:'100%',objectFit:'cover',objectPosition:'50% 53%',transform:'scale('+(1+.035*progress(f,335,447))+')'}}/></div>
    <div style={{padding:'20px 28px 26px'}}><div style={{fontSize:23,color:'#4b665c'}}>Puchong · Made to order</div><div style={{...type,fontSize:54,margin:'9px 0 10px'}}>Matcha Cookies</div><div style={{fontSize:31,marginBottom:20}}><b>RM28.00</b> / box of 10</div>
    <Action pressed={!published && f>311}>{published?'Request order':'Confirm & publish'}</Action></div>
  </div>;
}
export function StorefrontImport(){
  const f=useCurrentFrame();
  const i=f>=335?3:f>=215?2:f>=105?1:0;
  const enter=progress(f,stages[i].at,stages[i].at+12);
  const exit=i<3?progress(f,stages[i+1].at-7,stages[i+1].at):0;
  return <AbsoluteFill style={{background:'#f0f1de',fontFamily:'Arial, sans-serif',color:ink,padding:'54px 48px',fontSize:30}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
      <div style={{fontSize:38,fontWeight:800,letterSpacing:'-.06em'}}>WakilKu<span style={{color:'#689c6a'}}>.</span></div>
      <div style={{fontSize:21,letterSpacing:2,textTransform:'uppercase'}}>Seller onboarding</div>
    </div>
    <div style={{display:'flex',gap:10,marginTop:40}}>{stages.map((s,j)=><div key={s.label} style={{flex:1}}>
      <div style={{height:5,background:'#c6d3c4',borderRadius:5,overflow:'hidden'}}><div style={{background:ink,height:5,width:(j<i?100:j===i?Math.max(7,progress(f,s.at,stages[j+1]?.at??449)*100):0)+'%'}}/></div>
      <div style={{fontSize:20,fontWeight:j===i?750:450,marginTop:9}}>{s.label}</div></div>)}</div>
    <div style={{margin:'29px 0 23px',minHeight:152,display:'flex',alignItems:'flex-end'}}><div style={{...type,fontSize:87,maxWidth:590}}>{stages[i].title}</div></div>
    <div style={{opacity:(i===0?1:enter)*(1-exit),transform:'translateY('+((i===0?0:(1-enter)*16)-exit*9)+'px)'}}>
      {i===0?<Source f={f}/>:i===1?<Skeleton f={f}/>:<Shop published={i===3} f={f}/>}
    </div>
    <div style={{position:'absolute',bottom:33,left:48,right:48,borderTop:'2px solid #c1cec0',paddingTop:18,display:'flex',alignItems:'center',gap:14,fontSize:23}}><span style={{height:14,width:14,background:i===3?'#287954':lime,border:'1px solid #679269',borderRadius:'50%'}}/>{['Seller adds a link','WakilKu reads the source','Only the seller sees this draft','Customers can now request an order'][i]}</div>
  </AbsoluteFill>;
}
