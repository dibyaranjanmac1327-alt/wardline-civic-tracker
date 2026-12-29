import { describe, expect, it } from 'vitest'
import {
  computeWeightedScore,
  distanceMeters,
  findDuplicateCandidatesForDraft,
  findDuplicatePairs,
  neighborBuckets,
  pairKey,
  scoreMatch,
  textSimilarity,
  toBucket,
} from './duplicates'
import {
  formatAccuracy,
  latLngToWorldPx,
  resolveWardForLocation,
  worldPxToLatLng,
} from './geolocation'
import { googleDirectionsUrl, googleEmbedUrl } from './googleMaps'
import { computeEffectiveSeverity, getConditionLabel } from './hazards'
import { DEFAULT_RULES, computeSlaDueAt, getSlaSnapshot, resolveRule } from './routing'
import { WARDS, createSeedState } from './seed'
import {
  applyDismissPair,
  applyMergeIssues,
  applySplitReport,
  applySubmitReport,
} from './store'

describe('location bucketing & distance', () => {
  it('assigns deterministic bucket keys and includes boundary neighbors', () => {
    const p1 = { lat: 20.2984, lng: 85.8258 }
    const b1 = toBucket(p1.lat, p1.lng)
    expect(b1).toMatch(/^BKT-\d+-\d+$/)

    const neighbors = neighborBuckets(p1.lat, p1.lng)
    expect(neighbors.size).toBe(9)
    expect(neighbors.has(b1)).toBe(true)

    // Point ~25m away should be in same or neighbor bucket
    const p2 = { lat: 20.2986, lng: 85.8259 }
    expect(neighbors.has(toBucket(p2.lat, p2.lng))).toBe(true)
    expect(distanceMeters(p1, p2)).toBeGreaterThan(10)
    expect(distanceMeters(p1, p2)).toBeLessThan(60)
  })
})

describe('text similarity & duplicate scoring', () => {
  it('recognizes civic synonyms like pit/pothole and lamp/streetlight', () => {
    const sim1 = textSimilarity(
      'Deep pit on Janpath road',
      'Huge pothole along Janpath street',
    )
    expect(sim1.score).toBeGreaterThan(0.5)
    expect(sim1.matchedTerms).toContain('pothole')
    expect(sim1.matchedTerms).toContain('road')

    const sim2 = textSimilarity(
      'Streetlight pole dark near park',
      'Broken lamp pole unlit near park',
    )
    expect(sim2.score).toBeGreaterThan(0.45)
    expect(sim2.matchedTerms).toContain('streetlight')
  })

  it('computes the documented home-page example as 63% using the shared formula', () => {
    const score = computeWeightedScore(0.92, 0.37, true, 28)
    expect(Math.round(score * 100)).toBe(63)
  })

  it('scores nearby matching reports high and far reports zero', () => {
    const close = scoreMatch(
      {
        text: 'Deep pothole near Metro Gate 2',
        location: { lat: 20.2984, lng: 85.8258 },
        category: 'pothole',
      },
      {
        text: 'Large pothole outside Metro Gate 2',
        location: { lat: 20.2985, lng: 85.8259 },
        category: 'pothole',
        bucket: toBucket(20.2985, 85.8259),
      },
    )
    expect(close.total).toBeGreaterThan(0.75)

    const far = scoreMatch(
      {
        text: 'Deep pothole near Metro Gate 2',
        location: { lat: 20.2984, lng: 85.8258 },
        category: 'pothole',
      },
      {
        text: 'Deep pothole near Metro Gate 2',
        location: { lat: 20.32, lng: 85.86 },
        category: 'pothole',
        bucket: toBucket(20.32, 85.86),
      },
    )
    expect(far.total).toBe(0)
  })
})

describe('routing & SLA calculations', () => {
  it('routes categories using configurable rules', () => {
    const water = resolveRule('water', DEFAULT_RULES)
    expect(water.department).toBe('Water Supply Board')
    expect(water.slaHours).toBe(8)
    expect(water.priority).toBe('critical')
  })

  it('detects ok, warning, overdue, and resolved SLA states', () => {
    const now = Date.parse('2026-06-01T12:00:00Z')
    const openedAt = '2026-06-01T00:00:00Z'

    expect(
      getSlaSnapshot(
        {
          status: 'open',
          openedAt,
          slaDueAt: computeSlaDueAt(openedAt, 24),
        },
        now,
      ).state,
    ).toBe('ok')

    expect(
      getSlaSnapshot(
        {
          status: 'open',
          openedAt,
          slaDueAt: computeSlaDueAt(openedAt, 14),
        },
        now,
      ).state,
    ).toBe('warning')

    expect(
      getSlaSnapshot(
        {
          status: 'open',
          openedAt,
          slaDueAt: computeSlaDueAt(openedAt, 10),
        },
        now,
      ).label,
    ).toBe('2h overdue')

    expect(
      getSlaSnapshot(
        {
          status: 'open',
          openedAt,
          slaDueAt: computeSlaDueAt(openedAt, 17),
        },
        now,
      ).shortLabel,
    ).toBe('5h left')

    expect(
      getSlaSnapshot(
        {
          status: 'open',
          openedAt,
          slaDueAt: computeSlaDueAt(openedAt, 9.5),
        },
        now,
      ).shortLabel,
    ).toBe('2h 30m overdue')

    expect(
      getSlaSnapshot(
        {
          status: 'resolved',
          openedAt,
          slaDueAt: computeSlaDueAt(openedAt, 24),
          resolvedAt: '2026-06-01T10:00:00Z',
        },
        now,
      ).label,
    ).toBe('Resolved within SLA')
  })
})

describe('seed data, merge, split & dismissal invariants', () => {
  it('does not flag different-landmark low-text-overlap issues like ISS-101 and ISS-102 as duplicates', () => {
    const state = createSeedState()
    const pairs = findDuplicatePairs(state.issues, state.reports, new Set())
    expect(pairs.some((p) => p.key === pairKey('ISS-101', 'ISS-102'))).toBe(false)
    // True duplicates sharing landmarks & descriptions should still match
    const top = pairs[0]
    expect(top).toBeTruthy()
    expect(top.score.text).toBeGreaterThanOrEqual(0.25)
  })

  it('surfaces duplicate pairs from seed state and respects dismissals', () => {
    const state = createSeedState()
    const pairs = findDuplicatePairs(state.issues, state.reports, new Set())
    expect(pairs.length).toBeGreaterThanOrEqual(2)

    const top = pairs[0]
    const afterDismiss = applyDismissPair(
      state,
      top.issueA.id,
      top.issueB.id,
      'Different physical spots',
    )
    const dismissedKeys = new Set(afterDismiss.dismissed.map((d) => d.key))
    const nextPairs = findDuplicatePairs(
      afterDismiss.issues,
      afterDismiss.reports,
      dismissedKeys,
    )
    expect(nextPairs.some((p) => p.key === pairKey(top.issueA.id, top.issueB.id))).toBe(false)
  })

  it('keeps immutable reports and anchors SLA to earliest report on merge and split', () => {
    const state = createSeedState()
    const issA = state.issues.find((i) => i.id === 'ISS-101')!
    const issB = state.issues.find((i) => i.id === 'ISS-102')!
    const earliestBefore =
      new Date(issA.openedAt).getTime() < new Date(issB.openedAt).getTime()
        ? issA.openedAt
        : issB.openedAt

    const mergedState = applyMergeIssues(state, 'ISS-101', 'ISS-102')
    expect(mergedState.reports.length).toBe(state.reports.length)
    const merged = mergedState.issues.find((i) => i.id === 'ISS-101')!
    expect(merged.reportIds).toContain('RPT-1004')
    expect(merged.openedAt).toBe(earliestBefore)

    // Now split RPT-1004 back out into its own issue
    const splitRes = applySplitReport(mergedState, 'ISS-101', 'RPT-1004')
    expect(splitRes.createdIssueId).toBeTruthy()
    expect(splitRes.state.reports.length).toBe(state.reports.length)
    const sourceAfterSplit = splitRes.state.issues.find((i) => i.id === 'ISS-101')!
    const newIssue = splitRes.state.issues.find(
      (i) => i.id === splitRes.createdIssueId,
    )!
    expect(sourceAfterSplit.reportIds).not.toContain('RPT-1004')
    expect(newIssue.reportIds).toEqual(['RPT-1004'])
    expect(newIssue.history.some((h) => h.kind === 'split')).toBe(true)
    expect(sourceAfterSplit.history.some((h) => h.kind === 'split')).toBe(true)
  })

  it('finds live draft duplicates and allows attaching without losing reports', () => {
    const state = createSeedState()
    const cands = findDuplicateCandidatesForDraft(
      {
        title: 'Big pothole at Metro Gate 2 crossing',
        description: 'Muddy crater near zebra crossing on Janpath road',
        category: 'pothole',
        location: { lat: 20.29842, lng: 85.82582 },
      },
      state.issues,
      state.reports,
    )
    expect(cands.length).toBeGreaterThan(0)
    expect(cands[0].issue.id).toBe('ISS-101')

    const res = applySubmitReport(
      state,
      {
        title: 'Big pothole at Metro Gate 2 crossing',
        description: 'Muddy crater near zebra crossing on Janpath road',
        category: 'pothole',
        photoUrl: 'data:image/svg+xml;utf8,<svg/>',
        location: { lat: 20.29842, lng: 85.82582 },
        address: 'Janpath Road, Metro Gate 2',
        ward: 'W-04',
        reporterName: 'Test Resident',
        reporterContact: 'test@example.in',
      },
      'ISS-101',
    )
    expect(res.state.reports.length).toBe(state.reports.length + 1)
    expect(res.issue.reportIds).toContain(res.report.id)
  })
})

describe('real-time geolocation helpers', () => {
  it('round-trips Web Mercator tile projection accurately', () => {
    const loc = { lat: 20.2984, lng: 85.8258 }
    const world = latLngToWorldPx(loc, 16)
    const back = worldPxToLatLng(world.x, world.y, 16)
    expect(back.lat).toBeCloseTo(loc.lat, 4)
    expect(back.lng).toBeCloseTo(loc.lng, 4)
  })

  it('classifies nearby coords into demo wards and distant coords as LIVE-GPS', () => {
    const local = resolveWardForLocation({ lat: 20.2984, lng: 85.8258 }, WARDS)
    expect(local.isExternal).toBe(false)
    expect(local.wardId).toBe('W-04')

    const distant = resolveWardForLocation({ lat: 28.6139, lng: 77.209 }, WARDS)
    expect(distant.isExternal).toBe(true)
    expect(distant.wardId).toBe('LIVE-GPS')
    expect(formatAccuracy(18)).toBe('±18 m')
    expect(formatAccuracy(1500)).toBe('±1.5 km')
  })

  it('builds valid Google Maps embed and directions URLs', () => {
    expect(googleEmbedUrl(20.2984, 85.8258, 16, 'roadmap')).toContain(
      'maps.google.com/maps?q=20.2984,85.8258&z=16&t=m&output=embed',
    )
    expect(googleEmbedUrl(20.2984, 85.8258, 16, 'satellite')).toContain('&t=k&')
    expect(googleDirectionsUrl(20.2984, 85.8258)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=20.2984,85.8258',
    )
  })
})

describe('verified road safety hazard severity', () => {
  it('bumps potholes to avoid in rain and highlights unlit roads at night', () => {
    const pothole = { category: 'pothole' as const, baseSeverity: 'caution' as const, rainRisk: true, nightRisk: true }
    expect(computeEffectiveSeverity(pothole, { rainy: false, night: false })).toBe('caution')
    expect(computeEffectiveSeverity(pothole, { rainy: true, night: false })).toBe('avoid')
    expect(getConditionLabel(pothole, { rainy: true, night: false })).toBe('Avoid in rain')

    const light = { category: 'streetlight' as const, baseSeverity: 'caution' as const, rainRisk: false, nightRisk: true }
    expect(getConditionLabel(light, { rainy: false, night: true })).toBe('No lights — caution at night')
  })
})
