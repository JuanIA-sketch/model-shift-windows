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
      // Sin esto, rAF se pausa cuando otra ventana tapa la app: la animación
      // de la palanca quedaría congelada y el output de la terminal también.
      backgroundThrottling: false,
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

  // Modo debug: MODEL_SHIFT_SHOT=<ruta.png> captura la ventana y sale.
  // MODEL_SHIFT_TEST_GEAR=<1-5|R> simula un click en esa marcha antes de capturar.
  if (process.env.MODEL_SHIFT_SHOT) {
    // MODEL_SHIFT_TEST_TRUST=1: confirma el diálogo de confianza de claude
    // (Enter) a los 12s, para que el comando de la marcha no se lo trague.
    if (process.env.MODEL_SHIFT_TEST_TRUST) {
      setTimeout(() => {
        win.webContents.executeJavaScript(`window.modelShift.sendInput('\\r')`)
          .catch((err) => console.error('test-trust failed:', err.message));
      }, 12000);
    }
    if (process.env.MODEL_SHIFT_TEST_GEAR) {
      const gear = process.env.MODEL_SHIFT_TEST_GEAR;
      setTimeout(() => {
        win.webContents.executeJavaScript(`(() => {
          const el = document.querySelector('.slot[data-gear="${gear}"]');
          if (!el) return 'NO-EL';
          el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          return 'dispatched; dash=' + document.getElementById('dash-gear').textContent;
        })()`)
          .then((r) => console.log('test-gear:', r))
          .catch((err) => console.error('test-gear failed:', err.message));
      }, Number(process.env.MODEL_SHIFT_SHOT_DELAY || 5000) - 2500);
    }
    setTimeout(async () => {
      try {
        const buffer = await win.webContents.executeJavaScript('window.__modelShiftReadBuffer()');
        console.log('--- terminal buffer ---\n' + buffer + '\n--- end buffer ---');
        const image = await win.webContents.capturePage();
        require('fs').writeFileSync(process.env.MODEL_SHIFT_SHOT, image.toPNG());
        console.log('screenshot:', process.env.MODEL_SHIFT_SHOT);
      } catch (err) {
        console.error('screenshot failed:', err.message);
      }
      app.quit();
    }, Number(process.env.MODEL_SHIFT_SHOT_DELAY || 5000));
  }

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
