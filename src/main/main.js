const path = require('path');
const { app, BrowserWindow } = require('electron');
const { PtyManager } = require('./pty-manager');
const { wireIpc } = require('./ipc');

let win = null;
const ptyManager = new PtyManager();

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 900,
    minHeight: 560,
    title: 'Model Shift',
    backgroundColor: '#17101f',
    icon: path.join(__dirname, '../../assets/icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, '../renderer/index.html'));

  win.on('closed', () => {
    win = null;
  });
}

app.whenReady().then(() => {
  wireIpc(ptyManager, () => win);
  createWindow();
  // El pty arranca cuando el renderer está listo para pintar datos,
  // así no se pierde el banner inicial ni el prompt.
  win.webContents.once('did-finish-load', () => {
    ptyManager.start();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  ptyManager.kill();
  app.quit();
});

app.on('before-quit', () => {
  ptyManager.kill();
});
