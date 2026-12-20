import type { ComponentType } from 'react'
import type { IconName } from '@/components/ui'
import { AboutSection } from './AboutSection'
import { AppearanceSection } from './AppearanceSection'
import { CalendarFeedSection } from './CalendarFeedSection'
import { CalendarSection } from './CalendarSection'
import { HouseholdsSection } from './HouseholdsSection'
import { PairSection } from './PairSection'
import { PeopleSection } from './PeopleSection'
import { RemindersSection } from './RemindersSection'
import { TokensSection } from './TokensSection'

export type SectionKey = 'people' | 'households' | 'pair' | 'tokens' | 'calendar' | 'feed' | 'reminders' | 'appearance' | 'about'

export interface SettingsSection {
  key: SectionKey
  label: string
  icon: IconName
  group: 'household' | 'access' | 'app'
  /** The section needs the browser session on the server. */
  browserOnly?: boolean
  Component: ComponentType
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  { key: 'people', label: 'People', icon: 'people-outline', group: 'household', Component: PeopleSection },
  { key: 'households', label: 'Households', icon: 'home-outline', group: 'household', Component: HouseholdsSection },
  { key: 'pair', label: 'Pair a device', icon: 'qr-code-outline', group: 'access', browserOnly: true, Component: PairSection },
  { key: 'tokens', label: 'Access tokens', icon: 'key-outline', group: 'access', browserOnly: true, Component: TokensSection },
  { key: 'calendar', label: 'Google Calendar', icon: 'calendar-outline', group: 'access', browserOnly: true, Component: CalendarSection },
  { key: 'feed', label: 'Calendar feed', icon: 'calendar-number-outline', group: 'access', Component: CalendarFeedSection },
  { key: 'reminders', label: 'Reminders', icon: 'notifications-outline', group: 'app', Component: RemindersSection },
  { key: 'appearance', label: 'Appearance', icon: 'contrast-outline', group: 'app', Component: AppearanceSection },
  { key: 'about', label: 'Server and app', icon: 'information-circle-outline', group: 'app', Component: AboutSection },
]

export const SECTION_GROUPS: { key: SettingsSection['group']; title: string }[] = [
  { key: 'household', title: 'Household' },
  { key: 'access', title: 'Devices and access' },
  { key: 'app', title: 'App' },
]

export const sectionTitle = (key: SectionKey) => SETTINGS_SECTIONS.find((s) => s.key === key)!.label
