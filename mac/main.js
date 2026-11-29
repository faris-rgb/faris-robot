// Mijn to-do's voor de Mac: dezelfde app als op de iPhone, maar als echt programma.
const { app, BrowserWindow, protocol, net, shell, ipcMain, Menu } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

let win = null, stoppen = false;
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
    { label: 'Wijzig', submenu: [{ role: 'undo', label: 'Herstel' }, { role: 'redo', label: 'Opnieuw' }, { type: 'separator' }, { role: 'cut', label: 'Knip' }, { role: 'copy', label: 'Kopieer' }, { role: 'paste', label: 'Plak' }, { role: 'selectAll', label: 'Selecteer alles' }] },
    { label: 'Venster', submenu: [{ role: 'minimize', label: 'Minimaliseer' }, { role: 'reload', label: 'Laad opnieuw' }, { role: 'togglefullscreen', label: 'Volledig scherm' }] }
  ]));
  ipcMain.on('toon', () => { if (win) { win.show(); win.focus(); } });
  maakVenster();
});
app.on('activate', () => { if (win) win.show(); else maakVenster(); });
app.on('before-quit', () => { stoppen = true; });
