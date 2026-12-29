import type { IssueCategory, IssueStatus } from './types'

export type HazardSeverity = 'avoid' | 'caution'

export interface PublicHazard {
  id: string
  title: string
  category: IssueCategory
  address: string
  ward: string
  location: { lat: number; lng: number }
  status: IssueStatus
  department: string
  reportCount: number
  verifiedAt: string
  drivingAdvice: string
  rainRisk: boolean
  nightRisk: boolean
  baseSeverity: HazardSeverity
  googleMapsUrl: string
}

export interface HazardsFeedResponse {
  updatedAt: string
  totalVerifiedActive: number
  resolvedCount: number
  hazards: PublicHazard[]
}

export function defaultDrivingAdvice(category: IssueCategory): string {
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

export function computeEffectiveSeverity(
  hazard: Pick<PublicHazard, 'baseSeverity' | 'rainRisk' | 'nightRisk'>,
  opts: { rainy: boolean; night: boolean },
): HazardSeverity {
  if (opts.rainy && hazard.rainRisk) return 'avoid'
  if (opts.night && hazard.nightRisk) return 'caution'
  return hazard.baseSeverity
}

export function getConditionLabel(
  hazard: Pick<PublicHazard, 'category' | 'rainRisk' | 'nightRisk'>,
  opts: { rainy: boolean; night: boolean },
): string {
  if (opts.rainy && hazard.rainRisk) {
    return 'Avoid in rain'
  }
  if (opts.night && hazard.nightRisk) {
    return 'No lights — caution at night'
  }
  if (hazard.category === 'pothole' || hazard.category === 'water') {
    return 'Road hazard'
  }
  if (hazard.category === 'streetlight') {
    return 'Low visibility'
  }
  return 'Caution'
}
