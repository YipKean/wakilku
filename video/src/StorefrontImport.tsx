import {Hand, PitchPhone, progress} from './PitchPhone';
import type {CSSProperties} from 'react';
import {AbsoluteFill, Audio, Img, random, staticFile, useCurrentFrame} from 'remotion';

const ink = '#153F39', paper = '#FAF7EF';
const rainbow = ['#F99FA8','#FFD789','#AFDC98','#8FD9D4','#A6BAF1','#D0ACDF'];
const frameWidth = 360;
const asset = (name:string) => staticFile('onboarding/' + name + '.webp');
const captions = [
  {at:0, text:['Bring your','shop link.'], note:'From your Instagram bio or Linktree.'},
  {at:78, text:['Import your','storefront.'], note:'WakilKu reads the product details.'},
  {at:149, text:['Check the','details.'], note:'RM28.00 per box of 10. Still private.'},
  {at:253, text:['You’re','published.'], note:'Your listing is ready for buyers.'},
  {at:359, text:['Continue in','ChatGPT.'], note:''},
];

function Importing({f}:{f:number}) {
  const gradient='linear-gradient(105deg,'+[...rainbow,...rainbow].join(',')+')';
  const bar=(width:string,height:number,offset:number):CSSProperties=>({
    width,height,borderRadius:8,backgroundImage:gradient,backgroundSize:'300% 100%',
    backgroundPosition:(105-(f-78)*1.55-offset)+'% 50%',
  });
  return <div style={{position:'absolute',top:110,left:16,right:16,padding:18,background:'#FFFDF8',border:'1px solid #C6D0C6',borderRadius:12,}}>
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
  const shot=f<149?'source':f<194?'private':f<253?'review':f<287?'success':'buyer';
  const ratio=frameWidth/390;
  return <div style={{position:'relative',height:665,overflow:'hidden',background:paper}}>
    <div style={{overflow:'hidden',height:shot==='source'?(f<78?390:100):shot==='success'?283:665}}>
      <Img src={asset(shot)} style={{display:'block',width:'100%'}}/>
    </div>
    {f>=78 && f<149 && <Importing f={f}/>}
    {f>=31 && f<78 && <div style={{position:'absolute',left:43,top:276,font:'16px Arial',color:ink,opacity:progress(f,30,35)}}>https://linktr.ee/…</div>}
    {f<38 && <Hand f={f} x={86} y={285} start={14} click={30}/>}
    {f>=38 && f<78 && <Hand f={f} x={94} y={351} start={45} click={74}/>}
    {shot==='review' && <Hand f={f} x={185} y={633} start={226} click={248}/>}
    {shot==='success' && <Hand f={f} x={110} y={220} start={268} click={284}/>}
    {shot==='buyer' && <Hand f={f} x={106*ratio} y={311*ratio} start={391} click={444}/>}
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
    <PitchPhone f={f}><PhoneScreen f={f}/></PitchPhone><Confetti f={f}/>
    <div style={{position:'absolute',bottom:0,width:'100%',height:21,backgroundColor:ink,backgroundImage:'url('+staticFile('brand/botanical-repeat.svg')+')',backgroundSize:'100px 60px'}}/>
  </AbsoluteFill>;
}
