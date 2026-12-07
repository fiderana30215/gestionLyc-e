// Export PDF, sauvegarde et restauration de la base.
import { app, BrowserWindow, dialog, shell } from 'electron';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_VERSION } from './db/schema.js';
import { aujourdHui } from './shared/constants.js';

// Dossier imposé par les tests automatisés : pas de boîte de dialogue.
const dossierTest = () => process.env.GS_DOSSIER_EXPORT;

const nomSur = (nom) => String(nom).replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '-').slice(0, 120) || 'document';

async function choisirDestination(fenetre, titre, nom, extension) {
  if (dossierTest()) return path.join(dossierTest(), `${nom}.${extension}`);
  const { canceled, filePath } = await dialog.showSaveDialog(fenetre, {
    title: titre,
    defaultPath: path.join(app.getPath('documents'), `${nom}.${extension}`),
    filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
  });
  return canceled ? null : filePath;
}

export async function exporterPdf(fenetre, { html, nom, paysage = false }) {
  const destination = await choisirDestination(fenetre, 'Enregistrer le PDF', nomSur(nom), 'pdf');
  if (!destination) return null;
  const dossier = await mkdtemp(path.join(tmpdir(), 'gs-pdf-'));
  const impression = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, javascript: false, contextIsolation: true },
  });
  try {
    const source = path.join(dossier, 'document.html');
    await writeFile(source, html, 'utf8');
    await impression.loadFile(source);
    const pdf = await impression.webContents.printToPDF({
      pageSize: 'A4',
      landscape: paysage,
      printBackground: true,
      preferCSSPageSize: false,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;font:8px 'Segoe UI',sans-serif;color:#6b7a80;text-align:center">
        Page <span class="pageNumber"></span> sur <span class="totalPages"></span></div>`,
      margins: { top: 0.5, bottom: 0.65, left: 0.5, right: 0.5 },
    });
    await writeFile(destination, pdf);
    // Le document s'ouvre aussitôt pour pouvoir être relu et imprimé.
    if (!dossierTest()) shell.openPath(destination);
    return destination;
  } catch (error) {
    if (error.code === 'EBUSY' || error.code === 'EPERM') {
      throw new Error('Impossible d’écrire le fichier. Fermez-le s’il est ouvert dans un autre logiciel.');
    }
    throw error;
  } finally {
    impression.destroy();
    await rm(dossier, { recursive: true, force: true });
  }
}

function copierBase(db, destination) {
  rmSync(destination, { force: true });
  db.prepare('VACUUM INTO ?').run(destination);
}

export async function sauvegarder(fenetre, db) {
  const destination = await choisirDestination(fenetre, 'Enregistrer une sauvegarde',
    `sauvegarde-gestion-scolaire-${aujourdHui()}`, 'db');
  if (!destination) return null;
  copierBase(db, destination);
  return destination;
}

/** Une copie automatique par jour d'utilisation, les 10 dernières sont gardées. */
export function sauvegardeAutomatique(db, dossierDonnees) {
  const dossier = path.join(dossierDonnees, 'sauvegardes');
  mkdirSync(dossier, { recursive: true });
  const destination = path.join(dossier, `auto-${aujourdHui()}.db`);
  if (existsSync(destination)) return;
  copierBase(db, destination);
  const anciennes = readdirSync(dossier).filter((f) => /^auto-.*\.db$/.test(f)).sort().slice(0, -10);
  for (const fichier of anciennes) rmSync(path.join(dossier, fichier), { force: true });
}

export function validerSauvegarde(chemin) {
  let source;
  try {
    source = new DatabaseSync(chemin, { readOnly: true });
    const tables = source.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name);
    const attendues = ['parametres', 'eleves', 'professeurs', 'classes', 'paiements', 'salaires'];
    if (!attendues.every((t) => tables.includes(t))) throw new Error('tables manquantes');
    const version = source.prepare('PRAGMA user_version').get().user_version;
    if (version > SCHEMA_VERSION) {
      throw new Error('version de base plus récente');
    }
    if (source.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('fichier abîmé');
  } catch (error) {
    if (String(error.message).includes('version de base plus récente')) {
      throw new Error('Cette base a été exportée depuis une version plus récente de Gestion Scolaire. Mettez à jour l’application avant de l’importer.');
    }
    throw new Error('Ce fichier n’est pas une sauvegarde valide de Gestion Scolaire.');
  } finally {
    source?.close();
  }
}

export async function choisirSauvegarde(fenetre) {
  const { canceled, filePaths } = await dialog.showOpenDialog(fenetre, {
    title: 'Restaurer une sauvegarde',
    properties: ['openFile'],
    filters: [{ name: 'Sauvegarde', extensions: ['db'] }],
  });
  if (canceled) return null;
  validerSauvegarde(filePaths[0]);
  const { response } = await dialog.showMessageBox(fenetre, {
    type: 'warning',
    buttons: ['Annuler', 'Remplacer les données'],
    defaultId: 0,
    cancelId: 0,
    message: 'Remplacer toutes les données actuelles par cette sauvegarde ?',
    detail: 'Une copie des données actuelles sera conservée dans le dossier des sauvegardes.',
  });
  return response === 1 ? filePaths[0] : null;
}

export function remplacerBase(db, cheminBase, source) {
  const dossier = path.join(path.dirname(cheminBase), 'sauvegardes');
  mkdirSync(dossier, { recursive: true });
  copierBase(db, path.join(dossier, `avant-restauration-${Date.now()}.db`));
  db.close();
  for (const suffixe of ['-wal', '-shm']) rmSync(cheminBase + suffixe, { force: true });
  copyFileSync(source, cheminBase);
}

export function ecrireJournal(dossierDonnees, error) {
  try {
    writeFileSync(path.join(dossierDonnees, 'erreurs.log'),
      `${new Date().toISOString()} ${error.stack ?? error}\n`, { flag: 'a' });
  } catch {
    // Le journal est facultatif.
  }
}
