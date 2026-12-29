import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { findDuplicatePairs, pairKey, toBucket } from './duplicates'
import {
  computeSlaDueAt,
  recomputeIssueGeometryAndSla,
  resolveRule,
} from './routing'
import { createSeedState } from './seed'
import type {
  CivicState,
  DepartmentRule,
  DraftReportInput,
  DuplicatePair,
  Issue,
  IssueCategory,
  IssueStatus,
  Priority,
  Report,
} from './types'

/* ---------------- Pure state reducers (tested in Vitest) ---------------- */

export function applySubmitReport(
  state: CivicState,
  draft: DraftReportInput,
  attachToIssueId?: string,
  nowIso = new Date().toISOString(),
): { state: CivicState; report: Report; issue: Issue } {
  const reportId = `RPT-${state.seq.report}`
  const eventId = `EV-${state.seq.event}`
  const bucket = toBucket(draft.location.lat, draft.location.lng)
  const report: Report = {
    id: reportId,
    title: draft.title.trim(),
    description: draft.description.trim(),
    category: draft.category,
    photoUrl: draft.photoUrl,
    photoCaption: draft.photoCaption,
    location: draft.location,
    locationAccuracyM: draft.locationAccuracyM,
    locationSource: draft.locationSource,
    address: draft.address.trim(),
    ward: draft.ward,
    bucket,
    reporterName: draft.reporterName.trim() || 'Anonymous Resident',
    reporterContact: draft.reporterContact.trim() || 'hidden',
    createdAt: nowIso,
  }

  const nextReports = [report, ...state.reports]
  const reportsById = new Map(nextReports.map((r) => [r.id, r]))

  if (attachToIssueId) {
    const existing = state.issues.find((i) => i.id === attachToIssueId)
    if (existing) {
      report.initialIssueId = existing.id
      const updated = recomputeIssueGeometryAndSla(
        {
          ...existing,
          reportIds: [...existing.reportIds, report.id],
          history: [
            ...existing.history,
            {
              id: eventId,
              at: nowIso,
              actor: report.reporterName,
              kind: 'attached',
              message: `Resident linked duplicate report ${report.id} ("${report.title}") to ${existing.id}. Original report preserved.`,
            },
          ],
        },
        reportsById,
      )
      return {
        report,
        issue: updated,
        state: {
          ...state,
          reports: nextReports,
          issues: state.issues.map((i) =>
            i.id === existing.id ? updated : i,
          ),
          seq: {
            report: state.seq.report + 1,
            issue: state.seq.issue,
            event: state.seq.event + 1,
          },
        },
      }
    }
  }

  const issueId = `ISS-${state.seq.issue}`
  report.initialIssueId = issueId
  const rule = resolveRule(draft.category, state.rules)
  const newIssue: Issue = {
    id: issueId,
    title: report.title,
    category: draft.category,
    department: rule.department,
    priority: rule.priority,
    status: 'open',
    assignee: rule.defaultCrew,
    ward: draft.ward,
    address: report.address,
    location: draft.location,
    bucket,
    reportIds: [report.id],
    slaHours: rule.slaHours,
    openedAt: nowIso,
    slaDueAt: computeSlaDueAt(nowIso, rule.slaHours),
    history: [
      {
        id: eventId,
        at: nowIso,
        actor: report.reporterName,
        kind: 'report_created',
        message: `Report ${report.id} filed in bucket ${bucket}.`,
      },
      {
        id: `EV-${state.seq.event + 1}`,
        at: nowIso,
        actor: 'Rule Engine',
        kind: 'routed',
        message: `Auto-routed to ${rule.department} (${rule.slaHours}h SLA, ${rule.priority} priority).`,
      },
    ],
  }

  return {
    report,
    issue: newIssue,
    state: {
      ...state,
      reports: nextReports,
      issues: [newIssue, ...state.issues],
      seq: {
        report: state.seq.report + 1,
        issue: state.seq.issue + 1,
        event: state.seq.event + 2,
      },
    },
  }
}

export function applyMergeIssues(
  state: CivicState,
  targetId: string,
  sourceId: string,
  actor = 'Staff Moderator',
  reason = 'Confirmed same real-world issue',
  nowIso = new Date().toISOString(),
): CivicState {
  if (targetId === sourceId) return state
  const target = state.issues.find((i) => i.id === targetId)
  const source = state.issues.find((i) => i.id === sourceId)
  if (!target || !source) return state

  const reportsById = new Map(state.reports.map((r) => [r.id, r]))
  const combinedReportIds = Array.from(
    new Set([...target.reportIds, ...source.reportIds]),
  )
  const slaHours = Math.min(target.slaHours, source.slaHours)

  const merged = recomputeIssueGeometryAndSla(
    {
      ...target,
      reportIds: combinedReportIds,
      slaHours,
      history: [
        ...target.history,
        {
          id: `EV-${state.seq.event}`,
          at: nowIso,
          actor,
          kind: 'merged',
          message: `Merged ${source.id} (${source.reportIds.join(', ')}) into ${target.id}. Reason: ${reason}. SLA anchored to earliest report.`,
          meta: {
            sourceIssueId: source.id,
            reportCount: combinedReportIds.length,
          },
        },
      ],
    },
    reportsById,
  )

  const key = pairKey(targetId, sourceId)
  return {
    ...state,
    issues: state.issues
      .filter((i) => i.id !== sourceId)
      .map((i) => (i.id === targetId ? merged : i)),
    dismissed: state.dismissed.filter((d) => d.key !== key),
    decisions: [
      {
        id: `DEC-${state.seq.event}`,
        at: nowIso,
        kind: 'merge',
        actor,
        summary: `Merged ${source.id} (${source.reportIds.length} report${source.reportIds.length === 1 ? '' : 's'}) into ${target.id}`,
        targetIssueId: target.id,
      },
      ...state.decisions,
    ],
    seq: { ...state.seq, event: state.seq.event + 1 },
  }
}

export function applySplitReport(
  state: CivicState,
  issueId: string,
  reportId: string,
  actor = 'Staff Moderator',
  reason = 'Separate physical issue identified during review',
  nowIso = new Date().toISOString(),
): { state: CivicState; createdIssueId?: string } {
  const sourceIssue = state.issues.find((i) => i.id === issueId)
  if (!sourceIssue || sourceIssue.reportIds.length < 2) return { state }
  if (!sourceIssue.reportIds.includes(reportId)) return { state }

  const report = state.reports.find((r) => r.id === reportId)
  if (!report) return { state }

  const reportsById = new Map(state.reports.map((r) => [r.id, r]))
  const rule = resolveRule(report.category, state.rules)
  const newIssueId = `ISS-${state.seq.issue}`

  const updatedSource = recomputeIssueGeometryAndSla(
    {
      ...sourceIssue,
      reportIds: sourceIssue.reportIds.filter((id) => id !== reportId),
      history: [
        ...sourceIssue.history,
        {
          id: `EV-${state.seq.event}`,
          at: nowIso,
          actor,
          kind: 'split',
          message: `Split report ${reportId} out into new issue ${newIssueId}. Reason: ${reason}. SLA recalculated from remaining reports.`,
          meta: { reportId, newIssueId },
        },
      ],
    },
    reportsById,
  )

  const newIssue: Issue = {
    id: newIssueId,
    title: report.title,
    category: report.category,
    department: rule.department,
    priority: rule.priority,
    status: 'open',
    assignee: rule.defaultCrew,
    ward: report.ward,
    address: report.address,
    location: report.location,
    bucket: report.bucket,
    reportIds: [report.id],
    slaHours: rule.slaHours,
    openedAt: report.createdAt,
    slaDueAt: computeSlaDueAt(report.createdAt, rule.slaHours),
    history: [
      {
        id: `EV-${state.seq.event + 1}`,
        at: nowIso,
        actor,
        kind: 'split',
        message: `Created by splitting ${report.id} from ${sourceIssue.id}. Reason: ${reason}. SLA retains original report time.`,
        meta: { fromIssueId: sourceIssue.id, reportId },
      },
      {
        id: `EV-${state.seq.event + 2}`,
        at: nowIso,
        actor: 'Rule Engine',
        kind: 'routed',
        message: `Auto-routed to ${rule.department} (${rule.slaHours}h SLA).`,
      },
    ],
  }

  const key = pairKey(sourceIssue.id, newIssueId)
  return {
    createdIssueId: newIssueId,
    state: {
      ...state,
      issues: [
        newIssue,
        ...state.issues.map((i) => (i.id === issueId ? updatedSource : i)),
      ],
      dismissed: [
        {
          key,
          issueAId: sourceIssue.id,
          issueBId: newIssueId,
          reason: `Split apart by ${actor}: ${reason}`,
          dismissedAt: nowIso,
          actor,
        },
        ...state.dismissed,
      ],
      decisions: [
        {
          id: `DEC-${state.seq.event}`,
          at: nowIso,
          kind: 'split',
          actor,
          summary: `Split ${reportId} out of ${sourceIssue.id} → ${newIssueId}`,
          targetIssueId: newIssueId,
          reportId,
        },
        ...state.decisions,
      ],
      seq: {
        ...state.seq,
        issue: state.seq.issue + 1,
        event: state.seq.event + 3,
      },
    },
  }
}

export function applyUpdateIssue(
  state: CivicState,
  issueId: string,
  patch: Partial<{
    status: IssueStatus
    department: string
    assignee: string
    priority: Priority
    category: IssueCategory
  }>,
  actor = 'Staff Officer',
  note?: string,
  nowIso = new Date().toISOString(),
): CivicState {
  const existing = state.issues.find((i) => i.id === issueId)
  if (!existing) return state

  const entries = [...existing.history]
  let evSeq = state.seq.event
  const next: Issue = { ...existing }

  if (patch.category && patch.category !== existing.category) {
    const rule = resolveRule(patch.category, state.rules)
    next.category = patch.category
    next.department = patch.department ?? rule.department
    next.assignee = patch.assignee ?? rule.defaultCrew
    next.slaHours = rule.slaHours
    next.slaDueAt = computeSlaDueAt(existing.openedAt, rule.slaHours)
    entries.push({
      id: `EV-${evSeq++}`,
      at: nowIso,
      actor,
      kind: 'category',
      message: `Category changed from ${existing.category} to ${patch.category}. Re-routed to ${next.department} (${rule.slaHours}h SLA).`,
    })
  } else {
    if (patch.department && patch.department !== existing.department) {
      next.department = patch.department
      entries.push({
        id: `EV-${evSeq++}`,
        at: nowIso,
        actor,
        kind: 'assigned',
        message: `Department changed to ${patch.department}.`,
      })
    }
    if (patch.assignee && patch.assignee !== existing.assignee) {
      next.assignee = patch.assignee
      entries.push({
        id: `EV-${evSeq++}`,
        at: nowIso,
        actor,
        kind: 'assigned',
        message: `Assigned to ${patch.assignee}.`,
      })
    }
  }

  if (patch.priority && patch.priority !== existing.priority) {
    next.priority = patch.priority
    entries.push({
      id: `EV-${evSeq++}`,
      at: nowIso,
      actor,
      kind: 'sla_updated',
      message: `Priority updated to ${patch.priority}.`,
    })
  }

  if (patch.status && patch.status !== existing.status) {
    next.status = patch.status
    if (patch.status === 'resolved' || patch.status === 'closed') {
      next.resolvedAt = nowIso
    } else {
      next.resolvedAt = undefined
    }
    entries.push({
      id: `EV-${evSeq++}`,
      at: nowIso,
      actor,
      kind: 'status',
      message: `Status changed from ${existing.status.replace('_', ' ')} to ${patch.status.replace('_', ' ')}.`,
    })
  }

  if (note && note.trim()) {
    entries.push({
      id: `EV-${evSeq++}`,
      at: nowIso,
      actor,
      kind: 'note',
      message: note.trim(),
    })
  }

  next.history = entries
  return {
    ...state,
    issues: state.issues.map((i) => (i.id === issueId ? next : i)),
    seq: { ...state.seq, event: evSeq },
  }
}

export function applyDismissPair(
  state: CivicState,
  issueAId: string,
  issueBId: string,
  reason = 'Different locations or separate problems',
  actor = 'Staff Moderator',
  nowIso = new Date().toISOString(),
): CivicState {
  const key = pairKey(issueAId, issueBId)
  if (state.dismissed.some((d) => d.key === key)) return state
  return {
    ...state,
    dismissed: [
      { key, issueAId, issueBId, reason, dismissedAt: nowIso, actor },
      ...state.dismissed,
    ],
    decisions: [
      {
        id: `DEC-${state.seq.event}`,
        at: nowIso,
        kind: 'dismiss',
        actor,
        summary: `Marked ${issueAId} & ${issueBId} as separate issues`,
        targetIssueId: issueAId,
      },
      ...state.decisions,
    ],
    issues: state.issues.map((iss) =>
      iss.id === issueAId || iss.id === issueBId
        ? {
            ...iss,
            history: [
              ...iss.history,
              {
                id: `EV-${state.seq.event}`,
                at: nowIso,
                actor,
                kind: 'dismissed',
                message: `Confirmed separate from ${iss.id === issueAId ? issueBId : issueAId}. Reason: ${reason}.`,
              },
            ],
          }
        : iss,
    ),
    seq: { ...state.seq, event: state.seq.event + 1 },
  }
}

/* ---------------- Public (PII-free) API types ---------------- */

export interface PublicIssue {
  id: string
  title: string
  category: IssueCategory
  department: string
  priority: Priority
  status: IssueStatus
  ward: string
  address: string
  location: { lat: number; lng: number }
  reportCount: number
  slaHours: number
  openedAt: string
  slaDueAt: string
  resolvedAt?: string
  photoUrl: string
  timeline: Array<{
    id: string
    at: string
    kind: string
    actor: string
    message: string
  }>
}

export interface PublicSummary {
  stats: {
    totalReports: number
    totalIssues: number
    activeIssues: number
    duplicatesGrouped: number
    pendingReviewCount: number
  }
  rules: DepartmentRule[]
  issues: PublicIssue[]
  featured:
    | (PublicIssue & {
        reportThumbs: Array<{ id: string; title: string; photoUrl: string }>
      })
    | null
}

export interface PublicDuplicateMatch {
  issueId: string
  title: string
  address: string
  category: IssueCategory
  status: IssueStatus
  reportCount: number
  distanceMeters: number
  photoUrl: string
}

export interface SubmitResult {
  reportId: string
  issueId: string
  attached: boolean
  department: string
  slaHours: number
}

export interface LookupResult {
  report: {
    id: string
    title: string
    category: IssueCategory
    photoUrl: string
    address: string
    location: { lat: number; lng: number }
    createdAt: string
  }
  issue: PublicIssue
}

export interface AuthState {
  checked: boolean
  timedOut: boolean
  authenticated: boolean
  user: {
    id?: string | null
    username: string
    email?: string
    name?: string
    role: string
    label?: string
  } | null
}

export interface MyReportSummary {
  id: string
  title: string
  category: IssueCategory
  address: string
  createdAt: string
  issueId: string | null
  status: IssueStatus
  department: string
  slaDueAt: string | null
}

export interface AdminUserSummary {
  id: string
  name: string
  email: string
  role: 'resident' | 'staff' | 'admin'
  createdAt: string
}

/* ---------------- React Context backed by shared server API ---------------- */

interface CivicContextValue {
  publicSummary: PublicSummary | null
  publicLoading: boolean
  pendingReviewCount: number
  state: CivicState
  duplicatePairs: DuplicatePair[]
  reportsById: Map<string, Report>
  auth: AuthState
  isStaffUser: boolean
  loadingStaff: boolean
  apiError: string | null
  refreshPublic: () => Promise<void>
  refreshStaff: () => Promise<void>
  retryAuth: () => void
  checkDuplicates: (draft: {
    title: string
    description: string
    category: IssueCategory
    location: { lat: number; lng: number }
  }) => Promise<PublicDuplicateMatch[]>
  submitReport: (
    draft: DraftReportInput,
    attachToIssueId?: string,
  ) => Promise<SubmitResult>
  lookupReport: (code: string) => Promise<LookupResult | null>
  fetchMyReports: () => Promise<MyReportSummary[]>
  register: (input: {
    name: string
    email: string
    password: string
    role: 'resident' | 'staff'
    remember: boolean
  }) => Promise<{ ok: boolean; error?: string; role?: string }>
  login: (
    username: string,
    password: string,
    remember?: boolean,
  ) => Promise<{ ok: boolean; error?: string; role?: string }>
  updateProfile: (input: {
    name?: string
    currentPassword?: string
    newPassword?: string
  }) => Promise<{ ok: boolean; error?: string }>
  loginDemo: () => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
  mergeIssues: (targetId: string, sourceId: string, reason?: string) => Promise<void>
  splitReport: (
    issueId: string,
    reportId: string,
    reason?: string,
  ) => Promise<string | undefined>
  updateIssue: (
    issueId: string,
    patch: Partial<{
      status: IssueStatus
      department: string
      assignee: string
      priority: Priority
      category: IssueCategory
    }>,
    note?: string,
  ) => Promise<{ ok: boolean; error?: string }>
  verifyIssue: (
    issueId: string,
    verified: boolean,
    drivingAdvice?: string,
  ) => Promise<{ ok: boolean; error?: string }>
  deleteResolvedIssue: (
    issueId: string,
  ) => Promise<{ ok: boolean; removedReports?: number; error?: string }>
  purgeResolvedIssues: () => Promise<{
    ok: boolean
    removedIssues?: number
    removedReports?: number
    error?: string
  }>
  dismissPair: (aId: string, bId: string, reason?: string) => Promise<void>
  restorePair: (key: string) => Promise<void>
  updateRule: (
    category: IssueCategory,
    patch: Partial<Omit<DepartmentRule, 'category'>>,
  ) => Promise<void>
  reapplyRulesToOpen: () => Promise<void>
  fetchUsers: () => Promise<{ ok: boolean; users: AdminUserSummary[]; error?: string }>
  adminResetUserPassword: (
    userId: string,
    newPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>
  adminDeleteUser: (userId: string) => Promise<{ ok: boolean; error?: string }>
  resetDemo: () => Promise<{ ok: boolean; error?: string }>
}

const CivicContext = createContext<CivicContextValue | null>(null)

export function CivicStoreProvider({ children }: { children: ReactNode }) {
  const [publicSummary, setPublicSummary] = useState<PublicSummary | null>(null)
  const [publicLoading, setPublicLoading] = useState(true)
  const [state, setState] = useState<CivicState>(() => createSeedState())
  const [duplicatePairs, setDuplicatePairs] = useState<DuplicatePair[]>([])
  const [auth, setAuth] = useState<AuthState>({
    checked: false,
    timedOut: false,
    authenticated: false,
    user: null,
  })
  const [loadingStaff, setLoadingStaff] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

  const refreshPublic = useCallback(async () => {
    try {
      const res = await fetch('/api/public/summary', { credentials: 'same-origin' })
      if (!res.ok) return
      const data = (await res.json()) as PublicSummary
      setPublicSummary(data)
      setApiError(null)
    } catch {
      /* offline or SSR */
    } finally {
      setPublicLoading(false)
    }
  }, [])

  const refreshStaff = useCallback(async () => {
    setLoadingStaff(true)
    try {
      const res = await fetch('/api/staff/state', { credentials: 'same-origin' })
      if (res.status === 401) {
        setAuth({ checked: true, timedOut: false, authenticated: false, user: null })
        return
      }
      if (!res.ok) return
      const data = (await res.json()) as {
        state: CivicState
        duplicatePairs: DuplicatePair[]
      }
      setState(data.state)
      setDuplicatePairs(data.duplicatePairs)
      setApiError(null)
    } finally {
      setLoadingStaff(false)
    }
  }, [])

  const checkSession = useCallback(async () => {
    setAuth({ checked: false, timedOut: false, authenticated: false, user: null })
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'same-origin',
        signal: controller.signal,
      })
      clearTimeout(timer)
      if (!res.ok) {
        setAuth({ checked: true, timedOut: false, authenticated: false, user: null })
        return
      }
      const data = (await res.json()) as {
        authenticated: boolean
        user?: AuthState['user']
      }
      setAuth({
        checked: true,
        timedOut: false,
        authenticated: data.authenticated,
        user: data.user ?? null,
      })
      if (
        data.authenticated &&
        data.user &&
        ['admin', 'staff', 'demo'].includes(data.user.role)
      ) {
        await refreshStaff()
      }
    } catch (err) {
      clearTimeout(timer)
      const isTimeout = err instanceof Error && err.name === 'AbortError'
      setAuth({
        checked: true,
        timedOut: isTimeout || true,
        authenticated: false,
        user: null,
      })
    }
  }, [refreshStaff])

  useEffect(() => {
    void refreshPublic()
    void checkSession()
  }, [refreshPublic, checkSession])

  const isStaffUser =
    auth.authenticated &&
    Boolean(auth.user && ['admin', 'staff', 'demo'].includes(auth.user.role))

  // Single canonical pending-review count shared by header, home page, and staff desk.
  const pendingReviewCount = isStaffUser
    ? duplicatePairs.length
    : (publicSummary?.stats.pendingReviewCount ?? 0)

  // Compute safe fallback pairs only when authenticated staff view hasn't received server pairs
  const reportsById = useMemo(
    () => new Map(state.reports.map((r) => [r.id, r])),
    [state.reports],
  )

  const applyStaffResponse = useCallback(
    (data: { state: CivicState; duplicatePairs: DuplicatePair[] }) => {
      setState(data.state)
      setDuplicatePairs(data.duplicatePairs)
      void refreshPublic()
    },
    [refreshPublic],
  )

  const value = useMemo<CivicContextValue>(
    () => ({
      publicSummary,
      publicLoading,
      pendingReviewCount,
      state,
      duplicatePairs: isStaffUser
        ? duplicatePairs
        : findDuplicatePairs(
            state.issues,
            state.reports,
            new Set(state.dismissed.map((d) => d.key)),
          ),
      reportsById,
      auth,
      isStaffUser,
      loadingStaff,
      apiError,
      refreshPublic,
      refreshStaff,
      retryAuth: () => {
        void refreshPublic()
        void checkSession()
      },
      checkDuplicates: async (draft) => {
        const res = await fetch('/api/public/duplicates', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(draft),
        })
        if (!res.ok) return []
        const data = (await res.json()) as { candidates: PublicDuplicateMatch[] }
        return data.candidates
      },
      submitReport: async (draft, attachToIssueId) => {
        const res = await fetch('/api/public/reports', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...draft, attachToIssueId }),
        })
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string }
          throw new Error(err.error || 'Could not submit report')
        }
        const data = (await res.json()) as SubmitResult
        void refreshPublic()
        if (auth.authenticated) void refreshStaff()
        return data
      },
      lookupReport: async (code) => {
        const q = code.trim()
        if (!q) return null
        const res = await fetch(
          `/api/public/reports/${encodeURIComponent(q)}`,
        )
        if (!res.ok) return null
        return (await res.json()) as LookupResult
      },
      fetchMyReports: async () => {
        const res = await fetch('/api/resident/my-reports', {
          credentials: 'same-origin',
        })
        if (!res.ok) return []
        const data = (await res.json()) as { reports: MyReportSummary[] }
        return data.reports
      },
      register: async (input) => {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(input),
        })
        const data = (await res.json().catch(() => ({}))) as {
          authenticated?: boolean
          user?: AuthState['user']
          error?: string
        }
        if (!res.ok || !data.authenticated) {
          return { ok: false, error: data.error || 'Could not create account' }
        }
        setAuth({
          checked: true,
          timedOut: false,
          authenticated: true,
          user: data.user ?? null,
        })
        if (
          data.user &&
          ['admin', 'staff', 'demo'].includes(data.user.role)
        ) {
          await refreshStaff()
        }
        return { ok: true, role: data.user?.role }
      },
      login: async (username, password, remember = true) => {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ username, password, remember }),
        })
        const data = (await res.json().catch(() => ({}))) as {
          authenticated?: boolean
          user?: AuthState['user']
          error?: string
        }
        if (!res.ok || !data.authenticated) {
          return { ok: false, error: data.error || 'Sign-in failed' }
        }
        setAuth({
          checked: true,
          timedOut: false,
          authenticated: true,
          user: data.user ?? null,
        })
        if (
          data.user &&
          ['admin', 'staff', 'demo'].includes(data.user.role)
        ) {
          await refreshStaff()
        }
        return { ok: true, role: data.user?.role }
      },
      updateProfile: async (input) => {
        const res = await fetch('/api/auth/profile', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(input),
        })
        const data = (await res.json().catch(() => ({}))) as {
          authenticated?: boolean
          user?: AuthState['user']
          error?: string
        }
        if (!res.ok || !data.authenticated) {
          return { ok: false, error: data.error || 'Could not update profile' }
        }
        setAuth((prev) => ({ ...prev, user: data.user ?? prev.user }))
        return { ok: true }
      },
      loginDemo: async () => {
        const res = await fetch('/api/auth/demo', {
          method: 'POST',
          credentials: 'same-origin',
        })
        const data = (await res.json().catch(() => ({}))) as {
          authenticated?: boolean
          user?: { username: string; role: string; label?: string }
          error?: string
        }
        if (!res.ok || !data.authenticated) {
          return { ok: false, error: data.error || 'Demo sign-in failed' }
        }
        setAuth({
          checked: true,
          timedOut: false,
          authenticated: true,
          user: data.user ?? null,
        })
        await refreshStaff()
        return { ok: true }
      },
      logout: async () => {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
        })
        setAuth({
          checked: true,
          timedOut: false,
          authenticated: false,
          user: null,
        })
      },
      mergeIssues: async (targetId, sourceId, reason) => {
        const res = await fetch('/api/staff/merge', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ targetId, sourceId, reason }),
        })
        if (res.ok) applyStaffResponse(await res.json())
      },
      splitReport: async (issueId, reportId, reason) => {
        const res = await fetch('/api/staff/split', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ issueId, reportId, reason }),
        })
        if (!res.ok) return undefined
        const data = (await res.json()) as {
          createdIssueId?: string
          state: CivicState
          duplicatePairs: DuplicatePair[]
        }
        applyStaffResponse(data)
        return data.createdIssueId
      },
      updateIssue: async (issueId, patch, note) => {
        try {
          const res = await fetch(
            `/api/staff/issues/${encodeURIComponent(issueId)}`,
            {
              method: 'PATCH',
              headers: { 'content-type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify({ patch, note }),
            },
          )
          const data = (await res.json().catch(() => ({}))) as {
            state?: CivicState
            duplicatePairs?: DuplicatePair[]
            error?: string
          }
          if (!res.ok || !data.state || !data.duplicatePairs) {
            return { ok: false, error: data.error || `HTTP ${res.status}` }
          }
          applyStaffResponse({
            state: data.state,
            duplicatePairs: data.duplicatePairs,
          })
          return { ok: true }
        } catch {
          return { ok: false, error: 'Network error while updating issue.' }
        }
      },
      verifyIssue: async (issueId, verified, drivingAdvice) => {
        const res = await fetch(
          `/api/staff/issues/${encodeURIComponent(issueId)}/verify`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ verified, drivingAdvice }),
          },
        )
        const data = (await res.json().catch(() => ({}))) as {
          state?: CivicState
          duplicatePairs?: DuplicatePair[]
          error?: string
        }
        if (!res.ok || !data.state || !data.duplicatePairs) {
          return { ok: false, error: data.error || 'Could not update verification' }
        }
        applyStaffResponse({
          state: data.state,
          duplicatePairs: data.duplicatePairs,
        })
        return { ok: true }
      },
      deleteResolvedIssue: async (issueId) => {
        try {
          const res = await fetch(
            `/api/staff/issues/${encodeURIComponent(issueId)}`,
            {
              method: 'DELETE',
              credentials: 'same-origin',
            },
          )
          const data = (await res.json().catch(() => ({}))) as {
            removedReports?: number
            state?: CivicState
            duplicatePairs?: DuplicatePair[]
            error?: string
          }
          if (!res.ok || !data.state || !data.duplicatePairs) {
            return {
              ok: false,
              error: data.error || `Could not remove issue (HTTP ${res.status})`,
            }
          }
          applyStaffResponse({
            state: data.state,
            duplicatePairs: data.duplicatePairs,
          })
          return { ok: true, removedReports: data.removedReports }
        } catch {
          return { ok: false, error: 'Network error while removing issue.' }
        }
      },
      purgeResolvedIssues: async () => {
        try {
          const res = await fetch('/api/staff/issues/purge-resolved', {
            method: 'POST',
            credentials: 'same-origin',
          })
          const data = (await res.json().catch(() => ({}))) as {
            removedIssues?: number
            removedReports?: number
            state?: CivicState
            duplicatePairs?: DuplicatePair[]
            error?: string
          }
          if (!res.ok || !data.state || !data.duplicatePairs) {
            return {
              ok: false,
              error:
                data.error ||
                `Could not remove resolved issues (HTTP ${res.status})`,
            }
          }
          applyStaffResponse({
            state: data.state,
            duplicatePairs: data.duplicatePairs,
          })
          return {
            ok: true,
            removedIssues: data.removedIssues,
            removedReports: data.removedReports,
          }
        } catch {
          return {
            ok: false,
            error: 'Network error while removing resolved issues.',
          }
        }
      },
      dismissPair: async (aId, bId, reason) => {
        const res = await fetch('/api/staff/dismiss', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ aId, bId, reason }),
        })
        if (res.ok) applyStaffResponse(await res.json())
      },
      restorePair: async (key) => {
        const res = await fetch('/api/staff/restore', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ key }),
        })
        if (res.ok) applyStaffResponse(await res.json())
      },
      updateRule: async (category, patch) => {
        const res = await fetch(
          `/api/staff/rules/${encodeURIComponent(category)}`,
          {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(patch),
          },
        )
        if (res.ok) applyStaffResponse(await res.json())
      },
      reapplyRulesToOpen: async () => {
        const res = await fetch('/api/staff/rules/reapply', {
          method: 'POST',
          credentials: 'same-origin',
        })
        if (res.ok) applyStaffResponse(await res.json())
      },
      fetchUsers: async () => {
        try {
          const res = await fetch('/api/staff/users', {
            credentials: 'same-origin',
          })
          const data = (await res.json().catch(() => ({}))) as {
            users?: AdminUserSummary[]
            error?: string
          }
          if (!res.ok || !Array.isArray(data.users)) {
            return {
              ok: false,
              users: [],
              error: data.error || 'Could not load accounts.',
            }
          }
          return { ok: true, users: data.users }
        } catch {
          return { ok: false, users: [], error: 'Network error loading accounts.' }
        }
      },
      adminResetUserPassword: async (userId, newPassword) => {
        try {
          const res = await fetch(
            `/api/staff/users/${encodeURIComponent(userId)}/reset-password`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify({ newPassword }),
            },
          )
          const data = (await res.json().catch(() => ({}))) as { error?: string }
          if (!res.ok) {
            return { ok: false, error: data.error || 'Could not reset password.' }
          }
          return { ok: true }
        } catch {
          return { ok: false, error: 'Network error resetting password.' }
        }
      },
      adminDeleteUser: async (userId) => {
        try {
          const res = await fetch(
            `/api/staff/users/${encodeURIComponent(userId)}`,
            {
              method: 'DELETE',
              credentials: 'same-origin',
            },
          )
          const data = (await res.json().catch(() => ({}))) as { error?: string }
          if (!res.ok) {
            return { ok: false, error: data.error || 'Could not delete account.' }
          }
          return { ok: true }
        } catch {
          return { ok: false, error: 'Network error deleting account.' }
        }
      },
      resetDemo: async () => {
        const res = await fetch('/api/staff/reset', {
          method: 'POST',
          credentials: 'same-origin',
        })
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string }
          return { ok: false, error: err.error || 'Reset not allowed' }
        }
        applyStaffResponse(await res.json())
        return { ok: true }
      },
    }),
    [
      publicSummary,
      publicLoading,
      pendingReviewCount,
      state,
      duplicatePairs,
      reportsById,
      auth,
      isStaffUser,
      loadingStaff,
      apiError,
      refreshPublic,
      refreshStaff,
      checkSession,
      applyStaffResponse,
    ],
  )

  return (
    <CivicContext.Provider value={value}>{children}</CivicContext.Provider>
  )
}

export function useCivicStore() {
  const ctx = useContext(CivicContext)
  if (!ctx) throw new Error('useCivicStore must be inside CivicStoreProvider')
  return ctx
}
