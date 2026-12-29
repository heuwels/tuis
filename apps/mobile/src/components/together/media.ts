// Pure logic for the film and show data. No React Native here, so the demo
// server and the unit tests can use it. The server checks the same shape in
// src/lib/media.ts.

export type MediaType = 'movie' | 'tv'

/** The facts about a film or a show. They come from TMDB. */
export interface Media {
  source: 'tmdb'
  type: MediaType
  id: number
  title: string
  year: number | null
  overview: string | null
  genres: string[]
  /** Minutes: the film, or one episode. */
  runtime: number | null
  seasons: number | null
  /** The score of the TMDB users, from 0 to 10. */
  score: number | null
  posterPath: string | null
  backdropPath: string | null
  fetchedAt: string
}

export interface TitleMatch {
  type: MediaType
  id: number
  title: string
  year: number | null
  overview: string | null
  posterPath: string | null
}

export const MEDIA_TYPE_LABELS: Record<MediaType, string> = { movie: 'Film', tv: 'Show' }

/** Read the `media` of an activity. The server keeps it as JSON text. */
export function parseMedia(json: string | null | undefined): Media | null {
  if (!json) return null
  try {
    const m = JSON.parse(json) as Partial<Media> | null
    if (!m || m.source !== 'tmdb' || !m.id || !m.title || (m.type !== 'movie' && m.type !== 'tv')) return null
    return { ...(m as Media), genres: Array.isArray(m.genres) ? m.genres : [] }
  } catch {
    return null
  }
}

/** The film data that a screen shows: only for a film or show. */
export const mediaOf = (a: { category: string; media?: string | null }): Media | null => (a.category === 'film' ? parseMedia(a.media) : null)

/** The address of an image. TMDB has these widths for posters and backdrops. */
export const tmdbImage = (path: string | null | undefined, size: 'w185' | 'w342' | 'w780'): string | null => (path ? `https://image.tmdb.org/t/p/${size}${path}` : null)

export const tmdbPage = (m: Pick<Media, 'type' | 'id'>): string => `https://www.themoviedb.org/${m.type}/${m.id}`

/** 128 -> "2 h 8 min". */
export function runtimeText(minutes: number | null): string {
  if (!minutes) return ''
  const h = Math.floor(minutes / 60)
  const min = Math.round(minutes % 60)
  return [h && `${h} h`, min && `${min} min`].filter(Boolean).join(' ')
}

/** "Film · 2000 · 1 h 41 min" or "Show · 2018 · 3 seasons". */
export function mediaLine(m: Pick<Media, 'type' | 'year'> & Partial<Pick<Media, 'runtime' | 'seasons'>>): string {
  const length = m.type === 'tv' ? (m.seasons ? `${m.seasons} ${m.seasons === 1 ? 'season' : 'seasons'}` : '') : runtimeText(m.runtime ?? null)
  return [MEDIA_TYPE_LABELS[m.type], m.year, length].filter(Boolean).join(' · ')
}

/** The search for a title. An idea such as "Watch The Dish" is about The Dish. */
export const searchText = (title: string): string => title.trim().replace(/^watch\s+(?=\S)/i, '')
