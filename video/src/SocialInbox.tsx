import {interpolate} from 'remotion';
import {Parcel} from './Parcel';
import {SocialIcon} from './SocialIcon';

function InstagramReply() {
  return <div style={{height:'100%',background:'#fff',color:'#171717',padding:'58px 19px 30px',boxSizing:'border-box'}}>
    <div style={{display:'flex',alignItems:'center',gap:12,borderBottom:'1px solid #eee',paddingBottom:16}}>
      <span style={{fontSize:34}}>‹</span><SocialIcon app="Instagram" size={33}/><b style={{fontSize:23}}>Instagram</b>
    </div>
    <div style={{fontSize:16,color:'#737373',margin:'30px 0 12px'}}>Aina replied to your story</div>
    <div style={{width:155,height:206,borderRadius:20,background:'#eb572f',padding:16,color:'#112e22',overflow:'hidden',boxSizing:'border-box'}}>
      <span style={{fontFamily:'Condensed',fontSize:28}}>SAMBAL SITI</span>
      <div style={{height:130,transform:'rotate(12deg)'}}><Parcel/></div>
    </div>
    <div style={{marginTop:12,background:'#f0f0f0',padding:'16px 22px',borderRadius:24,width:'fit-content',fontSize:25}}>Kak, ada stok?</div>
    <div style={{position:'absolute',bottom:44,left:15,right:15,border:'1px solid #ddd',borderRadius:34,padding:'11px 16px',color:'#777'}}>◎　Message…</div>
  </div>;
}

function WhatsAppQuestion() {
  return <div style={{height:'100%',backgroundColor:'#efe8dc',backgroundImage:'radial-gradient(#cbbda35c 1px, transparent 2px)',backgroundSize:'13px 13px',color:'#17251f'}}>
    <div style={{background:'#f7fbf7',padding:'58px 16px 15px',display:'flex',gap:10,alignItems:'center',boxShadow:'0 1px 2px #071b111c'}}>
      <span style={{fontSize:28,color:'#087c57'}}>‹</span><span style={{background:'#bddfce',color:'#215a42',borderRadius:'50%',padding:'9px 14px',fontWeight:700}}>H</span>
      <div style={{flex:1}}><b style={{fontSize:22}}>Hana</b><div style={{fontSize:14,color:'#607567'}}>online</div></div><SocialIcon app="WhatsApp" size={30}/>
    </div>
    <div style={{margin:'23px auto',width:'fit-content',borderRadius:10,padding:'6px 12px',background:'#fff9ed',fontSize:13}}>Today</div>
    <div style={{marginLeft:12,padding:'14px 15px 8px',background:'white',borderRadius:'2px 17px 17px 17px',width:232,fontSize:24,lineHeight:1.15,boxShadow:'0 2px 3px #0001'}}>Kak, Jumaat boleh hantar ke Subang?<div style={{textAlign:'right',fontSize:13,color:'#77877c'}}>9:41</div></div>
    <div style={{position:'absolute',bottom:40,left:12,right:12,display:'flex',alignItems:'center',gap:8}}><div style={{flex:1,background:'white',borderRadius:30,padding:'13px 17px',color:'#65786b'}}>☺　Message</div><div style={{borderRadius:'50%',background:'#188762',color:'white',padding:12}}>🎙</div></div>
  </div>;
}

export function SocialInbox({t}:{t:number}) {
  const reveal=interpolate(t,[1.67,1.93],[100,0],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
  return <div style={{position:'absolute',inset:0,overflow:'hidden'}}>
    <InstagramReply/>
    {t>=1.67 && <div style={{position:'absolute',inset:0,transform:`translateX(${reveal}%)`}}><WhatsAppQuestion/></div>}
  </div>;
}
