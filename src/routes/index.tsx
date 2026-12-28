import { createFileRoute, Link } from '@tanstack/react-router'
import {
  ArrowRight,
  GitMerge,
  MapPin,
  Scale,
  Send,
  ShieldCheck,
  Split,
} from 'lucide-react'
import {
  CategoryBadge,
  SimilarityMeter,
  SlaChip,
  StatusBadge,
} from '../components/CivicBadges'
import { getSlaSnapshot } from '../lib/routing'
import { useCivicStore } from '../lib/store'

export const Route = createFileRoute('/')({ component: Landing })

function Landing() {
  return (
    <>
      <Hero />
      <CityTicker />
      <WhyGroupingMatters />
      <HowItWorks />
      <Audience />
      <ClosingBand />
    </>
  )
}

function Hero() {
  const { state, duplicatePairs, reportsById } = useCivicStore()
  const activeIssues = state.issues.filter((i) => i.status !== 'closed')
  const totalReports = state.reports.length
  const dedupSaved = Math.max(0, totalReports - state.issues.length)
  const overdueCount = activeIssues.filter(
    (i) => getSlaSnapshot(i).state === 'overdue',
  ).length

  const featured =
    state.issues.find((i) => i.reportIds.length >= 2) ?? state.issues[0]
  const featuredReports = featured
    ? featured.reportIds
        .map((id) => reportsById.get(id))
        .filter((r): r is NonNullable<typeof r> => Boolean(r))
    : []
  const topPair = duplicatePairs[0]

  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-36 -top-36 h-[34rem] w-[34rem] rounded-full opacity-55 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, var(--brand-tint), transparent 66%)',
        }}
      />
      <div className="relative mx-auto grid max-w-7xl gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-12 lg:pt-20">
        <div className="lg:col-span-7">
          <p className="rise mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-card px-3.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-2">
            <span
              className="h-1.5 w-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            Transparent Civic Operations · Live Prototype
          </p>
          <h1
            className="rise font-display text-[3.2rem] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-7xl lg:text-[5.2rem]"
            style={{ animationDelay: '70ms' }}
          >
            Ten reports of one pothole shouldn’t look like{' '}
            <span className="text-brand">ten backlogs.</span>
          </h1>
          <p
            className="rise mt-7 max-w-xl text-lg leading-relaxed text-ink-2"
            style={{ animationDelay: '150ms' }}
          >
            Wardline turns resident photos and pins into{' '}
            <strong className="font-semibold text-ink">
              one accountable issue with a real SLA clock
            </strong>
            . Nearby reports are proposed as duplicates—never silently
            dropped—so staff can merge, split, and audit every decision.
          </p>
          <div
            className="rise mt-9 flex flex-wrap gap-3"
            style={{ animationDelay: '220ms' }}
          >
            <Link
              to="/report"
              className="group inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 font-semibold text-white shadow-[0_12px_28px_-12px_var(--brand)] transition-transform hover:-translate-y-0.5 active:translate-y-0 dark:text-[#0e1312]"
            >
              <Send className="h-4 w-4" />
              Report a local issue
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              to="/staff"
              className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-card px-6 py-3 font-semibold text-ink transition-colors hover:border-brand hover:text-brand"
            >
              <GitMerge className="h-4 w-4" />
              Open staff desk
              {duplicatePairs.length > 0 && (
                <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[10px] text-white">
                  {duplicatePairs.length} to review
                </span>
              )}
            </Link>
          </div>

          <dl
            className="rise mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-line pt-6"
            style={{ animationDelay: '290ms' }}
          >
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                Raw reports
              </dt>
              <dd className="font-display text-3xl font-bold text-ink">
                {totalReports}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                Duplicates grouped
              </dt>
              <dd className="font-display text-3xl font-bold text-brand">
                {dedupSaved}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                SLA overdue
              </dt>
              <dd
                className="font-display text-3xl font-bold"
                style={{
                  color:
                    overdueCount > 0
                      ? 'var(--status-critical)'
                      : 'var(--status-good)',
                }}
              >
                {overdueCount}
              </dd>
            </div>
          </dl>
        </div>

        <div
          className="rise lg:col-span-5 lg:pt-4"
          style={{ animationDelay: '280ms' }}
        >
          {featured && (
            <article className="relative rotate-[0.5deg] rounded-2xl border border-line bg-card shadow-[0_28px_60px_-28px_rgba(13,92,77,0.3)]">
              <div className="flex items-start justify-between gap-3 p-5 pb-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-3">
                    Grouped Issue · {featured.id} · {featured.bucket}
                  </p>
                  <h2 className="mt-1 font-display text-2xl leading-tight">
                    {featured.title}
                  </h2>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-2">
                    <MapPin className="h-3.5 w-3.5 text-brand" />
                    {featured.address}
                  </p>
                </div>
                <SlaChip issue={featured} compact />
              </div>

              <div className="space-y-2 px-5 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <CategoryBadge category={featured.category} />
                  <StatusBadge status={featured.status} />
                  <span className="rounded-full bg-brand-tint px-2.5 py-0.5 font-mono text-[11px] font-semibold text-brand">
                    {featured.reportIds.length} reports linked
                  </span>
                </div>

                <div className="space-y-2 pt-2">
                  {featuredReports.slice(0, 3).map((rep) => (
                    <div
                      key={rep.id}
                      className="flex items-center gap-3 rounded-xl border border-line bg-paper p-2.5"
                    >
                      <img
                        src={rep.photoUrl}
                        alt={rep.photoCaption ?? rep.title}
                        className="h-11 w-14 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink">
                          {rep.title}
                        </p>
                        <p className="font-mono text-[10px] text-ink-3">
                          {rep.id} · {rep.reporterName} · preserved
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="perforated" aria-hidden="true" />
              <div className="border-t border-line bg-paper-2/50 px-5 py-3.5">
                {topPair ? (
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
                        Next duplicate suggestion
                      </p>
                      <p className="truncate text-xs font-medium text-ink">
                        {topPair.issueA.id} ↔ {topPair.issueB.id} ·{' '}
                        {topPair.score.distanceMeters} m apart
                      </p>
                    </div>
                    <Link
                      to="/staff"
                      search={{ tab: 'moderation' }}
                      className="shrink-0 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-paper transition-opacity hover:opacity-90"
                    >
                      Review ({Math.round(topPair.score.total * 100)}%)
                    </Link>
                  </div>
                ) : (
                  <p className="flex items-center gap-2 text-xs text-ink-2">
                    <ShieldCheck className="h-4 w-4 text-brand" />
                    All duplicate candidates reviewed. Full audit history active.
                  </p>
                )}
              </div>
            </article>
          )}
        </div>
      </div>
    </section>
  )
}

function CityTicker() {
  const { state } = useCivicStore()
  const items = [...state.rules, ...state.rules]
  return (
    <div
      className="overflow-hidden border-y border-line bg-brand py-3 text-white dark:text-[#0e1312]"
      aria-label="Configured department routing and SLA targets"
    >
      <ul className="marquee flex w-max gap-10 whitespace-nowrap font-mono text-xs font-medium">
        {items.map((rule, i) => (
          <li
            key={`${rule.category}-${i}`}
            aria-hidden={i >= state.rules.length}
            className="flex items-center gap-2"
          >
            <span className="uppercase tracking-wider opacity-75">
              {rule.label}
            </span>
            <span className="opacity-50">→</span>
            <span className="font-semibold">{rule.department}</span>
            <span className="rounded bg-white/15 px-1.5 py-0.5 dark:bg-black/15">
              {rule.slaHours}h SLA
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function WhyGroupingMatters() {
  const rows = [
    {
      k: '150 m',
      t: 'Grid bucket + neighbor search',
      d: 'Every report snaps to a deterministic location bucket. Checking the 3×3 neighborhood guarantees boundary reports never slip through.',
    },
    {
      k: '0 loss',
      t: 'Immutable resident reports',
      d: 'Merging never deletes a report or photo. Each original submission stays linked so staff can split false positives back out in one click.',
    },
    {
      k: 'Earliest',
      t: 'Honest SLA deadlines',
      d: 'When duplicates merge, the SLA timer stays anchored to the earliest report—so repeat complaints never push a missed deadline forward.',
    },
    {
      k: '100%',
      t: 'Auditable moderation trail',
      d: 'Every route, merge, split, dismissal and status update is logged with actor, timestamp, and reason for ward accountability.',
    },
  ]
  return (
    <section className="mx-auto grid max-w-7xl gap-12 px-4 py-24 sm:px-6 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-brand">
          The problem &amp; safeguard
        </p>
        <h2 className="mt-4 font-display text-5xl leading-[1.02] sm:text-6xl">
          Group the duplicates. <span className="text-brand">Never hide</span>{' '}
          the mistakes.
        </h2>
        <p className="mt-6 max-w-md text-ink-2">
          Auto-closing duplicates breaks public trust the moment two separate
          problems get lumped together. Wardline pairs explainable scoring with
          reversible human moderation.
        </p>
      </div>
      <ol className="lg:col-span-7">
        {rows.map((r, i) => (
          <li
            key={r.k}
            className="grid grid-cols-[6.5rem_1fr] gap-6 border-t border-line py-6 last:border-b sm:grid-cols-[9rem_1fr]"
          >
            <span className="font-display text-3xl font-bold text-brand sm:text-4xl">
              {r.k}
            </span>
            <div>
              <h3 className="font-semibold">
                <span className="mr-2 font-mono text-xs text-ink-3">
                  0{i + 1}
                </span>
                {r.t}
              </h3>
              <p className="mt-1 text-ink-2">{r.d}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function HowItWorks() {
  const { duplicatePairs, state } = useCivicStore()
  const samplePair = duplicatePairs[0]

  return (
    <section className="bg-paper-2/70 py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-brand">
          How it works
        </p>
        <h2 className="mt-4 max-w-3xl font-display text-5xl leading-[1.02] sm:text-6xl">
          Report on the street. Dedupe transparently. Resolve on time.
        </h2>

        <div className="mt-16 grid gap-8 lg:grid-cols-3">
          <div className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6">
            <div>
              <span className="font-mono text-xs font-semibold text-brand">
                01 · RESIDENT PORTAL
              </span>
              <h3 className="mt-2 font-display text-2xl">
                Photo + pin + live duplicate check
              </h3>
              <p className="mt-2 text-sm text-ink-2">
                As a resident types a complaint and drops a map pin, Wardline
                checks nearby buckets and surfaces likely matches right before
                submit.
              </p>
            </div>
            <Link
              to="/report"
              className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand"
            >
              Try the report form
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6">
            <div>
              <span className="font-mono text-xs font-semibold text-accent">
                02 · MODERATION DESK
              </span>
              <h3 className="mt-2 font-display text-2xl">
                Explainable merge &amp; split
              </h3>
              <p className="mt-2 text-sm text-ink-2">
                Inspect side-by-side photos, distance, bucket match and shared
                keywords. Merge true duplicates or split wrong groupings back
                out anytime.
              </p>
              {samplePair && (
                <div className="mt-4 rounded-xl border border-line bg-paper p-3">
                  <SimilarityMeter score={samplePair.score} />
                </div>
              )}
            </div>
            <Link
              to="/staff"
              search={{ tab: 'moderation' }}
              className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand"
            >
              Open moderation queue
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6">
            <div>
              <span className="font-mono text-xs font-semibold text-brand">
                03 · AUTO-ROUTING &amp; SLA
              </span>
              <h3 className="mt-2 font-display text-2xl">
                Configurable category rules
              </h3>
              <p className="mt-2 text-sm text-ink-2">
                Map each category to its owning department, crew, priority, and
                SLA clock. Ward offices immediately see overdue risk across{' '}
                {state.rules.length} categories.
              </p>
            </div>
            <Link
              to="/rules"
              className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand"
            >
              Configure SLA rules
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

function Audience() {
  const rows = [
    [
      'Residents',
      'File issues with a photo and pin in 30 seconds, see if neighbors already reported it, and track every update with a receipt code.',
    ],
    [
      'Municipal staff',
      'Work one clean queue per department instead of triaging five identical complaints for the same pothole.',
    ],
    [
      'Moderators',
      'Review explainable duplicate scores, merge matches, dismiss false positives, or split mistaken groupings with full history.',
    ],
    [
      'Ward offices',
      'Monitor live SLA timers, department workloads, and overdue hot-spots before small problems turn into long-running escalations.',
    ],
  ]
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="font-display text-5xl leading-[1.02]">
            Designed for the whole civic loop.
          </h2>
          <div className="mt-5 flex items-center gap-3 text-xs text-ink-2">
            <span className="inline-flex items-center gap-1">
              <GitMerge className="h-3.5 w-3.5 text-brand" /> Merge
            </span>
            <span className="inline-flex items-center gap-1">
              <Split className="h-3.5 w-3.5 text-accent" /> Split
            </span>
            <span className="inline-flex items-center gap-1">
              <Scale className="h-3.5 w-3.5 text-brand" /> Audit
            </span>
          </div>
        </div>
        <dl className="lg:col-span-8">
          {rows.map(([who, what]) => (
            <div
              key={who}
              className="group grid gap-2 border-t border-line py-5 transition-colors hover:bg-card sm:grid-cols-[13rem_1fr] sm:px-3"
            >
              <dt className="font-semibold group-hover:text-brand">{who}</dt>
              <dd className="text-ink-2">{what}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

function ClosingBand() {
  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6">
      <div className="relative overflow-hidden rounded-3xl bg-brand px-8 py-14 text-white sm:px-14 dark:text-[#0e1312]">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] opacity-80">
          Live interactive demo
        </p>
        <h2 className="mt-4 max-w-2xl font-display text-5xl leading-[1.02]">
          Spot a pothole near Metro Gate 2? Watch duplicate detection catch it
          live.
        </h2>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/report"
            className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-semibold text-[#0d5c4d] transition-transform hover:-translate-y-0.5 dark:bg-[#0e1312] dark:text-[#2dd4bf]"
          >
            <Send className="h-4 w-4" /> Submit a test report
          </Link>
          <Link
            to="/staff"
            className="inline-flex items-center gap-2 rounded-full border border-white/35 px-6 py-3 font-semibold text-white transition-colors hover:bg-white/10 dark:border-[#0e1312]/35 dark:text-[#0e1312]"
          >
            Inspect the moderation queue
          </Link>
        </div>
      </div>
    </section>
  )
}
