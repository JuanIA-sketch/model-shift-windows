const os = require('os');
const pty = require('node-pty');
const { execFile } = require('child_process');

const ORANGE = '\x1b[38;2;249;115;22m';
const PURPLE = '\x1b[38;2;186;104;255m';
const RESET = '\x1b[0m';

// Gestiona el ciclo de vida del pty. Todo lo que la app "escribe" en la
// terminal pasa por aquí (pty.write) — nunca por eventos de teclado del SO.
class PtyManager {
  constructor() {
    this.proc = null;
    this.onData = null; // (string) => void — datos hacia el renderer
    this.claudeInstalled = null; // null = aún no comprobado
    this._respawnTimer = null;
    this._lastSpawn = 0;
    this._disposed = false;
    this._cols = 80;
    this._rows = 24;
  }

  get shell() {
    return process.platform === 'win32'
      ? 'powershell.exe'
      : process.env.SHELL || '/bin/zsh';
  }

  // Comprueba si `claude` existe en el PATH sin ensuciar la terminal visible.
  detectClaude() {
    return new Promise((resolve) => {
      const finder = process.platform === 'win32' ? 'where.exe' : 'which';
      execFile(finder, ['claude'], (err, stdout) => {
        this.claudeInstalled = !err && stdout.trim().length > 0;
        resolve(this.claudeInstalled);
      });
    });
  }

  spawn(cols = this._cols, rows = this._rows) {
    this._lastSpawn = Date.now();
    this._cols = cols;
    this._rows = rows;
    this.proc = pty.spawn(this.shell, [], {
      name: 'xterm-256color',
      cols,
      rows,
      cwd: os.homedir(),
      env: process.env,
      useConpty: true,
    });

    this.proc.onData((data) => {
      if (this.onData) this.onData(data);
    });

    this.proc.onExit(({ exitCode }) => {
      if (this._disposed) return;
      this.proc = null;
      this._emitBanner(`El shell terminó (código ${exitCode}). Reiniciando…`);
      // Respawn con freno: si el shell muere nada más nacer, esperamos más
      // para no entrar en un bucle caliente.
      const delay = Date.now() - this._lastSpawn < 3000 ? 2000 : 300;
      this._respawnTimer = setTimeout(() => this.start(this._cols, this._rows), delay);
    });
  }

  // Arranque completo: shell + auto-lanzamiento de claude (o aviso amigable).
  async start(cols, rows) {
    this.spawn(cols, rows);
    const installed = await this.detectClaude();
    if (installed) {
      // Pequeño margen para que PowerShell pinte su prompt antes del comando.
      setTimeout(() => this.write('claude\r'), 1200);
    } else {
      setTimeout(() => this._emitClaudeMissing(), 1200);
    }
  }

  _emitBanner(text) {
    if (this.onData) this.onData(`\r\n${PURPLE}◆ Model Shift:${RESET} ${text}\r\n`);
  }

  _emitClaudeMissing() {
    if (!this.onData) return;
    this.onData(
      `\r\n${ORANGE}⚠ Claude Code no está instalado en este equipo.${RESET}\r\n` +
      `${ORANGE}  Instálalo desde ${RESET}\x1b[4mhttps://claude.com/code\x1b[0m${ORANGE} y reinicia Model Shift.${RESET}\r\n` +
      `  Mientras tanto, esta terminal funciona como PowerShell normal.\r\n\r\n`
    );
  }

  // Escribe el comando de una marcha. Si claude no está instalado, no
  // ensuciamos PowerShell con un "/model" que fallaría: repetimos el aviso.
  writeGearCommand(command) {
    if (this.claudeInstalled === false) {
      this._emitClaudeMissing();
      return false;
    }
    this.write(`${command}\r`);
    return true;
  }

  write(data) {
    if (this.proc) this.proc.write(data);
  }

  resize(cols, rows) {
    if (this.proc && cols > 0 && rows > 0) {
      this._cols = cols;
      this._rows = rows;
      try {
        this.proc.resize(cols, rows);
      } catch (_) {
        // resize puede fallar si el proceso está muriendo; no es fatal.
      }
    }
  }

  kill() {
    this._disposed = true;
    clearTimeout(this._respawnTimer);
    if (this.proc) {
      const proc = this.proc;
      this.proc = null;
      try { proc.kill(); } catch (_) {}
    }
  }
}

module.exports = { PtyManager };
