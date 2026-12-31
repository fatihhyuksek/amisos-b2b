// Fotoğrafı olmayan grup ve ürünler için çizgi çizimler; vitrin için raf sahneleri. Hepsi dekoratiftir.
import type { ReactNode } from 'react'
import type { ArtKind } from './artKind'

const LINES: Record<ArtKind, ReactNode> = {
  mirror: (
    <>
      <ellipse cx="24" cy="21" rx="12" ry="15" />
      <ellipse cx="24" cy="21" rx="9" ry="12" />
      <path d="M19 18l5-6M20 25l8-10M24 36v5M17 42h14" />
    </>
  ),
  soap: (
    <>
      <path d="M15 21h18v19a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3zM20 21v-5h8v5M24 16V8M24 8h-8v3M15 28h18M15 36h18" />
    </>
  ),
  vase: (
    <>
      <path d="M19 19h10M20 19c0 5-7 8-7 15 0 5 4 9 8 9h6c4 0 8-4 8-9 0-7-7-10-7-15M14 31c5 3 15 3 20 0M24 19V6M24 13c-4 0-6-2-6-5 4 0 6 2 6 5zM24 11c4 0 6-2 6-5-4 0-6 2-6 5z" />
    </>
  ),
  candle: (
    <>
      <path d="M13 23h22v16a4 4 0 0 1-4 4H17a4 4 0 0 1-4-4zM24 23v-5M24 18c-4 0-4-4-4-5 0-3 4-4 4-8 3 3 4 5 4 8 0 3-1 5-4 5zM18 30h12v7H18z" />
    </>
  ),
  utensils: (
    <>
      <path d="M13 25h22l-2 18H15zM14 32h20M19 25V13M19 13c-3 0-4-2-4-4 0-3 2-5 4-5s4 2 4 5c0 2-1 4-4 4zM28 25V14M25 5h6v9h-6zM28 5v9M33 25l3-12" />
    </>
  ),
  jar: (
    <>
      <path d="M15 7h18v6H15zM17 13c0 3-4 3-4 8v18a4 4 0 0 0 4 4h14a4 4 0 0 0 4-4V21c0-5-4-5-4-8M13 28c4-3 7 3 11 0s7 3 11 0M19 35h.01M24 38h.01M29 35h.01M24 33h.01" />
    </>
  ),
  cup: (
    <>
      <path d="M11 17h22v9c0 7-4 11-11 11s-11-4-11-11zM33 20h3a4 4 0 0 1 0 9h-4M7 42h30M17 12c-2-2 2-4 0-6M23 12c-2-2 2-4 0-6M29 12c-2-2 2-4 0-6" />
    </>
  ),
  flower: (
    <>
      <circle cx="24" cy="14" r="3.5" />
      <path d="M24 10.5c-3-6 3-6 0 0M27.3 12.800c5-4 7 2 0 1.5M26 17c5 4 0 7-2 .5M22 17c-5 4 0 7 2 .5M20.7 12.800c-5-4-7 2 0 1.5M24 20v12M24 27c-6 0-8-3-8-6 5 0 8 2 8 6zM24 29c5 0 7-3 7-5-4 0-7 1-7 5zM16 32h16l-2 11H18z" />
    </>
  ),
  shelf: (
    <>
      <path d="M11 5v38M37 5v38M11 12h26M11 25h26M11 38h26M16 25v-8h7v8M28 25V15h5v10M15 38v-7h9v7M29 38v-5h5v5M18 12V7h5v5" />
    </>
  ),
  box: (
    <>
      <path d="M8 16l16-8 16 8v18l-16 8-16-8zM8 16l16 8 16-8M24 24v18M16 12l16 8v6" />
    </>
  ),
}

export function LineArt({ kind, className = '' }: { kind: ArtKind; className?: string }) {
  return (
    <svg className={`ui-lineart ${className}`} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {LINES[kind]}
    </svg>
  )
}

// ---------- Raf sahneleri: nesneler (x, 0) taban çizgisinde durur ----------
const at = (x: number, y: number, node: ReactNode, s = 1) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>{node}</g>
)
const shadow = (w: number) => <ellipse cx={w * 0.18} cy="2" rx={w * 0.72} ry="9" fill="#5b3d1c" opacity=".22" />

const vase = (body: string, shade: string) => (
  <>
    {shadow(120)}
    <g stroke="#7d6a45" strokeWidth="4" fill="none" strokeLinecap="round">
      <path d="M0-170C-6-250-40-300-62-352M0-170C6-260 30-310 58-372M0-170C0-250-6-330 0-410" />
    </g>
    <g fill="#a9a077">
      <path d="M-62-352c-26 2-38-12-40-34 24-2 40 10 40 34zM-34-296c-26 8-42-4-48-24 24-8 44 2 48 24zM-22-268c4-24 22-34 42-30-2 22-20 34-42 30z" />
      <path d="M58-372c26-2 36-18 34-40-24 2-38 16-34 40zM38-322c26 4 42-8 44-30-24-4-42 8-44 30zM22-282c-22-4-32-20-28-40 22 4 34 18 28 40z" />
      <path d="M0-410c-16-16-14-36 0-52 14 16 16 36 0 52zM-3-350c-22-2-32-18-30-36 20 0 32 14 30 36zM-3-330c22-4 32-20 28-38-20 4-30 18-28 38z" />
    </g>
    <path d="M-24-180h48c-2 34 46 58 46 112 0 40-28 68-52 68h-36c-24 0-52-28-52-68 0-54 48-78 46-112z" fill={body} />
    <path d="M10-180h14c-2 34 46 58 46 112 0 40-28 68-52 68H-6C34-22 44-64 30-104 20-132 10-150 10-180z" fill={shade} opacity=".7" />
    <ellipse cx="0" cy="-180" rx="24" ry="6" fill="#a58c64" />
  </>
)
const jar = (fill: string) => (
  <>
    {shadow(110)}
    <rect x="-55" y="-170" width="110" height="170" rx="16" fill="#fffaf0" opacity=".75" />
    <path d="M-49-112q24-12 49 0t49 0v92a14 14 0 0 1-14 14h-70a14 14 0 0 1-14-14z" fill={fill} />
    <rect x="-55" y="-170" width="110" height="170" rx="16" fill="none" stroke="#c8b18a" strokeWidth="3" />
    <path d="M-40-150v128" stroke="#fff" strokeWidth="8" strokeLinecap="round" opacity=".65" />
    <rect x="-59" y="-198" width="118" height="34" rx="8" fill="#b57f45" />
    <path d="M-50-186H36M-30-176H50" stroke="#8f5f2d" strokeWidth="3" opacity=".6" />
  </>
)
const bowls = (
  <>
    {shadow(150)}
    {[
      ['#1f1b17', 0],
      ['#e3b475', -38],
      ['#f8f2e7', -76],
    ].map(([c, y]) => (
      <g key={c as string} transform={`translate(0 ${y})`}>
        <path d="M-78-56H78C74-18 44 0 0 0S-74-18-78-56z" fill={c as string} />
        <path d="M30-56h48C74-18 44 0 0 0c26-10 34-30 30-56z" fill="#000" opacity=".12" />
        <ellipse cx="0" cy="-56" rx="78" ry="9" fill={c as string} stroke="#0002" strokeWidth="2" />
      </g>
    ))}
  </>
)
const candle = (h: number, c: string) => (
  <>
    {shadow(70)}
    <path d={`M0-${h + 12}c-13 0-13-18-9-26 3-8 9-12 9-24 8 12 13 20 13 32 0 10-4 18-13 18z`} fill="#f2a93b" />
    <path d={`M0-${h + 14}c-6 0-6-9-4-13l4-9 4 10c2 6 1 12-4 12z`} fill="#fff1c4" />
    <rect x="-34" y={-h} width="68" height={h} rx="10" fill={c} />
    <rect x="12" y={-h} width="22" height={h} rx="10" fill="#000" opacity=".1" />
    <ellipse cx="0" cy={-h + 3} rx="34" ry="7" fill="#fff" opacity=".35" />
  </>
)
const pitcher = (
  <>
    {shadow(120)}
    <path d="M52-170c60-6 66 96 6 108" fill="none" stroke="#1f1b17" strokeWidth="14" />
    <path d="M-46-200l-24-16 40-2h72c0 60 30 80 30 142 0 46-26 76-60 76h-44c-34 0-58-30-58-76 0-62 46-74 44-124z" fill="#1f1b17" />
    <path d="M-36-180c0 50-32 66-32 110" stroke="#f2c78a" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".7" />
  </>
)
const board = (
  <>
    {shadow(140)}
    <path d="M-16-330a16 16 0 0 1 32 0v60c0 24 58 26 58 74v170c0 16-10 26-26 26H-48c-16 0-26-10-26-26v-170c0-48 58-50 58-74z" fill="#b98044" />
    <path d="M-50-190v170M-24-230V-10M8-240V-16M40-210v184" stroke="#8f5f2d" strokeWidth="3" opacity=".45" />
    <circle cx="0" cy="-326" r="7" fill="#6b4a25" />
  </>
)
const glasses = (
  <>
    {shadow(120)}
    {[-46, 46].map((x) => (
      <g key={x} transform={`translate(${x} 0)`}>
        <path d="M-36-116h72L28 0h-56z" fill="#fff" opacity=".55" stroke="#c8b18a" strokeWidth="3" />
        <path d="M-33-74h66L28-4h-56z" fill="#b5532b" opacity=".8" />
        <path d="M-22-104l5 90" stroke="#fff" strokeWidth="6" opacity=".7" strokeLinecap="round" />
      </g>
    ))}
  </>
)
const teapot = (body: string, shade: string, lid: string) => (
  <>
    {shadow(170)}
    <path d="M-74-84c-50-6-46-54-76-62l-8 14c22 14 14 74 78 92zM74-112c60-14 66 74 2 80" fill="none" stroke={body} strokeWidth="15" strokeLinejoin="round" />
    <path d="M-84-70c0-46 36-74 84-74s84 28 84 74c0 40-28 70-60 70h-48c-32 0-60-30-60-70z" fill={body} />
    <path d="M30-138c34 10 54 34 54 68 0 40-28 70-60 70H-6c40-18 62-80 36-138z" fill={shade} opacity=".65" />
    <path d="M-42-142c4-14 20-20 42-20s38 6 42 20z" fill={lid} />
    <circle cx="0" cy="-170" r="12" fill="#b98044" />
  </>
)
const roundMirror = (
  <>
    <circle r="112" cx="8" cy="10" fill="#5b3d1c" opacity=".18" />
    <circle r="112" fill="#b98044" />
    <circle r="98" fill="#efe6d6" />
    <path d="M-66 30L30-66M-46 56L56-46" stroke="#fff" strokeWidth="12" strokeLinecap="round" opacity=".8" />
  </>
)

/** Vitrin görseli: ışık alan duvar, ahşap raf ve züccaciye ürünleri. */
export function Scene({ variant }: { variant: number }) {
  const v = variant % 3
  const wall = [
    ['#ead9bd', '#cda978'],
    ['#dfcdb2', '#b98f63'],
    ['#efe0c6', '#d3a96d'],
  ][v]
  return (
    <svg className="ui-scene" viewBox="0 0 600 780" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`w${v}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={wall[0]} />
          <stop offset="1" stopColor={wall[1]} />
        </linearGradient>
      </defs>
      <rect width="600" height="780" fill={`url(#w${v})`} />
      <g fill="#fff6e2" opacity=".42">
        <path d="M-40 60L170-30l0 330L-40 420zM196-42L400-130l0 330L196 288zM-40 450l210-120v170L-40 640z" />
      </g>
      {v === 1 && at(410, 210, roundMirror)}
      <rect x="-10" y="616" width="620" height="34" fill="#a56f39" />
      <path d="M-10 624h620M-10 638h620" stroke="#7f5226" strokeWidth="2" opacity=".5" />
      <rect x="-10" y="650" width="620" height="130" fill="#5b3d1c" opacity=".16" />
      <path d="M70 650v52h22M530 650v52h-22" stroke="#1f1b17" strokeWidth="9" fill="none" />
      {v === 0 && (
        <>
          {at(170, 616, vase('#f8f2e7', '#d9c7a8'))}
          {at(330, 616, jar('#d79a4a'))}
          {at(488, 616, bowls)}
        </>
      )}
      {v === 1 && (
        <>
          {at(130, 616, board)}
          {at(270, 616, candle(120, '#f8f2e7'))}
          {at(350, 616, candle(76, '#e3b475'))}
          {at(484, 616, pitcher)}
        </>
      )}
      {v === 2 && (
        <>
          {at(190, 616, teapot('#f8f2e7', '#d9c7a8', '#e9dcc3'))}
          {at(376, 616, glasses)}
          {at(526, 616, jar('#8f6a45'), 1.25)}
        </>
      )}
    </svg>
  )
}

/** Geniş şeritte yan yana duran nesneler (zemin saydam). */
export function ShelfRow() {
  return (
    <svg className="ui-shelfrow" viewBox="0 0 1200 500" aria-hidden="true" focusable="false">
      {at(120, 480, bowls)}
      {at(300, 480, candle(120, '#e3b475'))}
      {at(470, 480, vase('#a9603a', '#7e4325'))}
      {at(660, 480, teapot('#2b2621', '#0f0d0b', '#3b342d'), 1.15)}
      {at(850, 480, jar('#d79a4a'), 1.15)}
      {at(1050, 480, board)}
    </svg>
  )
}
