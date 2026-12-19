import { useState, useRef } from 'react'
import { Minus, Plus, Maximize } from 'lucide-react'
import { drawings } from './lib/layout'
import { fills, bandFor } from './lib/model'

type Props = {
  layout: string
  open: Record<string, string>
  picker?: boolean
  section: string
  values: Record<string, number>
  select: (id: string) => void
  ms: boolean
}
export function Arena({ section, values, select, ms, layout, open, picker }: Props) {
  const { blocks, byId } = drawings[layout]
  const [zoom, setZoom] = useState(1)
  const [center, setCenter] = useState([0, 0])
  const [hover, setHover] = useState('')
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null)
  const halfX = 479 / zoom,
    halfY = 324 / zoom
  const clamp = (v: number, m: number) => Math.min(m, Math.max(-m, v))
  const cx = clamp(center[0], 479 - halfX),
    cy = clamp(center[1], 324 - halfY)
  function change(z: number) {
    const item = byId.get(section) ?? { x: 0, y: 0 }
    setCenter(z === 1 ? [0, 0] : [item.x, item.y])
    setHover('')
    setZoom(z)
  }
  const label = (id: string) =>
    id +
    ' · ' +
    (!open[id]
      ? ms
        ? 'Ditutup'
        : 'Closed'
      : picker
        ? ms
          ? 'Pilih'
          : 'Select'
        : values[id]
          ? values[id] + (ms ? ' laporan' : ' reports')
          : ms
            ? 'Dirahsiakan'
            : 'Withheld')
  return (
    <div className="scene">
      <svg
        className="arena"
        viewBox={[cx - halfX, cy - halfY, 2 * halfX, 2 * halfY].join(' ')}
        style={{ touchAction: zoom > 1 ? 'none' : 'pan-y' }}
        aria-label={
          picker
            ? ms
              ? 'Pelan stadium. Taip kod untuk memilih.'
              : 'Stadium diagram. Type the code to select.'
            : ms
              ? 'Pelan stadium. Gunakan Senarai untuk navigasi papan kekunci.'
              : 'Stadium diagram. Use List for keyboard navigation.'
        }
        role="group"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, cx, cy, moved: false }
          if (zoom > 1) (e.target as Element).setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !e.buttons || zoom === 1) return
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y
          if (Math.hypot(dx, dy) > 4) d.moved = true
          if (d.moved) {
            const unit = (halfX * 2) / e.currentTarget.getBoundingClientRect().width
            setCenter([d.cx - dx * unit, d.cy - dy * unit])
            setHover('')
          }
        }}
        onPointerLeave={() => setHover('')}
      >
        <defs>
          <pattern id="closed" patternUnits="userSpaceOnUse" width="7" height="7">
            <rect width="7" height="7" fill="#d4d0de" />
            <path d="M0 7L7 0" stroke="#a49bb6" strokeWidth="2" />
          </pattern>
        </defs>
        <rect
          x="-466"
          y="-316"
          width="932"
          height="632"
          rx="316"
          stroke="#dddbe9"
          strokeWidth="2"
          fill="#f6f5fa"
        />
        <rect
          x="-458"
          y="-308"
          width="916"
          height="616"
          rx="308"
          stroke="#c8c6dc"
          strokeWidth="4"
          strokeDasharray="2 6"
          fill="white"
        />
        <rect
          x="-315"
          y="-165"
          width="630"
          height="330"
          rx="165"
          fill="#f7f6fb"
          stroke="#dcd9e9"
          strokeWidth="2"
        />
        {blocks.map((b) => {
          const n = values[b.id],
            i = bandFor(n)
          const active = b.id === section
          return (
            <g
              key={b.id}
              className={open[b.id] ? 'seat' : 'closedSeat'}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') setHover(b.id)
              }}
              onPointerLeave={() => setHover('')}
              onClick={() => {
                if (open[b.id] && !drag.current?.moved) select(b.id)
              }}
            >
              <title>{label(b.id)}</title>
              <path
                d={b.path}
                fill={
                  !open[b.id] ? 'url(#closed)' : active ? '#ffad80' : picker ? '#e4dafa' : fills[i]
                }
                stroke="white"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <text
                x={b.x}
                y={b.y}
                fontSize={b.size}
                textLength={b.size === 11 ? Math.min(16, b.id.length * 6) : undefined}
                lengthAdjust="spacingAndGlyphs"
                transform={
                  b.id.length === 4 && Math.abs(b.x) < 151
                    ? 'rotate(-90 ' + b.x + ' ' + b.y + ')'
                    : undefined
                }
                fill={active ? '#351937' : i >= 3 ? '#fff' : '#342757'}
              >
                {b.id}
              </text>
            </g>
          )
        })}
        <path
          d={byId.get(section)?.path}
          fill="none"
          stroke="#452131"
          strokeWidth="3.3"
          strokeLinejoin="round"
          pointerEvents="none"
        />
        <g fill="#292341" stroke="#fff" strokeWidth="3" strokeLinejoin="round">
          <path d="M-146 -146H-126L0 -19L126 -146H146L24 0L146 146H126L0 19L-126 146H-146L-24 0Z" />
          <circle r="54" />
        </g>
        <circle r="45" fill="none" stroke="#8a81ab" strokeDasharray="2 5" strokeWidth="2" />
        <text y="1" fontSize="16" fill="white">
          {ms ? 'Pentas' : 'Stage'}
        </text>
      </svg>
      <div className="zoom">
        <button
          disabled={zoom >= 3}
          aria-label={ms ? 'Zum masuk' : 'Zoom in'}
          onClick={() => change(zoom + 1)}
        >
          <Plus />
        </button>
        <button
          disabled={zoom <= 1}
          aria-label={ms ? 'Zum keluar' : 'Zoom out'}
          onClick={() => change(zoom - 1)}
        >
          <Minus />
        </button>
        <button aria-label={ms ? 'Tetapkan semula' : 'Reset view'} onClick={() => change(1)}>
          <Maximize />
        </button>
      </div>
      {hover && <span className="tip">{label(hover)}</span>}
    </div>
  )
}
