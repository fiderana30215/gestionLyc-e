// Mot de passe facultatif protégeant l'ouverture de l'application.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { get, run } from '../db/database.js';
import { ecrire } from './parametres.js';
import { ErreurSaisie } from './validation.js';

const CLE = 'securite';

const lire = (db) => {
  const row = get(db, 'SELECT valeur FROM parametres WHERE cle = ?', CLE);
  return row ? JSON.parse(row.valeur) : null;
};

export const estProtege = (db) => lire(db) !== null;

export function verifierMotDePasse(db, motDePasse) {
  const enregistre = lire(db);
  if (!enregistre) return true;
  const essai = scryptSync(String(motDePasse ?? ''), Buffer.from(enregistre.sel, 'hex'), 64);
  return timingSafeEqual(essai, Buffer.from(enregistre.empreinte, 'hex'));
}

/** Définit, change ou retire (nouveau vide) le mot de passe. */
export function definirMotDePasse(db, { actuel, nouveau }) {
  if (!verifierMotDePasse(db, actuel)) throw new ErreurSaisie('Le mot de passe actuel est incorrect.');
  if (!nouveau) {
    run(db, 'DELETE FROM parametres WHERE cle = ?', CLE);
    return false;
  }
  if (String(nouveau).length < 6) throw new ErreurSaisie('Le mot de passe doit compter au moins 6 caractères.');
  const sel = randomBytes(16);
  ecrire(db, CLE, { sel: sel.toString('hex'), empreinte: scryptSync(String(nouveau), sel, 64).toString('hex') });
  return true;
}

export const services = {
  'securite.definir': definirMotDePasse,
};
