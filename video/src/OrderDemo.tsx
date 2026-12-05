import {AbsoluteFill,Audio,Sequence,staticFile,useCurrentFrame,useVideoConfig} from 'remotion';
import {Bakery} from './motion/Bakery';
import {Buyer} from './motion/Buyer';
import {Counter,Close} from './motion/Counter';

function Picture({shot}:{shot:'bake'|'publish'|'buy'|'orders'|'close'}){
  const {fps}=useVideoConfig(), t=useCurrentFrame()/fps;
  return <svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080" style={{display:'block'}}>
    {shot==='bake'?<Bakery t={t}/>:shot==='buy'?<Buyer t={t}/>:shot==='close'?<Close t={t}/>:<Counter t={t} checking={shot==='orders'}/>}
  </svg>;
}
export function OrderDemo(){
  return <AbsoluteFill style={{background:'#245443'}}>
    <style>{`@font-face{font-family:Poster;src:url('${staticFile('type/ArchivoBlack.ttf')}')}`}</style>
    <Audio src={staticFile('order-demo/motion-mix.wav')}/>
    <Sequence durationInFrames={285}><Picture shot="bake"/></Sequence>
    <Sequence from={285} durationInFrames={150}><Picture shot="publish"/></Sequence>
    <Sequence from={435} durationInFrames={213}><Picture shot="buy"/></Sequence>
    <Sequence from={648} durationInFrames={142}><Picture shot="orders"/></Sequence>
    <Sequence from={790} durationInFrames={110}><Picture shot="close"/></Sequence>
    <AbsoluteFill style={{pointerEvents:'none',opacity:.065,mixBlendMode:'multiply',backgroundImage:`url('${staticFile('paper-noise.png')}')`,backgroundRepeat:'repeat',backgroundSize:'138px 138px'}}/>
  </AbsoluteFill>;
}
