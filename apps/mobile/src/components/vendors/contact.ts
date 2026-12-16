// Pure helpers for vendors. They do not load React Native, so the unit tests can use them.

export const VENDOR_CATEGORIES = ['Plumber', 'Electrician', 'HVAC', 'Appliance Repair', 'Landscaping', 'Cleaning', 'General', 'Other'] as const

/** A tel: link. It keeps the digits and a leading plus sign. */
export function telUrl(phone: string): string {
  const trimmed = phone.trim()
  return `tel:${trimmed.startsWith('+') ? '+' : ''}${trimmed.replace(/[^\d]/g, '')}`
}

export function mailUrl(email: string): string {
  return `mailto:${email.trim()}`
}

/** A web address with a scheme. "example.com" becomes "https://example.com". */
export function webUrl(website: string): string {
  const v = website.trim()
  return /^[a-z][a-z\d+.-]*:\/\//i.test(v) ? v : `https://${v}`
}

/** The host of a web address, for display: "https://www.example.com/a" gives "example.com". */
export function webHost(website: string): string {
  const match = /^(?:[a-z][a-z\d+.-]*:\/\/)?([^/?#]+)/i.exec(website.trim())
  return (match?.[1] ?? website).replace(/^www\./i, '')
}

/** The amount in a free-text cost, as the web app reads it: "$120.50" gives 120.5. */
export function parseCost(cost: string | null | undefined): number {
  if (!cost) return 0
  const amount = parseFloat(cost.replace(/[^0-9.]/g, ''))
  return Number.isFinite(amount) ? amount : 0
}

export function totalCost(items: { cost: string | null }[]): number {
  return items.reduce((sum, item) => sum + parseCost(item.cost), 0)
}
