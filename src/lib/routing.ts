import { toBucket } from './duplicates'
import type {
  DepartmentRule,
  Issue,
  IssueCategory,
  IssueStatus,
  Priority,
  Report,
} from './types'

export const DEFAULT_RULES: DepartmentRule[] = [
  {
    category: 'pothole',
    label: 'Pothole / Road Damage',
    department: 'Roads & Highways',
    slaHours: 24,
    priority: 'high',
    defaultCrew: 'Rapid Patch Crew A',
    description: 'Potholes, sunken manholes, asphalt cracks, and damaged speed breakers.',
  },
  {
    category: 'streetlight',
    label: 'Broken Streetlight',
    department: 'Electrical & Lighting',
    slaHours: 18,
    priority: 'medium',
    defaultCrew: 'Night Lighting Squad',
    description: 'Dark poles, flickering LED fixtures, exposed pole wiring, or timer faults.',
  },
  {
    category: 'garbage',
    label: 'Missed Garbage Pickup',
    department: 'Sanitation & Waste',
    slaHours: 12,
    priority: 'high',
    defaultCrew: 'Ward Sanitation Van 3',
    description: 'Overflowing community bins, skipped door-to-door pickup, or illegal dumping.',
  },
  {
    category: 'water',
    label: 'Water Leak / Pipeline',
    department: 'Water Supply Board',
    slaHours: 8,
    priority: 'critical',
    defaultCrew: 'Emergency Valve Team',
    description: 'Burst supply pipes, continuous valve leaks, or low pressure contamination.',
  },
  {
    category: 'drainage',
    label: 'Blocked Drainage',
    department: 'Stormwater & Drainage',
    slaHours: 24,
    priority: 'high',
    defaultCrew: 'Desilting Unit 2',
    description: 'Choked storm grates, sewage backflow, and street waterlogging.',
  },
  {
    category: 'sidewalk',
    label: 'Sidewalk / Footpath',
    department: 'Civil Works',
    slaHours: 48,
    priority: 'low',
    defaultCrew: 'Masonry Team B',
    description: 'Broken footpath slabs, missing kerbstones, or obstructed pedestrian ramps.',
  },
  {
    category: 'other',
    label: 'Other Civic Issue',
    department: 'General Ward Desk',
    slaHours: 36,
    priority: 'low',
    defaultCrew: 'Ward Inspection Officer',
    description: 'Fallen branches, signage issues, park benches, or unclassified complaints.',
  },
]

export const CATEGORY_LABELS: Record<IssueCategory, string> = {
  pothole: 'Pothole',
  streetlight: 'Streetlight',
  garbage: 'Garbage',
  water: 'Water leak',
  drainage: 'Drainage',
  sidewalk: 'Sidewalk',
  other: 'Other',
}

export const STATUS_META: Record<
  IssueStatus,
  { label: string; color: string }
> = {
  open: { label: 'Open', color: 'var(--status-warning)' },
  assigned: { label: 'Assigned', color: 'var(--brand)' },
  in_progress: { label: 'In progress', color: 'var(--status-serious)' },
  resolved: { label: 'Resolved', color: 'var(--status-good)' },
  closed: { label: 'Closed', color: 'var(--ink-3)' },
}

export const PRIORITY_META: Record<Priority, { label: string; color: string }> =
  {
    critical: { label: 'Critical', color: 'var(--status-critical)' },
    high: { label: 'High', color: 'var(--status-serious)' },
    medium: { label: 'Medium', color: 'var(--status-warning)' },
    low: { label: 'Low', color: 'var(--ink-2)' },
  }

export function resolveRule(
  category: IssueCategory,
  rules: DepartmentRule[],
): DepartmentRule {
  return (
    rules.find((r) => r.category === category) ??
    rules[rules.length - 1] ??
    DEFAULT_RULES[DEFAULT_RULES.length - 1]
  )
}

export function computeSlaDueAt(openedAtIso: string, slaHours: number): string {
  const ms = new Date(openedAtIso).getTime() + slaHours * 3_600_000
  return new Date(ms).toISOString()
}

export type SlaState = 'resolved' | 'ok' | 'warning' | 'overdue'

export interface SlaSnapshot {
  state: SlaState
  remainingMs: number
  elapsedPct: number
  label: string
  shortLabel: string
  color: string
}

export function formatDuration(ms: number): string {
  const abs = Math.abs(ms)
  const totalMinutes = Math.round(abs / 60_000)
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const mins = totalMinutes % 60
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
  return `${Math.max(1, mins)}m`
}

export function getSlaSnapshot(
  issue: Pick<Issue, 'status' | 'openedAt' | 'slaDueAt' | 'resolvedAt'>,
  nowMs = Date.now(),
): SlaSnapshot {
  if (issue.status === 'resolved' || issue.status === 'closed') {
    const finishedMs = issue.resolvedAt
      ? new Date(issue.resolvedAt).getTime()
      : nowMs
    const dueMs = new Date(issue.slaDueAt).getTime()
    const met = finishedMs <= dueMs
    return {
      state: 'resolved',
      remainingMs: dueMs - finishedMs,
      elapsedPct: 100,
      label: met ? 'Resolved within SLA' : 'Resolved after SLA',
      shortLabel: met ? 'SLA met' : 'Late close',
      color: met ? 'var(--status-good)' : 'var(--status-warning)',
    }
  }

  const startMs = new Date(issue.openedAt).getTime()
  const dueMs = new Date(issue.slaDueAt).getTime()
  const totalMs = Math.max(1, dueMs - startMs)
  const remainingMs = dueMs - nowMs
  const elapsedPct = Math.min(100, Math.max(0, ((nowMs - startMs) / totalMs) * 100))

  if (remainingMs < 0) {
    const overdue = formatDuration(remainingMs)
    return {
      state: 'overdue',
      remainingMs,
      elapsedPct: 100,
      label: `${overdue} overdue`,
      shortLabel: `${overdue} overdue`,
      color: 'var(--status-critical)',
    }
  }

  // Warning if under 25% of SLA left or under 4 hours left.
  const isWarning = remainingMs < totalMs * 0.25 || remainingMs < 4 * 3_600_000
  if (isWarning) {
    const left = formatDuration(remainingMs)
    return {
      state: 'warning',
      remainingMs,
      elapsedPct,
      label: `Due in ${left}`,
      shortLabel: `${left} left`,
      color: 'var(--status-warning)',
    }
  }

  const left = formatDuration(remainingMs)
  return {
    state: 'ok',
    remainingMs,
    elapsedPct,
    label: `${left} left`,
    shortLabel: `${left} left`,
    color: 'var(--status-good)',
  }
}

/**
 * Recompute an issue's location centroid, bucket, and earliest SLA deadline
 * from its linked immutable reports. Never hides an older report's deadline!
 */
export function recomputeIssueGeometryAndSla(
  issue: Issue,
  reportsById: Map<string, Report>,
): Issue {
  const linked = issue.reportIds
    .map((id) => reportsById.get(id))
    .filter((r): r is Report => Boolean(r))
  if (linked.length === 0) return issue

  const avgLat =
    linked.reduce((acc, r) => acc + r.location.lat, 0) / linked.length
  const avgLng =
    linked.reduce((acc, r) => acc + r.location.lng, 0) / linked.length
  const earliest = linked.reduce((min, r) =>
    new Date(r.createdAt).getTime() < new Date(min.createdAt).getTime()
      ? r
      : min,
  )

  return {
    ...issue,
    location: {
      lat: Number(avgLat.toFixed(6)),
      lng: Number(avgLng.toFixed(6)),
    },
    bucket: toBucket(avgLat, avgLng),
    openedAt: earliest.createdAt,
    slaDueAt: computeSlaDueAt(earliest.createdAt, issue.slaHours),
    ward: earliest.ward,
    address: earliest.address,
  }
}

export function formatTimeAgo(iso: string, nowMs = Date.now()): string {
  const diff = nowMs - new Date(iso).getTime()
  if (diff < 60_000) return 'just now'
  return `${formatDuration(diff)} ago`
}

export function formatShortTime(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}
