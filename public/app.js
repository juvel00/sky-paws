import { createRun, step, STEP, GROUND, PLAYER_X } from './simulation.js'
const $ = (selector) => document.querySelector(selector)
const canvas = $('canvas')
const ctx = canvas.getContext('2d')
ctx.imageSmoothingEnabled = false
const images = {}
const artwork = Promise.all(
  ['sky', 'clouds', 'hills', 'bushes', 'ground', 'gate', 'cat'].map(async (name) => {
    const img = new Image()
    img.src = '/art/' + name + '.png'
    await img.decode()
    images[name] = img
  }),
)

// Embedded and private browsers can disable device storage.
function preference(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key)
    localStorage.setItem(key, value)
  } catch {
    return null
  }
}

// Short synthesized sounds, unlocked by the first gesture.
let sound = preference('sound') !== 'off'
let audio
function updateAudio() {
  const label = sound ? 'Mute sound' : 'Enable sound'
  $('#audio').ariaLabel = $('#audio').title = label
  $('#audio use').setAttribute('href', sound ? '#volume' : '#mute')
}
function unlock() {
  if (!sound || !window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') audio.resume()
}
function tone(start, end, length, delay = 0, shape = 'square', level = 0.035) {
  if (!audio || !sound) return
  const time = audio.currentTime + delay
  const osc = audio.createOscillator()
  const amp = audio.createGain()
  osc.type = shape
  osc.frequency.setValueAtTime(start, time)
  osc.frequency.exponentialRampToValueAtTime(end, time + length)
  amp.gain.setValueAtTime(0.0001, time)
  amp.gain.exponentialRampToValueAtTime(level, time + 0.006)
  amp.gain.exponentialRampToValueAtTime(0.0001, time + length)
  osc.connect(amp).connect(audio.destination)
  osc.start(time)
  osc.stop(time + length)
}
function chime() {
  tone(784, 784, 0.13)
  tone(1175, 1175, 0.22, 0.065)
}
function crash() {
  tone(185, 38, 0.24, 0, 'triangle', 0.23)
  tone(410, 172, 0.28, 0.105, 'square', 0.04)
  tone(234, 78, 0.39, 0.24, 'triangle', 0.11)
}
updateAudio()
$('#audio').onclick = () => {
  sound = !sound
  preference('sound', sound ? 'on' : 'off')
  updateAudio()
  unlock()
  tone(620, 920, 0.12)
}

let best = Number(preference('best')) || 0
let player = { name: 'Guest', best: 0 }
let prepared, currentTicket
let revision = 0
function status(text = '') {
  $('#status').textContent = text
  $('#status').hidden = !text
}
async function api(route, data) {
  const response = await fetch(
    '/api/' + route,
    data === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        },
  )
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}
function updateBest(score) {
  best = Math.max(score, best)
  preference('best', String(best))
  $('#best span').textContent = best
}
function showBoard(board) {
  revision++
  player = board.you
  updateBest(player.best)
  $('#nickname').textContent = player.name
  $('#player-name span').textContent = player.hasName ? 'Edit name' : 'Add name'
  $('#personal').textContent = player.best
  const rank = board.entries.findIndex((entry) => entry.mine)
  $('#rank').textContent = rank === -1 ? '–' : rank + 1
  $('.empty').hidden = board.entries.length !== 0
  $('.empty h3').textContent = 'No scores yet'
  $('.empty p').textContent = 'Clear a gate to claim the top spot!'
  const rows = board.entries.map((entry, index) => {
    const row = document.createElement('li')
    row.className = 'entry row' + (entry.mine ? ' mine' : '')
    row.innerHTML =
      '<span class="place"></span><div class="player"><img src="/art/icon.png" alt=""><span></span></div><strong></strong>'
    row.querySelector('.place').textContent = index + 1
    row.querySelector('.player span').textContent = entry.name + (entry.mine ? ' (you)' : '')
    if (!entry.mine)
      row.querySelector('img').style.filter = 'hue-rotate(' + entry.color * 23 + 'deg)'
    row.querySelector('strong').textContent = entry.best
    return row
  })
  $('#leaders').replaceChildren(...rows)
}
async function loadBoard() {
  const request = revision
  try {
    const result = await api('board')
    if (request === revision) showBoard(result)
    return true
  } catch {
    if (!$('#leaders').childElementCount) {
      $('.empty').hidden = false
      $('.empty h3').textContent = 'Board offline'
      $('.empty p').textContent = 'You can still play for a local best.'
    }
    return false
  }
}
async function prepareRun() {
  try {
    prepared = { ...(await api('run', {})), fetched: Date.now() }
  } catch {
    status('Offline • Scores saved on this device only')
  }
}
async function submit(ticket, ticks, inputs) {
  if (!ticket) return
  try {
    showBoard(await api('finish', { key: ticket.key, ticks, inputs }))
    status()
  } catch {
    status('Couldn’t sync that flight. Local best saved.')
  }
}
updateBest(best)
const connected = loadBoard().then((ok) => ok && prepareRun())
setInterval(async () => {
  if (document.hidden || mode === 'playing') return
  if ((await loadBoard()) && (!prepared || Date.now() - prepared.fetched > 3600000))
    await prepareRun()
}, 30000)

const narrow = matchMedia('(max-width:600px)')
const reduced = matchMedia('(prefers-reduced-motion:reduce)')
let mode = 'loading',
  run,
  inputs,
  flapQueued,
  lastTime,
  elapsed,
  retryAt = 0
let idleTime = 0
function layer(name, offset, y = 0) {
  const x = Math.floor(offset) % 320
  ctx.drawImage(images[name], -x, y)
  if (x) ctx.drawImage(images[name], 320 - x, y)
}
function drawCat(x, y, size, frame, angle) {
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  ctx.rotate(angle)
  ctx.drawImage(images.cat, frame * 40, 0, 40, 24, -20 * size, -12 * size, 40 * size, 24 * size)
  ctx.restore()
}
function paint() {
  const idle = mode === 'menu'
  const d = idle ? 0 : run.scroll
  ctx.drawImage(images.sky, 0, 0)
  layer('clouds', idle ? idleTime * 0.003 : d * 0.092)
  layer('hills', d * 0.2)
  layer('bushes', d * 0.52)
  if (!idle) {
    for (const gate of run.gates) {
      const left = Math.round(gate.x)
      ctx.drawImage(images.gate, left, gate.center + gate.gap / 2)
      ctx.save()
      ctx.scale(1, -1)
      ctx.drawImage(images.gate, left, -gate.center + gate.gap / 2)
      ctx.restore()
    }
  }
  layer('ground', d, GROUND)
  if (idle) {
    const center = narrow.matches ? 120 : 160
    const bob = Math.sin(idleTime * 0.004) * 3
    const cy = Math.round(118 + bob)
    ctx.fillStyle = '#ffffff'
    for (const [dx, dy, w] of [
      [-45, -3, 11],
      [-50, 4, 10],
      [-40, 10, 6],
    ]) {
      ctx.fillRect(center + dx + Math.floor(bob), cy + dy, w, 2)
    }
    drawCat(center, cy, 2, [0, 1, 2, 1][Math.floor(idleTime / 125) % 4], 0)
  } else {
    const frame = run.v < -1.6 ? 2 : run.v < 0.6 ? 1 : 0
    const intro = run.intro ? Math.max(0, 1 - run.tick / 30) ** 2 : 0
    const offset = (narrow.matches ? 42 : 82) * intro
    drawCat(
      PLAYER_X - 2 + offset,
      run.y + 10 * intro,
      0.75 + 1.25 * intro,
      frame,
      Math.min(0.9, run.v * 0.16),
    )
    const burst = run.tick - run.scoredAt
    if (!reduced.matches && burst < 22) {
      for (let i = 0; i < 7; i++) {
        const x = Math.round(PLAYER_X + Math.cos(i * 0.91) * (burst + 8) - burst)
        const y = Math.round(run.scoredY + Math.sin(i * 0.91) * (burst + 8) - burst * 0.35)
        ctx.fillStyle = i % 2 ? '#fff' : '#ffdb32'
        ctx.fillRect(x - 2, y, 5, 1)
        ctx.fillRect(x, y - 2, 1, 5)
      }
    }
  }
}

function changeMode(next) {
  mode = next
  $('#menu').hidden = mode !== 'menu'
  $('#overlay').hidden = mode !== 'paused' && mode !== 'over'
  $('#pause').hidden = mode !== 'playing'
  $('#score').hidden = mode !== 'playing'
  $('#best').style.visibility = mode === 'playing' ? 'hidden' : 'visible'
  if (!$('#overlay').hidden) {
    $('#message').textContent = mode === 'paused' ? 'Paused' : 'Game over'
    $('#again').textContent = mode === 'paused' ? 'Resume' : 'Retry'
    $('#last').textContent = run.score
    $('#high').textContent = best
    $('#record').hidden = mode !== 'over' || !run.newBest
  }
  lastTime = performance.now()
  paint()
}
function start() {
  unlock()
  currentTicket = prepared
  prepared = null
  status(currentTicket ? '' : 'Practice flight • Local best only')
  prepareRun()
  run = createRun(currentTicket?.seed ?? Math.floor(Math.random() * 2 ** 32))
  run.intro = mode === 'menu' && !reduced.matches
  inputs = []
  flapQueued = true
  elapsed = 0
  $('#score').textContent = 0
  changeMode('playing')
}
function act() {
  if ($('dialog[open]') || mode === 'loading') return
  if (mode === 'playing') flapQueued = true
  else if (mode === 'paused') changeMode('playing')
  else if (performance.now() >= retryAt) start()
}
function pause() {
  if (mode === 'playing') changeMode('paused')
}
function finish() {
  crash()
  if (!reduced.matches) canvas.animate([{ opacity: 0.45 }, { opacity: 1 }], { duration: 145 })
  run.newBest = run.score > best
  updateBest(run.score)
  if (run.score) submit(currentTicket, run.tick, inputs)
  retryAt = performance.now() + 300
  changeMode('over')
}
function animate(time) {
  const delta = Math.max(0, time - lastTime)
  lastTime = time
  if (mode === 'playing') {
    elapsed += Math.min(100, delta)
    while (elapsed >= STEP) {
      elapsed -= STEP
      if (flapQueued) {
        inputs.push(run.tick)
        tone(390, 1040, 0.125, 0, 'triangle', 0.15)
      }
      const prior = run.score
      step(run, flapQueued)
      flapQueued = false
      if (prior !== run.score) {
        run.scoredAt = run.tick
        run.scoredY = run.y
        $('#score').textContent = run.score
        chime()
      }
      if (run.ended) {
        finish()
        break
      }
    }
    paint()
  } else if (mode === 'menu' && !reduced.matches) {
    idleTime += delta
    paint()
  }
  requestAnimationFrame(animate)
}
narrow.addEventListener('change', () => {
  if (mode !== 'loading') paint()
})
canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return
  event.preventDefault()
  act()
})
$('#play').onclick = $('#again').onclick = act
$('#pause').onclick = pause
$('#home').onclick = () => {
  retryAt = 0
  changeMode('menu')
}
window.addEventListener('blur', pause)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
function fullIcon() {
  const full = document.fullscreenElement || $('#screen').classList.contains('wide')
  $('#full use').setAttribute('href', full ? '#shrink' : '#expand')
  $('#full').ariaLabel = full ? 'Exit full screen' : 'Full screen'
  $('#full').title = $('#full').ariaLabel + ' (F)'
}
async function fullscreen() {
  const box = $('#screen')
  if (document.fullscreenElement) await document.exitFullscreen()
  else if (box.classList.contains('wide')) box.classList.remove('wide')
  else {
    try {
      await box.requestFullscreen()
    } catch {
      box.classList.add('wide')
    }
  }
  fullIcon()
}
document.addEventListener('fullscreenchange', fullIcon)
$('#full').onclick = fullscreen
// Pointer controls should not intercept the next Space key used to fly.
document.addEventListener('click', (event) => {
  if (event.detail) event.target.closest('button')?.blur()
})
document.querySelectorAll('dialog').forEach((dialog) =>
  dialog.addEventListener('close', () => {
    document.activeElement.blur()
  }),
)
window.addEventListener('keydown', (e) => {
  if ($('dialog[open]') || e.ctrlKey || e.altKey || e.metaKey) return
  if (e.code === 'Space' || e.code === 'ArrowUp') {
    if (
      e.code === 'Space' &&
      e.target.matches('button:focus-visible') &&
      !['play', 'again'].includes(e.target.id)
    )
      return
    e.preventDefault()
    if (!e.repeat) act()
  } else if (!e.repeat) {
    if (e.code === 'KeyP') mode === 'paused' ? act() : pause()
    if (e.code === 'KeyF') fullscreen()
    if (e.code === 'Escape') {
      $('#screen').classList.remove('wide')
      fullIcon()
      pause()
    }
  }
})
$('#help').onclick = () => {
  pause()
  $('#guide').showModal()
}
function openNameEditor(event) {
  pause()
  // Keep Space available to play as soon as the dialog closes.
  event.currentTarget.blur()
  $('#error').textContent = ''
  $('#name').value = player.hasName ? player.name : ''
  $('#editor').showModal()
  $('#name').select()
}
$('#player-name').onclick = $('#rename').onclick = openNameEditor
document
  .querySelectorAll('.close,.done')
  .forEach((btn) => (btn.onclick = () => btn.closest('dialog').close()))
$('form').onsubmit = async (event) => {
  event.preventDefault()
  try {
    showBoard(await api('name', { name: $('#name').value }))
    $('#editor').close()
  } catch (error) {
    $('#error').textContent = error.message
  }
}
await Promise.all([
  artwork,
  Promise.race([connected, new Promise((resolve) => setTimeout(resolve, 1600))]),
])
$('#play').disabled = false
changeMode('menu')
requestAnimationFrame(animate)
