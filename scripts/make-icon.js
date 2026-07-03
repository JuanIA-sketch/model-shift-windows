// Genera assets/icon.ico renderizando assets/gearshift.svg con Electron
// (sin dependencias externas). Un .ico moderno puede contener PNGs.
// Uso: npx electron scripts/make-icon.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const SIZES = [256, 128, 64, 48, 32, 16];
const svgPath = path.join(__dirname, '../assets/gearshift.svg');
const htmlPath = path.join(__dirname, 'icon-render.html');
const outPath = path.join(__dirname, '../assets/icon.ico');

function buildIco(pngs) {
  // Cabecera ICONDIR + una entrada ICONDIRENTRY por tamaño, luego los PNG.
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reservado
  header.writeUInt16LE(1, 2); // tipo: icono
  header.writeUInt16LE(pngs.length, 4);

  const entries = [];
  let offset = 6 + pngs.length * 16;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); // ancho (0 = 256)
    e.writeUInt8(size >= 256 ? 0 : size, 1); // alto
    e.writeUInt8(0, 2); // paleta
    e.writeUInt8(0, 3); // reservado
    e.writeUInt16LE(1, 4); // planos
    e.writeUInt16LE(32, 6); // bits por píxel
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    entries.push(e);
    offset += data.length;
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

app.whenReady().then(async () => {
  const svg = fs.readFileSync(svgPath, 'utf8');
  fs.writeFileSync(
    htmlPath,
    `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;background:transparent;overflow:hidden}
      svg{display:block;width:100vw;height:100vh}
    </style></head><body>${svg}</body></html>`
  );

  try {
    const win = new BrowserWindow({
      show: false,
      transparent: true,
      frame: false,
      width: 256,
      height: 256,
      useContentSize: true,
    });
    await win.loadFile('icon-render.html');
    await new Promise((r) => setTimeout(r, 400)); // margen para el paint
    const base = await win.webContents.capturePage();
    win.destroy();

    const pngs = SIZES.map((size) => ({
      size,
      data: (size === 256 ? base : base.resize({ width: size, height: size, quality: 'best' })).toPNG(),
    }));

    fs.writeFileSync(outPath, buildIco(pngs));
    console.log('icon.ico generado:', outPath, fs.statSync(outPath).size, 'bytes');
  } catch (err) {
    console.error('FALLO generando icono:', err);
    process.exitCode = 1;
  } finally {
    fs.rmSync(htmlPath, { force: true });
    app.quit();
  }
});
