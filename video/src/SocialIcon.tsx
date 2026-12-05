import {useId} from 'react';

export type SocialApp = 'Instagram' | 'WhatsApp' | 'Telegram';

export function SocialIcon({app, size}: {app: SocialApp; size: number}) {
  const gradientId = useId().replace(/:/g, '');
  const fill = app === 'WhatsApp' ? '#20bd64' : app === 'Telegram' ? '#249bd7' : `url(#${gradientId})`;
  return (
    <svg aria-label={app} role="img" viewBox="0 0 40 40" width={size} height={size}
      style={{display: 'block', flexShrink: 0}}>
      {app === 'Instagram' && (
        <defs>
          <radialGradient id={gradientId} cx="17%" cy="99%" r="107%">
            <stop offset="0" stopColor="#ffdf74" />
            <stop offset=".32" stopColor="#ff9146" />
            <stop offset=".58" stopColor="#ee386a" />
            <stop offset=".84" stopColor="#bc309e" />
            <stop offset="1" stopColor="#714ad4" />
          </radialGradient>
        </defs>
      )}
      <rect width="40" height="40" rx="9.5" fill={fill} />
      {app === 'Instagram' && (
        <g fill="none" stroke="white" strokeWidth="2.65">
          <rect x="8.9" y="8.9" width="22.2" height="22.2" rx="6.3" />
          <circle cx="20" cy="20" r="5.45" />
          <circle cx="26.6" cy="13.5" r="1.65" stroke="none" fill="white" />
        </g>
      )}
      {app === 'WhatsApp' && (
        <>
          <path d="M9.5 26.7a12 12 0 1 1 4.2 4.1l-6 1.45 1.8-5.55Z"
            fill="none" stroke="white" strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M15.6 12.9c.5-.2 1.1 0 1.3.5l1.45 3.1c.18.36.12.72-.16 1.04l-1.05 1.25a11.5 11.5 0 0 0 4.49 4.1l1.15-1.42c.27-.32.68-.41 1.05-.25l3.04 1.42c.43.2.61.64.52 1.08-.43 2.11-2.12 3.18-4.2 2.69-5.01-1.17-9.3-5.3-10.15-9.7-.3-1.64.62-3.06 2.56-3.81Z" fill="white" />
        </>
      )}
      {app === 'Telegram' && (
        <>
          <path d="m7.35 18.8 23.44-9.03c.85-.33 1.44.2 1.24 1.14l-4.05 19.02c-.17.84-.86 1.12-1.56.61l-7.45-5.48-3.72 3.44.58-7.37-7.95-2c-.55-.14-.78-.17-.53-.33Z" fill="white" />
          <path d="m15.83 21.13 12.02-8.19-8.88 12.12-3.72 3.44Z" fill="#c9edff" />
        </>
      )}
    </svg>
  );
}
