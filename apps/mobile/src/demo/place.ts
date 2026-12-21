import { ApiError } from '@/api/http'
import type { DemoDb } from './server'

interface SiteLike {
  id: number
  householdId: number
  features: { key: string }[]
}

/** The same checks as parsePlace() on the server. A body with no place gives nothing, so the place stays. */
export function demoPlace(core: DemoDb, body: { siteId?: number | null; featureKey?: string | null } | undefined, hid: number | null): { siteId?: number | null; featureKey?: string | null } {
  if (body?.siteId === undefined && body?.featureKey === undefined) return {}
  const siteId = body.siteId ?? null
  const featureKey = body.featureKey ?? null
  if (siteId === null) {
    if (featureKey !== null) throw new ApiError(400, 'featureKey needs a siteId')
    return { siteId, featureKey }
  }
  const sites = (core.areas.site as { sites: SiteLike[] } | undefined)?.sites ?? []
  const site = sites.find((s) => s.id === siteId && (hid === null || s.householdId === hid))
  if (!site) throw new ApiError(400, `Site ${siteId} not found`)
  if (featureKey !== null && !site.features.some((f) => f.key === featureKey)) throw new ApiError(400, `"${featureKey}" is not in site ${siteId}`)
  return { siteId, featureKey }
}
