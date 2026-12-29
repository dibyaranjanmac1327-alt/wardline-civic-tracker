export type IssueCategory =
  | 'pothole'
  | 'streetlight'
  | 'garbage'
  | 'water'
  | 'drainage'
  | 'sidewalk'
  | 'other'

export type IssueStatus =
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'closed'

export type Priority = 'critical' | 'high' | 'medium' | 'low'

export interface DepartmentRule {
  category: IssueCategory
  label: string
  department: string
  slaHours: number
  priority: Priority
  defaultCrew: string
  description: string
}

export interface GeoPoint {
  lat: number
  lng: number
}

/** Immutable resident submission. Never deleted or mutated on merge/split. */
export interface Report {
  id: string
  title: string
  description: string
  category: IssueCategory
  photoUrl: string
  photoCaption?: string
  location: GeoPoint
  /** Reported browser GPS accuracy radius in meters when captured live. */
  locationAccuracyM?: number
  /** Whether the pin came from live GPS, a manual map tap, or a preset. */
  locationSource?: 'gps' | 'manual' | 'preset'
  address: string
  ward: string
  bucket: string
  reporterName: string
  reporterContact: string
  /** Set when filed by a signed-in resident account. */
  reporterUserId?: string
  createdAt: string
  /** Original standalone issue ID, kept for traceability after merges. */
  initialIssueId?: string
}

export type HistoryKind =
  | 'report_created'
  | 'routed'
  | 'attached'
  | 'merged'
  | 'split'
  | 'status'
  | 'assigned'
  | 'category'
  | 'dismissed'
  | 'sla_updated'
  | 'note'

export interface HistoryEntry {
  id: string
  at: string
  actor: string
  kind: HistoryKind
  message: string
  meta?: Record<string, string | number>
}

export interface Issue {
  id: string
  title: string
  category: IssueCategory
  department: string
  priority: Priority
  status: IssueStatus
  assignee: string
  ward: string
  address: string
  location: GeoPoint
  bucket: string
  reportIds: string[]
  slaHours: number
  /** Always anchored to the earliest linked report so merges never push deadlines out. */
  openedAt: string
  slaDueAt: string
  resolvedAt?: string
  /** Set when municipal corporation verifies the hazard for public road safety maps & extension. */
  verified?: boolean
  verifiedAt?: string
  verifiedBy?: string
  drivingAdvice?: string
  history: HistoryEntry[]
}

export interface ScoreBreakdown {
  total: number
  proximity: number
  text: number
  category: number
  distanceMeters: number
  sameBucket: boolean
  neighborBucket: boolean
  sameCategory: boolean
  matchedTerms: string[]
  reasons: string[]
}

export interface DuplicateCandidate {
  issue: Issue
  score: ScoreBreakdown
  primaryPhotoUrl: string
}

export interface DuplicatePair {
  key: string
  issueA: Issue
  issueB: Issue
  score: ScoreBreakdown
  photoA: string
  photoB: string
}

export interface DismissedPair {
  key: string
  issueAId: string
  issueBId: string
  reason: string
  dismissedAt: string
  actor: string
}

export interface ModerationDecision {
  id: string
  at: string
  kind: 'merge' | 'split' | 'dismiss'
  actor: string
  summary: string
  targetIssueId: string
  reportId?: string
}

export interface Ward {
  id: string
  name: string
  zone: string
  officer: string
  center: GeoPoint
}

export interface CivicState {
  reports: Report[]
  issues: Issue[]
  rules: DepartmentRule[]
  dismissed: DismissedPair[]
  decisions: ModerationDecision[]
  seq: { report: number; issue: number; event: number }
}

export interface DraftReportInput {
  title: string
  description: string
  category: IssueCategory
  photoUrl: string
  photoCaption?: string
  location: GeoPoint
  locationAccuracyM?: number
  locationSource?: 'gps' | 'manual' | 'preset'
  address: string
  ward: string
  reporterName: string
  reporterContact: string
}
