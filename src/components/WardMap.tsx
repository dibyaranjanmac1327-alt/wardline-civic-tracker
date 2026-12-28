import { getSlaSnapshot } from '../lib/routing'
import { WARDS } from '../lib/seed'
import type { GeoPoint, Issue } from '../lib/types'

const BOUNDS = {
  minLat: 20.2875,
  maxLat: 20.304,
  minLng: 85.8185,
  maxLng: 85.834,
}

const W = 720
const H = 400

function project(loc: GeoPoint): { x: number; y: number } {
  const x =
    ((loc.lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * (W - 60) +
    30
  const y =
    (1 - (loc.lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat)) *
      (H - 60) +
    30
  return { x, y }
}

function unproject(x: number, y: number): GeoPoint {
  const lng =
    ((x - 30) / (W - 60)) * (BOUNDS.maxLng - BOUNDS.minLng) + BOUNDS.minLng
  const lat =
    (1 - (y - 30) / (H - 60)) * (BOUNDS.maxLat - BOUNDS.minLat) + BOUNDS.minLat
  return {
    lat: Number(Math.max(BOUNDS.minLat, Math.min(BOUNDS.maxLat, lat)).toFixed(5)),
    lng: Number(Math.max(BOUNDS.minLng, Math.min(BOUNDS.maxLng, lng)).toFixed(5)),
  }
}

export function nearestWard(loc: GeoPoint) {
  let best = WARDS[0]
  let bestDist = Infinity
  for (const w of WARDS) {
    const d = (w.center.lat - loc.lat) ** 2 + (w.center.lng - loc.lng) ** 2
    if (d < bestDist) {
      bestDist = d
      best = w
    }
  }
  return best
}

interface WardMapProps {
  issues: Issue[]
  selectedId?: string | null
  onSelectIssue?: (issueId: string) => void
  pickedLocation?: GeoPoint
  onPickLocation?: (loc: GeoPoint, wardId: string) => void
  highlightLinks?: Array<{ a: GeoPoint; b: GeoPoint }>
  compact?: boolean
}

export function WardMap({
  issues,
  selectedId,
  onSelectIssue,
  pickedLocation,
  onPickLocation,
  highlightLinks = [],
  compact = false,
}: WardMapProps) {
  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onPickLocation) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * W
    const y = ((e.clientY - rect.top) / rect.height) * H
    const loc = unproject(x, y)
    const ward = nearestWard(loc)
    onPickLocation(loc, ward.id)
  }

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-line bg-card ${compact ? 'p-2' : 'p-3'}`}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={`block w-full rounded-xl bg-paper city-grid ${onPickLocation ? 'cursor-crosshair' : ''}`}
        onClick={handleSvgClick}
        role="img"
        aria-label="Interactive ward map showing civic issue locations and location buckets"
      >
        {/* Subtle stylized arterial roads */}
        <g stroke="var(--line)" strokeWidth="8" strokeLinecap="round" opacity="0.75">
          <path d="M40 220 C220 205, 420 240, 680 190" fill="none" />
          <path d="M310 25 L340 375" fill="none" />
          <path d="M120 75 L560 325" fill="none" />
          <path d="M510 40 L480 365" fill="none" />
        </g>

        {/* Bucket grid lines */}
        <g stroke="var(--brand)" strokeOpacity="0.1" strokeDasharray="3 4">
          {[120, 220, 320, 420, 520, 620].map((x) => (
            <line key={`vx-${x}`} x1={x} x2={x} y1={0} y2={H} />
          ))}
          {[80, 160, 240, 320].map((y) => (
            <line key={`hy-${y}`} x1={0} x2={W} y1={y} y2={y} />
          ))}
        </g>

        {/* Ward labels */}
        {WARDS.map((w) => {
          const p = project(w.center)
          return (
            <g key={w.id} transform={`translate(${p.x}, ${p.y})`}>
              <circle
                r="52"
                fill="var(--brand)"
                fillOpacity="0.04"
                stroke="var(--brand)"
                strokeOpacity="0.16"
                strokeDasharray="4 4"
              />
              <text
                y="-58"
                textAnchor="middle"
                className="fill-ink-3 font-mono text-[10px] font-medium uppercase tracking-wider"
              >
                {w.id} · {w.zone}
              </text>
            </g>
          )
        })}

        {/* Dashed duplicate-candidate connectors */}
        {highlightLinks.map((link, idx) => {
          const p1 = project(link.a)
          const p2 = project(link.b)
          return (
            <line
              key={idx}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeDasharray="6 4"
            />
          )
        })}

        {/* Existing issues */}
        {issues.map((iss) => {
          const p = project(iss.location)
          const sla = getSlaSnapshot(iss)
          const selected = selectedId === iss.id
          const r = 10 + Math.min(8, (iss.reportIds.length - 1) * 4)
          return (
            <g
              key={iss.id}
              transform={`translate(${p.x}, ${p.y})`}
              className={onSelectIssue ? 'cursor-pointer' : undefined}
              onClick={(e) => {
                if (!onSelectIssue) return
                e.stopPropagation()
                onSelectIssue(iss.id)
              }}
            >
              {(sla.state === 'overdue' || selected) && (
                <circle
                  r={r + 4}
                  fill={sla.color}
                  fillOpacity="0.28"
                  className={sla.state === 'overdue' ? 'pulse-ring' : undefined}
                  style={{ transformOrigin: 'center', transformBox: 'fill-box' }}
                />
              )}
              <circle
                r={r}
                fill={sla.color}
                stroke={selected ? 'var(--ink)' : 'var(--card)'}
                strokeWidth={selected ? 3 : 2.5}
              />
              <text
                y="4"
                textAnchor="middle"
                className="fill-white font-mono text-[10px] font-bold"
              >
                {iss.reportIds.length}
              </text>
              <title>
                {iss.id}: {iss.title} ({iss.reportIds.length} report
                {iss.reportIds.length === 1 ? '' : 's'} · {sla.label})
              </title>
            </g>
          )
        })}

        {/* User-picked pin for /report */}
        {pickedLocation && (() => {
          const p = project(pickedLocation)
          return (
            <g transform={`translate(${p.x}, ${p.y})`} pointerEvents="none">
              <circle
                r="26"
                fill="var(--brand)"
                fillOpacity="0.14"
                stroke="var(--brand)"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <circle
                r="9"
                fill="var(--brand)"
                stroke="#fff"
                strokeWidth="3"
              />
            </g>
          )
        })()}
      </svg>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-ink-2">
        <div className="flex flex-wrap items-center gap-3">
          <LegendDot color="var(--status-good)" label="On track" />
          <LegendDot color="var(--status-warning)" label="SLA warning" />
          <LegendDot color="var(--status-critical)" label="Overdue" />
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-accent" />
            Duplicate link
          </span>
        </div>
        <span className="font-mono text-[10px] text-ink-3">
          {onPickLocation
            ? 'Click map to place report pin'
            : 'Pin number = grouped resident reports'}
        </span>
      </div>
    </div>
  )
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="h-2.5 w-2.5 rounded-full"
        style={{ background: color }}
        aria-hidden="true"
      />
      {label}
    </span>
  )
}
