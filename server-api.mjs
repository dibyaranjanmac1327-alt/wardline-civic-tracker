import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, resolve } from 'node:path'

/* ---------------- Config & auth secrets ---------------- */

const DB_PATH = resolve(
  process.env.WARDLINE_DB_PATH || 'data/wardline-db.json',
)
const SESSION_COOKIE = 'wardline_session'
const SESSION_TTL_MS = 12 * 3_600_000
const REMEMBER_TTL_MS = 30 * 24 * 3_600_000

const STAFF_USERNAME = (process.env.STAFF_USERNAME || 'staff').trim()
const STAFF_PASSWORD = process.env.STAFF_PASSWORD || 'wardline-2026'
const PASSWORD_SALT = randomBytes(16).toString('hex')
const PASSWORD_HASH = scryptSync(STAFF_PASSWORD, PASSWORD_SALT, 32)
const SESSION_SECRET =
  process.env.SESSION_SECRET || randomBytes(32).toString('hex')

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(String(password), salt, 32).toString('hex')
  return { salt, hash }
}

function verifyPassword(password, salt, expectedHex) {
  if (!salt || !expectedHex) return false
  const actual = scryptSync(String(password), salt, 32)
  const expected = Buffer.from(expectedHex, 'hex')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

function publicUser(u) {
  return {
    id: u.id,
    username: u.email,
    email: u.email,
    name: u.name,
    role: u.role,
    label:
      u.role === 'admin'
        ? `${u.name} (Admin)`
        : u.role === 'staff'
          ? `${u.name} (Staff)`
          : u.name,
  }
}

/* ---------------- Offline SVG sample photos ---------------- */

function svgUri(svg) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const SAMPLE_PHOTOS = {
  pothole: [
    svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="90" fill="#b8cec4"/><rect y="75" width="400" height="185" fill="#464d4c"/><path d="M0 95h400" stroke="#7d8785" stroke-width="4" stroke-dasharray="28 18"/><ellipse cx="205" cy="176" rx="108" ry="44" fill="#232827"/><ellipse cx="208" cy="180" rx="86" ry="30" fill="#171b1a"/><ellipse cx="195" cy="185" rx="52" ry="15" fill="#5e7f8a" fill-opacity="0.72"/><polygon points="303,20 286,58 320,58" fill="#ea580c" stroke="#fff" stroke-width="2"/><text x="16" y="242" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.85">ROAD SURFACE</text></svg>`),
    svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="260" fill="#545b5a"/><path d="M0 60h400M0 215h400" stroke="#9ea8a6" stroke-width="4"/><polygon points="88,124 148,104 238,112 310,148 265,194 142,190" fill="#252928"/><polygon points="116,134 166,120 232,126 276,150 240,176 154,174" fill="#171918"/><text x="16" y="244" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.85">CRUMBLED EDGE</text></svg>`),
  ],
  streetlight: [
    svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="260" fill="#14282b"/><rect y="196" width="400" height="64" fill="#182221"/><rect x="162" y="42" width="12" height="164" rx="2" fill="#4b5563"/><path d="M168 50h72v10h-68z" fill="#6b7280"/><ellipse cx="234" cy="64" rx="18" ry="7" fill="#374151" stroke="#6b7280" stroke-width="2"/><text x="16" y="242" fill="#cbd5e1" font-family="monospace" font-size="12" opacity="0.9">POLE UNLIT</text></svg>`),
    svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="260" fill="#132024"/><rect y="200" width="400" height="60" fill="#1d2829"/><rect x="120" y="38" width="11" height="168" fill="#64748b"/><path d="M124 46h76v9h-76z" fill="#94a3b8"/><circle cx="192" cy="58" r="38" fill="#fbbf24" fill-opacity="0.16"/><ellipse cx="192" cy="58" rx="16" ry="6" fill="#fde68a"/><text x="16" y="242" fill="#cbd5e1" font-family="monospace" font-size="12" opacity="0.9">FLICKERING LED</text></svg>`),
  ],
  garbage: [
    svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="168" fill="#dde5dc"/><rect y="168" width="400" height="92" fill="#7c7e76"/><rect x="112" y="92" width="84" height="96" rx="8" fill="#0d5c4d"/><rect x="214" y="102" width="76" height="86" rx="8" fill="#1f6f5e"/><circle cx="136" cy="78" r="18" fill="#52525b"/><circle cx="164" cy="74" r="20" fill="#d97706" fill-opacity="0.88"/><circle cx="238" cy="82" r="14" fill="#f59e0b"/><text x="16" y="242" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.9">OVERFLOWING BINS</text></svg>`),
  ],
  water: [
    svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="130" fill="#d2e6e9"/><rect y="128" width="400" height="132" fill="#5b6668"/><ellipse cx="220" cy="196" rx="145" ry="38" fill="#0ea5e9" fill-opacity="0.58"/><path d="M158 148c32-12 52-4 76 16" fill="none" stroke="#e0f2fe" stroke-width="10" stroke-linecap="round"/><text x="16" y="244" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.9">ACTIVE PIPE LEAK</text></svg>`),
  ],
  drainage: [
    svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="120" fill="#cbd5d1"/><rect y="112" width="400" height="148" fill="#4f5653"/><rect x="110" y="136" width="180" height="72" rx="6" fill="#2c3330" stroke="#7f8c86" stroke-width="4"/><ellipse cx="205" cy="178" rx="140" ry="44" fill="#5c6b54" fill-opacity="0.78"/><text x="16" y="244" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.9">CLOGGED DRAIN</text></svg>`),
  ],
  sidewalk: [
    svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="90" fill="#dbe3da"/><rect y="90" width="400" height="170" fill="#b8b3a5"/><polygon points="30,115 170,115 155,190 15,190" fill="#a19c8e" stroke="#6f6a5e" stroke-width="3"/><polygon points="182,126 320,108 310,192 172,196" fill="#928d7f" stroke="#57534e" stroke-width="3"/><text x="16" y="244" fill="#292524" font-family="monospace" font-size="12" opacity="0.85">TILTED SLABS</text></svg>`),
  ],
  other: [
    svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="260" fill="#d8e0d9"/><rect y="182" width="400" height="78" fill="#5e6862"/><polygon points="200,48 158,108 242,108" fill="#fbbf24" stroke="#78350f" stroke-width="4"/><text x="16" y="242" fill="#f5f4ee" font-family="monospace" font-size="12" opacity="0.9">CIVIC ISSUE</text></svg>`),
  ],
}

function defaultPhotoFor(category, idx = 0) {
  const list = SAMPLE_PHOTOS[category] || SAMPLE_PHOTOS.other
  return list[idx % list.length]
}

/* ---------------- Duplicate detection (mirrors src/lib/duplicates.ts) ---------------- */

const BUCKET_STEP = 0.0015
const MAX_DUPLICATE_DISTANCE_M = 350
const DUPLICATE_THRESHOLD = 0.48

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'from', 'this', 'near', 'next', 'into',
  'have', 'been', 'very', 'also', 'there', 'here', 'just', 'about', 'outside',
  'beside', 'opposite', 'front', 'back', 'since', 'days', 'day', 'still', 'not',
  'are', 'was', 'has', 'its', 'our', 'your', 'please', 'urgent', 'need',
  'needs', 'report', 'issue', 'problem', 'local', 'area',
])

const SYNONYMS = {
  pit: 'pothole', pits: 'pothole', potholes: 'pothole', crater: 'pothole',
  hole: 'pothole', bump: 'pothole', asphalt: 'road', tarmac: 'road',
  street: 'road', lane: 'road', lamp: 'streetlight', lamps: 'streetlight',
  light: 'streetlight', lights: 'streetlight', streetlights: 'streetlight',
  pole: 'streetlight', bulb: 'streetlight', dark: 'unlit',
  flickering: 'flicker', blinking: 'flicker', garbage: 'waste', trash: 'waste',
  rubbish: 'waste', litter: 'waste', dump: 'waste', dumping: 'waste',
  bin: 'waste', bins: 'waste', dustbin: 'waste', pickup: 'collection',
  uncollected: 'missed', overflowing: 'overflow', overflowed: 'overflow',
  leaking: 'leak', leakage: 'leak', pipe: 'pipeline', burst: 'rupture',
  drain: 'drainage', drains: 'drainage', gutter: 'drainage',
  clogged: 'blocked', choked: 'blocked', flooding: 'waterlog',
  waterlogged: 'waterlog', stagnant: 'waterlog', footpath: 'sidewalk',
  pavement: 'sidewalk', slab: 'sidewalk', broken: 'damaged',
  cracked: 'damaged', damaged: 'damaged',
}

function toBucket(lat, lng) {
  const row = Math.floor(lat / BUCKET_STEP)
  const col = Math.floor(lng / BUCKET_STEP)
  return `BKT-${Math.abs(row).toString().slice(-4)}-${Math.abs(col).toString().slice(-4)}`
}

function neighborBuckets(lat, lng) {
  const row = Math.floor(lat / BUCKET_STEP)
  const col = Math.floor(lng / BUCKET_STEP)
  const set = new Set()
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      set.add(
        `BKT-${Math.abs(row + dr).toString().slice(-4)}-${Math.abs(col + dc).toString().slice(-4)}`,
      )
    }
  }
  return set
}

function distanceMeters(a, b) {
  const R = 6_371_000
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))))
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    .map((w) => SYNONYMS[w] ?? w)
}

function textSimilarity(a, b) {
  const setA = new Set(tokenize(a))
  const setB = new Set(tokenize(b))
  if (setA.size === 0 || setB.size === 0) return { score: 0, matchedTerms: [] }
  const matched = []
  for (const tok of setA) {
    if (setB.has(tok)) matched.push(tok)
  }
  const union = setA.size + setB.size - matched.length
  const jaccard = union > 0 ? matched.length / union : 0
  const overlap = matched.length / Math.min(setA.size, setB.size)
  return {
    score: Math.min(1, jaccard * 0.55 + overlap * 0.45),
    matchedTerms: matched.sort(),
  }
}

function pairKey(idA, idB) {
  return idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`
}

function formatDistance(m) {
  return m < 1000 ? `${m} m` : `${(m / 1000).toFixed(2)} km`
}

function scoreMatch(input, target) {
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

  const spatialGate = neighborBucket || d <= MAX_DUPLICATE_DISTANCE_M ? 1 : 0
  const raw = text * 0.54 + proximity * 0.38 + categoryScore * 0.08
  const lowTextPenalty = text < 0.2 && d >= 25 ? 0.55 : 1
  const total =
    Math.round(Math.min(1, raw * spatialGate * lowTextPenalty) * 100) / 100

  const reasons = [`${formatDistance(d)} apart`]
  if (sameBucket) reasons.push(`Same bucket (${target.bucket})`)
  else if (neighborBucket) reasons.push('Adjacent bucket cell')
  reasons.push(`${Math.round(text * 100)}% text match`)
  reasons.push(sameCategory ? 'Same category' : 'Cross-category check')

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

function issueTextCorpus(issue, reportsById) {
  const parts = [issue.title, issue.address]
  for (const id of issue.reportIds) {
    const r = reportsById.get(id)
    if (r) parts.push(r.title, r.description)
  }
  return parts.join(' ')
}

function findDuplicatePairs(state) {
  const reportsById = new Map(state.reports.map((r) => [r.id, r]))
  const dismissedKeys = new Set(state.dismissed.map((d) => d.key))
  const active = state.issues.filter((i) => i.status !== 'closed')
  const pairs = []

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i]
      const b = active[j]
      const key = pairKey(a.id, b.id)
      if (dismissedKeys.has(key)) continue
      const score = scoreMatch(
        { text: issueTextCorpus(a, reportsById), location: a.location, category: a.category },
        { text: issueTextCorpus(b, reportsById), location: b.location, category: b.category, bucket: b.bucket },
      )
      if (score.total >= DUPLICATE_THRESHOLD) {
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

/* ---------------- Rules, SLA & seed state ---------------- */

const DEFAULT_RULES = [
  { category: 'pothole', label: 'Pothole / Road Damage', department: 'Roads & Highways', slaHours: 24, priority: 'high', defaultCrew: 'Rapid Patch Crew A', description: 'Potholes, sunken manholes, asphalt cracks, and damaged speed breakers.' },
  { category: 'streetlight', label: 'Broken Streetlight', department: 'Electrical & Lighting', slaHours: 18, priority: 'medium', defaultCrew: 'Night Lighting Squad', description: 'Dark poles, flickering LED fixtures, exposed pole wiring, or timer faults.' },
  { category: 'garbage', label: 'Missed Garbage Pickup', department: 'Sanitation & Waste', slaHours: 12, priority: 'high', defaultCrew: 'Ward Sanitation Van 3', description: 'Overflowing community bins, skipped door-to-door pickup, or illegal dumping.' },
  { category: 'water', label: 'Water Leak / Pipeline', department: 'Water Supply Board', slaHours: 8, priority: 'critical', defaultCrew: 'Emergency Valve Team', description: 'Burst supply pipes, continuous valve leaks, or low pressure contamination.' },
  { category: 'drainage', label: 'Blocked Drainage', department: 'Stormwater & Drainage', slaHours: 24, priority: 'high', defaultCrew: 'Desilting Unit 2', description: 'Choked storm grates, sewage backflow, and street waterlogging.' },
  { category: 'sidewalk', label: 'Sidewalk / Footpath', department: 'Civil Works', slaHours: 48, priority: 'low', defaultCrew: 'Masonry Team B', description: 'Broken footpath slabs, missing kerbstones, or obstructed pedestrian ramps.' },
  { category: 'other', label: 'Other Civic Issue', department: 'General Ward Desk', slaHours: 36, priority: 'low', defaultCrew: 'Ward Inspection Officer', description: 'Fallen branches, signage issues, park benches, or unclassified complaints.' },
]

function resolveRule(category, rules) {
  return rules.find((r) => r.category === category) || rules[rules.length - 1] || DEFAULT_RULES[6]
}

function computeSlaDueAt(openedAtIso, slaHours) {
  return new Date(new Date(openedAtIso).getTime() + slaHours * 3_600_000).toISOString()
}

function recomputeIssue(issue, reportsById) {
  const linked = issue.reportIds.map((id) => reportsById.get(id)).filter(Boolean)
  if (linked.length === 0) return issue
  const avgLat = linked.reduce((s, r) => s + r.location.lat, 0) / linked.length
  const avgLng = linked.reduce((s, r) => s + r.location.lng, 0) / linked.length
  const earliest = linked.reduce((min, r) =>
    new Date(r.createdAt).getTime() < new Date(min.createdAt).getTime() ? r : min,
  )
  return {
    ...issue,
    location: { lat: Number(avgLat.toFixed(6)), lng: Number(avgLng.toFixed(6)) },
    bucket: toBucket(avgLat, avgLng),
    openedAt: earliest.createdAt,
    slaDueAt: computeSlaDueAt(earliest.createdAt, issue.slaHours),
    ward: earliest.ward,
    address: earliest.address,
  }
}

function createSeedState(nowMs = Date.now()) {
  const ago = (h) => new Date(nowMs - h * 3_600_000).toISOString()
  const reports = [
    { id: 'RPT-1001', title: 'Deep pothole near Metro Gate 2 crossing', description: 'Wide pothole filled with muddy water right after Metro Gate 2. Two-wheelers swerving into oncoming lane.', category: 'pothole', photoUrl: defaultPhotoFor('pothole', 0), photoCaption: 'Water-filled crater in eastbound lane', location: { lat: 20.29835, lng: 85.82575 }, address: 'Janpath Road, opposite Metro Gate 2', ward: 'W-04', bucket: toBucket(20.29835, 85.82575), reporterName: 'Ananya S.', reporterContact: 'ananya.s@example.in', createdAt: ago(19), initialIssueId: 'ISS-101' },
    { id: 'RPT-1002', title: 'Huge road pit outside Metro Gate 2', description: 'Crumbled asphalt pit near the zebra crossing at Metro Gate 2. Almost broke my scooter axle this morning.', category: 'pothole', photoUrl: defaultPhotoFor('pothole', 1), photoCaption: 'Loose gravel around deep crater', location: { lat: 20.29848, lng: 85.82588 }, address: 'Janpath Road, Metro Gate 2 zebra crossing', ward: 'W-04', bucket: toBucket(20.29848, 85.82588), reporterName: 'Vikram P.', reporterContact: 'vikram.p@example.in', createdAt: ago(14), initialIssueId: 'ISS-101' },
    { id: 'RPT-1003', title: 'Dangerous crater on Janpath Road', description: 'Pothole right next to the Metro Gate 2 exit barricade. Getting deeper after yesterday evening rain.', category: 'pothole', photoUrl: defaultPhotoFor('pothole', 0), photoCaption: 'Afternoon traffic avoiding lane', location: { lat: 20.29841, lng: 85.82595 }, address: 'Janpath Road, near Metro Gate 2 barricade', ward: 'W-04', bucket: toBucket(20.29841, 85.82595), reporterName: 'Ritu K.', reporterContact: 'ritu.k@example.in', createdAt: ago(6), initialIssueId: 'ISS-101' },
    { id: 'RPT-1004', title: 'Large pothole at Unit 2 Market Circle bus stop', description: 'Broken tarmac right where the city bus halts at Market Circle. Elderly commuters struggling to step down.', category: 'pothole', photoUrl: defaultPhotoFor('pothole', 1), photoCaption: 'Broken tarmac beside bus stop curb', location: { lat: 20.29868, lng: 85.82612 }, address: 'Unit 2 Market Circle Bus Stop', ward: 'W-04', bucket: toBucket(20.29868, 85.82612), reporterName: 'Dev M.', reporterContact: 'dev.m@example.in', createdAt: ago(11), initialIssueId: 'ISS-102' },
    { id: 'RPT-1005', title: 'Streetlight pole #18 completely dark at Lakeview', description: 'Main LED lamp near Lakeview Park walking track has not turned on for three evenings. Very dark stretch.', category: 'streetlight', photoUrl: defaultPhotoFor('streetlight', 0), photoCaption: 'Dark lamp pole near park gate', location: { lat: 20.29502, lng: 85.83148 }, address: 'Lakeview Park Lane, Pole #18', ward: 'W-07', bucket: toBucket(20.29502, 85.83148), reporterName: 'Sonal R.', reporterContact: 'sonal.r@example.in', createdAt: ago(16), initialIssueId: 'ISS-103' },
    { id: 'RPT-1006', title: 'Broken park lane lamp flickering and off', description: 'Light pole beside the Lakeview walking track gate is dead after sunset. Same dark corner near pole 18.', category: 'streetlight', photoUrl: defaultPhotoFor('streetlight', 1), photoCaption: 'Flickering LED before shutting off', location: { lat: 20.29534, lng: 85.83176 }, address: 'Lakeview Park walking track gate', ward: 'W-07', bucket: toBucket(20.29534, 85.83176), reporterName: 'Nikhil B.', reporterContact: 'nikhil.b@example.in', createdAt: ago(9), initialIssueId: 'ISS-104' },
    { id: 'RPT-1007', title: 'Burst water pipe flooding Station Square auto stand', description: 'Continuous clean water leaking from roadside supply pipe and pooling across the auto stand entrance.', category: 'water', photoUrl: defaultPhotoFor('water', 0), photoCaption: 'Active leak pooling beside auto stand', location: { lat: 20.29215, lng: 85.82435 }, address: 'Station Square East Auto Stand', ward: 'W-11', bucket: toBucket(20.29215, 85.82435), reporterName: 'Farhan A.', reporterContact: 'farhan.a@example.in', createdAt: ago(10.5), initialIssueId: 'ISS-105' },
    { id: 'RPT-1008', title: 'Waterlogging flooding outside Station Square stand', description: 'Standing water spreading across the auto stand road near the leaking pipe valve. Drain grate overwhelmed.', category: 'drainage', photoUrl: defaultPhotoFor('drainage', 0), photoCaption: 'Flooded curb and overwhelmed drain grate', location: { lat: 20.29238, lng: 85.82458 }, address: 'Station Square East curb drain', ward: 'W-11', bucket: toBucket(20.29238, 85.82458), reporterName: 'Meghna T.', reporterContact: 'meghna.t@example.in', createdAt: ago(4), initialIssueId: 'ISS-106' },
    { id: 'RPT-1009', title: 'Overflowing garbage bins at Greenpark Block C', description: 'Sanitation pickup van skipped Block C corner for two mornings. Waste bags spilling onto the road.', category: 'garbage', photoUrl: defaultPhotoFor('garbage', 0), photoCaption: 'Twin green bins overflowing onto curb', location: { lat: 20.29685, lng: 85.82085 }, address: 'Greenpark Block C Corner', ward: 'W-14', bucket: toBucket(20.29685, 85.82085), reporterName: 'Karthik V.', reporterContact: 'karthik.v@example.in', createdAt: ago(9.5), initialIssueId: 'ISS-107' },
    { id: 'RPT-1010', title: 'Missed trash collection near Block C corner', description: 'Uncollected waste piling up beside the Greenpark Block C dustbins. Strong smell and stray dogs tearing bags.', category: 'garbage', photoUrl: defaultPhotoFor('garbage', 0), photoCaption: 'Roadside garbage pile uncollected', location: { lat: 20.29704, lng: 85.82104 }, address: 'Greenpark Block C main lane', ward: 'W-14', bucket: toBucket(20.29704, 85.82104), reporterName: 'Shreya D.', reporterContact: 'shreya.d@example.in', createdAt: ago(3), initialIssueId: 'ISS-108' },
    { id: 'RPT-1011', title: 'Broken footpath slabs outside Central Library', description: 'Three tilted concrete slabs on College Road sidewalk creating a tripping hazard for students and seniors.', category: 'sidewalk', photoUrl: defaultPhotoFor('sidewalk', 0), photoCaption: 'Tilted pavement slabs near gate', location: { lat: 20.30152, lng: 85.82848 }, address: 'College Road, outside Central Library', ward: 'W-19', bucket: toBucket(20.30152, 85.82848), reporterName: 'Ishaan G.', reporterContact: 'ishaan.g@example.in', createdAt: ago(12), initialIssueId: 'ISS-109' },
    { id: 'RPT-1012', title: 'Flickering streetlight near Tech Corridor Tower B', description: 'Corner pole near pedestrian crossing blinking continuously since Sunday night.', category: 'streetlight', photoUrl: defaultPhotoFor('streetlight', 1), photoCaption: 'Resolved LED fixture after replacement', location: { lat: 20.28962, lng: 85.83022 }, address: 'Tech Corridor Main, near Tower B', ward: 'W-22', bucket: toBucket(20.28962, 85.83022), reporterName: 'Tanvi L.', reporterContact: 'tanvi.l@example.in', createdAt: ago(30), initialIssueId: 'ISS-110' },
  ]
  const reportsById = new Map(reports.map((r) => [r.id, r]))
  const mk = (id, title, category, department, priority, status, assignee, reportIds, slaHours, openedAgo, history, resolvedAgo) => {
    const base = {
      id, title, category, department, priority, status, assignee,
      ward: reportsById.get(reportIds[0]).ward,
      address: reportsById.get(reportIds[0]).address,
      location: reportsById.get(reportIds[0]).location,
      bucket: reportsById.get(reportIds[0]).bucket,
      reportIds, slaHours,
      openedAt: ago(openedAgo),
      slaDueAt: computeSlaDueAt(ago(openedAgo), slaHours),
      ...(resolvedAgo != null ? { resolvedAt: ago(resolvedAgo) } : {}),
      history,
    }
    return recomputeIssue(base, reportsById)
  }

  const issues = [
    {
      ...mk('ISS-101', 'Deep pothole near Metro Gate 2 crossing', 'pothole', 'Roads & Highways', 'high', 'in_progress', 'Rapid Patch Crew A', ['RPT-1001', 'RPT-1002', 'RPT-1003'], 24, 19, [
        { id: 'EV-1', at: ago(19), actor: 'Resident', kind: 'report_created', message: 'Report RPT-1001 filed with photo at Metro Gate 2.' },
        { id: 'EV-2', at: ago(19), actor: 'Rule Engine', kind: 'routed', message: 'Auto-routed to Roads & Highways (24h SLA, High priority).' },
        { id: 'EV-3', at: ago(14), actor: 'Meera Nair', kind: 'merged', message: 'Merged RPT-1002 (18 m apart). Kept earliest SLA from RPT-1001.' },
        { id: 'EV-4', at: ago(6), actor: 'Resident', kind: 'attached', message: 'Resident confirmed match and added RPT-1003 to ISS-101.' },
        { id: 'EV-5', at: ago(3), actor: 'Rapid Patch Crew A', kind: 'status', message: 'Status changed to In progress. Cold-mix patch en route.' },
      ]),
      verified: true,
      verifiedAt: ago(12),
      verifiedBy: 'Meera Nair',
      drivingAdvice: 'Large pothole near Metro Gate 2. Avoid during rain when water fills the crater.',
    },
    mk('ISS-102', 'Large pothole at Unit 2 Market Circle bus stop', 'pothole', 'Roads & Highways', 'high', 'open', 'Rapid Patch Crew A', ['RPT-1004'], 24, 11, [
      { id: 'EV-6', at: ago(11), actor: 'Resident', kind: 'report_created', message: 'Report RPT-1004 filed with photo at Market Circle.' },
      { id: 'EV-7', at: ago(11), actor: 'Rule Engine', kind: 'routed', message: 'Auto-routed to Roads & Highways (24h SLA).' },
    ]),
    {
      ...mk('ISS-103', 'Streetlight pole #18 completely dark at Lakeview', 'streetlight', 'Electrical & Lighting', 'medium', 'assigned', 'Night Lighting Squad', ['RPT-1005'], 18, 16, [
        { id: 'EV-8', at: ago(16), actor: 'Resident', kind: 'report_created', message: 'Report RPT-1005 filed for Pole #18 outage.' },
        { id: 'EV-9', at: ago(15.5), actor: 'Arjun Patnaik', kind: 'assigned', message: 'Assigned to Night Lighting Squad (18h SLA).' },
      ]),
      verified: true,
      verifiedAt: ago(14),
      verifiedBy: 'Arjun Patnaik',
      drivingAdvice: 'No street lights near Lakeview Park. Drivers with weak headlights should travel cautiously at night.',
    },
    mk('ISS-104', 'Broken park lane lamp flickering and off', 'streetlight', 'Electrical & Lighting', 'medium', 'open', 'Night Lighting Squad', ['RPT-1006'], 18, 9, [
      { id: 'EV-10', at: ago(9), actor: 'Resident', kind: 'report_created', message: 'Report RPT-1006 filed near walking track gate.' },
      { id: 'EV-11', at: ago(9), actor: 'Rule Engine', kind: 'routed', message: 'Auto-routed to Electrical & Lighting (18h SLA).' },
    ]),
    {
      ...mk('ISS-105', 'Burst water pipe flooding Station Square auto stand', 'water', 'Water Supply Board', 'critical', 'assigned', 'Emergency Valve Team', ['RPT-1007'], 8, 10.5, [
        { id: 'EV-12', at: ago(10.5), actor: 'Resident', kind: 'report_created', message: 'Report RPT-1007 filed for active water pipe leak.' },
        { id: 'EV-13', at: ago(10.5), actor: 'Rule Engine', kind: 'routed', message: 'Auto-routed to Water Supply Board (8h SLA, Critical).' },
        { id: 'EV-14', at: ago(2), actor: 'Priya Mohanty', kind: 'note', message: 'Escalated to ward commissioner — SLA deadline exceeded.' },
      ]),
      verified: true,
      verifiedAt: ago(8),
      verifiedBy: 'Priya Mohanty',
      drivingAdvice: 'Heavy waterlogging across Station Square entrance. Avoid this stretch until pipe repair completes.',
    },
    mk('ISS-106', 'Waterlogging flooding outside Station Square stand', 'drainage', 'Stormwater & Drainage', 'high', 'open', 'Desilting Unit 2', ['RPT-1008'], 24, 4, [
      { id: 'EV-15', at: ago(4), actor: 'Resident', kind: 'report_created', message: 'Report RPT-1008 filed as Drainage waterlogging.' },
      { id: 'EV-16', at: ago(4), actor: 'Rule Engine', kind: 'routed', message: 'Auto-routed to Stormwater & Drainage (24h SLA).' },
    ]),
    mk('ISS-107', 'Overflowing garbage bins at Greenpark Block C', 'garbage', 'Sanitation & Waste', 'high', 'assigned', 'Ward Sanitation Van 3', ['RPT-1009'], 12, 9.5, [
      { id: 'EV-17', at: ago(9.5), actor: 'Resident', kind: 'report_created', message: 'Report RPT-1009 filed for skipped garbage pickup.' },
      { id: 'EV-18', at: ago(9), actor: 'Rohan Das', kind: 'assigned', message: 'Dispatched Ward Sanitation Van 3 (12h SLA).' },
    ]),
    mk('ISS-108', 'Missed trash collection near Block C corner', 'garbage', 'Sanitation & Waste', 'high', 'open', 'Ward Sanitation Van 3', ['RPT-1010'], 12, 3, [
      { id: 'EV-19', at: ago(3), actor: 'Resident', kind: 'report_created', message: 'Report RPT-1010 filed for uncollected roadside waste.' },
      { id: 'EV-20', at: ago(3), actor: 'Rule Engine', kind: 'routed', message: 'Auto-routed to Sanitation & Waste (12h SLA).' },
    ]),
    mk('ISS-109', 'Broken footpath slabs outside Central Library', 'sidewalk', 'Civil Works', 'low', 'open', 'Masonry Team B', ['RPT-1011'], 48, 12, [
      { id: 'EV-21', at: ago(12), actor: 'Resident', kind: 'report_created', message: 'Report RPT-1011 filed with photo of cracked slabs.' },
      { id: 'EV-22', at: ago(12), actor: 'Rule Engine', kind: 'routed', message: 'Auto-routed to Civil Works (48h SLA).' },
    ]),
    mk('ISS-110', 'Flickering streetlight near Tech Corridor Tower B', 'streetlight', 'Electrical & Lighting', 'medium', 'resolved', 'Night Lighting Squad', ['RPT-1012'], 18, 30, [
      { id: 'EV-23', at: ago(30), actor: 'Resident', kind: 'report_created', message: 'Report RPT-1012 filed for flickering LED fixture.' },
      { id: 'EV-24', at: ago(29), actor: 'Rule Engine', kind: 'routed', message: 'Auto-routed to Electrical & Lighting (18h SLA).' },
      { id: 'EV-25', at: ago(18), actor: 'Night Lighting Squad', kind: 'status', message: 'Driver replaced and tested. Resolved 6h ahead of SLA.' },
    ], 18),
  ]

  return {
    reports,
    issues,
    rules: DEFAULT_RULES.map((r) => ({ ...r })),
    dismissed: [],
    decisions: [
      { id: 'DEC-1', at: ago(14), kind: 'merge', actor: 'Meera Nair', summary: 'Merged ISS-101B (RPT-1002) into ISS-101 · Metro Gate 2 pothole', targetIssueId: 'ISS-101', reportId: 'RPT-1002' },
    ],
    users: [],
    seq: { report: 1013, issue: 111, event: 26, user: 1 },
  }
}

function defaultDrivingAdvice(category) {
  switch (category) {
    case 'pothole':
      return 'Deep road damage. Slow down; avoid this lane during rain when water hides the pothole.'
    case 'water':
      return 'Active water leak flooding the road. Low-clearance vehicles should avoid if possible.'
    case 'drainage':
      return 'Blocked drain with waterlogging risk. Expect standing water, especially during rain.'
    case 'streetlight':
      return 'Streetlights are out. Drive cautiously at night — vehicles with weak headlights should slow down.'
    case 'garbage':
      return 'Roadside waste obstructing part of the lane. Watch for narrow clearance and pedestrians.'
    case 'sidewalk':
      return 'Damaged footpath nearby. Drive cautiously as pedestrians may walk on the road edge.'
    default:
      return 'Verified civic hazard ahead. Proceed with caution.'
  }
}

function toPublicHazard(issue) {
  const rainRisk = ['pothole', 'water', 'drainage'].includes(issue.category)
  const nightRisk = issue.category === 'streetlight' || issue.category === 'pothole'
  const baseSeverity =
    issue.category === 'water' || issue.priority === 'critical'
      ? 'avoid'
      : 'caution'
  return {
    id: issue.id,
    title: issue.title,
    category: issue.category,
    address: issue.address,
    ward: issue.ward,
    location: issue.location,
    status: issue.status,
    department: issue.department,
    reportCount: issue.reportIds.length,
    verifiedAt: issue.verifiedAt || issue.openedAt,
    drivingAdvice: issue.drivingAdvice || defaultDrivingAdvice(issue.category),
    rainRisk,
    nightRisk,
    baseSeverity,
    googleMapsUrl: `https://www.google.com/maps?q=${issue.location.lat},${issue.location.lng}`,
  }
}

/* ---------------- Persistent DB helpers ---------------- */

let cache = null

function loadDb() {
  if (cache) return cache
  try {
    if (existsSync(DB_PATH)) {
      const parsed = JSON.parse(readFileSync(DB_PATH, 'utf8'))
      if (parsed && Array.isArray(parsed.issues) && Array.isArray(parsed.reports)) {
        if (!Array.isArray(parsed.users)) parsed.users = []
        if (!parsed.seq) parsed.seq = { report: 1013, issue: 111, event: 26, user: 1 }
        if (typeof parsed.seq.user !== 'number') parsed.seq.user = parsed.users.length + 1
        cache = parsed
        return cache
      }
    }
  } catch (err) {
    console.warn('Could not read DB file, seeding fresh:', err.message)
  }
  cache = createSeedState()
  saveDb(cache)
  return cache
}

function saveDb(state) {
  const dir = dirname(DB_PATH)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const tmp = `${DB_PATH}.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`
  try {
    writeFileSync(tmp, JSON.stringify(state))
    renameSync(tmp, DB_PATH)
    cache = state
  } catch (err) {
    try {
      if (existsSync(tmp)) unlinkSync(tmp)
    } catch {
      /* ignore cleanup error */
    }
    throw err
  }
}

/* ---------------- Auth cookie helpers ---------------- */

function parseCookies(header) {
  const out = {}
  if (!header) return out
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    try {
      out[k] = decodeURIComponent(v)
    } catch {
      out[k] = v
    }
  }
  return out
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = createHmac('sha256', SESSION_SECRET).update(body).digest('base64url')
  return `${body}.${sig}`
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null
  const [body, sig] = token.split('.')
  const expected = createHmac('sha256', SESSION_SECRET).update(body).digest('base64url')
  const a = Buffer.from(sig || '')
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    if (!data.exp || Date.now() > data.exp) return null
    return data
  } catch {
    return null
  }
}

function getSession(req) {
  const cookies = parseCookies(req.headers.cookie)
  return verifyToken(cookies[SESSION_COOKIE])
}

function isHttpsRequest(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim()
  return proto === 'https' || Boolean(req.socket?.encrypted)
}

function makeCookieHeader(token, maxAgeSec, secure) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}${secure ? '; Secure' : ''}`
}

/* ---------------- HTTP utilities ---------------- */

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  })
  res.end(body)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 8 * 1024 * 1024) {
        reject(new Error('Payload too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (chunks.length === 0) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}

/* ---------------- Public PII-safe sanitizers ---------------- */

function sanitizeIssueForPublic(issue, reportsById) {
  const firstReport = reportsById.get(issue.reportIds[0])
  return {
    id: issue.id,
    title: issue.title,
    category: issue.category,
    department: issue.department,
    priority: issue.priority,
    status: issue.status,
    ward: issue.ward,
    address: issue.address,
    location: issue.location,
    reportCount: issue.reportIds.length,
    slaHours: issue.slaHours,
    openedAt: issue.openedAt,
    slaDueAt: issue.slaDueAt,
    resolvedAt: issue.resolvedAt,
    photoUrl: firstReport?.photoUrl ?? '',
    timeline: issue.history.map((h) => ({
      id: h.id,
      at: h.at,
      kind: h.kind,
      actor: h.actor === 'Rule Engine' ? 'Automatic Routing' : 'Municipal Desk',
      message: h.message.replace(/RPT-\d+/g, (m) => m),
    })),
  }
}

/* ---------------- Main API Router ---------------- */

export async function handleApiRequest(req, res) {
  const rawUrl = req.url || '/'
  const url = new URL(rawUrl, 'http://localhost')
  const pathname = url.pathname
  if (!pathname.startsWith('/api/')) return false

  try {
    const db = loadDb()
    const reportsById = new Map(db.reports.map((r) => [r.id, r]))

    /* ---- PUBLIC ROAD SAFETY HAZARDS FEED (CORS-open for Chrome Extension & Google Maps overlays) ---- */
    if (pathname === '/api/public/hazards') {
      const corsHeaders = {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, OPTIONS',
        'access-control-allow-headers': 'content-type',
      }
      if (req.method === 'OPTIONS') {
        res.writeHead(204, corsHeaders)
        res.end()
        return true
      }
      if (req.method === 'GET') {
        const latParam = url.searchParams.get('lat')
        const lngParam = url.searchParams.get('lng')
        const radiusKm = Number(url.searchParams.get('radiusKm') || '0')
        const origin =
          latParam && lngParam && Number.isFinite(Number(latParam)) && Number.isFinite(Number(lngParam))
            ? { lat: Number(latParam), lng: Number(lngParam) }
            : null

        let activeHazards = db.issues
          .filter(
            (i) =>
              i.verified === true &&
              i.status !== 'resolved' &&
              i.status !== 'closed',
          )
          .map(toPublicHazard)

        if (origin && radiusKm > 0) {
          activeHazards = activeHazards.filter(
            (h) => distanceMeters(origin, h.location) <= radiusKm * 1000,
          )
        }

        const resolvedCount = db.issues.filter(
          (i) => i.status === 'resolved' || i.status === 'closed',
        ).length

        return sendJson(
          res,
          200,
          {
            updatedAt: new Date().toISOString(),
            totalVerifiedActive: activeHazards.length,
            resolvedCount,
            hazards: activeHazards,
          },
          corsHeaders,
        ), true
      }
    }

    /* ---- PUBLIC ENDPOINTS (NO PII) ---- */
    if (req.method === 'GET' && pathname === '/api/public/summary') {
      const pairs = findDuplicatePairs(db)
      const active = db.issues.filter((i) => i.status !== 'closed')
      const featured = db.issues.find((i) => i.reportIds.length >= 2) || db.issues[0]
      return sendJson(res, 200, {
        stats: {
          totalReports: db.reports.length,
          totalIssues: db.issues.length,
          activeIssues: active.length,
          duplicatesGrouped: Math.max(0, db.reports.length - db.issues.length),
          pendingReviewCount: pairs.length,
        },
        rules: db.rules,
        issues: db.issues.map((i) => sanitizeIssueForPublic(i, reportsById)),
        featured: featured ? {
          ...sanitizeIssueForPublic(featured, reportsById),
          reportThumbs: featured.reportIds.slice(0, 3).map((id) => {
            const r = reportsById.get(id)
            return r ? { id: r.id, title: r.title, photoUrl: r.photoUrl } : null
          }).filter(Boolean),
        } : null,
      }), true
    }

    if (req.method === 'POST' && pathname === '/api/public/duplicates') {
      const body = await readJsonBody(req)
      const location = body.location
      if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
        return sendJson(res, 400, { error: 'Valid location required' }), true
      }
      const draftText = `${body.title || ''} ${body.description || ''}`.trim()
      const matches = []
      for (const issue of db.issues) {
        if (issue.status === 'closed') continue
        const s = scoreMatch(
          { text: draftText, location, category: body.category || 'other' },
          { text: issueTextCorpus(issue, reportsById), location: issue.location, category: issue.category, bucket: issue.bucket },
        )
        if (s.total >= DUPLICATE_THRESHOLD) {
          const first = reportsById.get(issue.reportIds[0])
          matches.push({
            issueId: issue.id,
            title: issue.title,
            address: issue.address,
            category: issue.category,
            status: issue.status,
            reportCount: issue.reportIds.length,
            distanceMeters: s.distanceMeters,
            photoUrl: first?.photoUrl ?? '',
            sortScore: s.total,
          })
        }
      }
      matches.sort((a, b) => b.sortScore - a.sortScore)
      // Return NO match percentages, bucket codes, or reporter PII to residents.
      return sendJson(res, 200, {
        candidates: matches.slice(0, 3).map(({ sortScore: _omit, ...safe }) => safe),
      }), true
    }

    if (req.method === 'POST' && pathname === '/api/public/reports') {
      const body = await readJsonBody(req)
      const title = String(body.title || '').trim()
      if (!title) return sendJson(res, 400, { error: 'Title is required' }), true
      const location = body.location
      if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
        return sendJson(res, 400, { error: 'Location is required' }), true
      }
      const nowIso = new Date().toISOString()
      const reportId = `RPT-${db.seq.report}`
      const category = String(body.category || 'other')
      const bucket = toBucket(location.lat, location.lng)
      const session = getSession(req)
      const report = {
        id: reportId,
        title,
        description: String(body.description || '').trim(),
        category,
        photoUrl: String(body.photoUrl || defaultPhotoFor(category)),
        photoCaption: body.photoCaption ? String(body.photoCaption) : undefined,
        location: { lat: Number(location.lat.toFixed(6)), lng: Number(location.lng.toFixed(6)) },
        locationAccuracyM: typeof body.locationAccuracyM === 'number' ? body.locationAccuracyM : undefined,
        locationSource: body.locationSource || 'manual',
        address: String(body.address || '').trim() || 'Shared location pin',
        ward: String(body.ward || 'LIVE-GPS'),
        bucket,
        reporterName:
          String(body.reporterName || '').trim() ||
          session?.name ||
          'Anonymous Resident',
        reporterContact:
          String(body.reporterContact || '').trim() ||
          session?.email ||
          'hidden',
        ...(session?.userId ? { reporterUserId: session.userId } : {}),
        createdAt: nowIso,
      }

      const nextReports = [report, ...db.reports]
      const nextReportsById = new Map(nextReports.map((r) => [r.id, r]))
      const attachId = body.attachToIssueId ? String(body.attachToIssueId) : ''
      const existing = attachId ? db.issues.find((i) => i.id === attachId) : null

      if (existing) {
        report.initialIssueId = existing.id
        const updated = recomputeIssue(
          {
            ...existing,
            reportIds: [...existing.reportIds, report.id],
            history: [
              ...existing.history,
              {
                id: `EV-${db.seq.event}`,
                at: nowIso,
                actor: 'Resident',
                kind: 'attached',
                message: `Another resident confirmed this is the same problem (${report.id}). Original report preserved.`,
              },
            ],
          },
          nextReportsById,
        )
        saveDb({
          ...db,
          reports: nextReports,
          issues: db.issues.map((i) => (i.id === existing.id ? updated : i)),
          seq: { report: db.seq.report + 1, issue: db.seq.issue, event: db.seq.event + 1 },
        })
        return sendJson(res, 201, {
          reportId: report.id,
          issueId: updated.id,
          attached: true,
          department: updated.department,
          slaHours: updated.slaHours,
        }), true
      }

      const issueId = `ISS-${db.seq.issue}`
      report.initialIssueId = issueId
      const rule = resolveRule(category, db.rules)
      const newIssue = {
        id: issueId,
        title: report.title,
        category,
        department: rule.department,
        priority: rule.priority,
        status: 'open',
        assignee: rule.defaultCrew,
        ward: report.ward,
        address: report.address,
        location: report.location,
        bucket,
        reportIds: [report.id],
        slaHours: rule.slaHours,
        openedAt: nowIso,
        slaDueAt: computeSlaDueAt(nowIso, rule.slaHours),
        history: [
          { id: `EV-${db.seq.event}`, at: nowIso, actor: 'Resident', kind: 'report_created', message: `Report ${report.id} received.` },
          { id: `EV-${db.seq.event + 1}`, at: nowIso, actor: 'Rule Engine', kind: 'routed', message: `Assigned to ${rule.department} (${rule.slaHours}h target).` },
        ],
      }
      saveDb({
        ...db,
        reports: nextReports,
        issues: [newIssue, ...db.issues],
        seq: { report: db.seq.report + 1, issue: db.seq.issue + 1, event: db.seq.event + 2 },
      })
      return sendJson(res, 201, {
        reportId: report.id,
        issueId: newIssue.id,
        attached: false,
        department: newIssue.department,
        slaHours: newIssue.slaHours,
      }), true
    }

    if (req.method === 'GET' && pathname.startsWith('/api/public/reports/')) {
      const code = decodeURIComponent(pathname.split('/').pop() || '').toUpperCase()
      const report = db.reports.find((r) => r.id.toUpperCase() === code)
      if (!report) return sendJson(res, 404, { error: 'Report not found' }), true
      const issue = db.issues.find((i) => i.reportIds.includes(report.id))
      if (!issue) return sendJson(res, 404, { error: 'Linked issue not found' }), true
      return sendJson(res, 200, {
        report: {
          id: report.id,
          title: report.title,
          category: report.category,
          photoUrl: report.photoUrl,
          address: report.address,
          location: report.location,
          createdAt: report.createdAt,
        },
        issue: sanitizeIssueForPublic(issue, reportsById),
      }), true
    }

    /* ---- AUTH & ACCOUNT ENDPOINTS ---- */
    if (req.method === 'GET' && pathname === '/api/auth/me') {
      const session = getSession(req)
      if (!session) return sendJson(res, 200, { authenticated: false }), true
      return sendJson(res, 200, {
        authenticated: true,
        user: {
          id: session.userId || null,
          username: session.username,
          email: session.email || session.username,
          name: session.name || session.username,
          role: session.role || 'admin',
          label: session.label || 'Municipal Admin',
        },
      }), true
    }

    if (req.method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req)
      const latestDb = loadDb()
      const name = String(body.name || '').trim()
      const email = String(body.email || '').trim().toLowerCase()
      const password = String(body.password || '')
      const role = body.role === 'staff' ? 'staff' : 'resident'
      const remember = Boolean(body.remember)

      if (name.length < 2) {
        return sendJson(res, 400, { error: 'Please enter your name (at least 2 characters).' }), true
      }
      if (email.length < 3) {
        return sendJson(res, 400, { error: 'Please enter a valid email or username.' }), true
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters long.' }), true
      }
      if (email === STAFF_USERNAME.toLowerCase() || email === 'demo-staff') {
        return sendJson(res, 409, { error: 'That username is reserved. Please choose another.' }), true
      }
      if (latestDb.users.some((u) => u.email === email)) {
        return sendJson(res, 409, { error: 'An account with this email/username already exists.' }), true
      }

      const { salt, hash } = hashPassword(password)
      const user = {
        id: `USR-${latestDb.seq.user}`,
        name,
        email,
        role,
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: new Date().toISOString(),
      }
      saveDb({
        ...latestDb,
        users: [...latestDb.users, user],
        seq: { ...latestDb.seq, user: latestDb.seq.user + 1 },
      })

      const ttlMs = remember ? REMEMBER_TTL_MS : SESSION_TTL_MS
      const userPayload = publicUser(user)
      const token = signToken({
        userId: user.id,
        username: user.email,
        email: user.email,
        name: user.name,
        role: user.role,
        label: userPayload.label,
        exp: Date.now() + ttlMs,
      })
      return sendJson(
        res,
        201,
        { authenticated: true, user: userPayload },
        { 'set-cookie': makeCookieHeader(token, ttlMs / 1000, isHttpsRequest(req)) },
      ), true
    }

    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req)
      const rawUser = String(body.username || body.email || '').trim()
      const userKey = rawUser.toLowerCase()
      const pass = String(body.password || '')
      const remember = Boolean(body.remember)
      const ttlMs = remember ? REMEMBER_TTL_MS : SESSION_TTL_MS

      // 1. Check env-var admin account
      const hash = scryptSync(pass, PASSWORD_SALT, 32)
      const isAdminUser = rawUser === STAFF_USERNAME
      const isAdminPass = timingSafeEqual(hash, PASSWORD_HASH)
      if (isAdminUser && isAdminPass) {
        const token = signToken({
          userId: 'ADMIN',
          username: STAFF_USERNAME,
          email: STAFF_USERNAME,
          name: 'Admin',
          role: 'admin',
          label: 'Municipal Admin',
          exp: Date.now() + ttlMs,
        })
        return sendJson(
          res,
          200,
          {
            authenticated: true,
            user: {
              id: 'ADMIN',
              username: STAFF_USERNAME,
              email: STAFF_USERNAME,
              name: 'Admin',
              role: 'admin',
              label: 'Municipal Admin',
            },
          },
          { 'set-cookie': makeCookieHeader(token, ttlMs / 1000, isHttpsRequest(req)) },
        ), true
      }

      // 2. Check registered resident/staff accounts in shared DB
      const found = db.users.find((u) => u.email === userKey)
      if (found && verifyPassword(pass, found.passwordSalt, found.passwordHash)) {
        const userPayload = publicUser(found)
        const token = signToken({
          userId: found.id,
          username: found.email,
          email: found.email,
          name: found.name,
          role: found.role,
          label: userPayload.label,
          exp: Date.now() + ttlMs,
        })
        return sendJson(
          res,
          200,
          { authenticated: true, user: userPayload },
          { 'set-cookie': makeCookieHeader(token, ttlMs / 1000, isHttpsRequest(req)) },
        ), true
      }

      return sendJson(res, 401, { error: 'Invalid email/username or password' }), true
    }

    if (req.method === 'PATCH' && pathname === '/api/auth/profile') {
      const session = getSession(req)
      if (!session || !session.userId || session.role === 'demo') {
        return sendJson(res, 401, { error: 'Sign in with a personal account to update profile.' }), true
      }
      if (session.userId === 'ADMIN') {
        return sendJson(res, 400, { error: 'Admin password is set via STAFF_PASSWORD environment variable.' }), true
      }
      const user = db.users.find((u) => u.id === session.userId)
      if (!user) return sendJson(res, 404, { error: 'Account not found' }), true
      const body = await readJsonBody(req)
      const nextName =
        body.name !== undefined ? String(body.name).trim() : user.name
      if (nextName.length < 2) {
        return sendJson(res, 400, { error: 'Name must be at least 2 characters.' }), true
      }
      const updatedUser = { ...user, name: nextName }
      if (body.newPassword) {
        const nextPass = String(body.newPassword)
        if (nextPass.length < 6) {
          return sendJson(res, 400, { error: 'New password must be at least 6 characters.' }), true
        }
        if (!verifyPassword(String(body.currentPassword || ''), user.passwordSalt, user.passwordHash)) {
          return sendJson(res, 401, { error: 'Current password is incorrect.' }), true
        }
        const { salt, hash } = hashPassword(nextPass)
        updatedUser.passwordSalt = salt
        updatedUser.passwordHash = hash
      }
      saveDb({
        ...db,
        users: db.users.map((u) => (u.id === user.id ? updatedUser : u)),
      })
      const userPayload = publicUser(updatedUser)
      const token = signToken({
        userId: updatedUser.id,
        username: updatedUser.email,
        email: updatedUser.email,
        name: updatedUser.name,
        role: updatedUser.role,
        label: userPayload.label,
        exp: session.exp || Date.now() + SESSION_TTL_MS,
      })
      return sendJson(
        res,
        200,
        { authenticated: true, user: userPayload },
        { 'set-cookie': makeCookieHeader(token, Math.max(60, Math.round(((session.exp || Date.now() + SESSION_TTL_MS) - Date.now()) / 1000)), isHttpsRequest(req)) },
      ), true
    }

    if (req.method === 'GET' && pathname === '/api/resident/my-reports') {
      const session = getSession(req)
      if (!session || !session.userId) {
        return sendJson(res, 401, { error: 'Sign in required' }), true
      }
      const mine = db.reports
        .filter((r) => r.reporterUserId === session.userId)
        .map((r) => {
          const iss = db.issues.find((i) => i.reportIds.includes(r.id))
          return {
            id: r.id,
            title: r.title,
            category: r.category,
            address: r.address,
            createdAt: r.createdAt,
            issueId: iss?.id || null,
            status: iss?.status || 'open',
            department: iss?.department || '',
            slaDueAt: iss?.slaDueAt || null,
          }
        })
      return sendJson(res, 200, { reports: mine }), true
    }

    if (req.method === 'POST' && pathname === '/api/auth/demo') {
      const demoTtlSec = 2 * 3600
      const token = signToken({
        username: 'demo-staff',
        role: 'demo',
        label: 'Demo Staff (sample data)',
        exp: Date.now() + demoTtlSec * 1000,
      })
      return sendJson(
        res,
        200,
        {
          authenticated: true,
          user: {
            username: 'demo-staff',
            role: 'demo',
            label: 'Demo Staff (sample data)',
          },
        },
        { 'set-cookie': makeCookieHeader(token, demoTtlSec, isHttpsRequest(req)) },
      ), true
    }

    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      return sendJson(
        res,
        200,
        { authenticated: false },
        { 'set-cookie': makeCookieHeader('', 0, isHttpsRequest(req)) },
      ), true
    }

    /* ---- PROTECTED STAFF ENDPOINTS ---- */
    if (pathname.startsWith('/api/staff/')) {
      const session = getSession(req)
      if (!session) {
        return sendJson(res, 401, { error: 'Staff sign-in required' }), true
      }
      if (!['admin', 'staff', 'demo'].includes(session.role)) {
        return sendJson(res, 403, { error: 'Staff account required to access the staff desk.' }), true
      }
      const actor = session.name || session.username

      if (req.method === 'GET' && pathname === '/api/staff/state') {
        return sendJson(res, 200, {
          state: db,
          duplicatePairs: findDuplicatePairs(db),
        }), true
      }

      if (req.method === 'POST' && pathname === '/api/staff/merge') {
        const body = await readJsonBody(req)
        const target = db.issues.find((i) => i.id === body.targetId)
        const source = db.issues.find((i) => i.id === body.sourceId)
        if (!target || !source || target.id === source.id) {
          return sendJson(res, 400, { error: 'Invalid merge pair' }), true
        }
        const nowIso = new Date().toISOString()
        const combined = Array.from(new Set([...target.reportIds, ...source.reportIds]))
        const merged = recomputeIssue(
          {
            ...target,
            reportIds: combined,
            slaHours: Math.min(target.slaHours, source.slaHours),
            history: [
              ...target.history,
              { id: `EV-${db.seq.event}`, at: nowIso, actor, kind: 'merged', message: `Merged ${source.id} (${source.reportIds.join(', ')}) into ${target.id}. Reason: ${body.reason || 'Confirmed same issue'}. SLA anchored to earliest report.` },
            ],
          },
          reportsById,
        )
        const key = pairKey(target.id, source.id)
        const next = {
          ...db,
          issues: db.issues.filter((i) => i.id !== source.id).map((i) => (i.id === target.id ? merged : i)),
          dismissed: db.dismissed.filter((d) => d.key !== key),
          decisions: [{ id: `DEC-${db.seq.event}`, at: nowIso, kind: 'merge', actor, summary: `Merged ${source.id} (${source.reportIds.length} report${source.reportIds.length === 1 ? '' : 's'}) into ${target.id}`, targetIssueId: target.id }, ...db.decisions],
          seq: { ...db.seq, event: db.seq.event + 1 },
        }
        saveDb(next)
        return sendJson(res, 200, { state: next, duplicatePairs: findDuplicatePairs(next) }), true
      }

      if (req.method === 'POST' && pathname === '/api/staff/split') {
        const body = await readJsonBody(req)
        const src = db.issues.find((i) => i.id === body.issueId)
        const rep = db.reports.find((r) => r.id === body.reportId)
        if (!src || !rep || src.reportIds.length < 2 || !src.reportIds.includes(rep.id)) {
          return sendJson(res, 400, { error: 'Cannot split this report' }), true
        }
        const nowIso = new Date().toISOString()
        const newIssueId = `ISS-${db.seq.issue}`
        const rule = resolveRule(rep.category, db.rules)
        const reason = body.reason || 'Separate physical issue identified during review'
        const updatedSrc = recomputeIssue(
          {
            ...src,
            reportIds: src.reportIds.filter((id) => id !== rep.id),
            history: [
              ...src.history,
              { id: `EV-${db.seq.event}`, at: nowIso, actor, kind: 'split', message: `Split report ${rep.id} out into ${newIssueId}. Reason: ${reason}.` },
            ],
          },
          reportsById,
        )
        const newIssue = {
          id: newIssueId,
          title: rep.title,
          category: rep.category,
          department: rule.department,
          priority: rule.priority,
          status: 'open',
          assignee: rule.defaultCrew,
          ward: rep.ward,
          address: rep.address,
          location: rep.location,
          bucket: rep.bucket,
          reportIds: [rep.id],
          slaHours: rule.slaHours,
          openedAt: rep.createdAt,
          slaDueAt: computeSlaDueAt(rep.createdAt, rule.slaHours),
          history: [
            { id: `EV-${db.seq.event + 1}`, at: nowIso, actor, kind: 'split', message: `Created by splitting ${rep.id} from ${src.id}. Reason: ${reason}.` },
            { id: `EV-${db.seq.event + 2}`, at: nowIso, actor: 'Rule Engine', kind: 'routed', message: `Auto-routed to ${rule.department} (${rule.slaHours}h SLA).` },
          ],
        }
        const key = pairKey(src.id, newIssueId)
        const next = {
          ...db,
          issues: [newIssue, ...db.issues.map((i) => (i.id === src.id ? updatedSrc : i))],
          dismissed: [{ key, issueAId: src.id, issueBId: newIssueId, reason: `Split apart by ${actor}: ${reason}`, dismissedAt: nowIso, actor }, ...db.dismissed],
          decisions: [{ id: `DEC-${db.seq.event}`, at: nowIso, kind: 'split', actor, summary: `Split ${rep.id} out of ${src.id} → ${newIssueId}`, targetIssueId: newIssueId, reportId: rep.id }, ...db.decisions],
          seq: { ...db.seq, issue: db.seq.issue + 1, event: db.seq.event + 3 },
        }
        saveDb(next)
        return sendJson(res, 200, { createdIssueId: newIssueId, state: next, duplicatePairs: findDuplicatePairs(next) }), true
      }

      if (req.method === 'PATCH' && /^\/api\/staff\/issues\/[^/]+\/?$/.test(pathname)) {
        const match = pathname.match(/^\/api\/staff\/issues\/([^/]+)\/?$/)
        const id = decodeURIComponent(match?.[1] || '')
        const body = await readJsonBody(req)
        const latestDb = loadDb()
        const existing = latestDb.issues.find((i) => i.id === id)
        if (!existing) return sendJson(res, 404, { error: 'Issue not found' }), true
        const patch = body.patch || {}
        const nowIso = new Date().toISOString()
        const entries = [...existing.history]
        let ev = latestDb.seq.event
        const upd = { ...existing }

        if (patch.category && patch.category !== existing.category) {
          const rule = resolveRule(patch.category, latestDb.rules)
          upd.category = patch.category
          upd.department = patch.department || rule.department
          upd.assignee = patch.assignee || rule.defaultCrew
          upd.slaHours = rule.slaHours
          upd.slaDueAt = computeSlaDueAt(existing.openedAt, rule.slaHours)
          entries.push({ id: `EV-${ev++}`, at: nowIso, actor, kind: 'category', message: `Category changed to ${patch.category}. Re-routed to ${upd.department} (${rule.slaHours}h SLA).` })
        } else {
          if (patch.department && patch.department !== existing.department) {
            upd.department = patch.department
            entries.push({ id: `EV-${ev++}`, at: nowIso, actor, kind: 'assigned', message: `Department changed to ${patch.department}.` })
          }
          if (patch.assignee && patch.assignee !== existing.assignee) {
            upd.assignee = patch.assignee
            entries.push({ id: `EV-${ev++}`, at: nowIso, actor, kind: 'assigned', message: `Assigned to ${patch.assignee}.` })
          }
        }
        if (patch.priority && patch.priority !== existing.priority) {
          upd.priority = patch.priority
          entries.push({ id: `EV-${ev++}`, at: nowIso, actor, kind: 'sla_updated', message: `Priority updated to ${patch.priority}.` })
        }
        if (patch.status && patch.status !== existing.status) {
          upd.status = patch.status
          upd.resolvedAt = patch.status === 'resolved' || patch.status === 'closed' ? nowIso : undefined
          entries.push({ id: `EV-${ev++}`, at: nowIso, actor, kind: 'status', message: `Status changed to ${patch.status.replace('_', ' ')}.` })
        }
        if (body.note && String(body.note).trim()) {
          entries.push({ id: `EV-${ev++}`, at: nowIso, actor, kind: 'note', message: String(body.note).trim() })
        }
        upd.history = entries
        const next = { ...latestDb, issues: latestDb.issues.map((i) => (i.id === id ? upd : i)), seq: { ...latestDb.seq, event: ev } }
        saveDb(next)
        return sendJson(res, 200, { state: next, duplicatePairs: findDuplicatePairs(next) }), true
      }

      if (req.method === 'POST' && pathname === '/api/staff/dismiss') {
        const body = await readJsonBody(req)
        const key = pairKey(body.aId, body.bId)
        if (db.dismissed.some((d) => d.key === key)) {
          return sendJson(res, 200, { state: db, duplicatePairs: findDuplicatePairs(db) }), true
        }
        const nowIso = new Date().toISOString()
        const reason = body.reason || 'Confirmed distinct issues'
        const next = {
          ...db,
          dismissed: [{ key, issueAId: body.aId, issueBId: body.bId, reason, dismissedAt: nowIso, actor }, ...db.dismissed],
          decisions: [{ id: `DEC-${db.seq.event}`, at: nowIso, kind: 'dismiss', actor, summary: `Marked ${body.aId} & ${body.bId} as separate issues`, targetIssueId: body.aId }, ...db.decisions],
          seq: { ...db.seq, event: db.seq.event + 1 },
        }
        saveDb(next)
        return sendJson(res, 200, { state: next, duplicatePairs: findDuplicatePairs(next) }), true
      }

      if (req.method === 'POST' && pathname === '/api/staff/restore') {
        const body = await readJsonBody(req)
        const next = { ...db, dismissed: db.dismissed.filter((d) => d.key !== body.key) }
        saveDb(next)
        return sendJson(res, 200, { state: next, duplicatePairs: findDuplicatePairs(next) }), true
      }

      if (req.method === 'PATCH' && pathname.startsWith('/api/staff/rules/')) {
        const cat = decodeURIComponent(pathname.split('/').pop() || '')
        const patch = await readJsonBody(req)
        const next = {
          ...db,
          rules: db.rules.map((r) => (r.category === cat ? { ...r, ...patch, category: r.category } : r)),
        }
        saveDb(next)
        return sendJson(res, 200, { state: next, duplicatePairs: findDuplicatePairs(next) }), true
      }

      if (req.method === 'POST' && pathname === '/api/staff/rules/reapply') {
        const nowIso = new Date().toISOString()
        let ev = db.seq.event
        const issues = db.issues.map((iss) => {
          if (iss.status === 'resolved' || iss.status === 'closed') return iss
          const rule = resolveRule(iss.category, db.rules)
          return {
            ...iss,
            department: rule.department,
            assignee: rule.defaultCrew,
            priority: rule.priority,
            slaHours: rule.slaHours,
            slaDueAt: computeSlaDueAt(iss.openedAt, rule.slaHours),
            history: [...iss.history, { id: `EV-${ev++}`, at: nowIso, actor, kind: 'sla_updated', message: `Re-applied rule: ${rule.department}, ${rule.slaHours}h SLA, ${rule.priority} priority.` }],
          }
        })
        const next = { ...db, issues, seq: { ...db.seq, event: ev } }
        saveDb(next)
        return sendJson(res, 200, { state: next, duplicatePairs: findDuplicatePairs(next) }), true
      }

      if (req.method === 'POST' && /^\/api\/staff\/issues\/[^/]+\/verify$/.test(pathname)) {
        const parts = pathname.split('/')
        const id = decodeURIComponent(parts[4] || '')
        const existing = db.issues.find((i) => i.id === id)
        if (!existing) return sendJson(res, 404, { error: 'Issue not found' }), true
        const body = await readJsonBody(req)
        const nextVerified =
          typeof body.verified === 'boolean' ? body.verified : !existing.verified
        const nextAdvice =
          body.drivingAdvice !== undefined
            ? String(body.drivingAdvice).trim()
            : existing.drivingAdvice || defaultDrivingAdvice(existing.category)
        const nowIso = new Date().toISOString()
        const updated = {
          ...existing,
          verified: nextVerified,
          verifiedAt: nextVerified ? nowIso : undefined,
          verifiedBy: nextVerified ? actor : undefined,
          drivingAdvice: nextAdvice,
          history: [
            ...existing.history,
            {
              id: `EV-${db.seq.event}`,
              at: nowIso,
              actor,
              kind: 'note',
              message: nextVerified
                ? `Verified by corporation — published to public Road Safety Map & Chrome Extension. Advice: "${nextAdvice}"`
                : 'Removed from public Road Safety Map & Chrome Extension.',
            },
          ],
        }
        const next = {
          ...db,
          issues: db.issues.map((i) => (i.id === id ? updated : i)),
          seq: { ...db.seq, event: db.seq.event + 1 },
        }
        saveDb(next)
        return sendJson(res, 200, { state: next, duplicatePairs: findDuplicatePairs(next) }), true
      }

      if (req.method === 'POST' && pathname === '/api/staff/issues/purge-resolved') {
        if (session.role === 'demo') {
          return sendJson(res, 403, { error: 'Demo accounts cannot remove resolved issues.' }), true
        }
        const latestDb = loadDb()
        const removable = latestDb.issues.filter(
          (i) => i.status === 'resolved' || i.status === 'closed',
        )
        const removedIssueIds = new Set(removable.map((i) => i.id))
        const remainingIssues = latestDb.issues.filter(
          (i) => !removedIssueIds.has(i.id),
        )
        const stillReferencedReports = new Set(
          remainingIssues.flatMap((i) => i.reportIds),
        )
        const removedReportIds = new Set(
          removable
            .flatMap((i) => i.reportIds)
            .filter((rid) => !stillReferencedReports.has(rid)),
        )
        const next = {
          ...latestDb,
          issues: remainingIssues,
          reports: latestDb.reports.filter((r) => !removedReportIds.has(r.id)),
          dismissed: latestDb.dismissed.filter(
            (d) =>
              !removedIssueIds.has(d.issueAId) &&
              !removedIssueIds.has(d.issueBId),
          ),
          decisions: latestDb.decisions.filter(
            (dec) => !removedIssueIds.has(dec.targetIssueId),
          ),
        }
        saveDb(next)
        return sendJson(res, 200, {
          removedIssues: removedIssueIds.size,
          removedReports: removedReportIds.size,
          state: next,
          duplicatePairs: findDuplicatePairs(next),
        }), true
      }

      if (req.method === 'DELETE' && /^\/api\/staff\/issues\/[^/]+\/?$/.test(pathname)) {
        if (session.role === 'demo') {
          return sendJson(res, 403, { error: 'Demo accounts cannot delete issues.' }), true
        }
        const match = pathname.match(/^\/api\/staff\/issues\/([^/]+)\/?$/)
        const id = decodeURIComponent(match?.[1] || '')
        const latestDb = loadDb()
        const target = latestDb.issues.find((i) => i.id === id)
        if (!target) return sendJson(res, 404, { error: 'Issue not found' }), true
        if (target.status !== 'resolved' && target.status !== 'closed') {
          return sendJson(res, 400, { error: 'Only resolved or closed issues can be removed.' }), true
        }
        const remainingIssues = latestDb.issues.filter((i) => i.id !== id)
        const stillReferencedReports = new Set(
          remainingIssues.flatMap((i) => i.reportIds),
        )
        const dropReports = new Set(
          target.reportIds.filter((rid) => !stillReferencedReports.has(rid)),
        )
        const next = {
          ...latestDb,
          issues: remainingIssues,
          reports: latestDb.reports.filter((r) => !dropReports.has(r.id)),
          dismissed: latestDb.dismissed.filter(
            (d) => d.issueAId !== id && d.issueBId !== id,
          ),
          decisions: latestDb.decisions.filter(
            (dec) => dec.targetIssueId !== id,
          ),
        }
        saveDb(next)
        return sendJson(res, 200, {
          removedId: id,
          removedReports: dropReports.size,
          state: next,
          duplicatePairs: findDuplicatePairs(next),
        }), true
      }

      if (req.method === 'GET' && pathname === '/api/staff/users') {
        if (session.role !== 'admin') {
          return sendJson(res, 403, { error: 'Only admin can manage user accounts.' }), true
        }
        const latestDb = loadDb()
        const users = (latestDb.users || []).map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          createdAt: u.createdAt,
        }))
        return sendJson(res, 200, { users }), true
      }

      if (req.method === 'POST' && /^\/api\/staff\/users\/[^/]+\/reset-password\/?$/.test(pathname)) {
        if (session.role !== 'admin') {
          return sendJson(res, 403, { error: 'Only admin can reset user passwords.' }), true
        }
        const match = pathname.match(/^\/api\/staff\/users\/([^/]+)\/reset-password\/?$/)
        const userId = decodeURIComponent(match?.[1] || '')
        const body = await readJsonBody(req)
        const newPassword = String(body.newPassword || '')
        if (newPassword.length < 6) {
          return sendJson(res, 400, { error: 'New password must be at least 6 characters.' }), true
        }
        const latestDb = loadDb()
        const found = (latestDb.users || []).find((u) => u.id === userId)
        if (!found) return sendJson(res, 404, { error: 'User account not found.' }), true
        const { salt, hash } = hashPassword(newPassword)
        const updatedUser = { ...found, passwordSalt: salt, passwordHash: hash }
        const next = {
          ...latestDb,
          users: latestDb.users.map((u) => (u.id === userId ? updatedUser : u)),
        }
        saveDb(next)
        return sendJson(res, 200, {
          ok: true,
          user: { id: updatedUser.id, name: updatedUser.name, email: updatedUser.email, role: updatedUser.role, createdAt: updatedUser.createdAt },
        }), true
      }

      if (req.method === 'DELETE' && /^\/api\/staff\/users\/[^/]+\/?$/.test(pathname)) {
        if (session.role !== 'admin') {
          return sendJson(res, 403, { error: 'Only admin can delete user accounts.' }), true
        }
        const match = pathname.match(/^\/api\/staff\/users\/([^/]+)\/?$/)
        const userId = decodeURIComponent(match?.[1] || '')
        const latestDb = loadDb()
        const found = (latestDb.users || []).find((u) => u.id === userId)
        if (!found) return sendJson(res, 404, { error: 'User account not found.' }), true
        const next = {
          ...latestDb,
          users: latestDb.users.filter((u) => u.id !== userId),
        }
        saveDb(next)
        return sendJson(res, 200, { ok: true, removedId: userId }), true
      }

      if (req.method === 'POST' && pathname === '/api/staff/reset') {
        if (session.role !== 'admin') {
          return sendJson(res, 403, { error: 'Only full admin staff can restore sample data.' }), true
        }
        const fresh = createSeedState()
        fresh.users = db.users || []
        fresh.seq.user = db.seq?.user || fresh.users.length + 1
        saveDb(fresh)
        return sendJson(res, 200, { state: fresh, duplicatePairs: findDuplicatePairs(fresh) }), true
      }
    }

    return sendJson(res, 404, { error: 'Not found' }), true
  } catch (err) {
    console.error('API error:', err)
    return sendJson(res, 500, { error: err.message || 'Server error' }), true
  }
}
