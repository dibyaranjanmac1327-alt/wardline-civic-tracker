import { createFileRoute } from '@tanstack/react-router'
import {
  CheckCircle2,
  ExternalLink,
  GitMerge,
  History,
  KeyRound,
  LocateFixed,
  LogOut,
  MapPin,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Split,
  Trash2,
  Undo2,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  CategoryBadge,
  PriorityBadge,
  SimilarityMeter,
  SlaChip,
  SlaProgressBar,
  StatusBadge,
} from '../components/CivicBadges'
import { PlaceSearchBox } from '../components/PlaceSearchBox'
import { StaffLogin } from '../components/StaffLogin'
import { Toast, useToast } from '../components/Toast'
import { WardMap } from '../components/WardMap'
import { distanceMeters, formatDistance } from '../lib/duplicates'
import {
  formatAccuracy,
  formatCoords,
  googleMapsUrl,
  osmUrl,
} from '../lib/geolocation'
import { defaultDrivingAdvice } from '../lib/hazards'
import {
  CATEGORY_LABELS,
  STATUS_META,
  formatShortTime,
  formatTimeAgo,
  getSlaSnapshot,
} from '../lib/routing'
import { WARDS } from '../lib/seed'
import { useCivicStore, type AdminUserSummary } from '../lib/store'
import type { GeoPoint, IssueCategory, IssueStatus, Priority } from '../lib/types'

type StaffTab = 'issues' | 'moderation' | 'map' | 'accounts'

export const Route = createFileRoute('/staff')({
  validateSearch: (
    s: Record<string, unknown>,
  ): { tab?: StaffTab; issue?: string } => ({
    tab:
      s.tab === 'moderation' ||
      s.tab === 'map' ||
      s.tab === 'issues' ||
      s.tab === 'accounts'
        ? (s.tab as StaffTab)
        : undefined,
    issue: typeof s.issue === 'string' ? s.issue : undefined,
  }),
  component: StaffPage,
})

const STATUSES: IssueStatus[] = [
  'open',
  'assigned',
  'in_progress',
  'resolved',
  'closed',
]
const PRIORITIES: Priority[] = ['critical', 'high', 'medium', 'low']
const CATEGORIES: IssueCategory[] = [
  'pothole',
  'streetlight',
  'garbage',
  'water',
  'drainage',
  'sidewalk',
  'other',
]

function StaffPage() {
  const search = Route.useSearch()
  const {
    state,
    duplicatePairs,
    pendingReviewCount,
    reportsById,
    auth,
    isStaffUser,
    retryAuth,
    logout,
    mergeIssues,
    splitReport,
    updateIssue,
    verifyIssue,
    deleteResolvedIssue,
    purgeResolvedIssues,
    dismissPair,
    restorePair,
    fetchUsers,
    adminResetUserPassword,
    adminDeleteUser,
    resetDemo,
  } = useCivicStore()
  const { toast, show } = useToast()

  const [tab, setTab] = useState<StaffTab>(search.tab ?? 'issues')
  const [selectedId, setSelectedId] = useState<string>(
    search.issue ?? state.issues[0]?.id ?? '',
  )
  const [query, setQuery] = useState('')
  const [deptFilter, setDeptFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [slaFilter, setSlaFilter] = useState('all')
  const [manualMergeId, setManualMergeId] = useState('')
  const [noteText, setNoteText] = useState('')
  const [adviceDraft, setAdviceDraft] = useState('')
  const [mapFocus, setMapFocus] = useState<GeoPoint | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [confirmPurge, setConfirmPurge] = useState(false)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [usersList, setUsersList] = useState<AdminUserSummary[]>([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersError, setUsersError] = useState<string | null>(null)
  const [resetTargetId, setResetTargetId] = useState<string | null>(null)
  const [newUserPassword, setNewUserPassword] = useState('')
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null)

  useEffect(() => {
    if (tab !== 'accounts' || auth.user?.role !== 'admin') return
    setUsersLoading(true)
    setUsersError(null)
    void fetchUsers().then((res) => {
      if (res.ok) setUsersList(res.users)
      else setUsersError(res.error || 'Could not load registered accounts.')
      setUsersLoading(false)
    })
  }, [tab, auth.user?.role, fetchUsers])

  useEffect(() => {
    if (search.tab) setTab(search.tab)
  }, [search.tab])

  useEffect(() => {
    if (search.issue) setSelectedId(search.issue)
  }, [search.issue])

  const selectedIssue =
    state.issues.find((i) => i.id === selectedId) ?? state.issues[0] ?? null

  useEffect(() => {
    setConfirmDeleteId(null)
    if (!selectedIssue) return
    setAdviceDraft(
      selectedIssue.drivingAdvice ||
        defaultDrivingAdvice(selectedIssue.category),
    )
  }, [selectedIssue?.id, selectedIssue?.drivingAdvice, selectedIssue?.category])

  const departments = useMemo(
    () =>
      Array.from(
        new Set([
          ...state.rules.map((r) => r.department),
          ...state.issues.map((i) => i.department),
        ]),
      ),
    [state.rules, state.issues],
  )

  const filteredIssues = useMemo(() => {
    const q = query.trim().toLowerCase()
    return state.issues
      .filter((i) => {
        if (deptFilter !== 'all' && i.department !== deptFilter) return false
        if (statusFilter !== 'all' && i.status !== statusFilter) return false
        if (slaFilter !== 'all' && getSlaSnapshot(i).state !== slaFilter)
          return false
        if (!q) return true
        return (
          i.id.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          i.address.toLowerCase().includes(q) ||
          i.bucket.toLowerCase().includes(q) ||
          i.ward.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => {
        const rank = { overdue: 0, warning: 1, ok: 2, resolved: 3 }
        const ra = rank[getSlaSnapshot(a).state]
        const rb = rank[getSlaSnapshot(b).state]
        if (ra !== rb) return ra - rb
        return (
          new Date(a.slaDueAt).getTime() - new Date(b.slaDueAt).getTime()
        )
      })
  }, [state.issues, query, deptFilter, statusFilter, slaFilter])

  const kpis = useMemo(() => {
    const openIssues = state.issues.filter(
      (i) => i.status !== 'resolved' && i.status !== 'closed',
    )
    const overdue = openIssues.filter(
      (i) => getSlaSnapshot(i).state === 'overdue',
    ).length
    const deduped = Math.max(0, state.reports.length - state.issues.length)
    return {
      active: openIssues.length,
      deduped,
      queue: duplicatePairs.length,
      overdue,
    }
  }, [state.issues, state.reports.length, duplicatePairs.length])

  const selectedReports = useMemo(() => {
    if (!selectedIssue) return []
    return selectedIssue.reportIds
      .map((id) => reportsById.get(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      )
  }, [selectedIssue, reportsById])

  const selectedPairs = useMemo(() => {
    if (!selectedIssue) return []
    return duplicatePairs.filter(
      (p) => p.issueA.id === selectedIssue.id || p.issueB.id === selectedIssue.id,
    )
  }, [duplicatePairs, selectedIssue])

  const handleMerge = async (
    targetId: string,
    sourceId: string,
    reason?: string,
  ) => {
    await mergeIssues(targetId, sourceId, reason)
    setSelectedId(targetId)
    setManualMergeId('')
    show(
      `Merged ${sourceId} into ${targetId}. Earliest SLA preserved & all reports kept.`,
    )
  }

  const handleSplit = async (issueId: string, reportId: string) => {
    const createdId = await splitReport(issueId, reportId)
    if (createdId) {
      setSelectedId(createdId)
      show(
        `Split ${reportId} out of ${issueId} into new issue ${createdId}. Both SLA clocks updated.`,
      )
    }
  }

  const handleAddNote = async () => {
    if (!selectedIssue || !noteText.trim()) return
    const res = await updateIssue(selectedIssue.id, {}, noteText.trim())
    if (!res.ok) {
      show(res.error || 'Could not save audit note.')
      return
    }
    setNoteText('')
    show(`Added audit note to ${selectedIssue.id}.`)
  }

  const handleFieldUpdate = async (
    issueId: string,
    patch: Parameters<typeof updateIssue>[1],
    okMessage: string,
  ) => {
    setBusyKey(`update-${issueId}`)
    const res = await updateIssue(issueId, patch)
    setBusyKey(null)
    if (!res.ok) {
      show(res.error || 'Could not update issue.')
      return
    }
    show(okMessage)
  }

  const handleConfirmDeleteIssue = async (issueId: string) => {
    setBusyKey(`delete-${issueId}`)
    const res = await deleteResolvedIssue(issueId)
    setBusyKey(null)
    setConfirmDeleteId(null)
    if (!res.ok) {
      show(res.error || 'Could not remove issue from server.')
      return
    }
    if (selectedId === issueId) {
      const nextRemaining = state.issues.find((i) => i.id !== issueId)
      setSelectedId(nextRemaining?.id ?? '')
    }
    show(
      `Removed ${issueId} (${res.removedReports ?? 0} linked report${res.removedReports === 1 ? '' : 's'}) from the server.`,
    )
  }

  const handleConfirmPurgeResolved = async () => {
    setBusyKey('purge')
    const res = await purgeResolvedIssues()
    setBusyKey(null)
    setConfirmPurge(false)
    if (!res.ok) {
      show(res.error || 'Could not remove resolved issues.')
      return
    }
    const remaining = state.issues.find(
      (i) => i.status !== 'resolved' && i.status !== 'closed',
    )
    setSelectedId(remaining?.id ?? '')
    show(
      `Removed ${res.removedIssues ?? 0} resolved issue${res.removedIssues === 1 ? '' : 's'} (${res.removedReports ?? 0} report${res.removedReports === 1 ? '' : 's'}) from the server.`,
    )
  }

  if (!auth.checked) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center text-sm text-ink-2">
        Checking staff session…
      </div>
    )
  }

  if (auth.timedOut && !auth.authenticated) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="space-y-4 rounded-2xl border border-line bg-card p-7 text-center">
          <h1 className="font-display text-2xl text-ink">Couldn’t connect</h1>
          <p className="text-sm text-ink-2">
            The server did not respond within 8 seconds. Check that the backend
            is running and try again.
          </p>
          <button
            type="button"
            onClick={retryAuth}
            className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white dark:text-[#0e1312]"
          >
            <RotateCcw className="h-4 w-4" />
            Retry
          </button>
        </div>
      </div>
    )
  }

  if (!auth.authenticated || !isStaffUser) {
    return (
      <div className="space-y-2">
        {auth.authenticated && !isStaffUser && (
          <p className="mx-auto mt-8 max-w-md rounded-xl border border-accent/40 bg-accent-tint/50 px-4 py-3 text-center text-xs text-ink">
            You’re signed in as a <strong>Resident</strong> (
            {auth.user?.name || auth.user?.username}). Sign in or create a{' '}
            <strong>Staff</strong> account below to access the Staff Desk.
          </p>
        )}
        <StaffLogin />
      </div>
    )
  }

  const isAdmin = auth.user?.role === 'admin'
  const canCleanup = auth.user?.role === 'admin' || auth.user?.role === 'staff'
  const resolvedCount = state.issues.filter(
    (i) => i.status === 'resolved' || i.status === 'closed',
  ).length

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-brand">
            Municipal Staff Desk
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl">
            Issues, SLA &amp; Moderation
          </h1>
          <p className="mt-2 max-w-2xl text-ink-2">
            Assign departments, track service deadlines, review duplicate
            suggestions, and merge or split grouped reports without losing any
            history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-line bg-card px-3 py-1.5 font-mono text-[11px] text-ink-2">
            Signed in:{' '}
            <strong className="text-ink">
              {auth.user?.label || auth.user?.username}
            </strong>
          </span>
          {canCleanup && resolvedCount > 0 && !confirmPurge && (
            <button
              type="button"
              disabled={busyKey === 'purge'}
              onClick={() => setConfirmPurge(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-500/20 disabled:opacity-50 dark:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove resolved ({resolvedCount})
            </button>
          )}
          {canCleanup && resolvedCount > 0 && confirmPurge && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-red-500/50 bg-red-500/10 px-2.5 py-1 text-xs">
              <span className="px-1 font-semibold text-red-700 dark:text-red-300">
                Delete {resolvedCount} resolved?
              </span>
              <button
                type="button"
                disabled={busyKey === 'purge'}
                onClick={() => void handleConfirmPurgeResolved()}
                className="rounded-full bg-red-600 px-3 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {busyKey === 'purge' ? 'Removing…' : 'Confirm'}
              </button>
              <button
                type="button"
                disabled={busyKey === 'purge'}
                onClick={() => setConfirmPurge(false)}
                className="rounded-full border border-line bg-card px-2.5 py-1 font-semibold text-ink-2 hover:text-ink"
              >
                Cancel
              </button>
            </div>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                void resetDemo().then((res) =>
                  show(
                    res.ok
                      ? 'Sample data restored on the shared server.'
                      : res.error || 'Could not restore sample data.',
                  ),
                )
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-4 py-2 text-xs font-semibold text-ink-2 transition-colors hover:border-brand hover:text-brand"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore sample data
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-4 py-2 text-xs font-semibold text-ink-2 transition-colors hover:border-red-500 hover:text-red-600"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>

      {!isAdmin && (
        <p className="mt-4 rounded-xl border border-accent/40 bg-accent-tint/50 px-4 py-2.5 text-xs text-ink">
          You’re viewing <strong>Demo staff mode (sample data only)</strong>.
          You can test merge, split, and moderation freely; only an admin login
          can restore the shared dataset.
        </p>
      )}

      {/* KPI Strip */}
      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard label="Active issues" value={kpis.active} />
        <KpiCard
          label="Duplicates grouped"
          value={kpis.deduped}
          accent="var(--brand)"
        />
        <KpiCard
          label="Duplicate queue"
          value={kpis.queue}
          accent="var(--accent)"
        />
        <KpiCard
          label="Overdue SLA"
          value={kpis.overdue}
          accent={kpis.overdue > 0 ? 'var(--status-critical)' : 'var(--status-good)'}
        />
      </dl>

      {/* Tabs */}
      <div
        className="mt-6 flex flex-wrap gap-2 border-b border-line pb-4"
        role="tablist"
        aria-label="Staff views"
      >
        {(
          [
            { id: 'issues', label: `Issues (${state.issues.length})` },
            {
              id: 'moderation',
              label: `Moderation queue (${pendingReviewCount} awaiting review)`,
            },
            { id: 'map', label: 'Ward map & SLA' },
            ...(isAdmin
              ? [{ id: 'accounts' as const, label: 'Accounts' }]
              : []),
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              tab === t.id
                ? 'bg-brand text-white dark:text-[#0e1312]'
                : 'border border-line bg-card text-ink-2 hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: ISSUES */}
      {tab === 'issues' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Left list */}
          <div className="space-y-3 lg:col-span-5">
            <div className="rounded-2xl border border-line bg-card p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-3" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search ID, street, ward, bucket..."
                  className="w-full rounded-xl border border-line bg-paper py-2 pl-9 pr-3 text-sm text-ink"
                />
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  aria-label="Filter by department"
                  className="rounded-lg border border-line bg-paper px-2 py-1.5 text-xs text-ink"
                >
                  <option value="all">All depts</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                  className="rounded-lg border border-line bg-paper px-2 py-1.5 text-xs text-ink"
                >
                  <option value="all">All status</option>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_META[s].label}
                    </option>
                  ))}
                </select>
                <select
                  value={slaFilter}
                  onChange={(e) => setSlaFilter(e.target.value)}
                  aria-label="Filter by SLA health"
                  className="rounded-lg border border-line bg-paper px-2 py-1.5 text-xs text-ink"
                >
                  <option value="all">All SLA</option>
                  <option value="overdue">Overdue</option>
                  <option value="warning">Warning</option>
                  <option value="ok">On track</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredIssues.map((iss) => {
                const selected = selectedIssue?.id === iss.id
                const hasPair = duplicatePairs.some(
                  (p) => p.issueA.id === iss.id || p.issueB.id === iss.id,
                )
                return (
                  <button
                    key={iss.id}
                    type="button"
                    onClick={() => setSelectedId(iss.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition-all ${
                      selected
                        ? 'border-brand bg-brand-tint/55 shadow-sm'
                        : 'border-line bg-card hover:border-brand/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-ink-3">
                        {iss.id} · {iss.ward} · {iss.bucket}
                      </span>
                      <SlaChip issue={iss} compact />
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-ink">
                      {iss.title}
                    </h3>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <CategoryBadge category={iss.category} />
                      <StatusBadge status={iss.status} />
                      <span className="rounded-full bg-paper-2 px-2 py-0.5 font-mono text-[10px] font-semibold text-ink">
                        {iss.reportIds.length} report
                        {iss.reportIds.length === 1 ? '' : 's'}
                      </span>
                      {iss.verified &&
                        iss.status !== 'resolved' &&
                        iss.status !== 'closed' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand-tint px-2 py-0.5 font-mono text-[10px] font-semibold text-brand">
                            <ShieldCheck className="h-3 w-3" />
                            Verified
                          </span>
                        )}
                      {hasPair && (
                        <span className="rounded-full bg-accent-tint px-2 py-0.5 font-mono text-[10px] font-semibold text-accent">
                          dup check
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
              {filteredIssues.length === 0 && (
                <p className="rounded-2xl border border-dashed border-line bg-card p-6 text-center text-sm text-ink-2">
                  No issues match your filters.
                </p>
              )}
            </div>
          </div>

          {/* Right detail panel */}
          <div className="lg:col-span-7">
            {selectedIssue ? (
              <div className="space-y-5 rounded-2xl border border-line bg-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-brand">
                        {selectedIssue.id}
                      </span>
                      <PriorityBadge priority={selectedIssue.priority} />
                      <span className="rounded-full bg-paper-2 px-2 py-0.5 font-mono text-[10px] text-ink-2">
                        {selectedIssue.bucket}
                      </span>
                    </div>
                    <h2 className="mt-1.5 font-display text-3xl leading-tight">
                      {selectedIssue.title}
                    </h2>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-2">
                      <MapPin className="h-3.5 w-3.5 text-brand" />
                      {selectedIssue.address} ·{' '}
                      {WARDS.find((w) => w.id === selectedIssue.ward)?.name ??
                        selectedIssue.ward}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10px] text-ink-3">
                      <span>{formatCoords(selectedIssue.location)}</span>
                      <a
                        href={googleMapsUrl(selectedIssue.location)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 font-semibold text-brand hover:underline"
                      >
                        Google Maps <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                      <a
                        href={osmUrl(selectedIssue.location)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-ink-2 hover:text-brand hover:underline"
                      >
                        OSM <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    </div>
                  </div>
                  <SlaChip issue={selectedIssue} />
                </div>

                <SlaProgressBar issue={selectedIssue} />

                {/* Corporation verification -> public Road Safety Map & Chrome Extension */}
                <section className="space-y-2.5 rounded-xl border border-brand/30 bg-brand-tint/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-brand">
                      <ShieldCheck className="h-4 w-4" />
                      Public Road Safety &amp; Google Maps Extension
                    </span>
                    <span className="rounded-full bg-card px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink-2">
                      {selectedIssue.verified &&
                      selectedIssue.status !== 'resolved' &&
                      selectedIssue.status !== 'closed'
                        ? 'LIVE on maps'
                        : selectedIssue.status === 'resolved' ||
                            selectedIssue.status === 'closed'
                          ? 'Auto-cleared (resolved)'
                          : 'Internal only'}
                    </span>
                  </div>
                  <input
                    value={adviceDraft}
                    onChange={(e) => setAdviceDraft(e.target.value)}
                    placeholder="Driver safety note (e.g. Avoid in rain, no lights at night)..."
                    aria-label="Driver safety advice"
                    className="w-full rounded-lg border border-line bg-card px-3 py-2 text-xs text-ink"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void verifyIssue(
                          selectedIssue.id,
                          true,
                          adviceDraft,
                        ).then((res) =>
                          show(
                            res.ok
                              ? `${selectedIssue.id} verified & published to Road Safety Map + Chrome Extension.`
                              : res.error || 'Could not verify issue.',
                          ),
                        )
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white dark:text-[#0e1312]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {selectedIssue.verified
                        ? 'Update verified warning'
                        : 'Verify & publish to maps'}
                    </button>
                    {selectedIssue.verified && (
                      <button
                        type="button"
                        onClick={() => {
                          void verifyIssue(selectedIssue.id, false).then((res) =>
                            show(
                              res.ok
                                ? `${selectedIssue.id} removed from public Road Safety Map.`
                                : res.error || 'Could not unverify issue.',
                            ),
                          )
                        }}
                        className="rounded-full border border-line bg-card px-3.5 py-1.5 text-xs font-semibold text-ink-2 hover:text-ink"
                      >
                        Unpublish
                      </button>
                    )}
                  </div>
                </section>

                {canCleanup &&
                  (selectedIssue.status === 'resolved' ||
                    selectedIssue.status === 'closed') && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-xs">
                      <span className="text-ink-2">
                        {confirmDeleteId === selectedIssue.id
                          ? `Permanently delete ${selectedIssue.id} and its ${selectedIssue.reportIds.length} report(s)?`
                          : 'This issue is finished. Remove it from the server so the queue stays clean.'}
                      </span>
                      {confirmDeleteId === selectedIssue.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyKey === `delete-${selectedIssue.id}`}
                            onClick={() =>
                              void handleConfirmDeleteIssue(selectedIssue.id)
                            }
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-1.5 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {busyKey === `delete-${selectedIssue.id}`
                              ? 'Removing…'
                              : 'Confirm remove'}
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `delete-${selectedIssue.id}`}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-full border border-line bg-card px-3 py-1.5 font-semibold text-ink-2 hover:text-ink"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => setConfirmDeleteId(selectedIssue.id)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-1.5 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove from server
                        </button>
                      )}
                    </div>
                  )}

                {/* Assignment & workflow controls */}
                <div className="grid gap-3 rounded-xl border border-line bg-paper p-4 sm:grid-cols-2">
                  <label className="text-xs font-medium text-ink-2">
                    Status
                    <select
                      value={selectedIssue.status}
                      disabled={busyKey === `update-${selectedIssue.id}`}
                      onChange={(e) =>
                        void handleFieldUpdate(
                          selectedIssue.id,
                          { status: e.target.value as IssueStatus },
                          `Updated status for ${selectedIssue.id}.`,
                        )
                      }
                      className="mt-1 block w-full rounded-lg border border-line bg-card px-2.5 py-2 text-sm text-ink disabled:opacity-60"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_META[s].label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-ink-2">
                    Department
                    <select
                      value={selectedIssue.department}
                      disabled={busyKey === `update-${selectedIssue.id}`}
                      onChange={(e) =>
                        void handleFieldUpdate(
                          selectedIssue.id,
                          { department: e.target.value },
                          `Routed ${selectedIssue.id} to ${e.target.value}.`,
                        )
                      }
                      className="mt-1 block w-full rounded-lg border border-line bg-card px-2.5 py-2 text-sm text-ink disabled:opacity-60"
                    >
                      {departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-ink-2">
                    Category (re-applies SLA rule)
                    <select
                      value={selectedIssue.category}
                      disabled={busyKey === `update-${selectedIssue.id}`}
                      onChange={(e) =>
                        void handleFieldUpdate(
                          selectedIssue.id,
                          { category: e.target.value as IssueCategory },
                          `Updated category and SLA rule for ${selectedIssue.id}.`,
                        )
                      }
                      className="mt-1 block w-full rounded-lg border border-line bg-card px-2.5 py-2 text-sm text-ink disabled:opacity-60"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {CATEGORY_LABELS[c]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-ink-2">
                    Priority
                    <select
                      value={selectedIssue.priority}
                      disabled={busyKey === `update-${selectedIssue.id}`}
                      onChange={(e) =>
                        void handleFieldUpdate(
                          selectedIssue.id,
                          { priority: e.target.value as Priority },
                          `Updated priority for ${selectedIssue.id}.`,
                        )
                      }
                      className="mt-1 block w-full rounded-lg border border-line bg-card px-2.5 py-2 text-sm text-ink disabled:opacity-60"
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p.charAt(0).toUpperCase() + p.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Suggested merges for this issue */}
                {selectedPairs.length > 0 && (
                  <section className="space-y-2 rounded-xl border border-accent/40 bg-accent-tint/50 p-4">
                    <p className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                      <ShieldAlert className="h-4 w-4" />
                      Suggested duplicate{selectedPairs.length === 1 ? '' : 's'}
                    </p>
                    {selectedPairs.map((pair) => {
                      const other =
                        pair.issueA.id === selectedIssue.id
                          ? pair.issueB
                          : pair.issueA
                      return (
                        <div
                          key={pair.key}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card p-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-ink">
                              {other.id}: {other.title}
                            </p>
                            <p className="font-mono text-[10px] text-ink-2">
                              {Math.round(pair.score.total * 100)}% match ·{' '}
                              {formatDistance(pair.score.distanceMeters)} apart ·{' '}
                              {Math.round(pair.score.text * 100)}% text
                            </p>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleMerge(selectedIssue.id, other.id)
                              }
                              className="inline-flex items-center gap-1 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white dark:text-[#0e1312]"
                            >
                              <GitMerge className="h-3.5 w-3.5" />
                              Merge here
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                dismissPair(pair.issueA.id, pair.issueB.id)
                                show(
                                  `Dismissed ${pair.issueA.id} ↔ ${pair.issueB.id} as separate.`,
                                )
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink-2 hover:text-ink"
                            >
                              <X className="h-3.5 w-3.5" />
                              Not duplicate
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </section>
                )}

                {/* Linked immutable reports + Split button */}
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-xl">
                      Linked resident reports ({selectedReports.length})
                    </h3>
                    <span className="font-mono text-[10px] text-ink-3">
                      SLA anchored to earliest report
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {selectedReports.map((rep, idx) => {
                      const d = distanceMeters(selectedIssue.location, rep.location)
                      return (
                        <article
                          key={rep.id}
                          className="flex flex-col gap-3 rounded-xl border border-line bg-paper p-3.5 sm:flex-row"
                        >
                          <img
                            src={rep.photoUrl}
                            alt={rep.photoCaption ?? rep.title}
                            className="h-24 w-full shrink-0 rounded-lg object-cover sm:h-20 sm:w-28"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-brand">
                                {rep.id}
                                {idx === 0 && ' · SLA anchor'}
                              </span>
                              <span className="font-mono text-[10px] text-ink-3">
                                {formatTimeAgo(rep.createdAt)} · {formatDistance(d)}{' '}
                                from centroid
                              </span>
                            </div>
                            <h4 className="mt-0.5 text-sm font-semibold text-ink">
                              {rep.title}
                            </h4>
                            <p className="mt-0.5 text-xs text-ink-2">
                              {rep.description}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-ink-3">
                                <span>
                                  By {rep.reporterName} · {rep.bucket}
                                </span>
                                {rep.locationSource === 'gps' && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-600/15 px-2 py-0.5 font-semibold text-sky-700 dark:text-sky-300">
                                    <LocateFixed className="h-2.5 w-2.5" />
                                    Live GPS {formatAccuracy(rep.locationAccuracyM)}
                                  </span>
                                )}
                                <a
                                  href={googleMapsUrl(rep.location)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-brand hover:underline"
                                >
                                  Pin
                                </a>
                              </span>
                              {selectedReports.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSplit(selectedIssue.id, rep.id)
                                  }
                                  className="inline-flex items-center gap-1 rounded-full border border-accent/50 bg-accent-tint px-3 py-1 text-[11px] font-semibold text-ink hover:opacity-90"
                                >
                                  <Split className="h-3 w-3 text-accent" />
                                  Split into new issue
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      )
                    })}
                  </div>

                  {/* Manual merge */}
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-line bg-paper/60 p-3">
                    <select
                      value={manualMergeId}
                      onChange={(e) => setManualMergeId(e.target.value)}
                      aria-label="Select another issue to merge into this issue"
                      className="min-w-0 flex-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs text-ink"
                    >
                      <option value="">Manual merge: choose another issue…</option>
                      {state.issues
                        .filter((i) => i.id !== selectedIssue.id)
                        .map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.id} · {i.title} ({i.ward})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!manualMergeId}
                      onClick={() =>
                        manualMergeId &&
                        handleMerge(
                          selectedIssue.id,
                          manualMergeId,
                          'Manual moderator merge',
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-paper disabled:opacity-40"
                    >
                      <GitMerge className="h-3.5 w-3.5" />
                      Merge
                    </button>
                  </div>
                </section>

                {/* Audit history */}
                <section className="space-y-3 border-t border-line pt-4">
                  <h3 className="flex items-center gap-2 font-display text-xl">
                    <History className="h-4 w-4 text-brand" />
                    Status &amp; audit history ({selectedIssue.history.length})
                  </h3>
                  <div className="flex gap-2">
                    <input
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Add moderator or crew update note..."
                      className="flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink"
                    />
                    <button
                      type="button"
                      onClick={handleAddNote}
                      className="rounded-xl border border-brand/40 bg-brand-tint px-4 py-2 text-xs font-semibold text-brand"
                    >
                      Add note
                    </button>
                  </div>
                  <ol className="space-y-2.5">
                    {selectedIssue.history
                      .slice()
                      .reverse()
                      .map((ev) => (
                        <li
                          key={ev.id}
                          className="rounded-xl border border-line bg-paper px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-brand">
                              {ev.kind.replace('_', ' ')} · {ev.actor}
                            </span>
                            <span className="font-mono text-[10px] text-ink-3">
                              {formatShortTime(ev.at)}
                            </span>
                          </div>
                          <p className="mt-1 text-ink">{ev.message}</p>
                        </li>
                      ))}
                  </ol>
                </section>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-line bg-card p-10 text-center">
                <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-brand" />
                <h2 className="font-display text-2xl">No active issues</h2>
                <p className="mt-1 text-sm text-ink-2">
                  All issues have been cleared or resolved. New resident reports
                  will appear here automatically.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: MODERATION QUEUE */}
      {tab === 'moderation' && (
        <div className="mt-6 space-y-6">
          {duplicatePairs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-card p-10 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-brand" />
              <h2 className="font-display text-2xl">Moderation queue clear</h2>
              <p className="mt-1 text-sm text-ink-2">
                No unreviewed duplicate pairs above the similarity threshold.
                Submit a nearby report or restore a dismissed pair below.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {duplicatePairs.map((pair) => (
                <article
                  key={pair.key}
                  className="rounded-2xl border border-line bg-card p-5"
                >
                  <div className="grid gap-5 lg:grid-cols-12">
                    <SideCard
                      label="Issue A"
                      issue={pair.issueA}
                      photo={pair.photoA}
                    />
                    <SideCard
                      label="Issue B"
                      issue={pair.issueB}
                      photo={pair.photoB}
                    />
                    <div className="flex flex-col justify-between gap-4 rounded-xl border border-line bg-paper p-4 lg:col-span-4">
                      <div>
                        <SimilarityMeter score={pair.score} />
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {pair.score.reasons.map((r) => (
                            <span
                              key={r}
                              className="rounded-full border border-line bg-card px-2 py-0.5 font-mono text-[10px] text-ink-2"
                            >
                              {r}
                            </span>
                          ))}
                          {pair.score.matchedTerms.map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-accent-tint px-2 py-0.5 font-mono text-[10px] font-semibold text-ink"
                            >
                              “{t}”
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleMerge(
                              pair.issueA.id,
                              pair.issueB.id,
                              `Moderation queue match (${Math.round(pair.score.total * 100)}%)`,
                            )
                          }
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white dark:text-[#0e1312]"
                        >
                          <GitMerge className="h-3.5 w-3.5" />
                          Merge {pair.issueB.id} into {pair.issueA.id}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            dismissPair(
                              pair.issueA.id,
                              pair.issueB.id,
                              'Moderator confirmed distinct problems',
                            )
                          }
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-card px-3 py-2 text-xs font-semibold text-ink-2 hover:text-ink"
                        >
                          <X className="h-3.5 w-3.5" />
                          Keep separate (not duplicate)
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-line bg-card p-5">
              <h3 className="font-display text-xl">
                Recent moderation decisions ({state.decisions.length})
              </h3>
              <ul className="mt-3 space-y-2">
                {state.decisions.slice(0, 8).map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono text-[10px] font-semibold uppercase text-brand">
                        {d.kind}
                      </span>{' '}
                      <span className="text-ink">{d.summary}</span>
                      <p className="font-mono text-[10px] text-ink-3">
                        {d.actor} · {formatTimeAgo(d.at)}
                      </p>
                    </div>
                    {state.issues.some((i) => i.id === d.targetIssueId) ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(d.targetIssueId)
                          setTab('issues')
                        }}
                        className="shrink-0 rounded-full border border-line px-2.5 py-1 text-[10px] font-semibold text-ink-2 hover:text-brand"
                      >
                        Inspect
                      </button>
                    ) : (
                      <span className="shrink-0 font-mono text-[10px] text-ink-3">
                        Removed
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-line bg-card p-5">
              <h3 className="font-display text-xl">
                Dismissed pairs ({state.dismissed.length})
              </h3>
              {state.dismissed.length === 0 ? (
                <p className="mt-3 text-xs text-ink-3">
                  No pairs dismissed yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {state.dismissed.map((d) => (
                    <li
                      key={d.key}
                      className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-mono font-semibold text-ink">
                          {d.issueAId} ↔ {d.issueBId}
                        </p>
                        <p className="text-ink-2">{d.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          restorePair(d.key)
                          show('Restored pair to moderation queue.')
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[10px] font-semibold text-brand"
                      >
                        <Undo2 className="h-3 w-3" />
                        Restore
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB: MAP */}
      {tab === 'map' && (
        <div className="mt-6 space-y-4">
          <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
            <PlaceSearchBox
              placeholder="Jump map to any city, landmark, or street…"
              onSelectPlace={(place) => {
                setMapFocus(place.location)
                show(`Centered map on ${place.label}.`)
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMapFocus({ lat: 20.2958, lng: 85.8265 })}
                className="rounded-full border border-line bg-card px-3.5 py-1.5 text-xs font-semibold text-ink-2 hover:border-brand hover:text-brand"
              >
                Demo city wards
              </button>
              {state.issues
                .filter((iss) =>
                  iss.reportIds.some(
                    (id) => reportsById.get(id)?.locationSource === 'gps',
                  ),
                )
                .map((iss) => (
                  <button
                    key={iss.id}
                    type="button"
                    onClick={() => setMapFocus(iss.location)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/40 bg-sky-500/10 px-3.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
                  >
                    <LocateFixed className="h-3.5 w-3.5" />
                    Live GPS: {iss.id}
                  </button>
                ))}
            </div>
          </div>
          <WardMap
            defaultView="pins"
            issues={state.issues.filter((i) => i.status !== 'closed')}
            selectedId={selectedIssue?.id}
            focusCenter={mapFocus}
            onSelectIssue={(id) => {
              setSelectedId(id)
              setTab('issues')
            }}
            highlightLinks={duplicatePairs.map((p) => ({
              a: p.issueA.location,
              b: p.issueB.location,
            }))}
          />
          <p className="text-xs text-ink-2">
            Switch between <strong>Google Maps</strong>, <strong>Satellite</strong>,
            and <strong>Ward Pins</strong> anytime. Click any pin to open its
            report list, Google Maps navigation links, SLA timer, and merge/split
            controls.
          </p>
        </div>
      )}

      {/* TAB: ACCOUNTS (Admin only) */}
      {tab === 'accounts' && isAdmin && (
        <section className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-2xl">
                <Users className="h-5 w-5 text-brand" />
                Registered accounts ({usersList.length})
              </h2>
              <p className="text-xs text-ink-2">
                Admin-only view. Reset a forgotten password or remove a test
                account. Password hashes are never sent to the browser.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setUsersLoading(true)
                setUsersError(null)
                void fetchUsers().then((res) => {
                  if (res.ok) setUsersList(res.users)
                  else setUsersError(res.error || 'Could not load registered accounts.')
                  setUsersLoading(false)
                })
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3.5 py-1.5 text-xs font-semibold text-ink-2 hover:border-brand hover:text-brand"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Refresh list
            </button>
          </div>

          {usersError && (
            <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {usersError}
            </p>
          )}

          {usersLoading ? (
            <p className="rounded-2xl border border-line bg-card p-6 text-sm text-ink-2">
              Loading accounts…
            </p>
          ) : usersList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-card p-8 text-center text-sm text-ink-2">
              No registered resident or staff accounts yet. Anyone can create
              one using the <strong>Sign in</strong> button in the header.
            </div>
          ) : (
            <div className="space-y-3">
              {usersList.map((u) => (
                <article
                  key={u.id}
                  className="rounded-2xl border border-line bg-card p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">{u.name}</span>
                        <span className="rounded-full bg-brand-tint px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-brand">
                          {u.role}
                        </span>
                        <span className="font-mono text-[10px] text-ink-3">
                          {u.id}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-ink-2">
                        {u.email} · joined {formatShortTime(u.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setResetTargetId(resetTargetId === u.id ? null : u.id)
                          setNewUserPassword('')
                          setConfirmDeleteUserId(null)
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand-tint/60 px-3.5 py-1.5 text-xs font-semibold text-brand hover:bg-brand-tint"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Reset password
                      </button>

                      {confirmDeleteUserId === u.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              void adminDeleteUser(u.id).then((res) => {
                                setConfirmDeleteUserId(null)
                                if (!res.ok) {
                                  show(res.error || 'Could not delete account.')
                                  return
                                }
                                setUsersList((prev) =>
                                  prev.filter((x) => x.id !== u.id),
                                )
                                show(`Deleted account ${u.email}.`)
                              })
                            }}
                            className="rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserId(null)}
                            className="rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink-2"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteUserId(u.id)
                            setResetTargetId(null)
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-500/20 dark:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {resetTargetId === u.id && (
                    <form
                      className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void adminResetUserPassword(u.id, newUserPassword).then(
                          (res) => {
                            if (!res.ok) {
                              show(res.error || 'Could not reset password.')
                              return
                            }
                            setResetTargetId(null)
                            setNewUserPassword('')
                            show(`Password reset for ${u.email}.`)
                          },
                        )
                      }}
                    >
                      <input
                        type="password"
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                        placeholder="Enter new password (min 6 chars)"
                        minLength={6}
                        required
                        className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink"
                      />
                      <button
                        type="submit"
                        className="rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white dark:text-[#0e1312]"
                      >
                        Set new password
                      </button>
                      <button
                        type="button"
                        onClick={() => setResetTargetId(null)}
                        className="rounded-full border border-line bg-paper px-3 py-2 text-xs font-semibold text-ink-2"
                      >
                        Cancel
                      </button>
                    </form>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <Toast toast={toast} />
    </div>
  )
}

function KpiCard({
  label,
  value,
  accent,
}: {
  label: string
  value: number
  accent?: string
}) {
  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <dt className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-3">
        {label}
      </dt>
      <dd
        className="mt-1 font-display text-4xl font-bold leading-none"
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </dd>
    </div>
  )
}

function SideCard({
  label,
  issue,
  photo,
}: {
  label: string
  issue: ReturnType<typeof useCivicStore>['state']['issues'][number]
  photo: string
}) {
  return (
    <div className="space-y-2.5 lg:col-span-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-3">
          {label} · {issue.id}
        </span>
        <SlaChip issue={issue} compact />
      </div>
      {photo && (
        <img
          src={photo}
          alt={issue.title}
          className="h-32 w-full rounded-xl object-cover"
        />
      )}
      <h3 className="font-display text-xl leading-snug">{issue.title}</h3>
      <p className="text-xs text-ink-2">
        {issue.address} · <span className="font-mono">{issue.bucket}</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        <CategoryBadge category={issue.category} />
        <StatusBadge status={issue.status} />
        <span className="rounded-full bg-paper-2 px-2 py-0.5 font-mono text-[10px] font-semibold text-ink">
          {issue.reportIds.length} report
          {issue.reportIds.length === 1 ? '' : 's'}
        </span>
      </div>
    </div>
  )
}
