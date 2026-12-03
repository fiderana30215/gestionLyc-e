import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './db/database.js';
import { appeler } from './services/index.js';
import { estProtege, verifierMotDePasse } from './services/securite.js';
import { ErreurSaisie } from './services/validation.js';
import * as fichiers from './fichiers.js';

const racine = path.dirname(fileURLToPath(import.meta.url));
const urlDev = app.isPackaged ? null : process.env.VITE_DEV_SERVER_URL;

// Emplacement fixe des données, séparé en développement ; les tests imposent le leur.
app.setPath('userData', process.env.GS_DOSSIER_DONNEES
  || path.join(app.getPath('appData'), app.isPackaged ? 'gestion-scolaire' : 'gestion-scolaire-dev'));

let fenetre = null;
let db = null;
let verrouille = false;
const cheminBase = () => path.join(app.getPath('userData'), 'gestion-scolaire.db');

function ouvrirBase() {
  db = openDatabase(cheminBase());
  verrouille = estProtege(db);
}

function creerFenetre() {
  fenetre = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1040,
    minHeight: 680,
    show: false,
    title: 'Gestion Scolaire',
    backgroundColor: '#f3f6f5',
    webPreferences: {
      preload: path.join(racine, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  fenetre.once('ready-to-show', () => {
    fenetre.maximize();
    fenetre.show();
  });
  // L'application est hors ligne : aucune navigation ni nouvelle fenêtre.
  fenetre.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  fenetre.webContents.on('will-navigate', (event, url) => {
    if (url !== fenetre.webContents.getURL()) event.preventDefault();
  });
  if (urlDev) fenetre.loadURL(urlDev);
  else fenetre.loadFile(path.join(racine, '..', 'dist', 'index.html'));
}

/** Actions réalisées par le processus principal (fichiers, verrou). */
const actionsSysteme = {
  'pdf.exporter': (params) => fichiers.exporterPdf(fenetre, params),
  'base.sauvegarder': () => fichiers.sauvegarder(fenetre, db),
  'base.restaurer': async () => {
    const source = await fichiers.choisirSauvegarde(fenetre);
    if (!source) return false;
    try {
      fichiers.remplacerBase(db, cheminBase(), source);
    } finally {
      ouvrirBase();
    }
    setTimeout(() => fenetre.webContents.reload(), 300);
    return true;
  },
  'base.dossier': async () => {
    await shell.openPath(app.getPath('userData'));
  },
  'securite.verrouiller': () => {
    verrouille = estProtege(db);
    return verrouille;
  },
};

const actionsPubliques = {
  'securite.etat': () => ({ verrouille }),
  'securite.deverrouiller': async ({ motDePasse }) => {
    if (!verifierMotDePasse(db, motDePasse)) {
      await new Promise((resolve) => setTimeout(resolve, 800)); // ralentit les essais répétés
      throw new ErreurSaisie('Mot de passe incorrect.');
    }
    verrouille = false;
    return true;
  },
};

ipcMain.handle('api', async (event, nom, params = {}) => {
  try {
    if (event.sender !== fenetre?.webContents) throw new Error('Origine non autorisée.');
    let data;
    if (Object.hasOwn(actionsPubliques, nom)) data = await actionsPubliques[nom](params);
    else if (verrouille) throw new ErreurSaisie('L’application est verrouillée.');
    else if (Object.hasOwn(actionsSysteme, nom)) data = await actionsSysteme[nom](params);
    else data = appeler(db, nom, params);
    return { ok: true, data };
  } catch (error) {
    if (!(error instanceof ErreurSaisie)) fichiers.ecrireJournal(app.getPath('userData'), error);
    return { ok: false, error: error.message };
  }
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!fenetre) return;
    if (fenetre.isMinimized()) fenetre.restore();
    fenetre.focus();
  });

  app.whenReady().then(() => {
    if (app.isPackaged) Menu.setApplicationMenu(null);
    try {
      ouvrirBase();
    } catch (error) {
      dialog.showErrorBox('Gestion Scolaire', `Impossible d’ouvrir la base de données.\n\n${error.message}`);
      app.quit();
      return;
    }
    try {
      fichiers.sauvegardeAutomatique(db, app.getPath('userData'));
    } catch (error) {
      fichiers.ecrireJournal(app.getPath('userData'), error);
    }
    creerFenetre();
  });

  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => {
    try {
      db?.close();
    } catch {
      // Déjà fermée.
    }
  });
}
