/**
 * Lightweight Google Maps JavaScript API loader (no extra npm packages needed).
 * Activates automatically when VITE_GOOGLE_MAPS_API_KEY is set in .env.
 * When unset, WardMap seamlessly uses the keyless Google Maps embed + Ward Pins view.
 */

export function getGoogleMapsApiKey(): string | undefined {
  const key = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim()
  return key ? key : undefined
}

export function hasGoogleMapsApiKey(): boolean {
  return Boolean(getGoogleMapsApiKey())
}

export function googleEmbedUrl(
  lat: number,
  lng: number,
  zoom = 16,
  mode: 'roadmap' | 'satellite' = 'roadmap',
): string {
  const t = mode === 'satellite' ? 'k' : 'm'
  return `https://maps.google.com/maps?q=${lat},${lng}&z=${zoom}&t=${t}&output=embed`
}

export function googleDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
}

export function googleRouteDirectionsUrl(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&travelmode=driving`
}

let loadPromise: Promise<GoogleMapsNamespace> | null = null

export interface GoogleLatLng {
  lat: () => number
  lng: () => number
}

export interface GoogleMapInstance {
  setCenter: (loc: { lat: number; lng: number }) => void
  setZoom: (z: number) => void
  setMapTypeId: (id: 'roadmap' | 'hybrid' | 'satellite') => void
  addListener: (
    event: string,
    handler: (ev?: { latLng?: GoogleLatLng }) => void,
  ) => { remove: () => void }
}

export interface GoogleMarkerInstance {
  setMap: (map: GoogleMapInstance | null) => void
  setPosition: (loc: { lat: number; lng: number }) => void
  addListener: (event: string, handler: () => void) => { remove: () => void }
}

export interface GoogleMapsNamespace {
  Map: new (
    el: HTMLElement,
    opts: Record<string, unknown>,
  ) => GoogleMapInstance
  Marker: new (opts: Record<string, unknown>) => GoogleMarkerInstance
  Circle: new (opts: Record<string, unknown>) => {
    setMap: (map: GoogleMapInstance | null) => void
  }
  Polyline: new (opts: Record<string, unknown>) => {
    setMap: (map: GoogleMapInstance | null) => void
  }
  InfoWindow: new (opts: { content: string }) => {
    open: (opts: { map: GoogleMapInstance; anchor: GoogleMarkerInstance }) => void
  }
  DirectionsService?: new () => {
    route: (
      req: {
        origin: { lat: number; lng: number }
        destination: { lat: number; lng: number }
        travelMode: string
      },
      cb: (
        res: {
          routes?: Array<{
            overview_path?: GoogleLatLng[]
            legs?: Array<{
              distance?: { value?: number }
              duration?: { value?: number }
            }>
          }>
        } | null,
        status: string,
      ) => void,
    ) => void
  }
  SymbolPath: { CIRCLE: unknown }
}

export function loadGoogleMapsJs(): Promise<GoogleMapsNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Maps requires a browser'))
  }
  const win = window as unknown as { google?: { maps?: GoogleMapsNamespace } }
  if (win.google?.maps?.Map) {
    return Promise.resolve(win.google.maps)
  }
  const apiKey = getGoogleMapsApiKey()
  if (!apiKey) {
    return Promise.reject(new Error('VITE_GOOGLE_MAPS_API_KEY not configured'))
  }
  if (loadPromise) return loadPromise

  loadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-wardline-gmaps]',
    )
    if (existing) {
      existing.addEventListener('load', () => {
        if (win.google?.maps?.Map) resolve(win.google.maps)
        else reject(new Error('Google Maps failed to initialize'))
      })
      existing.addEventListener('error', () =>
        reject(new Error('Failed to load Google Maps script')),
      )
      return
    }

    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey,
    )}&v=weekly`
    script.async = true
    script.defer = true
    script.dataset.wardlineGmaps = '1'
    script.onload = () => {
      if (win.google?.maps?.Map) resolve(win.google.maps)
      else reject(new Error('Google Maps failed to initialize'))
    }
    script.onerror = () => {
      loadPromise = null
      reject(new Error('Failed to load Google Maps script'))
    }
    document.head.appendChild(script)
  })

  return loadPromise
}
