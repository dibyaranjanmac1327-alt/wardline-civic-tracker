import {
  createContext,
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

const STORAGE_KEY = 'wardline-civic-state-v1'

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
  // Keep stricter (shorter) SLA window if different categories merged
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
          meta: { sourceIssueId: source.id, reportCount: combinedReportIds.length },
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

  // Automatically record dismissal so the pair doesn't immediately nag staff again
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
  let next: Issue = { ...existing }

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

/* ---------------- React Context + localStorage ---------------- */

interface CivicContextValue {
  state: CivicState
  hydrated: boolean
  duplicatePairs: DuplicatePair[]
  reportsById: Map<string, Report>
  submitReport: (
    draft: DraftReportInput,
    attachToIssueId?: string,
  ) => { report: Report; issue: Issue }
  mergeIssues: (targetId: string, sourceId: string, reason?: string) => void
  splitReport: (
    issueId: string,
    reportId: string,
    reason?: string,
  ) => string | undefined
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
  ) => void
  dismissPair: (aId: string, bId: string, reason?: string) => void
  restorePair: (key: string) => void
  updateRule: (
    category: IssueCategory,
    patch: Partial<Omit<DepartmentRule, 'category'>>,
  ) => void
  reapplyRulesToOpen: () => void
  resetDemo: () => void
}

const CivicContext = createContext<CivicContextValue | null>(null)

export function CivicStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CivicState>(() => createSeedState())
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as CivicState
        if (parsed && Array.isArray(parsed.issues) && Array.isArray(parsed.reports)) {
          setState(parsed)
        }
      }
    } catch {
      /* ignore corrupt cache */
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* quota exceeded (e.g. huge photo) */
    }
  }, [state, hydrated])

  const reportsById = useMemo(
    () => new Map(state.reports.map((r) => [r.id, r])),
    [state.reports],
  )

  const duplicatePairs = useMemo(() => {
    const dismissedKeys = new Set(state.dismissed.map((d) => d.key))
    return findDuplicatePairs(state.issues, state.reports, dismissedKeys)
  }, [state.issues, state.reports, state.dismissed])

  const value = useMemo<CivicContextValue>(
    () => ({
      state,
      hydrated,
      duplicatePairs,
      reportsById,
      submitReport: (draft, attachToIssueId) => {
        const res = applySubmitReport(state, draft, attachToIssueId)
        setState(res.state)
        return { report: res.report, issue: res.issue }
      },
      mergeIssues: (targetId, sourceId, reason) =>
        setState((prev) => applyMergeIssues(prev, targetId, sourceId, undefined, reason)),
      splitReport: (issueId, reportId, reason) => {
        const res = applySplitReport(state, issueId, reportId, undefined, reason)
        setState(res.state)
        return res.createdIssueId
      },
      updateIssue: (issueId, patch, note) =>
        setState((prev) => applyUpdateIssue(prev, issueId, patch, undefined, note)),
      dismissPair: (aId, bId, reason) =>
        setState((prev) => applyDismissPair(prev, aId, bId, reason)),
      restorePair: (key) =>
        setState((prev) => ({
          ...prev,
          dismissed: prev.dismissed.filter((d) => d.key !== key),
        })),
      updateRule: (category, patch) =>
        setState((prev) => ({
          ...prev,
          rules: prev.rules.map((r) =>
            r.category === category ? { ...r, ...patch } : r,
          ),
        })),
      reapplyRulesToOpen: () =>
        setState((prev) => {
          const nowIso = new Date().toISOString()
          let ev = prev.seq.event
          const issues = prev.issues.map((iss) => {
            if (iss.status === 'resolved' || iss.status === 'closed') return iss
            const rule = resolveRule(iss.category, prev.rules)
            return {
              ...iss,
              department: rule.department,
              assignee: rule.defaultCrew,
              priority: rule.priority,
              slaHours: rule.slaHours,
              slaDueAt: computeSlaDueAt(iss.openedAt, rule.slaHours),
              history: [
                ...iss.history,
                {
                  id: `EV-${ev++}`,
                  at: nowIso,
                  actor: 'Rule Engine',
                  kind: 'sla_updated' as const,
                  message: `Re-applied rule: ${rule.department}, ${rule.slaHours}h SLA, ${rule.priority} priority.`,
                },
              ],
            }
          })
          return { ...prev, issues, seq: { ...prev.seq, event: ev } }
        }),
      resetDemo: () => {
        const fresh = createSeedState()
        setState(fresh)
        try {
          localStorage.removeItem(STORAGE_KEY)
        } catch {
          /* ignore */
        }
      },
    }),
    [state, hydrated, duplicatePairs, reportsById],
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
