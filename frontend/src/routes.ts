import type { Role } from './api'
import type { MessageKey } from './i18n/ro'

// The app's screens (D-035): fixed Romanian paths, the same in both languages, so links in emails keep working.
// The server checks every role again (C-002); these rules only choose what the browser shows.
export type Viewer = Role | 'guest'

export interface AppRoute {
  path: string
  title: MessageKey
  roles: readonly Viewer[]
  inNav: boolean
}

export const LOGIN_PATH = '/autentificare'
export const SIGNUP_PATH = '/cont-nou'

export const ROUTES: readonly AppRoute[] = [
  { path: '/catalog', title: 'nav.catalog', roles: ['guest', 'customer'], inNav: true },
  { path: '/comenzile-mele', title: 'nav.orders', roles: ['customer'], inNav: true },
  { path: '/productie', title: 'nav.production', roles: ['confectioner', 'owner'], inNav: true }, // D-014
  { path: '/calendar', title: 'nav.calendar', roles: ['owner'], inNav: true },
  { path: '/rapoarte', title: 'nav.reports', roles: ['owner'], inNav: true },
  { path: '/traseu', title: 'nav.route', roles: ['courier'], inNav: false },
]

const START: Record<Viewer, string> = {
  guest: '/catalog',
  customer: '/catalog',
  confectioner: '/productie',
  owner: '/productie',
  courier: '/traseu',
}

export function startPath(viewer: Viewer): string {
  return START[viewer]
}

export function navFor(viewer: Viewer): AppRoute[] {
  return ROUTES.filter((r) => r.inNav && r.roles.includes(viewer))
}

/** Whether `viewer` may open `path`; unknown paths are left to the 404 page. */
export function allows(path: string, viewer: Viewer): boolean {
  const route = ROUTES.find((r) => r.path === path)
  return route ? route.roles.includes(viewer) : true
}
