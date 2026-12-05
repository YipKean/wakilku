import type {CSSProperties} from 'react';
import {AbsoluteFill, Audio, Easing, Img, interpolate, random, staticFile, useCurrentFrame} from 'remotion';

const ink = '#153F39', paper = '#FAF7EF', gold = '#C99554';
const rainbow = ['#F99FA8','#FFD789','#AFDC98','#8FD9D4','#A6BAF1','#D0ACDF'];
const frameWidth = 360;
const asset = (name:string) => staticFile('onboarding/' + name + '.webp');
const progress = (f:number, a:number, b:number) => interpolate(f,[a,b],[0,1],{
  easing:Easing.bezier(.23,.74,.25,1),extrapolateLeft:'clamp',extrapolateRight:'clamp',
});
const captions = [
  {at:0, text:['Bring your','shop link.'], note:'From your Instagram bio or Linktree.'},
  {at:78, text:['Import your','storefront.'], note:'WakilKu reads the product details.'},
  {at:149, text:['Check the','details.'], note:'RM28.00 per box of 10. Still private.'},
  {at:253, text:['You’re','published.'], note:'Your listing is ready for buyers.'},
  {at:359, text:['Continue in','ChatGPT.'], note:'Copy the shop details and open a chat.'},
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

function Importing({f}:{f:number}) {
  const gradient='linear-gradient(105deg,'+[...rainbow,...rainbow].join(',')+')';
  const bar=(width:string,height:number,offset:number):CSSProperties=>({
    width,height,borderRadius:8,backgroundImage:gradient,backgroundSize:'300% 100%',
    backgroundPosition:(105-(f-78)*1.55-offset)+'% 50%',
  });
  return <div style={{position:'absolute',top:110,left:16,right:16,padding:18,background:'#FFFDF8',border:'1px solid #C6D0C6',borderRadius:12,boxShadow:'0 0 0 50px '+paper,clipPath:'inset(-6px -15px -370px -15px)'}}>
    <b style={{fontFamily:'Georgia',fontSize:23}}>Reading your shop page</b>
    <div style={{...bar('100%',95,0),margin:'17px 0'}}/><div style={bar('72%',14,12)}/><div style={{...bar('45%',13,23),marginTop:10}}/>
  </div>;
}

function Confetti({f}:{f:number}) {
  const elapsed=(f-253)/30;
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

function PhoneScreen({f}:{f:number}) {
  const reviewScroll=325*progress(f,203,226);
  const shot=f<149?'source':f<194?'private':f<253?'review':f<287?'success':f<382?'buyer':f<414?'chat':'copied';
  const scroll=shot==='review'?reviewScroll:0;
  const ratio=frameWidth/390;
  return <div style={{position:'relative',height:665,overflow:'hidden',background:paper}}>
    <Img src={asset(shot)} style={{display:'block',width:'100%',transform:'translateY(-'+scroll+'px)'}}/>
    {f>=78 && f<149 && <Importing f={f}/>}
    {f>=31 && f<78 && <div style={{position:'absolute',left:43,top:276,font:'16px Arial',color:ink,opacity:progress(f,30,35)}}>https://linktr.ee/…</div>}
    {f<38 && <Hand f={f} x={86} y={285} start={14} click={30}/>}
    {f>=38 && f<78 && <Hand f={f} x={94} y={351} start={45} click={74}/>}
    {shot==='review' && <Hand f={f} x={185} y={739-scroll} start={226} click={248}/>}
    {shot==='success' && <Hand f={f} x={110} y={220} start={268} click={284}/>}
    {shot==='buyer' && <Hand f={f} x={86} y={299*ratio} start={357} click={379}/>}
    {shot==='chat' && <Hand f={f} x={113*ratio} y={448*ratio} start={393} click={412}/>}
    {shot==='copied' && <Hand f={f} x={106*ratio} y={498*ratio} start={420} click={445}/>}
  </div>;
}

function Device({f}:{f:number}) {
  const intro=progress(f,0,27),imp=progress(f,67,99)-progress(f,130,161);
  const final=progress(f,367,431);
  const rotate=-4+(1-intro)*7+imp*5+final*4;
  const zoom=1.28+(1-intro)*.10+imp*.05+final*.22;
  return <div style={{position:'absolute',left:1066+(1-intro)*135-final*20,top:58+(1-intro)*50-final*140,width:384,padding:10,borderRadius:48,boxSizing:'border-box',transformOrigin:'50% 50%',transform:'translate(72px,85px) scale('+zoom+') rotate('+rotate+'deg)',background:'linear-gradient(112deg,#e6e9dd,#535f5a 14%,#222a27 28%,#c7cec3 65%,#4b544f 85%,#e2e6db)',boxShadow:'3px 3px 0 #5f6961, 15px 24px 45px #142e2636'}}>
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

export function StorefrontImport() {
  const f=useCurrentFrame();
  const stage=captions.filter(s=>s.at<=f).at(-1)!;
  const enter=progress(f,stage.at,stage.at+13);
  const published=f>=253 && f<359;
  const pulse=progress(f,244,259)-progress(f,259,281);
  return <AbsoluteFill style={{background:published?'#FFE7B3':paper,color:ink,overflow:'hidden',fontFamily:'Arial, sans-serif'}}>
    <Audio src={staticFile('phone-score.wav')} volume={v=>.25*(1-progress(v,426,449))}/>
    <div style={{position:'absolute',left:895,top:-275,width:1050,height:1510,background:published?'#efcc8b':'#ebeadc',borderRadius:'48%',transform:'rotate('+(17+f*.018)+'deg) scale('+(1+pulse*.11)+')'}}/>
    <div style={{position:'absolute',inset:0,backgroundImage:'url('+staticFile('paper-noise.png')+')',opacity:.06,mixBlendMode:'multiply'}}/>
    <Img src={staticFile('brand/logo.svg')} style={{position:'absolute',width:235,left:112,top:80}}/>
    <div style={{position:'absolute',left:112,top:332,width:860}}>
      {stage.text.map((line,i)=><div key={stage.at+'-'+line} style={{overflow:'hidden',height:145}}>
        <div style={{font:'normal 130px/1.07 Georgia,serif',letterSpacing:'-.065em',transform:'translateY('+(1-progress(f,stage.at+i*2,stage.at+14+i*2))*122+'px)'}}>{line}</div>
      </div>)}
      <div style={{marginTop:36,fontSize:33,color:'#425d53',opacity:enter,transform:'translateX('+(1-enter)*19+'px)'}}>{stage.note}</div>
    </div>
    <Device f={f}/><Confetti f={f}/>
    <div style={{position:'absolute',bottom:0,width:'100%',height:21,backgroundColor:ink,backgroundImage:'url('+staticFile('brand/botanical-repeat.svg')+')',backgroundSize:'100px 60px'}}/>
  </AbsoluteFill>;
}
