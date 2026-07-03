// Smoke test: verifica que node-pty (prebuild N-API) carga y funciona dentro de Electron.
// Uso: npx electron test/test-pty.js  → exit 0 si el pty ejecuta un echo y se lee el output.
const { app } = require('electron');
const os = require('os');

const MARKER = 'MODEL_SHIFT_PTY_OK';

app.whenReady().then(() => {
  let pty;
  try {
    pty = require('node-pty');
  } catch (err) {
    console.error('FALLO: node-pty no cargó dentro de Electron:', err.message);
    app.exit(1);
    return;
  }

  const shell = process.platform === 'win32' ? 'powershell.exe' : (process.env.SHELL || 'bash');
  const proc = pty.spawn(shell, [], {
    name: 'xterm-color',
    cols: 80,
    rows: 24,
    cwd: os.homedir(),
    env: process.env,
  });

  let output = '';
  let done = false;
  proc.onData((data) => {
    output += data;
    // El echo aparece dos veces (eco de tecleo + resultado); exigimos el resultado en línea propia.
    if (!done && output.includes(`\n${MARKER}`) || output.split(MARKER).length > 2) {
      done = true;
      console.log('OK: pty de PowerShell funcionando dentro de Electron.');
      proc.kill();
      app.exit(0);
    }
  });

  proc.write(`echo ${MARKER}\r`);

  setTimeout(() => {
    if (!done) {
      console.error('FALLO: timeout esperando output del pty. Output parcial:\n' + output.slice(-500));
      proc.kill();
      app.exit(1);
    }
  }, 15000);
});
