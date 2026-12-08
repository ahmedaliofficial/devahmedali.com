import { useId } from 'react'

/** The same five stations remain legible before WebGL loads or if it is unavailable. */
export default function ArchitectureFallback() {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 1200 850" fill="none" aria-hidden="true" style={{ width: '100%', height: '100%', display: 'block' }}>
      <defs>
        <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#f0f3ff" />
          <stop offset=".28" stopColor="#7c899c" />
          <stop offset=".48" stopColor="#dce3f3" />
          <stop offset="1" stopColor="#343d50" />
        </linearGradient>
        <linearGradient id={`${id}-graphite`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#4d576a" />
          <stop offset=".3" stopColor="#262e3d" />
          <stop offset="1" stopColor="#11151e" />
        </linearGradient>
        <linearGradient id={`${id}-screen`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#202e55" />
          <stop offset="1" stopColor="#0b101c" />
        </linearGradient>
        <radialGradient id={`${id}-light`}>
          <stop stopColor="#6777bc" stopOpacity=".2" />
          <stop offset="1" stopColor="#10131b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="600" cy="420" rx="570" ry="390" fill={`url(#${id}-light)`} />
      <ellipse cx="610" cy="680" rx="425" ry="85" fill="#05070c" opacity=".55" />
      <path d="M130 430Q115 411 139 399L542 176Q572 159 607 174L1080 384Q1106 397 1087 421L690 716Q666 736 631 721L148 457Q132 449 130 430Z" fill={`url(#${id}-graphite)`} stroke="#535e73" strokeWidth="2" />
      <path d="M130 430L130 458Q132 476 151 485L632 747Q664 762 691 742L1087 447Q1101 436 1098 409L1087 421L690 716Q666 736 631 721L148 457Q132 449 130 430Z" fill="#0d111b" stroke="#31394b" strokeWidth="2" />
      <path d="M300 491C225 427 250 321 387 291S591 231 659 277S906 306 906 442S929 560 793 601" stroke="#59667e" strokeWidth="14" strokeLinecap="round" />
      <path d="M300 487C225 423 250 317 387 287S591 227 659 273S906 302 906 438S929 556 793 597" stroke="#8fafff" strokeWidth="4" strokeLinecap="round" />
      <g transform="translate(272 424)">
        <path d="M-105-90Q-107-102-94-100L86-75Q97-73 100-59L115 65L-87 37Z" fill={`url(#${id}-metal)`} />
        <path d="M-91-87L82-63L96 49L-76 25Z" fill={`url(#${id}-screen)`} />
        <path d="M-65-63L56-46M-61-44L19-33M-58-25L60-9" stroke="#9ea9c2" strokeWidth="6" strokeLinecap="round" />
        <path d="M-54-4L-12 2" stroke="#8faaff" strokeWidth="9" strokeLinecap="round" />
        <path d="M-87 37L115 65L164 94Q166 103 153 106L-32 77L-94 48Z" fill={`url(#${id}-metal)`} />
        <path d="M-64 45L98 68L128 85L-30 62Z" fill="#3e485e" />
        <path d="M8 72L59 80L72 88L21 81Z" fill="#adb7c9" />
      </g>
      <g transform="translate(419 255)">
        <ellipse cy="61" rx="74" ry="27" fill="#111722" stroke="#7b8aa5" strokeWidth="3" />
        <path d="M-23 29L-19 59Q0 70 20 59L24 29" fill={`url(#${id}-metal)`} />
        <ellipse rx="61" ry="79" transform="rotate(-16)" fill="#090e18" stroke={`url(#${id}-metal)`} strokeWidth="24" />
        <ellipse rx="43" ry="59" transform="rotate(-16)" stroke="#8ca7ff" strokeWidth="3" />
        <path d="M-16 4L-4 14L23-16" stroke="#c7d7ff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g transform="translate(650 268)">
        {[0, -27, -54].map((y) => (
          <g key={y} transform={`translate(0 ${y})`}>
            <path d="M-59-14V15C-59 40 59 40 59 15V-14" fill={`url(#${id}-metal)`} stroke="#374259" strokeWidth="2" />
            <ellipse cy="-14" rx="59" ry="22" fill={`url(#${id}-graphite)`} stroke="#b9c7e0" strokeWidth="3" />
            <path d="M-47 12Q0 30 47 12" stroke="#8da8ff" strokeWidth="3" />
          </g>
        ))}
      </g>
      <g transform="translate(883 393)">
        {[
          [-58, 16],
          [2, -37],
          [47, 45],
        ].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path d="M-42-26L0-48L43-26L43 27L0 50L-42 27Z" fill={`url(#${id}-metal)`} stroke="#3b4760" strokeWidth="2" />
            <path d="M-42-26L0-3L43-26M0-3V50" stroke="#8391a9" strokeWidth="2" />
            <path d="M-21-26L0-37L22-26L0-14Z" fill={i === 1 ? '#a5bbff' : '#253450'} />
            <path d="M-28 4L-12 13M-28 16L-12 25" stroke="#687fae" strokeWidth="4" strokeLinecap="round" />
          </g>
        ))}
      </g>
      <g transform="translate(765 546)">
        <path d="M-105-78Q-110-94-93-95L103-69Q115-67 117-51L122 67Q123 81 109 79L-92 51Q-102 49-103 36Z" fill={`url(#${id}-metal)`} />
        <path d="M-90-78L100-53L105 58L-88 32Z" fill={`url(#${id}-screen)`} />
        <path d="M-69-56L2-47" stroke="#dbe3f7" strokeWidth="6" strokeLinecap="round" />
        <path d="M-63 11L-64-12M-31 15V-24M1 20V-11M33 24V-34M65 29V-17" stroke="#829eff" strokeWidth="16" strokeLinecap="round" />
        <path d="M-11 62L-8 96L38 103L35 69" fill={`url(#${id}-metal)`} />
        <path d="M-49 101L32 113L80 100L0 90Z" fill={`url(#${id}-graphite)`} stroke="#72829d" strokeWidth="2" />
      </g>
      {[
        [300, 490],
        [521, 260],
        [798, 301],
        [901, 515],
      ].map(([x, y], index) => (
        <circle key={index} cx={x} cy={y} r="7" fill="#d8e5ff" stroke="#708fff" strokeWidth="4" />
      ))}
    </svg>
  )
}
