// Read a quantity from a typed shopping item, as the web app does:
// "2 milk", "milk x2", "500g mince" or "mince 500g".

const QTY = String.raw`\d+(?:[.,]\d+)?\s*(?:g|kg|ml|mL|l|L|pk|pack|packs|dozen|bunch|bunches|tins?|cans?|bottles?|x)?`

export function parseItem(input: string): { name: string; quantity: string | null } {
  const text = input.trim().replace(/\s+/g, ' ')
  let m = new RegExp(String.raw`^(.+?)\s+x\s*(\d+)$`, 'i').exec(text)
  if (m) return { name: m[1], quantity: m[2] }
  m = new RegExp(String.raw`^(${QTY})\s+(.+)$`, 'i').exec(text)
  if (m && /\d/.test(m[1])) return { name: m[2], quantity: m[1].replace(/\s*x$/i, '').trim() }
  m = new RegExp(String.raw`^(.+?)\s+(${QTY})$`, 'i').exec(text)
  if (m && /\d/.test(m[2]) && !/x$/i.test(m[2])) return { name: m[1], quantity: m[2].trim() }
  return { name: text, quantity: null }
}

export const LIST_COLORS = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316']
