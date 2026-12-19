const forest = document.querySelector('#forest')
const motion = document.querySelector('#motion')
const dialog = document.querySelector('dialog')
const stage = document.querySelector('#stage')
const error = document.querySelector('#error')
const films = {
  mage: 'Mage', warden: 'Warden', seer: 'Seer', knight: 'Frost Knight', sovereign: 'AI Sovereign'
}

for (const [id, label] of Object.entries(films)) {
  const button = document.createElement('button')
  button.dataset.film = id
  const image = new Image()
  image.alt = ''
  image.src = '../cinema/' + id + '.jpg'
  button.append(image, '▶ ' + label)
  document.querySelector('.reels').append(button)
}
let animate = !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData
function updateMotion() {
  motion.textContent = animate ? 'Pause scenery' : 'Play scenery'
  if (animate && !dialog.open && !document.hidden) {
    if (!forest.hasAttribute('src')) forest.src = '../cinema/meadow.mp4'
    forest.play().catch(() => {})
  } else forest.pause()
}
motion.hidden = false
motion.onclick = () => { animate = !animate; updateMotion() }
document.addEventListener('visibilitychange', updateMotion)
updateMotion()

for (const button of document.querySelectorAll('[data-film]')) {
  button.setAttribute('aria-haspopup', 'dialog')
  button.onclick = () => {
    const id = button.dataset.film
    const base = '../cinema/' + id
    const video = document.createElement('video')
    video.controls = video.playsInline = true
    if (id === 'sovereign-v9') {
      video.muted = true
      video.loop = true
    } else video.poster = base + '.jpg'
    if (id.startsWith('trailer-')) {
      const track = document.createElement('track')
      track.kind = 'subtitles'
      track.src = base + '.vtt'
      track.srclang = id.slice(-2)
      track.label = track.srclang === 'en' ? 'English' : 'Русский'
      track.default = true
      video.append(track)
    }
    error.hidden = true
    video.onerror = () => { if (video.isConnected) error.hidden = false }
    video.onended = () => dialog.close()
    document.querySelector('#name').textContent = button.id === 'sovereign-v9' ? 'AI Sovereign · V9' : films[id] || 'Night Meadow'
    stage.replaceChildren(video)
    dialog.showModal()
    updateMotion()
    video.src = base + '.mp4'
    video.play().catch(() => {})
  }
}
document.querySelector('#close').onclick = () => dialog.close()
if (location.hash === '#sovereign-v9') document.getElementById('sovereign-v9')?.click()
dialog.onclose = () => {
  stage.querySelector('video')?.pause()
  stage.replaceChildren()
  updateMotion()
}
