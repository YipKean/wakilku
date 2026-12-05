import {useId} from 'react';

const ink = '#263e32';
const kraft = '#d8ad75';

// A small tile of paper fibres is cheaper to move with the parcel than a live noise filter.
const fibres = Array.from({length: 97}, (_, i) => ({
  x: (i * 137 + i * i * 13) % 89,
  y: (i * 59 + i * i * 11) % 73,
  length: 0.8 + ((i * 7) % 12) / 6,
}));

const barcode = '101101100010110101011000101101000111010011010111001011001010111101';

export function Parcel() {
  const id = useId().replace(/:/g, '');
  const ref = (name: string) => `url(#${id}-${name})`;

  return (
    <svg width="100%" height="100%" viewBox="0 0 550 361" role="img"
      aria-label="Kak Siti’s sambal parcel, packed and sealed">
      <defs>
        <linearGradient id={id + '-lid'} x1="0" x2=".85" y1="0" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#efd1a1"/><stop offset=".48" stopColor={kraft}/><stop offset="1" stopColor="#bc905e"/>
        </linearGradient>
        <linearGradient id={id + '-front'} x2="0" y2="1">
          <stop stopColor="#c39864"/><stop offset=".3" stopColor="#b68b57"/><stop offset="1" stopColor="#986e43"/>
        </linearGradient>
        <linearGradient id={id + '-tape'} x2="1" y2=".05">
          <stop stopColor="#cf5940"/><stop offset=".05" stopColor="#f27a59"/>
          <stop offset=".54" stopColor="#ee7252"/><stop offset=".92" stopColor="#ec6d4d"/><stop offset="1" stopColor="#d95f43"/>
        </linearGradient>
        <pattern id={id + '-grain'} patternUnits="userSpaceOnUse" width="89" height="73">
          {fibres.map(({x, y, length}, i) => <path key={i} d={`M${x} ${y}l${length} ${i % 2 ? -.7 : .4}`}
            stroke={i % 3 === 0 ? '#fff4d1' : '#654926'} strokeOpacity={i % 3 === 0 ? '.47' : '.26'} strokeWidth=".7"/>)}
        </pattern>
        <pattern id={id + '-chevrons'} patternUnits="userSpaceOnUse" width="52" height="46">
          <path d="m-5 8 18 11-18 11m20-22 18 11-18 11m20-22 18 11-18 11"
            fill="none" stroke="#a73a27" strokeWidth="3.6" opacity=".62"/>
        </pattern>
      </defs>

      <g transform="matrix(1 -.027 .20 .89 17 26)" strokeLinejoin="round">
        <path d="M2 2 1 309-10 353-10 46Z" fill="#91673f" stroke="#775331" strokeWidth="2"/>
        <path d="M1 309 464 309 453 353-10 353Z" fill={ref('front')} stroke="#7e5b37" strokeWidth="2"/>
        <path d="m463 309-11 41-460 1" fill="none" stroke="#d9b890" opacity=".5" />
        <rect x="1" y="1" width="463" height="309" rx="3" fill={ref('lid')} stroke="#a17749" strokeWidth="2"/>
        <rect x="3" y="3" width="459" height="305" rx="2" fill={ref('grain')}/>
        <path d="M2 2h460M3 2v306M2 310h460" stroke="#fff0c6" strokeWidth="3" opacity=".62" fill="none"/>
        <path d="M3 29h339m56 0h64M2 275h340m56 0h65" stroke="#946a41" strokeOpacity=".57" fill="none"/>
        <path d="M3 31h339m56 0h64M2 277h340m56 0h65" stroke="#fde3b1" strokeOpacity=".55" fill="none"/>
        <path d="M3 30 25 4m414 1 22 25m-20 275 21-29M2 275l24 31" stroke="#8d6841" opacity=".45" fill="none"/>
        <path d="M1 151h9q9 0 9 8t-9 8H1m463-16h-9q-9 0-9 8t9 8h9" stroke="#8e693e" fill="none"/>

        <g transform="translate(46 61) rotate(-3 141 84)" fill={ink}>
          <rect width="265" height="172" rx="8" stroke={ink} strokeWidth="3" fill="none"/>
          <rect x="6" y="6" width="253" height="160" rx="4" stroke={ink} strokeWidth=".9" fill="none"/>
          <g transform="translate(20 18)">
            <path d="M3 26c15 22 39 9 46-9-12 13-25 13-36 6-5-4-8-4-10 3Z" />
            <path d="M45 19c4-6 4-11 1-14" stroke={ink} strokeWidth="4" fill="none" strokeLinecap="round"/>
          </g>
          <text x="79" y="44" fontFamily="Arial, sans-serif" fontSize="15" fontWeight="700" letterSpacing="2.8">DAPUR SITI</text>
          <path d="M20 57h225" stroke={ink}/>
          <text x="17" y="108" fontFamily="Georgia, serif" fontStyle="italic" fontWeight="bold" fontSize="61" letterSpacing="-4">Sambal</text>
          <text x="19" y="150" fontFamily="Arial, sans-serif" fontSize="39" fontWeight="900" letterSpacing="6">BILIS</text>
        </g>

        <path d="M344 1h56v309h-56Z" fill={ref('tape')}/>
        <path d="M344 2h56v307h-56Z" fill={ref('chevrons')}/>
        <path d="m344 310 56-.3-10 38-5-2-5 2-5-2-5 2-5-2-5 2-5-2-5 2-5-2-5 2-6-2Z" fill="#bc533c"/>
        <path d="M344 2v308m56-309v309" fill="none" stroke="#813e28" opacity=".45"/>
        <path d="M347 3v305m0 1h50" fill="none" stroke="#ffab7e" strokeWidth="2" opacity=".7"/>

        <g transform="translate(26 318) skewX(-13)">
          <rect width="117" height="27" rx="2" fill="#e5d3a9"/>
          {Array.from(barcode, (bit, index) => bit === '1' &&
            <rect key={index} x={6 + index * 1.57} y="3" width="1.65" height="20" fill={ink}/>)}
        </g>
        <path d="M411 333h24m-5-4 5 4-5 4" stroke="#5c482e" strokeWidth="2" fill="none" />
      </g>
    </svg>
  );
}
