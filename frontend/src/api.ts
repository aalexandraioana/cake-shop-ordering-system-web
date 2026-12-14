// Client for the auth API (contract C-002): sign-up, login, the current user, logout. Same origin as the backend (D-004):
// the session cookie travels automatically; POSTs carry the CSRF token.

export type Role = 'customer' | 'confectioner' | 'courier' | 'owner'

export interface User {
  id: number
  name: string
  email: string
  role: Role
}

/** Error cases the UI translates itself (D-005): server texts are never shown. */
export type ApiErrorKind =
  | 'invalid_credentials'
  | 'too_many_attempts'
  | 'forbidden'
  | 'session_expired'
  | 'unauthenticated'
  | 'server'
  | 'network'

/** Field errors of a 422: codes such as "taken" or "min" per field (C-002), never sentences. */
export type FieldErrors = Record<string, string[]>

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number
  readonly fields: FieldErrors

  constructor(kind: ApiErrorKind, status: number, fields: FieldErrors = {}) {
    super(kind)
    this.kind = kind
    this.status = status
    this.fields = fields
  }
}

const KIND_BY_STATUS: Record<number, ApiErrorKind> = {
  401: 'unauthenticated',
  403: 'forbidden',
  419: 'session_expired',
  422: 'invalid_credentials',
  429: 'too_many_attempts',
}

function xsrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/)
  return match ? decodeURIComponent(match[1]) : null
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  const token = xsrfToken()
  if (token) headers.set('X-XSRF-TOKEN', token)

  let response: Response
  try {
    response = await fetch(path, { ...init, headers, credentials: 'include' })
  } catch {
    throw new ApiError('network', 0)
  }

  if (!response.ok) {
    throw new ApiError(KIND_BY_STATUS[response.status] ?? 'server', response.status, await fieldErrors(response))
  }
  return response
}

async function fieldErrors(response: Response): Promise<FieldErrors> {
  if (response.status !== 422) return {}
  try {
    const body = (await response.json()) as { errors?: FieldErrors }
    return body.errors ?? {}
  } catch {
    return {}
  }
}

export async function csrf(): Promise<void> {
  await request('/sanctum/csrf-cookie')
}

export async function login(email: string, password: string): Promise<User> {
  await csrf()
  const response = await request('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  return (await response.json()) as User
}

export interface SignUpForm {
  name: string
  email: string
  password: string
  age_confirmed: boolean
}

/** Creates a customer account and logs it in (C-002). */
export async function register(form: SignUpForm): Promise<User> {
  await csrf()
  const response = await request('/api/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(form),
  })
  return (await response.json()) as User
}

/** The logged-in user, or null for a guest. */
export async function me(): Promise<User | null> {
  try {
    return (await (await request('/api/me')).json()) as User
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'unauthenticated') return null
    throw error
  }
}

export async function logout(): Promise<void> {
  await request('/api/logout', { method: 'POST' })
}
