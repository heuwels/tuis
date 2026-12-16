import { ApiError } from '@/api/http'
import type { Activity, ActivityExport, ImportActivity } from '@/api/together'
import { activitiesToCsv, activitiesToMarkdown, checkImport } from '@/components/together/logic'
import { addDays, todayIso } from '@/lib/dates'
import { defineArea, NO_ROUTE, type DemoRequest } from './areas'

// Sample data and routes for Together (the "To-Do Together" list).
// The routes copy src/app/api/together/** on the server.

interface TogetherState {
  activities: Activity[]
}

type Body = Partial<Omit<Activity, 'tags'>> & { tags?: string[] | string | null }

function seedActivities(): Activity[] {
  const today = todayIso()
  const stamp = (days: number) => `${addDays(today, days)}T09:00:00.000Z`
  let n = 0
  const a = (title: string, category: string, status: string, updated: number, more: Partial<Activity> = {}): Activity => ({
    id: ++n,
    title,
    category,
    imageUrl: null,
    notes: null,
    status,
    completedDate: null,
    rating: null,
    url: null,
    location: null,
    estimatedCost: null,
    duration: null,
    season: null,
    priority: 'medium',
    tags: null,
    review: null,
    createdAt: stamp(updated - 20),
    updatedAt: stamp(updated),
    ...more,
  })
  return [
    a('Bondi to Coogee coastal walk', 'activity', 'planned', -1, {
      notes: 'Start early and get a coffee at the end.',
      location: 'Bondi Beach, NSW',
      estimatedCost: 'low',
      duration: 'half-day',
      season: 'summer',
      priority: 'high',
    }),
    a('Weekend in the Blue Mountains', 'location', 'wishlist', -3, {
      notes: 'Three Sisters at sunrise, then a long lunch in Leura.',
      location: 'Katoomba, NSW',
      estimatedCost: 'high',
      duration: 'weekend',
      season: 'fall',
      url: 'https://www.bluemountainsaustralia.com',
    }),
    a('Pho in Cabramatta', 'restaurant', 'wishlist', -4, { location: 'Cabramatta, NSW', estimatedCost: 'low', duration: 'quick' }),
    a('Make laksa from scratch', 'dish', 'planned', -2, { notes: 'Make the paste the day before.', duration: 'half-day', estimatedCost: 'medium' }),
    a('Watch The Dish', 'film', 'wishlist', -6, { notes: 'The Parkes telescope film.', duration: 'quick', estimatedCost: 'low' }),
    a('Hot air balloon over the Hunter Valley', 'activity', 'wishlist', -9, {
      location: 'Pokolbin, NSW',
      estimatedCost: 'splurge',
      duration: 'full-day',
      priority: 'low',
      season: 'spring',
    }),
    a('Sunday market in Glebe', 'location', 'completed', -10, {
      completedDate: addDays(today, -10),
      rating: 4,
      location: 'Glebe, NSW',
      estimatedCost: 'low',
      review: 'Good vintage stalls. Get there before 10.',
    }),
    a('Dinner at the Italian place on the corner', 'restaurant', 'completed', -14, {
      completedDate: addDays(today, -14),
      rating: 5,
      estimatedCost: 'medium',
      review: 'The best gnocchi. Book the window table next time.',
    }),
    a('Pavlova for Christmas', 'dish', 'completed', -30, { completedDate: addDays(today, -30), rating: 3, review: 'It cracked. It still tasted great.' }),
  ]
}

const tagsText = (tags: Body['tags']) => (tags ? JSON.stringify(Array.isArray(tags) ? tags : [tags]) : null)

function find(state: TogetherState, id: number): Activity {
  const found = state.activities.find((a) => a.id === id)
  if (!found) throw new ApiError(404, 'Activity not found')
  return found
}

const byUpdated = (list: Activity[]) => [...list].sort((x, y) => (y.updatedAt ?? '').localeCompare(x.updatedAt ?? '') || y.id - x.id)

function handle(state: TogetherState, req: DemoRequest): unknown {
  const id = Number(req.parts[1])
  const body: Body = req.body ?? {}
  switch (req.route) {
    case 'GET together': {
      const status = req.params.get('status')
      const category = req.params.get('category')
      const q = req.params.get('q')?.toLowerCase()
      return byUpdated(state.activities.filter((a) => (!status || a.status === status) && (!category || a.category === category) && (!q || a.title.toLowerCase().includes(q))))
    }
    case 'POST together': {
      if (!body.title || !body.category) throw new ApiError(400, 'Title and category are required')
      const now = req.now()
      // Like the server, POST does not store completedDate, rating or review.
      const activity: Activity = {
        id: req.id(),
        title: body.title,
        category: body.category,
        imageUrl: body.imageUrl || null,
        notes: body.notes || null,
        status: body.status || 'wishlist',
        completedDate: null,
        rating: null,
        url: body.url || null,
        location: body.location || null,
        estimatedCost: body.estimatedCost || null,
        duration: body.duration || null,
        season: body.season || null,
        priority: body.priority || 'medium',
        tags: tagsText(body.tags),
        review: null,
        createdAt: now,
        updatedAt: now,
      }
      state.activities.push(activity)
      return { success: true, id: activity.id }
    }
    case 'GET together/export': {
      const format = req.params.get('format') || 'json'
      const list = byUpdated(state.activities)
      if (format === 'csv') return activitiesToCsv(list)
      if (format === 'markdown') return activitiesToMarkdown(list)
      if (format !== 'json') throw new ApiError(400, 'Invalid format')
      const data: ActivityExport = {
        exportedAt: req.now(),
        version: '1.0',
        activities: list.map((a) => ({ ...a, tags: a.tags ? JSON.parse(a.tags) : null })),
      }
      return data
    }
    case 'POST together/import': {
      const check = checkImport(req.body)
      if (!check.ok) throw new ApiError(400, check.error)
      const now = req.now()
      for (const item of check.items as ImportActivity[]) {
        state.activities.push({
          id: req.id(),
          title: item.title.trim(),
          category: item.category,
          imageUrl: item.imageUrl || null,
          notes: item.notes || null,
          status: item.status || 'wishlist',
          completedDate: item.completedDate || null,
          rating: item.rating ? Number(item.rating) : null,
          url: item.url || null,
          location: item.location || null,
          estimatedCost: item.estimatedCost || null,
          duration: item.duration || null,
          season: item.season || null,
          priority: item.priority || 'medium',
          tags: tagsText(item.tags),
          review: item.review || null,
          createdAt: now,
          updatedAt: now,
        })
      }
      return { success: true, imported: check.items.length }
    }
    case 'GET together/:id':
      return find(state, id)
    case 'PUT together/:id': {
      const a = find(state, id)
      Object.assign(a, {
        title: body.title,
        category: body.category,
        imageUrl: body.imageUrl || null,
        notes: body.notes || null,
        status: body.status || 'wishlist',
        completedDate: body.completedDate || null,
        rating: body.rating || null,
        url: body.url || null,
        location: body.location || null,
        estimatedCost: body.estimatedCost || null,
        duration: body.duration || null,
        season: body.season || null,
        priority: body.priority || 'medium',
        tags: tagsText(body.tags),
        review: body.review || null,
        updatedAt: req.now(),
      })
      return { success: true }
    }
    case 'DELETE together/:id':
      find(state, id)
      state.activities = state.activities.filter((a) => a.id !== id)
      return { success: true }
  }
  return NO_ROUTE
}

export const together = defineArea<TogetherState>({
  key: 'together',
  seed: () => ({ activities: seedActivities() }),
  handle,
})
