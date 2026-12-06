// Romanian, the default language (D-005). Same keys as en.ts, checked by TypeScript.
export const ro = {
  'app.title': 'Comenzi cofetărie',
  'app.loading': 'Se încarcă…',
  'lang.label': 'Limba',
  'login.title': 'Autentificare',
  'login.email': 'Email',
  'login.password': 'Parolă',
  'login.submit': 'Intră în cont',
  'login.submitting': 'Se verifică…',
  'home.hello': 'Bună, {name}',
  'home.role': 'Rol: {role}',
  'home.logout': 'Ieși din cont',
  'role.customer': 'Client',
  'role.confectioner': 'Cofetar',
  'role.courier': 'Curier',
  'role.owner': 'Proprietar',
  'error.invalid_credentials': 'Emailul sau parola nu sunt corecte. Verifică-le și încearcă din nou.',
  'error.too_many_attempts': 'Prea multe încercări. Așteaptă un minut și încearcă din nou.',
  'error.forbidden': 'Nu ai acces aici. Deschide aplicația de la adresa ei.',
  'error.session_expired': 'Sesiunea a expirat. Reîncarcă pagina și încearcă din nou.',
  'error.unauthenticated': 'Nu mai ești autentificat. Intră din nou în cont.',
  'error.server': 'A apărut o eroare pe server. Încearcă din nou peste câteva minute.',
  'error.network': 'Nu ne putem conecta. Verifică internetul și încearcă din nou.',
} as const

export type MessageKey = keyof typeof ro
