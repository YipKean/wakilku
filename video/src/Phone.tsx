import React from 'react';
import {SocialInbox} from './SocialInbox';
import {SocialIcon} from './SocialIcon';

export const ink = '#102c22';
export const milk = '#fff3cf';
export const lime = '#d8fc63';
export const red = '#f1462d';

export function Chili({color = red}: {color?: string}) {
  return <svg viewBox="0 0 100 100" width="100%" height="100%" fill="none">
    <path d="M77 28c7-12 4-17 11-21" stroke="currentColor" strokeWidth="8" strokeLinecap="round"/>
    <path d="M83 29C62 9 58 46 46 59 34 74 15 78 5 78c24 15 52 6 67-10 12-14 18-31 11-39Z" fill={color}/>
    <path d="M69 38c-5 13-12 24-21 32" stroke="#fff0c8" strokeWidth="3.5" strokeLinecap="round" opacity=".8"/>
  </svg>;
}

export function Wave({t, active = false}: {t:number; active?:boolean}) {
  return <div style={{display:'flex',alignItems:'center',height:72,gap:5}}>
    {Array.from({length:25},(_,i) => <i key={i} style={{width:5,borderRadius:8,background:'currentColor',
      height:9+47*Math.abs(Math.sin(i*.51)*Math.cos(i*.78+(active?t*10:0)))}}/>)}
  </div>;
}

function Line({children, mine=false}: {children:React.ReactNode;mine?:boolean}) {
  return <div style={{background:mine?lime:'#fffaf0',color:ink,padding:'18px 20px',fontSize:26,letterSpacing:-.7,lineHeight:1.14,
    borderRadius:mine?'20px 20px 4px 20px':'20px 20px 20px 4px',alignSelf:mine?'flex-end':'flex-start',
    maxWidth:267,marginTop:14,boxShadow:'0 2px 3px #102c2215'}}>{children}</div>;
}

export function Phone({t}: {t:number}) {
  const social = t < 4.3;
  const lock = t >= 17.45;
  const seller = t >= 4.3 && t < 12.85;
  const second = t >= 12.85 && t < 17.45;
  return <div style={{position:'relative',width:378,height:774,borderRadius:65,padding:9,boxSizing:'border-box',
    background:'linear-gradient(112deg,#e8ebe1 0%,#656c60 10%,#171c1b 19%,#cad1be 47%,#474f43 78%,#edf1e2 97%)',
    boxShadow:'inset 0 0 2px 2px #eef3e4, inset -4px -3px 4px #15241c, 5px 7px 0 #28392e, 12px 17px 16px #07120f42, 27px 42px 58px #07120f3b'}}>
    <div style={{position:'absolute',left:-3,top:157,height:62,width:5,background:'#657261',borderRadius:3}}/>
    <div style={{position:'absolute',inset:6,borderRadius:61,background:'#141a15',padding:9}}>
      <div style={{height:'100%',position:'relative',borderRadius:53,overflow:'hidden',background:lock?ink:'#eeecdf',color:lock?milk:ink,fontFamily:'Arial,sans-serif'}}>
        {social && <SocialInbox t={t}/>}
        {lock && <div style={{position:'absolute',left:-33,bottom:80,width:445,height:465,color:lime,transform:'rotate(-14deg)'}}><Chili color={lime}/></div>}
        <div style={{position:'absolute',left:21,right:21,top:18,display:'flex',justifyContent:'space-between',fontWeight:700,fontSize:16}}><span>9:41</span><span>▴ ▴ ▰</span></div>
        <div style={{position:'absolute',left:130,top:11,width:88,height:27,borderRadius:20,background:'#050905'}}/>
        {social ? null : lock ? <div style={{position:'absolute',top:89,textAlign:'center',width:'100%'}}>
          <div style={{fontSize:18}}>Subang Jaya</div><div style={{fontFamily:'Condensed',fontSize:119,lineHeight:1.03}}>9:41</div>

        </div> : <div style={{position:'absolute',inset:'66px 15px 58px',display:'flex',flexDirection:'column'}}>
          <div style={{display:'flex',alignItems:'center',gap:12,borderBottom:'1px solid #102c2230',paddingBottom:18,fontSize:25,fontWeight:700}}>
            <span style={{fontSize:29}}>‹</span><span style={{display:'grid',placeItems:'center',width:46,height:46,borderRadius:'50%',background:seller?red:ink,color:milk}}>W</span>
            <div>WakilKu<div style={{fontSize:14,color:'#547389',marginTop:2}}>Telegram · {seller?'seller bot':'shop bot'}</div></div><SocialIcon app="Telegram" size={26}/></div>
          <div style={{margin:'22px auto 4px',fontSize:14,color:'#626c61'}}>Today</div>
          {seller ? <>
            <Line>Kak, Subang hari apa?</Line>
            {t>=6.24 && <Line mine><Wave t={t} active={t<8.8}/><span style={{fontSize:15}}>Voice note · 0:02</span></Line>}
            {t>=9.2 && <Line>Subang · Sabtu sahaja</Line>}
            {t>=11.38 && <Line mine>Simpan ✓</Line>}
          </> : second ? <>
            {t>=13.1 && <Line mine>Friday delivery to Subang?</Line>}
            {t>=15.36 && <Line>For Subang? Saturdays only.</Line>}
          </> : <Line>Kak, Jumaat boleh hantar ke Subang?</Line>}
          <div style={{position:'absolute',bottom:0,left:0,right:0,border:'1px solid #102c222b',borderRadius:25,color:'#6a746a',fontSize:18,padding:'11px 17px'}}>Message</div>
        </div>}
        <div style={{position:'absolute',bottom:9,left:'32%',width:'36%',height:5,borderRadius:8,background:lock?milk:ink}}/>
      </div>
    </div>
    <div style={{pointerEvents:'none',position:'absolute',inset:4,borderRadius:61,background:'linear-gradient(118deg,#ffffff22 0%,transparent 27%,transparent 87%,#ffffff14)'}}/>
  </div>;
}
