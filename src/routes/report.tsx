import { createFileRoute, Link } from '@tanstack/react-router'
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Languages,
  Loader2,
  LocateFixed,
  MapPin,
  Radio,
  Search,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  CATEGORY_ICONS,
  CategoryBadge,
  SlaChip,
  StatusBadge,
} from '../components/CivicBadges'
import { AccountModal } from '../components/AccountModal'
import { PlaceSearchBox } from '../components/PlaceSearchBox'
import { Toast, useToast } from '../components/Toast'
import { WardMap } from '../components/WardMap'
import { formatDistance } from '../lib/duplicates'
import {
  formatAccuracy,
  formatCoords,
  isGeolocationSupported,
  mapGeoError,
  osmUrl,
  requestCurrentLocation,
  resolveWardForLocation,
  reverseGeocode,
  toLiveFix,
  type GeoStatus,
  type LiveFix,
} from '../lib/geolocation'
import { LANG_LABELS, REPORT_I18N, type Lang } from '../lib/i18n'
import { SAMPLE_PHOTOS, defaultPhotoFor, readFileAsDataUrl } from '../lib/photos'
import { formatShortTime } from '../lib/routing'
import { QUICK_LOCATIONS, WARDS } from '../lib/seed'
import {
  useCivicStore,
  type LookupResult,
  type MyReportSummary,
  type PublicDuplicateMatch,
} from '../lib/store'
import type { GeoPoint, IssueCategory } from '../lib/types'

export const Route = createFileRoute('/report')({
  validateSearch: (
    s: Record<string, unknown>,
  ): { code?: string; demo?: string } => ({
    code: typeof s.code === 'string' ? s.code : undefined,
    demo: typeof s.demo === 'string' ? s.demo : undefined,
  }),
  component: ReportPage,
})

const CATEGORIES: IssueCategory[] = [
  'pothole',
  'streetlight',
  'garbage',
  'water',
  'drainage',
  'sidewalk',
  'other',
]

function ReportPage() {
  const { code: initialCode, demo } = Route.useSearch()
  const isDemoMode = demo === '1'
  const {
    publicSummary,
    auth,
    checkDuplicates,
    submitReport,
    lookupReport,
    fetchMyReports,
  } = useCivicStore()
  const { toast, show } = useToast()
  const [accountOpen, setAccountOpen] = useState(false)
  const [myReports, setMyReports] = useState<MyReportSummary[]>([])

  const [lang, setLang] = useState<Lang>('en')
  const t = REPORT_I18N[lang]

  const [category, setCategory] = useState<IssueCategory>('pothole')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState<GeoPoint>(
    QUICK_LOCATIONS[0].location,
  )
  const [locationSource, setLocationSource] = useState<
    'gps' | 'manual' | 'preset'
  >('preset')
  const [liveFix, setLiveFix] = useState<LiveFix | null>(null)
  const [geoStatus, setGeoStatus] = useState<GeoStatus>('idle')
  const [geoMessage, setGeoMessage] = useState('')
  const [isGeocoding, setIsGeocoding] = useState(false)
  const [mapFocus, setMapFocus] = useState<GeoPoint | null>(null)
  const watchIdRef = useRef<number | null>(null)
  const geocodeAbortRef = useRef<AbortController | null>(null)

  const [address, setAddress] = useState(
    isDemoMode ? QUICK_LOCATIONS[0].address : '',
  )
  const [ward, setWard] = useState(QUICK_LOCATIONS[0].ward)
  const [photoUrl, setPhotoUrl] = useState(
    isDemoMode ? defaultPhotoFor('pothole', 0) : '',
  )
  const [photoVariant, setPhotoVariant] = useState(0)
  const [reporterName, setReporterName] = useState('')
  const [reporterContact, setReporterContact] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [candidates, setCandidates] = useState<PublicDuplicateMatch[]>([])
  const [receipt, setReceipt] = useState<{
    reportId: string
    issueId: string
    attached: boolean
    department: string
    slaHours: number
  } | null>(null)

  const [lookupCode, setLookupCode] = useState(initialCode ?? '')
  const [tracked, setTracked] = useState<LookupResult | null>(null)
  const [lookupDone, setLookupDone] = useState(false)

  // Auto-fill name/contact and load personal report history when signed in
  useEffect(() => {
    if (!auth.authenticated || !auth.user) {
      setMyReports([])
      return
    }
    if (!reporterName && auth.user.name) setReporterName(auth.user.name)
    if (!reporterContact && auth.user.email && auth.user.id !== 'ADMIN') {
      setReporterContact(auth.user.email)
    }
    void fetchMyReports().then(setMyReports)
  }, [auth.authenticated, auth.user, fetchMyReports])

  useEffect(() => {
    return () => {
      if (watchIdRef.current != null && isGeolocationSupported()) {
        navigator.geolocation.clearWatch(watchIdRef.current)
      }
      geocodeAbortRef.current?.abort()
    }
  }, [])

  // Server-side duplicate check (debounced)
  useEffect(() => {
    if (!title.trim() && !address.trim()) {
      setCandidates([])
      return
    }
    const timer = setTimeout(() => {
      void checkDuplicates({
        title: title.trim() || t.categories[category],
        description,
        category,
        location,
      }).then(setCandidates)
    }, 350)
    return () => clearTimeout(timer)
  }, [title, description, category, location, address, checkDuplicates, t.categories])

  // Public report status lookup
  useEffect(() => {
    const q = lookupCode.trim()
    if (!q) {
      setTracked(null)
      setLookupDone(false)
      return
    }
    const timer = setTimeout(() => {
      void lookupReport(q).then((res) => {
        setTracked(res)
        setLookupDone(true)
      })
    }, 280)
    return () => clearTimeout(timer)
  }, [lookupCode, lookupReport])

  const applyGpsFix = async (fix: LiveFix, reCenter: boolean) => {
    setLiveFix(fix)
    setLocation(fix.location)
    setLocationSource('gps')
    const wardMatch = resolveWardForLocation(fix.location, WARDS)
    setWard(wardMatch.wardId)
    if (reCenter) setMapFocus(fix.location)

    geocodeAbortRef.current?.abort()
    const controller = new AbortController()
    geocodeAbortRef.current = controller
    setIsGeocoding(true)
    const geo = await reverseGeocode(fix.location, controller.signal)
    if (!controller.signal.aborted) {
      setAddress(geo.address)
      setIsGeocoding(false)
    }
  }

  const handleUseLiveLocation = async () => {
    if (!isGeolocationSupported()) {
      setGeoStatus('unavailable')
      setGeoMessage('Your browser does not support live GPS location.')
      return
    }
    setGeoStatus('locating')
    setGeoMessage('')
    try {
      const fix = await requestCurrentLocation()
      setGeoStatus('ready')
      await applyGpsFix(fix, true)
      show('Location updated.')
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err) {
        const mapped = mapGeoError(err as GeolocationPositionError)
        setGeoStatus(mapped.status)
        setGeoMessage(mapped.message)
      } else {
        setGeoStatus('error')
        setGeoMessage('Could not read your device location.')
      }
    }
  }

  const handleToggleWatch = () => {
    if (!isGeolocationSupported()) {
      setGeoStatus('unavailable')
      setGeoMessage('Your browser does not support live GPS tracking.')
      return
    }
    if (watchIdRef.current != null) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
      setGeoStatus(liveFix ? 'ready' : 'idle')
      return
    }
    setGeoStatus('watching')
    setGeoMessage('')
    let first = true
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGeoStatus('watching')
        void applyGpsFix(toLiveFix(pos), first)
        first = false
      },
      (err) => {
        const mapped = mapGeoError(err)
        setGeoStatus(mapped.status)
        setGeoMessage(mapped.message)
        if (watchIdRef.current != null) {
          navigator.geolocation.clearWatch(watchIdRef.current)
          watchIdRef.current = null
        }
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 2_000 },
    )
  }

  const handleCategoryChange = (next: IssueCategory) => {
    setCategory(next)
    if (isDemoMode) {
      setPhotoVariant(0)
      setPhotoUrl(defaultPhotoFor(next, 0))
    }
  }

  const handleQuickLoc = (loc: (typeof QUICK_LOCATIONS)[number]) => {
    setLocation(loc.location)
    setLocationSource('preset')
    setMapFocus(loc.location)
    setAddress(loc.address)
    setWard(loc.ward)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const url = await readFileAsDataUrl(file)
      setPhotoUrl(url)
      show('Photo attached.')
    } catch {
      show('Could not read the selected image.')
    }
  }

  const handleFillDemoDuplicate = () => {
    setCategory('pothole')
    setTitle('Deep pothole near Metro Gate 2 crossing')
    setDescription(
      'Water-filled pothole near the Metro Gate 2 zebra crossing on Janpath Road.',
    )
    handleQuickLoc(QUICK_LOCATIONS[0])
    setPhotoUrl(defaultPhotoFor('pothole', 1))
    show('Demo report filled — check the nearby match prompt.')
  }

  const handleSubmit = async (attachToIssueId?: string) => {
    if (!title.trim()) {
      show('Please add a short headline describing the problem.')
      return
    }
    setSubmitting(true)
    try {
      const res = await submitReport(
        {
          title,
          description: description.trim() || `${t.categories[category]} reported at ${address}.`,
          category,
          photoUrl: photoUrl || defaultPhotoFor(category, 0),
          location,
          locationAccuracyM:
            locationSource === 'gps' ? liveFix?.accuracyM : undefined,
          locationSource,
          address: address.trim() || 'Shared location pin',
          ward,
          reporterName,
          reporterContact,
        },
        attachToIssueId,
      )
      setReceipt(res)
      setLookupCode(res.reportId)
      setTitle('')
      setDescription('')
      setCandidates([])
      if (!isDemoMode) setPhotoUrl('')
      if (auth.authenticated) void fetchMyReports().then(setMyReports)
      show(
        attachToIssueId
          ? `Added ${res.reportId} to ${res.issueId}.`
          : `Report received: ${res.reportId}.`,
      )
    } catch (err) {
      show(err instanceof Error ? err.message : 'Could not submit report.')
    } finally {
      setSubmitting(false)
    }
  }

  const activeRule = publicSummary?.rules.find((r) => r.category === category)

  return (
    <div
      className="mx-auto max-w-6xl px-4 py-10 sm:px-6"
      style={{
        fontFamily:
          lang === 'or'
            ? "'Noto Sans Oriya', 'Plus Jakarta Sans', sans-serif"
            : lang === 'hi'
              ? "'Noto Sans Devanagari', 'Plus Jakarta Sans', sans-serif"
              : undefined,
      }}
    >
      {/* Header + Language switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-brand">
            {t.eyebrow}
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl">
            {t.heading}
          </h1>
          <p className="mt-2 max-w-xl text-ink-2">{t.subheading}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-1 rounded-full border border-line bg-card p-1 text-xs font-semibold"
            role="group"
            aria-label="Language"
          >
            <Languages className="ml-2 h-3.5 w-3.5 text-brand" />
            {(['en', 'or', 'hi'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`rounded-full px-3 py-1 transition-colors ${
                  lang === code
                    ? 'bg-brand text-white dark:text-[#0e1312]'
                    : 'text-ink-2 hover:text-ink'
                }`}
              >
                {LANG_LABELS[code]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Clearly marked Demo tools panel (only visible at /report?demo=1) */}
      {isDemoMode && (
        <section
          aria-label="Demo tools"
          className="mt-6 rounded-2xl border border-accent/45 bg-accent-tint/50 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">
                Demo tools (?demo=1)
              </p>
              <p className="text-xs text-ink-2">
                Quick helpers for judging &amp; walkthroughs — hidden from normal
                residents.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleFillDemoDuplicate}
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Fill duplicate sample
              </button>
              {SAMPLE_PHOTOS[category].length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const next =
                      (photoVariant + 1) % SAMPLE_PHOTOS[category].length
                    setPhotoVariant(next)
                    setPhotoUrl(defaultPhotoFor(category, next))
                  }}
                  className="rounded-full border border-line bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:border-brand"
                >
                  Cycle sample photo
                </button>
              )}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-accent/25 pt-3">
            {QUICK_LOCATIONS.map((loc) => (
              <button
                key={loc.label}
                type="button"
                onClick={() => handleQuickLoc(loc)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  address === loc.address
                    ? 'border-brand bg-brand-tint text-brand'
                    : 'border-line bg-card text-ink-2 hover:text-ink'
                }`}
              >
                <MapPin className="mr-1 inline h-3 w-3" />
                {loc.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Confirmation receipt */}
      {receipt && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand/30 bg-brand-tint p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-brand" />
            <div>
              <p className="font-display text-xl text-ink">
                {receipt.attached ? t.receiptLinked : t.receiptNew}:{' '}
                {receipt.reportId}
              </p>
              <p className="text-sm text-ink-2">
                {receipt.attached
                  ? `${t.receiptNoteLinked} (${receipt.issueId})`
                  : `${t.receiptNoteNew} ${receipt.department} · ${receipt.slaHours}h target.`}
              </p>
            </div>
          </div>
          <Link
            to="/report"
            search={{ code: receipt.reportId }}
            className="rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white dark:text-[#0e1312]"
          >
            Track {receipt.reportId}
          </Link>
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Main shortened form: Photo → Location → Category → Description */}
        <form
          className="space-y-7 rounded-2xl border border-line bg-card p-6 lg:col-span-7"
          onSubmit={(e) => {
            e.preventDefault()
            void handleSubmit()
          }}
        >
          {/* 1. Photo */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold">{t.step1Photo}</label>

            {photoUrl ? (
              <div className="relative overflow-hidden rounded-xl border border-line bg-paper">
                <img
                  src={photoUrl}
                  alt="Uploaded issue preview"
                  className="h-48 w-full object-cover"
                />
                <label className="absolute bottom-3 right-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-card/95 px-3.5 py-1.5 text-xs font-semibold text-ink shadow backdrop-blur hover:text-brand">
                  <Upload className="h-3.5 w-3.5" />
                  {t.changePhoto}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    onChange={handleFileUpload}
                  />
                </label>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line bg-paper px-6 py-10 text-center transition-colors hover:border-brand">
                <Camera className="h-8 w-8 text-brand" />
                <span className="text-sm font-semibold text-ink">
                  {t.uploadPhoto}
                </span>
                <span className="text-xs text-ink-3">JPG, PNG, or WebP</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={handleFileUpload}
                />
              </label>
            )}
          </div>

          {/* 2. Location */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold">
              {t.step2Location}
            </label>

            <PlaceSearchBox
              bias={location}
              placeholder={t.searchPlaceholder}
              onSelectPlace={(place) => {
                if (watchIdRef.current != null && isGeolocationSupported()) {
                  navigator.geolocation.clearWatch(watchIdRef.current)
                  watchIdRef.current = null
                  setGeoStatus(liveFix ? 'ready' : 'idle')
                }
                const wardMatch = resolveWardForLocation(place.location, WARDS)
                setLocation(place.location)
                setLocationSource('manual')
                setWard(wardMatch.wardId)
                setMapFocus(place.location)
                setAddress(
                  [place.label, place.sublabel].filter(Boolean).join(', '),
                )
              }}
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUseLiveLocation}
                disabled={geoStatus === 'locating'}
                className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
              >
                {geoStatus === 'locating' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5" />
                )}
                {geoStatus === 'locating' ? t.findingGps : t.useLiveGps}
              </button>

              <button
                type="button"
                onClick={handleToggleWatch}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold ${
                  geoStatus === 'watching'
                    ? 'border-sky-600 bg-sky-600/15 text-sky-700 dark:text-sky-300'
                    : 'border-line bg-paper text-ink-2 hover:text-ink'
                }`}
              >
                <Radio
                  className={`h-3.5 w-3.5 ${geoStatus === 'watching' ? 'animate-pulse' : ''}`}
                />
                {geoStatus === 'watching' ? t.stopTrack : t.trackLive}
              </button>

              {locationSource === 'gps' && liveFix && (
                <span className="rounded-full bg-sky-600/15 px-2.5 py-1 font-mono text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                  GPS {formatAccuracy(liveFix.accuracyM)}
                </span>
              )}

              <a
                href={osmUrl(location)}
                target="_blank"
                rel="noreferrer"
                className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
              >
                Map <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {geoMessage && (
              <p className="rounded-xl border border-accent/40 bg-accent-tint/60 px-3 py-2 text-xs text-ink">
                {geoMessage}
              </p>
            )}

            {(address || isGeocoding) && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-brand/25 bg-brand-tint/45 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-mono text-[9px] font-semibold uppercase tracking-wider text-brand">
                    {isGeocoding
                      ? t.findingPlace
                      : locationSource === 'gps'
                        ? t.detectedPlace
                        : t.selectedLocation}
                  </p>
                  <p className="truncate font-semibold text-ink">{address}</p>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-ink-3">
                  {formatCoords(location)}
                </span>
              </div>
            )}

            <WardMap
              issues={[]}
              pickedLocation={location}
              liveLocation={liveFix?.location ?? null}
              liveAccuracyM={liveFix?.accuracyM}
              focusCenter={mapFocus}
              onPickLocation={(loc, nearestW) => {
                if (watchIdRef.current != null && isGeolocationSupported()) {
                  navigator.geolocation.clearWatch(watchIdRef.current)
                  watchIdRef.current = null
                  setGeoStatus(liveFix ? 'ready' : 'idle')
                }
                setLocation(loc)
                setLocationSource('manual')
                setWard(nearestW)
                setIsGeocoding(true)
                void reverseGeocode(loc).then((geo) => {
                  setAddress(geo.address)
                  setIsGeocoding(false)
                })
              }}
              compact
            />

            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={t.addressPlaceholder}
              aria-label={t.addressPlaceholder}
              className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm text-ink"
            />
          </div>

          {/* 3. Category */}
          <div>
            <label className="mb-2 block text-sm font-semibold">
              {t.step3Category}
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICONS[cat]
                const active = category === cat
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryChange(cat)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-brand bg-brand text-white dark:text-[#0e1312]'
                        : 'border-line bg-paper text-ink-2 hover:border-brand hover:text-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.categories[cat]}
                  </button>
                )
              })}
            </div>
            {activeRule && (
              <p className="mt-2 text-xs text-ink-2">
                Routed to <strong className="text-ink">{activeRule.department}</strong>{' '}
                · {activeRule.slaHours}h target
              </p>
            )}
          </div>

          {/* 4. Short description */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold">
              {t.step4Details}
            </label>
            <input
              id="issue-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.titlePlaceholder}
              aria-label={t.titleLabel}
              className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none"
              required
            />
            <textarea
              id="issue-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.descPlaceholder}
              aria-label={t.descLabel}
              className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none"
            />
          </div>

          {/* Clean, simple duplicate prompt for residents (NO bucket codes or %) */}
          {candidates.length > 0 && (
            <section className="space-y-3 rounded-2xl border border-accent/45 bg-accent-tint/45 p-4">
              <div>
                <h2 className="font-display text-xl text-ink">
                  {t.sameProblemTitle}
                </h2>
                <p className="mt-0.5 text-xs text-ink-2">
                  {t.sameProblemBody}
                </p>
              </div>
              {candidates.slice(0, 2).map((match) => (
                <div
                  key={match.issueId}
                  className="flex flex-col gap-3 rounded-xl border border-line bg-card p-3 sm:flex-row sm:items-center"
                >
                  {match.photoUrl && (
                    <img
                      src={match.photoUrl}
                      alt={match.title}
                      className="h-20 w-full shrink-0 rounded-lg object-cover sm:h-16 sm:w-20"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {match.title}
                    </p>
                    <p className="truncate text-xs text-ink-2">
                      {match.address} ·{' '}
                      <strong className="text-ink">
                        {formatDistance(match.distanceMeters)} {t.away}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSubmit(match.issueId)}
                    className="shrink-0 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 dark:text-[#0e1312]"
                  >
                    {t.yesSame}
                  </button>
                </div>
              ))}
            </section>
          )}

          {/* Optional private contact info */}
          <div className="space-y-2 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-ink-2">
                {t.optionalContact}
              </p>
              <button
                type="button"
                onClick={() => setAccountOpen(true)}
                className="text-xs font-semibold text-brand hover:underline"
              >
                {auth.authenticated
                  ? `Signed in as ${auth.user?.name || auth.user?.username}`
                  : 'Create account / Sign in'}
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder={t.namePlaceholder}
                aria-label={t.namePlaceholder}
                className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
              <input
                value={reporterContact}
                onChange={(e) => setReporterContact(e.target.value)}
                placeholder={t.contactPlaceholder}
                aria-label={t.contactPlaceholder}
                className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <p className="text-[11px] text-ink-3">{t.privacyNote}</p>
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 disabled:opacity-60 dark:text-[#0e1312]"
            >
              <Send className="h-4 w-4" />
              {candidates.length > 0 ? t.noSeparate : t.submitNew}
            </button>
          </div>
        </form>

        {/* Side column: Clean public report status lookup */}
        <aside className="space-y-6 lg:col-span-5">
          <section className="rounded-2xl border border-line bg-card p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
              {t.trackEyebrow}
            </p>
            <h2 className="mt-1 font-display text-2xl">{t.trackTitle}</h2>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-3" />
              <input
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value)}
                placeholder={t.trackPlaceholder}
                aria-label={t.trackTitle}
                className="w-full rounded-xl border border-line bg-paper py-2 pl-9 pr-3 font-mono text-xs text-ink"
              />
            </div>

            {tracked ? (
              <div className="mt-4 space-y-3 rounded-xl border border-line bg-paper p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-brand">
                    {tracked.report.id} → {tracked.issue.id}
                  </span>
                  <StatusBadge status={tracked.issue.status} />
                </div>
                <p className="text-sm font-semibold text-ink">
                  {tracked.report.title}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <CategoryBadge category={tracked.issue.category} />
                  <SlaChip issue={tracked.issue} />
                </div>
                <p className="text-xs text-ink-2">
                  {tracked.issue.department} · {tracked.issue.address}
                </p>
                <ol className="space-y-2 border-t border-line pt-3">
                  {tracked.issue.timeline
                    .slice()
                    .reverse()
                    .slice(0, 4)
                    .map((ev) => (
                      <li key={ev.id} className="text-xs">
                        <span className="font-mono text-[10px] text-ink-3">
                          {formatShortTime(ev.at)} · {ev.actor}
                        </span>
                        <p className="text-ink-2">{ev.message}</p>
                      </li>
                    ))}
                </ol>
              </div>
            ) : (
              lookupDone &&
              lookupCode.trim() && (
                <p className="mt-3 text-xs text-ink-3">
                  No report found for “{lookupCode}”.
                </p>
              )
            )}
          </section>

          {auth.authenticated && (
            <section className="rounded-2xl border border-line bg-card p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
                Saved to your account
              </p>
              <h2 className="mt-1 font-display text-2xl">
                My reports ({myReports.length})
              </h2>
              {myReports.length === 0 ? (
                <p className="mt-2 text-xs text-ink-2">
                  Reports you submit while signed in will appear here across
                  devices.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {myReports.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setLookupCode(r.id)}
                        className="w-full rounded-xl border border-line bg-paper p-3 text-left transition-colors hover:border-brand"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold text-brand">
                            {r.id}
                          </span>
                          <StatusBadge status={r.status} />
                        </div>
                        <p className="mt-1 truncate text-xs font-semibold text-ink">
                          {r.title}
                        </p>
                        <p className="truncate text-[11px] text-ink-3">
                          {r.address}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </aside>
      </div>

      <AccountModal open={accountOpen} onClose={() => setAccountOpen(false)} />
      <Toast toast={toast} />
    </div>
  )
}
