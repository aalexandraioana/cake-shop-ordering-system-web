// App screenshots for the UI definition of done (Q-012). Run through scripts/screenshots.sh.
// Every screen in light and dark, at the smallest (390 px) and largest (1440 px) supported widths.
// Checks: no horizontal scroll, and with reduced motion everything is visible at once.
const { chromium } = require('playwright-core')

// Optional names of screen groups (the keys of GROUPS, at the end); none means all.
const [, , base, out, ...only] = process.argv
// The test accounts' passwords, from .env (TEST_PASSWORD_<ROLE>); never written anywhere.
const ROLES = ['customer', 'confectioner', 'owner', 'courier']
const passwords = Object.fromEntries(ROLES.map((r) => [r, process.env[`SHOT_PASSWORD_${r.toUpperCase()}`]]))
const sizes = [
  ['mobile', 390, 844],
  ['desktop', 1440, 900],
]
const problems = []

async function shoot(browser, id, theme, open, storageState, fullPage = true) {
  for (const [tag, width, height] of sizes) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, storageState })
    const page = await context.newPage()
    await open(page)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(3500) // let the entrance animations finish
    const sx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (sx > 0) problems.push(`${id} ${theme} ${tag}: horizontal scroll ${sx}px`)
    const file = tag === 'desktop' ? `${id}.${theme}.png` : `${id}.${theme}.${tag}.png`
    await page.screenshot({ path: `${out}/${file}`, fullPage })
    await context.close()
  }
}

async function loginAs(page, role) {
  await page.goto(`${base}/autentificare`)
  await page.getByLabel('Email').fill(`${role}@cake.test`)
  await page.getByLabel('Parolă').fill(passwords[role])
  await page.getByRole('button', { name: 'Intră în cont' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/autentificare'))
  await page.getByRole('heading', { level: 1 }).waitFor()
}

// DS-cake-signup: the empty form, then its error states. Sign-up allows 5 a minute per IP and would create
// accounts, so the error states answer /api/register with the server's own 422 codes (C-002) instead.
async function signup(browser, theme) {
  const page = (p) => p.goto(`${base}/cont-nou`)
  await shoot(browser, 'DS-cake-signup', theme, page)
  const refused = (errors) => async (p) => {
    await p.route('**/api/register', (r) => r.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ message: 'invalid', errors }) }))
    await page(p)
    await p.getByLabel('Nume').fill('Ioana Pop')
    await p.getByLabel('Email').fill('ioana@example.ro')
    await p.getByLabel('Parolă').fill('tortcuvisine')
    await p.getByRole('button', { name: 'Creează contul' }).click()
    await p.locator('.alert, .field-error').first().waitFor()
  }
  await shoot(browser, 'DS-cake-signup-error', theme, refused({ email: ['taken'] }))
  await shoot(browser, 'DS-cake-signup-age', theme, refused({ age_confirmed: ['accepted'] }))
  await shoot(browser, 'DS-cake-signup-password', theme, refused({ password: ['mixed', 'numbers'] }))

  // Plan 10b (D-021): after sign-up, check your email; the answers are the server's (C-002), no account is made.
  const sent = (resend) => async (p) => {
    await p.route('**/api/register', (r) => r.fulfill({ status: 201, json: { id: 99, name: 'Ioana Pop', email: 'ioana.pop@exemplu.ro', role: 'customer', email_verified: false } }))
    if (resend) await p.route('**/api/email/resend', resend)
    await page(p)
    await p.getByLabel('Nume').fill('Ioana Pop')
    await p.getByLabel('Email').fill('ioana.pop@exemplu.ro')
    await p.getByLabel('Parolă').fill('Tort-cu-visine9')
    await p.getByLabel('Am cel puțin 16 ani').check()
    await p.getByRole('button', { name: 'Creează contul' }).click()
    await p.getByRole('heading', { name: 'Verifică emailul' }).waitFor()
    if (resend) {
      await p.getByRole('button', { name: 'Trimite din nou' }).click()
      await p.locator('.resend-status:not(:empty)').waitFor()
    }
  }
  await shoot(browser, 'DS-cake-signup-sent', theme, sent())
  await shoot(browser, 'DS-cake-signup-sent-again', theme, sent((r) => r.fulfill({ status: 204 })))
  await shoot(browser, 'DS-cake-signup-limit', theme, sent((r) => r.fulfill({ status: 429, headers: { 'Retry-After': '50000' }, body: '' })))
  // /confirmare-email, the page the email's link opens (as a guest, as on another device).
  const link = (status) => async (p) => {
    await p.route('**/api/email/verify/**', (r) => r.fulfill(status === 204 ? { status } : { status, json: { message: 'invalid_link' } }))
    await p.goto(`${base}/confirmare-email?id=99&hash=${'a'.repeat(40)}&expires=1&signature=proba`)
    await p.getByRole('heading', { name: status === 204 ? 'Adresa e confirmată' : 'Linkul a expirat' }).waitFor()
  }
  await shoot(browser, 'DS-cake-signup-confirmed', theme, link(204))
  await shoot(browser, 'DS-cake-signup-expired', theme, link(403))
}

// DS-cake-catalog, DS-cake-order, DS-cake-box. The shop's menu is not in yet (Q-017), so the browser answers
// /api/catalog and the estimates with sample products, named as samples; nothing is stored anywhere (C-003 shapes).
const SAMPLE = [
  { id: 1, category: 'cake', unit: 'cake', name: 'Tort de probă', description: 'Text de probă pentru descriere: blatul, crema și decorul.', price_per_100g: '12.50', box_weight_g: null, photo_url: null },
  { id: 2, category: 'cake', unit: 'cake', name: 'Tort de probă cu un nume mai lung, pe două rânduri', description: null, price_per_100g: '14.00', box_weight_g: null, photo_url: null },
  { id: 3, category: 'prajituri', unit: 'box', name: 'Prăjituri de probă', description: 'Text de probă: ce conține o cutie.', price_per_100g: '9.00', box_weight_g: 600, photo_url: null },
  { id: 4, category: 'tarte', unit: 'box', name: 'Tarte de probă', description: null, price_per_100g: '10.00', box_weight_g: 500, photo_url: null },
  { id: 5, category: 'eclere', unit: 'box', name: 'Eclere de probă', description: null, price_per_100g: '11.00', box_weight_g: 500, photo_url: null },
  { id: 6, category: 'saratele', unit: 'box', name: 'Sărățele de probă', description: null, price_per_100g: '12.00', box_weight_g: 250, photo_url: null },
]
// Single pieces (DS-cake-piece, plan 20b): priced each, shown only in the screens' "pieces" states.
const PIECES = [
  { id: 7, category: 'bucata', unit: 'piece', name: 'Bucată de probă', description: 'Text de probă: ce conține o bucată. O bucată: 40 g.', price_per_100g: null, price_per_piece: '6.90', box_weight_g: null, photo_url: null },
  { id: 8, category: 'bucata', unit: 'piece', name: 'Altă bucată de probă', description: null, price_per_100g: null, price_per_piece: '18.00', box_weight_g: null, photo_url: null },
]
const WITH_PIECES = [...SAMPLE, ...PIECES]
async function sampleApi(p, products = SAMPLE) {
  await p.route('**/api/catalog', (r) => r.fulfill({ json: { notice_days: 2, busy_notice_days: 4, products } }))
  await p.route('**/api/catalog/*/estimate?*', (r) => {
    const q = new URL(r.request().url()).searchParams
    const id = Number(r.request().url().match(/catalog\/(\d+)/)[1])
    const product = WITH_PIECES.find((x) => x.id === id)
    const lei = (b) => (b / 100).toFixed(2)
    if (q.has('pieces')) {
      const each = Math.round(Number(product.price_per_piece) * 100)
      return r.fulfill({ json: { price_per_100g: null, price_per_piece: product.price_per_piece, extras: '0.00', estimate: lei(each * Number(q.get('pieces'))) } })
    }
    const price = Math.round(Number(product.price_per_100g) * 100)
    const grams = q.has('boxes') ? product.box_weight_g * Number(q.get('boxes')) : Number(q.get('weight_g'))
    const extras = q.get('figurines') === '1' ? 3500 : 0
    r.fulfill({ json: { price_per_100g: product.price_per_100g, price_per_piece: null, extras: lei(extras), estimate: lei(Math.round((price * grams) / 100) + extras) } })
  })
}
// Brings every .on-scroll element in (they appear as they enter the screen), then goes back to the top.
async function scrollThrough(p) {
  await p.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)) }
    window.scrollTo(0, 0)
  })
}
async function catalog(browser, theme) {
  await shoot(browser, 'DS-cake-catalog', theme, async (p) => {
    await sampleApi(p)
    await p.goto(`${base}/catalog`)
    await p.getByRole('heading', { level: 2, name: 'Tort de probă', exact: true }).waitFor()
    await scrollThrough(p)
  })
  await shoot(browser, 'DS-cake-catalog-empty', theme, async (p) => {
    await sampleApi(p, [])
    await p.goto(`${base}/catalog`)
    await p.getByText('Meniul cofetăriei apare aici în curând.').waitFor()
    await scrollThrough(p)
  })
  const product = (id, after) => async (p) => {
    await sampleApi(p)
    await p.goto(`${base}/catalog/${id}`)
    await p.getByText(/≈ [\d,]+ lei/).waitFor()
    if (after) await after(p)
    await scrollThrough(p)
  }
  const add = async (p) => {
    await p.getByRole('button', { name: 'Adaugă în comandă' }).click()
    await p.getByText('Adăugat în comandă').waitFor()
  }
  await shoot(browser, 'DS-cake-order', theme, product(1))
  await shoot(browser, 'DS-cake-order-added', theme, product(1, async (p) => {
    await p.getByLabel(/Figurine sau design special/).check()
    await p.getByText('≈ 285,00 lei').waitFor()
    await add(p)
  }))
  // Changing a cake of the order (DS-cake-order ?state=edit): a sample line and its photo, put in this browser only.
  const line = { key: 'linie-de-proba', product_id: 1, weight_g: 2500, message: 'Mesaj de probă', figurines: true, notes: 'Observații de probă.', photo: true }
  await shoot(browser, 'DS-cake-order-edit', theme, async (p) => {
    await sampleApi(p)
    await p.goto(`${base}/catalog`)
    await p.evaluate(async (l) => {
      localStorage.setItem('cake.basket.v1', JSON.stringify([l]))
      await new Promise((resolve, reject) => {
        const open = indexedDB.open('cake-basket', 1)
        open.onupgradeneeded = () => open.result.createObjectStore('photos')
        open.onsuccess = () => {
          const tx = open.result.transaction('photos', 'readwrite')
          tx.objectStore('photos').put(new File([new Uint8Array([1])], 'fotografie-de-proba.jpg', { type: 'image/jpeg' }), l.key)
          tx.oncomplete = () => { open.result.close(); resolve() }
          tx.onerror = () => reject(tx.error)
        }
        open.onerror = () => reject(open.error)
      })
    }, line)
    await p.goto(`${base}/catalog/1?linie=${line.key}`)
    await p.getByText('Aleasă: fotografie-de-proba.jpg').waitFor()
    await p.getByText('≈ 347,50 lei').waitFor()
    await scrollThrough(p)
  }, passwords.customer ? await sessionOf(browser, 'customer') : undefined)
  await shoot(browser, 'DS-cake-box', theme, product(3))
  await shoot(browser, 'DS-cake-box-added', theme, product(3, add))
  // Single pieces: last in the catalog; the piece page with its exact price, after adding 6, and with a number not possible.
  await shoot(browser, 'DS-cake-catalog-pieces', theme, async (p) => {
    await sampleApi(p, WITH_PIECES)
    await p.goto(`${base}/catalog`)
    await p.getByRole('heading', { level: 2, name: 'Bucată de probă', exact: true }).waitFor()
    await scrollThrough(p)
  })
  const piece = (after) => async (p) => {
    await sampleApi(p, WITH_PIECES)
    await p.goto(`${base}/catalog/7`)
    await p.locator('dd.total', { hasText: '6,90 lei' }).waitFor()
    if (after) await after(p)
    await scrollThrough(p)
  }
  const pieces = (p, n) => p.getByRole('textbox', { name: 'Câte bucăți' }).fill(n)
  await shoot(browser, 'DS-cake-piece', theme, piece())
  await shoot(browser, 'DS-cake-piece-added', theme, piece(async (p) => {
    await pieces(p, '6')
    await p.locator('dd.total', { hasText: '41,40 lei' }).waitFor()
    await add(p)
  }))
  await shoot(browser, 'DS-cake-piece-error', theme, piece(async (p) => {
    await pieces(p, '0')
    await p.getByRole('alert').waitFor()
  }))
}

// One login per role per run (the login allows 5 attempts a minute, C-002); the shots reuse its session.
const sessions = {}
async function sessionOf(browser, role) {
  if (!sessions[role]) {
    const context = await browser.newContext()
    await loginAs(await context.newPage(), role)
    sessions[role] = await context.storageState()
    await context.close()
  }
  return sessions[role]
}

// DS-cake-shell: the header of each role on its start page, the open menus, and the 404 page.
async function shell(browser, theme) {
  const start = async (p) => { await boardApi(p); await routeApi(p, (r) => r.fulfill({ json: routeWith() })); await p.goto(base); await p.getByRole('heading', { level: 1 }).waitFor(); await scrollThrough(p) }
  await shoot(browser, 'DS-cake-shell-guest', theme, start)
  for (const role of ROLES) {
    if (passwords[role]) await shoot(browser, `DS-cake-shell-${role}`, theme, start, await sessionOf(browser, role))
  }
  if (!passwords.owner) return
  const owner = await sessionOf(browser, 'owner')
  await shoot(browser, 'DS-cake-shell-open', theme, async (p) => {
    await start(p)
    const wide = p.viewportSize().width >= 900
    await p.getByRole('button', { name: wide ? 'Contul meu' : 'Meniu' }).click()
  }, owner)
  await shoot(browser, 'DS-cake-shell-404', theme, async (p) => {
    await p.goto(`${base}/nu-exista`)
    await p.getByRole('heading', { name: 'Pagina nu există' }).waitFor()
  }, owner)
}

// DS-cake-products: the owner's menu, every state of the mock. As for the catalog, the browser answers /api/menu with
// the samples (PATTERN-007); the photo is a plain drawing, not one of the shop's.
const SAMPLE_PHOTO = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#f1e6d6"/><stop offset="1" stop-color="#c9a46a"/></linearGradient></defs><rect width="400" height="500" fill="url(#g)"/></svg>'
const MENU = WITH_PIECES.map((p) => ({ ...p, active: p.id !== 4, photo_url: p.id === 2 ? null : '/storage/products/proba.svg' }))
async function products(browser, theme) {
  if (!passwords.owner) return
  const owner = await sessionOf(browser, 'owner')
  const state = (id, after, menu = (r) => r.fulfill({ json: { products: MENU } })) =>
    shoot(browser, `DS-cake-products${id}`, theme, async (p) => {
      await p.route('**/storage/products/proba.svg', (r) => r.fulfill({ contentType: 'image/svg+xml', body: SAMPLE_PHOTO }))
      await p.route('**/api/menu', menu)
      await p.goto(`${base}/produse`)
      await after(p)
    }, owner)
  const open = (p, name) => p.getByRole('button', { name: `Modifică: ${name}`, exact: true }).click()
  const save = (p) => p.getByRole('button', { name: 'Salvează' }).click()
  // The server's answer to an edit of product `id`: the product as it was, or an error.
  const answer = (p, id, r) => p.route(`**/api/menu/${id}`, r ?? ((x) => x.fulfill({ json: MENU.find((m) => m.id === id) })))

  await state('', (p) => p.getByRole('heading', { level: 3, name: 'Tarte de probă' }).waitFor())
  await state('-empty', (p) => p.getByText('Încă nu ai niciun produs.').waitFor(), (r) => r.fulfill({ json: { products: [] } }))
  await state('-loading', (p) => p.getByRole('status').waitFor(), () => {})
  await state('-load-error', (p) => p.getByRole('alert').waitFor(), (r) => r.fulfill({ status: 500, json: {} }))
  await state('-new', (p) => p.getByRole('button', { name: 'Adaugă un produs' }).click())
  await state('-edit', (p) => open(p, 'Tort de probă'))
  await state('-box', (p) => open(p, 'Prăjituri de probă'))
  await state('-piece', (p) => open(p, 'Bucată de probă'))
  await state('-piece-new', async (p) => {
    await p.getByRole('button', { name: 'Adaugă un produs' }).click()
    await p.getByRole('combobox', { name: 'Categorie' }).selectOption('bucata')
  })
  await state('-errors', async (p) => {
    await answer(p, 3, (r) => r.fulfill({ status: 422, json: { message: 'required', errors: { name: ['required'], price_per_100g: ['price'], box_weight_g: ['required'] } } }))
    await open(p, 'Prăjituri de probă')
    await p.getByLabel('Nume', { exact: true }).fill('')
    await p.getByLabel('Preț').fill('0')
    await p.getByLabel('Greutatea unei cutii').fill('')
    await p.getByLabel(/fotografi/i).setInputFiles({ name: 'meniu.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') })
    await save(p)
    await p.getByRole('alert').waitFor()
  })
  await state('-saving', async (p) => {
    await answer(p, 1, () => {})
    await open(p, 'Tort de probă')
    await save(p)
  })
  await state('-saved', async (p) => {
    await answer(p, 1)
    await open(p, 'Tort de probă')
    await save(p)
    await p.getByRole('status').waitFor()
  })
  await state('-photo-error', async (p) => {
    await answer(p, 2)
    await p.route('**/api/menu/2/photo', (r) => r.fulfill({ status: 500, json: {} }))
    await open(p, 'Tort de probă cu un nume mai lung, pe două rânduri')
    await p.getByLabel(/fotografi/i).setInputFiles({ name: 'tort.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') })
    await p.getByText('Aleasă: tort.png').waitFor()
    await save(p)
    await p.getByRole('alert').waitFor()
  })
  // On a small screen the list is not there while the form is open, so this state is a wide one only.
  await state('-unsaved', async (p) => {
    await open(p, 'Tort de probă')
    await p.getByLabel('Nume', { exact: true }).fill('Tort de probă nou')
    if (p.viewportSize().width < 1100) return
    await open(p, 'Prăjituri de probă')
    await p.getByRole('alert').waitFor()
  })
}

// DS-cake-checkout: every state of the mock, for a logged-in customer. The browser answers the catalog, the preview, the
// address check and the order with samples in C-005's and C-007's shapes (PATTERN-007): no order is placed.
const CHECKOUT_LINES = [
  { key: 'tort-de-proba', product_id: 1, weight_g: 2000, message: 'Mesaj de probă', figurines: true, notes: '' },
  { key: 'cutie-de-proba', product_id: 3, boxes: 2, notes: '' },
]
// Today is Monday 21 December 2026 in the samples.
function checkoutDays(fulfilment, reasonOf = () => null) {
  const special = { '2026-12-24': 'no_delivery', '2026-12-25': 'closed', '2026-12-26': 'full' }
  return Array.from({ length: 61 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 11, 21 + i))
    const date = d.toISOString().slice(0, 10)
    const day = d.getUTCDay()
    const own = fulfilment === 'pickup' && special[date] === 'no_delivery' ? null : special[date]
    const reason = reasonOf(date) ?? (i < 2 ? 'too_soon' : day === 1 ? 'monday' : (own ?? null))
    const hours = day === 1 ? [null, null] : fulfilment === 'delivery' ? (day === 0 ? ['10:00', '13:00'] : ['12:00', '15:00']) : day === 0 ? ['10:00', '14:00'] : ['10:00', '18:00']
    return { date, reason, from: hours[0], to: hours[1] }
  })
}
async function checkout(browser, theme) {
  if (!passwords.customer) return
  const customer = await sessionOf(browser, 'customer')
  const never = () => {}
  const wait = (p, text) => p.getByText(text, { exact: true }).waitFor()
  // `api`: how this state's server answers differ from an order that goes well.
  const state = (id, after, api = {}) => () =>
    shoot(browser, `DS-cake-checkout${id}`, theme, async (p) => {
      let filled = false
      await sampleApi(p, api.products)
      // Plan 10b: the logged-in customer, as one whose address is still to confirm.
      if (api.unconfirmed) await p.route('**/api/me', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, json: { ...(await res.json()), email_verified: false } }) })
      if (api.resend) await p.route('**/api/email/resend', (r) => r.fulfill({ status: 204 }))
      if (api.catalog) await p.route('**/api/catalog', api.catalog)
      await p.route('**/api/orders/preview', api.preview ?? ((r) => {
        const { fulfilment, items } = r.request().postDataJSON()
        const priced = items.map((i) =>
          i.pieces ? { price_per_100g: null, price_per_piece: '6.90', extras: '0.00', estimate: (6.9 * i.pieces).toFixed(2) }
            : i.boxes ? { price_per_100g: '9.00', price_per_piece: null, extras: '0.00', estimate: (54 * i.boxes).toFixed(2) }
              : { price_per_100g: '12.50', price_per_piece: null, extras: '35.00', estimate: '285.00' })
        const reasonOf = api.full ? () => 'full' : (d) => (filled && d === '2026-12-23' ? 'full' : null)
        r.fulfill({ json: { items: priced, estimate: priced.reduce((sum, i) => sum + Number(i.estimate), 0).toFixed(2), days: checkoutDays(fulfilment, reasonOf) } })
      }))
      await p.route('**/api/address-check', api.address ?? ((r) => r.fulfill({ json: { in_zone: true, zone: 'Cisnădie', matched: 'Strada de probă, Cisnădie' } })))
      await p.route('**/api/orders', (r) => {
        filled = true
        if (api.order) return api.order(r)
        const order = JSON.parse(r.request().postData().match(/\{"request_id".*\}/)[0])
        const { from, to } = checkoutDays(order.fulfilment).find((d) => d.date === order.fulfilment_date)
        return r.fulfill({ status: 201, json: { id: 128, status: 'confirmed', fulfilment: order.fulfilment, fulfilment_date: order.fulfilment_date, from, to, address: order.address, estimate: '393.00' } })
      })
      await p.addInitScript((lines) => localStorage.setItem('cake.basket.v1', JSON.stringify(lines)), api.lines ?? CHECKOUT_LINES)
      await p.goto(`${base}/comanda`)
      await after(p)
      await scrollThrough(p)
    }, customer)
  const address = async (p, text = 'Str. de probă 10, Cisnădie') => {
    await p.getByLabel('Adresa de livrare').fill(text)
    await p.getByLabel('Adresa de livrare').blur()
  }
  const fill = async (p, pickup = false) => {
    if (pickup) await p.getByText('Ridicare', { exact: true }).click()
    else { await address(p); await wait(p, 'Livrăm aici') }
    await p.getByLabel('Telefon').fill('0722 000 000')
    await p.getByRole('button', { name: /^miercuri, 23 decembrie/ }).click()
  }
  const send = (p) => p.getByRole('button', { name: 'Trimite comanda' }).click()
  const filled = async (p) => { await fill(p); await send(p) }
  const total = (p) => p.getByText('≈ 393,00 lei').waitFor()

  const shots = [
    state('', async (p) => { await fill(p, true); await total(p) }),
    // Plan 10b (D-021): an address still to confirm sees the price and days, but cannot send.
    state('-unverified', async (p) => { await fill(p, true); await total(p); await p.getByText('Confirmă-ți adresa de email').waitFor() }, { unconfirmed: true }),
    state('-unverified-sent', async (p) => { await fill(p, true); await total(p); await p.getByRole('button', { name: 'Trimite din nou' }).click(); await p.getByText('Ți-am trimis încă un email', { exact: false }).waitFor() }, { unconfirmed: true, resend: true }),
    state('-empty', (p) => wait(p, 'Comanda ta e goală.'), { lines: [] }),
    state('-error', async (p) => { await total(p); await address(p, 'Str. de probă 12, Avrig'); await p.getByText('Adresă în afara zonei').waitFor() }, { address: (r) => r.fulfill({ json: { in_zone: false, zone: null, matched: 'Strada de probă, Avrig' } }) }),
    state('-start', total),
    state('-loading', (p) => p.getByRole('status').waitFor(), { catalog: never }),
    state('-load-error', (p) => p.getByRole('alert').waitFor(), { catalog: (r) => r.fulfill({ status: 500, json: {} }) }),
    state('-address-checking', async (p) => { await total(p); await address(p); await wait(p, 'Verificăm adresa…') }, { address: never }),
    state('-address-ok', async (p) => { await fill(p); await total(p) }),
    state('-address-unknown', async (p) => { await total(p); await address(p); await p.getByText('Nu am găsit strada').waitFor() }, { address: (r) => r.fulfill({ status: 422, json: { message: 'not_found', errors: { address: ['not_found'] } } }) }),
    state('-address-down', async (p) => { await total(p); await address(p); await p.getByText('Nu putem verifica adresa acum').waitFor() }, { address: (r) => r.fulfill({ status: 503, json: { message: 'unavailable' } }) }),
    state('-dates-loading', (p) => wait(p, 'Căutăm zilele libere…'), { preview: never }),
    state('-dates-none', (p) => p.getByText('Nicio zi liberă').waitFor(), { full: true }),
    state('-date-filled', async (p) => { await filled(p); await p.getByText('Ziua aleasă tocmai s-a ocupat').waitFor(); await total(p) }, {
      order: (r) => r.fulfill({ status: 422, json: { message: 'not_feasible', errors: { fulfilment_date: ['full'] }, categories: ['prajituri'], alternatives: ['2026-12-27', '2026-12-29', '2026-12-30', '2026-12-31'] } }),
    }),
    state('-product-gone', (p) => p.getByText('Nu se mai vinde').waitFor(), { products: SAMPLE.slice(1) }),
    state('-photo', async (p) => { await filled(p); await p.getByText('Fotografia nu se poate trimite').waitFor() }, { lines: [{ ...CHECKOUT_LINES[0], photo: true }, CHECKOUT_LINES[1]] }),
    state('-fields', async (p) => { await total(p); await p.getByLabel('Telefon').fill('0722'); await send(p); await p.getByText('Comanda nu s-a trimis').waitFor() }),
    state('-sending', async (p) => { await filled(p); await wait(p, 'Se trimite…') }, { order: never }),
    state('-no-answer', async (p) => { await filled(p); await p.getByText('Nu am primit răspuns').waitFor() }, { order: (r) => r.abort() }),
    state('-placed', async (p) => { await filled(p); await p.getByRole('heading', { name: 'Comanda e confirmată' }).waitFor() }),
    state('-pieces', (p) => p.getByText('≈ 434,40 lei').waitFor(), { products: WITH_PIECES, lines: [...CHECKOUT_LINES, { key: 'bucata-de-proba', product_id: 7, pieces: 6, notes: '' }] }),
    // An order of pieces only has an exact price (Q-028, plan 20c).
    state('-pieces-only', (p) => p.locator('dd.total', { hasText: '41,40 lei' }).waitFor(), { products: WITH_PIECES, lines: [{ key: 'bucata-de-proba', product_id: 7, pieces: 6, notes: '' }] }),
    state('-pieces-only-placed', async (p) => { await filled(p); await p.getByRole('heading', { name: 'Comanda e confirmată' }).waitFor() }, {
      products: WITH_PIECES, lines: [{ key: 'bucata-de-proba', product_id: 7, pieces: 6, notes: '' }],
      order: (r) => {
        const order = JSON.parse(r.request().postData().match(/\{"request_id".*\}/)[0])
        return r.fulfill({ status: 201, json: { id: 128, status: 'confirmed', fulfilment: order.fulfilment, fulfilment_date: order.fulfilment_date, from: '12:00', to: '15:00', address: order.address, estimate: '41.40' } })
      },
    }),
    state('-placed-pickup', async (p) => { await fill(p, true); await send(p); await p.getByRole('heading', { name: 'Comanda e confirmată' }).waitFor() }),
  ]
  // Five at a time: there are many states, and each waits for the entrance animations.
  while (shots.length) await Promise.all(shots.splice(0, 5).map((shot) => shot()))
}

// DS-cake-production: every state of the mock, with its placeholder orders (PATTERN-007); no real order or customer.
const none = { product: false, message: false, figurines: false }
const boardItem = (id, category, name, amount, over = {}) =>
  ({ id, category, name, weight_g: null, boxes: null, pieces: null, ...amount, message: null, figurines: false, notes: null, photo_url: null, ...over, done: { ...none, ...over.done } })
const boardOrder = (id, fulfilment, zone, items) =>
  ({ id, fulfilment, from: fulfilment === 'pickup' ? '10:00' : '12:00', to: fulfilment === 'pickup' ? '18:00' : '15:00', zone, items })
const LIMITS = { cake: 20, prajituri: 50, saratele: 50, bucata: 300 }
const capacityOf = (...used) => Object.entries(LIMITS).map(([category, capacity], i) => ({ category, used: used[i], capacity }))
const BOARD_PHOTO = '/api/production/items/3/photo'
const TODAYS = [
  boardOrder(1041, 'pickup', null, [boardItem(1, 'cake', 'Nume tort', { weight_g: 2500 }, { message: 'La mulți ani!', done: { product: true } })]),
  boardOrder(1038, 'delivery', 'Șelimbăr', [boardItem(3, 'cake', 'Nume tort cu un nume mai lung, pe două rânduri', { weight_g: 3000 },
    { message: 'Pentru cea mai bună bunică din lume, cu drag de la toți nepoții', figurines: true, notes: 'Fără nuci, vă rog.', photo_url: BOARD_PHOTO, done: { product: true, message: true } })]),
  boardOrder(1040, 'delivery', 'Sibiu', [boardItem(4, 'eclere', 'Nume ecler', { boxes: 2 }, { done: { product: true } })]),
]
const SEVERAL = boardOrder(1042, 'delivery', 'Cisnădie', [
  boardItem(5, 'cake', 'Nume tort', { weight_g: 2000 }, { message: 'La mulți ani!', figurines: true, notes: 'Fără nuci, vă rog.', photo_url: BOARD_PHOTO, done: { product: true } }),
  boardItem(6, 'eclere', 'Nume ecler', { boxes: 2 }, { done: { product: true } }),
  boardItem(7, 'tarte', 'Nume tartă', { boxes: 1 }, { notes: 'Jumătate cu fructe de pădure.' }),
  boardItem(10, 'bucata', 'Nume bucată', { pieces: 6 }),
])
const TOMORROWS = [
  boardOrder(1045, 'pickup', null, [boardItem(8, 'cake', 'Nume tort', { weight_g: 1500 }, { figurines: true })]),
  boardOrder(1044, 'delivery', 'Cisnădie', [boardItem(9, 'prajituri', 'Nume prăjitură', { boxes: 3 }, { notes: 'Pentru o aniversare la birou.' })]),
]
const boardOf = (today = TODAYS, tomorrow = TOMORROWS) => ({ days: [
  { date: '2026-12-08', fulfilment_date: '2026-12-09', capacity: today.length ? capacityOf(14, 50, 12, 126) : capacityOf(0, 0, 0, 0), orders: today },
  { date: '2026-12-09', fulfilment_date: '2026-12-10', capacity: tomorrow.length ? capacityOf(6, 18, 0, 6) : capacityOf(0, 0, 0, 0), orders: tomorrow },
] })
const pickupOf = (id, over) => ({ id, failed_delivery: false, picked_up_at: null, customer: 'Nume Client', recipient: null, email: 'client@example.ro', phone: '0722 000 000', items: [{ name: 'Nume tort', weight_g: 2000, boxes: null }], ...over })
const PICKUPS = { date: '2026-12-08', from: '10:00', to: '18:00', orders: [
  pickupOf(1025, { picked_up_at: '10:20' }),
  pickupOf(1029),
  pickupOf(1031, { customer: 'Nume Client cu un nume mai lung', recipient: 'Nume Destinatar', phone: '0733 000 000', email: 'o.adresa.de.email.mai.lunga@example.ro',
    items: [{ name: 'Nume tort', weight_g: 3000, boxes: null }, { name: 'Nume ecler', weight_g: null, boxes: 2 }, { name: 'Nume tartă', weight_g: null, boxes: 1 }, { name: 'Nume bucată', weight_g: null, boxes: null, pieces: 6 }] }),
  pickupOf(1027, { failed_delivery: true, phone: '0744 000 000', email: 'alt.client@example.ro', items: [{ name: 'Nume prăjitură', weight_g: null, boxes: 3 }] }),
] }
async function boardApi(p, board = (r) => r.fulfill({ json: boardOf() }), pickups = PICKUPS) {
  await p.route('**/api/production', board)
  await p.route('**/api/production/items/*/photo', (r) => r.fulfill({ contentType: 'image/svg+xml', body: SAMPLE_PHOTO }))
  await p.route('**/api/pickups', (r) => r.fulfill({ json: pickups }))
}
async function production(browser, theme) {
  if (!passwords.owner || !passwords.confectioner) return
  const sessions = { confectioner: await sessionOf(browser, 'confectioner'), owner: await sessionOf(browser, 'owner') }
  // One day at a time on a phone, both side by side on a computer.
  const shown = async (p) => {
    await p.locator('.day').first().waitFor()
    const visible = await p.locator('.day:visible').count()
    if (visible !== (p.viewportSize().width < 1100 ? 1 : 2)) problems.push(`DS-cake-production ${theme}: ${visible} days shown at ${p.viewportSize().width}px`)
  }
  const state = (id, after = shown, { role = 'confectioner', board, pickups } = {}) => () =>
    shoot(browser, `DS-cake-production${id}`, theme, async (p) => {
      await boardApi(p, board, pickups)
      await p.goto(`${base}/productie`)
      await after(p)
      if (id !== '-photo') await scrollThrough(p)
    }, sessions[role])
  const answers = (today, tomorrow) => ({ board: (r) => r.fulfill({ json: boardOf(today, tomorrow) }) })
  const refuse = (p, url) => p.route(url, (r) => r.fulfill({ status: 500, json: {} }))
  const shots = [
    state(''),
    state('-empty', async (p) => {
      await shown(p)
      if (p.viewportSize().width < 1100) await p.getByRole('tab', { name: /Mâine/ }).click()
    }, answers(TODAYS, [])),
    state('-empty-today', shown, answers([])),
    state('-multi', shown, answers([SEVERAL, ...TODAYS])),
    state('-photo', async (p) => {
      await p.getByRole('button', { name: 'Deschide fotografia de inspirație' }).click()
      await p.getByRole('dialog').waitFor()
    }),
    state('-tick-error', async (p) => {
      await refuse(p, '**/api/production/items/1')
      await p.getByRole('checkbox', { name: /La mulți ani!/ }).click()
      await p.getByRole('alert').waitFor()
    }),
    state('-tick-changed', async (p) => {
      await p.route('**/api/production/items/1', (r) => r.fulfill({ status: 409, json: { message: 'changed' } }))
      await p.getByRole('checkbox', { name: /La mulți ani!/ }).click()
      await p.getByRole('alert').waitFor()
    }),
    state('-loading', (p) => p.getByRole('status').waitFor(), { board: () => {} }),
    state('-load-error', (p) => p.getByRole('alert').waitFor(), { board: (r) => r.fulfill({ status: 500, json: {} }) }),
    state('-stale', async (p) => {
      await shown(p)
      await refuse(p, '**/api/production')
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await p.getByRole('alert').waitFor()
    }),
    state('-owner', shown, { role: 'owner' }),
    state('-owner-late', shown, { role: 'owner', pickups: { ...PICKUPS, orders: [pickupOf(1019, { since: '2026-12-06', phone: '0755 000 000' }), ...PICKUPS.orders] } }),
    state('-owner-empty', shown, { role: 'owner', pickups: { date: '2026-12-07', from: null, to: null, orders: [] } }),
    state('-owner-error', async (p) => {
      await refuse(p, '**/api/pickups/1029')
      await p.getByRole('button', { name: 'A fost ridicată' }).first().click()
      await p.getByRole('alert').waitFor()
    }, { role: 'owner' }),
  ]
  while (shots.length) await Promise.all(shots.splice(0, 5).map((shot) => shot()))
}

// DS-cake-my-orders: a customer's own orders, every state of the mock but "open", which is a line of the first one opened.
// The browser answers the list and the cancelling with samples in C-007's shapes (PATTERN-007): no order is cancelled.
const MY_CAKE = { name: 'Tort de probă', weight_g: 2000, boxes: null, message: 'La mulți ani!', figurines: true, notes: null, photo: true, estimate: '285.00' }
const MY_BOX = { name: 'Prăjituri de probă', weight_g: null, boxes: 2, message: null, figurines: false, notes: null, photo: false, estimate: '108.00' }
const MY_PIECE = { name: 'Bucată de probă', weight_g: null, boxes: null, pieces: 6, message: null, figurines: false, notes: null, photo: false, estimate: '41.40' }
const MY_PICKUP = { id: 127, status: 'confirmed', fulfilment: 'pickup', fulfilment_date: '2026-12-22', from: '10:00', to: '18:00', pickup_until: '18:00', address: null, phone: '0722 000 000', recipient_name: null, estimate: '108.00', finished: false, can_change: false, change_until: '2026-12-20', items: [MY_BOX] }
const MY_DELIVERY = { ...MY_PICKUP, id: 128, fulfilment: 'delivery', fulfilment_date: '2026-12-24', from: '12:00', to: '15:00', address: 'Strada de probă 10, Cisnădie', recipient_name: 'Destinatar de probă', estimate: '393.00', can_change: true, change_until: '2026-12-22', items: [MY_CAKE, MY_BOX] }
const MY_FINISHED = [
  { ...MY_DELIVERY, id: 119, status: 'delivered', fulfilment_date: '2026-12-18', estimate: '285.00', finished: true, can_change: false, items: [MY_CAKE] },
  { ...MY_PICKUP, id: 112, status: 'picked_up', fulfilment_date: '2026-11-21', finished: true },
  { ...MY_PICKUP, id: 108, status: 'cancelled', fulfilment_date: '2026-11-12', finished: true },
]
const MY_ORDERS = [MY_PICKUP, MY_DELIVERY, ...MY_FINISHED]
const MY_STATUSES = [
  { ...MY_DELIVERY, id: 131, status: 'on_the_way', fulfilment_date: '2026-12-21' },
  { ...MY_PICKUP, id: 132, status: 'ready_for_pickup', fulfilment_date: '2026-12-21' },
  { ...MY_DELIVERY, id: 133, status: 'unfulfilled', fulfilment_date: '2026-12-21' },
  { ...MY_DELIVERY, id: 130, status: 'in_production', fulfilment_date: '2026-12-22' },
].map((o) => ({ ...o, can_change: false }))
/** Plan 17: order 134, for Thursday 24, proposed for Tuesday 29. */
const MY_PROPOSAL = { ...MY_DELIVERY, id: 134, status: 'waiting_for_customer', fulfilment_date: '2026-12-29', change_until: '2026-12-27', items: [MY_CAKE], estimate: '285.00', proposal: { date: '2026-12-24', from: '12:00', to: '15:00', reason: 'no_delivery' } }
async function myOrders(browser, theme) {
  if (!passwords.customer) return
  const customer = await sessionOf(browser, 'customer')
  const shown = (p) => p.getByRole('heading', { level: 3 }).first().waitFor()
  /** `answers`: as a function, made again for each window size. */
  const state = (id, after = shown, answers = {}) => () =>
    shoot(browser, `DS-cake-my-orders${id}`, theme, async (p) => {
      const { list, cancel, accept, now = '2026-12-21T08:00:00Z' } = typeof answers === 'function' ? answers() : answers
      await p.clock.setFixedTime(new Date(now))
      await p.route('**/api/orders/134/accept', accept ?? ((r) => r.fulfill({ json: { ...MY_PROPOSAL, status: 'confirmed', proposal: undefined } })))
      await p.route('**/api/orders', list ?? ((r) => r.fulfill({ json: { orders: MY_ORDERS } })))
      await p.route('**/api/orders/*/cancel', cancel ?? ((r) => r.fulfill({ json: { ...MY_DELIVERY, status: 'cancelled', finished: true, can_change: false } })))
      await p.goto(`${base}/comenzile-mele`)
      await after(p)
    }, customer, !/^-cancel(ling|-|$)/.test(id)) // an open dialog covers the window, not the whole page
  const ask = (p) => p.getByRole('button', { name: 'Anulează comanda 128' }).click()
  const send = async (p) => {
    await ask(p)
    await p.getByRole('dialog').getByRole('button', { name: 'Anulează comanda' }).click()
  }
  const refused = async (p) => {
    await send(p)
    await p.getByRole('alert').waitFor()
  }
  const orders = (list) => ({ list: (r) => r.fulfill({ json: { orders: list } }) })
  const accept = (p) => p.getByRole('button', { name: 'Accept ziua propusă pentru comanda 134' }).click()
  const proposal = orders([MY_PROPOSAL])
  /** Accepted, refused or failed, as `role` says it; then the orders are `list`. */
  const answered = (role) => async (p) => {
    await accept(p)
    await p.getByRole(role).waitFor()
  }
  /** The server refuses with `message`; from then on the orders are `list`. */
  const conflict = (message, list) => () => {
    let orders = [MY_PROPOSAL, ...MY_FINISHED]
    return {
      list: (r) => r.fulfill({ json: { orders } }),
      accept: (r) => { orders = list; return r.fulfill({ status: 409, json: { message } }) },
    }
  }
  const unanswered = { ...MY_PROPOSAL, status: 'cancelled', proposal: undefined, unanswered: true, finished: true, can_change: false }
  const shots = [
    // Plan 17: another day proposed, and a pickup instead of a delivery.
    state('-proposal', shown, proposal),
    state('-proposal-closed', shown, orders([{ ...MY_PROPOSAL, fulfilment_date: '2026-12-23', change_until: '2026-12-21', proposal: { ...MY_PROPOSAL.proposal, reason: 'closed' } }])),
    state('-accepting', accept, { ...proposal, accept: () => {} }),
    state('-accept-error', answered('alert'), { ...proposal, accept: (r) => r.abort() }),
    state('-accept-late', async (p) => { await answered('status')(p); await p.getByRole('heading', { level: 3 }).waitFor({ state: 'detached' }) }, conflict('too_late', [unanswered, ...MY_FINISHED])),
    // Not in the mock: another day was proposed since the page was opened.
    state('-accept-changed', async (p) => { await answered('status')(p); await p.getByText('miercuri, 30 decembrie').waitFor() }, conflict('changed', [{ ...MY_PROPOSAL, fulfilment_date: '2026-12-30', change_until: '2026-12-28' }, ...MY_FINISHED])),
    state('-accepted', answered('status'), proposal),
    state('-no-answer', (p) => p.locator('summary').first().click(), orders([unanswered, ...MY_FINISHED])),
    state('-pickup-instead', shown, orders([{ ...MY_DELIVERY, id: 134, status: 'in_production', fulfilment: 'pickup', fulfilment_date: '2026-12-22', from: '10:00', to: '18:00', address: null, can_change: false, pickup_instead: true, items: [MY_CAKE], estimate: '285.00' }])),
    state(''),
    state('-open', (p) => p.locator('summary').first().click()),
    state('-statuses', shown, orders(MY_STATUSES)),
    state('-second-day', shown, orders([{ ...MY_PICKUP, id: 135, status: 'ready_for_pickup', collect: { date: '2026-12-23', until: '18:00', today: true } }])),
    state('-second-day-closed', shown, orders([{ ...MY_PICKUP, id: 136, status: 'ready_for_pickup', fulfilment_date: '2026-12-20', to: '14:00', pickup_until: '14:00', collect: { date: '2026-12-22', until: '18:00', today: false } }])),
    state('-not-collected', (p) => p.locator('summary').first().click(), orders([MY_PICKUP, MY_DELIVERY, { ...MY_PICKUP, id: 118, status: 'ready_for_pickup', fulfilment_date: '2026-12-19', finished: true }, ...MY_FINISHED])),
    state('-empty', (p) => p.getByText('Încă nu ai nicio comandă.').waitFor(), orders([])),
    state('-loading', (p) => p.getByRole('status').waitFor(), { list: () => {} }),
    state('-load-error', (p) => p.getByRole('alert').waitFor(), { list: (r) => r.fulfill({ status: 500, json: {} }) }),
    state('-cancel', ask),
    state('-cancelling', send, { cancel: () => {} }),
    state('-cancel-error', refused, { cancel: (r) => r.abort() }),
    state('-cancel-late', refused, { cancel: (r) => r.fulfill({ status: 409, json: { message: 'too_late' } }) }),
    state('-pieces', shown, orders([MY_PICKUP, { ...MY_DELIVERY, estimate: '434.40', items: [MY_CAKE, MY_BOX, MY_PIECE] }, ...MY_FINISHED])),
    state('-pieces-only', shown, orders([{ ...MY_PICKUP, estimate: '113.40', items: [{ ...MY_PIECE, name: 'Altă bucată de probă', pieces: 4, estimate: '72.00' }, MY_PIECE] }, { ...MY_DELIVERY, estimate: '434.40', items: [MY_CAKE, MY_BOX, MY_PIECE] }, ...MY_FINISHED])),
    state('-cancelled', async (p) => {
      await send(p)
      await p.getByRole('status').waitFor()
    }),
  ]
  while (shots.length) await Promise.all(shots.splice(0, 4).map((shot) => shot()))
}

// DS-cake-checkout, the "edit" states, and DS-cake-catalog ?state=edit: a placed order being changed (D-018). The browser
// answers every call about the order with samples in C-007's shapes (PATTERN-007): no order is changed.
const TO_CHANGE = { ...MY_DELIVERY, fulfilment_date: '2026-12-30', change_until: '2026-12-28', items: [{ id: 41, product_id: 1, ...MY_CAKE }, { id: 42, product_id: 3, ...MY_BOX }] }
async function changing(browser, theme) {
  if (!passwords.customer) return
  const customer = await sessionOf(browser, 'customer')
  const state = (id, after, { save, products = SAMPLE } = {}) => () =>
    shoot(browser, id, theme, async (p) => {
      let filled = false
      await sampleApi(p, products)
      await p.route('**/api/orders/preview', (r) => {
        const { fulfilment, items } = r.request().postDataJSON()
        const priced = items.map((i) => (i.boxes ? { price_per_100g: '9.00', extras: '0.00', estimate: (54 * i.boxes).toFixed(2) } : { price_per_100g: '12.50', extras: '35.00', estimate: '285.00' }))
        r.fulfill({ json: { items: priced, estimate: priced.reduce((sum, i) => sum + Number(i.estimate), 0).toFixed(2), days: checkoutDays(fulfilment, (d) => (filled && d === '2026-12-23' ? 'full' : null)) } })
      })
      await p.route('**/api/address-check', (r) => r.fulfill({ json: { in_zone: true, zone: 'Cisnădie', matched: 'Strada de probă, Cisnădie' } }))
      await p.route('**/api/orders/128', (r) => {
        if (r.request().method() === 'GET') return r.fulfill({ json: TO_CHANGE })
        filled = true
        if (save) return save(r)
        const sent = JSON.parse(r.request().postData().match(/\{"fulfilment".*\}/)[0])
        return r.fulfill({ json: { id: 128, status: 'confirmed', fulfilment: sent.fulfilment, fulfilment_date: sent.fulfilment_date, from: '12:00', to: '15:00', address: sent.address, estimate: '393.00' } })
      })
      await p.goto(`${base}/comanda?modifica=128`)
      await p.getByText('≈ 393,00 lei').waitFor()
      await after(p)
      await scrollThrough(p)
    }, customer)
  const save = (p) => p.getByRole('button', { name: 'Salvează modificările' }).click()
  const refused = async (p) => {
    await save(p)
    await p.getByRole('alert').waitFor()
  }
  const shots = [
    state('DS-cake-checkout-edit', (p) => p.locator('#addr-ok').waitFor()),
    state('DS-cake-checkout-edit-kept', (p) => p.getByText('Nu se mai vinde').waitFor(), { products: SAMPLE.filter((x) => x.id !== 1) }),
    state('DS-cake-checkout-edit-filled', async (p) => {
      await p.getByRole('button', { name: /^miercuri, 23 decembrie/ }).click()
      await refused(p)
    }, { save: (r) => r.fulfill({ status: 422, json: { message: 'not_feasible', errors: { fulfilment_date: ['full'] }, categories: ['cake'], alternatives: ['2026-12-29', '2026-12-30', '2027-01-02'] } }) }),
    state('DS-cake-checkout-edit-late', refused, { save: (r) => r.fulfill({ status: 409, json: { message: 'too_late' } }) }),
    state('DS-cake-checkout-edit-no-answer', refused, { save: (r) => r.abort() }),
    state('DS-cake-checkout-edit-saved', async (p) => {
      await save(p)
      await p.getByRole('heading', { name: 'Modificările sunt salvate' }).waitFor()
    }),
    state('DS-cake-catalog-edit', async (p) => {
      await p.getByRole('link', { name: 'Mai adaugă din catalog' }).click()
      await p.getByRole('link', { name: 'Înapoi la comandă' }).waitFor()
    }),
    // Another order opened before these changes are saved.
    state('DS-cake-checkout-edit-other', async (p) => {
      await p.goto(`${base}/comanda?modifica=7`)
      await p.getByRole('button', { name: 'Deschide comanda nr. 7' }).waitFor()
    }),
    state('DS-cake-order-edit-placed', async (p) => {
      await p.getByRole('link', { name: 'Modifică', exact: true }).click()
      await p.getByRole('button', { name: 'Păstrează și revino la comandă' }).waitFor()
    }),
  ]
  while (shots.length) await Promise.all(shots.splice(0, 4).map((shot) => shot()))
}

// DS-cake-courier: every state of the mock, with its placeholder orders (PATTERN-007), and the states built from the other
// screens' (nothing to deliver, loading, no answer). The clock starts at 12:42, for the time in the car. Each map tile is asked
// from OpenStreetMap once a run.
const routeStop = (position, order_id, address, zone, lat, lng, eta, name, amount) => ({ order_id, position, address, zone, lat, lng, recipient: 'Nume destinatar', phone: '0722 000 000',
  items: [{ name, weight_g: null, boxes: null, pieces: null, ...amount }], eta, state: 'next', at: null, problem: null, photo_url: null })
const PLANNED = [
  routeStop(1, 1049, 'Strada de probă 1, Cisnădie', 'Cisnădie', 45.7155, 24.1515, '12:00', 'Nume ecler', { boxes: 2 }),
  routeStop(2, 1046, 'Strada de probă 2, Șelimbăr', 'Șelimbăr', 45.7705, 24.1905, '12:31', 'Nume tort', { weight_g: 2000 }),
  routeStop(3, 1038, 'Strada de probă cu un nume mai lung 3, bloc 4, scara B, ap. 15, Șelimbăr', 'Șelimbăr', 45.7755, 24.1755, '12:50', 'Nume tort cu un nume mai lung', { weight_g: 3000 }),
  routeStop(4, 1047, 'Strada de probă 4, Sibiu', 'Sibiu', 45.7875, 24.1525, '13:05', 'Nume prăjitură', { boxes: 2 }),
  routeStop(5, 1040, 'Strada de probă 5, Sibiu', 'Sibiu', 45.8005, 24.1405, '13:20', 'Nume tort', { weight_g: 1500 }),
  routeStop(6, 1050, 'Strada de probă 6, Sibiu', 'Sibiu', 45.7935, 24.1205, '13:34', 'Nume bucată', { pieces: 6 }),
]
const routeWith = (over) => ({ date: '2026-12-08', from: '12:00', to: '15:00', started_at: null, departure: '11:42', last_eta: '13:34', stops: PLANNED, ...over })
const ON_THE_WAY = routeWith({ started_at: '11:50', departure: '11:50', stops: PLANNED.map((s, i) =>
  i === 0 ? { ...s, state: 'delivered', at: '12:08', photo_url: `/api/route/orders/${s.order_id}/photo` } : i === 1 ? { ...s, state: 'problem', at: '12:31', problem: 'nu răspunde' } : s) })
const ALL_DONE = { ...ON_THE_WAY, stops: ON_THE_WAY.stops.map((s) => (s.state === 'next' ? { ...s, state: 'delivered', at: s.eta, photo_url: `/api/route/orders/${s.order_id}/photo` } : s)) }
const tiles = new Map()
async function routeApi(p, route = (r) => r.fulfill({ json: ON_THE_WAY })) {
  await p.route('**/api/route', route)
  await p.route('**/api/route/orders/*/photo', (r) => r.fulfill({ contentType: 'image/svg+xml', body: SAMPLE_PHOTO }))
  await p.route('https://tile.openstreetmap.org/**', async (r) => {
    const url = r.request().url()
    if (!tiles.has(url)) tiles.set(url, r.fetch().then(async (res) => ({ status: res.status(), contentType: 'image/png', body: await res.body() })))
    await r.fulfill(await tiles.get(url))
  })
}
async function courier(browser, theme) {
  if (!passwords.courier) return
  const session = await sessionOf(browser, 'courier')
  const mapped = (p) => p.locator('.leaflet-tile-loaded').first().waitFor()
  // A dialog is taken as the phone shows it: its backdrop covers the window, not the whole page.
  const state = (id, after = mapped, route) => () =>
    shoot(browser, `DS-cake-courier${id}`, theme, async (p) => {
      await p.clock.install({ time: new Date('2026-12-08T12:42:00+02:00') })
      await routeApi(p, route && (typeof route === 'function' ? route : (r) => r.fulfill({ json: route })))
      await p.goto(`${base}/traseu`)
      await after(p)
      if (!(await p.locator('dialog[open]').count())) await scrollThrough(p)
    }, session, !/photo|problem/.test(id))
  const press = async (p, name) => { await mapped(p); await p.getByRole('button', { name, exact: true }).click(); await p.getByRole('dialog').waitFor() }
  const alert = (p) => p.getByRole('alert').waitFor()
  const shots = [
    state(''),
    state('-start', mapped, routeWith()),
    state('-start-error', async (p) => {
      await p.route('**/api/route/start', (r) => r.abort())
      await mapped(p)
      await p.getByRole('button', { name: 'Pornesc traseul' }).click()
      await alert(p)
    }, routeWith()),
    state('-photo', (p) => press(p, 'Livrat')),
    state('-photo-error', async (p) => {
      await press(p, 'Livrat')
      await p.getByRole('button', { name: 'Confirmă livrarea' }).click()
      await alert(p)
    }),
    state('-photo-ready', async (p) => {
      await press(p, 'Livrat')
      await p.locator('#cam').setInputFiles({ name: 'proba.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([1]) })
      await p.getByText('Fotografia e pregătită.').waitFor()
    }),
    state('-problem', (p) => press(p, 'Problemă')),
    state('-problem-other', async (p) => { await press(p, 'Problemă'); await p.getByLabel('Altă problemă').check() }),
    state('-done', mapped, ALL_DONE),
    state('-empty', (p) => p.getByText('Nicio livrare azi.').waitFor(), routeWith({ from: null, to: null, departure: null, last_eta: null, stops: [] })),
    state('-loading', (p) => p.getByRole('status').waitFor(), () => {}),
    state('-load-error', alert, (r) => r.fulfill({ status: 500, json: {} })),
    state('-stale', async (p) => {
      await mapped(p)
      await p.route('**/api/route', (r) => r.abort())
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await alert(p)
    }),
  ]
  while (shots.length) await Promise.all(shots.splice(0, 5).map((shot) => shot()))
}

async function login(browser, theme) {
  await shoot(browser, 'DS-cake-login', theme, (p) => p.goto(`${base}/autentificare`))
  await shoot(browser, 'DS-cake-login-error', theme, async (p) => {
    await p.goto(`${base}/autentificare`)
    await p.getByLabel('Email').fill('nobody@cake.test')
    await p.getByLabel('Parolă').fill('wrong-password')
    await p.getByRole('button', { name: 'Intră în cont' }).click()
    await p.getByRole('alert').waitFor()
  })
}

// DS-cake-owner-calendar: every state of the mock, with its made-up counts and order numbers, in C-010's shape
// (PATTERN-007). Today is Tuesday 9 February 2027 in the samples; nothing is saved.
const CALENDAR_LIMITS = [['cake', 20], ['prajituri', 50], ['saratele', 50], ['bucata', 300]]
const CALENDAR_CAKES = [12, 9, 11, 14, 17, 16, 0, 10, 12, 14, 15, 17, 19, 0, 7, 9, 11, 13, 16, 14, 0, 6, 9, 10, 12, 15, 13, 0, 8, 6, 5, 7, 4, 6, 0, 5, 3, 2]
const calendarDay = (i, over = {}) => {
  const c = CALENDAR_CAKES[i] ?? 0
  const used = [c, Math.min(50, c * 2), Math.floor(c / 2), c * 9]
  const special = i === 12 ? { deliveries: [1158, 1159, 1160, 1161], pickups: [1162, 1163, 1164], made: [1203, 1205, 1207, 1209, 1211, 1214] }
    : i === 13 ? { busy: true, deliveries: [1203, 1207, 1211, 1214], pickups: [1205, 1209] } : {}
  return {
    date: new Date(Date.UTC(2027, 1, 1 + i)).toISOString().slice(0, 10), busy: false, closed: false, no_delivery: false, deliveries: [], pickups: [], made: [],
    capacity: CALENDAR_LIMITS.map(([category, base], k) => ({ category, used: used[k], capacity: base, default: base })), ...special, ...over,
  }
}
const calendarAnswer = (month, from, length, special = {}) => ({
  month, today: '2027-02-09', last_date: '2028-02-09', notice_days: 2, busy_notice_days: 4, waiting: [], days: Array.from({ length }, (_, i) => calendarDay(from + i, special[from + i])),
})
// Plan 17: what saving does to the orders. Each option: its day, the hours, and the last day to answer, two days before.
const calendarOption = (date, sunday = new Date(`${date}T00:00:00Z`).getUTCDay() === 0) =>
  ({ date, from: sunday ? '10:00' : '12:00', to: sunday ? '13:00' : '15:00', answer_until: new Date(Date.parse(date) - 2 * 864e5).toISOString().slice(0, 10) })
const calendarMove = (order, date, zone, items = [['Tort de probă', 2000]], over = {}) => ({
  order, fulfilment: 'delivery', zone, items: items.map(([name, weight_g, boxes = null]) => ({ name, weight_g, boxes, pieces: null })), from: '2027-02-14', reason: 'no_delivery', date,
  options: ['2027-02-11', '2027-02-12', '2027-02-13', '2027-02-16', '2027-02-17', '2027-02-18'].map((d) => calendarOption(d)), ...over,
})
const COURIER_ILL = [
  calendarMove(1203, '2027-02-13', 'Sibiu'), calendarMove(1207, '2027-02-16', 'Șelimbăr', [['Tort de probă', 1500]]),
  calendarMove(1211, '2027-02-13', 'Sibiu', [['Prăjituri de probă', null, 2]]), calendarMove(1214, '2027-02-11', 'Cisnădie', [['Tort de probă', 3000], ['Alt tort de probă', 2000]]),
]
const calendarPlan = (plan) => (r) => r.fulfill({ json: { moves: [], pickups: [], making: [], no_date: [], collect: [], ...plan } })
async function ownerCalendar(browser, theme) {
  if (!passwords.owner) return
  const owner = await sessionOf(browser, 'owner')
  const day = (p, name) => p.getByRole('button', { name: new RegExp(`^${name}(,|$)`) }).click()
  const until = (p, label) => p.getByLabel('Până la').selectOption({ label })
  const mark = (p, name) => p.getByRole('checkbox', { name: new RegExp(`^${name}`) }).check()
  const save = (p) => p.getByRole('button', { name: 'Salvează' }).click()
  const raise = async (p) => {
    await day(p, 'sâmbătă, 13 februarie')
    const more = (limit) => p.getByRole('group', { name: `Capacitate, ${limit}` }).getByRole('button', { name: 'Mai mult' })
    for (let i = 0; i < 4; i++) await more('torturi').click()
    for (let i = 0; i < 4; i++) await more('la bucată').click()
  }
  const ill = async (p) => { await day(p, 'duminică, 14 februarie'); await mark(p, 'Fără livrări') }
  const listed = async (p) => { await ill(p); await p.locator('.move').first().waitFor() }
  const send = async (p) => { await listed(p); await p.getByRole('button', { name: 'Salvează și trimite' }).click() }
  const proposals = { preview: calendarPlan({ moves: COURIER_ILL }) }
  const tomorrow = { 9: { deliveries: [1190, 1192], pickups: [1193] } }
  const noDeliveries = async (p) => { await day(p, 'miercuri, 10 februarie'); await mark(p, 'Fără livrări'); await p.locator('.move').first().waitFor() }
  const instead = {
    special: tomorrow,
    preview: calendarPlan({ pickups: [[1190, 'Sibiu'], [1192, 'Cisnădie']].map(([order, zone]) => ({ ...calendarMove(order, '', zone), date: '2027-02-10', from: '10:00', to: '18:00' })) }),
  }
  // The last 15 of the 40 cakes ordered for Sunday 7 March.
  const tooMany = Array.from({ length: 15 }, (_, i) => calendarMove(1326 + i, i < 9 ? '2027-03-06' : '2027-03-09', null, undefined, {
    from: '2027-03-07', reason: 'capacity', fulfilment: 'pickup', options: ['2027-03-05', '2027-03-06', '2027-03-09', '2027-03-10'].map((d) => ({ ...calendarOption(d), from: '10:00', to: '18:00' })),
  }))
  const state = (id, after, { special = {}, load = (r) => r.fulfill({ json: calendarAnswer('2027-02', 0, 89, special) }), put, preview = calendarPlan({}) } = {}) => () =>
    shoot(browser, `DS-cake-owner-calendar${id}`, theme, async (p) => {
      // Before the server answers, the screen shows the browser's month.
      await p.clock.setFixedTime(new Date('2027-02-09T08:00:00Z'))
      await p.route('**/api/calendar?month=2027-03', (r) => r.fulfill({ json: calendarAnswer('2027-03', 28, 92, special) }))
      await p.route('**/api/calendar/preview', preview)
      await p.route('**/api/calendar', (r) => (r.request().method() === 'PUT' ? put(r) : load(r)))
      await p.goto(`${base}/calendar`)
      await after(p)
      await p.mouse.move(0, 0)
      await p.evaluate(() => window.scrollTo(0, 0))
    }, owner)
  const shots = [
    state('', raise),
    state('-range', async (p) => { await day(p, 'miercuri, 10 februarie'); await until(p, 'duminică, 14 februarie'); await mark(p, 'Zi aglomerată') }),
    state('-months', async (p) => {
      await p.getByRole('button', { name: 'Luna următoare' }).click()
      await day(p, 'sâmbătă, 27 martie'); await until(p, 'duminică, 4 aprilie'); await mark(p, 'Închis')
    }),
    state('-monday', (p) => day(p, 'luni, 15 februarie')),
    // Plan 17: the orders that no longer fit.
    state('-courier', listed, proposals),
    state('-close', async (p) => { await day(p, 'sâmbătă, 13 februarie'); await mark(p, 'Închis'); await p.locator('.move').first().waitFor() }, {
      preview: calendarPlan({ moves: [
        calendarMove(1158, '2027-02-12', 'Sibiu', undefined, { from: '2027-02-13', reason: 'closed' }), calendarMove(1162, '2027-02-12', null, [['Prăjituri de probă', null, 3]], { from: '2027-02-13', reason: 'closed', fulfilment: 'pickup' }),
        ...COURIER_ILL.map((m) => ({ ...m, reason: 'closed', date: '2027-02-16' })),
      ] }),
    }),
    state('-capacity', async (p) => {
      await day(p, 'sâmbătă, 13 februarie')
      await p.getByRole('group', { name: 'Capacitate, torturi' }).getByRole('button', { name: 'Mai puțin' }).click()
      await p.locator('.move').first().waitFor()
    }, { preview: calendarPlan({ moves: COURIER_ILL.map((m) => ({ ...m, reason: 'capacity' })) }) }),
    state('-over', async (p) => { await p.getByRole('button', { name: 'Luna următoare' }).click(); await day(p, 'sâmbătă, 6 martie'); await p.locator('.move').first().waitFor() }, {
      special: { 33: { capacity: calendarDay(33).capacity.map((l, k) => (k ? l : { ...l, used: 40, capacity: 25 })) } }, preview: calendarPlan({ moves: tooMany }),
    }),
    state('-searching', async (p) => { await ill(p); await p.getByText('Căutăm zile libere').waitFor() }, { preview: () => {} }),
    state('-search-error', async (p) => { await ill(p); await p.getByRole('alert').waitFor() }, { preview: (r) => r.fulfill({ status: 500, json: {} }) }),
    state('-sending', send, { ...proposals, put: () => {} }),
    state('-sent', async (p) => { await send(p); await p.getByText('Am trimis 4 propuneri').waitFor() }, {
      ...proposals,
      put: (r) => r.fulfill({ json: { notice_days: 2, busy_notice_days: 4, days: [calendarDay(13, { no_delivery: true, deliveries: [] })],
        waiting: COURIER_ILL.map(({ order, from, date }) => ({ order, name: 'Client de probă', phone: '0722 000 000', from, date, answer_until: calendarOption(date).answer_until })).sort((x, y) => x.date.localeCompare(y.date)) } }),
    }),
    state('-conflict', async (p) => { await send(p); await p.getByText('Nu am salvat încă').waitFor() }, {
      ...proposals,
      put: (r) => r.fulfill({ status: 409, json: { message: 'has_orders', days: [calendarDay(13, { deliveries: [1203, 1207, 1211, 1214, 1230] })], moves: [...COURIER_ILL, calendarMove(1230, '2027-02-16', 'Sibiu')], pickups: [], making: [], no_date: [], collect: [] } }),
    }),
    state('-pickup-instead', noDeliveries, instead),
    state('-pickup-sent', async (p) => { await noDeliveries(p); await p.getByRole('button', { name: 'Salvează și anunță' }).click(); await p.getByText('Am anunțat 2 clienți').waitFor() }, {
      ...instead, put: (r) => r.fulfill({ json: { notice_days: 2, busy_notice_days: 4, waiting: [], days: [calendarDay(9, { no_delivery: true, pickups: [1190, 1192, 1193] })] } }),
    }),
    state('-blocked', async (p) => { await day(p, 'miercuri, 10 februarie'); await mark(p, 'Închis'); await p.getByRole('alert').waitFor() }, {
      special: tomorrow, preview: calendarPlan({ making: [1190, 1192, 1193].map((order) => ({ order, date: '2027-02-10' })) }),
    }),
    state('-no-date', async (p) => { await ill(p); await p.getByRole('alert').waitFor() }, { preview: calendarPlan({ moves: COURIER_ILL.slice(0, 3), no_date: [{ order: 1214, date: '2027-02-14' }] }) }),
    state('-uncollected', async (p) => { await day(p, 'miercuri, 10 februarie'); await mark(p, 'Închis'); await p.getByText('gata de ridicare azi').waitFor() }, {
      preview: calendarPlan({ collect: [{ orders: 2, date: '2027-02-09', was: '2027-02-10', until: '2027-02-11' }] }),
    }),
    state('-saving', async (p) => { await raise(p); await save(p) }, { put: () => {} }),
    state('-save-error', async (p) => { await raise(p); await save(p); await p.getByRole('alert').waitFor() }, { put: (r) => r.abort() }),
    state('-saved', async (p) => { await raise(p); await save(p); await p.getByText('Clienții văd acum').waitFor() }, {
      put: (r) => r.fulfill({ json: { notice_days: 2, busy_notice_days: 4, days: [calendarDay(12, { capacity: calendarDay(12).capacity.map((l, k) => ({ ...l, capacity: [40, 50, 50, 400][k] })) })] } }),
    }),
    state('-loading', (p) => p.getByRole('status').waitFor(), { load: () => {} }),
    state('-load-error', (p) => p.getByRole('alert').waitFor(), { load: (r) => r.fulfill({ status: 500, json: {} }) }),
  ]
  // Six at a time: each waits for the entrance animations.
  while (shots.length) await Promise.all(shots.splice(0, 6).map((shot) => shot()))
}

// DS-cake-reports: every state of the mock, with its made-up products and counts, in C-011's shape (PATTERN-007). Today is
// Tuesday 9 February 2027 in the samples; the month shown is January, one step back.
const reportCapacity = (used, cakes = 20) => CALENDAR_LIMITS.map(([category, base], k) => ({ category, used: used[k], capacity: k ? base : cakes }))
const REPORT_CAKES = [0, 6, 0, 7, 9, 8, 11, 14, 17, 0, 6, 8, 10, 12, 16, 15, 0, 7, 9, 0, 11, 15, 20, 0, 5, 8, 9, 13, 18, 14, 0]
const REPORT_LOAD = REPORT_CAKES.flatMap((c, i) => (c ? [{ date: `2027-01-${String(i + 1).padStart(2, '0')}`, capacity: reportCapacity([c, Math.min(50, c * 2 + 3), Math.floor(c / 2), c * 9]) }] : []))
const reportProducts = (rows) => rows.map(([name, orders, weight_g, boxes = null, pieces = null], i) => ({ id: i + 1, name, orders, weight_g, boxes, pieces }))
const REPORT = {
  month: '2027-01', first_month: '2026-02', last_month: '2027-04', load: REPORT_LOAD, deliveries: { on_time: 46, late: 3, early: 1, failed: 2, unmarked: 0 },
  products: reportProducts([
    ['Tort de probă', 31, 68500], ['Alt tort de probă', 24, 51000], ['Prăjituri de probă', 19, null, 27], ['Bucată de probă', 12, null, null, 164],
    ['Tarte de probă', 9, null, 11], ['Eclere de probă', 7, null, 8], ['Sărățele de probă', 4, null, 5], ['Altă bucată de probă', 1, null, null, 12],
  ]),
}
// A full menu with a long name, a day over its lowered capacity and one with a raised capacity.
const REPORT_MANY = {
  ...REPORT,
  products: reportProducts([['Tort de probă cu un nume mai lung, scris pe două rânduri', 31, 168500],
    ...Array.from({ length: 20 }, (_, i) => (i % 3 ? [`Produs de probă ${i + 1}`, 28 - i, null, 40 - i] : [`Produs de probă ${i + 1}`, 28 - i, null, null, 1240 - i * 50]))]),
  load: REPORT_LOAD.map((day, i) => (i === 7 ? { ...day, capacity: reportCapacity([18, 15, 3, 54], 15) } : i === 16 ? { ...day, capacity: reportCapacity([34, 50, 12, 300], 40) } : day)),
}
const NO_DELIVERIES = { on_time: 0, late: 0, early: 0, failed: 0, unmarked: 0 }
async function reports(browser, theme) {
  if (!passwords.owner) return
  const owner = await sessionOf(browser, 'owner')
  const loaded = (p) => p.getByRole('heading', { name: 'Comenzi pe produs' }).waitFor()
  const state = (id, january, after = loaded) => shoot(browser, `DS-cake-reports${id}`, theme, async (p) => {
    await p.clock.setFixedTime(new Date('2027-02-09T08:00:00Z'))
    await p.route('**/api/reports', (r) => r.fulfill({ json: { ...REPORT, month: '2027-02' } }))
    await p.route('**/api/reports?month=2027-01', january)
    await p.goto(`${base}/rapoarte`)
    await loaded(p)
    await p.getByRole('button', { name: 'Luna anterioară' }).click()
    await p.getByRole('heading', { name: 'ianuarie 2027' }).waitFor()
    await after(p)
    await p.mouse.move(0, 0)
  }, owner)
  const json = (over) => (r) => r.fulfill({ json: { ...REPORT, ...over } })
  await Promise.all([
    state('', json({})),
    state('-many', json(REPORT_MANY)),
    state('-no-deliveries', json({ deliveries: { ...NO_DELIVERIES, failed: 1, unmarked: 2 } })),
    state('-empty', json({ products: [], load: [], deliveries: NO_DELIVERIES })),
    state('-loading', () => {}, (p) => p.getByRole('status').waitFor()),
    state('-load-error', (r) => r.fulfill({ status: 500, json: {} }), (p) => p.getByRole('alert').waitFor()),
  ])
}

const GROUPS = { login, signup, catalog, shell, products, checkout, production, myOrders, changing, courier, ownerCalendar, reports }

;(async () => {
  const unknown = only.filter((name) => !GROUPS[name])
  if (unknown.length) throw new Error(`no such screens: ${unknown.join(', ')}; choose from ${Object.keys(GROUPS).join(', ')}`)
  const browser = await chromium.launch()
  for (const theme of ['light', 'dark']) {
    for (const [name, group] of Object.entries(GROUPS)) if (!only.length || only.includes(name)) await group(browser, theme)
  }
  for (const role of ROLES) if (!passwords[role]) problems.push(`DS-cake-shell-${role} skipped: TEST_PASSWORD_${role.toUpperCase()} is not set`)

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto(`${base}/autentificare`)
  await page.evaluate(() => document.fonts.ready)
  const hidden = await page.evaluate(
    () => [...document.querySelectorAll('.rise, .write, .draw path')].filter((e) => {
      const s = getComputedStyle(e)
      return Number(s.opacity) < 0.99 || s.clipPath !== 'none' || parseFloat(s.strokeDashoffset) > 0
    }).length,
  )
  if (hidden) problems.push(`reduced motion: ${hidden} elements still hidden`)
  await browser.close()

  console.log(problems.length ? problems.join('\n') : 'screenshots ok')
  process.exit(problems.some((p) => !p.includes('skipped')) ? 1 : 0)
})()
