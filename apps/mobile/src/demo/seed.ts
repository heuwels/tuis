// Sample data for the demo. The dates are relative to today, so the demo
// always has late chores, chores for today and a planned week of meals.
import type { RecipeIngredient, Task } from '@/api/types'
import { addDays, todayIso } from '@/lib/dates'
import { AREA_MODULES } from './areas'
import type { DemoDb } from './server'

export function seed(): DemoDb {
  const today = todayIso()
  const d = (days: number) => addDays(today, days)
  const stamp = new Date().toISOString()

  const users = [
    { id: 1, name: 'Sam', color: '#3b82f6', createdAt: stamp },
    { id: 2, name: 'Alex', color: '#ec4899', createdAt: stamp },
  ]
  const households = [{ id: 1, name: 'Our home', createdAt: stamp }]
  const members = [
    { householdId: 1, userId: 1, role: 'owner' },
    { householdId: 1, userId: 2, role: 'member' },
  ]

  let taskId = 0
  const task = (name: string, area: string, frequency: string, nextDue: string | null, last: string | null, notes: string | null = null, assignedTo: number | null = null): Task => ({
    id: ++taskId,
    name,
    area,
    frequency,
    assignedDay: null,
    season: null,
    notes,
    extendedNotes: null,
    assignedTo,
    applianceId: null,
    householdId: 1,
    lastCompleted: last,
    nextDue,
    createdAt: stamp,
    updatedAt: stamp,
  })
  const tasks: Task[] = [
    task('Wipe benches', 'Kitchen', 'Daily', d(1), d(0), 'After dinner'),
    task('Unload dishwasher', 'Kitchen', 'Daily', d(1), d(0)),
    task('Clean the shower', 'Bathroom', 'Weekly', d(-2), d(-9), 'Use the spray under the sink', 1),
    task('Water the herbs', 'Garden', 'Twice-weekly', d(-1), d(-4), null, 2),
    task('Vacuum the lounge', 'Lounge', 'Weekly', d(0), d(-7), null, 1),
    task('Take the bins out', 'Exterior', 'Weekly', d(0), d(-7), 'Recycling on even weeks', 2),
    task('Wash bed sheets', 'Bedrooms', 'Fortnightly', d(2), d(-12), 'Hot wash, dry on the line'),
    task('Mow the lawn', 'Garden', 'Fortnightly', d(4), d(-10), 'Check the fuel first', 1),
    task('Clean the oven', 'Kitchen', 'Monthly', d(9), d(-21)),
    task('Clean the gutters', 'Exterior', 'Quarterly', d(40), d(-50), 'Use the long ladder'),
    task('Replace smoke alarm batteries', 'Whole house', 'Annual', d(120), d(-245)),
    task('Descale the kettle', 'Kitchen', 'Weekly (Ad-hoc)', null, d(-20)),
  ]
  tasks[3].assignedDay = 'Monday'

  const completions = [
    { id: 1, taskId: 1, completedAt: d(0), completedBy: 1 },
    { id: 2, taskId: 2, completedAt: d(0), completedBy: 2 },
    { id: 3, taskId: 7, completedAt: d(-1), completedBy: 2 },
    { id: 4, taskId: 8, completedAt: d(-2), completedBy: 1 },
  ]
  // A month of older completions, so that the stats have a history.
  for (let day = 3; day < 30; day++) {
    const count = [1, 2, 0, 1, 3, 1, 2][day % 7]
    for (let n = 0; n < count; n++) {
      completions.push({ id: completions.length + 1, taskId: ((day + n * 3) % 6) + 1, completedAt: d(-day), completedBy: ((day + n) % 2) + 1 })
    }
  }

  const lists = [
    { id: 1, name: 'Groceries', color: '#22c55e', sortOrder: 0, createdAt: stamp, updatedAt: stamp },
    { id: 2, name: 'Hardware', color: '#f97316', sortOrder: 1, createdAt: stamp, updatedAt: stamp },
  ]
  let itemId = 0
  const item = (listId: number, name: string, quantity: string | null, checked = false) => ({ id: ++itemId, listId, name, quantity, checked, sortOrder: 0, addedBy: null, createdAt: stamp })
  const items = [
    item(1, 'Milk', '2 L'),
    item(1, 'Bread', null),
    item(1, 'Bananas', '6'),
    item(1, 'Coffee beans', '1 kg'),
    item(1, 'Eggs', '12', true),
    item(1, 'Spinach', null, true),
    item(2, 'Light bulbs', '4'),
    item(2, 'Sandpaper', null),
  ]
  const history = new Map<string, number>(['milk', 'bread', 'bananas', 'coffee beans', 'eggs', 'spinach', 'butter', 'cheese', 'tomatoes', 'onions', 'garlic', 'rice', 'pasta', 'olive oil'].map((n, i) => [n, 20 - i]))

  const recipe = (rid: number, name: string, description: string, prepTime: number, cookTime: number, servings: number, category: string, instructions: string[]) => ({
    id: rid,
    name,
    description,
    instructions: instructions.join('\n'),
    prepTime,
    cookTime,
    servings,
    category,
    imageUrl: null,
    createdAt: stamp,
    updatedAt: stamp,
  })
  const recipes = [
    recipe(1, 'Spaghetti bolognese', 'A family favourite that freezes well.', 15, 45, 4, 'main', [
      'Cook the onion, carrot and celery in olive oil until soft.',
      'Add the mince and cook until brown.',
      'Add the tomatoes and the garlic. Simmer for 30 minutes.',
      'Cook the spaghetti. Serve with the sauce and parmesan.',
    ]),
    recipe(2, 'Chicken stir-fry', 'Fast and fresh for a weeknight.', 15, 10, 4, 'main', [
      'Slice the chicken and the vegetables.',
      'Stir-fry the chicken in a hot wok until cooked. Remove it.',
      'Stir-fry the vegetables for 3 minutes.',
      'Put the chicken back. Add the sauce and toss. Serve with rice.',
    ]),
    recipe(3, 'Greek salad', 'Crisp, salty and bright.', 10, 0, 4, 'side', ['Chop the vegetables.', 'Add the feta and the olives.', 'Dress with olive oil and oregano.']),
    recipe(4, 'Lemon tart', 'A sharp, smooth tart.', 30, 40, 8, 'dessert', ['Blind bake the pastry case.', 'Whisk the eggs, sugar, cream and lemon.', 'Bake until just set. Cool before you serve.']),
  ]
  let ingId = 0
  const ing = (recipeId: number, name: string, amount: number | null, unit: string | null, section: string | null = null): RecipeIngredient => ({
    id: ++ingId,
    recipeId,
    name,
    amount,
    unit,
    quantity: amount !== null && unit ? `${amount} ${unit}` : null,
    section,
    sortOrder: ingId,
  })
  const ingredients = [
    ing(1, 'Beef mince', 500, 'g'),
    ing(1, 'Onion', 1, 'whole'),
    ing(1, 'Carrot', 1, 'whole'),
    ing(1, 'Garlic cloves', 2, 'whole'),
    ing(1, 'Crushed tomatoes', 800, 'g'),
    ing(1, 'Spaghetti', 400, 'g'),
    ing(1, 'Parmesan', 50, 'g', 'To serve'),
    ing(2, 'Chicken thighs', 600, 'g'),
    ing(2, 'Broccoli', 1, 'whole'),
    ing(2, 'Capsicum', 1, 'whole'),
    ing(2, 'Soy sauce', 3, 'tbsp', 'Sauce'),
    ing(2, 'Honey', 1, 'tbsp', 'Sauce'),
    ing(2, 'Rice', 300, 'g'),
    ing(3, 'Tomatoes', 4, 'whole'),
    ing(3, 'Cucumber', 1, 'whole'),
    ing(3, 'Feta', 200, 'g'),
    ing(3, 'Olives', 100, 'g'),
    ing(4, 'Eggs', 5, 'whole'),
    ing(4, 'Caster sugar', 150, 'g'),
    ing(4, 'Lemons', 3, 'whole'),
    ing(4, 'Cream', 200, 'mL'),
  ]

  // Prep steps, so the demo shows meal reminders for the meals this week.
  const reminders = [
    { id: 1, recipeId: 1, text: 'Take the mince out of the freezer', daysBefore: 1, time: '18:00' },
    { id: 2, recipeId: 2, text: 'Take the chicken out of the freezer', daysBefore: 1, time: '18:00' },
    { id: 3, recipeId: 4, text: 'Make the pastry and chill it', daysBefore: 1, time: '19:30' },
  ]

  const meals = [
    { id: 1, date: d(0), slot: 'main', recipeId: 1, servingsMultiplier: 1, customMeal: null, notes: null, createdAt: stamp },
    { id: 2, date: d(0), slot: 'side', recipeId: 3, servingsMultiplier: 1, customMeal: null, notes: null, createdAt: stamp },
    { id: 3, date: d(1), slot: 'main', recipeId: 2, servingsMultiplier: 1.5, customMeal: null, notes: null, createdAt: stamp },
    { id: 4, date: d(2), slot: 'main', recipeId: null, servingsMultiplier: 1, customMeal: 'Takeaway', notes: 'Friday treat', createdAt: stamp },
    { id: 5, date: d(3), slot: 'dessert', recipeId: 4, servingsMultiplier: 1, customMeal: null, notes: null, createdAt: stamp },
  ]

  const core: DemoDb = { users, households, members, tasks, completions, lists, items, history, meals, recipes, ingredients, reminders, areas: {} }
  for (const area of AREA_MODULES) core.areas[area.key] = area.seed(core)
  return core
}
