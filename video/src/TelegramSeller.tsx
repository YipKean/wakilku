import {AbsoluteFill, Audio, Img, staticFile, useCurrentFrame} from 'remotion';
import {Hand, PitchPhone, progress} from './PitchPhone';
import {SocialIcon} from './SocialIcon';
import capture from './seller-enquiry.json';

const ink = '#153F39';
const blue = '#2782ac';
const beats = [
  {at: 0, lines: ['Ask about', 'pickup.'], role: 'Buyer · ChatGPT', note: 'Matcha Crinkle Cookies from Ah Bakes.'},
  {at: 125, lines: ['Open the', 'seller inbox.'], role: 'Seller · Telegram', note: 'Send /enquiries in the private seller chat.'},
  {at: 249, lines: ['Read the', 'receipt.'], role: 'Seller · Telegram', note: 'The enquiry is open. The pickup time still needs an answer.'},
];

function SellerChat({frame}: {frame: number}) {
  const sent = frame >= 238;
  const typed = capture.command.slice(0, Math.floor(progress(frame, 150, 204) * capture.command.length));
  const reveal = progress(frame, 249, 260);
  return <div style={{position:'relative',height:665,background:'#e8efdf',overflow:'hidden',fontFamily:'Arial,sans-serif',color:'#1f352f'}}>
    <div style={{height:66,background:'#fff',display:'flex',alignItems:'center',gap:10,padding:'0 14px'}}>
      <span style={{color:blue,fontSize:32}}>‹</span><SocialIcon app="Telegram" size={38}/>
      <div><b style={{fontSize:19}}>WakilKu Seller</b><div style={{fontSize:13,color:'#687b77'}}>bot</div></div>
    </div>
    <div style={{position:'absolute',inset:'66px 0 0',backgroundImage:'radial-gradient(#7097812d 1px,transparent 1px)',backgroundSize:'15px 15px'}}/>
    <div style={{position:'absolute',inset:'auto 13px 73px',display:'flex',flexDirection:'column',gap:9}}>
      {sent && <div style={{alignSelf:'flex-end',background:'#d9f7c6',borderRadius:'16px 16px 4px 16px',padding:'10px 14px',fontSize:21}}>{capture.command}</div>}
      {frame >= 249 && <div style={{alignSelf:'flex-start',maxWidth:290,background:'#fff',padding:'13px 15px',borderRadius:'16px 16px 16px 4px',fontSize:20,lineHeight:1.32,whiteSpace:'pre-wrap',overflowWrap:'anywhere',opacity:reveal,transform:'translateY('+(1-reveal)*10+'px)'}}>{capture.telegramText}</div>}
    </div>
    <div style={{position:'absolute',bottom:10,left:8,right:8,display:'flex',gap:6,alignItems:'center'}}>
      <div style={{flex:1,borderRadius:22,padding:'12px 16px',background:'#fff',fontSize:18,color:typed && !sent?ink:'#71827a'}}>{sent || !typed ? 'Message' : typed}</div>
      <div style={{height:44,width:44,display:'grid',placeItems:'center',borderRadius:'50%',background:blue}}>
        <svg width="25" height="25" viewBox="0 0 24 24" fill="white"><path d="M2 3l20 9-20 9 3-8 11-1-11-1z"/></svg>
      </div>
    </div>
    {frame < 247 && <Hand x={327} y={633} start={208} click={237} f={frame}/>}
  </div>;
}

export function TelegramSeller() {
  const frame = useCurrentFrame();
  const beat = beats.filter(item => item.at <= frame).at(-1)!;
  const phone = frame >= 125;
  return <AbsoluteFill style={{background:'#FAF7EF',color:ink,fontFamily:'Arial,sans-serif',overflow:'hidden'}}>
    <Audio src={staticFile('phone-score.wav')} volume={f=>.25*(1-progress(f,426,449))}/>
    <div style={{position:'absolute',left:895,top:-275,width:1050,height:1510,background:phone?'#e1e8d9':'#f2dfba',borderRadius:'48%',transform:'rotate('+(17+frame*.018)+'deg)'}}/>
    <div style={{position:'absolute',inset:0,backgroundImage:'url('+staticFile('paper-noise.png')+')',opacity:.06,mixBlendMode:'multiply'}}/>
    <Img src={staticFile('brand/logo.svg')} style={{position:'absolute',width:235,left:112,top:80}}/>
    <div style={{position:'absolute',left:112,top:312,width:845}}>
      <div style={{fontSize:24,fontWeight:600,marginBottom:20,color:'#50645e'}}>{beat.role}</div>
      {beat.lines.map((line,i)=><div key={line} style={{overflow:'hidden',height:140}}><div style={{font:'normal 126px/1.09 Georgia,serif',letterSpacing:'-.065em',transform:'translateY('+(1-progress(frame,beat.at+i*2,beat.at+14+i*2))*123+'px)'}}>{line}</div></div>)}
      <p style={{fontSize:33,lineHeight:1.3,color:'#425d53',maxWidth:765,opacity:progress(frame,beat.at,beat.at+15)}}>{beat.note}</p>
    </div>
    {phone ? <PitchPhone f={frame-125} closeUp={false}><SellerChat frame={frame}/></PitchPhone> :
      <div style={{position:'absolute',left:910,top:365,width:885,padding:26,background:'white',borderRadius:24,boxShadow:'0 24px 60px #153f3924',transform:'translateY('+(1-progress(frame,0,22))*22+'px)'}}>
        <Img src={staticFile('buyer-pickup-receipt.png')} style={{display:'block',width:'100%'}}/>
      </div>}
    <div style={{position:'absolute',bottom:0,width:'100%',height:21,backgroundColor:ink,backgroundImage:'url('+staticFile('brand/botanical-repeat.svg')+')',backgroundSize:'100px 60px'}}/>
  </AbsoluteFill>;
}
