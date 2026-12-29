import { createFileRoute } from '@tanstack/react-router'
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  CloudRain,
  ExternalLink,
  Loader2,
  LocateFixed,
  Moon,
  Navigation,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CategoryBadge } from '../components/CivicBadges'
import { PlaceSearchBox } from '../components/PlaceSearchBox'
import { WardMap } from '../components/WardMap'
import {
  requestCurrentLocation,
  reverseGeocode,
  type LiveFix,
} from '../lib/geolocation'
import { googleRouteDirectionsUrl } from '../lib/googleMaps'
import {
  computeEffectiveSeverity,
  getConditionLabel,
  type HazardsFeedResponse,
} from '../lib/hazards'
import {
  computeRoute,
  findHazardsAlongRoute,
  formatAheadDistance,
  formatRouteAlertMessage,
  type ComputedRoute,
  type RouteHazardMatch,
} from '../lib/routeSafety'
import { formatTimeAgo } from '../lib/routing'
import type { GeoPoint, Issue } from '../lib/types'

export const Route = createFileRoute('/safety')({ component: SafetyPage })

interface SelectedPoint {
  label: string
  location: GeoPoint
}

function SafetyPage() {
  const [feed, setFeed] = useState<HazardsFeedResponse | null>(null)
  const [loadingFeed, setLoadingFeed] = useState(true)
  const [rainy, setRainy] = useState(false)
  const [night, setNight] = useState(false)

  const [origin, setOrigin] = useState<SelectedPoint | null>(null)
  const [destination, setDestination] = useState<SelectedPoint | null>(null)
  const [liveFix, setLiveFix] = useState<LiveFix | null>(null)
  const [locating, setLocating] = useState(false)
  const [geoMsg, setGeoMsg] = useState('')

  const [routing, setRouting] = useState(false)
  const [confirmedRoute, setConfirmedRoute] = useState<ComputedRoute | null>(
    null,
  )
  const [confirmedOriginLabel, setConfirmedOriginLabel] = useState('')
  const [confirmedDestLabel, setConfirmedDestLabel] = useState('')
  const [routeError, setRouteError] = useState('')

  const [notifyEnabled, setNotifyEnabled] = useState(false)
  const [notifyNote, setNotifyNote] = useState('')
  const lastNotifiedKeyRef = useRef('')

  const loadFeed = useCallback(async () => {
    try {
      const res = await fetch('/api/public/hazards')
      if (!res.ok) return
      const data = (await res.json()) as HazardsFeedResponse
      setFeed(data)
    } finally {
      setLoadingFeed(false)
    }
  }, [])

  useEffect(() => {
    void loadFeed()
    const id = setInterval(() => void loadFeed(), 30_000)
    return () => clearInterval(id)
  }, [loadFeed])

  const handleUseMyLocation = async () => {
    setGeoMsg('')
    setLocating(true)
    try {
      const fix = await requestCurrentLocation()
      setLiveFix(fix)
      let label = 'My live location'
      try {
        const rev = await reverseGeocode(fix.location)
        label = rev.address || rev.locality || label
      } catch {
        // Keep friendly fallback label
      }
      setOrigin({ label, location: fix.location })
      setRouteError('')
    } catch {
      setGeoMsg(
        'Could not access live GPS. Check browser location permission or search your start location manually.',
      )
    } finally {
      setLocating(false)
    }
  }

  const handleToggleNotifications = async () => {
    setNotifyNote('')
    if (notifyEnabled) {
      setNotifyEnabled(false)
      return
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifyNote('Browser notifications are not supported on this device.')
      return
    }
    if (Notification.permission === 'granted') {
      setNotifyEnabled(true)
      return
    }
    if (Notification.permission === 'denied') {
      setNotifyNote(
        'Notifications are blocked in your browser settings. You will still see alerts right on this page.',
      )
      return
    }
    const perm = await Notification.requestPermission()
    if (perm === 'granted') {
      setNotifyEnabled(true)
    } else {
      setNotifyNote(
        'Notification permission was not granted. Alerts will still appear here when your route hits a verified hazard.',
      )
    }
  }

  const handleConfirmRoute = async () => {
    if (!origin || !destination) {
      setRouteError('Please select both your start location and destination.')
      return
    }
    setRouteError('')
    setRouting(true)
    try {
      const route = await computeRoute(origin.location, destination.location)
      setConfirmedRoute(route)
      setConfirmedOriginLabel(origin.label)
      setConfirmedDestLabel(destination.label)
      lastNotifiedKeyRef.current = ''
      await loadFeed()
    } catch {
      setRouteError('Could not compute the route right now. Please try again.')
    } finally {
      setRouting(false)
    }
  }

  const handleClearRoute = () => {
    setConfirmedRoute(null)
    setConfirmedOriginLabel('')
    setConfirmedDestLabel('')
    setRouteError('')
    lastNotifiedKeyRef.current = ''
  }

  const routeMatches: RouteHazardMatch[] = useMemo(() => {
    if (!confirmedRoute || !feed?.hazards) return []
    return findHazardsAlongRoute(confirmedRoute.points, feed.hazards)
  }, [confirmedRoute, feed])

  // Fire ONE deduplicated native browser notification ONLY when the confirmed
  // route intersects municipal-verified hazards.
  useEffect(() => {
    if (!confirmedRoute || !notifyEnabled || routeMatches.length === 0) return
    if (typeof window === 'undefined' || !('Notification' in window)) return
    if (Notification.permission !== 'granted') return

    const signature = `${confirmedOriginLabel}->${confirmedDestLabel}|${rainy}|${night}|${routeMatches
      .map((m) => m.hazard.id)
      .sort()
      .join(',')}`
    if (signature === lastNotifiedKeyRef.current) return
    lastNotifiedKeyRef.current = signature

    const first = routeMatches[0]
    const title =
      routeMatches.length === 1
        ? `Wardline route alert · ${confirmedDestLabel}`
        : `Wardline: ${routeMatches.length} verified hazards on your route`
    const body =
      routeMatches.length === 1
        ? formatRouteAlertMessage(first, { rainy, night })
        : `${formatRouteAlertMessage(first, { rainy, night })} (+${routeMatches.length - 1} more)`

    try {
      new Notification(title, { body })
    } catch {
      // Ignore notification construction errors in restricted contexts
    }
  }, [
    confirmedRoute,
    confirmedOriginLabel,
    confirmedDestLabel,
    notifyEnabled,
    rainy,
    night,
    routeMatches,
  ])

  const mapIssues: Issue[] = useMemo(
    () =>
      routeMatches.map(({ hazard: h }) => {
        const sev = computeEffectiveSeverity(h, { rainy, night })
        return {
          id: h.id,
          title: h.title,
          category: h.category,
          department: h.department,
          priority: sev === 'avoid' ? 'critical' : 'high',
          status: h.status,
          assignee: '',
          ward: h.ward,
          address: h.address,
          location: h.location,
          bucket: '',
          reportIds: Array.from(
            { length: h.reportCount },
            (_, i) => `${h.id}-${i}`,
          ),
          slaHours: 24,
          // Color map pin red for "avoid", amber for "caution"
          openedAt: new Date(
            Date.now() - (sev === 'avoid' ? 30 : 21) * 3_600_000,
          ).toISOString(),
          slaDueAt: new Date(
            Date.now() + (sev === 'avoid' ? -2 : 2) * 3_600_000,
          ).toISOString(),
          history: [],
        }
      }),
    [routeMatches, rainy, night],
  )

  const avoidCount = routeMatches.filter(
    (m) => computeEffectiveSeverity(m.hazard, { rainy, night }) === 'avoid',
  ).length

  const allVerified = feed?.hazards ?? []

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-brand">
            Destination-Only Road Alerts
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl">
            Check your route before you travel
          </h1>
          <p className="mt-2 max-w-2xl text-ink-2">
            Confirm your start location and destination. You will{' '}
            <strong>only</strong> receive an alert if your selected route passes
            through a municipal-verified pothole, waterlogging spot, or unlit
            street.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadFeed()}
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-4 py-2 text-xs font-semibold text-ink-2 hover:border-brand hover:text-brand"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Sync live feed
        </button>
      </div>

      {/* Route planner & confirmation card */}
      <section className="mt-6 rounded-2xl border border-line bg-card p-5 sm:p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-3">
                A · Your location
              </label>
              <button
                type="button"
                onClick={() => void handleUseMyLocation()}
                disabled={locating}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 hover:underline disabled:opacity-60 dark:text-sky-400"
              >
                {locating ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <LocateFixed className="h-3 w-3" />
                )}
                Use my live GPS
              </button>
            </div>
            <PlaceSearchBox
              bias={liveFix?.location}
              ariaLabel="Start location"
              placeholder="Enter starting point or click Use my live GPS…"
              selectedLabel={origin?.label}
              onSelectPlace={(p) => {
                setOrigin({ label: p.label, location: p.location })
                setRouteError('')
              }}
              onClear={() => setOrigin(null)}
            />
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-3">
              B · Destination
            </label>
            <PlaceSearchBox
              bias={origin?.location ?? liveFix?.location}
              ariaLabel="Destination"
              placeholder="Where are you heading? (e.g. Patia Square, Airport…)"
              selectedLabel={destination?.label}
              onSelectPlace={(p) => {
                setDestination({ label: p.label, location: p.location })
                setRouteError('')
              }}
              onClear={() => setDestination(null)}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setRainy((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              rainy
                ? 'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300'
                : 'border-line bg-paper text-ink-2 hover:text-ink'
            }`}
          >
            <CloudRain className="h-3.5 w-3.5" />
            Rainy day {rainy ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => setNight((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              night
                ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                : 'border-line bg-paper text-ink-2 hover:text-ink'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            Night driving {night ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => void handleToggleNotifications()}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              notifyEnabled
                ? 'border-brand bg-brand-tint/60 text-brand'
                : 'border-line bg-paper text-ink-2 hover:text-ink'
            }`}
          >
            {notifyEnabled ? (
              <Bell className="h-3.5 w-3.5" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
            Route alert notifications {notifyEnabled ? 'ON' : 'OFF'}
          </button>

          <div className="ml-auto flex items-center gap-2">
            {confirmedRoute && (
              <button
                type="button"
                onClick={handleClearRoute}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-3.5 py-2 text-xs font-semibold text-ink-2 hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
                Clear route
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleConfirmRoute()}
              disabled={routing || !origin || !destination}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white transition-opacity disabled:opacity-50 dark:text-[#0e1312]"
            >
              {routing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Navigation className="h-3.5 w-3.5" />
              )}
              Confirm route &amp; check safety
            </button>
          </div>
        </div>

        {(geoMsg || routeError || notifyNote) && (
          <div className="mt-3 space-y-1.5">
            {geoMsg && (
              <p className="rounded-xl border border-accent/40 bg-accent-tint/50 px-3 py-2 text-xs text-ink">
                {geoMsg}
              </p>
            )}
            {routeError && (
              <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {routeError}
              </p>
            )}
            {notifyNote && (
              <p className="rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink-2">
                {notifyNote}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Main state: quiet prompt before route confirmed, targeted results after */}
      {!confirmedRoute ? (
        <section className="mt-6 rounded-2xl border border-dashed border-line bg-card p-8 text-center sm:p-10">
          <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-brand" />
          <h2 className="font-display text-2xl">No unnecessary alerts shown</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-ink-2">
            Pick your start location and destination above, then click{' '}
            <strong>Confirm route &amp; check safety</strong>. We check only the
            roads along your path against municipal-verified issues and stay
            silent if your trip is clear.
          </p>
        </section>
      ) : (
        <>
          {/* Route outcome banner */}
          <div
            className={`mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 sm:p-5 ${
              routeMatches.length > 0
                ? 'border-red-500/40 bg-red-500/10'
                : 'border-brand/40 bg-brand-tint/50'
            }`}
          >
            <div className="flex items-start gap-3">
              {routeMatches.length > 0 ? (
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-600 dark:text-red-400" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-brand" />
              )}
              <div>
                <h2 className="font-display text-xl text-ink">
                  {routeMatches.length > 0
                    ? `${routeMatches.length} municipal-verified hazard${routeMatches.length === 1 ? '' : 's'} on your route`
                    : 'Your route is clear — safe to travel'}
                </h2>
                <p className="mt-0.5 text-xs text-ink-2">
                  <strong>{confirmedOriginLabel}</strong> →{' '}
                  <strong>{confirmedDestLabel}</strong> ·{' '}
                  {confirmedRoute.distanceKm.toFixed(1)} km
                  {confirmedRoute.durationMin != null
                    ? ` · ~${confirmedRoute.durationMin} min`
                    : ''}{' '}
                  ·{' '}
                  {confirmedRoute.source === 'google'
                    ? 'Google Maps route'
                    : confirmedRoute.source === 'osrm'
                      ? 'Road route'
                      : 'Direct corridor estimate'}
                  {routeMatches.length > 0 && avoidCount > 0
                    ? ` · ${avoidCount} avoid under current conditions`
                    : ''}
                </p>
              </div>
            </div>

            <a
              href={googleRouteDirectionsUrl(
                confirmedRoute.origin,
                confirmedRoute.destination,
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white dark:text-[#0e1312]"
            >
              Open route in Google Maps
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Map + ONLY hazards along this route */}
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <WardMap
                defaultView="pins"
                issues={mapIssues}
                routePath={confirmedRoute.points}
                routeOrigin={confirmedRoute.origin}
                routeDestination={confirmedRoute.destination}
                liveLocation={liveFix?.location ?? null}
                liveAccuracyM={liveFix?.accuracyM}
              />
              <p className="mt-2 text-xs text-ink-3">
                Showing every verified hazard between your start location and
                destination (no 100 m cap from the road line). Hazards outside
                your trip area are hidden.
              </p>
            </div>

            <div className="space-y-3 lg:col-span-5">
              <h2 className="font-display text-2xl">
                {routeMatches.length > 0
                  ? `Hazards along your path (${routeMatches.length})`
                  : 'Route safety summary'}
              </h2>

              {loadingFeed ? (
                <p className="rounded-2xl border border-line bg-card p-6 text-sm text-ink-2">
                  Checking live hazard feed…
                </p>
              ) : routeMatches.length === 0 ? (
                <div className="rounded-2xl border border-line bg-card p-6 text-center">
                  <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-brand" />
                  <p className="font-display text-xl">No hazards on this path</p>
                  <p className="mt-1 text-xs text-ink-2">
                    None of the active municipal-verified potholes, waterlogging
                    spots, or unlit streets fall along your selected route.
                    {feed?.resolvedCount
                      ? ` (${feed.resolvedCount} past issues have already been cleared.)`
                      : ''}
                  </p>
                </div>
              ) : (
                routeMatches.map((match) => {
                  const h = match.hazard
                  const sev = computeEffectiveSeverity(h, { rainy, night })
                  const label = getConditionLabel(h, { rainy, night })
                  return (
                    <article
                      key={h.id}
                      className="rounded-2xl border border-line bg-card p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                            sev === 'avoid'
                              ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          <AlertTriangle className="h-3 w-3" />
                          {sev === 'avoid' ? 'Avoid road' : 'Caution'} · {label}
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-ink-2">
                          {match.onRoad ? 'On road' : 'In route area'} ·{' '}
                          {formatAheadDistance(match.alongRouteKm)}
                        </span>
                      </div>

                      <h3 className="mt-2 font-display text-lg leading-snug text-ink">
                        {h.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-ink-2">{h.address}</p>

                      <p className="mt-2 rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink">
                        {h.drivingAdvice}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CategoryBadge category={h.category} />
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-brand">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Verified · {formatTimeAgo(h.verifiedAt)}
                          </span>
                        </div>
                        <a
                          href={h.googleMapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                        >
                          View spot <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </article>
                  )
                })
              )}
            </div>
          </div>
        </>
      )}

      {/* Optional collapsed city-wide reference for municipal staff / judges */}
      <details className="mt-8 rounded-2xl border border-line bg-card p-4">
        <summary className="cursor-pointer select-none text-xs font-semibold text-ink-2 hover:text-ink">
          View all municipal-verified hazards city-wide ({allVerified.length}{' '}
          active · {feed?.resolvedCount ?? 0} cleared)
        </summary>
        <div className="mt-4">
          {allVerified.length === 0 ? (
            <p className="text-xs text-ink-2">
              No active municipal-verified hazards right now.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {allVerified.map((h) => (
                <div
                  key={h.id}
                  className="rounded-xl border border-line bg-paper p-3 text-xs"
                >
                  <p className="font-semibold text-ink">{h.title}</p>
                  <p className="mt-0.5 text-ink-2">{h.address}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <CategoryBadge category={h.category} />
                    <a
                      href={h.googleMapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-brand hover:underline"
                    >
                      Map →
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </details>

      {/* Chrome extension setup banner */}
      <section className="mt-8 rounded-2xl border border-brand/30 bg-brand-tint/45 p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
              <Puzzle className="h-3.5 w-3.5" />
              Google Maps Chrome Extension (Manifest V3)
            </p>
            <h2 className="font-display text-2xl sm:text-3xl">
              Route-only alerts directly inside Google Maps
            </h2>
            <p className="text-sm text-ink-2">
              The included Chrome Extension stays quiet during normal browsing.
              When you open <strong>Directions</strong> to a destination in
              Google Maps, it checks that exact path and notifies you{' '}
              <strong>only</strong> if a municipal-verified hazard lies on your
              way—clearing automatically after repairs.
            </p>
            <ol className="list-decimal space-y-1 pl-5 pt-1 text-xs text-ink">
              <li>
                Open <code>chrome://extensions</code> and turn on{' '}
                <strong>Developer mode</strong>.
              </li>
              <li>
                Click <strong>Load unpacked</strong> and select the{' '}
                <code>wardline-civic-tracker/extension</code> folder.
              </li>
              <li>
                Open Google Maps, set a start point and destination in{' '}
                <strong>Directions</strong>, and watch Wardline check only your
                route.
              </li>
            </ol>
          </div>
          <a
            href="/api/public/hazards"
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-xs font-semibold text-white dark:text-[#0e1312]"
          >
            View live JSON API feed
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>
    </div>
  )
}
