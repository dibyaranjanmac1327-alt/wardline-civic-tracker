import { createFileRoute } from '@tanstack/react-router'
import { RefreshCw, SlidersHorizontal } from 'lucide-react'
import { DepartmentLoadChart } from '../components/SlaChart'
import { Toast, useToast } from '../components/Toast'
import { getSlaSnapshot } from '../lib/routing'
import { WARDS } from '../lib/seed'
import { useCivicStore } from '../lib/store'
import type { Priority } from '../lib/types'

export const Route = createFileRoute('/rules')({ component: RulesPage })

function RulesPage() {
  const { state, updateRule, reapplyRulesToOpen } = useCivicStore()
  const { toast, show } = useToast()

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-brand">
            Routing &amp; Service Levels
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl">
            Configurable department &amp; SLA rules
          </h1>
          <p className="mt-2 max-w-2xl text-ink-2">
            Every category automatically assigns an owning department, default
            field crew, priority, and SLA timer. Adjust targets here and
            re-apply them live across open issues.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            reapplyRulesToOpen()
            show(
              'Re-applied updated department & SLA rules to all open issues.',
            )
          }}
          className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 dark:text-[#0e1312]"
        >
          <RefreshCw className="h-4 w-4" />
          Re-apply rules to open issues
        </button>
      </div>

      {/* Rules table */}
      <section className="mt-8 overflow-hidden rounded-2xl border border-line bg-card">
        <div className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-xs font-semibold text-ink-2">
          <SlidersHorizontal className="h-4 w-4 text-brand" />
          Category → Department routing matrix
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
              {state.rules.map((rule) => (
                <tr key={rule.category} className="hover:bg-paper/60">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-ink">{rule.label}</p>
                    <p className="text-xs text-ink-3">{rule.description}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <input
                      value={rule.department}
                      onChange={(e) =>
                        updateRule(rule.category, { department: e.target.value })
                      }
                      aria-label={`Department for ${rule.label}`}
                      className="w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs font-medium text-ink"
                    />
                  </td>
                  <td className="px-4 py-3.5">
                    <input
                      value={rule.defaultCrew}
                      onChange={(e) =>
                        updateRule(rule.category, { defaultCrew: e.target.value })
                      }
                      aria-label={`Default crew for ${rule.label}`}
                      className="w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs text-ink"
                    />
                  </td>
                  <td className="px-4 py-3.5">
                    <input
                      type="number"
                      min={1}
                      max={240}
                      value={rule.slaHours}
                      onChange={(e) =>
                        updateRule(rule.category, {
                          slaHours: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      aria-label={`SLA hours for ${rule.label}`}
                      className="w-20 rounded-lg border border-line bg-paper px-2.5 py-1.5 font-mono text-xs font-semibold text-ink"
                    />
                  </td>
                  <td className="px-4 py-3.5">
                    <select
                      value={rule.priority}
                      onChange={(e) =>
                        updateRule(rule.category, {
                          priority: e.target.value as Priority,
                        })
                      }
                      aria-label={`Priority for ${rule.label}`}
                      className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs text-ink"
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
          <DepartmentLoadChart issues={state.issues} />
        </section>

        <section className="rounded-2xl border border-line bg-card p-6 lg:col-span-5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
            Ward Service Levels
          </p>
          <h2 className="mt-1 font-display text-2xl">SLA snapshot by ward</h2>
          <div className="mt-4 space-y-3">
            {[
              ...WARDS,
              ...(state.issues.some((i) => i.ward === 'LIVE-GPS')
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
              const wardIssues = state.issues.filter((i) => i.ward === w.id)
              const overdue = wardIssues.filter(
                (i) => getSlaSnapshot(i).state === 'overdue',
              ).length
              const reports = wardIssues.reduce(
                (acc, i) => acc + i.reportIds.length,
                0,
              )
              const onTrack =
                wardIssues.length === 0
                  ? 100
                  : Math.round(
                      ((wardIssues.length - overdue) / wardIssues.length) * 100,
                    )
              return (
                <div
                  key={w.id}
                  className="rounded-xl border border-line bg-paper p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-ink">{w.name}</span>
                    <span className="font-mono text-[11px] font-semibold text-brand">
                      {onTrack}% on-track
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-2">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${onTrack}%`,
                        background:
                          overdue > 0
                            ? 'var(--status-warning)'
                            : 'var(--status-good)',
                      }}
                    />
                  </div>
                  <p className="mt-1.5 font-mono text-[10px] text-ink-3">
                    {w.officer} · {wardIssues.length} issues ({reports} reports)
                    {overdue > 0 ? ` · ${overdue} overdue` : ''}
                  </p>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      <Toast toast={toast} />
    </div>
  )
}
