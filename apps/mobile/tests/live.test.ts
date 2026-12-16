// A check of the API client against a live Tuis server. It changes data, so
// use a test server. Run: TUIS_LIVE_SERVER=http://127.0.0.1:3001 npm test
import { expect, it } from 'vitest'
import { endpoints } from '../src/api/endpoints'
import { httpTransport, fetchServerInfo, pairDevice } from '../src/api/http'
import { groupChores, todayIso, addDays } from '../src/lib/dates'

const server = process.env.TUIS_LIVE_SERVER ?? ''
const ok = (label: string, cond: unknown) => expect(cond, label).toBeTruthy()

it.runIf(server)('the API client works against a live server', async () => {
const info = await fetchServerInfo(server)
ok('info', info.name === 'Tuis')
const token = await pairDevice(server, { deviceName: 'Live check' })
ok('paired', token.startsWith('tuis_'))
const api = endpoints(httpTransport({ server, token }))
const users = await api.users.list(); ok(`users ${users.length}`, users.length > 0)
const hh = await api.households.list(users[0].id); ok(`households ${hh.length}`, hh.length > 0)
const hid = hh[0].id
const tasks = await api.tasks.list(hid); ok(`tasks ${tasks.length}`, tasks.length > 0)
const g = groupChores(tasks)
const stats = await api.stats.summary(hid); ok('stats numbers', typeof stats.overdueTasks === 'number')
const recent = await api.stats.recent(hid); ok(`recent ${recent.length}`, Array.isArray(recent))
const target = g.overdue[0] ?? g.today[0] ?? g.week[0]
const done = await api.tasks.complete(hid, target.id, { completedBy: users[0].id })
ok(`complete ${target.name} (${target.frequency}) -> ${done.nextDue}`, done.success && (done.nextDue === null || done.nextDue > todayIso()))
const snooze = await api.tasks.snooze(hid, target.id, '3days'); ok(`snooze -> ${snooze.nextDue}`, snooze.nextDue === addDays(todayIso(), 3))
const created = await api.tasks.create(hid, { name: 'Live check chore', area: 'Garden', frequency: 'Fortnightly', assignedTo: users[0].id, extendedNotes: 'x', nextDue: todayIso() })
const fresh = await api.tasks.get(hid, created.id); ok('create keeps assignee + notes', fresh.assignedTo === users[0].id && fresh.extendedNotes === 'x')
await api.tasks.remove(hid, created.id)
const lists = await api.shopping.lists(); ok(`lists ${lists.length} itemCount type ${typeof lists[0]?.itemCount}`, typeof lists[0]?.itemCount === 'number')
const list = await api.shopping.list(lists[0].id); ok(`items checked type ${typeof list.items[0]?.checked}`, typeof list.items[0]?.checked === 'boolean')
const added = await api.shopping.addItem({ listId: list.id, name: 'Live check item', quantity: '2' })
await api.shopping.updateItem(added.id, { checked: true }); await api.shopping.removeItem(added.id); ok('item add/check/remove', true)
const meals = await api.meals.range(todayIso(), addDays(todayIso(), 6)); ok(`meals ${meals.length}`, Array.isArray(meals))
const ing = await api.meals.ingredients(todayIso(), addDays(todayIso(), 6)); ok(`ingredients ${ing.ingredients.length}`, Array.isArray(ing.onList))
const recipes = await api.recipes.list(); ok(`recipes ${recipes.length}`, recipes.length > 0)
const r = await api.recipes.get(recipes[0].id); ok(`recipe ${r.name} ingredients ${r.ingredients.length}`, Array.isArray(r.ingredients))
const scraped = await api.recipes.import('http://127.0.0.1:1/nothing').catch((e) => e); ok(`import error ${scraped.status}`, scraped.status === 422)
}, 60_000)
