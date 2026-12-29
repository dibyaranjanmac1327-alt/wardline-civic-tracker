import { createFileRoute } from '@tanstack/react-router'
import {
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  ExternalLink,
  LocateFixed,
  Moon,
  Puzzle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { CategoryBadge } from '../components/CivicBadges'
import { WardMap } from '../components/WardMap'
import { distanceMeters, formatDistance } from '../lib/duplicates'
import { requestCurrentLocation, type LiveFix } from '../lib/geolocation'
import {
  computeEffectiveSeverity,
  getConditionLabel,
  type HazardsFeedResponse,
} from '../lib/hazards'
import { formatTimeAgo } from '../lib/routing'
import type { GeoPoint, Issue } from '../lib/types'

export const Route = createFileRoute('/safety')({ component: SafetyPage })

function SafetyPage() {
  const [feed, setFeed] = useState<HazardsFeedResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [rainy, setRainy] = useState(false)
  const [night, setNight] = useState(false)
  const [liveFix, setLiveFix] = useState<LiveFix | null>(null)
  const [mapFocus, setMapFocus] = useState<GeoPoint | null>(null)
  const [geoMsg, setGeoMsg] = useState('')

  const loadFeed = useCallback(async () => {
    try {
      const res = await fetch('/api/public/hazards')
      if (!res.ok) return
      const data = (await res.json()) as HazardsFeedResponse
      setFeed(data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadFeed()
    const id = setInterval(() => void loadFeed(), 30_000)
    return () => clearInterval(id)
  }, [loadFeed])

  const handleCheckNearMe = async () => {
    setGeoMsg('')
    try {
      const fix = await requestCurrentLocation()
      setLiveFix(fix)
      setMapFocus(fix.location)
    } catch {
      setGeoMsg('Could not access live GPS. Check browser location permission.')
    }
  }

  const hazards = useMemo(() => {
    const list = feed?.hazards ?? []
    if (!liveFix) return list
    return [...list].sort(
      (a, b) =>
        distanceMeters(liveFix.location, a.location) -
        distanceMeters(liveFix.location, b.location),
    )
  }, [feed, liveFix])

  const mapIssues: Issue[] = useMemo(
    () =>
      hazards.map((h) => {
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
          reportIds: Array.from({ length: h.reportCount }, (_, i) => `${h.id}-${i}`),
          slaHours: 24,
          // Color map pin red for "avoid", amber for "caution"
          openedAt: new Date(Date.now() - (sev === 'avoid' ? 30 : 21) * 3_600_000).toISOString(),
          slaDueAt: new Date(Date.now() + (sev === 'avoid' ? -2 : 2) * 3_600_000).toISOString(),
          history: [],
        }
      }),
    [hazards, rainy, night],
  )

  const avoidCount = hazards.filter(
    (h) => computeEffectiveSeverity(h, { rainy, night }) === 'avoid',
  ).length

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-brand">
            Live Verified Road Conditions
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl">
            Road safety &amp; hazard map
          </h1>
          <p className="mt-2 max-w-2xl text-ink-2">
            Only problems verified by the municipal corporation appear here and
            in the Google Maps Chrome Extension. Resolved roads clear
            automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadFeed()}
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-4 py-2 text-xs font-semibold text-ink-2 hover:border-brand hover:text-brand"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh live feed
        </button>
      </div>

      {/* Weather / Driving condition controls */}
      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-4">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-3">
          Driving conditions
        </span>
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
          onClick={() => void handleCheckNearMe()}
          className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          Check hazards near me
        </button>
        <div className="ml-auto flex items-center gap-3 font-mono text-[11px] text-ink-2">
          <span>
            <strong className="text-ink">{hazards.length}</strong> active
          </span>
          <span style={{ color: avoidCount > 0 ? 'var(--status-critical)' : undefined }}>
            <strong>{avoidCount}</strong> avoid
          </span>
          <span className="text-brand">
            <strong>{feed?.resolvedCount ?? 0}</strong> cleared
          </span>
        </div>
      </div>

      {geoMsg && (
        <p className="mt-3 rounded-xl border border-accent/40 bg-accent-tint/50 px-3 py-2 text-xs text-ink">
          {geoMsg}
        </p>
      )}

      {/* Map + verified hazard cards */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <WardMap
            defaultView="pins"
            issues={mapIssues}
            liveLocation={liveFix?.location ?? null}
            liveAccuracyM={liveFix?.accuracyM}
            focusCenter={mapFocus}
          />
          <p className="mt-2 text-xs text-ink-3">
            Red pins indicate roads to avoid under current conditions; amber
            pins indicate drive-cautiously warnings. Switch to{' '}
            <strong>Google Maps</strong> or <strong>Satellite</strong> above for
            street imagery.
          </p>
        </div>

        <div className="space-y-3 lg:col-span-5">
          <h2 className="font-display text-2xl">
            Verified active hazards ({hazards.length})
          </h2>

          {loading ? (
            <p className="rounded-2xl border border-line bg-card p-6 text-sm text-ink-2">
              Loading live hazard feed…
            </p>
          ) : hazards.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-card p-8 text-center">
              <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-brand" />
              <p className="font-display text-xl">All roads clear</p>
              <p className="mt-1 text-xs text-ink-2">
                No active corporation-verified hazards right now.
              </p>
            </div>
          ) : (
            hazards.map((h) => {
              const sev = computeEffectiveSeverity(h, { rainy, night })
              const label = getConditionLabel(h, { rainy, night })
              const dist = liveFix
                ? distanceMeters(liveFix.location, h.location)
                : null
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
                    <span className="font-mono text-[10px] text-ink-3">
                      {dist != null ? `${formatDistance(dist)} away · ` : ''}
                      {formatTimeAgo(h.verifiedAt)}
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
                        Verified
                      </span>
                    </div>
                    <a
                      href={h.googleMapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                    >
                      Google Maps <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </article>
              )
            })
          )}
        </div>
      </div>

      {/* Chrome extension setup banner */}
      <section className="mt-10 rounded-2xl border border-brand/30 bg-brand-tint/45 p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
              <Puzzle className="h-3.5 w-3.5" />
              Google Maps Chrome Extension (Manifest V3)
            </p>
            <h2 className="font-display text-2xl sm:text-3xl">
              Show verified road hazards right on Google Maps
            </h2>
            <p className="text-sm text-ink-2">
              This project ships a ready-to-load Chrome Extension in the{' '}
              <code>extension/</code> folder. Whenever the corporation verifies
              a pothole, waterlogging, or dark streetlight, drivers see it in
              their browser and overlaid on Google Maps—and it disappears
              automatically once marked resolved.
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
                Open Google Maps — a collapsible Wardline hazard bar appears
                automatically, synced every 30 seconds.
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
