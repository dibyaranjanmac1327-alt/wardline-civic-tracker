/* Destination-only Wardline verified-hazard overlay for Google Maps.
 * Stays quiet during normal browsing and only notifies when an active
 * Google Maps Directions route passes through a municipal-verified hazard.
 */
(() => {
  const DEFAULT_SERVER = 'https://civic-tracker.fly.dev'
  const ON_ROAD_M = 100
  const EARTH_M_PER_DEG_LAT = 111320
  if (document.getElementById('wardline-maps-widget')) return

  const widget = document.createElement('div')
  widget.id = 'wardline-maps-widget'
  widget.className = 'wl-collapsed'
  widget.innerHTML = `
    <div class="wl-hdr" role="button" tabindex="0" aria-label="Toggle Wardline Road Safety overlay">
      <span>Wardline Road Safety</span>
      <span class="wl-badge wl-clear" id="wl-badge">Quiet</span>
    </div>
    <div class="wl-body" id="wl-body">Set a destination in Google Maps Directions to check your route for verified hazards.</div>
  `
  document.body.appendChild(widget)

  const hdr = widget.querySelector('.wl-hdr')
  hdr.addEventListener('click', () => widget.classList.toggle('wl-collapsed'))
  hdr.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      widget.classList.toggle('wl-collapsed')
    }
  })

  let lastNotifiedKey = ''

  function escapeText(s) {
    const d = document.createElement('div')
    d.textContent = String(s || '')
    return d.innerHTML
  }

  function parseLatLngToken(tok) {
    if (!tok) return null
    const decoded = decodeURIComponent(tok).trim()
    const m = decoded.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)
    if (!m) return null
    const lat = Number(m[1])
    const lng = Number(m[2])
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
    return { lat, lng }
  }

  /**
   * Extracts start & destination coordinates from a Google Maps Directions URL:
   * - /maps/dir/?api=1&origin=lat,lng&destination=lat,lng
   * - /maps/dir/lat,lng/lat,lng/...
   * - /maps/dir/NameA/NameB/@.../data=...!1d{lng}!2d{lat}...!1d{lng}!2d{lat}
   */
  function parseDirectionsFromUrl(href) {
    try {
      const url = new URL(href)
      if (!url.pathname.includes('/maps/dir')) return null

      // Query-param form (?api=1&origin=...&destination=...)
      const qOrigin = parseLatLngToken(url.searchParams.get('origin'))
      const qDest = parseLatLngToken(url.searchParams.get('destination'))
      if (qOrigin && qDest) {
        return { origin: qOrigin, destination: qDest }
      }

      // Data-param waypoints (!1d{lng}!2d{lat})
      const dataMatches = [...href.matchAll(/!1d(-?\d+(?:\.\d+)?)!2d(-?\d+(?:\.\d+)?)/g)]
      if (dataMatches.length >= 2) {
        const first = dataMatches[0]
        const last = dataMatches[dataMatches.length - 1]
        return {
          origin: { lat: Number(first[2]), lng: Number(first[1]) },
          destination: { lat: Number(last[2]), lng: Number(last[1]) },
        }
      }

      // Path-segment lat,lng form (/maps/dir/lat,lng/lat,lng/...)
      const parts = url.pathname.split('/maps/dir/')[1]?.split('/') || []
      const coords = []
      for (const part of parts) {
        if (!part || part.startsWith('@') || part.startsWith('data=')) break
        const pt = parseLatLngToken(part)
        if (pt) coords.push(pt)
      }
      if (coords.length >= 2) {
        return { origin: coords[0], destination: coords[coords.length - 1] }
      }

      return null
    } catch {
      return null
    }
  }

  function toLocalXY(p, refLat) {
    const cosLat = Math.cos((refLat * Math.PI) / 180)
    return {
      x: p.lng * EARTH_M_PER_DEG_LAT * cosLat,
      y: p.lat * EARTH_M_PER_DEG_LAT,
    }
  }

  function distanceMeters(a, b) {
    const refLat = (a.lat + b.lat) / 2
    const pa = toLocalXY(a, refLat)
    const pb = toLocalXY(b, refLat)
    return Math.hypot(pb.x - pa.x, pb.y - pa.y)
  }

  function pointToSegmentDistance(point, segA, segB) {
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
    return {
      distanceM: Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)),
      t,
    }
  }

  function findHazardsAlongRoute(routePoints, hazards) {
    if (routePoints.length < 2 || hazards.length === 0) return []
    const origin = routePoints[0]
    const destination = routePoints[routePoints.length - 1]
    const midpoint = {
      lat: (origin.lat + destination.lat) / 2,
      lng: (origin.lng + destination.lng) / 2,
    }
    const spanRadiusM = distanceMeters(origin, destination) / 2 + 50

    let minLat = Infinity
    let maxLat = -Infinity
    let minLng = Infinity
    let maxLng = -Infinity
    const cumM = [0]
    for (let i = 0; i < routePoints.length; i++) {
      const pt = routePoints[i]
      if (pt.lat < minLat) minLat = pt.lat
      if (pt.lat > maxLat) maxLat = pt.lat
      if (pt.lng < minLng) minLng = pt.lng
      if (pt.lng > maxLng) maxLng = pt.lng
      if (i > 0) cumM.push(cumM[i - 1] + distanceMeters(routePoints[i - 1], pt))
    }

    const matches = []
    for (const hazard of hazards) {
      const loc = hazard?.location
      if (!loc) continue
      const inDiameter = distanceMeters(midpoint, loc) <= spanRadiusM
      const inBbox =
        loc.lat >= minLat && loc.lat <= maxLat && loc.lng >= minLng && loc.lng <= maxLng
      if (!inDiameter && !inBbox) continue

      let bestDist = Infinity
      let bestAlong = 0
      for (let i = 0; i < routePoints.length - 1; i++) {
        const res = pointToSegmentDistance(loc, routePoints[i], routePoints[i + 1])
        if (res.distanceM < bestDist) {
          bestDist = res.distanceM
          bestAlong = cumM[i] + res.t * (cumM[i + 1] - cumM[i])
        }
      }
      matches.push({
        hazard,
        distanceFromRouteM: Math.round(bestDist),
        alongRouteKm: Number((bestAlong / 1000).toFixed(2)),
        onRoad: bestDist <= ON_ROAD_M,
      })
    }
    matches.sort((a, b) => a.alongRouteKm - b.alongRouteKm)
    return matches
  }

  function formatAhead(km) {
    if (km < 1) {
      return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m ahead`
    }
    return `${km.toFixed(1)} km ahead`
  }

  function showToast(message) {
    const existing = document.getElementById('wardline-route-toast')
    if (existing) existing.remove()
    const toast = document.createElement('div')
    toast.id = 'wardline-route-toast'
    toast.textContent = message
    toast.addEventListener('click', () => {
      widget.classList.remove('wl-collapsed')
      toast.remove()
    })
    document.body.appendChild(toast)
    setTimeout(() => toast.remove(), 9000)
  }

  async function fetchRoutePoints(origin, destination) {
    try {
      const osrmUrl =
        `https://router.project-osrm.org/route/v1/driving/` +
        `${origin.lng},${origin.lat};${destination.lng},${destination.lat}` +
        `?overview=full&geometries=geojson`
      const res = await fetch(osrmUrl)
      if (res.ok) {
        const data = await res.json()
        const coords = data?.routes?.[0]?.geometry?.coordinates || []
        if (coords.length >= 2) {
          return coords.map(([lng, lat]) => ({ lat, lng }))
        }
      }
    } catch {
      /* fall through to direct corridor */
    }
    return [origin, destination]
  }

  async function refresh() {
    let server = DEFAULT_SERVER
    let rainy = false
    let night = false
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        const stored = await chrome.storage.local.get([
          'wardlineServer',
          'wardlineRainy',
          'wardlineNight',
        ])
        if (stored.wardlineServer) server = stored.wardlineServer
        rainy = Boolean(stored.wardlineRainy)
        night = Boolean(stored.wardlineNight)
      }
    } catch {
      /* ignore */
    }

    const badge = document.getElementById('wl-badge')
    const body = document.getElementById('wl-body')
    if (!badge || !body) return

    const dir = parseDirectionsFromUrl(location.href)
    if (!dir) {
      // Quiet mode: don't spam travelers with city-wide hazards when no route is selected.
      badge.textContent = 'Quiet'
      badge.className = 'wl-badge wl-clear'
      body.innerHTML = `
        <div>No destination selected. Open <strong>Directions</strong> with a start and destination to check only your route for verified hazards.</div>
        <div class="wl-ftr">
          <span>Destination-only alerts</span>
          <a href="${server}/safety" target="_blank" rel="noreferrer">Route checker</a>
        </div>
      `
      return
    }

    try {
      const [routePoints, res] = await Promise.all([
        fetchRoutePoints(dir.origin, dir.destination),
        fetch(`${server}/api/public/hazards`),
      ])
      if (!res.ok) throw new Error('fetch failed')
      const data = await res.json()
      const matches = findHazardsAlongRoute(routePoints, data.hazards || [])

      if (matches.length === 0) {
        badge.textContent = 'Route clear'
        badge.className = 'wl-badge wl-clear'
        widget.classList.add('wl-collapsed')
        body.innerHTML = `
          <div>No municipal-verified hazards along your selected route. Safe to travel.</div>
          <div class="wl-ftr">
            <span>${data.resolvedCount || 0} cleared after repair</span>
            <a href="${server}/safety" target="_blank" rel="noreferrer">Route checker</a>
          </div>
        `
        return
      }

      badge.textContent = `${matches.length} on route`
      badge.className = 'wl-badge'
      widget.classList.remove('wl-collapsed')

      const sig = `${dir.origin.lat.toFixed(4)},${dir.origin.lng.toFixed(4)}->${dir.destination.lat.toFixed(4)},${dir.destination.lng.toFixed(4)}|${rainy}|${night}|${matches
        .map((m) => m.hazard.id)
        .sort()
        .join(',')}`
      if (sig !== lastNotifiedKey) {
        lastNotifiedKey = sig
        const first = matches[0]
        showToast(
          `Wardline alert: ${matches.length} verified hazard${matches.length === 1 ? '' : 's'} on your route (${formatAhead(first.alongRouteKm)})`,
        )
      }

      const itemsHtml = matches
        .slice(0, 5)
        .map(({ hazard: h, alongRouteKm, onRoad }) => {
          const tag =
            rainy && h.rainRisk
              ? 'Avoid in rain'
              : night && h.nightRisk
                ? 'No lights · Caution'
                : h.baseSeverity === 'avoid'
                  ? 'Avoid road'
                  : 'Caution'
          const place = onRoad ? 'On road' : 'Route area'
          return `
            <div class="wl-item">
              <strong>${escapeText(tag)} · ${place} · ${escapeText(formatAhead(alongRouteKm))}</strong>
              <span>${escapeText(h.title)} — ${escapeText(h.drivingAdvice)}</span>
              <a href="${h.googleMapsUrl}" target="_blank" rel="noreferrer">Focus spot →</a>
            </div>
          `
        })
        .join('')

      body.innerHTML = `
        ${itemsHtml}
        <div class="wl-ftr">
          <span>Hazards between start &amp; destination</span>
          <a href="${server}/safety" target="_blank" rel="noreferrer">Full route view</a>
        </div>
      `
    } catch {
      badge.textContent = 'Offline'
      badge.className = 'wl-badge wl-clear'
      body.textContent = 'Unable to reach Wardline hazards feed.'
    }
  }

  void refresh()
  let lastUrl = location.href
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href
      void refresh()
    }
  }, 3000)
  setInterval(() => void refresh(), 30_000)
})()
