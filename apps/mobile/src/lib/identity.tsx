import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useHouseholds, useUsers } from '@/api/hooks'
import type { Household, User } from '@/api/types'
import { storageKeys } from './connection'
import { mustStop } from './offline/saved'
import { getItem, setItem } from './storage'

// The person who uses the device and the household they look at. A person is
// not a login: the device has the token, and the person is a choice on the
// device, as in the web app.

export type IdentityStatus = 'loading' | 'error' | 'needsSetup' | 'chooseUser' | 'noHousehold' | 'chooseHousehold' | 'ready'

interface IdentityValue {
  status: IdentityStatus
  error: unknown
  retry: () => void
  users: User[]
  user: User | null
  households: Household[]
  household: Household | null
  chooseUser: (id: number | null) => void
  chooseHousehold: (id: number | null) => void
}

const IdentityContext = createContext<IdentityValue | null>(null)

export function useIdentity(): IdentityValue {
  const value = useContext(IdentityContext)
  if (!value) throw new Error('useIdentity needs an IdentityProvider')
  return value
}

/** The current household. Use it only on screens that show after the identity gate. */
export function useHouseholdId(): number {
  return useIdentity().household?.id ?? 0
}

const readId = (key: string) => {
  const value = Number(getItem(key))
  return Number.isFinite(value) && value > 0 ? value : null
}

export function IdentityProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<number | null>(() => readId(storageKeys.user))
  const [householdId, setHouseholdId] = useState<number | null>(() => readId(storageKeys.household))

  const users = useUsers()
  const user = users.data?.find((u) => u.id === userId) ?? null
  const households = useHouseholds(user?.id)

  const chooseUser = useCallback((id: number | null) => {
    setItem(storageKeys.user, id === null ? null : String(id))
    setItem(storageKeys.household, null)
    setUserId(id)
    setHouseholdId(null)
  }, [])

  const chooseHousehold = useCallback((id: number | null) => {
    setItem(storageKeys.household, id === null ? null : String(id))
    setHouseholdId(id)
  }, [])

  const list = useMemo(() => households.data ?? [], [households.data])
  const household = list.find((h) => h.id === householdId) ?? (list.length === 1 ? list[0] : null)

  let status: IdentityStatus
  if (mustStop(users)) status = 'error'
  else if (!users.data) status = 'loading'
  else if (users.data.length === 0) status = 'needsSetup'
  else if (!user) status = 'chooseUser'
  else if (mustStop(households)) status = 'error'
  else if (!households.data) status = 'loading'
  else if (list.length === 0) status = 'noHousehold'
  else if (!household) status = 'chooseHousehold'
  else status = 'ready'

  const retry = useCallback(() => {
    void users.refetch()
    void households.refetch()
  }, [users, households])

  const value = useMemo<IdentityValue>(
    () => ({
      status,
      error: users.error ?? households.error,
      retry,
      users: users.data ?? [],
      user,
      households: list,
      household,
      chooseUser,
      chooseHousehold,
    }),
    [status, users.error, users.data, households.error, retry, user, list, household, chooseUser, chooseHousehold],
  )
  return <IdentityContext.Provider value={value}>{children}</IdentityContext.Provider>
}
