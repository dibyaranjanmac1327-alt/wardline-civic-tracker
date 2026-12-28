import { createFileRoute, Link } from '@tanstack/react-router'
import { Lock, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { DepartmentLoadChart } from '../components/SlaChart'
import { Toast, useToast } from '../components/Toast'
import { getSlaSnapshot } from '../lib/routing'
import { WARDS } from '../lib/seed'
import { useCivicStore } from '../lib/store'
import type { Priority } from '../lib/types'

export const Route = createFileRoute('/rules')({ component: RulesPage })

function RulesPage() {
  const {
    publicSummary,
    publicLoading,
    state,
    auth,
    updateRule,
    reapplyRulesToOpen,
  } = useCivicStore()
  const { toast, show } = useToast()

  const rules = auth.authenticated
    ? state.rules
    : (publicSummary?.rules ?? state.rules)

  const issues = auth.authenticated
    ? state.issues
    : (publicSummary?.issues ?? []).map((p) => ({
        ...p,
        assignee: '',
        bucket: '',
        reportIds: Array.from({ length: p.reportCount }, (_, i) => `${p.id}-${i}`),
        history: [],
      }))

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-brand">
            Matching Engine &amp; Service Levels
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl">
            How matching &amp; SLA rules work
          </h1>
          <p className="mt-2 max-w-2xl text-ink-2">
            Technical details of how Wardline detects possible duplicates and
            assigns each category to a municipal department with a clear service
            deadline.
          </p>
        </div>
        {auth.authenticated ? (
          <button
            type="button"
            onClick={() => {
              void reapplyRulesToOpen().then(() =>
                show(
                  'Re-applied updated department & SLA rules to all open issues.',
                ),
              )
            }}
            className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 dark:text-[#0e1312]"
          >
            <RefreshCw className="h-4 w-4" />
            Re-apply rules to open issues
          </button>
        ) : (
          <Link
            to="/staff"
            className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2 text-xs font-semibold text-ink-2 hover:border-brand hover:text-brand"
          >
            <Lock className="h-3.5 w-3.5 text-brand" />
            Sign in on Staff desk to edit rules
          </Link>
        )}
      </div>

      {/* Technical duplicate matching explainer (moved off home page) */}
      <section className="mt-8 grid gap-4 md:grid-cols-4">
        <MethodCard
          tag="Step 1"
          title="Grid bucket + 3×3 neighbor search"
          body="Every coordinate snaps to an ~150 m spatial grid cell. Comparing all 9 neighboring cells ensures reports near a boundary are never missed."
        />
        <MethodCard
          tag="Step 2"
          title="Haversine distance"
          body="True ground distance is computed up to a 350 m radius so distant complaints with similar wording are never falsely grouped."
        />
        <MethodCard
          tag="Step 3"
          title="Text-first scoring"
          body="Weighted 54% text similarity (with civic synonyms like pit/pothole, lamp/streetlight, trash/garbage), 38% proximity, and 8% category."
        />
        <MethodCard
          tag="Step 4"
          title="Low-text safeguard"
          body="When two nearby reports share under 20% text overlap (e.g. different landmarks like Metro Gate 2 vs Market Circle), the score is dampened by 45% to avoid false matches."
        />
      </section>

      {/* Rules table */}
      <section className="mt-8 overflow-hidden rounded-2xl border border-line bg-card">
        <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3.5 text-xs font-semibold text-ink-2">
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-brand" />
            Category → Department routing matrix
          </span>
          {!auth.authenticated && (
            <span className="font-mono text-[10px] text-ink-3">
              Read-only public view
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-paper font-mono text-[10px] uppercase tracking-wider text-ink-3">
                <th className="px-5 py-3">Category</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Default crew</th>
                <th className="px-4 py-3">SLA (hours)</th>
                <th className="px-4 py-3">Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rules.map((rule) => (
                <tr key={rule.category} className="hover:bg-paper/60">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-ink">{rule.label}</p>
                    <p className="text-xs text-ink-3">{rule.description}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <input
                      value={rule.department}
                      disabled={!auth.authenticated}
                      onChange={(e) =>
                        void updateRule(rule.category, {
                          department: e.target.value,
                        })
                      }
                      aria-label={`Department for ${rule.label}`}
                      className="w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs font-medium text-ink disabled:opacity-75"
                    />
                  </td>
                  <td className="px-4 py-3.5">
                    <input
                      value={rule.defaultCrew}
                      disabled={!auth.authenticated}
                      onChange={(e) =>
                        void updateRule(rule.category, {
                          defaultCrew: e.target.value,
                        })
                      }
                      aria-label={`Default crew for ${rule.label}`}
                      className="w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs text-ink disabled:opacity-75"
                    />
                  </td>
                  <td className="px-4 py-3.5">
                    <input
                      type="number"
                      min={1}
                      max={240}
                      value={rule.slaHours}
                      disabled={!auth.authenticated}
                      onChange={(e) =>
                        void updateRule(rule.category, {
                          slaHours: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      aria-label={`SLA hours for ${rule.label}`}
                      className="w-20 rounded-lg border border-line bg-paper px-2.5 py-1.5 font-mono text-xs font-semibold text-ink disabled:opacity-75"
                    />
                  </td>
                  <td className="px-4 py-3.5">
                    <select
                      value={rule.priority}
                      disabled={!auth.authenticated}
                      onChange={(e) =>
                        void updateRule(rule.category, {
                          priority: e.target.value as Priority,
                        })
                      }
                      aria-label={`Priority for ${rule.label}`}
                      className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs text-ink disabled:opacity-75"
                    >
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Analytics */}
      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-line bg-card p-6 lg:col-span-7">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
            Deduplication Impact
          </p>
          <h2 className="mt-1 font-display text-2xl">
            Raw reports vs grouped issues by department
          </h2>
          <p className="mb-4 text-xs text-ink-2">
            Orange bars show total citizen submissions; teal bars show the real
            deduplicated workload assigned to staff.
          </p>
          <DepartmentLoadChart issues={issues} />
        </section>

        <section className="rounded-2xl border border-line bg-card p-6 lg:col-span-5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
            Ward Service Levels
          </p>
          <h2 className="mt-1 font-display text-2xl">SLA snapshot by ward</h2>
          <div className="mt-4 space-y-3">
            {publicLoading && !auth.authenticated ? (
              <p className="rounded-xl border border-line bg-paper p-4 text-xs text-ink-2">
                Loading…
              </p>
            ) : (
              [
                ...WARDS,
                ...(issues.some((i) => i.ward === 'LIVE-GPS')
                  ? [
                      {
                        id: 'LIVE-GPS',
                        name: 'Live GPS Reports',
                        zone: 'External',
                        officer: 'Nearest Municipal Desk',
                        center: { lat: 0, lng: 0 },
                      },
                    ]
                  : []),
              ].map((w) => {
                const wardIssues = issues.filter((i) => i.ward === w.id)
                const overdue = wardIssues.filter(
                  (i) => getSlaSnapshot(i).state === 'overdue',
                ).length
                const reports = wardIssues.reduce(
                  (acc, i) => acc + i.reportIds.length,
                  0,
                )
                const hasIssues = wardIssues.length > 0
                const onTrack = hasIssues
                  ? Math.round(
                      ((wardIssues.length - overdue) / wardIssues.length) * 100,
                    )
                  : null
                return (
                  <div
                    key={w.id}
                    className="rounded-xl border border-line bg-paper p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink">{w.name}</span>
                      <span className="font-mono text-[11px] font-semibold text-brand">
                        {onTrack != null ? `${onTrack}% on-track` : '—'}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-2">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${onTrack ?? 0}%`,
                          background:
                            overdue > 0
                              ? 'var(--status-warning)'
                              : 'var(--status-good)',
                        }}
                      />
                    </div>
                    <p className="mt-1.5 font-mono text-[10px] text-ink-3">
                      {hasIssues
                        ? `${w.officer} · ${wardIssues.length} issue${wardIssues.length === 1 ? '' : 's'} (${reports} report${reports === 1 ? '' : 's'})${overdue > 0 ? ` · ${overdue} overdue` : ''}`
                        : `${w.officer} · —`}
                    </p>
                  </div>
                )
              })
            )}
          </div>
        </section>
      </div>

      <Toast toast={toast} />
    </div>
  )
}

function MethodCard({
  tag,
  title,
  body,
}: {
  tag: string
  title: string
  body: string
}) {
  return (
    <article className="rounded-2xl border border-line bg-card p-5">
      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-brand">
        {tag}
      </p>
      <h2 className="mt-1.5 font-display text-lg leading-snug text-ink">
        {title}
      </h2>
      <p className="mt-1.5 text-xs leading-relaxed text-ink-2">{body}</p>
    </article>
  )
}
