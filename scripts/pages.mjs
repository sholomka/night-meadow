import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'

const index = 'dist/index.html'
const play = 'dist/play.html'
const watch = 'dist/watch/index.html'
const manifestPath = 'dist/manifest.webmanifest'
const base = '<base href="./watch/">'

const promo = readFileSync(watch, 'utf8').replace(
  '<a href="../">Play now</a>',
  '<a href="../play.html">Play now</a>',
).replace('<div class="controls">', `<div class="controls">
          <a href="../play.html?hero=sovereign">AI Sovereign · 3D</a>
          <button id="sovereign-v9" data-film="sovereign-v9">▶ Sovereign V9 · 6s</button>`)
copyFileSync('media/sovereign-v9.mp4', 'dist/cinema/sovereign-v9.mp4')
if (!promo.includes('<head>') || !promo.includes('<a href="../play.html">Play now</a>')) {
  throw new Error('Unexpected promo markup in ' + watch)
}

// При повторном запуске не перезаписываем игру промостраницей.
if (!readFileSync(index, 'utf8').includes(base)) {
  copyFileSync(index, play)
} else if (!existsSync(play)) {
  throw new Error('Missing game entry. Run npm run build first.')
}

if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  // Сохраняем идентификатор ранее установленной игры.
  manifest.id ??= manifest.start_url ?? './'
  manifest.start_url = './play.html'
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
}

writeFileSync(watch, promo)
writeFileSync(index, promo.replace('<head>', '<head>\n  ' + base))
