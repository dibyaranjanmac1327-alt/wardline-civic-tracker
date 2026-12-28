import { getGoogleMapsApiKey } from './googleMaps'
import type { GeoPoint, Ward } from './types'

export type GeoStatus =
  | 'idle'
  | 'locating'
  | 'watching'
  | 'ready'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'error'

export interface LiveFix {
  location: GeoPoint
  accuracyM: number
  timestamp: number
  heading: number | null
  speed: number | null
}

export interface ReverseGeocodeResult {
  address: string
  locality: string
  postcode?: string
  provider?: 'google' | 'photon+bigdatacloud' | 'bigdatacloud' | 'photon' | 'nominatim' | 'coords'
  rawDisplayName?: string
}

export interface PlaceSuggestion {
  id: string
  label: string
  sublabel: string
  location: GeoPoint
}

const geocodeCache = new Map<string, ReverseGeocodeResult>()

function roundCoordKey(loc: GeoPoint): string {
  // ~11 m precision cache key to avoid spamming geocoders
  return `${loc.lat.toFixed(4)},${loc.lng.toFixed(4)}`
}

export function isGeolocationSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'geolocation' in navigator
  )
}

export function mapGeoError(err: GeolocationPositionError): {
  status: GeoStatus
  message: string
} {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return {
        status: 'denied',
        message:
          'Location permission denied. Allow location access in your browser settings, search for your place name above, or click the map.',
      }
    case err.POSITION_UNAVAILABLE:
      return {
        status: 'unavailable',
        message:
          'GPS position is currently unavailable. Search for your place name above or pick a pin on the map.',
      }
    case err.TIMEOUT:
      return {
        status: 'timeout',
        message:
          'Location request timed out. Try searching your place name or click "Use my live location" again.',
      }
    default:
      return {
        status: 'error',
        message: 'Could not determine your live location.',
      }
  }
}

export function toLiveFix(pos: GeolocationPosition): LiveFix {
  return {
    location: {
      lat: Number(pos.coords.latitude.toFixed(6)),
      lng: Number(pos.coords.longitude.toFixed(6)),
    },
    accuracyM: Math.round(pos.coords.accuracy),
    timestamp: pos.timestamp,
    heading: pos.coords.heading,
    speed: pos.coords.speed,
  }
}

export function requestCurrentLocation(): Promise<LiveFix> {
  return new Promise((resolve, reject) => {
    if (!isGeolocationSupported()) {
      reject(new Error('Geolocation is not supported by this browser.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(toLiveFix(pos)),
      (err) => reject(err),
      {
        enableHighAccuracy: true,
        timeout: 12_000,
        maximumAge: 5_000,
      },
    )
  })
}

async function reverseWithGoogle(
  loc: GeoPoint,
  apiKey: string,
  signal?: AbortSignal,
): Promise<ReverseGeocodeResult | null> {
  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${loc.lat},${loc.lng}&key=${encodeURIComponent(
        apiKey,
      )}`,
      { signal },
    )
    if (!res.ok) return null
    const data = (await res.json()) as {
      status?: string
      results?: Array<{
        formatted_address?: string
        address_components?: Array<{ long_name: string; types: string[] }>
      }>
    }
    const top = data.results?.[0]
    if (!top?.formatted_address) return null
    const comps = top.address_components ?? []
    const get = (type: string) =>
      comps.find((c) => c.types.includes(type))?.long_name
    return {
      address: top.formatted_address,
      locality:
        get('sublocality') ||
        get('neighborhood') ||
        get('locality') ||
        get('administrative_area_level_2') ||
        'Local Area',
      postcode: get('postal_code'),
      provider: 'google',
      rawDisplayName: top.formatted_address,
    }
  } catch {
    return null
  }
}

async function reverseWithBigDataCloud(
  loc: GeoPoint,
  signal?: AbortSignal,
): Promise<ReverseGeocodeResult | null> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        loc.lat,
      )}&longitude=${encodeURIComponent(loc.lng)}&localityLanguage=en`,
      { signal },
    )
    if (!res.ok) return null
    const data = (await res.json()) as {
      locality?: string
      city?: string
      principalSubdivision?: string
      postcode?: string
      countryName?: string
      localityInfo?: {
        informative?: Array<{ name?: string; description?: string; order?: number }>
      }
    }
    const parts = Array.from(
      new Set(
        [
          data.locality,
          data.city,
          data.principalSubdivision,
          data.postcode,
        ].filter(Boolean) as string[],
      ),
    )
    if (parts.length === 0) return null
    return {
      address: parts.join(', '),
      locality: data.locality || data.city || 'Local Area',
      postcode: data.postcode,
      provider: 'bigdatacloud',
    }
  } catch {
    return null
  }
}

async function reverseWithPhoton(
  loc: GeoPoint,
  signal?: AbortSignal,
): Promise<ReverseGeocodeResult | null> {
  try {
    const res = await fetch(
      `https://photon.komoot.io/reverse?lon=${encodeURIComponent(
        loc.lng,
      )}&lat=${encodeURIComponent(loc.lat)}&lang=en`,
      { signal },
    )
    if (!res.ok) return null
    const data = (await res.json()) as {
      features?: Array<{
        properties?: {
          name?: string
          housenumber?: string
          street?: string
          district?: string
          city?: string
          county?: string
          state?: string
          postcode?: string
        }
      }>
    }
    const p = data.features?.[0]?.properties
    if (!p) return null
    const parts = Array.from(
      new Set(
        [
          p.name,
          [p.housenumber, p.street].filter(Boolean).join(' '),
          p.district,
          p.city || p.county,
          p.state,
          p.postcode,
        ].filter(Boolean) as string[],
      ),
    )
    if (parts.length === 0) return null
    return {
      address: parts.join(', '),
      locality: p.district || p.city || p.county || p.name || 'Local Area',
      postcode: p.postcode,
      provider: 'photon',
    }
  } catch {
    return null
  }
}

async function reverseWithNominatim(
  loc: GeoPoint,
  signal?: AbortSignal,
): Promise<ReverseGeocodeResult | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        loc.lat,
      )}&lon=${encodeURIComponent(loc.lng)}&zoom=18&addressdetails=1`,
      { signal, headers: { Accept: 'application/json' } },
    )
    if (!res.ok) return null
    const data = (await res.json()) as {
      display_name?: string
      address?: Record<string, string | undefined>
    }
    const addr = data.address ?? {}
    const parts = Array.from(
      new Set(
        [
          addr.amenity || addr.building || addr.house_number,
          addr.road || addr.pedestrian || addr.footway || addr.neighbourhood,
          addr.suburb || addr.quarter || addr.city_district,
          addr.city || addr.town || addr.village || addr.county,
          addr.state,
          addr.postcode,
        ].filter(Boolean) as string[],
      ),
    )
    const address =
      parts.length > 0 ? parts.join(', ') : data.display_name || ''
    if (!address) return null
    return {
      address,
      locality:
        addr.suburb ||
        addr.neighbourhood ||
        addr.city ||
        addr.town ||
        addr.village ||
        'Local Area',
      postcode: addr.postcode,
      provider: 'nominatim',
      rawDisplayName: data.display_name,
    }
  } catch {
    return null
  }
}

/**
 * Multi-provider reverse geocoding so users reliably get a real street / place name
 * instead of raw latitude/longitude:
 *  1. Google Maps Geocoding API (when VITE_GOOGLE_MAPS_API_KEY is set)
 *  2. Photon (exact street/building) + BigDataCloud (fast CORS-safe locality/city/PIN) in parallel
 *  3. OpenStreetMap Nominatim backup
 */
export async function reverseGeocode(
  loc: GeoPoint,
  signal?: AbortSignal,
): Promise<ReverseGeocodeResult> {
  const key = roundCoordKey(loc)
  const cached = geocodeCache.get(key)
  if (cached) return cached

  const googleKey = getGoogleMapsApiKey()
  if (googleKey) {
    const g = await reverseWithGoogle(loc, googleKey, signal)
    if (g) {
      geocodeCache.set(key, g)
      return g
    }
  }

  const [photon, bdc] = await Promise.all([
    reverseWithPhoton(loc, signal),
    reverseWithBigDataCloud(loc, signal),
  ])

  let resolved: ReverseGeocodeResult | null = null
  if (photon && bdc) {
    // Merge exact street/landmark from Photon with reliable city/PIN from BigDataCloud
    const mergedParts = Array.from(
      new Set(
        [...photon.address.split(', '), ...bdc.address.split(', ')].filter(
          Boolean,
        ),
      ),
    )
    resolved = {
      address: mergedParts.slice(0, 6).join(', '),
      locality: photon.locality || bdc.locality,
      postcode: photon.postcode || bdc.postcode,
      provider: 'photon+bigdatacloud',
    }
  } else if (photon) {
    resolved = photon
  } else if (bdc) {
    resolved = bdc
  } else {
    resolved = await reverseWithNominatim(loc, signal)
  }

  if (resolved) {
    geocodeCache.set(key, resolved)
    return resolved
  }

  return {
    address: `Lat ${loc.lat.toFixed(5)}, Lng ${loc.lng.toFixed(5)}`,
    locality: 'Live GPS pin',
    provider: 'coords',
  }
}

/**
 * Search any place, street, landmark, or city by name.
 * Uses Google Geocoding API when VITE_GOOGLE_MAPS_API_KEY is set,
 * otherwise free CORS-friendly Photon (Komoot) with Nominatim backup.
 */
export async function searchPlaces(
  query: string,
  bias?: GeoPoint,
  signal?: AbortSignal,
): Promise<PlaceSuggestion[]> {
  const q = query.trim()
  if (q.length < 2) return []

  const googleKey = getGoogleMapsApiKey()
  if (googleKey) {
    try {
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
          q,
        )}&key=${encodeURIComponent(googleKey)}`,
        { signal },
      )
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{
            place_id?: string
            formatted_address?: string
            geometry?: { location?: { lat: number; lng: number } }
          }>
        }
        const items = (data.results ?? [])
          .filter((r) => r.formatted_address && r.geometry?.location)
          .slice(0, 5)
          .map((r, i) => {
            const parts = (r.formatted_address ?? '').split(', ')
            return {
              id: r.place_id ?? `g-${i}`,
              label: parts[0] || r.formatted_address || q,
              sublabel: parts.slice(1).join(', '),
              location: {
                lat: Number(r.geometry!.location!.lat.toFixed(6)),
                lng: Number(r.geometry!.location!.lng.toFixed(6)),
              },
            }
          })
        if (items.length > 0) return items
      }
    } catch {
      /* fall through to free search */
    }
  }

  // Photon (free, CORS-friendly, supports location bias)
  try {
    const biasParam = bias ? `&lat=${bias.lat}&lon=${bias.lng}` : ''
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=5&lang=en${biasParam}`,
      { signal },
    )
    if (res.ok) {
      const data = (await res.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] }
          properties?: {
            osm_id?: number
            name?: string
            street?: string
            district?: string
            city?: string
            state?: string
            country?: string
            postcode?: string
          }
        }>
      }
      const items = (data.features ?? [])
        .filter((f) => f.geometry?.coordinates)
        .map((f, i) => {
          const [lng, lat] = f.geometry!.coordinates!
          const p = f.properties ?? {}
          const label =
            p.name || p.street || p.district || p.city || 'Selected place'
          const sublabel = Array.from(
            new Set(
              [p.street, p.district, p.city, p.state, p.postcode, p.country].filter(
                (v): v is string => Boolean(v && v !== label),
              ),
            ),
          ).join(', ')
          return {
            id: `p-${p.osm_id ?? i}`,
            label,
            sublabel,
            location: {
              lat: Number(lat.toFixed(6)),
              lng: Number(lng.toFixed(6)),
            },
          }
        })
      if (items.length > 0) return items
    }
  } catch {
    /* fall through to Nominatim */
  }

  // Nominatim backup
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
        q,
      )}&limit=5`,
      { signal, headers: { Accept: 'application/json' } },
    )
    if (!res.ok) return []
    const data = (await res.json()) as Array<{
      place_id: number
      display_name: string
      lat: string
      lon: string
    }>
    return data.slice(0, 5).map((item) => {
      const parts = item.display_name.split(', ')
      return {
        id: `n-${item.place_id}`,
        label: parts[0] || item.display_name,
        sublabel: parts.slice(1).join(', '),
        location: {
          lat: Number(Number(item.lat).toFixed(6)),
          lng: Number(Number(item.lon).toFixed(6)),
        },
      }
    })
  } catch {
    return []
  }
}

export function formatCoords(loc: GeoPoint): string {
  return `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`
}

export function googleMapsUrl(loc: GeoPoint): string {
  return `https://www.google.com/maps?q=${loc.lat},${loc.lng}`
}

export function osmUrl(loc: GeoPoint): string {
  return `https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=18/${loc.lat}/${loc.lng}`
}

export function formatAccuracy(accuracyM?: number): string {
  if (accuracyM == null || !Number.isFinite(accuracyM)) return 'GPS'
  if (accuracyM < 1000) return `±${Math.round(accuracyM)} m`
  return `±${(accuracyM / 1000).toFixed(1)} km`
}

/** Decide whether coordinates fall near one of the demo wards (~5.5 km) or represent an external real-world location. */
export function resolveWardForLocation(
  loc: GeoPoint,
  wards: Ward[],
): { wardId: string; isExternal: boolean; label: string } {
  let nearest = wards[0]
  let minDegSq = Infinity
  for (const w of wards) {
    const d = (w.center.lat - loc.lat) ** 2 + (w.center.lng - loc.lng) ** 2
    if (d < minDegSq) {
      minDegSq = d
      nearest = w
    }
  }
  if (minDegSq <= 0.05 * 0.05) {
    return { wardId: nearest.id, isExternal: false, label: nearest.name }
  }
  return {
    wardId: 'LIVE-GPS',
    isExternal: true,
    label: 'Live Resident Location (Outside demo zone)',
  }
}

/* ---------------- Web Mercator slippy-tile math ---------------- */

export const TILE_SIZE = 256

export function latLngToWorldPx(loc: GeoPoint, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom
  const x = ((loc.lng + 180) / 360) * scale
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, loc.lat))
  const sinLat = Math.sin((clampedLat * Math.PI) / 180)
  const y =
    (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale
  return { x, y }
}

export function worldPxToLatLng(x: number, y: number, zoom: number): GeoPoint {
  const scale = TILE_SIZE * 2 ** zoom
  const lng = (x / scale) * 360 - 180
  const n = Math.PI - (2 * Math.PI * y) / scale
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))
  return {
    lat: Number(Math.max(-85, Math.min(85, lat)).toFixed(6)),
    lng: Number(Math.max(-180, Math.min(180, lng)).toFixed(6)),
  }
}

export function metersToPxAtLat(
  meters: number,
  lat: number,
  zoom: number,
): number {
  const metersPerPx =
    (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom
  return meters / Math.max(0.01, metersPerPx)
}
