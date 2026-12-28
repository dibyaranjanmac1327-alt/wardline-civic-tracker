import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, GitMerge, MapPin, Send, SlidersHorizontal } from 'lucide-react'
import { CategoryBadge, SlaChip, StatusBadge } from '../components/CivicBadges'
import { getSlaSnapshot } from '../lib/routing'
import { useCivicStore } from '../lib/store'

export const Route = createFileRoute('/')({ component: Landing })

function Landing() {
  return (
    <>
      <Hero />
      <CityTicker />
      <HowItWorks />
      <ClosingBand />
    </>
  )
}

function Hero() {
  const { publicSummary } = useCivicStore()
  const stats = publicSummary?.stats
  const issues = publicSummary?.issues ?? []
  const overdueCount = issues.filter(
    (i) => i.status !== 'closed' && getSlaSnapshot(i).state === 'overdue',
  ).length
  const featured = publicSummary?.featured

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
            Bhubaneswar Civic Issue Desk
          </p>
          <h1
            className="rise font-display text-[3.1rem] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-7xl lg:text-[5rem]"
            style={{ animationDelay: '70ms' }}
          >
            Ten reports of one pothole shouldn’t look like{' '}
            <span className="text-brand">ten backlogs.</span>
          </h1>
          <p
            className="rise mt-7 max-w-xl text-lg leading-relaxed text-ink-2"
            style={{ animationDelay: '150ms' }}
          >
            Residents send a photo and location; municipal staff handle one
            clear issue with a real deadline. Every original report stays
            preserved, so staff can merge or split mistakes at any time.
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
              Report a local problem
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              to="/staff"
              className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-card px-6 py-3 font-semibold text-ink transition-colors hover:border-brand hover:text-brand"
            >
              <GitMerge className="h-4 w-4" />
              Staff desk
              {stats && stats.pendingReviewCount > 0 && (
                <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[10px] text-white">
                  {stats.pendingReviewCount} awaiting review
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
                Reports filed
              </dt>
              <dd className="font-display text-3xl font-bold text-ink">
                {stats?.totalReports ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                Grouped together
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
          className="rise lg:col-span-5 lg:pt-4"
          style={{ animationDelay: '280ms' }}
        >
          {featured && (
            <article className="relative rotate-[0.5deg] rounded-2xl border border-line bg-card shadow-[0_28px_60px_-28px_rgba(13,92,77,0.3)]">
              <div className="flex items-start justify-between gap-3 p-5 pb-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-3">
                    Example issue · {featured.id}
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

              <div className="space-y-2 px-5 pb-5">
                <div className="flex flex-wrap items-center gap-2">
                  <CategoryBadge category={featured.category} />
                  <StatusBadge status={featured.status} />
                  <span className="rounded-full bg-brand-tint px-2.5 py-0.5 font-mono text-[11px] font-semibold text-brand">
                    {featured.reportCount} resident reports
                  </span>
                </div>

                <div className="space-y-2 pt-2">
                  {featured.reportThumbs.map((rep) => (
                    <div
                      key={rep.id}
                      className="flex items-center gap-3 rounded-xl border border-line bg-paper p-2.5"
                    >
                      <img
                        src={rep.photoUrl}
                        alt={rep.title}
                        className="h-11 w-14 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink">
                          {rep.title}
                        </p>
                        <p className="font-mono text-[10px] text-ink-3">
                          {rep.id}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </article>
          )}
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
        {/* Visual copy for seamless looping only — hidden from screen readers */}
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

function HowItWorks() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
      <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-brand">
        How it works
      </p>
      <h2 className="mt-3 max-w-2xl font-display text-4xl leading-[1.04] sm:text-5xl">
        Simple for residents. Honest for staff.
      </h2>

      <div className="mt-12 grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6">
          <div>
            <span className="font-mono text-xs font-semibold text-brand">
              01 · REPORT
            </span>
            <h3 className="mt-2 font-display text-2xl">Snap a photo &amp; pin it</h3>
            <p className="mt-2 text-sm text-ink-2">
              Use live GPS or search any street in English, Odia, or Hindi. If a
              neighbor already reported it nearby, we ask before submitting.
            </p>
          </div>
          <Link
            to="/report"
            className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand"
          >
            Report a problem
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6">
          <div>
            <span className="font-mono text-xs font-semibold text-accent">
              02 · REVIEW
            </span>
            <h3 className="mt-2 font-display text-2xl">
              One clear queue for staff
            </h3>
            <p className="mt-2 text-sm text-ink-2">
              Protected behind staff sign-in, moderators compare photos side by
              side, assign crews, and keep deadlines anchored to the earliest
              report.
            </p>
          </div>
          <Link
            to="/staff"
            className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand"
          >
            Open staff desk
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6">
          <div>
            <span className="font-mono text-xs font-semibold text-brand">
              03 · RULES &amp; TRACKING
            </span>
            <h3 className="mt-2 font-display text-2xl">
              Clear deadlines per department
            </h3>
            <p className="mt-2 text-sm text-ink-2">
              Each category routes automatically to the right team with its own
              service deadline. Read the matching rules and ward stats anytime.
            </p>
          </div>
          <Link
            to="/rules"
            className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand"
          >
            <SlidersHorizontal className="h-4 w-4" />
            How matching &amp; SLA rules work
          </Link>
        </div>
      </div>
    </section>
  )
}

function ClosingBand() {
  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6">
      <div className="rounded-3xl bg-brand px-8 py-12 text-white sm:px-14 dark:text-[#0e1312]">
        <h2 className="max-w-2xl font-display text-4xl leading-[1.04] sm:text-5xl">
          See a pothole, broken streetlight, or missed pickup right now?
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
            Try demo mode
          </Link>
        </div>
      </div>
    </section>
  )
}
