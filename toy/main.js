// Pip, the desktop toy: a small always-on-top window that walks along the bottom of the screen.
// Summon him (click, or POST /summon on the local port, which the keyboard shortcut does) and he
// walks to the middle, opens a speech bubble, and passes what you type to the dashboard's agent.
const { app, BrowserWindow, ipcMain, screen } = require('electron')
const http = require('node:http')
const path = require('node:path')

const DASHBOARD = process.env.DASHBOARD_URL || 'http://127.0.0.1:3000'
const PORT = Number(process.env.PIP_PORT) || 3210
const SMALL = { w: 170, h: 215 }
const BIG = { w: 380, h: 590 }

let win
let mode = 'walk' // walk | idle | chat | home (heading to his corner) | sit (typing at his laptop)
let dir = 1
let pauseUntil = 0
// he strolls for a while, then settles in the bottom-right corner to type, then strolls again
const soon = (min, max) => Date.now() + (min + Math.random() * (max - min)) * 1000
let sitAt = process.env.PIP_DEBUG ? soon(4, 4) : soon(25, 45)
let sitUntil = 0
// Dragging him parks him: he sits where you dropped him until you tell him to walk around again.
let parked = false
let dragging = false
let before = 'walk' // what he was doing before the bubble opened
const stateFile = () => path.join(app.getPath('userData'), 'state.json')
const savePark = () => require('node:fs').writeFileSync(stateFile(), JSON.stringify(parked ? { parked: win.getPosition() } : {}))
let sessionId
let announcement // text Pip is walking over to say on his own
let quiet = false // bubble opened by Pip himself: must not take the keyboard

const area = () => screen.getPrimaryDisplay().workArea
const floorY = h => area().y + area().height - h
const clampX = (x, w) => Math.max(area().x, Math.min(Math.round(x), area().x + area().width - w))
// the window can already be gone while timers are still winding down at shutdown
const gone = () => !win || win.isDestroyed()
const tell = () => gone() || win.webContents.send('state', { mode, dir, quiet, parked })
function setMode(m) {
  mode = m
  tell()
  if (m === 'sit' && global.debugShot) setTimeout(global.debugShot, 2500)
}

function openChat() {
  const [x, y] = win.getPosition()
  before = mode === 'sit' ? 'sit' : 'walk'
  // grow upwards around the character so he stays where he is
  win.setBounds({ x: clampX(x - (BIG.w - SMALL.w) / 2, BIG.w), y: Math.max(area().y, y + SMALL.h - BIG.h), width: BIG.w, height: BIG.h })
  quiet = !!announcement
  // a bubble he opened himself goes away after a minute unless you start using it
  if (quiet) setTimeout(() => quiet && mode === 'chat' && closeChat(), 60_000)
  if (quiet) win.showInactive()
  else {
    win.show()
    app.focus({ steal: true })
    win.focus()
  }
  setMode('chat')
  if (announcement) win.webContents.send('say', announcement)
  announcement = undefined
}

function closeChat() {
  const [x, y] = win.getPosition()
  const sitAgain = parked || before === 'sit'
  win.setBounds({ x: clampX(x + (BIG.w - SMALL.w) / 2, SMALL.w), y: sitAgain ? y + BIG.h - SMALL.h : floorY(SMALL.h), width: SMALL.w, height: SMALL.h })
  pauseUntil = 0
  sitAt = soon(25, 45)
  quiet = false
  win.blur() // hand the keyboard back to whatever you were doing
  setMode(sitAgain ? 'sit' : 'walk')
}

// he answers from wherever he is; he never walks into the middle of your work
const summon = () => gone() || (mode === 'chat' ? closeChat() : openChat())

// ---- check-ins: Pip comes over on his own, at most once a day each ----
const CHECKINS = [
  { id: 'morning', at: '09:30', ask: 'Check-in (morning): give me a short plan for today from my open tasks.' },
  { id: 'overdue', at: '14:00' }, // worked out locally from the task list, no AI call
  { id: 'evening', at: '17:30', ask: 'Check-in (evening): what did I finish today and what is still open?' },
]
const WINDOW_MIN = 180 // if the laptop was off at the set time, still do it up to 3 hours late
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const firedFile = () => path.join(app.getPath('userData'), 'checkins.json')
const fs = require('node:fs')
// his display name comes from the same setting the dashboard uses
const NAME = (() => {
  try {
    return /^NEXT_PUBLIC_AGENT_NAME=(.+)$/m.exec(fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8'))?.[1].trim()
  } catch {
    // no settings file: use the default
  }
})() || 'Pip'
const readFired = () => { try { return JSON.parse(fs.readFileSync(firedFile(), 'utf8')) } catch { return {} } }

async function askDashboard(message, session, approve) {
  // sent from here, not from the page: the dashboard refuses requests that carry a foreign web origin
  const r = await fetch(`${DASHBOARD}/api/agent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(approve ? { approve, sessionId: session } : { message: String(message), sessionId: session }),
  })
  const d = await r.json()
  if (!r.ok) throw new Error(d.error)
  return d
}

async function overdueText() {
  const tasks = await (await fetch(`${DASHBOARD}/api/tasks`)).json()
  const open = tasks.filter(t => t.status !== 'done' && t.due)
  const late = open.filter(t => t.due < day())
  const today = open.filter(t => t.due === day())
  if (!late.length && !today.length) return ''
  const names = list => list.slice(0, 3).map(t => t.title).join(', ') + (list.length > 3 ? '…' : '')
  return [late.length && `Overdue: ${names(late)}.`, today.length && `Due today: ${names(today)}.`].filter(Boolean).join(' ')
}

let checking = false
async function checkIn(forced) {
  if (gone() || checking || mode === 'chat') return
  const now = new Date()
  const minutes = now.getHours() * 60 + now.getMinutes()
  const fired = readFired()
  const due = CHECKINS.find(c => {
    const [h, m] = c.at.split(':').map(Number)
    return c.id === forced || (fired[c.id] !== day() && minutes >= h * 60 + m && minutes < h * 60 + m + WINDOW_MIN)
  })
  if (!due) return
  checking = true
  try {
    const text = due.ask ? (await askDashboard(due.ask)).reply : await overdueText()
    fs.writeFileSync(firedFile(), JSON.stringify({ ...fired, [due.id]: day() }))
    if (text && !gone() && mode !== 'chat') {
      announcement = text
      openChat()
    }
  } catch {
    // dashboard not running: leave it unmarked and try again on the next minute
  }
  checking = false
}

function tick() {
  if (gone() || dragging || mode === 'chat') return
  const a = area()
  const [x] = win.getPosition()
  if (mode === 'sit') {
    if (parked || Date.now() < sitUntil) return
    sitAt = soon(25, 45)
    dir = -1
    return setMode('walk')
  }
  if (mode === 'home') {
    const corner = a.x + a.width - SMALL.w - 8
    if (x >= corner - 3) {
      sitUntil = soon(60, 120)
      dir = -1 // face into the screen
      return setMode('sit')
    }
    return win.setPosition(Math.min(corner, x + 3), floorY(SMALL.h))
  }
  if (Date.now() < pauseUntil) return
  if (mode === 'idle') setMode('walk')
  if (Date.now() > sitAt) {
    dir = 1
    return setMode('home')
  }
  if (Math.random() < 0.004) {
    pauseUntil = Date.now() + 2000 + Math.random() * 4000 // stop and look around for a bit
    return setMode('idle')
  }
  if (x + dir * 2 <= a.x || x + dir * 2 >= a.x + a.width - SMALL.w) {
    dir = -dir
    tell()
  }
  win.setPosition(clampX(x + dir * 2, SMALL.w), floorY(SMALL.h))
}

app.setName('pip-toy') // own settings folder: ~/.config/pip-toy
if (!app.requestSingleInstanceLock()) app.quit()
app.commandLine.appendSwitch('enable-transparent-visuals')

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: SMALL.w,
    height: SMALL.h,
    x: clampX(area().x + 80, SMALL.w),
    y: floorY(SMALL.h),
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true)
  win.loadFile(path.join(__dirname, 'index.html'))
  win.once('ready-to-show', () => {
    try {
      const saved = JSON.parse(require('node:fs').readFileSync(stateFile(), 'utf8')).parked
      if (saved) {
        parked = true
        win.setPosition(saved[0], saved[1])
        dir = saved[0] < area().x + area().width / 2 ? 1 : -1
        mode = 'sit'
      }
    } catch {
      // first run: nothing saved yet
    }
    win.showInactive() // appear without taking the keyboard away from what you are doing
    tell()
    setInterval(tick, 33)
    setInterval(checkIn, 60_000)
    setTimeout(checkIn, 20_000, process.env.PIP_CHECKIN) // PIP_CHECKIN=morning forces one, for testing
  })

  ipcMain.on('summon', summon)
  ipcMain.on('close', () => mode === 'chat' && closeChat())
  ipcMain.on('quit', () => app.quit())
  ipcMain.on('engaged', () => (quiet = false))
  ipcMain.on('drag', (_e, dx, dy) => {
    dragging = true
    const [x, y] = win.getPosition()
    win.setPosition(x + Math.round(dx), y + Math.round(dy))
  })
  ipcMain.on('drop', () => {
    dragging = false
    parked = true
    dir = win.getPosition()[0] + win.getSize()[0] / 2 < area().x + area().width / 2 ? 1 : -1 // face into the screen
    savePark()
    if (mode === 'chat') tell()
    else setMode('sit')
  })
  ipcMain.on('roam', () => {
    parked = !parked
    savePark()
    if (mode === 'chat') return tell()
    if (parked) return setMode('sit')
    win.setPosition(win.getPosition()[0], floorY(SMALL.h))
    sitAt = soon(25, 45)
    setMode('walk')
  })
  // optional 3D character of your own: drop a rigged .glb here
  ipcMain.handle('name', () => NAME)
  ipcMain.handle('clips', async () => {
    const out = {}
    for (const name of ['walk', 'wave', 'idle', 'sit']) out[name] = await require('node:fs').promises.readFile(path.join(__dirname, 'clips', name + '.vrma')).catch(() => null)
    return out
  })
  ipcMain.handle('model', async () => {
    const read = name => require('node:fs').promises.readFile(path.join(__dirname, name)).catch(() => null)
    return (await read('model.vrm')) ?? (await read('model.glb'))
  })
  // returns { reply, approval? }; `approve` is the id of an approval the user just pressed the button for
  ipcMain.handle('ask', async (_e, message, approve) => {
    try {
      const d = await askDashboard(message, sessionId, approve)
      sessionId = d.sessionId
      return { reply: d.reply, approval: d.approval }
    } catch (e) {
      return { reply: e.cause?.code === 'ECONNREFUSED' ? "I can't reach the dashboard. Is it running?" : `Sorry, that failed: ${e.message}` }
    }
  })

  // The keyboard shortcut runs: curl -X POST http://127.0.0.1:3210/summon
  // Browsers always send an Origin header on cross-site POSTs, so refusing it keeps web pages from poking Pip.
  http
    .createServer((req, res) => {
      const ok = req.method === 'POST' && req.url === '/summon' && !req.headers.origin
      if (ok) summon()
      res.writeHead(ok ? 200 : 404).end(ok ? 'ok\n' : '')
    })
    .on('error', () => app.exit(0)) // port taken: another Pip is already running, so bow out quietly
    .listen(PORT, '127.0.0.1')

  if (process.env.PIP_DEBUG) {
    // test hook: prints position/focus once a second and saves a picture of the window when the bubble opens
    setInterval(() => gone() || console.log(JSON.stringify({ mode, dir, bounds: win.getBounds(), focused: win.isFocused(), top: win.isAlwaysOnTop() })), 1000)
    win.webContents.on('console-message', (e) => console.log('page:', e.message))
    if (process.env.PIP_DEBUG_JS) setTimeout(() => win.webContents.executeJavaScript(process.env.PIP_DEBUG_JS), 6000)
    const shot = global.debugShot = async tag => require('node:fs').writeFileSync(path.join(process.env.PIP_DEBUG, `pip-${typeof tag === 'string' ? tag : mode}.png`), (await win.webContents.capturePage()).toPNG())
    ipcMain.on('shot', (_e, tag) => shot(tag))
    setTimeout(shot, 3000)
  }
})

app.on('window-all-closed', () => app.quit())
// asked to stop (service stop, logout): exit at once so no timer runs against a closed window
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => app.exit(0))
