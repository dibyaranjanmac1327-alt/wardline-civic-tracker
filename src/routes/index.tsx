import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, GitMerge, Send } from 'lucide-react'
import { computeWeightedScore } from '../lib/duplicates'
import { getSlaSnapshot } from '../lib/routing'
import { useCivicStore } from '../lib/store'

export const Route = createFileRoute('/')({ component: Landing })

function Landing() {
  return (
    <>
      <Hero />
      <CityTicker />
      <GuidedPath />
      <ClosingBand />
    </>
  )
}

function Hero() {
  const { publicSummary, pendingReviewCount } = useCivicStore()
  const stats = publicSummary?.stats
  const issues = publicSummary?.issues ?? []
  const overdueCount = issues.filter(
    (i) => i.status !== 'closed' && getSlaSnapshot(i).state === 'overdue',
  ).length

  // Computed by the exact same scoring function used on the server.
  const exampleScore = computeWeightedScore(0.92, 0.37, true, 28)
  const examplePct = Math.round(exampleScore * 100)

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
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-12 lg:pt-20">
        <div className="lg:col-span-6">
          <p className="rise mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-card px-3.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-2">
            <span
              className="h-1.5 w-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            Bhubaneswar Civic Issue Desk
          </p>
          <h1
            className="rise font-display text-[3rem] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-6xl lg:text-[4.6rem]"
            style={{ animationDelay: '70ms' }}
          >
            Ten reports of one pothole shouldn’t look like{' '}
            <span className="text-brand">ten backlogs.</span>
          </h1>
          <p
            className="rise mt-6 max-w-xl text-lg leading-relaxed text-ink-2"
            style={{ animationDelay: '140ms' }}
          >
            Residents send a photo and pin; staff track one real deadline.
            Every original report stays preserved so merges can always be split
            back out.
          </p>
          <div
            className="rise mt-8 flex flex-wrap gap-3"
            style={{ animationDelay: '210ms' }}
          >
            <Link
              to="/report"
              className="group inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 font-semibold text-white shadow-[0_12px_28px_-12px_var(--brand)] transition-transform hover:-translate-y-0.5 active:translate-y-0 dark:text-[#0e1312]"
            >
              <Send className="h-4 w-4" />
              Report a local problem
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              to="/staff"
              className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-card px-6 py-3 font-semibold text-ink transition-colors hover:border-brand hover:text-brand"
            >
              <GitMerge className="h-4 w-4" />
              Staff desk
              {pendingReviewCount > 0 && (
                <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[10px] text-white">
                  {pendingReviewCount} awaiting review
                </span>
              )}
            </Link>
          </div>

          <dl
            className="rise mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-6"
            style={{ animationDelay: '280ms' }}
          >
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                Reports filed
              </dt>
              <dd className="font-display text-3xl font-bold text-ink">
                {stats?.totalReports ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                Grouped
              </dt>
              <dd className="font-display text-3xl font-bold text-brand">
                {stats?.duplicatesGrouped ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                Overdue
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
                {publicSummary ? overdueCount : '—'}
              </dd>
            </div>
          </dl>
        </div>

        <div
          className="rise space-y-4 lg:col-span-6"
          style={{ animationDelay: '260ms' }}
        >
          <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-[0_28px_60px_-28px_rgba(13,92,77,0.3)]">
            <img
              src="/merge-demo.gif"
              alt="Animation showing two nearby pothole reports merging into one issue with earliest deadline kept, and splitting back out if needed"
              className="block w-full"
            />
          </div>

          {/* Live match example computed with the exact production scoring function */}
          <div className="rounded-2xl border border-line bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-brand">
                  Live scoring formula check
                </p>
                <p className="mt-0.5 font-mono text-xs text-ink-2">
                  Location 92% · Text 37% · Category 100%
                </p>
              </div>
              <span className="font-display text-3xl font-bold text-brand">
                {examplePct}%
              </span>
            </div>
            <p className="mt-2 text-xs text-ink-3">
              Computed with the same <code>computeWeightedScore</code> function
              used by the server —{' '}
              <Link to="/rules" className="text-brand hover:underline">
                see formula details
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}

function CityTicker() {
  const { publicSummary } = useCivicStore()
  const rules = publicSummary?.rules ?? []
  if (rules.length === 0) return null

  return (
    <div
      className="overflow-hidden border-y border-line bg-brand py-3 text-white dark:text-[#0e1312]"
      aria-label="Service deadlines by category"
    >
      <div className="marquee flex w-max gap-10 whitespace-nowrap font-mono text-xs font-medium">
        <ul className="flex gap-10">
          {rules.map((rule) => (
            <li key={rule.category} className="flex items-center gap-2">
              <span className="uppercase tracking-wider opacity-80">
                {rule.label}
              </span>
              <span className="opacity-50" aria-hidden="true">
                →
              </span>
              <span className="font-semibold">{rule.department}</span>
              <span className="rounded bg-white/15 px-1.5 py-0.5 dark:bg-black/15">
                {rule.slaHours}h target
              </span>
            </li>
          ))}
        </ul>
        <ul className="flex gap-10" aria-hidden="true">
          {rules.map((rule) => (
            <li key={`dup-${rule.category}`} className="flex items-center gap-2">
              <span className="uppercase tracking-wider opacity-80">
                {rule.label}
              </span>
              <span className="opacity-50">→</span>
              <span className="font-semibold">{rule.department}</span>
              <span className="rounded bg-white/15 px-1.5 py-0.5 dark:bg-black/15">
                {rule.slaHours}h target
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function GuidedPath() {
  const steps = [
    {
      num: 'Step 1',
      title: 'Submit a duplicate',
      body: 'Open Demo tools to fill a second nearby pothole report and see the plain “Is this the same problem?” prompt.',
      cta: 'Open report form',
      to: '/report' as const,
      search: { demo: '1' },
    },
    {
      num: 'Step 2',
      title: 'Review the match',
      body: 'Use “Try as demo staff” to inspect photos side by side, distance, matched keywords, and deadline impact.',
      cta: 'Open moderation queue',
      to: '/staff' as const,
      search: { tab: 'moderation' as const },
    },
    {
      num: 'Step 3',
      title: 'Merge or split it',
      body: 'Merge confirmed duplicates into one issue — or split a wrong grouping back out in a single click.',
      cta: 'Inspect grouped issues',
      to: '/staff' as const,
      search: { tab: 'issues' as const },
    },
  ]

  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
      <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-brand">
        Guided walkthrough
      </p>
      <h2 className="mt-3 max-w-2xl font-display text-4xl leading-[1.04] sm:text-5xl">
        Try the full loop in three steps.
      </h2>

      <div className="mt-12 grid gap-6 lg:grid-cols-3">
        {steps.map((s) => (
          <div
            key={s.num}
            className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6"
          >
            <div>
              <span className="font-mono text-xs font-semibold uppercase text-brand">
                {s.num}
              </span>
              <h3 className="mt-2 font-display text-2xl">{s.title}</h3>
              <p className="mt-2 text-sm text-ink-2">{s.body}</p>
            </div>
            <Link
              to={s.to}
              search={s.search}
              className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand"
            >
              {s.cta}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        ))}
      </div>
    </section>
  )
}

function ClosingBand() {
  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6">
      <div className="rounded-3xl bg-brand px-8 py-12 text-white sm:px-14 dark:text-[#0e1312]">
        <h2 className="max-w-2xl font-display text-4xl leading-[1.04] sm:text-5xl">
          Spot a local problem? Report it with a photo and live pin.
        </h2>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link
            to="/report"
            className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-semibold text-[#0d5c4d] transition-transform hover:-translate-y-0.5 dark:bg-[#0e1312] dark:text-[#2dd4bf]"
          >
            <Send className="h-4 w-4" /> Submit a report
          </Link>
          <Link
            to="/report"
            search={{ demo: '1' }}
            className="inline-flex items-center gap-2 rounded-full border border-white/35 px-6 py-3 font-semibold text-white transition-colors hover:bg-white/10 dark:border-[#0e1312]/35 dark:text-[#0e1312]"
          >
            Try Demo tools
          </Link>
        </div>
      </div>
    </section>
  )
}
