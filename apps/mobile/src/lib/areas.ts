import type { IconName } from '@/components/ui'

// Every area of the app. The navigation, the tab routes and the More screen
// come from this list.
//   phone: the area has a tab in the bottom bar on a phone. The other areas
//          open from the More tab.
//   group: the heading of the area in the side bar and on the More screen.

export type AreaGroup = 'daily' | 'house' | 'jobs' | 'records' | 'app'

export interface Area {
  name: string
  label: string
  icon: IconName
  activeIcon: IconName
  group: AreaGroup
  phone?: boolean
  /** The area has its own stack (a folder with _layout.tsx). */
  stack?: boolean
}

export const AREAS: Area[] = [
  { name: 'index', label: 'Home', icon: 'home-outline', activeIcon: 'home', group: 'daily', phone: true },
  { name: 'chores', label: 'Chores', icon: 'checkmark-circle-outline', activeIcon: 'checkmark-circle', group: 'daily', phone: true },
  { name: 'shopping', label: 'Shopping', icon: 'cart-outline', activeIcon: 'cart', group: 'daily', phone: true },
  { name: 'meals', label: 'Meals', icon: 'calendar-outline', activeIcon: 'calendar', group: 'daily', phone: true },
  { name: 'recipes', label: 'Recipes', icon: 'book-outline', activeIcon: 'book', group: 'daily', stack: true },
  { name: 'together', label: 'Activities', icon: 'heart-outline', activeIcon: 'heart', group: 'daily', stack: true },
  { name: 'site', label: 'Site plan', icon: 'map-outline', activeIcon: 'map', group: 'house', stack: true },
  { name: 'appliances', label: 'Appliances', icon: 'tv-outline', activeIcon: 'tv', group: 'house', stack: true },
  { name: 'inventory', label: 'Inventory', icon: 'cube-outline', activeIcon: 'cube', group: 'house', stack: true },
  { name: 'vehicles', label: 'Vehicles', icon: 'car-outline', activeIcon: 'car', group: 'house', stack: true },
  { name: 'projects', label: 'Projects', icon: 'hammer-outline', activeIcon: 'hammer', group: 'jobs', stack: true },
  { name: 'quotes', label: 'Quotes', icon: 'document-text-outline', activeIcon: 'document-text', group: 'jobs', stack: true },
  { name: 'vendors', label: 'Vendors', icon: 'construct-outline', activeIcon: 'construct', group: 'jobs', stack: true },
  { name: 'contacts', label: 'Contacts', icon: 'people-outline', activeIcon: 'people', group: 'records', stack: true },
  { name: 'finance', label: 'Finance', icon: 'wallet-outline', activeIcon: 'wallet', group: 'records', stack: true },
  { name: 'stats', label: 'Stats', icon: 'stats-chart-outline', activeIcon: 'stats-chart', group: 'records' },
  { name: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings', group: 'app', stack: true },
]

export const GROUP_TITLES: Record<AreaGroup, string> = { daily: 'Every day', house: 'The house', jobs: 'Jobs', records: 'Records', app: 'App' }

export const PHONE_TABS = AREAS.filter((a) => a.phone)
export const MORE_AREAS = AREAS.filter((a) => !a.phone)

/** The groups that the side bar shows. Settings is below them. */
export const SIDE_GROUPS = ['daily', 'house', 'jobs', 'records'] as const

/** The areas that a group shows. A closed group still shows the area that is open now. */
export const shownAreas = (group: AreaGroup, closed: boolean, current?: string) => AREAS.filter((a) => a.group === group && (!closed || a.name === current))

/** The closed groups, from the storage of the device. */
export const parseClosed = (value: string | null): AreaGroup[] => SIDE_GROUPS.filter((g) => value?.split(',').includes(g))
