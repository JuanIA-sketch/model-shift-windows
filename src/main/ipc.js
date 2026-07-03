const { ipcMain } = require('electron');
const { GEARS } = require('../shared/model-map');

// Puente entre el renderer y el pty. El renderer nunca toca node-pty:
// todo pasa por estos canales con contextIsolation activo.
function wireIpc(ptyManager, getWindow) {
  ptyManager.onData = (data) => {
    const win = getWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('pty:data', data);
    }
  };

  ipcMain.on('pty:input', (_event, data) => {
    if (typeof data === 'string') ptyManager.write(data);
  });

  ipcMain.on('pty:resize', (_event, cols, rows) => {
    ptyManager.resize(Number(cols) | 0, Number(rows) | 0);
  });

  // La palanca: posición válida → comando /model directo al pty.
  ipcMain.on('shift:gear', (event, positionKey) => {
    const gear = GEARS[positionKey];
    if (!gear) return;
    const written = ptyManager.writeGearCommand(gear.command);
    event.sender.send('shift:applied', positionKey, written);
  });

  ipcMain.handle('app:get-model-map', () => GEARS);
  ipcMain.handle('app:claude-installed', () => ptyManager.claudeInstalled);
}

module.exports = { wireIpc };
