import type {ReactNode} from 'react';
import {AbsoluteFill, Audio, Easing, Img, interpolate, random, staticFile, useCurrentFrame} from 'remotion';

const ink = '#153F39', paper = '#FAF7EF', gold = '#C99554';
const rainbow = ['#F99FA8','#FFD789','#AFDC98','#8FD9D4','#A6BAF1','#D0ACDF'];
const progress = (f:number, a:number, b:number) => interpolate(f,[a,b],[0,1],{
  easing:Easing.bezier(.23,.74,.25,1),extrapolateLeft:'clamp',extrapolateRight:'clamp',
});

const captions = [
  {at:0, text:['Tell your','seller agent.'], note:'Send the item, price and pack size in Telegram.'},
  {at:98, text:['Review the','draft.'], note:'One box. Ten cookies. RM28.'},
  {at:202, text:['Ready to','publish?'], note:'Send /publish to review the listing for Ah Bakes.'},
  {at:347, text:['Your listing','is live.'], note:'Buyers can now see your matcha cookies.'},
];
function Hand({x,y,start,click,f}:{x:number;y:number;start:number;click:number;f:number}) {
  if(f<start)return null;
  const travel=progress(f,start,click-4);
  const press=progress(f,click-3,click)-progress(f,click,click+6);
  const ring=progress(f,click,click+14);
  return <div style={{position:'absolute',left:x,top:y,opacity:travel,transform:'translate('+((1-travel)*66)+'px,'+((1-travel)*63)+'px)',zIndex:3}}>
    {f>=click && f<click+14 && <div style={{position:'absolute',width:42,height:42,margin:-21,border:'2px solid '+gold,borderRadius:'50%',opacity:1-ring,transform:'scale('+(0.35+ring*1.25)+')'}}/>}
    <svg width="42" height="51" viewBox="0 0 42 51" style={{position:'absolute',left:-13,top:-3,filter:'drop-shadow(0 2px 2px #102b244a)',transformOrigin:'13px 3px',transform:'rotate(-12deg) scale('+(1-.14*press)+')'}}>
      <path d="M11 25V6c0-5 7-5 7 0v12-3c0-4 6-5 7-1v4-2c1-4 6-4 7 0v4c1-3 6-3 7 2v10c0 6-2 9-5 13H17c-2-5-6-8-10-14l-4-6c-2-4 2-7 5-4l3 4Z" fill="#fff" stroke="#162f2b" strokeWidth="2.4" strokeLinejoin="round"/>
    </svg>
  </div>;
}

function Confetti({f}:{f:number}) {
  const elapsed=(f-347)/30;
  if(elapsed<0 || elapsed>1.65)return null;
  return <div style={{position:'absolute',inset:0,pointerEvents:'none'}}>
    {Array.from({length:78},(_,i)=>{
      const side=i%2?1:-1, age=Math.max(0,elapsed-random('delay'+i)*.12);
      const x=1250+side*(235+(100+random('speed'+i)*420)*age);
      const y=540+random('start'+i)*115-(460+random('rise'+i)*490)*age+430*age*age;
      return <i key={i} style={{position:'absolute',left:x,top:y,width:8+random('w'+i)*10,height:6+random('h'+i)*8,borderRadius:i%4===0?'50%':2,background:rainbow[i%6],opacity:1-progress(elapsed,1.1,1.65),transform:'rotate('+(i*29+age*250)+'deg) scaleX('+(.3+.7*Math.abs(Math.cos(i+age*5)))+')'}}/>;
    })}
  </div>;
}

const green = '#d5efcd', blue = '#236c87';
const sellerMessage = 'Matcha cookies RM28 per box of 10';

function Bubble({f, at, y, seller, children}:{
  f:number; at:number; y:number; seller?:boolean; children:ReactNode;
}) {
  if (f < at) return null;
  const enter = progress(f, at, at + 9);
  return <div style={{position:'absolute',top:y,left:seller?'auto':12,right:seller?12:'auto',
    maxWidth:282, padding:'12px 15px',font:'20px/1.24 Arial',color:'#183a35',
    background:seller?green:'#fffefa',borderRadius:seller?'17px 17px 4px 17px':'17px 17px 17px 4px',
    boxShadow:'0 2px 3px #1d40351a',opacity:enter,transform:'translateY('+((1-enter)*12)+'px)'}}>{children}</div>;
}

function Action({label, tapped}:{label:string;tapped:boolean}) {
  return <div style={{marginTop:10,borderRadius:9,textAlign:'center',padding:'10px 6px',font:'bold 17px Arial',
    background:tapped?'#cde5db':'#e0edf0',color:blue}}>{tapped?'✓ ':''}{label}</div>;
}

function PhoneScreen({f}:{f:number}) {
  const scroll = 180*progress(f,210,230) + 105*progress(f,335,352);
  const composing = f<47 ? sellerMessage.slice(0,Math.floor(progress(f,4,40)*sellerMessage.length)) :
    f>=202 && f<226 ? '/publish'.slice(0,Math.floor(progress(f,202,218)*8)) : '';
  return <div style={{position:'relative',height:665,overflow:'hidden',background:'#e5ebe0'}}>
    <div style={{height:65,background:ink,color:'white',display:'flex',alignItems:'center',gap:12,padding:'0 15px'}}>
      <span style={{fontSize:30}}>‹</span><b style={{background:'#ffe7b3',color:ink,borderRadius:22,padding:'10px',font:'bold 18px Georgia'}}>AB</b>
      <div><b style={{fontSize:19}}>Ah Bakes</b><div style={{fontSize:13,color:'#c7ddd5'}}>Telegram · seller agent</div></div>
    </div>
    <div style={{position:'absolute',top:65,bottom:52,width:'100%',overflow:'hidden',
      backgroundImage:'radial-gradient(#52755c19 1px,transparent 1.5px)',backgroundSize:'15px 15px'}}>
      <div style={{position:'relative',transform:'translateY('+(-scroll)+'px)'}}>
        <div style={{position:'absolute',top:14,width:'100%',textAlign:'center',font:'bold 12px Arial',color:'#506a5c'}}>Today</div>
        <Bubble f={f} at={0} y={44}><b>What are you selling?</b></Bubble>
        <Bubble f={f} at={47} y={107} seller>{sellerMessage}</Bubble>
        <Bubble f={f} at={91} y={198}><small style={{color:blue}}>Private draft</small><br/><b>Matcha Cookies</b><br/>RM28.00 per box of 10
          <Action label="Confirm draft" tapped={f>=171}/></Bubble>
        <Bubble f={f} at={175} y={345}>Draft confirmed. Still private.</Bubble>
        <Bubble f={f} at={226} y={414} seller>/publish</Bubble>
        <Bubble f={f} at={244} y={477}><small style={{color:blue}}>Ah Bakes</small><br/><b>Publish Matcha Cookies?</b><br/>RM28.00 per box of 10
          <Action label="Publish this listing" tapped={f>=339}/></Bubble>
        {f>=347 && <Bubble f={f} at={347} y={630}><div style={{display:'flex',alignItems:'center',gap:10}}>
          <Img src={staticFile('three-stops/matcha.webp')} style={{width:72,height:78,borderRadius:8,objectFit:'cover'}}/>
          <div><small style={{color:'#386640'}}>✓ Published</small><br/><b>Matcha Cookies</b><br/><small>Ah Bakes · RM28.00</small></div></div></Bubble>}
        {f<175 && <Hand f={f} x={145} y={295} start={148} click={171}/>}
        {f>=244 && f<347 && <Hand f={f} x={155} y={577} start={308} click={339}/>}
      </div>
    </div>
    <div style={{position:'absolute',bottom:0,width:'100%',height:52,display:'flex',alignItems:'center',gap:8,padding:'0 10px',boxSizing:'border-box',background:'#f6f8f3'}}>
      <div style={{flex:1,padding:'7px 12px',minHeight:20,borderRadius:17,color:composing?ink:'#6b7972',background:'white',fontSize:16}}>{composing||'Message'}</div>
      <div style={{width:32,height:32,borderRadius:20,display:'grid',placeItems:'center',background:blue,color:'white'}}>➤</div>
    </div>
  </div>;
}

function Device({f}:{f:number}) {
  const intro=progress(f,0,27),imp=progress(f,67,99)-progress(f,130,161);
  const final=progress(f,367,431);
  const rotate=-4+(1-intro)*7+imp*5+final*4;
  const zoom=1.28+(1-intro)*.10+imp*.05+final*.035;
  return <div style={{position:'absolute',left:1066+(1-intro)*135-final*20,top:58+(1-intro)*50-final*28,width:384,padding:10,borderRadius:48,boxSizing:'border-box',transformOrigin:'50% 50%',transform:'translate(72px,85px) scale('+zoom+') rotate('+rotate+'deg)',background:'linear-gradient(112deg,#e6e9dd,#535f5a 14%,#222a27 28%,#c7cec3 65%,#4b544f 85%,#e2e6db)',boxShadow:'3px 3px 0 #5f6961, 15px 24px 45px #142e2636'}}>
    <div style={{position:'absolute',left:-3,top:125,width:5,height:62,borderRadius:3,background:'#707c73'}}/>
    <div style={{background:paper,border:'2px solid #18221c',borderRadius:37,overflow:'hidden'}}>
      <div style={{position:'relative',height:32,background:paper,font:'bold 12px Arial',color:ink,display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0 22px'}}>
        <span>9:41</span><span style={{position:'absolute',left:'39%',top:6,width:'22%',height:16,background:'#15211d',borderRadius:14}}/><span>▴ ▴ ▰</span>
      </div>
      <PhoneScreen f={f}/>
      <div style={{background:paper,height:15,display:'grid',placeItems:'center'}}><i style={{display:'block',width:94,height:4,borderRadius:4,background:ink}}/></div>
    </div>
  </div>;
}

export function TelegramPublish() {
  const f=useCurrentFrame();
  const stage=captions.filter(s=>s.at<=f).at(-1)!;
  const enter=progress(f,stage.at,stage.at+13);
  const published=f>=347;
  const pulse=progress(f,339,354)-progress(f,354,376);
  return <AbsoluteFill style={{background:published?'#FFE7B3':paper,color:ink,overflow:'hidden',fontFamily:'Arial, sans-serif'}}>
    <Audio src={staticFile('phone-score.wav')} volume={v=>.25*(1-progress(v,426,449))}/>
    <div style={{position:'absolute',left:895,top:-275,width:1050,height:1510,background:published?'#efcc8b':'#ebeadc',borderRadius:'48%',transform:'rotate('+(17+f*.018)+'deg) scale('+(1+pulse*.11)+')'}}/>
    <div style={{position:'absolute',inset:0,backgroundImage:'url('+staticFile('paper-noise.png')+')',opacity:.06,mixBlendMode:'multiply'}}/>
    <Img src={new URL('../../assets/brand/logo.svg', import.meta.url).href} style={{position:'absolute',width:235,left:112,top:80}}/>
    <div style={{position:'absolute',left:112,top:332,width:860}}>
      {stage.text.map((line,i)=><div key={stage.at+'-'+line} style={{overflow:'hidden',height:145}}>
        <div style={{font:'normal 130px/1.07 Georgia,serif',letterSpacing:'-.065em',transform:'translateY('+(1-progress(f,stage.at+i*2,stage.at+14+i*2))*122+'px)'}}>{line}</div>
      </div>)}
      <div style={{marginTop:36,fontSize:33,color:'#425d53',opacity:enter,transform:'translateX('+(1-enter)*19+'px)'}}>{stage.note}</div>
    </div>
    <Device f={f}/><Confetti f={f}/>
    <div style={{position:'absolute',bottom:0,width:'100%',height:21,backgroundColor:ink,backgroundImage:'url('+new URL('../../packages/ui/assets/botanical-repeat.svg', import.meta.url).href+')',backgroundSize:'100px 60px'}}/>
  </AbsoluteFill>;
}
