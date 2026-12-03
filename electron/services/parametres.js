import { all, run, transaction } from '../db/database.js';
import { ErreurSaisie, texte, entier, image } from './validation.js';
import { aujourdHui } from '../shared/constants.js';

function anneeParDefaut() {
  const [annee, mois] = aujourdHui().split('-').map(Number);
  const debut = mois >= 8 ? annee : annee - 1;
  return `${debut}-${debut + 1}`;
}

const heure = (debut, fin) => ({ debut, fin });

export const parametresParDefaut = () => ({
  etablissement: 'Mon établissement',
  devise_etablissement: '',
  adresse: '',
  telephone: '',
  email: '',
  ville: '',
  proviseur: '',
  logo: '',
  annee_scolaire: anneeParDefaut(),
  mois_debut: 9,
  nombre_mois: 10,
  monnaie: 'Ar',
  taux_cotisation: 0,
  semaines_par_mois: 4,
  jours: [0, 1, 2, 3, 4],
  creneaux: [
    heure('07:00', '08:00'), heure('08:00', '09:00'), heure('09:00', '10:00'),
    heure('10:15', '11:15'), heure('11:15', '12:15'),
    heure('14:00', '15:00'), heure('15:00', '16:00'), heure('16:00', '17:00'),
  ],
  // Créneaux sans cours, au format « jour-creneau » (ex. mercredi après-midi).
  fermes: ['2-5', '2-6', '2-7'],
});

export function lireParametres(db) {
  const result = parametresParDefaut();
  for (const { cle, valeur } of all(db, 'SELECT cle, valeur FROM parametres')) {
    if (cle in result) result[cle] = JSON.parse(valeur);
  }
  return result;
}

export function ecrire(db, cle, valeur) {
  run(
    db,
    'INSERT INTO parametres (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur',
    cle,
    JSON.stringify(valeur),
  );
}

function validerCreneaux(creneaux) {
  if (!Array.isArray(creneaux) || creneaux.length < 1 || creneaux.length > 14) {
    throw new ErreurSaisie('Indiquez entre 1 et 14 créneaux horaires.');
  }
  let precedent = '';
  return creneaux.map(({ debut, fin }, i) => {
    const format = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!format.test(debut) || !format.test(fin) || debut >= fin || debut < precedent) {
      throw new ErreurSaisie(`Créneau ${i + 1} : les heures doivent se suivre sans se chevaucher.`);
    }
    precedent = fin;
    return { debut, fin };
  });
}

const validateurs = {
  etablissement: (v) => texte(v, 'Nom de l’établissement', { requis: true, max: 120 }),
  devise_etablissement: (v) => texte(v, 'Slogan', { max: 160 }) ?? '',
  adresse: (v) => texte(v, 'Adresse', { max: 200 }) ?? '',
  telephone: (v) => texte(v, 'Téléphone', { max: 60 }) ?? '',
  email: (v) => texte(v, 'E-mail', { max: 120 }) ?? '',
  ville: (v) => texte(v, 'Ville', { max: 80 }) ?? '',
  proviseur: (v) => texte(v, 'Proviseur', { max: 120 }) ?? '',
  logo: (v) => image(v, 'Logo') ?? '',
  annee_scolaire: (v) => {
    const match = /^(\d{4})-(\d{4})$/.exec(String(v));
    if (!match || Number(match[2]) !== Number(match[1]) + 1) {
      throw new ErreurSaisie('Année scolaire : utilisez le format 2026-2027.');
    }
    return String(v);
  },
  mois_debut: (v) => entier(v, 'Mois de rentrée', { min: 1, max: 12 }),
  nombre_mois: (v) => entier(v, 'Nombre de mois d’écolage', { min: 1, max: 12 }),
  monnaie: (v) => texte(v, 'Monnaie', { requis: true, max: 8 }),
  taux_cotisation: (v) => {
    const taux = Number(v || 0);
    if (!Number.isFinite(taux) || taux < 0 || taux > 60) {
      throw new ErreurSaisie('Retenues sociales : indiquez un taux entre 0 et 60 %.');
    }
    return taux;
  },
  semaines_par_mois: (v) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 1 || n > 5) throw new ErreurSaisie('Semaines par mois : entre 1 et 5.');
    return n;
  },
  jours: (v) => {
    const jours = [...new Set((v || []).map(Number))].filter((j) => j >= 0 && j <= 5).sort();
    if (!jours.length) throw new ErreurSaisie('Choisissez au moins un jour de cours.');
    return jours;
  },
  creneaux: validerCreneaux,
  fermes: (v) => (Array.isArray(v) ? v.filter((cle) => /^\d-\d{1,2}$/.test(cle)) : []),
};

export const services = {
  'parametres.lire': (db) => lireParametres(db),
  'parametres.enregistrer': (db, valeurs) => transaction(db, () => {
    for (const [cle, valeur] of Object.entries(valeurs)) {
      if (validateurs[cle]) ecrire(db, cle, validateurs[cle](valeur));
    }
    // Les séances placées sur des créneaux supprimés n'ont plus de sens.
    const p = lireParametres(db);
    run(db, 'DELETE FROM seances WHERE creneau >= ?', p.creneaux.length);
    run(db, 'DELETE FROM professeur_indisponibilites WHERE creneau >= ?', p.creneaux.length);
    for (let jour = 0; jour <= 5; jour += 1) {
      if (!p.jours.includes(jour)) run(db, 'DELETE FROM seances WHERE jour = ?', jour);
    }
    for (const cle of p.fermes) {
      const [jour, creneau] = cle.split('-').map(Number);
      run(db, 'DELETE FROM seances WHERE jour = ? AND creneau = ?', jour, creneau);
    }
    return p;
  }),
};
