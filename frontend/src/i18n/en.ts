import type { MessageKey } from './ro'

// English. Exactly the keys of ro.ts: a missing or extra key fails the build.
export const en: Record<MessageKey, string> = {
  'app.title': 'Cake shop orders',
  'app.loading': 'Loading…',
  'lang.label': 'Language',
  'login.title': 'Log in',
  'login.email': 'Email',
  'login.password': 'Password',
  'login.submit': 'Log in',
  'login.submitting': 'Checking…',
  'home.hello': 'Hello, {name}',
  'home.role': 'Role: {role}',
  'home.logout': 'Log out',
  'role.customer': 'Customer',
  'role.confectioner': 'Confectioner',
  'role.courier': 'Courier',
  'role.owner': 'Owner',
  'error.invalid_credentials': 'The email or password is not correct. Check them and try again.',
  'error.too_many_attempts': 'Too many attempts. Wait a minute and try again.',
  'error.forbidden': 'You have no access here. Open the app from its own address.',
  'error.session_expired': 'Your session expired. Reload the page and try again.',
  'error.unauthenticated': 'You are no longer logged in. Log in again.',
  'error.server': 'Something went wrong on the server. Try again in a few minutes.',
  'error.network': 'We cannot connect. Check your internet connection and try again.',
}
