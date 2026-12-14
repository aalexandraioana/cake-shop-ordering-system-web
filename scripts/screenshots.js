// App screenshots for the UI definition of done (Q-012). Run through scripts/screenshots.sh.
// Every screen in light and dark, at the smallest (390 px) and largest (1440 px) supported widths.
// Checks: no horizontal scroll, and with reduced motion everything is visible at once.
const { chromium } = require('playwright-core')

const [, , base, out] = process.argv
// The test accounts' passwords, from .env (TEST_PASSWORD_<ROLE>); never written anywhere.
const ROLES = ['customer', 'confectioner', 'owner', 'courier']
const passwords = Object.fromEntries(ROLES.map((r) => [r, process.env[`SHOT_PASSWORD_${r.toUpperCase()}`]]))
const sizes = [
  ['mobile', 390, 844],
  ['desktop', 1440, 900],
]
const problems = []

async function shoot(browser, id, theme, open, storageState) {
  for (const [tag, width, height] of sizes) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, storageState })
    const page = await context.newPage()
    await open(page)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(3500) // let the entrance animations finish
    const sx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (sx > 0) problems.push(`${id} ${theme} ${tag}: horizontal scroll ${sx}px`)
    const file = tag === 'desktop' ? `${id}.${theme}.png` : `${id}.${theme}.${tag}.png`
    await page.screenshot({ path: `${out}/${file}`, fullPage: true })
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
  const start = async (p) => { await p.goto(base); await p.getByRole('heading', { level: 1 }).waitFor() }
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

;(async () => {
  const browser = await chromium.launch()
  for (const theme of ['light', 'dark']) {
    await shoot(browser, 'DS-cake-login', theme, (p) => p.goto(`${base}/autentificare`))
    await shoot(browser, 'DS-cake-login-error', theme, async (p) => {
      await p.goto(`${base}/autentificare`)
      await p.getByLabel('Email').fill('nobody@cake.test')
      await p.getByLabel('Parolă').fill('wrong-password')
      await p.getByRole('button', { name: 'Intră în cont' }).click()
      await p.getByRole('alert').waitFor()
    })
    await signup(browser, theme)
    await shell(browser, theme)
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
