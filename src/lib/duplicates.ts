import type {
  DuplicateCandidate,
  DuplicatePair,
  GeoPoint,
  Issue,
  IssueCategory,
  Report,
  ScoreBreakdown,
} from './types'

/** Bucket cell size in degrees (~160 m lat, ~150 m lng at ~20°N). */
export const BUCKET_STEP = 0.0015

/** Max distance considered for duplicate candidacy. */
export const MAX_DUPLICATE_DISTANCE_M = 350

/** Minimum combined score to show as a duplicate suggestion. */
export const DUPLICATE_THRESHOLD = 0.48

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'that',
  'with',
  'from',
  'this',
  'near',
  'next',
  'into',
  'have',
  'been',
  'very',
  'also',
  'there',
  'here',
  'just',
  'about',
  'outside',
  'beside',
  'opposite',
  'front',
  'back',
  'since',
  'days',
  'day',
  'still',
  'not',
  'are',
  'was',
  'has',
  'its',
  'our',
  'your',
  'please',
  'urgent',
  'need',
  'needs',
  'report',
  'issue',
  'problem',
  'local',
  'area',
])

const SYNONYMS: Record<string, string> = {
  pit: 'pothole',
  pits: 'pothole',
  potholes: 'pothole',
  crater: 'pothole',
  hole: 'pothole',
  bump: 'pothole',
  asphalt: 'road',
  tarmac: 'road',
  street: 'road',
  lane: 'road',
  lamp: 'streetlight',
  lamps: 'streetlight',
  light: 'streetlight',
  lights: 'streetlight',
  streetlights: 'streetlight',
  pole: 'streetlight',
  bulb: 'streetlight',
  dark: 'unlit',
  flickering: 'flicker',
  blinking: 'flicker',
  garbage: 'waste',
  trash: 'waste',
  rubbish: 'waste',
  litter: 'waste',
  dump: 'waste',
  dumping: 'waste',
  bin: 'waste',
  bins: 'waste',
  dustbin: 'waste',
  pickup: 'collection',
  uncollected: 'missed',
  overflowing: 'overflow',
  overflowed: 'overflow',
  leaking: 'leak',
  leakage: 'leak',
  pipe: 'pipeline',
  burst: 'rupture',
  drain: 'drainage',
  drains: 'drainage',
  gutter: 'drainage',
  clogged: 'blocked',
  choked: 'blocked',
  flooding: 'waterlog',
  waterlogged: 'waterlog',
  stagnant: 'waterlog',
  footpath: 'sidewalk',
  pavement: 'sidewalk',
  slab: 'sidewalk',
  broken: 'damaged',
  cracked: 'damaged',
  damaged: 'damaged',
}

/** Deterministic spatial grid bucket key for fast nearby candidate lookup. */
export function toBucket(lat: number, lng: number): string {
  const row = Math.floor(lat / BUCKET_STEP)
  const col = Math.floor(lng / BUCKET_STEP)
  return `BKT-${Math.abs(row).toString().slice(-4)}-${Math.abs(col).toString().slice(-4)}`
}

export function bucketCoords(lat: number, lng: number): [number, number] {
  return [Math.floor(lat / BUCKET_STEP), Math.floor(lng / BUCKET_STEP)]
}

/** All 9 grid cells covering a point and its immediate boundary neighbors. */
export function neighborBuckets(lat: number, lng: number): Set<string> {
  const [row, col] = bucketCoords(lat, lng)
  const set = new Set<string>()
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      set.add(
        `BKT-${Math.abs(row + dr)
          .toString()
          .slice(-4)}-${Math.abs(col + dc)
          .toString()
          .slice(-4)}`,
      )
    }
  }
  return set
}

/** Great-circle Haversine distance in meters. */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6_371_000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))))
}

/** Normalize free text into canonical civic tokens. */
export function tokenize(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
  return cleaned.map((w) => SYNONYMS[w] ?? w)
}

/** Combined Jaccard + overlap coefficient with matched token explanation. */
export function textSimilarity(
  a: string,
  b: string,
): { score: number; matchedTerms: string[] } {
  const setA = new Set(tokenize(a))
  const setB = new Set(tokenize(b))
  if (setA.size === 0 || setB.size === 0) {
    return { score: 0, matchedTerms: [] }
  }
  const matched: string[] = []
  for (const tok of setA) {
    if (setB.has(tok)) matched.push(tok)
  }
  const union = setA.size + setB.size - matched.length
  const jaccard = union > 0 ? matched.length / union : 0
  const overlap = matched.length / Math.min(setA.size, setB.size)
  const score = Math.min(1, jaccard * 0.55 + overlap * 0.45)
  return { score, matchedTerms: matched.sort() }
}

/** Canonical symmetric key for an unordered pair of issue IDs. */
export function pairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters} m`
  return `${(meters / 1000).toFixed(2)} km`
}

/**
 * Pure weighted score shared by the matching engine and UI examples.
 * Formula: 0.54 * text + 0.38 * proximity + 0.08 * category
 * Low-text safeguard: dampen by 0.55 when text < 0.20 and distance >= 25 m.
 */
export function computeWeightedScore(
  proximity: number,
  text: number,
  sameCategory: boolean,
  distanceM: number,
  inRange = true,
): number {
  const categoryScore = sameCategory ? 1 : 0.15
  const spatialGate = inRange ? 1 : 0
  const raw = text * 0.54 + proximity * 0.38 + categoryScore * 0.08
  const lowTextPenalty = text < 0.2 && distanceM >= 25 ? 0.55 : 1
  return Math.round(Math.min(1, raw * spatialGate * lowTextPenalty) * 100) / 100
}

export function scoreMatch(
  input: {
    text: string
    location: GeoPoint
    category: IssueCategory
  },
  target: {
    text: string
    location: GeoPoint
    category: IssueCategory
    bucket: string
  },
): ScoreBreakdown {
  const d = distanceMeters(input.location, target.location)
  const inputBucket = toBucket(input.location.lat, input.location.lng)
  const sameBucket = inputBucket === target.bucket
  const neighborBucket = neighborBuckets(
    input.location.lat,
    input.location.lng,
  ).has(target.bucket)
  const sameCategory = input.category === target.category

  const proximity =
    d >= MAX_DUPLICATE_DISTANCE_M
      ? 0
      : Math.max(0, 1 - d / MAX_DUPLICATE_DISTANCE_M)

  const { score: text, matchedTerms } = textSimilarity(input.text, target.text)
  const categoryScore = sameCategory ? 1 : 0.15

  const inRange = neighborBucket || d <= MAX_DUPLICATE_DISTANCE_M
  const total = computeWeightedScore(proximity, text, sameCategory, d, inRange)

  const reasons: string[] = []
  reasons.push(`${formatDistance(d)} apart`)
  if (sameBucket) reasons.push(`Same bucket (${target.bucket})`)
  else if (neighborBucket) reasons.push('Adjacent bucket cell')
  reasons.push(`${Math.round(text * 100)}% text match`)
  if (sameCategory) reasons.push('Same category')
  else reasons.push('Cross-category check')

  return {
    total,
    proximity: Math.round(proximity * 100) / 100,
    text: Math.round(text * 100) / 100,
    category: categoryScore,
    distanceMeters: d,
    sameBucket,
    neighborBucket,
    sameCategory,
    matchedTerms,
    reasons,
  }
}

function issueTextCorpus(issue: Issue, reportsById: Map<string, Report>): string {
  const parts = [issue.title, issue.address]
  for (const id of issue.reportIds) {
    const r = reportsById.get(id)
    if (r) parts.push(r.title, r.description)
  }
  return parts.join(' ')
}

/** Find live duplicate suggestions for a resident report draft before saving. */
export function findDuplicateCandidatesForDraft(
  draft: {
    title: string
    description: string
    category: IssueCategory
    location: GeoPoint
  },
  issues: Issue[],
  reports: Report[],
  threshold = DUPLICATE_THRESHOLD,
): DuplicateCandidate[] {
  const reportsById = new Map(reports.map((r) => [r.id, r]))
  const draftText = `${draft.title} ${draft.description}`.trim()
  const out: DuplicateCandidate[] = []

  for (const issue of issues) {
    if (issue.status === 'closed') continue
    const score = scoreMatch(
      {
        text: draftText,
        location: draft.location,
        category: draft.category,
      },
      {
        text: issueTextCorpus(issue, reportsById),
        location: issue.location,
        category: issue.category,
        bucket: issue.bucket,
      },
    )
    if (score.total >= threshold) {
      const firstReport = reportsById.get(issue.reportIds[0])
      out.push({
        issue,
        score,
        primaryPhotoUrl: firstReport?.photoUrl ?? '',
      })
    }
  }

  return out.sort((a, b) => b.score.total - a.score.total)
}

/** Rank existing open/active issue pairs for the Staff Moderation Queue. */
export function findDuplicatePairs(
  issues: Issue[],
  reports: Report[],
  dismissedKeys: Set<string>,
  threshold = DUPLICATE_THRESHOLD,
): DuplicatePair[] {
  const reportsById = new Map(reports.map((r) => [r.id, r]))
  const active = issues.filter((i) => i.status !== 'closed')
  const pairs: DuplicatePair[] = []

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i]
      const b = active[j]
      const key = pairKey(a.id, b.id)
      if (dismissedKeys.has(key)) continue
      const score = scoreMatch(
        {
          text: issueTextCorpus(a, reportsById),
          location: a.location,
          category: a.category,
        },
        {
          text: issueTextCorpus(b, reportsById),
          location: b.location,
          category: b.category,
          bucket: b.bucket,
        },
      )
      if (score.total >= threshold) {
        pairs.push({
          key,
          issueA: a,
          issueB: b,
          score,
          photoA: reportsById.get(a.reportIds[0])?.photoUrl ?? '',
          photoB: reportsById.get(b.reportIds[0])?.photoUrl ?? '',
        })
      }
    }
  }

  return pairs.sort((a, b) => b.score.total - a.score.total)
}
