import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
const DIST_DIR = path.join(ROOT_DIR, 'dist')

const PORT = 4173
const BASE_URL = `http://localhost:${PORT}`

// Only public, visitor-independent routes belong here. Auth-gated pages
// (login, signup, account, payment, admin) must stay client-rendered only —
// baking them into a static file would make them crawlable.
const ROUTES = ['/', '/privacy', '/terms', '/refund', '/release-notes', '/contact']

function waitForServerReady(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs
  return new Promise((resolve, reject) => {
    const attempt = async () => {
      try {
        await fetch(BASE_URL)
        resolve()
      } catch {
        if (Date.now() > deadline) {
          reject(new Error(`vite preview did not become ready within ${timeoutMs}ms`))
        } else {
          setTimeout(attempt, 300)
        }
      }
    }
    attempt()
  })
}

async function startPreviewServer() {
  // Spawn vite's JS entrypoint directly with node, not the .cmd shim via
  // npx/shell:true — that extra cmd.exe layer on Windows was swallowing
  // stdout before it reached this process. Polling the port for readiness
  // instead of scraping the CLI's "Local:" banner text sidesteps that
  // entirely and isn't tied to vite's exact log formatting.
  const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js')
  const server = spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort'], {
    cwd: ROOT_DIR,
  })

  server.stdout.on('data', (chunk) => process.stdout.write(`  [vite stdout] ${chunk}`))
  server.stderr.on('data', (chunk) => process.stderr.write(`  [vite stderr] ${chunk}`))

  const exitBeforeReady = new Promise((_, reject) => {
    server.on('error', reject)
    server.on('exit', (code) => {
      if (code !== null && code !== 0) reject(new Error(`vite preview exited with code ${code}`))
    })
  })

  await Promise.race([waitForServerReady(), exitBeforeReady])
  return server
}

async function outputPathFor(route) {
  const dir = route === '/' ? DIST_DIR : path.join(DIST_DIR, route)
  await mkdir(dir, { recursive: true })
  return path.join(dir, 'index.html')
}

// Vercel's build sandbox is missing system libraries (libnspr4.so, libnss3.so,
// etc.) that puppeteer's own downloaded Chrome build needs, so it fails to
// launch there even though it works fine everywhere else. @sparticuz/chromium
// ships a Chromium binary built specifically to run in that kind of restricted
// serverless/build environment — used only when actually running on Vercel,
// since it doesn't support Windows and local dev is fine with plain puppeteer.
async function launchBrowser() {
  if (process.env.VERCEL) {
    const [{ default: chromium }, { default: puppeteer }] = await Promise.all([
      import('@sparticuz/chromium'),
      import('puppeteer-core'),
    ])
    return puppeteer.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless,
    })
  }

  const { default: puppeteer } = await import('puppeteer')
  // --no-sandbox: Chromium's own sandbox commonly fails to initialize under
  // a restricted/CI shell, hanging launch() instead of erroring.
  return puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] })
}

async function prerender() {
  console.log('Starting vite preview server...')
  const server = await startPreviewServer()
  console.log('Preview server ready. Launching browser...')

  // vite build's own dist/index.html is a neutral, content-free SPA shell —
  // copy it aside before the loop below overwrites index.html with the
  // prerendered homepage. vercel.json's catch-all rewrite (for any URL that
  // isn't one of the routes actually prerendered below — a genuinely unknown
  // one, or a valid-but-intentionally-unprerendered one like /login or
  // /account) targets this copy, so those still land on a blank shell that
  // client-side React Router then resolves correctly (NotFoundPage, LoginPage,
  // whatever the real route is) instead of flashing homepage content first.
  const shellHtml = await readFile(path.join(DIST_DIR, 'index.html'), 'utf-8')
  await writeFile(path.join(DIST_DIR, 'shell.html'), shellHtml)

  const browser = await launchBrowser()
  console.log('Browser launched.')

  try {
    const page = await browser.newPage()
    page.on('console', (msg) => console.log(`  [page console] ${msg.text()}`))
    page.on('pageerror', (err) => console.log(`  [page error] ${err.message}`))

    for (const route of ROUTES) {
      console.log(`Navigating to ${route}...`)
      // 'networkidle0' would wait on Clerk's own background connections,
      // which never fully go quiet — wait on the DOM instead: the Nav
      // renders once Clerk has resolved signed-in/signed-out state, which is
      // the last thing any of these pages waits on before settling.
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded' })
      console.log(`  navigated, waiting for nav...`)
      await page.waitForSelector('nav.site-nav .nav-cta, nav.site-nav .nav-avatar', { timeout: 20000 })
      const html = await page.content()
      const outputPath = await outputPathFor(route)
      await writeFile(outputPath, html)
      console.log(`Prerendered ${route} -> ${path.relative(DIST_DIR, outputPath)}`)
    }
  } finally {
    await browser.close()
    server.kill()
  }
}

prerender().catch((err) => {
  console.error(err)
  process.exit(1)
})
