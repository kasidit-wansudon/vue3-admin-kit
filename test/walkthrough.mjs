// The built kit in Chrome, used as people use it: npm run test:browser
// Access tokens live for two seconds here, so almost every step also renews one.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import playwright from 'playwright-core'
import { build, preview } from 'vite'

// ENGINE=firefox or ENGINE=webkit takes that build of Playwright. Without it: the browser at
// CHROME_PATH, else an installed Chrome or Chromium, else the Chromium of Playwright
const engine = playwright[process.env.ENGINE || 'chromium']
const executablePath = process.env.ENGINE ? engine.executablePath() : process.env.CHROME_PATH || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/opt/google/chrome/chrome',
  '/usr/bin/chromium',
  ...[process.env.LOCALAPPDATA, process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)']].map((folder) => `${folder}/Google/Chrome/Application/chrome.exe`),
  engine.executablePath(),
].find((path) => existsSync(path))
if (!executablePath) {
  console.error('No Chrome or Chromium found. Name one: CHROME_PATH=/path/to/chrome npm run test:browser')
  process.exit(1)
}

process.env.DEMO_TOKEN_SECONDS = '2'
// This walk creates and deletes users. Whatever .env says, it must never meet a real API.
Object.assign(process.env, { VITE_API_URL: '', VITE_APP_NAME: '', VITE_DEFAULT_LOCALE: '' })
const outDir = 'node_modules/.walkthrough'
await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } })
const server = await preview({ logLevel: 'error', build: { outDir }, preview: { port: Number(process.env.PORT ?? 4180), strictPort: true } })
const home = server.resolvedUrls.local[0].replace(/\/$/, '')
const browser = await engine.launch({ executablePath })
const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js')
const people = { mali: 'demo-admin', tom: 'demo-editor', ivy: 'demo-guest' }
let failed = 0

/** Every check gets its own browser profile. */
async function check(name, run, options = {}) {
  const context = await browser.newContext({ baseURL: home, viewport: { width: 1200, height: 850 }, ...options })
  context.setDefaultTimeout(8000)
  const problems = []
  context.on('page', (page) => {
    page.on('pageerror', (e) => problems.push(String(e)))
    // 401 and 422 are part of the plan; the browser logs them on its own.
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/Failed to load resource/.test(m.text()) && problems.push(m.text()))
  })
  try {
    await run(await context.newPage(), context)
    assert.deepEqual(problems, [])
    console.log(`ok    ${name}`)
  } catch (error) {
    failed++
    console.log(`FAIL  ${name}\n${error.stack}`)
  } finally {
    await context.close()
  }
}

async function signIn(page, who, path = '/') {
  await page.goto(path)
  await fillLogin(page, who)
  await page.locator('.shell').waitFor()
}
async function fillLogin(page, who) {
  await page.getByLabel('E-mail').fill(`${who}@example.com`)
  await page.getByLabel('Password').fill(people[who])
  await page.getByRole('button', { name: 'Sign in' }).click()
}
const row = (page, text) => page.locator('tbody tr', { hasText: text })
const address = (page) => page.url().slice(home.length)

await check('a stranger signs in and lands where he wanted to go', async (page) => {
  await page.goto('/users?page=2')
  await page.getByLabel('E-mail').fill('mali@example.com')
  await page.getByLabel('Password').fill('wrong')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('These credentials do not match').waitFor()
  await fillLogin(page, 'mali')
  await page.getByRole('heading', { name: 'Users 60 users' }).waitFor()
  assert.equal(address(page), '/users?page=2')
})

await check('the sign-in does not forward to another site', async (page) => {
  await page.goto('/login?redirect=//example.org/x')
  await fillLogin(page, 'mali')
  await page.locator('.shell').waitFor()
  assert.equal(address(page), '/')
})

await check('search, order and page live in the address: back and reload return to them', async (page) => {
  await signIn(page, 'mali', '/users')
  const first = page.locator('tbody tr').first()
  await page.getByRole('columnheader', { name: 'Created' }).click()
  await page.waitForURL('**/users?sort=created_at')
  await first.filter({ hasText: 'Mali Srisuk' }).waitFor()
  await page.getByRole('button', { name: 'Page 3', exact: true }).click()
  await page.waitForURL('**page=3**')
  await page.getByRole('searchbox').fill('tom')
  await page.waitForURL('**search=tom**')
  await first.filter({ hasText: 'Tom Berg' }).waitFor()
  assert.doesNotMatch(address(page), /page=/)
  await page.reload()
  await first.filter({ hasText: 'Tom Berg' }).waitFor()
  assert.equal(await page.getByRole('searchbox').inputValue(), 'tom')
  await page.goBack()
  await first.filter({ hasText: 'Mali Srisuk' }).waitFor()
  assert.equal(await page.getByRole('searchbox').inputValue(), '')
})

await check('a page number that does not exist becomes the last page', async (page) => {
  await signIn(page, 'mali', '/users?page=99')
  await page.waitForURL('**/users?page=6')
  assert.equal(await page.locator('tbody tr').count(), 10)
  // Once more from page 6 itself.
  await page.evaluate(() => {
    history.pushState({}, '', '/users?page=99')
    dispatchEvent(new PopStateEvent('popstate', { state: {} }))
  })
  await page.waitForURL('**/users?page=6')
})

await check('create, correct, change and delete a user', async (page) => {
  await signIn(page, 'mali', '/users')
  await page.getByRole('link', { name: 'New user' }).click()
  await page.locator('#name').fill('Zora Quist')
  await page.locator('#email').fill('tom@example.com')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByText('already in use').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'email')
  await page.locator('#email').fill('zora@example.com')
  await page.getByLabel('Role').click()
  await page.getByRole('option', { name: 'Editor' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByText('Zora Quist saved').waitFor()

  await page.getByRole('searchbox').fill('zora')
  await row(page, 'Zora Quist').getByText('Editor').waitFor()
  await page.getByRole('link', { name: 'Edit Zora Quist' }).click()
  await page.locator('#name').fill('Zora Q.')
  const [sent] = await Promise.all([
    page.waitForRequest((r) => r.method() === 'PATCH'),
    page.getByRole('button', { name: 'Save' }).click(),
  ])
  assert.deepEqual(sent.postDataJSON(), { name: 'Zora Q.' })
  await page.getByText('Zora Q. saved').waitFor()

  await page.getByRole('searchbox').fill('zora')
  await page.getByRole('button', { name: 'Delete Zora Q.' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Delete Zora Q.' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByText('Zora Q. deleted').waitFor()
  await page.getByText('No users found').waitFor()
})

await check('leaving a changed form asks first', async (page) => {
  await signIn(page, 'mali', '/users/9/edit')
  await page.locator('#name').fill('Half typed')
  await page.getByRole('link', { name: 'Overview' }).click()
  await page.getByRole('button', { name: 'Stay' }).click()
  assert.equal(await page.locator('#name').inputValue(), 'Half typed')
  assert.equal(address(page), '/users/9/edit')
  await page.getByRole('link', { name: 'Overview' }).click()
  await page.getByRole('button', { name: 'Leave' }).click()
  await page.waitForURL(`${home}/`)
})

await check('a session that ends during work asks for the password and then saves what was typed', async (page, context) => {
  await signIn(page, 'mali', '/users/9/edit')
  await page.locator('#name').fill('Not lost')
  await context.clearCookies()
  await page.waitForTimeout(2100)
  await page.getByRole('button', { name: 'Save' }).click()
  const dialog = page.getByRole('dialog', { name: 'Your session has ended' })
  await dialog.waitFor()
  assert.equal(await dialog.getByLabel('E-mail').inputValue(), 'mali@example.com')
  await dialog.getByLabel('Password').fill('demo-admin')
  await dialog.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('Not lost saved').waitFor()
  await dialog.waitFor({ state: 'hidden' })
})

await check('what is typed while the form is being saved is not lost silently', async (page, context) => {
  await signIn(page, 'mali', '/users/9/edit')
  await page.locator('#name').fill('Sent')
  let release
  const held = new Promise((resolve) => (release = resolve))
  await context.route('**/api/v1/users/9', async (route) => {
    if (route.request().method() === 'PATCH') await held
    await route.continue()
  })
  await page.getByRole('button', { name: 'Save' }).click()
  await page.locator('#email').fill('late@example.com')
  release()
  await page.getByText('Sent saved').waitFor()
  await page.getByRole('button', { name: 'Stay' }).click()
  const [second] = await Promise.all([
    page.waitForRequest((r) => r.method() === 'PATCH'),
    page.getByRole('button', { name: 'Save' }).click(),
  ])
  assert.deepEqual(second.postDataJSON(), { email: 'late@example.com' })
})

await check('signing out leaves neither an open question nor an error message behind', async (page, context) => {
  await signIn(page, 'mali', '/users')
  await page.getByRole('button', { name: /^Delete/ }).nth(3).click()
  await page.getByRole('alertdialog').waitFor()
  const other = await context.newPage()
  await other.goto('/')
  await other.getByRole('button', { name: 'Sign out' }).click()
  await page.waitForURL('**/login')
  await page.getByRole('alertdialog').waitFor({ state: 'detached' })

  // The same from the dialog that asks for the password, with a refused delete waiting behind it.
  await fillLogin(page, 'mali')
  await page.locator('.shell').waitFor() // leaving earlier would cancel the sign-in
  await page.goto('/users')
  await page.getByRole('button', { name: /^Delete/ }).nth(3).click()
  await page.evaluate(() => fetch('/api/v1/auth/logout', { method: 'POST' }))
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('dialog', { name: 'Your session has ended' }).getByRole('button', { name: 'Sign out' }).click()
  await page.waitForURL('**/login')
  await page.waitForTimeout(300)
  assert.equal(await page.locator('.p-toast-message').count(), 0)
})

await check('five tabs renew at the same moment without ending the session', async (page, context) => {
  await signIn(page, 'mali')
  const tabs = [page, ...(await Promise.all([1, 2, 3, 4].map(() => context.newPage())))]
  let renewed = 0
  context.on('response', (r) => r.url().endsWith('/auth/refresh') && (r.status() === 200 ? renewed++ : (renewed = NaN)))
  await Promise.all(tabs.map((tab) => tab.goto('/users')))
  for (let round = 0; round < 3; round++) {
    await page.waitForTimeout(2100)
    await Promise.all(tabs.map((tab) => tab.locator('nav a', { hasText: round % 2 ? 'Users' : 'Overview' }).click()))
    await Promise.all(tabs.map((tab) => tab.locator(round % 2 ? 'tbody tr' : '.newest').first().waitFor()))
  }
  assert.ok(renewed >= 15, `${renewed} renewals`)
})

await check('signing out and signing in reach the other tabs', async (page, context) => {
  await signIn(page, 'mali')
  const other = await context.newPage()
  await other.goto('/users/9/edit')
  await other.locator('#name').fill('Unsaved')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await other.waitForURL('**/login')
  await fillLogin(page, 'tom')
  await other.locator('.who', { hasText: 'Tom Berg' }).waitFor()
})

await check('rights decide what is shown, and the address stays', async (page) => {
  await signIn(page, 'ivy', '/users')
  await page.getByRole('heading', { name: 'No access' }).waitFor()
  assert.equal(address(page), '/users')
  assert.equal(await page.locator('nav a').count(), 1)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await fillLogin(page, 'tom')
  await page.getByRole('link', { name: 'Users' }).click()
  await page.getByRole('link', { name: 'Edit Tom Berg' }).or(row(page, 'Anong')).first().waitFor()
  assert.equal(await page.getByRole('link', { name: 'New user' }).count(), 0)
  assert.equal(await page.getByRole('button', { name: /^Delete/ }).count(), 0)
})

await check('without network the start says so, and goes on when it is back', async (page, context) => {
  await signIn(page, 'mali')
  await context.route('**/api/**', (route) => route.abort())
  await page.goto('/users?page=2')
  await page.getByText('The server cannot be reached').waitFor()
  await context.unroute('**/api/**')
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.locator('tbody tr').first().waitFor()
  assert.equal(address(page), '/users?page=2')
})

await check('language and theme stay after a reload, without a white flash', async (page) => {
  await signIn(page, 'mali', '/users')
  await page.getByRole('button', { name: 'ไทย' }).click()
  await page.getByRole('heading', { name: 'ผู้ใช้ 60 คน' }).waitFor()
  await page.getByRole('combobox', { name: 'ธีม' }).click()
  await page.getByRole('option', { name: 'มืด' }).click()
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => (window.early = document.documentElement.className)))
  await page.reload()
  await page.getByRole('heading', { name: 'ผู้ใช้ 60 คน' }).waitFor()
  assert.deepEqual(await page.evaluate(() => [document.documentElement.lang, window.early]), ['th', 'dark'])
  await page.goto('/users/create')
  await page.locator('#name').fill('x')
  await page.getByRole('button', { name: 'บันทึก' }).click()
  await page.getByText('ต้องกรอกช่องนี้').first().waitFor()
})

for (const colorScheme of ['light', 'dark']) {
  await check(`no axe findings, ${colorScheme}`, async (page) => {
    const scan = async () => {
      await page.waitForTimeout(400)
      await page.addScriptTag({ path: axe })
      const found = await page.evaluate(async () => (await axe.run()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 160)).join(' | ')}`))
      assert.deepEqual(found, [], address(page))
    }
    await page.goto('/login')
    await page.getByRole('button', { name: 'Sign in' }).waitFor()
    await scan()
    await fillLogin(page, 'mali')
    await page.locator('.shell').waitFor()
    for (const [path, ready] of [['/', '.newest'], ['/users', 'tbody tr'], ['/users/9/edit', '.form'], ['/nothing/here', '.message']]) {
      await page.goto(path)
      await page.locator(ready).first().waitFor()
      await scan()
    }
  }, { colorScheme })
}

for (const width of [320, 390]) {
  await check(`everything fits on ${width} pixels, and the menu opens`, async (page) => {
    await signIn(page, 'mali')
    for (const [path, ready] of [['/', '.newest'], ['/users', 'tbody tr'], ['/users/9/edit', '.form']]) {
      await page.goto(path)
      await page.locator(ready).first().waitFor()
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, path)
    }
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('dialog').getByRole('link', { name: 'Users' }).click()
    await page.locator('tbody tr').first().waitFor()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  }, { viewport: { width, height: 760 } })
}

await browser.close()
await server.close()
process.exit(failed ? 1 : 0)
