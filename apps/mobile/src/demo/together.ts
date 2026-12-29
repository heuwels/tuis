import { ApiError } from '@/api/http'
import type { Activity, ActivityExport, ImportActivity } from '@/api/together'
import { activitiesToCsv, activitiesToMarkdown, checkImport } from '@/components/together/logic'
import { parseMedia, type Media } from '@/components/together/media'
import { addDays, todayIso } from '@/lib/dates'
import { defineArea, NO_ROUTE, type DemoRequest } from './areas'

// Sample data and routes for Activities (the area had the name "Together" before).
// The routes copy src/app/api/together/** on the server.

interface TogetherState {
  activities: Activity[]
}

type Body = Partial<Omit<Activity, 'tags' | 'media'>> & { tags?: string[] | string | null; media?: Media | null }

// The demo sends nothing to TMDB, so it has its own films with no pictures.
const film = (id: number, title: string, year: number, runtime: number, genres: string[], overview: string): Media => ({
  source: 'tmdb',
  type: 'movie',
  id,
  title,
  year,
  overview,
  genres,
  runtime,
  seasons: null,
  score: null,
  posterPath: null,
  backdropPath: null,
  fetchedAt: '2026-12-29T00:00:00.000Z',
})
const show = (id: number, title: string, year: number, seasons: number, genres: string[], overview: string): Media => ({ ...film(id, title, year, 0, genres, overview), type: 'tv', runtime: null, seasons })

const TITLES: Media[] = [
  film(5257, 'The Dish', 2000, 101, ['Comedy', 'Drama'], 'The crew of a radio telescope in Parkes helps to show the first moon landing to the world.'),
  film(13852, 'The Castle', 1997, 85, ['Comedy'], 'A family fights to keep its home beside the airport.'),
  film(116149, 'Paddington', 2014, 95, ['Comedy', 'Family'], 'A bear from Peru looks for a home in London.'),
  show(82728, 'Bluey', 2018, 3, ['Animation', 'Family'], 'A blue heeler puppy turns each day into a game with her family.'),
]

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
    media: null,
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
    a('Watch The Dish', 'film', 'wishlist', -6, { notes: 'The Parkes telescope film.', duration: 'quick', estimatedCost: 'low', media: JSON.stringify(TITLES[0]) }),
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
const mediaText = (media: Media | null | undefined) => (media ? JSON.stringify(media) : null)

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
        media: mediaText(body.media),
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
        activities: list.map((a) => ({ ...a, tags: a.tags ? JSON.parse(a.tags) : null, media: parseMedia(a.media) })),
      }
      return data
    }
    case 'GET together/titles': {
      const words = (req.params.get('q') ?? '').toLowerCase().split(/\s+/).filter(Boolean)
      return { configured: true, results: TITLES.filter((m) => words.length && words.some((w) => w.length > 2 && m.title.toLowerCase().includes(w))) }
    }
    case 'GET together/titles/movie/:id':
    case 'GET together/titles/tv/:id': {
      const media = TITLES.find((m) => m.type === req.parts[2] && m.id === Number(req.parts[3]))
      if (!media) throw new ApiError(404, "TMDB doesn't have this title.")
      return media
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
          media: mediaText(item.media),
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
        // Like the server: a body with no media keeps the value.
        media: body.media === undefined ? a.media : mediaText(body.media),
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
