import { ExternalLink, LocateFixed, Minus, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  TILE_SIZE,
  latLngToWorldPx,
  metersToPxAtLat,
  resolveWardForLocation,
  worldPxToLatLng,
} from '../lib/geolocation'
import {
  googleDirectionsUrl,
  googleEmbedUrl,
  googleRouteDirectionsUrl,
  hasGoogleMapsApiKey,
  loadGoogleMapsJs,
  type GoogleMapInstance,
  type GoogleMapsNamespace,
} from '../lib/googleMaps'
import { fitBoundsForPoints } from '../lib/routeSafety'
import { getSlaSnapshot } from '../lib/routing'
import { WARDS } from '../lib/seed'
import type { GeoPoint, Issue } from '../lib/types'

const W = 720
const DEFAULT_CENTER: GeoPoint = { lat: 20.2958, lng: 85.8265 }

type MapViewMode = 'google' | 'satellite' | 'pins'

export function nearestWard(loc: GeoPoint) {
  const resolved = resolveWardForLocation(loc, WARDS)
  const found = WARDS.find((w) => w.id === resolved.wardId)
  return (
    found ?? {
      id: resolved.wardId,
      name: resolved.label,
      zone: 'Live',
      officer: 'Nearest Ward Desk',
      center: loc,
    }
  )
}

interface WardMapProps {
  issues: Issue[]
  selectedId?: string | null
  onSelectIssue?: (issueId: string) => void
  pickedLocation?: GeoPoint
  onPickLocation?: (loc: GeoPoint, wardId: string) => void
  liveLocation?: GeoPoint | null
  liveAccuracyM?: number
  focusCenter?: GeoPoint | null
  initialZoom?: number
  defaultView?: MapViewMode
  highlightLinks?: Array<{ a: GeoPoint; b: GeoPoint }>
  routePath?: GeoPoint[]
  routeOrigin?: GeoPoint | null
  routeDestination?: GeoPoint | null
  compact?: boolean
}

export function WardMap({
  issues,
  selectedId,
  onSelectIssue,
  pickedLocation,
  onPickLocation,
  liveLocation,
  liveAccuracyM,
  focusCenter,
  initialZoom = 15,
  defaultView = 'google',
  highlightLinks = [],
  routePath = [],
  routeOrigin,
  routeDestination,
  compact = false,
}: WardMapProps) {
  const H = compact ? 320 : 410
  const [view, setView] = useState<MapViewMode>(defaultView)
  const [zoom, setZoom] = useState(initialZoom)
  const [center, setCenter] = useState<GeoPoint>(
    focusCenter ?? pickedLocation ?? DEFAULT_CENTER,
  )
  const [tileErrors, setTileErrors] = useState(0)
  const [gmapsReady, setGmapsReady] = useState(false)
  const [gmapsError, setGmapsError] = useState(false)
  const hasKey = hasGoogleMapsApiKey()

  const svgRef = useRef<SVGSVGElement | null>(null)
  const gmapDivRef = useRef<HTMLDivElement | null>(null)
  const gmapRef = useRef<GoogleMapInstance | null>(null)
  const gmapsNsRef = useRef<GoogleMapsNamespace | null>(null)
  const overlaysRef = useRef<Array<{ setMap: (m: null) => void }>>([])
  const prevFocusRef = useRef<string>('')
  const prevRouteRef = useRef<string>('')

  const activePoint = focusCenter ?? pickedLocation ?? liveLocation ?? center

  // Fit map bounds automatically when a route path changes
  useEffect(() => {
    if (!routePath || routePath.length < 2) return
    const first = routePath[0]
    const last = routePath[routePath.length - 1]
    const key = `${first.lat.toFixed(4)},${first.lng.toFixed(4)}->${last.lat.toFixed(4)},${last.lng.toFixed(4)}:${routePath.length}`
    if (key === prevRouteRef.current) return
    prevRouteRef.current = key
    const fitted = fitBoundsForPoints(routePath, W, H)
    setCenter(fitted.center)
    setZoom(fitted.zoom)
    gmapRef.current?.setCenter(fitted.center)
    gmapRef.current?.setZoom(fitted.zoom)
  }, [routePath, H])

  // Re-center whenever the caller explicitly shifts focus (GPS fix, search result, ward jump)
  useEffect(() => {
    if (!focusCenter) return
    const key = `${focusCenter.lat.toFixed(5)},${focusCenter.lng.toFixed(5)}`
    if (key === prevFocusRef.current) return
    prevFocusRef.current = key
    setCenter(focusCenter)
    if (zoom < 15) setZoom(16)
    gmapRef.current?.setCenter(focusCenter)
  }, [focusCenter, zoom])

  // Load Google Maps JS SDK automatically when VITE_GOOGLE_MAPS_API_KEY is configured
  useEffect(() => {
    if (!hasKey || view === 'pins' || !gmapDivRef.current) return
    let cancelled = false

    loadGoogleMapsJs()
      .then((gmaps) => {
        if (cancelled || !gmapDivRef.current) return
        gmapsNsRef.current = gmaps
        if (!gmapRef.current) {
          const map = new gmaps.Map(gmapDivRef.current, {
            center: activePoint,
            zoom,
            mapTypeId: view === 'satellite' ? 'hybrid' : 'roadmap',
            streetViewControl: false,
            fullscreenControl: true,
            mapTypeControl: false,
          })
          if (onPickLocation) {
            map.addListener('click', (ev) => {
              if (!ev?.latLng) return
              const loc = {
                lat: Number(ev.latLng.lat().toFixed(6)),
                lng: Number(ev.latLng.lng().toFixed(6)),
              }
              const ward = resolveWardForLocation(loc, WARDS)
              onPickLocation(loc, ward.wardId)
            })
          }
          gmapRef.current = map
        } else {
          gmapRef.current.setMapTypeId(
            view === 'satellite' ? 'hybrid' : 'roadmap',
          )
        }
        setGmapsReady(true)
        setGmapsError(false)
      })
      .catch(() => {
        if (!cancelled) setGmapsError(true)
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasKey, view])

  // Sync markers onto interactive Google Maps JS instance when API key is set
  useEffect(() => {
    const map = gmapRef.current
    const gmaps = gmapsNsRef.current
    if (!gmapsReady || !map || !gmaps || view === 'pins') return

    for (const ov of overlaysRef.current) ov.setMap(null)
    overlaysRef.current = []

    for (const link of highlightLinks) {
      const line = new gmaps.Polyline({
        path: [link.a, link.b],
        geodesic: true,
        strokeColor: '#d97706',
        strokeOpacity: 0.9,
        strokeWeight: 3,
        map,
      })
      overlaysRef.current.push(line)
    }

    if (routePath && routePath.length >= 2) {
      const routeLine = new gmaps.Polyline({
        path: routePath,
        geodesic: true,
        strokeColor: '#0284c7',
        strokeOpacity: 0.92,
        strokeWeight: 5,
        map,
      })
      overlaysRef.current.push(routeLine)
    }

    if (routeOrigin) {
      overlaysRef.current.push(
        new gmaps.Marker({
          position: routeOrigin,
          map,
          title: 'Start location',
          label: { text: 'A', color: '#fff', fontWeight: '700', fontSize: '11px' },
          icon: {
            path: gmaps.SymbolPath.CIRCLE,
            scale: 10,
            fillColor: '#0d5c4d',
            fillOpacity: 1,
            strokeColor: '#fff',
            strokeWeight: 2.5,
          },
        }),
      )
    }

    if (routeDestination) {
      overlaysRef.current.push(
        new gmaps.Marker({
          position: routeDestination,
          map,
          title: 'Destination',
          label: { text: 'B', color: '#fff', fontWeight: '700', fontSize: '11px' },
          icon: {
            path: gmaps.SymbolPath.CIRCLE,
            scale: 10,
            fillColor: '#1d4ed8',
            fillOpacity: 1,
            strokeColor: '#fff',
            strokeWeight: 2.5,
          },
        }),
      )
    }

    for (const iss of issues) {
      const sla = getSlaSnapshot(iss)
      const color =
        sla.state === 'overdue'
          ? '#dc2626'
          : sla.state === 'warning'
            ? '#d97706'
            : '#0f9d58'
      const marker = new gmaps.Marker({
        position: iss.location,
        map,
        title: `${iss.id}: ${iss.title}`,
        label: {
          text: String(iss.reportIds.length),
          color: '#fff',
          fontWeight: '700',
          fontSize: '11px',
        },
        icon: {
          path: gmaps.SymbolPath.CIRCLE,
          scale: selectedId === iss.id ? 14 : 11,
          fillColor: color,
          fillOpacity: 1,
          strokeColor: selectedId === iss.id ? '#111827' : '#ffffff',
          strokeWeight: 2.5,
        },
      })
      marker.addListener('click', () => {
        if (onSelectIssue) onSelectIssue(iss.id)
        else {
          const info = new gmaps.InfoWindow({
            content: `<div style="font-size:12px"><strong>${iss.id}</strong>: ${iss.title}<br/>${iss.address}</div>`,
          })
          info.open({ map, anchor: marker })
        }
      })
      overlaysRef.current.push(marker)
    }

    if (liveLocation) {
      const dot = new gmaps.Marker({
        position: liveLocation,
        map,
        title: 'Your live GPS location',
        icon: {
          path: gmaps.SymbolPath.CIRCLE,
          scale: 7,
          fillColor: '#0284c7',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2.5,
        },
      })
      overlaysRef.current.push(dot)
      if (liveAccuracyM) {
        const ring = new gmaps.Circle({
          map,
          center: liveLocation,
          radius: liveAccuracyM,
          fillColor: '#0ea5e9',
          fillOpacity: 0.16,
          strokeColor: '#0284c7',
          strokeOpacity: 0.45,
          strokeWeight: 1,
        })
        overlaysRef.current.push(ring)
      }
    }

    if (pickedLocation) {
      const pin = new gmaps.Marker({
        position: pickedLocation,
        map,
        title: 'Selected report pin',
      })
      overlaysRef.current.push(pin)
    }
  }, [
    gmapsReady,
    view,
    issues,
    selectedId,
    liveLocation,
    liveAccuracyM,
    pickedLocation,
    highlightLinks,
    routePath,
    routeOrigin,
    routeDestination,
    onSelectIssue,
  ])

  const centerWorld = useMemo(
    () => latLngToWorldPx(center, zoom),
    [center, zoom],
  )
  const topLeftX = centerWorld.x - W / 2
  const topLeftY = centerWorld.y - H / 2

  const project = (loc: GeoPoint) => {
    const w = latLngToWorldPx(loc, zoom)
    return { x: w.x - topLeftX, y: w.y - topLeftY }
  }

  const visibleTiles = useMemo(() => {
    const maxTile = 2 ** zoom
    const minTX = Math.floor(topLeftX / TILE_SIZE)
    const maxTX = Math.floor((topLeftX + W) / TILE_SIZE)
    const minTY = Math.floor(topLeftY / TILE_SIZE)
    const maxTY = Math.floor((topLeftY + H) / TILE_SIZE)
    const list: Array<{ key: string; url: string; x: number; y: number }> = []

    for (let tx = minTX; tx <= maxTX; tx++) {
      for (let ty = minTY; ty <= maxTY; ty++) {
        if (ty < 0 || ty >= maxTile) continue
        const wrappedX = ((tx % maxTile) + maxTile) % maxTile
        list.push({
          key: `${zoom}-${tx}-${ty}`,
          url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
          x: tx * TILE_SIZE - topLeftX,
          y: ty * TILE_SIZE - topLeftY,
        })
      }
    }
    return list
  }, [zoom, topLeftX, topLeftY, H])

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onPickLocation || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const sx = ((e.clientX - rect.left) / rect.width) * W
    const sy = ((e.clientY - rect.top) / rect.height) * H
    const loc = worldPxToLatLng(topLeftX + sx, topLeftY + sy, zoom)
    const ward = resolveWardForLocation(loc, WARDS)
    onPickLocation(loc, ward.wardId)
  }

  const liveRadiusPx =
    liveLocation && liveAccuracyM != null
      ? Math.min(
          120,
          Math.max(14, metersToPxAtLat(liveAccuracyM, liveLocation.lat, zoom)),
        )
      : 22

  const showGoogleEmbed =
    (view === 'google' || view === 'satellite') && (!hasKey || gmapsError)
  const showGoogleJs =
    (view === 'google' || view === 'satellite') && hasKey && !gmapsError

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-line bg-card ${compact ? 'p-2.5' : 'p-3'}`}
    >
      {/* View switcher bar */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div
          className="inline-flex rounded-full border border-line bg-paper p-0.5 text-[11px] font-semibold"
          role="group"
          aria-label="Map view mode"
        >
          {(
            [
              { id: 'google', label: 'Google Maps' },
              { id: 'satellite', label: 'Satellite' },
              { id: 'pins', label: 'Ward Pins' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setView(m.id)}
              className={`rounded-full px-3 py-1 transition-colors ${
                view === m.id
                  ? 'bg-brand text-white dark:text-[#0e1312]'
                  : 'text-ink-2 hover:text-ink'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <a
          href={
            routeOrigin && routeDestination
              ? googleRouteDirectionsUrl(routeOrigin, routeDestination)
              : googleDirectionsUrl(activePoint.lat, activePoint.lng)
          }
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2.5 py-1 font-mono text-[10px] font-semibold text-brand hover:border-brand"
        >
          {routeOrigin && routeDestination
            ? 'Open route in Google Maps'
            : 'Open in Google Maps'}
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {/* Map canvas */}
      <div
        className="relative overflow-hidden rounded-xl border border-line/60 bg-paper"
        style={{ height: compact ? 310 : 400 }}
      >
        {/* Keyless Google Maps Embed */}
        {showGoogleEmbed && (
          <iframe
            title="Google Maps location preview"
            src={googleEmbedUrl(
              activePoint.lat,
              activePoint.lng,
              zoom,
              view === 'satellite' ? 'satellite' : 'roadmap',
            )}
            className="h-full w-full border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        )}

        {/* Full interactive Google Maps JS SDK (when VITE_GOOGLE_MAPS_API_KEY is set) */}
        {showGoogleJs && (
          <div ref={gmapDivRef} className="h-full w-full" />
        )}

        {/* Interactive multi-pin Ward / OSM layer */}
        {view === 'pins' && (
          <>
            <div className="absolute right-2.5 top-2.5 z-10 flex flex-col gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(18, z + 1))}
                aria-label="Zoom in"
                className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-card/95 text-ink shadow-sm backdrop-blur transition-colors hover:border-brand hover:text-brand"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(11, z - 1))}
                aria-label="Zoom out"
                className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-card/95 text-ink shadow-sm backdrop-blur transition-colors hover:border-brand hover:text-brand"
              >
                <Minus className="h-4 w-4" />
              </button>
              {liveLocation && (
                <button
                  type="button"
                  onClick={() => {
                    setCenter(liveLocation)
                    setZoom(16)
                  }}
                  aria-label="Center map on my live location"
                  title="Center on my live location"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-sky-500/50 bg-card/95 text-sky-600 shadow-sm backdrop-blur transition-colors hover:bg-sky-50 dark:text-sky-400"
                >
                  <LocateFixed className="h-4 w-4" />
                </button>
              )}
            </div>

            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              className={`block h-full w-full city-grid ${onPickLocation ? 'cursor-crosshair' : ''}`}
              onClick={handleSvgClick}
              role="img"
              aria-label="Interactive ward map showing live user location, civic issues, and duplicate links"
            >
              {tileErrors < 6 &&
                visibleTiles.map((tile) => (
                  <image
                    key={tile.key}
                    href={tile.url}
                    x={tile.x}
                    y={tile.y}
                    width={TILE_SIZE + 0.5}
                    height={TILE_SIZE + 0.5}
                    opacity="0.92"
                    className="dark:brightness-[0.72] dark:contrast-[1.08] dark:invert dark:hue-rotate-180"
                    onError={() => setTileErrors((n) => n + 1)}
                  />
                ))}

              {routePath && routePath.length >= 2 && (
                <polyline
                  points={routePath
                    .map((pt) => {
                      const p = project(pt)
                      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
                    })
                    .join(' ')}
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity="0.9"
                />
              )}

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
                    strokeWidth="3"
                    strokeDasharray="6 4"
                  />
                )
              })}

              {issues.map((iss) => {
                const p = project(iss.location)
                if (p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30) {
                  return null
                }
                const sla = getSlaSnapshot(iss)
                const selected = selectedId === iss.id
                const r = 11 + Math.min(7, (iss.reportIds.length - 1) * 3.5)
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
                        fillOpacity="0.32"
                        className={
                          sla.state === 'overdue' ? 'pulse-ring' : undefined
                        }
                        style={{
                          transformOrigin: 'center',
                          transformBox: 'fill-box',
                        }}
                      />
                    )}
                    <circle
                      r={r}
                      fill={sla.color}
                      stroke={selected ? 'var(--ink)' : '#fff'}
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

              {liveLocation &&
                (() => {
                  const p = project(liveLocation)
                  if (
                    p.x < -120 ||
                    p.x > W + 120 ||
                    p.y < -120 ||
                    p.y > H + 120
                  ) {
                    return null
                  }
                  return (
                    <g
                      transform={`translate(${p.x}, ${p.y})`}
                      pointerEvents="none"
                    >
                      <circle
                        r={liveRadiusPx}
                        fill="#0ea5e9"
                        fillOpacity="0.16"
                        stroke="#0284c7"
                        strokeWidth="1.2"
                        strokeOpacity="0.45"
                      />
                      <circle
                        r="11"
                        fill="#0ea5e9"
                        fillOpacity="0.35"
                        className="pulse-ring"
                        style={{
                          transformOrigin: 'center',
                          transformBox: 'fill-box',
                        }}
                      />
                      <circle
                        r="7"
                        fill="#0284c7"
                        stroke="#fff"
                        strokeWidth="2.5"
                      />
                    </g>
                  )
                })()}

              {routeOrigin &&
                (() => {
                  const p = project(routeOrigin)
                  if (p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30) {
                    return null
                  }
                  return (
                    <g transform={`translate(${p.x}, ${p.y})`} pointerEvents="none">
                      <circle r="11" fill="#0d5c4d" stroke="#fff" strokeWidth="2.5" />
                      <text y="4" textAnchor="middle" className="fill-white font-mono text-[10px] font-bold">
                        A
                      </text>
                    </g>
                  )
                })()}

              {routeDestination &&
                (() => {
                  const p = project(routeDestination)
                  if (p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30) {
                    return null
                  }
                  return (
                    <g transform={`translate(${p.x}, ${p.y})`} pointerEvents="none">
                      <circle r="11" fill="#1d4ed8" stroke="#fff" strokeWidth="2.5" />
                      <text y="4" textAnchor="middle" className="fill-white font-mono text-[10px] font-bold">
                        B
                      </text>
                    </g>
                  )
                })()}

              {pickedLocation &&
                (() => {
                  const p = project(pickedLocation)
                  if (p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) {
                    return null
                  }
                  return (
                    <g
                      transform={`translate(${p.x}, ${p.y})`}
                      pointerEvents="none"
                    >
                      <circle
                        r="22"
                        fill="var(--brand)"
                        fillOpacity="0.14"
                        stroke="var(--brand)"
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                      />
                      <path
                        d="M0 0 C-10 -12 -14 -19 -14 -26 A14 14 0 1 1 14 -26 C14 -19 10 -12 0 0Z"
                        fill="var(--brand)"
                        stroke="#fff"
                        strokeWidth="2.5"
                      />
                      <circle cy="-26" r="5" fill="#fff" />
                    </g>
                  )
                })()}
            </svg>
          </>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-0.5 text-[11px] text-ink-2">
        {view === 'pins' ? (
          <div className="flex flex-wrap items-center gap-3">
            {liveLocation && (
              <LegendDot color="#0284c7" label="Your live GPS" />
            )}
            <LegendDot color="var(--status-good)" label="On track" />
            <LegendDot color="var(--status-warning)" label="SLA warning" />
            <LegendDot color="var(--status-critical)" label="Overdue" />
            {routePath && routePath.length >= 2 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1 w-4 rounded-full bg-sky-600" />
                Selected route
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-accent" />
              Duplicate link
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-ink-2">
            {hasKey
              ? 'Interactive Google Maps SDK active — click map to move pin.'
              : 'Showing Google Maps live preview. Switch to Ward Pins to click & drop pins or see duplicate links.'}
          </span>
        )}
        <span className="font-mono text-[10px] text-ink-3">
          {view === 'pins' && onPickLocation
            ? 'Click map to drop pin'
            : `${activePoint.lat.toFixed(5)}, ${activePoint.lng.toFixed(5)}`}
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
