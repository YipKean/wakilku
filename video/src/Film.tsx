import type {CSSProperties, ReactNode} from 'react';
import {AbsoluteFill, Easing, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';

const C = {paper:'#f3efdf', ink:'#172c29', orange:'#ed7046', lime:'#d4ed8a', white:'#fffdf5', muted:'#7e8c7e'};
const ease = Easing.bezier(0.16,1,0.3,1);
const tween = (frame:number, start:number, end:number, a:number, b:number) => interpolate(frame,[start,end],[a,b],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:ease});

function Enter({children,delay=0,style={}}:{children:ReactNode;delay?:number;style?:CSSProperties}) {
  const frame=useCurrentFrame(); const {fps}=useVideoConfig();
  const p=spring({frame:frame-delay,fps,config:{damping:22,stiffness:100}});
  return <div style={{...style,opacity:tween(frame,delay,delay+12,0,1),transform:`translateY(${(1-p)*65}px) scale(${0.95+p*0.05})`}}>{children}</div>;
}

function Frame({children,dark=false,step}:{children:ReactNode;dark?:boolean;step:string}) {
  const frame=useCurrentFrame();
  return <AbsoluteFill style={{background:dark?C.ink:C.paper,color:dark?C.paper:C.ink,fontFamily:'Arial, sans-serif',overflow:'hidden'}}>
    <div style={{position:'absolute',width:880,height:880,borderRadius:'50%',border:`1px solid ${dark?'#ffffff12':'#172c2910'}`,right:-240,top:-350,transform:`translateY(${Math.sin(frame/100)*18}px)`}}/>
    <div style={{position:'absolute',top:58,left:86,fontSize:22,letterSpacing:3,textTransform:'uppercase'}}>{step}</div>
    {children}
    <div style={{position:'absolute',bottom:38,left:86,right:86,display:'flex',justifyContent:'space-between',fontSize:18,opacity:0.65}}><span>WakilKu / motion study 01</span><span>Concept demonstration · fictional shop · no live transactions</span></div>
  </AbsoluteFill>;
}

function Jar({size=1,label='SAMBAL',color=C.orange}:{size?:number;label?:string;color?:string}) {
  return <svg width={220*size} height={300*size} viewBox="0 0 220 300" fill="none">
    <rect x="29" y="38" width="162" height="236" rx="43" fill={color} stroke={C.ink} strokeWidth="5"/>
    <rect x="23" y="20" width="174" height="42" rx="12" fill={C.ink}/>
    <path d="M48 93V143" stroke={C.white} strokeWidth="10" strokeLinecap="round" opacity=".4"/>
    <rect x="30" y="127" width="160" height="96" fill={C.paper}/>
    <text x="110" y="166" textAnchor="middle" fill={C.ink} fontSize="23" fontFamily="Arial" fontWeight="700">{label}</text>
    <text x="110" y="197" textAnchor="middle" fill={C.ink} fontSize="16" fontFamily="Arial">KAK SITI</text>
  </svg>;
}

function Bubble({children,tag,style={},accent=false}:{children:ReactNode;tag:string;style?:CSSProperties;accent?:boolean}) {
  return <div style={{background:accent?C.lime:C.white,color:C.ink,borderRadius:'28px 28px 28px 5px',padding:'27px 34px',boxShadow:'0 16px 0 #172c290b',...style}}>
    <div style={{fontSize:17,textTransform:'uppercase',letterSpacing:2,marginBottom:14,opacity:.55}}>{tag}</div>
    <div style={{fontSize:36,fontWeight:600,lineHeight:1.25}}>{children}</div>
  </div>;
}

function Problem(){
  const f=useCurrentFrame();
  return <Frame step="01 / The everyday problem">
    <Enter style={{position:'absolute',left:90,top:166}}><div style={{fontSize:105,fontWeight:800,letterSpacing:-6,lineHeight:1.03}}>One seller.<br/><span style={{color:C.orange}}>Everyone needs her.</span></div></Enter>
    <div style={{position:'absolute',left:180,bottom:170,display:'flex',gap:4,transform:`translateX(${tween(f,0,360,-30,30)}px)`}}><Jar size={1.1}/><Jar size={1.1}/><Jar size={1.1}/></div>
    <Enter delay={50} style={{position:'absolute',left:1080,top:160,width:650}}><Bubble tag="Customer · BM">Kak, tiga balang berapa?</Bubble></Enter>
    <Enter delay={110} style={{position:'absolute',left:1000,top:370,width:680}}><Bubble tag="Customer · English">Can you deliver on Friday?</Bubble></Enter>
    <Enter delay={170} style={{position:'absolute',left:1100,top:580,width:610}}><Bubble tag="Customer · 中文">还有货吗？</Bubble></Enter>
    <Enter delay={235} style={{position:'absolute',left:1100,top:805,fontSize:27}}>And the orders still need packing.</Enter>
  </Frame>;
}

function Listing(){
  const f=useCurrentFrame(); const confirmed=f>215;
  return <Frame dark step="02 / Tell it once">
    <Enter style={{position:'absolute',left:90,top:185,width:820}}><div style={{fontSize:100,fontWeight:800,lineHeight:1.03,letterSpacing:-5}}>Your business.<br/><span style={{color:C.lime}}>Your words.</span></div></Enter>
    <Enter delay={25} style={{position:'absolute',left:90,top:470,width:760}}><Bubble tag="Kak Siti · voice note" accent>“Sambal RM15 satu balang.<br/>Beli tiga, RM12 satu.”</Bubble></Enter>
    <div style={{position:'absolute',left:95,top:710,display:'flex',gap:9,alignItems:'center',height:65}}>{Array.from({length:35},(_,i)=><div key={i} style={{width:8,borderRadius:8,background:C.lime,height:12+Math.abs(Math.sin(f/9+i*.7))*45}}/>)}</div>
    <Enter delay={90} style={{position:'absolute',left:1120,top:145,width:610}}><div style={{background:C.paper,color:C.ink,borderRadius:35,padding:40}}>
      <div style={{display:'flex',gap:28,alignItems:'center'}}><Jar size={.65}/><div style={{fontSize:43,fontWeight:700}}>Sambal bilis<div style={{fontSize:22,fontWeight:400,marginTop:12}}>Kak Siti’s shop</div></div></div>
      <div style={{borderTop:'1px solid #172c2930',paddingTop:25,fontSize:31,lineHeight:1.9}}>1 jar <b style={{float:'right'}}>RM15</b><br/>3+ jars <b style={{float:'right'}}>RM12 each</b></div>
      <div style={{marginTop:30,padding:23,textAlign:'center',borderRadius:18,background:confirmed?C.lime:C.ink,color:confirmed?C.ink:C.paper,fontSize:27,fontWeight:700}}>{confirmed?'✓ Confirmed by seller':'Review → Confirm'}</div>
    </div></Enter>
  </Frame>;
}

function Buyer(){
  const f=useCurrentFrame();
  return <Frame step="03 / Handle the familiar questions">
    <Enter style={{position:'absolute',left:90,top:155,fontSize:100,fontWeight:800,letterSpacing:-5}}>Ask. Choose. Confirm.</Enter>
    <Enter delay={20} style={{position:'absolute',left:100,top:350,width:700}}><Bubble tag="Buyer">Nak tiga balang.</Bubble></Enter>
    <Enter delay={75} style={{position:'absolute',left:100,top:560,width:700}}><Bubble tag="WakilKu" accent>Three jars. RM36.<br/>Ready to confirm?</Bubble></Enter>
    <div style={{position:'absolute',right:160,top:335,display:'flex'}}><Enter delay={75}><Jar size={1.05}/></Enter><Enter delay={85}><Jar size={1.05}/></Enter><Enter delay={95}><Jar size={1.05}/></Enter></div>
    <Enter delay={120} style={{position:'absolute',right:170,top:690,width:650,textAlign:'center'}}><div style={{fontSize:88,fontWeight:800,letterSpacing:-4}}>3 × RM12 = RM36</div><div style={{fontSize:24,marginTop:16}}>The seller’s confirmed price.</div></Enter>
    <Enter delay={250} style={{position:'absolute',left:105,top:845,fontSize:26,color:C.ink}}>{f>250?'✓ Buyer confirms · payment pending':''}</Enter>
  </Frame>;
}

function Learn(){
  const f=useCurrentFrame();
  return <Frame dark step="04 / Ask when it matters">
    <Enter style={{position:'absolute',left:90,top:160,fontSize:98,fontWeight:800,letterSpacing:-5}}>A new question?<br/><span style={{color:C.lime}}>Ask the seller.</span></Enter>
    <Enter delay={20} style={{position:'absolute',left:1000,top:165,width:750}}><Bubble tag="Buyer">Subang, Friday delivery?</Bubble></Enter>
    <Enter delay={90} style={{position:'absolute',left:1000,top:390,width:750}}><Bubble tag="Kak Siti" accent>“Subang, Sabtu sahaja.”</Bubble></Enter>
    <Enter delay={160} style={{position:'absolute',left:100,top:540,width:750}}><div style={{fontSize:30,lineHeight:1.5,opacity:.8}}>She checks the rule.<br/>She decides what gets remembered.</div></Enter>
    <Enter delay={195} style={{position:'absolute',left:1000,top:635,width:750}}><div style={{border:'2px solid #d4ed8a',borderRadius:25,padding:32}}><div style={{fontSize:19,letterSpacing:3,color:C.lime}}>DELIVERY RULE</div><div style={{fontSize:45,fontWeight:700,marginTop:15}}>Subang → Saturday only</div><div style={{fontSize:25,marginTop:25,color:C.lime}}>{f>270?'✓ Seller confirmed · rule saved':'Review → Confirm rule'}</div></div></Enter>
  </Frame>;
}

function Reuse(){
  return <Frame step="05 / The next customer">
    <Enter style={{position:'absolute',left:90,top:160,fontSize:103,fontWeight:800,letterSpacing:-5,lineHeight:1.05}}>Same question.<br/><span style={{color:C.orange}}>One less interruption.</span></Enter>
    <Enter delay={20} style={{position:'absolute',left:1050,top:180,width:700}}><Bubble tag="Next customer">Can you deliver Friday?</Bubble></Enter>
    <Enter delay={75} style={{position:'absolute',left:1050,top:405,width:700}}><Bubble tag="WakilKu · confirmed shop rule" accent>For Subang, Saturday only.</Bubble></Enter>
    <Enter delay={120} style={{position:'absolute',left:1060,top:650,fontSize:27}}>Answered without asking Kak Siti again.</Enter>
    <Enter delay={30} style={{position:'absolute',left:150,top:510,display:'flex',gap:20}}><Jar size={.9}/><Jar size={.9}/><Jar size={.9}/></Enter>
    <Enter delay={140} style={{position:'absolute',left:155,top:845,fontSize:28}}>Back to packing.</Enter>
  </Frame>;
}

function Close(){
  return <Frame dark step="Your business, with a little help.">
    <Enter style={{position:'absolute',left:90,top:260,fontSize:220,fontWeight:800,letterSpacing:-14}}>wakilku<span style={{color:C.orange}}>.</span></Enter>
    <Enter delay={18} style={{position:'absolute',left:100,top:575,fontSize:58,color:C.lime,letterSpacing:-1}}>Your business. Your words. Your assistant.</Enter>
    <Enter delay={35} style={{position:'absolute',left:105,top:740,fontSize:28,opacity:.7}}>Designed for Malaysia’s everyday conversations.</Enter>
  </Frame>;
}

export function Film(){
  const {fps}=useVideoConfig();
  return <AbsoluteFill>
    <Sequence name="Problem — one seller, many questions" durationInFrames={12*fps}><Problem/></Sequence>
    <Sequence name="Listing — speak, review, confirm" from={12*fps} durationInFrames={10*fps}><Listing/></Sequence>
    <Sequence name="Buyer — familiar questions" from={22*fps} durationInFrames={12*fps}><Buyer/></Sequence>
    <Sequence name="Learning — seller confirms rule" from={34*fps} durationInFrames={13*fps}><Learn/></Sequence>
    <Sequence name="Reuse — back to packing" from={47*fps} durationInFrames={9*fps}><Reuse/></Sequence>
    <Sequence name="Close" from={56*fps} durationInFrames={4*fps}><Close/></Sequence>
  </AbsoluteFill>;
}
