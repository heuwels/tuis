import { describe, expect, it } from 'vitest'
import { imageSource, scaledQuantity, sections, steps } from '@/lib/recipes'
import { parseItem } from '@/lib/shopping'

describe('parseItem', () => {
  it.each([
    ['milk', { name: 'milk', quantity: null }],
    ['2 milk', { name: 'milk', quantity: '2' }],
    ['milk x2', { name: 'milk', quantity: '2' }],
    ['500g mince', { name: 'mince', quantity: '500g' }],
    ['mince 500g', { name: 'mince', quantity: '500g' }],
    ['  coffee   beans ', { name: 'coffee beans', quantity: null }],
    ['7up', { name: '7up', quantity: null }],
  ])('%s', (input, expected) => {
    expect(parseItem(input)).toEqual(expected)
  })
})

describe('recipe helpers', () => {
  it('scales and converts units', () => {
    expect(scaledQuantity({ amount: 500, unit: 'g', quantity: null }, 2)).toBe('1kg')
    expect(scaledQuantity({ amount: 1, unit: 'cup', quantity: null }, 1.5)).toBe('1 1/2 cup')
    expect(scaledQuantity({ amount: null, unit: null, quantity: 'a pinch' }, 2)).toBe('a pinch')
  })

  it('splits the method into steps', () => {
    expect(steps('1. Chop.\n\n2) Fry.\n- Serve.')).toEqual(['Chop.', 'Fry.', 'Serve.'])
    expect(steps(null)).toEqual([])
  })

  it('groups ingredients by section', () => {
    const ing = (id: number, section: string | null) => ({ id, recipeId: 1, name: `i${id}`, quantity: null, amount: null, unit: null, section, sortOrder: id })
    expect(sections([ing(1, null), ing(2, 'Sauce'), ing(3, 'Sauce')]).map((s) => [s.title, s.items.length])).toEqual([
      [null, 1],
      ['Sauce', 2],
    ])
  })

  it('adds the server and the token to an upload key', () => {
    expect(imageSource({ mode: 'server', server: 'https://t.example', token: 'tuis_x' }, 'recipes/1.jpg')).toEqual({
      uri: 'https://t.example/api/uploads/recipes/1.jpg',
      headers: { Authorization: 'Bearer tuis_x' },
    })
    expect(imageSource({ mode: 'demo' }, 'https://img.example/a.jpg')).toEqual({ uri: 'https://img.example/a.jpg' })
    expect(imageSource({ mode: 'demo' }, 'recipes/1.jpg')).toBeNull()
  })
})
