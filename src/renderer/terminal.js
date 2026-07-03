// Terminal xterm.js conectada al pty del main process vía IPC (window.modelShift).
(() => {
  // El UMD de xterm puede exponer Terminal directamente o como namespace.
  const XTerminal = window.Terminal.Terminal || window.Terminal;
  const XFitAddon = window.FitAddon.FitAddon || window.FitAddon;

  const term = new XTerminal({
    fontFamily: '"Cascadia Mono", "Cascadia Code", Consolas, monospace',
    fontSize: 14,
    lineHeight: 1.15,
    cursorBlink: true,
    allowProposedApi: true,
    scrollback: 8000,
    theme: {
      background: '#17101f',
      foreground: '#e8e0f0',
      cursor: '#F97316',
      cursorAccent: '#17101f',
      selectionBackground: 'rgba(123, 47, 190, 0.45)',
      black: '#241a30',
      red: '#ff5c57',
      green: '#5af78e',
      yellow: '#f3f99d',
      blue: '#9a6cf0',
      magenta: '#c47bff',
      cyan: '#7bd7f0',
      white: '#e8e0f0',
      brightBlack: '#6b5a80',
      brightRed: '#ff7a76',
      brightGreen: '#7dfaa9',
      brightYellow: '#f7fbb1',
      brightBlue: '#b18cf7',
      brightMagenta: '#d59cff',
      brightCyan: '#9be5f7',
      brightWhite: '#ffffff',
    },
  });

  const fitAddon = new XFitAddon();
  term.loadAddon(fitAddon);
  term.open(document.getElementById('terminal'));

  const syncSize = () => {
    fitAddon.fit();
    window.modelShift.resize(term.cols, term.rows);
  };

  // Teclado del usuario → pty. Datos del pty → pantalla. Nada más.
  term.onData((data) => window.modelShift.sendInput(data));
  window.modelShift.onPtyData((data) => term.write(data));

  // Reajuste al redimensionar la ventana o el panel (con debounce corto).
  let resizeTimer = null;
  const scheduleSync = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(syncSize, 80);
  };
  window.addEventListener('resize', scheduleSync);
  new ResizeObserver(scheduleSync).observe(document.getElementById('terminal-pane'));

  syncSize();
  term.focus();

  // La palanca necesita devolver el foco a la terminal tras cada cambio.
  window.__modelShiftFocusTerminal = () => term.focus();

  // Solo para pruebas e2e: vuelca las últimas líneas visibles del buffer.
  window.__modelShiftReadBuffer = (lines = 45) => {
    const buf = term.buffer.active;
    const out = [];
    const start = Math.max(0, buf.length - lines);
    for (let i = start; i < buf.length; i++) {
      const line = buf.getLine(i);
      if (line) out.push(line.translateToString(true));
    }
    return out.join('\n');
  };
})();
