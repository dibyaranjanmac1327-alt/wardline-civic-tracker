import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Construction,
  Droplets,
  Footprints,
  HelpCircle,
  Lightbulb,
  Trash2,
  Waves,
  Wrench,
} from 'lucide-react'
import {
  CATEGORY_LABELS,
  PRIORITY_META,
  STATUS_META,
  getSlaSnapshot,
} from '../lib/routing'
import type {
  Issue,
  IssueCategory,
  IssueStatus,
  Priority,
  ScoreBreakdown,
} from '../lib/types'

export const CATEGORY_ICONS: Record<IssueCategory, typeof Construction> = {
  pothole: Construction,
  streetlight: Lightbulb,
  garbage: Trash2,
  water: Droplets,
  drainage: Waves,
  sidewalk: Footprints,
  other: HelpCircle,
}

export function CategoryBadge({ category }: { category: IssueCategory }) {
  const Icon = CATEGORY_ICONS[category] ?? HelpCircle
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium text-ink">
      <Icon className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
      {CATEGORY_LABELS[category]}
    </span>
  )
}

export function StatusBadge({ status }: { status: IssueStatus }) {
  const meta = STATUS_META[status]
  const Icon =
    status === 'resolved' || status === 'closed'
      ? CheckCircle2
      : status === 'in_progress'
        ? Wrench
        : Clock
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-0.5 text-xs font-medium text-ink">
      <Icon
        className="h-3.5 w-3.5"
        style={{ color: meta.color }}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  )
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const meta = PRIORITY_META[priority]
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-2">
      <span
        className="h-2 w-2 rounded-full"
        style={{ background: meta.color }}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  )
}

export function SlaChip({
  issue,
  nowMs,
  compact = false,
}: {
  issue: Pick<Issue, 'status' | 'openedAt' | 'slaDueAt' | 'resolvedAt'>
  nowMs?: number
  compact?: boolean
}) {
  const sla = getSlaSnapshot(issue, nowMs)
  const Icon =
    sla.state === 'overdue'
      ? AlertOctagon
      : sla.state === 'warning'
        ? AlertTriangle
        : sla.state === 'resolved'
          ? CheckCircle2
          : Clock

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-0.5 font-mono text-[11px] font-medium"
      style={{
        borderColor: `color-mix(in srgb, ${sla.color} 40%, var(--line))`,
        color: sla.color,
      }}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{compact ? sla.shortLabel : sla.label}</span>
    </span>
  )
}

export function SlaProgressBar({
  issue,
  nowMs,
}: {
  issue: Pick<Issue, 'status' | 'openedAt' | 'slaDueAt' | 'resolvedAt'>
  nowMs?: number
}) {
  const sla = getSlaSnapshot(issue, nowMs)
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-ink-2">SLA timer</span>
        <span className="font-mono font-medium" style={{ color: sla.color }}>
          {sla.label}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-paper-2">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${Math.max(4, sla.elapsedPct)}%`,
            background: sla.color,
          }}
        />
      </div>
    </div>
  )
}

export function SimilarityMeter({ score }: { score: ScoreBreakdown }) {
  const pct = Math.round(score.total * 100)
  const tone =
    pct >= 75
      ? 'var(--status-critical)'
      : pct >= 55
        ? 'var(--status-warning)'
        : 'var(--brand)'
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-wider text-ink-3">
          Match confidence
        </span>
        <span
          className="font-display text-2xl font-bold leading-none"
          style={{ color: tone }}
        >
          {pct}%
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <FactorBar label="Location" value={score.proximity} />
        <FactorBar label="Text" value={score.text} />
        <FactorBar label="Category" value={score.category} />
      </div>
    </div>
  )
}

function FactorBar({ label, value }: { label: string; value: number }) {
  const pct = Math.round(value * 100)
  return (
    <div>
      <div className="mb-1 flex justify-between font-mono text-[10px] text-ink-2">
        <span>{label}</span>
        <span>{pct}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-paper-2">
        <div
          className="h-full rounded-full bg-brand"
          style={{ width: `${Math.max(4, pct)}%` }}
        />
      </div>
    </div>
  )
}
