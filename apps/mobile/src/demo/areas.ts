// The demo server routes each request to the core routes in server.ts first.
// If no core route matches, it gives the request to each area module here.
// An area module keeps its own sample data in db.areas[key].
import type { Method } from '@/api/http'
import type { DemoDb } from './server'
import { together } from './together'
import { vehicles } from './vehicles'
import { house } from './house'
import { finance } from './finance'
import { settings } from './settings'
import { projects } from './projects'
import { site } from './site'
import { contacts } from './contacts'

export interface DemoRequest {
  method: Method
  /** The path without "/api/" and without the query, for example "vehicles/3/fuel". */
  path: string
  /** The parts of the path, for example ["vehicles", "3", "fuel"]. */
  parts: string[]
  /** The route with each number as ":id" and each date as ":date", for example "GET vehicles/:id/fuel". */
  route: string
  params: URLSearchParams
  body: any
  today: string
  /** A new ID that no other demo record has. */
  id: () => number
  now: () => string
}

/** The value that a handler returns when it does not know the route. */
export const NO_ROUTE = Symbol('no route')

export interface DemoArea<State> {
  key: string
  seed: (core: DemoDb) => State
  handle: (state: State, req: DemoRequest, core: DemoDb) => unknown
}

export function defineArea<State>(area: DemoArea<State>): DemoArea<State> {
  return area
}

export const AREA_MODULES: DemoArea<any>[] = [together, vehicles, house, finance, settings, site, projects, contacts]
