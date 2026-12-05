import type {ReactNode} from 'react';
import {Easing, interpolate} from 'remotion';

const ink='#153F39', paper='#FAF7EF', gold='#C99554';
export const progress = (f:number, a:number, b:number) => interpolate(f,[a,b],[0,1],{
  easing:Easing.bezier(.23,.74,.25,1),extrapolateLeft:'clamp',extrapolateRight:'clamp',
});

export function Hand({x,y,start,click,f}:{x:number;y:number;start:number;click:number;f:number}) {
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

export function PitchPhone({f,children,closeUp=true}:{f:number;children:ReactNode;closeUp?:boolean}) {
  const intro=progress(f,0,27),imp=progress(f,67,99)-progress(f,130,161);
  const final=closeUp ? progress(f,367,431) : 0;
  const rotate=-4+(1-intro)*7+imp*5+final*4;
  const zoom=1.28+(1-intro)*.10+imp*.05+final*.22;
  return <div style={{position:'absolute',left:1066+(1-intro)*135-final*20,top:58+(1-intro)*50-final*140,width:384,padding:10,borderRadius:48,boxSizing:'border-box',transformOrigin:'50% 50%',transform:'translate(72px,85px) scale('+zoom+') rotate('+rotate+'deg)',background:'linear-gradient(112deg,#e6e9dd,#535f5a 14%,#222a27 28%,#c7cec3 65%,#4b544f 85%,#e2e6db)',boxShadow:'3px 3px 0 #5f6961, 15px 24px 45px #142e2636'}}>
    <div style={{position:'absolute',left:-3,top:125,width:5,height:62,borderRadius:3,background:'#707c73'}}/>
    <div style={{background:paper,border:'2px solid #18221c',borderRadius:37,overflow:'hidden'}}>
      <div style={{position:'relative',height:32,background:paper,font:'bold 12px Arial',color:ink,display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0 22px'}}>
        <span>9:41</span><span style={{position:'absolute',left:'39%',top:6,width:'22%',height:16,background:'#15211d',borderRadius:14}}/><span>▴ ▴ ▰</span>
      </div>
      {children}
      <div style={{background:paper,height:15,display:'grid',placeItems:'center'}}><i style={{display:'block',width:94,height:4,borderRadius:4,background:ink}}/></div>
    </div>
  </div>;
}
