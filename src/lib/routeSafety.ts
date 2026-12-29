import { distanceMeters } from './duplicates'
import { hasGoogleMapsApiKey, loadGoogleMapsJs } from './googleMaps'
import { computeEffectiveSeverity, getConditionLabel, type PublicHazard } from './hazards'
import type { GeoPoint } from './types'

export const ON_ROAD_THRESHOLD_METERS = 100

export interface ComputedRoute {
  origin: GeoPoint
  destination: GeoPoint
  points: GeoPoint[]
  distanceKm: number
  durationMin: number | null
  source: 'google' | 'osrm' | 'direct'
}

export interface RouteHazardMatch {
  hazard: PublicHazard
  /** Shortest perpendicular distance in meters from the hazard pin to the route path. */
  distanceFromRouteM: number
  /** Distance in kilometers from the route start where the driver encounters this hazard. */
  alongRouteKm: number
  /** True when the hazard sits directly on/beside the road polyline (<= 100 m). */
  onRoad: boolean
}

const EARTH_M_PER_DEG_LAT = 111_320

function toLocalXY(p: GeoPoint, refLat: number) {
  const cosLat = Math.cos((refLat * Math.PI) / 180)
  return {
    x: p.lng * EARTH_M_PER_DEG_LAT * cosLat,
    y: p.lat * EARTH_M_PER_DEG_LAT,
  }
}

/**
 * Computes shortest distance (meters) from `point` to segment `[segA, segB]`
 * and returns the fractional position `t` in `[0, 1]` along the segment.
 */
export function pointToSegmentDistanceMeters(
  point: GeoPoint,
  segA: GeoPoint,
  segB: GeoPoint,
): { distanceM: number; t: number } {
  const refLat = (segA.lat + segB.lat + point.lat) / 3
  const p = toLocalXY(point, refLat)
  const a = toLocalXY(segA, refLat)
  const b = toLocalXY(segB, refLat)

  const dx = b.x - a.x
  const dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) {
    return { distanceM: Math.hypot(p.x - a.x, p.y - a.y), t: 0 }
  }

  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))
  const projX = a.x + t * dx
  const projY = a.y + t * dy
  return { distanceM: Math.hypot(p.x - projX, p.y - projY), t }
}

/**
 * Returns every verified hazard located between the route start and destination
 * (no 100 m cap from the road line), ordered by `alongRouteKm`.
 *
 * A hazard matches if it falls inside either:
 * 1. The circle whose diameter is the start → destination line (plus a small 50 m
 *    GPS pad at endpoints), or
 * 2. The bounding rectangle enclosing the full road route polyline.
 */
export function findHazardsAlongRoute(
  routePoints: GeoPoint[],
  hazards: PublicHazard[],
  maxOffRouteMeters?: number,
): RouteHazardMatch[] {
  if (routePoints.length < 2 || hazards.length === 0) return []

  const origin = routePoints[0]
  const destination = routePoints[routePoints.length - 1]
  const midpoint: GeoPoint = {
    lat: (origin.lat + destination.lat) / 2,
    lng: (origin.lng + destination.lng) / 2,
  }
  const spanRadiusM = distanceMeters(origin, destination) / 2 + 50

  // Precompute route bounding box and cumulative route distance at each vertex
  let minLat = Infinity
  let maxLat = -Infinity
  let minLng = Infinity
  let maxLng = -Infinity
  const cumulativeM: number[] = [0]
  for (let i = 0; i < routePoints.length; i++) {
    const pt = routePoints[i]
    if (pt.lat < minLat) minLat = pt.lat
    if (pt.lat > maxLat) maxLat = pt.lat
    if (pt.lng < minLng) minLng = pt.lng
    if (pt.lng > maxLng) maxLng = pt.lng
    if (i > 0) {
      cumulativeM.push(cumulativeM[i - 1] + distanceMeters(routePoints[i - 1], pt))
    }
  }

  const matches: RouteHazardMatch[] = []

  for (const hazard of hazards) {
    const loc = hazard.location
    const inDiameterCircle = distanceMeters(midpoint, loc) <= spanRadiusM
    const inRouteBbox =
      loc.lat >= minLat &&
      loc.lat <= maxLat &&
      loc.lng >= minLng &&
      loc.lng <= maxLng

    if (!inDiameterCircle && !inRouteBbox) continue

    let bestDistM = Infinity
    let bestAlongM = 0

    for (let i = 0; i < routePoints.length - 1; i++) {
      const a = routePoints[i]
      const b = routePoints[i + 1]
      const res = pointToSegmentDistanceMeters(loc, a, b)
      if (res.distanceM < bestDistM) {
        bestDistM = res.distanceM
        const segLenM = cumulativeM[i + 1] - cumulativeM[i]
        bestAlongM = cumulativeM[i] + res.t * segLenM
      }
    }

    if (maxOffRouteMeters != null && bestDistM > maxOffRouteMeters) continue

    matches.push({
      hazard,
      distanceFromRouteM: Math.round(bestDistM),
      alongRouteKm: Number((bestAlongM / 1000).toFixed(2)),
      onRoad: bestDistM <= ON_ROAD_THRESHOLD_METERS,
    })
  }

  matches.sort((a, b) => a.alongRouteKm - b.alongRouteKm)
  return matches
}

export function formatAheadDistance(km: number): string {
  if (km < 1) {
    const m = Math.max(50, Math.round((km * 1000) / 50) * 50)
    return `${m} m ahead`
  }
  return `${km.toFixed(1)} km ahead`
}

export function formatRouteAlertMessage(
  match: RouteHazardMatch,
  opts: { rainy: boolean; night: boolean },
): string {
  const sev = computeEffectiveSeverity(match.hazard, opts)
  const label = getConditionLabel(match.hazard, opts)
  const prefix = sev === 'avoid' ? 'Avoid road' : 'Caution'
  return `${prefix} · ${label}: ${match.hazard.title} (${formatAheadDistance(match.alongRouteKm)})`
}

/**
 * Computes a real road route between origin and destination.
 * 1. Uses Google Maps DirectionsService when VITE_GOOGLE_MAPS_API_KEY is set.
 * 2. Falls back to public keyless OSRM driving router so route checks work out of the box.
 * 3. Falls back to a direct corridor only if both routing APIs are unreachable.
 */
export async function computeRoute(
  origin: GeoPoint,
  destination: GeoPoint,
  signal?: AbortSignal,
): Promise<ComputedRoute> {
  // 1. Google Maps Directions JS API (if API key configured)
  if (hasGoogleMapsApiKey()) {
    try {
      const gmaps = await loadGoogleMapsJs()
      if (gmaps.DirectionsService) {
        const result = await new Promise<ComputedRoute | null>((resolve) => {
          const svc = new gmaps.DirectionsService!()
          svc.route(
            {
              origin,
              destination,
              travelMode: 'DRIVING',
            },
            (res, status) => {
              const route = res?.routes?.[0]
              if (status !== 'OK' || !route?.overview_path?.length) {
                resolve(null)
                return
              }
              const pts = route.overview_path.map((p) => ({
                lat: p.lat(),
                lng: p.lng(),
              }))
              const leg = route.legs?.[0]
              const distM = leg?.distance?.value ?? 0
              const durS = leg?.duration?.value ?? null
              resolve({
                origin,
                destination,
                points: pts,
                distanceKm: Number((distM / 1000).toFixed(2)),
                durationMin: durS != null ? Math.max(1, Math.round(durS / 60)) : null,
                source: 'google',
              })
            },
          )
        })
        if (result) return result
      }
    } catch {
      // Fall through to keyless OSRM
    }
  }

  // 2. Keyless OSRM driving route
  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${origin.lng},${origin.lat};${destination.lng},${destination.lat}` +
      `?overview=full&geometries=geojson`
    const res = await fetch(url, { signal })
    if (res.ok) {
      const data = (await res.json()) as {
        routes?: Array<{
          distance?: number
          duration?: number
          geometry?: { coordinates?: Array<[number, number]> }
        }>
      }
      const r = data.routes?.[0]
      const coords = r?.geometry?.coordinates ?? []
      if (coords.length >= 2) {
        return {
          origin,
          destination,
          points: coords.map(([lng, lat]) => ({ lat, lng })),
          distanceKm: Number(((r?.distance ?? 0) / 1000).toFixed(2)),
          durationMin:
            r?.duration != null ? Math.max(1, Math.round(r.duration / 60)) : null,
          source: 'osrm',
        }
      }
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err
    // Fall through to direct corridor
  }

  // 3. Offline/unreachable fallback corridor
  const distM = distanceMeters(origin, destination)
  return {
    origin,
    destination,
    points: [origin, destination],
    distanceKm: Number((distM / 1000).toFixed(2)),
    durationMin: null,
    source: 'direct',
  }
}

/**
 * Computes a center point and zoom level that nicely frames a list of points
 * inside a `width x height` map viewport.
 */
export function fitBoundsForPoints(
  points: GeoPoint[],
  width = 720,
  height = 410,
): { center: GeoPoint; zoom: number } {
  if (points.length === 0) {
    return { center: { lat: 20.2958, lng: 85.8265 }, zoom: 14 }
  }
  if (points.length === 1) {
    return { center: points[0], zoom: 15 }
  }

  let minLat = Infinity
  let maxLat = -Infinity
  let minLng = Infinity
  let maxLng = -Infinity
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat
    if (p.lat > maxLat) maxLat = p.lat
    if (p.lng < minLng) minLng = p.lng
    if (p.lng > maxLng) maxLng = p.lng
  }

  const center = { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 }
  const latSpan = Math.max(0.002, (maxLat - minLat) * 1.35)
  const lngSpan = Math.max(0.002, (maxLng - minLng) * 1.35)

  const zoomLng = Math.log2((width * 360) / (lngSpan * 256))
  const latRad = (center.lat * Math.PI) / 180
  const zoomLat = Math.log2(
    (height * 360 * Math.cos(latRad)) / (latSpan * 256),
  )
  const zoom = Math.max(11, Math.min(17, Math.floor(Math.min(zoomLng, zoomLat))))
  return { center, zoom }
}
