import { useId } from 'react'

const clients = [0, 1, 2, 3, 4, 5].map((i) => [70 + (i % 2) * 70, 280 + Math.floor(i / 2) * 110] as const)
const pods = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [400 + (i % 2) * 86, 250 + Math.floor(i / 2) * 82] as const)
const lanes = [300, 360, 420, 480]
const workers = [270, 350, 430, 510]

/** The same system, legible before WebGL loads or if it is unavailable. */
export default function ArchitectureFallback() {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 1200 850" fill="none" aria-hidden="true" style={{ width: '100%', height: '100%', display: 'block' }}>
      <defs>
        <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#e9eefb" />
          <stop offset=".45" stopColor="#8794aa" />
          <stop offset="1" stopColor="#3a4356" />
        </linearGradient>
        <linearGradient id={`${id}-graphite`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#3b4456" />
          <stop offset="1" stopColor="#151a24" />
        </linearGradient>
        <radialGradient id={`${id}-light`}>
          <stop stopColor="#6777bc" stopOpacity=".18" />
          <stop offset="1" stopColor="#10131b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="600" cy="430" rx="600" ry="400" fill={`url(#${id}-light)`} />

      {/* Request path: clients → load balancer → pods → partitions → workers */}
      <g stroke="#8ea2ff" strokeOpacity=".45" strokeWidth="2">
        {clients.map(([x, y], i) => (
          <path key={'c' + i} d={`M${x + 28} ${y}Q${(x + 270) / 2} ${y - 60} 270 410`} />
        ))}
        {pods.map(([x, y], i) => (
          <path key={'p' + i} d={`M300 410Q${(300 + x) / 2} ${y - 40} ${x - 28} ${y}`} />
        ))}
      </g>
      <g stroke="#b4a6ff" strokeOpacity=".45" strokeWidth="2">
        {pods.map(([x, y], i) => (
          <path key={'k' + i} d={`M${x + 28} ${y}Q${(x + 620) / 2} ${y - 30} 620 ${lanes[i % 4]}`} />
        ))}
        {lanes.map((y, i) => (
          <path key={'w' + i} d={`M820 ${y}Q850 ${(y + workers[i]) / 2 - 20} 880 ${workers[i]}`} />
        ))}
      </g>
      {/* Realtime path back to every client */}
      <path d="M1090 330C960 40 260 40 110 250" stroke="#7fdcff" strokeOpacity=".55" strokeWidth="2.5" strokeDasharray="6 8" />
      <path d="M1090 330C980 90 300 90 180 360" stroke="#7fdcff" strokeOpacity=".35" strokeWidth="2" strokeDasharray="6 8" />

      {clients.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <rect x="-30" y="-22" width="60" height="40" rx="6" fill={`url(#${id}-metal)`} />
          <rect x="-25" y="-17" width="50" height="30" rx="3" fill="#121b3a" />
        </g>
      ))}

      <g transform="translate(285 410)">
        <circle r="46" fill={`url(#${id}-graphite)`} stroke="#59667e" strokeWidth="2" />
        <circle r="30" stroke="#c6cfde" strokeWidth="6" />
        <circle r="10" fill="#6276ed" />
      </g>

      <rect x="350" y="200" width="186" height="360" rx="14" fill="#1b2130" stroke="#5a6cc0" strokeDasharray="8 6" />
      {pods.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <rect x="-30" y="-26" width="60" height="52" rx="9" fill={`url(#${id}-graphite)`} stroke="#6b7891" />
          <rect x="-20" y="4" width={12 + (i % 3) * 8} height="5" rx="2.5" fill="#8ea2ff" />
        </g>
      ))}

      <rect x="610" y="270" width="220" height="240" rx="14" fill={`url(#${id}-graphite)`} stroke="#535e73" />
      {lanes.map((y) => (
        <g key={y}>
          <rect x="628" y={y - 16} width="188" height="32" rx="6" fill="#0b101c" />
          {[0, 1, 2, 3, 4].map((k) => (
            <rect key={k} x={640 + k * 34} y={y - 9} width="22" height="18" rx="4" fill="#b4a6ff" opacity={0.45 + k * 0.1} />
          ))}
        </g>
      ))}

      {workers.map((y, i) => (
        <g key={i} transform={`translate(905 ${y})`}>
          <rect x="-26" y="-28" width="52" height="56" rx="9" fill={`url(#${id}-graphite)`} stroke="#6b7891" />
          <circle cy="-36" r="12" stroke="#6276ed" strokeWidth="4" />
        </g>
      ))}

      <g transform="translate(1090 360)">
        <circle r="44" fill={`url(#${id}-graphite)`} stroke="#59667e" strokeWidth="2" />
        <circle r="64" stroke="#7fdcff" strokeOpacity=".35" />
        <circle r="86" stroke="#7fdcff" strokeOpacity=".18" />
        <rect x="-10" y="-34" width="20" height="56" rx="10" fill={`url(#${id}-metal)`} />
      </g>

      {/* State tier */}
      <g stroke="#5fe0c8" strokeOpacity=".5" strokeWidth="2">
        <path d="M905 540Q820 640 760 700" />
        <path d="M720 715Q640 740 600 730" />
        <path d="M800 715Q880 740 920 730" />
      </g>
      <path d="M443 560Q440 640 420 690" stroke="#eef2ff" strokeOpacity=".45" strokeWidth="2" />
      {[
        [420, 720, '#e0605a'],
        [760, 715, '#3fbfa8'],
        [600, 745, '#3fbfa8'],
        [930, 745, '#3fbfa8'],
      ].map(([x, y, accent], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          {[0, -22].map((dy) => (
            <g key={dy} transform={`translate(0 ${dy})`}>
              <path d="M-40-8V10C-40 26 40 26 40 10V-8" fill={`url(#${id}-metal)`} />
              <ellipse cy="-8" rx="40" ry="14" fill={`url(#${id}-graphite)`} stroke={accent as string} strokeWidth="2" />
            </g>
          ))}
        </g>
      ))}
    </svg>
  )
}
