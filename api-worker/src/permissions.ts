import { NON_STAFF_ROLES, type User } from './types'

// Same table as backend/accounts/permissions.py: which roles can READ and WRITE each module. Admin can do everything.
const MODULES: Record<string, [string[], string[]]> = {
  dashboard: [['sales', 'accounts', 'hr', 'staff'], []],
  clients: [['sales', 'accounts'], ['sales']],
  documents: [['sales', 'accounts'], ['sales']],
  payments: [['sales', 'accounts'], ['accounts']],
  certificates: [['hr'], ['hr']],
  projects: [['sales', 'staff', 'hr', 'accounts'], ['sales']],
  tasks: [['sales', 'staff', 'hr', 'accounts'], ['sales', 'staff']],
  inbox: [['sales'], ['sales']],
  team: [['hr'], []],
  settings: [[], []],
  notifications: [['accounts', 'sales'], []],
  remote: [['hr', 'accounts', 'sales'], ['hr']],
  payouts: [['hr', 'accounts'], ['accounts']],
  learning: [['hr', 'accounts', 'sales'], ['hr']],
  fees: [['accounts', 'hr', 'sales'], ['accounts']],
}

export function can(user: User | null, module: string, write = false): boolean {
  if (!user || !user.is_active) return false
  if (NON_STAFF_ROLES.includes(user.role)) return false
  if (user.role === 'admin') return true
  const [read, wr] = MODULES[module] ?? [[], []]
  return write ? wr.includes(user.role) : [...read, ...wr].includes(user.role)
}

export function modulesFor(user: User) {
  return Object.fromEntries(Object.keys(MODULES).map((m) => [m, { read: can(user, m), write: can(user, m, true) }]))
}
