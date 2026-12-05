import {TelegramSeller} from './TelegramSeller';
import {StorefrontImport} from "./StorefrontImport";
import {ShopFlow} from './ShopFlow';
import {Composition} from 'remotion';
import {Film} from './Film';
import {PhoneFilm} from './PhoneFilm';
import {ThreeStops} from './ThreeStops';

export const Root = () => <>
  <Composition id="WakilKu-TelegramSeller" component={TelegramSeller} durationInFrames={450} fps={30} width={1920} height={1080}/>
  <Composition id="WakilKu-StorefrontImport" component={StorefrontImport} durationInFrames={450} fps={30} width={1920} height={1080}/>
  <Composition id="WakilKu-ShopFlow" component={ShopFlow} durationInFrames={1200} fps={30} width={1920} height={1080}/>
  <Composition id="WakilKu-ThreeStops" component={ThreeStops} durationInFrames={1080} fps={30} width={1920} height={1080}/>
  <Composition id="WakilKu-Phone" component={PhoneFilm} durationInFrames={660} fps={30} width={1920} height={1080}/>
  <Composition id="WakilKu" component={Film} durationInFrames={1800} fps={30} width={1920} height={1080}/>
</>;
