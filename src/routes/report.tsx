import { createFileRoute, Link } from '@tanstack/react-router'
import {
  Camera,
  CheckCircle2,
  GitMerge,
  MapPin,
  Search,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  CATEGORY_ICONS,
  CategoryBadge,
  SimilarityMeter,
  SlaChip,
  StatusBadge,
} from '../components/CivicBadges'
import { Toast, useToast } from '../components/Toast'
import { WardMap, nearestWard } from '../components/WardMap'
import { findDuplicateCandidatesForDraft, toBucket } from '../lib/duplicates'
import { SAMPLE_PHOTOS, defaultPhotoFor, readFileAsDataUrl } from '../lib/photos'
import { CATEGORY_LABELS, formatShortTime, resolveRule } from '../lib/routing'
import { QUICK_LOCATIONS, WARDS } from '../lib/seed'
import { useCivicStore } from '../lib/store'
import type { GeoPoint, IssueCategory } from '../lib/types'

export const Route = createFileRoute('/report')({
  validateSearch: (s: Record<string, unknown>): { code?: string } => ({
    code: typeof s.code === 'string' ? s.code : undefined,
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
  const { code: initialCode } = Route.useSearch()
  const { state, submitReport } = useCivicStore()
  const { toast, show } = useToast()

  const [category, setCategory] = useState<IssueCategory>('pothole')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState<GeoPoint>(
    QUICK_LOCATIONS[0].location,
  )
  const [address, setAddress] = useState(QUICK_LOCATIONS[0].address)
  const [ward, setWard] = useState(QUICK_LOCATIONS[0].ward)
  const [photoUrl, setPhotoUrl] = useState(defaultPhotoFor('pothole', 0))
  const [photoVariant, setPhotoVariant] = useState(0)
  const [reporterName, setReporterName] = useState('')
  const [reporterContact, setReporterContact] = useState('')
  const [receipt, setReceipt] = useState<{
    reportId: string
    issueId: string
    attached: boolean
  } | null>(null)
  const [lookupCode, setLookupCode] = useState(initialCode ?? '')

  const bucket = toBucket(location.lat, location.lng)
  const matchedRule = resolveRule(category, state.rules)

  const candidates = useMemo(() => {
    const queryTitle = title.trim() || CATEGORY_LABELS[category]
    return findDuplicateCandidatesForDraft(
      {
        title: queryTitle,
        description,
        category,
        location,
      },
      state.issues,
      state.reports,
      0.38,
    ).slice(0, 4)
  }, [title, description, category, location, state.issues, state.reports])

  const handleCategoryChange = (next: IssueCategory) => {
    setCategory(next)
    setPhotoVariant(0)
    setPhotoUrl(defaultPhotoFor(next, 0))
  }

  const handleQuickLoc = (loc: (typeof QUICK_LOCATIONS)[number]) => {
    setLocation(loc.location)
    setAddress(loc.address)
    setWard(loc.ward)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const url = await readFileAsDataUrl(file)
      setPhotoUrl(url)
      show(`Attached photo "${file.name}".`)
    } catch {
      show('Could not read the selected image.')
    }
  }

  const handleFillDemoDuplicate = () => {
    setCategory('pothole')
    setTitle('Large pothole right outside Metro Gate 2')
    setDescription(
      'Deep water-filled crater on Janpath Road near the Metro Gate 2 zebra crossing. Dangerous for bikes.',
    )
    handleQuickLoc(QUICK_LOCATIONS[0])
    setPhotoUrl(defaultPhotoFor('pothole', 1))
    show('Pre-filled a sample pothole report near Metro Gate 2 to test live duplicate detection.')
  }

  const handleSubmit = (attachToIssueId?: string) => {
    if (!title.trim()) {
      show('Please add a short title describing the problem.')
      return
    }
    const res = submitReport(
      {
        title,
        description:
          description.trim() ||
          `${CATEGORY_LABELS[category]} reported at ${address}.`,
        category,
        photoUrl,
        photoCaption: `Uploaded for ${address}`,
        location,
        address: address.trim() || `Near ${ward}`,
        ward,
        reporterName,
        reporterContact,
      },
      attachToIssueId,
    )
    setReceipt({
      reportId: res.report.id,
      issueId: res.issue.id,
      attached: Boolean(attachToIssueId),
    })
    setLookupCode(res.report.id)
    setTitle('')
    setDescription('')
    show(
      attachToIssueId
        ? `Linked ${res.report.id} to ${res.issue.id}. Your report & photo are safely preserved.`
        : `Filed ${res.report.id} as new issue ${res.issue.id} (${matchedRule.department}, ${matchedRule.slaHours}h SLA).`,
    )
  }

  // Lookup tracking report
  const trackedReport = useMemo(() => {
    const q = lookupCode.trim().toUpperCase()
    if (!q) return null
    return state.reports.find((r) => r.id.toUpperCase() === q) ?? null
  }, [lookupCode, state.reports])

  const trackedIssue = useMemo(() => {
    if (!trackedReport) return null
    return (
      state.issues.find((i) => i.reportIds.includes(trackedReport.id)) ?? null
    )
  }, [trackedReport, state.issues])

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-brand">
            Public Resident Portal
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl">
            Report a local civic issue
          </h1>
          <p className="mt-2 max-w-2xl text-ink-2">
            Add a photo, location and short note. Wardline checks nearby
            location buckets in real time so you can join an existing report or
            open a fresh ticket.
          </p>
        </div>
        <button
          type="button"
          onClick={handleFillDemoDuplicate}
          className="inline-flex items-center gap-2 rounded-full border border-accent/50 bg-accent-tint px-4 py-2 text-xs font-semibold text-ink transition-transform hover:-translate-y-0.5"
        >
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          Try duplicate demo fill
        </button>
      </div>

      {receipt && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand/30 bg-brand-tint p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-brand" />
            <div>
              <p className="font-display text-xl text-ink">
                {receipt.attached
                  ? `Thanks! Your report ${receipt.reportId} was linked to ${receipt.issueId}`
                  : `Report submitted: ${receipt.reportId} → ${receipt.issueId}`}
              </p>
              <p className="text-sm text-ink-2">
                {receipt.attached
                  ? 'Your original photo, description and timestamp remain permanently attached and can be split by staff if needed.'
                  : `Auto-assigned to ${matchedRule.department} with a ${matchedRule.slaHours}h SLA deadline.`}
              </p>
            </div>
          </div>
          <Link
            to="/staff"
            search={{ issue: receipt.issueId }}
            className="rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white dark:text-[#0e1312]"
          >
            View {receipt.issueId} in Staff Desk
          </Link>
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left: Form */}
        <form
          className="space-y-6 rounded-2xl border border-line bg-card p-6 lg:col-span-7"
          onSubmit={(e) => {
            e.preventDefault()
            handleSubmit()
          }}
        >
          <div>
            <label className="mb-2 block text-sm font-semibold">
              1. Category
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
                    {CATEGORY_LABELS[cat]}
                  </button>
                )
              })}
            </div>
            <p className="mt-2 font-mono text-[11px] text-ink-2">
              Auto-route rule: <strong className="text-ink">{matchedRule.department}</strong> ·{' '}
              {matchedRule.slaHours}h SLA · {matchedRule.priority} priority
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="issue-title"
                className="mb-1.5 block text-sm font-semibold"
              >
                2. Short headline
              </label>
              <input
                id="issue-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Deep pothole near Metro Gate 2 crossing"
                className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none"
                required
              />
            </div>

            <div>
              <label
                htmlFor="issue-desc"
                className="mb-1.5 block text-sm font-semibold"
              >
                Description
              </label>
              <textarea
                id="issue-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What makes it urgent? Mention landmarks, pole numbers, or safety risk."
                className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-semibold">
                3. Pin location &amp; street address
              </label>
              <span className="rounded-full bg-paper-2 px-2.5 py-0.5 font-mono text-[10px] text-ink-2">
                {ward} · {bucket}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_LOCATIONS.map((loc) => (
                <button
                  key={loc.label}
                  type="button"
                  onClick={() => handleQuickLoc(loc)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    address === loc.address
                      ? 'border-brand bg-brand-tint text-brand'
                      : 'border-line bg-paper text-ink-2 hover:text-ink'
                  }`}
                >
                  <MapPin className="mr-1 inline h-3 w-3" />
                  {loc.label}
                </button>
              ))}
            </div>

            <WardMap
              issues={state.issues.filter((i) => i.status !== 'closed')}
              pickedLocation={location}
              onPickLocation={(loc, nearestW) => {
                setLocation(loc)
                setWard(nearestW)
                setAddress(
                  `${WARDS.find((w) => w.id === nearestW)?.name.split('·')[1]?.trim() ?? nearestW} (${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)})`,
                )
              }}
              compact
            />

            <div className="grid gap-3 sm:grid-cols-3">
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street / landmark"
                aria-label="Street address or landmark"
                className="rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink sm:col-span-2"
              />
              <select
                value={ward}
                onChange={(e) => {
                  setWard(e.target.value)
                  const w = WARDS.find((x) => x.id === e.target.value)
                  if (w) setLocation(w.center)
                }}
                aria-label="Ward"
                className="rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              >
                {WARDS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold">4. Photo evidence</label>
              <div className="flex items-center gap-2">
                {SAMPLE_PHOTOS[category].length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = (photoVariant + 1) % SAMPLE_PHOTOS[category].length
                      setPhotoVariant(next)
                      setPhotoUrl(defaultPhotoFor(category, next))
                    }}
                    className="rounded-full border border-line px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:text-ink"
                  >
                    Cycle sample photo
                  </button>
                )}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-brand/40 bg-brand-tint px-3 py-1 text-[11px] font-semibold text-brand">
                  <Upload className="h-3 w-3" />
                  Upload photo
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={handleFileUpload}
                  />
                </label>
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-paper">
              <img
                src={photoUrl}
                alt="Selected issue evidence preview"
                className="h-44 w-full object-cover"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="rep-name"
                className="mb-1 block text-xs font-medium text-ink-2"
              >
                Your name (optional)
              </label>
              <input
                id="rep-name"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="e.g. Aarav N."
                className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label
                htmlFor="rep-contact"
                className="mb-1 block text-xs font-medium text-ink-2"
              >
                Phone or email (masked publicly)
              </label>
              <input
                id="rep-contact"
                value={reporterContact}
                onChange={(e) => setReporterContact(e.target.value)}
                placeholder="For status updates"
                className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-xs text-ink-2">
              <Camera className="mr-1 inline h-3.5 w-3.5 text-brand" />
              Original report &amp; photo are always preserved.
            </p>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 dark:text-[#0e1312]"
            >
              <Send className="h-4 w-4" />
              Submit as new issue
            </button>
          </div>
        </form>

        {/* Right: Live Duplicate Detector + Track Report */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-2xl border border-line bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">
                  Live Duplicate Check
                </p>
                <h2 className="mt-1 font-display text-2xl">
                  Nearby matching issues
                </h2>
              </div>
              <span className="rounded-full bg-paper-2 px-2.5 py-0.5 font-mono text-[10px] text-ink-2">
                {bucket}
              </span>
            </div>
            <p className="mt-1 text-xs text-ink-2">
              Scored live from 3×3 location buckets, text similarity and
              category rules.
            </p>

            {candidates.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-line bg-paper p-5 text-center text-sm text-ink-2">
                <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-brand" />
                No nearby duplicates detected for this pin and text yet. Your
                submission will open a brand-new issue with a fresh SLA timer.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {candidates.map(({ issue, score, primaryPhotoUrl }) => (
                  <article
                    key={issue.id}
                    className="rounded-xl border border-line bg-paper p-3.5"
                  >
                    <div className="flex items-start gap-3">
                      {primaryPhotoUrl && (
                        <img
                          src={primaryPhotoUrl}
                          alt={issue.title}
                          className="h-14 w-16 shrink-0 rounded-lg object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold text-ink-3">
                            {issue.id} · {issue.reportIds.length} linked
                          </span>
                          <SlaChip issue={issue} compact />
                        </div>
                        <h3 className="mt-0.5 truncate text-sm font-semibold text-ink">
                          {issue.title}
                        </h3>
                        <p className="truncate text-xs text-ink-2">
                          {issue.address}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3">
                      <SimilarityMeter score={score} />
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {score.reasons.map((r) => (
                        <span
                          key={r}
                          className="rounded-full border border-line bg-card px-2 py-0.5 font-mono text-[10px] text-ink-2"
                        >
                          {r}
                        </span>
                      ))}
                      {score.matchedTerms.map((t) => (
                        <span
                          key={t}
                          className="rounded-full bg-accent-tint px-2 py-0.5 font-mono text-[10px] font-semibold text-ink"
                        >
                          “{t}”
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSubmit(issue.id)}
                      className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:text-[#0e1312]"
                    >
                      <GitMerge className="h-3.5 w-3.5" />
                      Yes, attach my report to {issue.id}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-card p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
              Track Status History
            </p>
            <h2 className="mt-1 font-display text-2xl">Track a report code</h2>
            <div className="mt-3 flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-3" />
                <input
                  value={lookupCode}
                  onChange={(e) => setLookupCode(e.target.value)}
                  placeholder="Try RPT-1002 or RPT-1007"
                  aria-label="Report tracking code"
                  className="w-full rounded-xl border border-line bg-paper py-2 pl-9 pr-3 font-mono text-xs text-ink"
                />
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['RPT-1002', 'RPT-1007', 'RPT-1012'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setLookupCode(sample)}
                  className="rounded-full border border-line px-2 py-0.5 font-mono text-[10px] text-ink-2 hover:border-brand hover:text-brand"
                >
                  {sample}
                </button>
              ))}
            </div>

            {trackedReport && trackedIssue ? (
              <div className="mt-4 space-y-3 rounded-xl border border-line bg-paper p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-brand">
                    {trackedReport.id} → {trackedIssue.id}
                  </span>
                  <StatusBadge status={trackedIssue.status} />
                </div>
                <p className="text-sm font-semibold text-ink">
                  {trackedReport.title}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <CategoryBadge category={trackedIssue.category} />
                  <SlaChip issue={trackedIssue} />
                </div>
                <p className="text-xs text-ink-2">
                  Nearest ward location: {nearestWard(trackedReport.location).name} ·{' '}
                  {trackedIssue.department}
                </p>
                <ol className="space-y-2 border-t border-line pt-3">
                  {trackedIssue.history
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
              lookupCode.trim() !== '' && (
                <p className="mt-3 text-xs text-ink-3">
                  No report found for “{lookupCode}”.
                </p>
              )
            )}
          </section>
        </div>
      </div>

      <Toast toast={toast} />
    </div>
  )
}
