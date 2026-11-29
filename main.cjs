const fs = require('node:fs')
const path = require('node:path')
const { app, BrowserWindow, Menu, shell, session } = require('electron')

const APP_ID = 'com.abentertainment.mac'
let mainWindow = null

function log(line) {
  try {
    const file = path.join(app.getPath('userData'), 'ab-entertainment.log')
    fs.appendFileSync(file, `${new Date().toISOString()} ${line}\n`)
  } catch { /* logging must never break the app */ }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })
}

function stripFrameHeaders() {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = details.responseHeaders || {}
    for (const key of Object.keys(headers)) {
      const lower = key.toLowerCase()
      if (
        lower === 'x-frame-options' ||
        lower === 'content-security-policy' ||
        lower === 'content-security-policy-report-only'
      ) {
        delete headers[key]
      }
    }
    callback({ responseHeaders: headers })
  })
}

function buildMenu() {
  const template = [
    {
      label: 'AB Entertainment',
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'toggleDevTools' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { type: 'separator' },
        { role: 'front' },
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 860,
    minWidth: 420,
    minHeight: 640,
    title: 'AB Entertainment',
    backgroundColor: '#080a0f',
    icon: path.join(__dirname, 'build', 'icon.icns'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,
      allowRunningInsecureContent: true,
      spellcheck: false,
    },
  })

  // Some embed providers reject Electron's default user agent.
  const userAgent = mainWindow.webContents.getUserAgent().replace(/ Electron\/[\d.]+/, '')
  mainWindow.webContents.setUserAgent(userAgent)

  mainWindow.webContents.on('console-message', (event) => {
    log(`renderer [${event.level}] ${event.message} (${event.sourceId}:${event.lineNumber})`)
  })
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    log(`renderer gone: ${JSON.stringify(details)}`)
  })
  mainWindow.webContents.on('did-fail-load', (_event, code, description, url) => {
    log(`load failed (${code}) ${description}: ${url}`)
  })

  // The in-app player offers "Open link"; hand those URLs to the default browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url).catch(() => {})
      return { action: 'deny' }
    }
    return { action: 'allow' }
  })

  mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html')).catch((error) => {
    console.error('Failed to load AB Entertainment UI:', error)
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

process.on('uncaughtException', (error) => log(`uncaught: ${error?.stack || error}`))
process.on('unhandledRejection', (reason) => log(`unhandled rejection: ${reason?.stack || reason}`))

app.whenReady().then(() => {
  app.setAppUserModelId(APP_ID)
  stripFrameHeaders()
  buildMenu()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
