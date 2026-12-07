// App screenshots for the UI definition of done (Q-012). Run through scripts/screenshots.sh.
// Every screen in light and dark, at the smallest (390 px) and largest (1440 px) supported widths.
// Checks: no horizontal scroll, and with reduced motion everything is visible at once.
const { chromium } = require('playwright-core')

const [, , base, out] = process.argv
const password = process.env.SHOT_PASSWORD // the owner test account's password, from .env; never written anywhere
const sizes = [
  ['mobile', 390, 844],
  ['desktop', 1440, 900],
]
const problems = []

async function shoot(browser, id, theme, open) {
  for (const [tag, width, height] of sizes) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme })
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

async function loginAs(page) {
  await page.goto(base)
  await page.getByLabel('Email').fill('owner@cake.test')
  await page.getByLabel('Parolă').fill(password)
  await page.getByRole('button', { name: 'Intră în cont' }).click()
  await page.getByRole('button', { name: 'Ieși din cont' }).waitFor()
}

;(async () => {
  const browser = await chromium.launch()
  for (const theme of ['light', 'dark']) {
    await shoot(browser, 'DS-cake-login', theme, (p) => p.goto(base))
    await shoot(browser, 'DS-cake-login-error', theme, async (p) => {
      await p.goto(base)
      await p.getByLabel('Email').fill('nobody@cake.test')
      await p.getByLabel('Parolă').fill('wrong-password')
      await p.getByRole('button', { name: 'Intră în cont' }).click()
      await p.getByRole('alert').waitFor()
    })
    if (password) await shoot(browser, 'DS-cake-home', theme, loginAs)
  }
  if (!password) problems.push('DS-cake-home skipped: TEST_PASSWORD_OWNER is not set')

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto(base)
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
