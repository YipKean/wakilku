import type {ReactNode} from 'react';
import {AbsoluteFill, Audio, Img, staticFile, useCurrentFrame} from 'remotion';
import {Hand, PitchPhone, progress} from './PitchPhone';
import {SocialIcon} from './SocialIcon';

const ink = '#153F39';
const paper = '#FAF7EF';
const telegram = '#2782ac';
const question = 'Can I collect on Sunday?';
const answer = 'Sunday at 10 am works.';
const beats = [
  {at:0, lines:['A buyer asks','about pickup.'], note:'Ah Bakes gets the question in Telegram.'},
  {at:125, lines:['Reply with','a time.'], note:'The seller replies to the original message.'},
  {at:307, lines:['Back to','the buyer.'], note:'The answer arrives in the chat where they asked.'},
];

function Bubble({f,at,mine=false,children}:{f:number;at:number;mine?:boolean;children:ReactNode}) {
  if(f<at)return null;
  const show=progress(f,at,at+9);
  return <div style={{alignSelf:mine?'flex-end':'flex-start',maxWidth:302,borderRadius:mine?'17px 17px 4px 17px':'17px 17px 17px 4px',background:mine?'#d9f7c6':'#fff',padding:'11px 14px 8px',boxShadow:'0 1px 2px #26433128',color:'#182b25',fontSize:19,lineHeight:1.25,opacity:show,transform:'translateY('+(1-show)*12+'px)'}}>
    {children}<span style={{display:'block',textAlign:'right',fontSize:11,color:mine?'#467453':'#697c73',marginTop:5}}>9:41 {mine?'✓✓':''}</span>
  </div>;
}

function Quote({title,children}:{title:string;children:ReactNode}) {
  return <div style={{borderLeft:'3px solid '+telegram,padding:'4px 9px',background:'#2683a912',borderRadius:4,fontSize:14,lineHeight:1.25,marginBottom:8}}>
    <b style={{display:'block',color:'#216581'}}>{title}</b>{children}
  </div>;
}

function Messenger({f}:{f:number}){
  const buyer=f>=307;
  const drafting=f>=125 && f<222;
  const typed=answer.slice(0,Math.floor(progress(f,139,197)*answer.length));
  const slide=buyer?progress(f,307,320):1;
  return <div style={{position:'relative',height:665,background:'#e8efdf',overflow:'hidden',fontFamily:'Arial,sans-serif',color:'#1f352f'}}>
    <div style={{height:66,boxSizing:'border-box',background:'#fff',display:'flex',alignItems:'center',gap:10,padding:'0 14px',boxShadow:'0 1px 2px #224d3820'}}>
      <span style={{color:telegram,fontSize:32}}>‹</span><SocialIcon app="Telegram" size={38}/>
      <div><b style={{fontSize:19}}>WakilKu {buyer?'Buyer':'Seller'}</b><div style={{fontSize:13,color:'#687b77'}}>bot</div></div>
    </div>
    <div style={{position:'absolute',inset:'66px 0 0',backgroundImage:'radial-gradient(#7097812d 1px,transparent 1px)',backgroundSize:'15px 15px'}}/>
    <div style={{position:'absolute',inset:'87px 13px auto',display:'flex',flexDirection:'column',gap:10,opacity:slide,transform:'translateX('+(1-slide)*32+'px)'}}>
      <span style={{alignSelf:'center',background:'#718b708c',borderRadius:16,color:'#fff',fontSize:13,padding:'4px 11px'}}>Today</span>
      {buyer?<><Bubble f={f} at={307} mine>/pickup {question}</Bubble>
        <Bubble f={f} at={328}><Quote title="You">/pickup {question}</Quote><strong>Ah Bakes · Matcha Cookies</strong><div style={{margin:'11px 0'}}>Your pickup question: {question}</div><strong>Seller’s answer: {answer}</strong></Bubble>
      </>:<>
        <Bubble f={f} at={6}><strong>Pickup question about Matcha Cookies</strong><p style={{margin:'12px 0'}}>{question}</p><span style={{fontSize:16}}>Reply to this message to send your answer to the buyer.</span></Bubble>
        <Bubble f={f} at={222} mine><Quote title="WakilKu Seller">{question}</Quote>{answer}</Bubble>
        <Bubble f={f} at={251}>Answer saved for the buyer’s original Telegram chat.</Bubble>
      </>}
    </div>
    <div style={{position:'absolute',bottom:8,left:8,right:8,display:'flex',alignItems:'flex-end',gap:6}}>
      <div style={{flex:1,background:'white',borderRadius:19,padding:'9px 13px',minHeight:44,boxSizing:'border-box',display:'grid',alignContent:'center'}}>
        {drafting&&<Quote title="Reply to WakilKu Seller">{question}</Quote>}
        <div style={{fontSize:17,color:drafting&&typed?'#17382d':'#71827a'}}>{drafting&&typed?typed:'Message'}</div>
      </div>
      <div style={{height:44,width:44,display:'grid',placeItems:'center',borderRadius:'50%',background:telegram}}>
        <svg width="25" height="25" viewBox="0 0 24 24" fill="white"><path d="M2 3l20 9-20 9 3-8 11-1-11-1z"/></svg>
      </div>
    </div>
    {drafting&&<Hand x={327} y={633} start={198} click={217} f={f}/>}
  </div>;
}

export function TelegramSeller(){
  const f=useCurrentFrame();
  const beat=beats.filter(item=>item.at<=f).at(-1)!;
  const buyer=f>=307;
  return <AbsoluteFill style={{background:buyer?'#FFE7B3':paper,color:ink,fontFamily:'Arial,sans-serif',overflow:'hidden'}}>
    <Audio src={staticFile('phone-score.wav')} volume={frame=>.25*(1-progress(frame,426,449))}/>
    <div style={{position:'absolute',left:895,top:-275,width:1050,height:1510,background:buyer?'#efcc8b':'#e1e8d9',borderRadius:'48%',transform:'rotate('+(17+f*.018)+'deg)'}}/>
    <div style={{position:'absolute',inset:0,backgroundImage:'url('+staticFile('paper-noise.png')+')',opacity:.06,mixBlendMode:'multiply'}}/>
    <Img src={staticFile('brand/logo.svg')} style={{position:'absolute',width:235,left:112,top:80}}/>
    <div style={{position:'absolute',left:112,top:312,width:870}}>
      <div style={{fontSize:24,fontWeight:600,marginBottom:20,color:'#50645e'}}>Telegram · {buyer?'Buyer chat':'Seller chat'}</div>
      {beat.lines.map((line,i)=><div key={line} style={{overflow:'hidden',height:141}}><div style={{font:'normal 126px/1.09 Georgia,serif',letterSpacing:'-.065em',transform:'translateY('+(1-progress(f,beat.at+i*2,beat.at+14+i*2))*123+'px)'}}>{line}</div></div>)}
      <p style={{fontSize:33,lineHeight:1.3,color:'#425d53',maxWidth:790,opacity:progress(f,beat.at,beat.at+15)}}>{beat.note}</p>
    </div>
    <PitchPhone f={f} closeUp={false}><Messenger f={f}/></PitchPhone>
    <div style={{position:'absolute',bottom:0,width:'100%',height:21,backgroundColor:ink,backgroundImage:'url('+staticFile('brand/botanical-repeat.svg')+')',backgroundSize:'100px 60px'}}/>
  </AbsoluteFill>;
}
