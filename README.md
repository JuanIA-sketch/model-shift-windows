# Model Shift 🏎️

Terminal de PowerShell embebida con una **palanca de cambios real** para cambiar el modelo
activo de Claude Code sin escribir `/model` a mano. Hecha con Electron + node-pty + xterm.js.

![paleta](https://img.shields.io/badge/marca-Charly.marketing-7B2FBE) ![naranja](https://img.shields.io/badge/acento-%23F97316-F97316)

## Las marchas (patrón H)

| Marcha | Modelo | Comando |
|--------|------------|---------------------------|
| 1 | Haiku 4.5 | `/model claude-haiku-4-5` |
| 2 | Sonnet 4.6 | `/model claude-sonnet-4-6` |
| 3 | Sonnet 5 | `/model claude-sonnet-5` |
| 4 | Opus 4.8 | `/model claude-opus-4-8` |
| 5 | Fable 5 | `/model claude-fable-5` |
| R | Default | `/model default` |

Arrastra la perilla por los canales de la H o haz click directo en una marcha.
El comando se escribe **directo al proceso pty** (`pty.write`) — nunca se simulan
teclas del sistema ni se roba el foco de otras ventanas.

## Instalación (Windows)

1. Descarga `ModelShift-Setup-1.0.0.exe` e instálalo (no requiere admin).
   > SmartScreen avisará "editor desconocido" porque el instalador no lleva
   > certificado de firma — es lo esperado; pulsa "Más información → Ejecutar de todas formas".
2. Abre **Model Shift**. La app lanza PowerShell y ejecuta `claude` automáticamente.
3. Si Claude Code no está instalado, la terminal te lo dirá con un mensaje amigable
   (instálalo desde [claude.com/code](https://claude.com/code)) y funcionará como PowerShell normal.

**Consejo:** mueve la palanca cuando Claude Code esté en su prompt normal. Si hay un
diálogo abierto (p. ej. el aviso de confianza del directorio), respóndelo primero —
lo que escribe la palanca iría a ese diálogo, igual que tu teclado.

## Desarrollo

```bash
npm install        # node-pty baja su prebuild N-API: no necesita Visual Studio
npm start          # arranca la app en modo dev
npm run test:pty   # smoke test del pty dentro de Electron
npm run build:win  # genera dist/ModelShift-Setup-<version>.exe (NSIS)
```

`node scripts/make-icon.js` no se ejecuta con node: usa `npx electron scripts/make-icon.js`
para regenerar `assets/icon.ico` desde `assets/gearshift.svg`.

### Notas técnicas

- **node-pty 1.1.0 es N-API**: el prebuild descargado en `npm install` funciona dentro de
  Electron sin `electron-rebuild` ni VS Build Tools. Por eso `electron-builder.yml` lleva
  `npmRebuild: false` y `asarUnpack` para node-pty (los binarios nativos no pueden vivir
  dentro del asar).
- `backgroundThrottling: false` es necesario: sin ello, la animación de la palanca y el
  render de la terminal se congelan cuando otra ventana tapa la app.
- Renderer con `contextIsolation: true`; todo el acceso al pty pasa por el preload
  (`window.modelShift`).

## Mac (bonus)

El código es multiplataforma (en macOS usa `$SHELL`/zsh). Para generar el `.dmg`
hay que ejecutar **en un Mac**:

```bash
npm install
npm run build:mac
```

---
Hecho con 💜🧡 por [charly.marketing](https://charly.marketing)
