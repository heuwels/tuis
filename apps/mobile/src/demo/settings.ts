// Demo routes for Settings: people, households and members, plus answers for
// the browser-only routes. The routes copy the handlers in
// src/app/api/{users,households,tokens,pair,calendar,session,setup}/** on the server.
// The people and the households live in the core DemoDb (core.users,
// core.households, core.members), so the other areas see the changes.
import { ApiError } from '@/api/http'
import { defineArea, NO_ROUTE } from './areas'

// The demo has no state of its own.
export type SettingsState = Record<string, never>

const ok = { success: true as const }

export const settings = defineArea<SettingsState>({
  key: 'settings',
  seed: () => ({}),
  handle: (_state, req, core) => {
    const n = (i: number) => Number(req.parts[i])
    const body = req.body ?? {}

    switch (req.route) {
      // People
      case 'POST users': {
        if (!body.name) throw new ApiError(400, 'Name is required')
        const id = req.id()
        core.users.push({ id, name: String(body.name), color: body.color || '#3b82f6', createdAt: req.now() })
        return { success: true, id }
      }
      case 'GET users/:id': {
        const user = core.users.find((u) => u.id === n(1))
        if (!user) throw new ApiError(404, 'User not found')
        return user
      }
      case 'PUT users/:id': {
        const user = core.users.find((u) => u.id === n(1))
        if (!user) throw new ApiError(404, 'User not found')
        if (typeof body.name === 'string') user.name = body.name
        if (typeof body.color === 'string') user.color = body.color
        return ok
      }
      case 'DELETE users/:id': {
        const id = n(1)
        if (!core.users.some((u) => u.id === id)) throw new ApiError(404, 'User not found')
        // The server has foreign keys on: a member, an assignee or a person with done chores cannot go.
        const referenced = core.members.some((m) => m.userId === id) || core.tasks.some((t) => t.assignedTo === id) || core.completions.some((c) => c.completedBy === id)
        if (referenced) throw new ApiError(500, 'Failed to delete user')
        core.users = core.users.filter((u) => u.id !== id)
        return ok
      }

      // Households
      case 'POST households': {
        if (!body.name) throw new ApiError(400, 'Name is required')
        const id = req.id()
        core.households.push({ id, name: String(body.name), createdAt: req.now() })
        if (body.userId) core.members.push({ householdId: id, userId: Number(body.userId), role: 'owner' })
        return { success: true, id }
      }
      case 'GET households/:id': {
        const household = core.households.find((h) => h.id === n(1))
        if (!household) throw new ApiError(404, 'Household not found')
        return household
      }
      case 'PUT households/:id': {
        if (!body.name) throw new ApiError(400, 'Name is required')
        const household = core.households.find((h) => h.id === n(1))
        if (household) household.name = String(body.name)
        return ok
      }
      case 'DELETE households/:id': {
        const hid = n(1)
        const taskIds = new Set(core.tasks.filter((t) => t.householdId === hid).map((t) => t.id))
        core.completions = core.completions.filter((c) => !taskIds.has(c.taskId))
        core.tasks = core.tasks.filter((t) => t.householdId !== hid)
        core.members = core.members.filter((m) => m.householdId !== hid)
        core.households = core.households.filter((h) => h.id !== hid)
        return ok
      }
      case 'POST households/:id/members': {
        const hid = n(1)
        if (!body.userId) throw new ApiError(400, 'userId is required')
        const userId = Number(body.userId)
        if (core.members.some((m) => m.householdId === hid && m.userId === userId)) throw new ApiError(409, 'User is already a member of this household')
        core.members.push({ householdId: hid, userId, role: body.role || 'member' })
        return ok
      }
      case 'DELETE households/:id/members': {
        const hid = n(1)
        const raw = req.params.get('userId')
        if (!raw) throw new ApiError(400, 'userId query param is required')
        const userId = Number(raw)
        const members = core.members.filter((m) => m.householdId === hid)
        if (members.length <= 1) throw new ApiError(400, 'Cannot remove the last member of a household')
        const member = members.find((m) => m.userId === userId)
        if (member?.role === 'owner' && !members.some((m) => m.role === 'owner' && m.userId !== userId)) {
          throw new ApiError(400, 'Cannot remove the last owner. Promote another member to owner first.')
        }
        core.members = core.members.filter((m) => !(m.householdId === hid && m.userId === userId))
        return ok
      }

      // Browser-only routes. The demo answers as a server where these features are not in use.
      case 'GET tokens':
        return []
      case 'POST tokens':
        throw new ApiError(403, 'The demo cannot make access tokens.')
      case 'DELETE tokens/:id':
        throw new ApiError(404, 'Token not found')
      case 'POST pair/start':
        // As for a device token: the server refuses it.
        throw new ApiError(403, 'Tokens cannot use this route')
      case 'GET calendar/settings':
      case 'PATCH calendar/settings':
        return { connected: false }
      case 'DELETE calendar/settings':
        return ok
      case 'POST calendar/sync':
        return { created: 0, updated: 0, deleted: 0, errors: ['Calendar sync is not enabled'] }

      // Session: the demo has no password.
      case 'GET session':
        return { passwordRequired: false, signedIn: true }
      case 'POST session':
        throw new ApiError(400, 'This server has no password')
      case 'DELETE session':
        return ok

      // Setup
      case 'GET setup':
        return { needsSetup: core.users.length === 0 }
      case 'POST setup': {
        if (core.users.length > 1) throw new ApiError(409, 'Setup has already been completed')
        const results: string[] = []
        if (body.seedChores) results.push('Added 21 household chores')
        if (body.seedShopping) results.push('Created shopping list with 15 items')
        if (body.seedRecipes) results.push('Added 3 sample recipes')
        return { success: true, results }
      }
    }
    return NO_ROUTE
  },
})
