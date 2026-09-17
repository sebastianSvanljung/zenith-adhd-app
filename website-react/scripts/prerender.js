import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer'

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

async function prerender() {
  console.log('Starting vite preview server...')
  const server = await startPreviewServer()
  console.log('Preview server ready. Launching browser...')
  // --no-sandbox: Chromium's own sandbox commonly fails to initialize under
  // a restricted/CI shell, hanging launch() instead of erroring.
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] })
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
