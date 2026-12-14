// Renders the app icon (build/icon.png, 1024x1024) from SVG using Electron itself.
// Run: npx electron scripts/render-icon.cjs
const { app, BrowserWindow } = require('electron')
const { writeFileSync } = require('node:fs')
const { join } = require('node:path')

// Flat graphite tile, chalk viewfinder corners and the signal-orange point. No gradients or glow.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <rect x="100" y="100" width="824" height="824" rx="185" fill="#141619"/>
  <g transform="translate(100 100) scale(25.75)" fill="none" stroke="#F5F6F7" stroke-width="2.2" stroke-linecap="round">
    <path d="M8 13V9.5A1.5 1.5 0 0 1 9.5 8H13M19 8h3.5A1.5 1.5 0 0 1 24 9.5V13M24 19v3.5a1.5 1.5 0 0 1-1.5 1.5H19M13 24H9.5A1.5 1.5 0 0 1 8 22.5V19"/>
  </g>
  <circle cx="${100 + 18 * 25.75}" cy="${100 + 14 * 25.75}" r="${3.2 * 25.75}" fill="#E5471B"/>
</svg>`

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1024, height: 1024, show: false, transparent: true, frame: false, useContentSize: true, webPreferences: { offscreen: true } })
  await win.loadURL(`data:text/html,<body style="margin:0;background:transparent">${encodeURIComponent(svg)}</body>`)
  await new Promise((r) => setTimeout(r, 300))
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 })
  writeFileSync(join(__dirname, '../build/icon.png'), image.resize({ width: 1024, height: 1024 }).toPNG())
  app.quit()
})
