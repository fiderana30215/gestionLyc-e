// Dessine l'icône de l'application (build/icon.png) à partir d'un SVG.
const { app, BrowserWindow } = require('electron');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#1d3b3e"/>
  <path d="M256 118 56 205l200 87 200-87z" fill="#ffffff"/>
  <path d="M142 266v79c0 31 51 57 114 57s114-26 114-57v-79l-114 50z" fill="#ffffff"/>
  <path d="M424 220v120" stroke="#f2c14e" stroke-width="22" stroke-linecap="round"/>
  <circle cx="424" cy="360" r="25" fill="#f2c14e"/>
</svg>`;

app.whenReady().then(async () => {
  const fenetre = new BrowserWindow({ show: false, width: 600, height: 600 });
  await fenetre.loadURL('data:text/html,<html></html>');
  const url = await fenetre.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const toile = document.createElement('canvas');
      toile.width = toile.height = 512;
      toile.getContext('2d').drawImage(image, 0, 0);
      resolve(toile.toDataURL('image/png'));
    };
    image.onerror = reject;
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(${JSON.stringify(svg)});
  })`);
  const dossier = path.join(__dirname, '..', 'build');
  mkdirSync(dossier, { recursive: true });
  writeFileSync(path.join(dossier, 'icon.png'), Buffer.from(url.split(',')[1], 'base64'));
  console.log('Icône écrite dans build/icon.png');
  app.quit();
});
