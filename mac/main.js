// Mijn to-do's voor de Mac: dezelfde app als op de iPhone, maar als echt programma.
const { app, BrowserWindow, protocol, net, shell, ipcMain, Menu, Tray, nativeImage } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

let win = null, stoppen = false, tray = null;
const WEB = path.join(__dirname, 'web');

function maakVenster() {
  win = new BrowserWindow({
    width: 1040, height: 740, minWidth: 380, minHeight: 520, title: "Mijn to-do's",
    backgroundColor: '#f7f3ec', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false }
  });
  win.loadURL('app://mijn/h/index.html');
  win.once('ready-to-show', () => win.show());
  // Links naar buiten openen in de browser.
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) { e.preventDefault(); shell.openExternal(url); } });
  // Venster sluiten = verbergen, zodat meldingen blijven komen. Stoppen met Cmd+Q.
  win.on('close', e => { if (!stoppen) { e.preventDefault(); win.hide(); } });
}

app.whenReady().then(() => {
  protocol.handle('app', req => {
    const p = decodeURIComponent(new URL(req.url).pathname);
    const bestand = path.normalize(path.join(WEB, p));
    if (!bestand.startsWith(WEB)) return new Response('Niet gevonden', { status: 404 });
    return net.fetch(pathToFileURL(bestand).toString());
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: app.name, submenu: [{ role: 'about', label: "Over Mijn to-do's" }, { type: 'separator' }, { role: 'hide', label: 'Verberg' }, { role: 'quit', label: "Stop Mijn to-do's" }] },
    { label: 'Wijzig', submenu: [{ label: 'Herstel', accelerator: 'CmdOrCtrl+Z', click: () => { if (win) win.webContents.send('cmdz'); } }, { role: 'redo', label: 'Opnieuw' }, { type: 'separator' }, { role: 'cut', label: 'Knip' }, { role: 'copy', label: 'Kopieer' }, { role: 'paste', label: 'Plak' }, { role: 'selectAll', label: 'Selecteer alles' }] },
    { label: 'Venster', submenu: [{ role: 'minimize', label: 'Minimaliseer' }, { role: 'reload', label: 'Laad opnieuw' }, { role: 'togglefullscreen', label: 'Volledig scherm' }] }
  ]));
  ipcMain.on('toon', () => { if (win) { win.show(); win.focus(); } });
  // Icoon in de menubalk: klik = app openen of verbergen; ernaast staat hoeveel taken er vandaag nog open zijn.
  const img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'trayTemplate.png'));
  img.setTemplateImage(true);
  tray = new Tray(img);
  tray.setToolTip("Mijn to-do's");
  const toonOfVerberg = () => { if (!win) return maakVenster(); if (win.isVisible() && win.isFocused()) win.hide(); else { win.show(); win.focus(); } };
  const menu = Menu.buildFromTemplate([{ label: "Open Mijn to-do's", click: () => { win.show(); win.focus(); } }, { type: 'separator' }, { label: "Stop Mijn to-do's", click: () => app.quit() }]);
  tray.on('click', toonOfVerberg);
  tray.on('right-click', () => tray.popUpContextMenu(menu));
  ipcMain.on('aantal', (e, n) => { tray.setTitle(n > 0 ? ' ' + n : ''); tray.setToolTip(n > 0 ? "Mijn to-do's: " + n + ' voor vandaag' : "Mijn to-do's"); app.setBadgeCount ? app.setBadgeCount(n) : null; });
  maakVenster();
});
app.on('activate', () => { if (win) win.show(); else maakVenster(); });
app.on('before-quit', () => { stoppen = true; });
