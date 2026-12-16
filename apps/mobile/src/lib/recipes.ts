import type { RecipeIngredient } from '@/api/types'
import { formatIngredient, scaleAmount, type IngredientUnit } from './ingredients'
import type { Connection } from './connection'

/** The quantity of an ingredient at a scale, for example "1 1/2 cup". */
export function scaledQuantity(ing: Pick<RecipeIngredient, 'amount' | 'unit' | 'quantity'>, scale: number): string {
  if (ing.amount == null || ing.unit == null) return ing.quantity ?? ''
  const scaled = scaleAmount(ing.amount, ing.unit as IngredientUnit, scale)
  return formatIngredient(scaled.amount, scaled.unit)
}

/** Ingredients in their sections, in order. */
export function sections(ingredients: RecipeIngredient[]): { title: string | null; items: RecipeIngredient[] }[] {
  const out: { title: string | null; items: RecipeIngredient[] }[] = []
  for (const ing of ingredients) {
    const title = ing.section || null
    const last = out[out.length - 1]
    if (last && last.title === title) last.items.push(ing)
    else out.push({ title, items: [ing] })
  }
  return out
}

export function steps(instructions: string | null): string[] {
  return (instructions ?? '')
    .split('\n')
    .map((s) => s.trim().replace(/^(\d+[.)]|[-*•])\s+/, ''))
    .filter(Boolean)
}

export function totalTime(r: { prepTime: number | null; cookTime: number | null }): number {
  return (r.prepTime ?? 0) + (r.cookTime ?? 0)
}

/**
 * The image source for a recipe image. The value is an upload key or an
 * external URL. An upload needs the device token when the server has a password.
 */
export function imageSource(connection: Connection | null, keyOrUrl: string | null | undefined): { uri: string; headers?: Record<string, string> } | null {
  if (!keyOrUrl) return null
  if (/^(https?|data|blob|file):/.test(keyOrUrl)) return { uri: keyOrUrl }
  if (connection?.mode !== 'server') return null
  const headers = connection.token ? { Authorization: `Bearer ${connection.token}` } : undefined
  // An address on the server, for example /api/uploads/recipes/1.png.
  if (keyOrUrl.startsWith('/')) return { uri: `${connection.server}${keyOrUrl}`, headers }
  return { uri: `${connection.server}/api/uploads/${keyOrUrl}`, headers }
}
